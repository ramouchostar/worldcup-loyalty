// ADR 0109 §8 — la limite par créneau et l'annulation par le client : les règles pures.

import assert from "node:assert/strict";
import { test } from "node:test";
import { stepAlert, initialAlert } from "./alert";
import { cancelOwnOrder, cancelVerdict, mineView, type CancelRow, type ClientCancelDb, type MineRow } from "./client-cancel";
import { computeAlerts } from "./nina-alerts";
import { slotDays, type PickupPlan } from "./planning";
import { planPlanningAction, planningView, readPlanningRow } from "./planning-console";
import { NO_SETTINGS } from "./page-settings";
import { allSlotsFull, fullSlots, slotCounts, withFullSlots } from "./slots";
import type { OrderView } from "./service";

const NOW = new Date("2026-11-30T11:00:00.000Z"); // lundi 12 h à Bruxelles
const iso = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000).toISOString();

// ─── La limite par créneau ───────────────────────────────────────────────────

const plan = (extra: Partial<PickupPlan> = {}): PickupPlan => ({
  prepMinutes: 20, windows: [{ opens: iso(0), closes: iso(180) }], ...extra,
});

test("les décomptes ignorent les annulées et les « dès que possible »", () => {
  const counts = slotCounts([
    { pickup_at: iso(60), status: "recue" },
    { pickup_at: iso(60), status: "prete" },
    { pickup_at: iso(60), status: "annulee" },
    { pickup_at: null, status: "recue" },
    { pickup_at: iso(75), status: "retiree" },
  ]);
  assert.deepEqual(counts, { [iso(60)]: 2, [iso(75)]: 1 });
  assert.deepEqual(fullSlots(counts, 2), [iso(60)]);
  assert.deepEqual(fullSlots(counts, 3), []);
});

test("un créneau plein n'est plus proposé, les autres restent, et la page sait combien sont cachés", () => {
  const base = plan({ slotMax: 2 });
  const before = slotDays(base, NOW)[0].slots.map((s) => s.at);
  assert.ok(before.includes(iso(60)));
  const withFull = withFullSlots(base, { [iso(60)]: 2, [iso(75)]: 1 });
  const today = slotDays(withFull, NOW)[0];
  assert.equal(today.slots.some((s) => s.at === iso(60)), false);
  assert.equal(today.slots.some((s) => s.at === iso(75)), true);
  assert.equal(today.hiddenFull, 1);
  // Sans limite, le plan ne change pas : aucun champ de plus.
  assert.deepEqual(withFullSlots(plan(), { [iso(60)]: 9 }), plan());
  assert.equal("hiddenFull" in slotDays(plan(), NOW)[0], false);
});

test("tous les créneaux pleins se distinguent de « aucun créneau »", () => {
  const counts: Record<string, number> = {};
  for (const day of slotDays(plan({ slotMax: 1 }), NOW)) for (const s of day.slots) counts[s.at] = 1;
  const full = withFullSlots(plan({ slotMax: 1 }), counts);
  assert.equal(allSlotsFull(full, NOW), true);
  assert.equal(allSlotsFull(plan({ slotMax: 1 }), NOW), false);
  assert.equal(allSlotsFull({ prepMinutes: 20, windows: [], slotMax: 1 }, NOW), false); // fermé : pas « plein »
});

test("le réglage : lu avec sa colonne, écrit entre 1 et 50, vide = aucune limite, refusé sans la migration", () => {
  assert.deepEqual([readPlanningRow({ slot_max: 3 }).slotMax, readPlanningRow({ slot_max: 3 }).cancelReady], [3, true]);
  assert.deepEqual([readPlanningRow({ slot_max: null }).slotMax, readPlanningRow({ slot_max: null }).cancelReady], [null, true]);
  assert.deepEqual([readPlanningRow({}).slotMax, readPlanningRow({}).cancelReady], [null, false]);
  assert.equal(readPlanningRow({ slot_max: 99 }).slotMax, null);
  const on = readPlanningRow({ slot_max: null });
  const go = (b: unknown, p = on) => planPlanningAction(b, NO_SETTINGS, p, NOW);
  assert.deepEqual(go({ action: "slot", max: 4 }), { ok: true, patch: { slot_max: 4 } });
  assert.deepEqual(go({ action: "slot", max: null }), { ok: true, patch: { slot_max: null } });
  for (const bad of [0, 51, 2.5, "3", undefined]) assert.equal(go({ action: "slot", max: bad }).ok, false);
  const refused = go({ action: "slot", max: 3 }, readPlanningRow({}));
  assert.deepEqual([refused.ok, !refused.ok && refused.status], [false, 503]);
  const view = planningView(NO_SETTINGS, readPlanningRow({ slot_max: 7 }), NOW);
  assert.deepEqual([view.slotMax, view.slotReady, view.slotChoices.includes(7)], [7, true, true]);
});

