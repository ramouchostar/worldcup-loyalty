import { randomUUID } from "node:crypto";
import { createAdminClient } from "../supabase";
import { dispatch } from "../email";
import { recordSend } from "../message-log";
import { sendConsolePush } from "../console-push";
import { getRestaurantContactEmail } from "../missions-contact";
import { pubUpdateEmail } from "../email-templates/pub";
import { alertPlatform, alreadySent, remember } from "./alerts";
import { pubConfig } from "./config";
import { OBJECTIVE_RESULT, type Objective } from "./objectives";
import { todayBrussels } from "./sync";
import { dueReminderStep, reminderText, supersededBy } from "./payment-reminder";

// ADR 0086 §2 amendé (2026-12-03) — envoi de la relance d'un virement attendu (logique pure :
// ./payment-reminder.ts). Un e-mail à celui qui a demandé la pub (sinon au propriétaire) et une
// notification console à chacun des deux. Chaque tentative est au journal `message_sends`
// (clé `pub_payment_reminder`), même « aucun appareil » : c'est ce qui dira si la notification
// sert à quelque chose. `ad_alerts` (kind `payment_reminder`, ref = l'avis) compte les relances
// et empêche d'en envoyer deux le même jour.

export const PAYMENT_REMINDER_KEY = "pub_payment_reminder";
const KIND = "payment_reminder";

export type ReminderOutcome = {
  noticeId: string;
  restaurantId: string | null;
  /** Ce que l'e-mail est devenu. */
  email: "parti" | "echec" | "sans_adresse" | "deja_aujourdhui" | "non_envoye";
  push: { sent: number; noDevice: number; failed: number };
  datesPassed: boolean;
  /** Pourquoi rien n'est parti, quand rien n'est parti. */
  error?: string;
};

type NoticeRow = { id: string; request_id: string; restaurant_id: string; kind: "initial" | "recharge"; expected_cents: number; structured_ref: string; confirmed_at: string | null; created_at: string };
type ReqRow = { id: string; status: string; objective: string; starts_on: string | null; ends_on: string | null; requested_by: string | null };

/** Relances déjà faites pour cet avis et la dernière (null : lecture impossible). */
async function remindersSent(noticeId: string): Promise<{ count: number; last: string | null } | null> {
  const { data, error } = await createAdminClient().from("ad_alerts").select("created_at").eq("kind", KIND).eq("ref", noticeId).eq("ok", true).order("created_at", { ascending: false });
  if (error) return null;
  const rows = (data ?? []) as { created_at: string }[];
  return { count: rows.length, last: rows[0]?.created_at ?? null };
}

