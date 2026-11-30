// ADR 0109 §6 — ce qui se compte désormais depuis le retrait ou le lancement : le carillon, les alertes, le rapport, les points,
// la purge, la lecture de la console, le secours WhatsApp, le ticket, le panier gardé et l'avis au restaurant.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { proPlannedOrderEmail } from "../email-templates/pro-planned-order";
import { MESSAGES } from "../message-catalog";
import { buildTickets } from "../menu-options/tickets";
import { COLUMNS_58MM, COLUMNS_80MM, paperLines } from "../printing/paper";
import { LAUNCH_CATCH_UP_MS, REPEAT_MS, acknowledge, initialAlert, stepAlert } from "./alert";
import { addToCart, resumeCart, saveCart } from "./cart";
import type { PublicMenu } from "./menu";
import { computeAlerts } from "./nina-alerts";
import { dueAt, isUpcoming, launchAt } from "./order";
import { MAX_OPEN_PLANNED, OPEN_PLANNED_STALE_HOURS } from "./planning";
import { NOTICE_FAILED, NOTICE_NO_ADDRESS, noticeMail, runPlannedNotice, type NoticePorts, type PlannedOrderNotice } from "./planned-notice";
import { SITE_ORDER_TICKET_WINDOW_HOURS, isSameMeal } from "./points";
import { purgeDueFilter } from "./purge";
import { DONE_LIMIT, OPEN_LIMIT, PLANNED_LIMIT_ERROR, consoleReads } from "./queries";
import { buildWeeklyReport, type ReportOrder } from "./report";
import { shouldOfferRescue } from "./rescue";
import type { OrderView } from "./service";
import { buildWhatsAppText } from "./whatsapp";

// Lundi 30 novembre 2026, 12 h à Bruxelles.
const NOW = Date.parse("2026-11-30T11:00:00.000Z");
const min = (n: number) => new Date(NOW + n * 60_000).toISOString();

const order = (id: string, o: Partial<OrderView> = {}): OrderView => ({
  id, number: id.padStart(4, "0"), firstName: `Client${id}`, phone: "0470000000", lines: [], totalCents: 1000, status: "recue",
  createdAt: min(-600), readyAt: null, pickedUpAt: null, cancelledAt: null, cancelReason: null, offerIds: [], ...o,
});
/** Une commande planifiée : retrait dans `pickup` minutes, en cuisine 20 minutes avant. */
const planned = (id: string, pickup: number, o: Partial<OrderView> = {}) => order(id, { pickupAt: min(pickup), kitchenAt: min(pickup - 20), ...o });

test("les heures d'une commande : lancement et heure attendue", () => {
  assert.equal(launchAt(order("1")), min(-600));
  assert.equal(launchAt(planned("1", 60)), min(40));
  assert.equal(dueAt(planned("1", 60)), min(60));
  assert.equal(isUpcoming(planned("1", 60), NOW), true);
  assert.equal(isUpcoming(planned("1", 20), NOW), false); // lancée à l'instant
  assert.equal(isUpcoming(planned("1", 60, { status: "prete" }), NOW), false);
});

// ─── Le carillon ─────────────────────────────────────────────────────────────

test("planifiée qui arrive : un bandeau et un seul son, aucun rappel avant le lancement", () => {
  const first = stepAlert(initialAlert(), [], NOW).state;
  const arrived = stepAlert(first, [planned("1", 180)], NOW + 10_000);
  assert.equal(arrived.ring, true);
  assert.deepEqual([arrived.state.announced, arrived.state.waiting], [["1"], []]);
  const later = stepAlert(arrived.state, [planned("1", 180)], NOW + 10_000 + REPEAT_MS * 4);
  assert.equal(later.ring, false);
  assert.deepEqual(later.state.announced, ["1"]);
  assert.deepEqual(acknowledge(later.state).announced, []);
});

