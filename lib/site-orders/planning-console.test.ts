import assert from "node:assert/strict";
import { test } from "node:test";
import { NO_SETTINGS, type PageSettings } from "./page-settings";
import type { PlanningSettings } from "./planning";
import { holidayQuestions, holidayRows, planPlanningAction, planningView, readPlanningRow } from "./planning-console";
import { capital, dayWord, fullDay, pickupFull, pickupWhen } from "./pickup-text";

const NOW = new Date("2026-12-20T09:00:00Z"); // dimanche 20 décembre
const TODAY = "2026-12-20";
const ON: PlanningSettings = { ready: true, off: false, prepMinutes: 20, confirmedDays: [] };

test("la ligne de réglage : relue sans rien croire, défauts sans ligne", () => {
  assert.deepEqual(readPlanningRow(null), { ...ON, slotMax: null, cancelReady: false });
  assert.deepEqual(readPlanningRow({ prep_minutes: 45, planning_off: true, confirmed_days: ["2026-12-24", "hier", 3] }), { ready: true, off: true, prepMinutes: 45, confirmedDays: ["2026-12-24"], slotMax: null, cancelReady: false });
  for (const bad of [0, 4, 181, 12.5, "30", null]) assert.equal(readPlanningRow({ prep_minutes: bad }).prepMinutes, 20, String(bad));
});

test("jours fériés : nommés en entier, une fermeture l'emporte sur une confirmation", () => {
  const s: PageSettings = { ...NO_SETTINGS, closures: [{ from: "2026-12-25", to: "2026-12-25" }] };
  const rows = holidayRows(s, { ...ON, confirmedDays: ["2026-12-24", "2026-12-25"] }, TODAY, 15);
  assert.deepEqual(rows.map((r) => [r.label, r.state]), [
    ["Veille de Noël, jeudi 24 décembre", "ouvert"],
    ["Noël, vendredi 25 décembre", "ferme"],
    ["Saint-Sylvestre, jeudi 31 décembre", "a_confirmer"],
    ["Nouvel An, vendredi 1er janvier", "a_confirmer"],
  ]);
});

test("la question « ouvres-tu ? » : sept jours, ni répondue ni dite par la fiche, jamais si coupé ou pas activé", () => {
  assert.deepEqual(holidayQuestions(NO_SETTINGS, ON, TODAY).map((q) => q.day), ["2026-12-24", "2026-12-25"]);
  assert.deepEqual(holidayQuestions(NO_SETTINGS, ON, TODAY, ["2026-12-25"]).map((q) => q.day), ["2026-12-24"]);
  assert.deepEqual(holidayQuestions({ ...NO_SETTINGS, closedToday: "2026-12-24" }, { ...ON, confirmedDays: ["2026-12-25"] }, TODAY), []);
  assert.deepEqual(holidayQuestions(NO_SETTINGS, { ...ON, off: true }, TODAY), []);
  assert.deepEqual(holidayQuestions(NO_SETTINGS, { ...ON, ready: false }, TODAY), []);
});

test("couper, rouvrir, régler la préparation ; rien sans la migration", () => {
  assert.deepEqual(planPlanningAction({ action: "off", off: true }, NO_SETTINGS, ON, NOW), { ok: true, patch: { planning_off: true } });
  assert.deepEqual(planPlanningAction({ action: "prep", minutes: 30 }, NO_SETTINGS, ON, NOW), { ok: true, patch: { prep_minutes: 30 } });
  for (const bad of [{ action: "prep", minutes: 2 }, { action: "prep", minutes: "30" }, { action: "off", off: "oui" }, { action: "autre" }, null]) {
    assert.equal(planPlanningAction(bad, NO_SETTINGS, ON, NOW).ok, false, JSON.stringify(bad));
  }
  const off = planPlanningAction({ action: "off", off: true }, NO_SETTINGS, { ...ON, ready: false }, NOW);
  assert.deepEqual([off.ok, !off.ok && off.status], [false, 503]);
});

test("répondre « Ouvert » confirme le jour et retire sa fermeture ; « Fermé » le ferme ; les jours passés sont oubliés", () => {
  const closedThatDay: PageSettings = { ...NO_SETTINGS, closures: [{ from: "2026-12-24", to: "2026-12-24" }] };
  assert.deepEqual(planPlanningAction({ action: "holiday", day: "2026-12-24", open: true }, closedThatDay, { ...ON, confirmedDays: ["2026-11-11"] }, NOW),
    { ok: true, patch: { confirmed_days: ["2026-12-24"], closures: [] } });
  assert.deepEqual(planPlanningAction({ action: "holiday", day: "2026-12-25", open: false }, NO_SETTINGS, { ...ON, confirmedDays: ["2026-12-25"] }, NOW),
    { ok: true, patch: { confirmed_days: [], closures: [{ from: "2026-12-25", to: "2026-12-25" }] } });
  const week: PageSettings = { ...NO_SETTINGS, closures: [{ from: "2026-12-23", to: "2026-12-27" }] };
  const refused = planPlanningAction({ action: "holiday", day: "2026-12-24", open: true }, week, ON, NOW);
  assert.deepEqual([refused.ok, !refused.ok && refused.status], [false, 409]);
  for (const day of ["2026-12-23", "2026-11-11", "demain"]) assert.equal(planPlanningAction({ action: "holiday", day, open: true }, NO_SETTINGS, ON, NOW).ok, false, day);
});

test("l'écran des réglages garde la préparation en place dans les choix", () => {
  const view = planningView(NO_SETTINGS, { ...ON, prepMinutes: 25 }, NOW);
  assert.ok(view.prepChoices.includes(25) && view.prepChoices.includes(20));
  assert.equal(planningView(NO_SETTINGS, { ...ON, ready: false }, NOW).holidays.length, 0);
});

test("les heures dites : par rapport à maintenant à l'écran, en entier quand on lit plus tard", () => {
  const now = new Date("2026-11-30T07:00:00Z");
  assert.equal(pickupWhen("2026-11-30T11:30:00.000Z", now), "aujourd'hui à 12:30");
  assert.equal(pickupWhen("2026-12-01T11:30:00.000Z", now), "demain à 12:30");
  assert.equal(pickupWhen("2026-12-02T11:30:00.000Z", now), "mercredi à 12:30");
  assert.equal(pickupWhen("2026-11-29T11:30:00.000Z", now), "hier à 12:30");
  assert.equal(pickupWhen("2026-12-08T11:30:00.000Z", now), "le mardi 8 décembre à 12:30");
  assert.equal(pickupFull("2026-12-01T11:30:00.000Z"), "mardi 1er décembre à 12:30");
  assert.equal(fullDay("2027-01-01"), "vendredi 1er janvier");
  assert.equal(dayWord("2026-11-30", now), "aujourd'hui");
  assert.equal(capital("demain à 12:30"), "Demain à 12:30");
});
