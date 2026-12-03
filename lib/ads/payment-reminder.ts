import { formatEur } from "./money";
import type { PubRow } from "../email-templates/pub";

// ADR 0086 §2 amendé (2026-12-03) — la relance d'un virement qui n'arrive pas.
// Constat (2026-12-03) : une pub demandée fin novembre ; un seul e-mail est parti, le jour
// même, puis plus rien côté restaurateur pendant 12 jours. Seule la plateforme était alertée
// (« payment_late », J+7). Désormais le restaurateur est relancé deux fois, à J+2 et J+5
// (e-mail + notification console), et Mehdi peut relancer d'un geste sur /platform/pub.
// Logique pure : quand relancer, et quoi dire.

const DAY = 86_400_000;

/** Jours après l'avis de virement où part la relance automatique n°1, n°2. Au-delà : rien (Mehdi décide). */
export const REMINDER_DAYS = [2, 5] as const;

/** Écart minimum entre deux relances (un avis ancien ne reçoit pas ses deux relances deux jours de suite). */
export const MIN_GAP_DAYS = 2;

/**
 * La relance automatique due maintenant, ou null. `sent` = relances déjà faites pour cet avis
 * (automatiques ET à la main : une relance de Mehdi compte, on ne double pas), `lastAt` = la dernière.
 */
export function dueReminderStep(noticeCreatedAt: string, now: Date, sent: number, lastAt: string | null = null): 1 | 2 | null {
  const age = (now.getTime() - Date.parse(noticeCreatedAt)) / DAY;
  if (!Number.isFinite(age)) return null;
  if (lastAt && (now.getTime() - Date.parse(lastAt)) / DAY < MIN_GAP_DAYS) return null;
  let due = 0;
  for (const d of REMINDER_DAYS) if (age >= d) due++;
  if (due <= sent) return null;
  return (sent + 1) as 1 | 2;
}

export type ReminderInput = {
  restaurantName: string;
  kind: "initial" | "recharge";
  objectiveLabel: string;
  expectedCents: number;
  ref: string;
  startsOn: string | null;
  endsOn: string | null;
  /** Jour de Bruxelles, AAAA-MM-JJ. */
  today: string;
  payment: { holder: string; iban: string; bic: string };
};

export type ReminderText = {
  /** Les dates prévues sont passées : on demande s'il la veut toujours (décision de Mehdi, 2026-12-03). */
  datesPassed: boolean;
  subject: string;
  title: string;
  intro: string;
  rows: PubRow[];
  note: string;
  push: { title: string; body: string };
};

const dateFr = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-BE", { day: "numeric", month: "short", timeZone: "UTC" });

export function reminderText(p: ReminderInput): ReminderText {
  const amount = formatEur(p.expectedCents);
  const what = p.kind === "recharge" ? `le complément de budget de ta pub « ${p.objectiveLabel} »` : `ta pub « ${p.objectiveLabel} »`;
  // Un complément s'ajoute à une pub déjà payée : ses dates ne comptent pas.
  const datesPassed = p.kind === "initial" && !!p.startsOn && p.startsOn < p.today;
  const iban = p.payment.iban.replace(/(.{4})/g, "$1 ").trim();

  if (datesPassed) {
    const dates = p.endsOn ? `du ${dateFr(p.startsOn as string)} au ${dateFr(p.endsOn)}` : `à partir du ${dateFr(p.startsOn as string)}`;
    return {
      datesPassed,
      subject: `${p.restaurantName} — tu veux toujours ta pub ?`,
      title: "Tu veux toujours ta pub ?",
      intro: `On n'a pas reçu ton virement de ${amount}, donc ${what} n'a pas démarré. Elle était prévue ${dates}.`,
      rows: [["Montant", amount], ["Communication structurée", p.ref]],
      note: "Si tu la veux toujours, réponds simplement à cet e-mail : on cale de nouvelles dates avec toi avant que tu fasses le virement. Sinon, tu n'as rien à faire.",
      push: { title: "Tu veux toujours ta pub ?", body: `Ton virement de ${amount} n'est pas arrivé : ta pub n'a pas démarré.` },
    };
  }
  const start = p.kind === "initial" && p.startsOn ? ` Elle doit démarrer le ${dateFr(p.startsOn)}.` : "";
  return {
    datesPassed,
    subject: `${p.restaurantName} — ta pub attend ton virement`,
    title: "Il manque ton virement",
    intro: `On n'a pas encore reçu ton virement de ${amount} pour ${what} : elle ne part qu'à son arrivée.${start}`,
    rows: [["Montant", amount], ["Communication structurée", p.ref], ["Bénéficiaire", p.payment.holder], ["IBAN", iban], ["BIC", p.payment.bic]],
    note: "Recopie la communication telle quelle : c'est elle qui relie ton virement à ta pub. Tu as changé d'avis ? Annule la demande depuis ta console, ou réponds à cet e-mail.",
    push: { title: "Ta pub attend ton virement", body: `Il manque ${amount} pour qu'elle parte.` },
  };
}