test("planifiée déjà là à l'ouverture : muette, puis le carillon répété à son lancement", () => {
  const night = planned("1", 60); // lancement dans 40 minutes
  let s = stepAlert(initialAlert(), [night], NOW).state;
  assert.deepEqual([s.waiting, s.announced], [[], []]);
  const before = stepAlert(s, [night], NOW + 39 * 60_000);
  assert.equal(before.ring, false);
  const launch = stepAlert(before.state, [night], NOW + 40 * 60_000);
  assert.equal(launch.ring, true);
  assert.deepEqual(launch.state.waiting, ["1"]);
  s = launch.state;
  const again = stepAlert(s, [night], NOW + 40 * 60_000 + REPEAT_MS);
  assert.deepEqual([again.ring, again.state.rings], [true, 2]);
  // « J'ai vu » : elle ne sonne plus.
  const after = stepAlert(acknowledge(again.state), [night], NOW + 50 * 60_000);
  assert.equal(after.ring, false);
});

test("arrivée puis lancement : la commande quitte le bandeau d'arrivée pour « à préparer »", () => {
  const first = stepAlert(initialAlert(), [], NOW).state;
  const arrived = stepAlert(first, [planned("1", 60)], NOW + 1000).state;
  const launch = stepAlert(arrived, [planned("1", 60)], NOW + 41 * 60_000);
  assert.deepEqual([launch.ring, launch.state.announced, launch.state.waiting], [true, [], ["1"]]);
});

test("à l'ouverture : une planifiée déjà lancée sonne ; longtemps après son heure, non ; préparée, jamais", () => {
  const launched = stepAlert(initialAlert(), [planned("1", 5)], NOW);
  assert.deepEqual([launched.ring, launched.state.waiting], [true, ["1"]]);
  const stale = stepAlert(initialAlert(), [planned("2", -LAUNCH_CATCH_UP_MS / 60_000 - 1)], NOW);
  assert.equal(stale.ring, false);
  assert.equal(stepAlert(initialAlert(), [planned("3", 5, { status: "prete" })], NOW).ring, false);
  // Une planifiée envoyée avec un lancement immédiat sonne tout de suite, sans bandeau d'arrivée.
  const now = stepAlert(stepAlert(initialAlert(), [], NOW).state, [planned("4", 20)], NOW + 1000);
  assert.deepEqual([now.ring, now.state.waiting, now.state.announced], [true, ["4"], []]);
});

// ─── Les alertes de Nina ─────────────────────────────────────────────────────

const alerts = (orders: OrderView[], closed: OrderView[] = []) => computeAlerts({ orders, refusals: {}, now: NOW, closed });

test("« attend » : depuis le lancement, jamais depuis l'envoi", () => {
  assert.deepEqual(alerts([planned("1", 180)]), []); // envoyée il y a dix heures, à venir
  assert.deepEqual(alerts([planned("1", 15)]), []); // lancée il y a 5 minutes
  const [a] = alerts([planned("1", 8)]); // lancée il y a 12 minutes
  assert.equal(a.id, "commande_en_attente");
  assert.match(a.title, /attend depuis 12 minutes/);
});

test("heure de retrait passée sans « prête » : dite à part, une seule fois, avec le numéro à appeler", () => {
  const found = alerts([planned("3", -5)]);
  assert.deepEqual(found.map((a) => a.id), ["retrait_depasse"]);
  assert.equal(found[0].title, "La commande de 11:55 n'est pas prête");
  assert.equal(found[0].detail, "N° 0003 (Client3). Passe-la en « prête », ou appelle le 0470000000.");
  assert.equal(found[0].link?.href, "tel:0470000000");
  assert.equal(alerts([planned("1", -5), planned("2", -30)])[0].title, "2 commandes à l'avance ne sont pas prêtes à leur heure");
});

test("« prête depuis 2 heures » : depuis la plus tardive de « prête » et de l'heure de retrait", () => {
  // Prête il y a trois heures, mais le retrait n'était demandé qu'il y a une heure.
  assert.deepEqual(alerts([planned("1", -60, { status: "prete", readyAt: min(-180) })]), []);
  assert.deepEqual(alerts([planned("1", -121, { status: "prete", readyAt: min(-180) })]).map((a) => a.id), ["commande_oubliee"]);
  assert.deepEqual(alerts([planned("1", 120, { status: "prete", readyAt: min(-180) })]), []);
});

test("jour devenu fermé : « appelle le client », en tête", () => {
  const tomorrow = planned("7", 24 * 60);
  const found = alerts([tomorrow], [tomorrow]);
  assert.deepEqual(found.map((a) => a.id), ["jour_ferme"]);
  assert.match(found[0].title, /appelle le client/);
  assert.match(found[0].detail, /N° 0007 \(Client7\), au 0470000000, pour demain à 12:00/);
});