/** Relance un avis de virement encore ouvert. `step` : n° de la relance automatique, null à la main. */
export async function sendPaymentReminder(noticeId: string, step: number | null, now: Date = new Date()): Promise<ReminderOutcome> {
  const db = createAdminClient();
  const none = { sent: 0, noDevice: 0, failed: 0 };
  const fail = (error: string, restaurantId: string | null = null): ReminderOutcome => ({ noticeId, restaurantId, email: "non_envoye", push: none, datesPassed: false, error });

  const nRes = await db.from("ad_payment_notices").select("id, request_id, restaurant_id, kind, expected_cents, structured_ref, confirmed_at, created_at").eq("id", noticeId).maybeSingle();
  const n = nRes.data as NoticeRow | null;
  if (!n) return fail("Avis de virement introuvable.");
  if (n.confirmed_at) return fail("Ce virement est déjà reçu.", n.restaurant_id);
  const [rRes, restRes] = await Promise.all([
    db.from("ad_requests").select("id, status, objective, starts_on, ends_on, requested_by").eq("id", n.request_id).maybeSingle(),
    db.from("restaurants").select("name, owner_id").eq("id", n.restaurant_id).maybeSingle(),
  ]);
  const req = rRes.data as ReqRow | null;
  const rest = restRes.data as { name: string; owner_id: string | null } | null;
  if (!req || !rest) return fail("Demande ou établissement introuvable.", n.restaurant_id);
  if (req.status === "annulee") return fail("Cette demande est annulée.", n.restaurant_id);
  if (n.kind === "initial" && req.status !== "paiement_attendu") return fail("Cette demande n'attend plus de virement.", n.restaurant_id);
  if (n.kind === "initial") {
    const all = await db.from("ad_requests").select("id, seq, status, created_at").eq("restaurant_id", n.restaurant_id);
    const rows = (all.data ?? []) as { id: string; seq: number; status: string; created_at: string }[];
    const mine = rows.find((r) => r.id === req.id);
    const by = mine ? supersededBy({ id: mine.id, createdAt: mine.created_at }, rows.map((r) => ({ id: r.id, seq: r.seq, status: r.status, createdAt: r.created_at }))) : null;
    if (by !== null) return fail(`Remplacée par la demande n°${by} : aucune relance. Annule-la si elle ne sert plus.`, n.restaurant_id);
  }

  const payment = pubConfig().payment;
  const text = reminderText({
    restaurantName: rest.name,
    kind: n.kind,
    objectiveLabel: OBJECTIVE_RESULT[req.objective as Objective]?.label ?? req.objective,
    expectedCents: n.expected_cents,
    ref: n.structured_ref,
    startsOn: req.starts_on,
    endsOn: req.ends_on,
    today: todayBrussels(now),
    payment: payment ?? { holder: "", iban: "", bic: "" },
  });
  // Sans coordonnées bancaires, une relance « fais ton virement » serait fausse : on ne l'envoie pas.
  if (!text.datesPassed && !payment) return fail("Coordonnées bancaires absentes (PUB_PAYMENT_*) : relance non envoyée.", n.restaurant_id);

  const to = await getRestaurantContactEmail(n.restaurant_id, req.requested_by);
  let email: ReminderOutcome["email"];
  if (!to) {
    email = "sans_adresse";
    await alertPlatform(`no_contact_${KIND}`, noticeId, { subject: `Pub — ${rest.name} : aucune adresse pour la relance du virement`, title: "Restaurateur sans adresse e-mail", lines: [`La relance du virement ${n.structured_ref} n'a pas pu partir par e-mail.`] });
  } else if (await alreadySent(KIND, noticeId, to)) {
    // Déjà relancé aujourd'hui (à la main ou par le cron) : ni e-mail ni notification en double.
    return { noticeId, restaurantId: n.restaurant_id, email: "deja_aujourdhui", push: none, datesPassed: text.datesPassed };
  } else {
    const ok = await dispatch(
      to,
      pubUpdateEmail({ restaurantName: rest.name, restaurantId: n.restaurant_id, subject: text.subject, title: text.title, intro: text.intro, rows: text.rows, note: text.note }),
      { key: PAYMENT_REMINDER_KEY, audience: "restaurant", restaurantId: n.restaurant_id, userId: req.requested_by, step },
    );
    await remember(KIND, noticeId, to, ok);
    email = ok ? "parti" : "echec";
  }

  // Notification console : à celui qui a demandé et au propriétaire.
  const push = { ...none };
  const users = [...new Set([req.requested_by, rest.owner_id].filter((u): u is string => !!u))];
  for (const userId of users) {
    const pushId = randomUUID();
    const r = await sendConsolePush(userId, n.restaurant_id, { title: text.push.title, body: text.push.body, url: `/admin/${n.restaurant_id}/pub/${req.id}` }).catch(() => "failed" as const);
    if (r === "sent") push.sent++;
    else if (r === "no_device") push.noDevice++;
    else push.failed++;
    await recordSend({
      id: pushId,
      restaurantId: n.restaurant_id,
      audience: "restaurant",
      userId,
      messageKey: PAYMENT_REMINDER_KEY,
      step,
      channel: "push",
      status: r === "sent" ? "sent" : "failed",
      error: r === "sent" ? null : r === "no_device" ? "Aucun appareil abonné aux notifications" : "Push console refusé (clés VAPID, table ou appareil)",
      subject: text.push.title,
    });
  }
  return { noticeId, restaurantId: n.restaurant_id, email, push, datesPassed: text.datesPassed };
}

export type RemindersReport = { checked: number; sent: ReminderOutcome[]; unreadable: number };

/** Le passage du matin : chaque avis ouvert reçoit la relance qui lui est due (J+2, J+5). */
export async function runPaymentReminders(now: Date = new Date()): Promise<RemindersReport> {
  const db = createAdminClient();
  const { data, error } = await db.from("ad_payment_notices").select("id, created_at").is("confirmed_at", null);
  if (error) throw new Error(`ad_payment_notices : ${error.message}`);
  const report: RemindersReport = { checked: 0, sent: [], unreadable: 0 };
  for (const n of (data ?? []) as { id: string; created_at: string }[]) {
    report.checked++;
    const sent = await remindersSent(n.id);
    // Sans pouvoir compter, on ne relance pas : sinon la même relance repartirait chaque jour.
    if (sent === null) {
      report.unreadable++;
      continue;
    }
    const step = dueReminderStep(n.created_at, now, sent.count, sent.last);
    if (!step) continue;
    const out = await sendPaymentReminder(n.id, step, now);
    // « Plus de virement attendu » (annulée, déjà payée) n'est pas un envoi : on ne le liste pas.
    // Une demande remplacée l'est, pour que le journal du cron dise pourquoi elle se tait.
    if (out.email !== "non_envoye" || /PUB_PAYMENT|Remplacée/.test(out.error ?? "")) report.sent.push(out);
  }
  return report;
}

/** Relances déjà faites par avis (pour /platform/pub). Lecture en échec = carte vide, jamais d'erreur. */
export async function remindersByNotice(noticeIds: string[]): Promise<Map<string, { count: number; last: string }>> {
  const out = new Map<string, { count: number; last: string }>();
  if (!noticeIds.length) return out;
  const { data, error } = await createAdminClient().from("ad_alerts").select("ref, created_at").eq("kind", KIND).eq("ok", true).in("ref", noticeIds);
  if (error) return out;
  for (const r of (data ?? []) as { ref: string; created_at: string }[]) {
    const cur = out.get(r.ref);
    out.set(r.ref, { count: (cur?.count ?? 0) + 1, last: !cur || r.created_at > cur.last ? r.created_at : cur.last });
  }
  return out;
}