// ─── L'annulation par le client ──────────────────────────────────────────────

const row = (o: Partial<CancelRow> = {}): CancelRow => ({ member_id: "m1", status: "recue", pickup_at: iso(120), kitchen_at: iso(100), ...o });

test("annulable : la sienne, reçue, planifiée, avant « En cuisine à »", () => {
  assert.equal(cancelVerdict(row(), "m1", NOW), "ok");
  assert.equal(cancelVerdict(row({ kitchen_at: iso(1) }), "m1", NOW), "ok");
});

test("jamais : la commande d'un autre compte, lancée, avancée par le restaurant, déjà annulée ou « dès que possible »", () => {
  assert.equal(cancelVerdict(row(), "m2", NOW), "introuvable");
  assert.equal(cancelVerdict(row({ member_id: null }), "m1", NOW), "introuvable");
  assert.equal(cancelVerdict(null, "m1", NOW), "introuvable");
  assert.equal(cancelVerdict(row({ kitchen_at: iso(0) }), "m1", NOW), "cuisine_commencee"); // à l'instant près
  assert.equal(cancelVerdict(row({ kitchen_at: iso(-30) }), "m1", NOW), "cuisine_commencee");
  assert.equal(cancelVerdict(row({ status: "prete" }), "m1", NOW), "plus_possible");
  assert.equal(cancelVerdict(row({ status: "retiree" }), "m1", NOW), "plus_possible");
  assert.equal(cancelVerdict(row({ status: "annulee" }), "m1", NOW), "deja_annulee");
  assert.equal(cancelVerdict(row({ pickup_at: null, kitchen_at: null }), "m1", NOW), "pas_planifiee");
});

class MemCancelDb implements ClientCancelDb {
  cancelled: string[] = [];
  /** Le restaurant passe la commande à « prête » entre la lecture et l'écriture. */
  racing: Partial<CancelRow> | null = null;
  constructor(public current: CancelRow & { id: string }) {}
  async find() { return this.current; }
  async cancel() {
    if (this.racing) { this.current = { ...this.current, ...this.racing }; return false; }
    this.cancelled.push(this.current.id);
    return true;
  }
  async listOpen(): Promise<MineRow[]> { return []; }
}

test("annuler : la commande est annulée ; un conflit au même instant dit ce qui s'est passé, jamais un succès", async () => {
  const db = new MemCancelDb({ id: "o1", ...row() });
  assert.deepEqual(await cancelOwnOrder(db, "r1", "m1", "o1", NOW), { ok: true });
  assert.deepEqual(db.cancelled, ["o1"]);

  const race = new MemCancelDb({ id: "o2", ...row() });
  race.racing = { status: "prete" };
  const lost = await cancelOwnOrder(race, "r1", "m1", "o2", NOW);
  assert.ok(!lost.ok);
  if (!lost.ok) assert.deepEqual([lost.status, lost.code], [409, "plus_possible"]);
  assert.deepEqual(race.cancelled, []);

  const late = new MemCancelDb({ id: "o3", ...row({ kitchen_at: iso(-1) }) });
  const tooLate = await cancelOwnOrder(late, "r1", "m1", "o3", NOW);
  assert.ok(!tooLate.ok);
  if (!tooLate.ok) assert.deepEqual([tooLate.status, tooLate.code], [409, "cuisine_commencee"]);

  const other = await cancelOwnOrder(new MemCancelDb({ id: "o4", ...row({ member_id: "m2" }) }), "r1", "m1", "o4", NOW);
  assert.ok(!other.ok);
  if (!other.ok) assert.equal(other.status, 404);
});