// ─── Le rapport de la semaine ────────────────────────────────────────────────

const row = (id: string, o: Partial<ReportOrder>): ReportOrder => ({ id, status: "retiree", createdAt: min(-60), readyAt: null, totalCents: 1000, lines: [], memberId: null, ...o });
const report = (orders: ReportOrder[]) => buildWeeklyReport({ orders, refusals: [], memberships: [], now: new Date(NOW), planning: true });

test("rapport : une commande compte le jour de son retrait, ses heures de pointe aussi ; demain ne compte pas encore", () => {
  const r = report([
    row("ancienne", { createdAt: "2026-11-22T10:00:00Z", pickupAt: "2026-11-24T17:00:00Z" }), // envoyée avant la fenêtre
    row("demain", { createdAt: min(-60), status: "recue", pickupAt: "2026-12-01T11:00:00Z" }),
    row("ce soir", { createdAt: min(-60), status: "recue", pickupAt: "2026-11-30T18:00:00Z" }),
    row("immediate", { createdAt: "2026-11-30T09:00:00Z" }),
  ]);
  assert.equal(r.received, 3);
  assert.equal(r.pickedUpCents, 2000);
  assert.deepEqual(r.hours.filter((h) => h.count > 0).map((h) => h.hour), [10, 18, 19]);
});

test("rapport : délai « reçue → prête » pour « dès que possible » seul ; part des planifiées prêtes à l'heure", () => {
  const r = report([
    row("a", { createdAt: "2026-11-30T09:00:00Z", readyAt: "2026-11-30T09:12:00Z" }),
    row("b", { createdAt: "2026-11-28T09:00:00Z", pickupAt: "2026-11-29T11:00:00Z", kitchenAt: "2026-11-29T10:40:00Z", readyAt: "2026-11-29T10:58:00Z" }),
    row("c", { createdAt: "2026-11-28T09:00:00Z", pickupAt: "2026-11-29T12:00:00Z", readyAt: "2026-11-29T12:10:00Z" }),
    row("d", { createdAt: "2026-11-28T09:00:00Z", status: "recue", pickupAt: "2026-11-30T10:00:00Z", kitchenAt: "2026-11-30T09:40:00Z" }),
    row("annulée", { createdAt: "2026-11-28T09:00:00Z", status: "annulee", pickupAt: "2026-11-29T12:00:00Z" }),
    row("à venir", { createdAt: "2026-11-28T09:00:00Z", status: "recue", pickupAt: "2026-11-30T18:00:00Z" }),
  ]);
  assert.equal(r.avgReadyMinutes, 12);
  assert.deepEqual(r.onTime, { due: 3, ready: 1 });
  assert.deepEqual(r.problems.map((p) => [p.day, p.text]), [["2026-11-30", "1 commande jamais marquée « prête »"]]);
  assert.ok(!("onTime" in buildWeeklyReport({ orders: [], refusals: [], memberships: [], now: new Date(NOW) })));
});

test("rapport : les nouveaux membres restent comptés à l'envoi, même pour un retrait à venir", () => {
  const r = buildWeeklyReport({
    orders: [row("a", { createdAt: "2026-11-30T09:00:00Z", status: "recue", pickupAt: "2026-12-02T11:00:00Z", memberId: "m1" })],
    refusals: [], memberships: [{ userId: "m1", joinedAt: "2026-11-30T09:01:00Z" }], now: new Date(NOW), planning: true,
  });
  assert.deepEqual([r.received, r.newMembers], [0, 1]);
});

// ─── Les points, la purge ────────────────────────────────────────────────────

const hours = (n: number) => new Date(NOW + n * 3600_000).toISOString();

test("double compte : « dès que possible » comme avant ; planifiée, six heures autour du retrait et non de l'envoi", () => {
  const same = (o: Parameters<typeof isSameMeal>[0]) => isSameMeal(o, new Date(NOW));
  assert.equal(same({ created_at: hours(-5), picked_up_at: null }), true);
  assert.equal(same({ created_at: hours(-7), picked_up_at: null }), false);
  assert.equal(same({ created_at: hours(-30), picked_up_at: hours(-5) }), true);
  // Passée il y a une heure pour après-demain : le ticket d'aujourd'hui est un autre repas.
  assert.equal(same({ created_at: hours(-1), picked_up_at: null, pickup_at: hours(47) }), false);
  assert.equal(same({ created_at: hours(-48), picked_up_at: null, pickup_at: hours(5) }), true);
  assert.equal(same({ created_at: hours(-48), picked_up_at: null, pickup_at: hours(-5) }), true);
  assert.equal(same({ created_at: hours(-48), picked_up_at: null, pickup_at: hours(-7) }), false);
  // Retirée : six heures après la remise.
  assert.equal(same({ created_at: hours(-48), picked_up_at: hours(-5), pickup_at: hours(-9) }), true);
  assert.equal(same({ created_at: hours(-48), picked_up_at: hours(-7), pickup_at: hours(-1) }), false);
});

const MIGRATION = readFileSync(join(__dirname, "../../docs/migrations/20261130-1500-site-order-planning.sql"), "utf8");

test("migration : préalables vérifiés, idempotente, sans policy, les mêmes valeurs que l'application", () => {
  for (const before of ["20261113-2330-site-orders.sql", "20261120-2000-site-orders-member.sql", "20261123-1000-site-order-points.sql", "20261126-2300-site-page-settings.sql"]) {
    assert.ok(MIGRATION.includes(`docs/migrations/${before}`), before);
  }
  assert.ok(!/CREATE POLICY/i.test(MIGRATION));
  assert.ok(!/ADD COLUMN (?!IF NOT EXISTS)/.test(MIGRATION));
  assert.ok(MIGRATION.includes(`INTERVAL '${OPEN_PLANNED_STALE_HOURS} hours'`));
  assert.ok(MIGRATION.includes(`) >= ${MAX_OPEN_PLANNED} THEN`));
  assert.ok(MIGRATION.includes(`'${PLANNED_LIMIT_ERROR}'`));
  // Le défaut du lancement est posé après l'ajout : les commandes déjà là ne sont pas datées d'aujourd'hui.
  assert.ok(MIGRATION.indexOf("UPDATE site_orders SET kitchen_at = created_at") < MIGRATION.indexOf("ALTER COLUMN kitchen_at SET DEFAULT NOW()"));
  assert.ok(!/ADD COLUMN IF NOT EXISTS kitchen_at TIMESTAMPTZ DEFAULT/.test(MIGRATION));
  // Les réglages en dernier : leur présence active la planification.
  const settings = MIGRATION.indexOf("ALTER TABLE site_page_settings");
  assert.ok(settings > MIGRATION.indexOf("CREATE OR REPLACE FUNCTION credit_site_order_points") && settings > MIGRATION.indexOf("CREATE TRIGGER on_site_order_planned_limit"));
  assert.ok(!/CREATE|UPDATE|DROP/.test(MIGRATION.slice(settings)));
});

test("migration : le crédit part du retrait pour une commande planifiée, avec la même fenêtre et les mêmes gardes", () => {
  const fn = MIGRATION.slice(MIGRATION.indexOf("CREATE OR REPLACE FUNCTION credit_site_order_points"));
  assert.ok(/v_from := CASE WHEN v_pickup IS NULL THEN v_created ELSE LEAST\(v_pickup, COALESCE\(v_picked, NOW\(\)\)\) END;/.test(fn));
  assert.ok(fn.includes(`v_from - INTERVAL '${SITE_ORDER_TICKET_WINDOW_HOURS} hours' AND COALESCE(v_picked, NOW()) + INTERVAL '${SITE_ORDER_TICKET_WINDOW_HOURS} hours'`));
  assert.ok(/v_status <> 'retiree'/.test(fn) && /o\.status = 'validated'/.test(fn));
  assert.ok(/ON CONFLICT \(site_order_id\) WHERE reason = 'site_order_points' DO NOTHING/.test(fn));
  assert.ok(/REVOKE ALL ON FUNCTION credit_site_order_points\(UUID\) FROM PUBLIC, anon, authenticated/.test(fn));
});

test("purge : la durée court depuis le retrait, depuis l'envoi pour « dès que possible »", () => {
  assert.equal(purgeDueFilter("2026-10-31T03:00:00.000Z"), "and(pickup_at.is.null,created_at.lt.2026-10-31T03:00:00.000Z),pickup_at.lt.2026-10-31T03:00:00.000Z");
});

// ─── La lecture de la console ────────────────────────────────────────────────