test("« Mes commandes à venir » : le bouton seulement si la migration est là et la cuisine pas lancée ; ni prénom, ni prix, ni points", () => {
  const r: MineRow = { id: "o1", number: 7, lines: [{ name: "Tenders", qty: 2, cents: 900, zone: null, details: [] }], created_at: iso(-60), ...row() };
  const v = mineView(r, NOW, true)!;
  assert.deepEqual([v.number, v.canCancel, v.lines], ["0007", true, ["2× Tenders"]]);
  assert.ok(v.cancelUntil);
  assert.equal(mineView(r, NOW, false)!.canCancel, false);
  assert.equal(mineView({ ...r, kitchen_at: iso(-5) }, NOW, true)!.canCancel, false);
  assert.equal(mineView({ ...r, status: "annulee" }, NOW, true), null);
  assert.deepEqual(Object.keys(v).sort(), ["canCancel", "cancelUntil", "id", "kitchenAt", "lines", "number", "pickupAt", "status"]);
});

// ─── Ce que voit la console ──────────────────────────────────────────────────

const view = (id: string, o: Partial<OrderView> = {}): OrderView => ({
  id, number: id.padStart(4, "0"), firstName: "Mehdi", phone: "0470000000", lines: [{ articleId: "t", name: "Tenders", qty: 2, cents: 900, zone: null, details: [] }],
  totalCents: 900, status: "recue", createdAt: iso(-600), readyAt: null, pickedUpAt: null, cancelledAt: null, cancelReason: null, offerIds: [],
  pickupAt: iso(300), kitchenAt: iso(280), ...o,
});
const cancelledByClient = (id: string, o: Partial<OrderView> = {}) => view(id, { status: "annulee", cancelledAt: iso(-10), cancelledBy: "client", ...o });

test("alerte : une annulation du client se dit, avec les plats, jusqu'à l'heure de retrait", () => {
  const found = computeAlerts({ orders: [cancelledByClient("7")], refusals: {}, now: NOW.getTime() });
  assert.deepEqual(found.map((a) => a.id), ["annulee_client"]);
  assert.match(found[0].detail, /N° 0007 \(Mehdi\).*2× Tenders/);
  // Pas de téléphone du client dans l'alerte.
  assert.doesNotMatch(found[0].detail, /0470/);
  // Une annulation du restaurant n'est pas une alerte ; passé l'heure de retrait ou 12 h, elle se tait.
  assert.deepEqual(computeAlerts({ orders: [cancelledByClient("8", { cancelledBy: "restaurant" })], refusals: {}, now: NOW.getTime() }), []);
  assert.deepEqual(computeAlerts({ orders: [cancelledByClient("9", { pickupAt: iso(-5), kitchenAt: iso(-25) })], refusals: {}, now: NOW.getTime() }), []);
  assert.deepEqual(computeAlerts({ orders: [cancelledByClient("10", { cancelledAt: iso(-13 * 60) })], refusals: {}, now: NOW.getTime() }), []);
});

test("carillon : une annulation du client sonne UNE fois, jamais à l'ouverture de la page, et n'attend aucun « J'ai vu »", () => {
  const open = view("1");
  let step = stepAlert(initialAlert(), [open], NOW.getTime());
  assert.equal(step.ring, false);
  // L'annulation arrive pendant que la page est ouverte.
  step = stepAlert(step.state, [cancelledByClient("1")], NOW.getTime() + 30_000);
  assert.deepEqual([step.ring, step.state.waiting], [true, []]);
  // Plus de rappel.
  const later = stepAlert(step.state, [cancelledByClient("1")], NOW.getTime() + 120_000);
  assert.equal(later.ring, false);
  // Une annulation déjà là à l'ouverture ne sonne pas.
  assert.equal(stepAlert(initialAlert(), [cancelledByClient("2")], NOW.getTime()).ring, false);
});