type Call = { columns: string; filters: string[] };
function fakeClient(missing: RegExp | null) {
  const calls: Call[] = [];
  const client = {
    from: () => ({
      select(columns: string) {
        const call: Call = { columns, filters: [] };
        calls.push(call);
        const q = {
          eq: (c: string, v: string) => { call.filters.push(`eq ${c} ${v}`); return q; },
          in: (c: string, v: string[]) => { call.filters.push(`in ${c} ${v.join(",")}`); return q; },
          or: (f: string) => { call.filters.push(`or ${f}`); return q; },
          order: (c: string, o: { ascending: boolean }) => { call.filters.push(`order ${c} ${o.ascending ? "asc" : "desc"}`); return q; },
          limit: (n: number) => { call.filters.push(`limit ${n}`); return q; },
          then: (resolve: (a: unknown) => unknown) => {
            const absent = missing && columns.split(", ").find((c) => missing.test(c));
            return Promise.resolve(absent ? { data: null, error: { code: "42703", message: `column site_orders.${absent} does not exist` } } : { data: [{ id: String(calls.length), created_at: "2026-11-30T10:00:00Z" }], error: null }).then(resolve);
          },
        };
        return q;
      },
    }),
  };
  return { client, calls };
}

test("console : toutes les commandes ouvertes (les plus tardives d'abord) puis les terminées depuis la remise ou l'annulation", async () => {
  const { client, calls } = fakeClient(null);
  const out = await consoleReads(client, "r1", "S");
  assert.equal(out.error, null);
  assert.equal(out.rows.length, 2);
  assert.deepEqual(calls[0].filters, ["eq restaurant_id r1", "in status recue,prete", "order kitchen_at desc", `limit ${OPEN_LIMIT}`]);
  assert.deepEqual(calls[1].filters, ["eq restaurant_id r1", "in status retiree,annulee", "or created_at.gte.S,picked_up_at.gte.S,cancelled_at.gte.S", "order created_at desc", `limit ${DONE_LIMIT}`]);
});

test("console sans la migration : exactement la lecture d'avant ; sans les offres non plus, elle passe encore", async () => {
  const { client, calls } = fakeClient(/^(pickup_at|kitchen_at)$/);
  const out = await consoleReads(client, "r1", "S");
  assert.equal(out.rows.length, 1);
  const last = calls[calls.length - 1];
  assert.deepEqual(last.filters, ["eq restaurant_id r1", "or created_at.gte.S,status.in.(recue,prete)", "order created_at desc", "limit 200"]);
  assert.ok(!/pickup_at|kitchen_at/.test(last.columns) && /offer_ids/.test(last.columns));
  const both = fakeClient(/^(pickup_at|kitchen_at|offer_ids)$/);
  assert.equal((await consoleReads(both.client, "r1", "S")).error, null);
});

// ─── Le client : secours, ticket, panier gardé ───────────────────────────────

test("secours WhatsApp : le message porte le jour et l'heure demandés ; une heure refusée ne l'ouvre jamais", () => {
  const cart = addToCart([], { id: "cola", name: "Cola", priceCents: 250, description: null, allergens: { text: "x", confirmed: false }, imageUrl: null, groups: [] }, {}, 1);
  const text = buildWhatsAppText(cart, "Amina", undefined, [], "mardi 1er décembre à 12:30");
  assert.ok(text.split("\n").includes("Retrait demandé : mardi 1er décembre à 12:30"));
  assert.ok(!/Retrait demandé/.test(buildWhatsAppText(cart, "Amina")));
  for (const code of ["heure_indisponible", "planification_fermee", "planifiees_max", "ferme", "horaires_inconnus"]) assert.equal(shouldOfferRescue(409, code), false, code);
});

test("ticket : le jour et l'heure de retrait en grand sur chaque ticket, absents pour « dès que possible »", () => {
  const lines = [{ name: "Cola", qty: 1, zone: "Comptoir", cents: 250, details: [] }];
  const tickets = buildTickets({ number: "0003", firstName: "Amina", pickup: "", lines, scheduled: { day: "mardi 1er décembre", time: "12:30" } }, { split: true, cashier: true });
  assert.ok(tickets.length > 1);
  for (const columns of [COLUMNS_80MM, COLUMNS_58MM]) {
    for (const t of tickets) {
      const paper = paperLines(t, columns);
      const time = paper.find((l) => l.text === "12:30")!;
      assert.deepEqual([time.width, time.height, time.bold], [2, 2, true]);
      assert.ok(paper.some((l) => l.height === 2 && /RETRAIT MARDI 1ER/.test(l.text)));
    }
  }
  const asap = buildTickets({ number: "0004", firstName: "Amina", pickup: "", lines }, { split: false, cashier: false });
  assert.equal(asap[0].scheduled, null);
  assert.ok(!paperLines(asap[0]).some((l) => /RETRAIT /.test(l.text)));
});

test("panier gardé : l'heure choisie revient avec lui (retour de connexion), jamais sans panier ni illisible", () => {
  const item = { id: "cola", name: "Cola", priceCents: 250, description: null, allergens: { text: "x", confirmed: false }, imageUrl: null, groups: [] };
  const menu: PublicMenu = { restaurant: { id: "r1", name: "Houba", logoUrl: null }, retentionDays: 30, whatsapp: null, categories: [{ name: "Tout", items: [item] }], hidden: 0 };
  const saved = JSON.parse(JSON.stringify(saveCart(addToCart([], item, {}, 1), NOW, min(120))));
  assert.equal(resumeCart(saved, menu, NOW + 1000).pickup, min(120));
  assert.equal(resumeCart({ ...saved, pickup: "bientôt" }, menu, NOW + 1000).pickup, undefined);
  assert.equal(resumeCart({ ...saved, lines: [] }, menu, NOW + 1000).pickup, undefined);
  assert.ok(!("pickup" in saveCart([], NOW)));
});

// ─── L'avis au restaurant ────────────────────────────────────────────────────

const notice: PlannedOrderNotice = {
  restaurantId: "r1", number: "0003", totalCents: 2190, pickupAt: "2026-12-01T11:30:00.000Z", kitchenAt: "2026-12-01T11:10:00.000Z",
  lines: [{ articleId: "a", name: "Menu Tenders", qty: 2, cents: 2190, zone: null, details: [] }],
};
function ports(over: Partial<NoticePorts> = {}) {
  const sent: string[] = [];
  const recorded: string[] = [];
  const base: NoticePorts = {
    contact: async () => "gerant@exemple.be", restaurantName: async () => "Poulet Exemple",
    send: async (to) => { sent.push(to); return true; }, record: async (_r, reason) => { recorded.push(reason); }, now: () => new Date(NOW),
  };
  return { ports: { ...base, ...over }, sent, recorded };
}

test("avis : envoyé au restaurant ; un échec, une panne ou aucune adresse se comptent, sans jamais lever", async () => {
  const ok = ports();
  assert.equal(await runPlannedNotice(ok.ports, notice), "envoye");
  assert.deepEqual([ok.sent, ok.recorded], [["gerant@exemple.be"], []]);
  const none = ports({ contact: async () => null });
  assert.equal(await runPlannedNotice(none.ports, notice), "sans_adresse");
  assert.deepEqual(none.recorded, [NOTICE_NO_ADDRESS]);
  const refused = ports({ send: async () => false });
  assert.equal(await runPlannedNotice(refused.ports, notice), "echec");
  assert.deepEqual(refused.recorded, [NOTICE_FAILED]);
  const broken = ports({ contact: async () => { throw new Error("base en panne"); }, record: async () => { throw new Error("aussi"); } });
  assert.equal(await runPlannedNotice(broken.ports, notice), "echec");
});

test("avis : le jour et l'heure en entier, aucune donnée du client, clé au catalogue", () => {
  const mail = proPlannedOrderEmail(noticeMail(notice, "Poulet Exemple", new Date(NOW)));
  assert.equal(mail.subject, "Commande à l'avance pour mardi 1er décembre à 12:30 (N° 0003)");
  assert.ok(mail.text.includes("2× Menu Tenders") && mail.text.includes("à partir de 12:10"));
  assert.ok(!/0470|Amina/.test(`${mail.text}${mail.html}${mail.subject}`));
  const urgent = noticeMail(notice, "Poulet Exemple", new Date("2026-12-01T11:15:00Z"));
  assert.equal(urgent.startNow, true);
  assert.ok(proPlannedOrderEmail(urgent).text.includes("à préparer maintenant"));
  assert.ok(MESSAGES.some((m) => m.key === "site_order_planned" && m.audience === "restaurant"));
});
