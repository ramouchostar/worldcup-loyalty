import assert from "node:assert/strict";
import { test } from "node:test";
import type { HoursBlock, PlaceOrderingInfo } from "../audit/places";
import type { FicheRead } from "./fiche";
import { ficheView } from "./fiche";
import { NO_SETTINGS, type PageSettings } from "./page-settings";
import {
  HORIZON_DAYS, PLANNING_NOT_READY, PREP_DEFAULT_MINUTES, closedByRestaurantAt, ficheSpecialDays, findSlot, firstSlot, kitchenAt,
  planPickup, plannedOnClosedDay, slotDays, type PickupPlan, type PlanningSettings,
} from "./planning";
import { specialDayName } from "./special-days";
import type { WeeklyHours } from "./weekly-hours";

// Fin novembre 2026 : Bruxelles = UTC + 1. Le 30 novembre 2026 est un lundi, le 25 décembre un vendredi.
const at = (iso: string) => new Date(iso);
const ON: PlanningSettings = { ready: true, off: false, prepMinutes: 20, confirmedDays: [] };

/** Les mêmes services tous les jours, sauf ceux de `closed` (0 = lundi). */
const week = (services: [string, string][], closed: number[] = []): WeeklyHours =>
  Array.from({ length: 7 }, (_, i) => (closed.includes(i) ? [] : services.map(([open, close]) => ({ open, close }))));
const own = (weekly: WeeklyHours, over: Partial<PageSettings> = {}): PageSettings => ({ ...NO_SETTINGS, source: "manual", weekly, ...over });

function open(s: PageSettings, now: Date, planning: PlanningSettings = ON, read: FicheRead | null = null): PickupPlan {
  const out = planPickup(s, planning, read, now);
  assert.equal(out.state, "ouverte", `attendu : ouverte, reçu : ${out.state}`);
  return (out as { plan: PickupPlan }).plan;
}
const times = (plan: PickupPlan, now: Date) => slotDays(plan, now).map((d) => d.slots.map((s) => s.time));
const ends = (list: string[]) => [list[0], list[list.length - 1], list.length];

test("restaurant fermé au matin : trois jours, par quart d'heure, ouverture + préparation, dernier 15 min avant la fermeture", () => {
  const now = at("2026-11-30T07:00:00Z"); // lundi 08:00
  const plan = open(own(week([["11:00", "22:00"]])), now);
  const days = slotDays(plan, now);
  assert.deepEqual(days.map((d) => d.day), ["2026-11-30", "2026-12-01", "2026-12-02"]);
  assert.equal(days.length, HORIZON_DAYS);
  // 11:00 + 20 min = 11:20, donc 11:30 ; fermeture 22:00, dernier 21:45.
  for (const d of days) assert.deepEqual(ends(d.slots.map((s) => s.time)), ["11:30", "21:45", 42], d.day);
  assert.equal(days[0].slots[0].at, "2026-11-30T10:30:00.000Z");
});

test("préparation : le premier créneau suit le délai réglé, à l'ouverture comme à maintenant", () => {
  const morning = at("2026-11-30T07:00:00Z");
  assert.equal(times(open(own(week([["11:00", "22:00"]])), morning, { ...ON, prepMinutes: 15 }), morning)[0][0], "11:15");
  assert.equal(times(open(own(week([["11:00", "22:00"]])), morning, { ...ON, prepMinutes: 60 }), morning)[0][0], "12:00");
  const busy = at("2026-11-30T11:07:00Z"); // 12:07 : + 20 = 12:27, donc 12:30
  assert.equal(times(open(own(week([["11:00", "22:00"]])), busy), busy)[0][0], "12:30");
  // Pile sur un quart d'heure : 12:10 + 20 = 12:30 est encore proposé ; une seconde après, non.
  const exact = at("2026-11-30T11:10:00Z");
  assert.equal(times(open(own(week([["11:00", "22:00"]])), exact), exact)[0][0], "12:30");
  const after = at("2026-11-30T11:10:01Z");
  assert.equal(times(open(own(week([["11:00", "22:00"]])), after), after)[0][0], "12:45");
});

test("deux services : rien entre les deux, chacun avec sa préparation et son dernier retrait", () => {
  const now = at("2026-11-30T07:00:00Z");
  const [today] = times(open(own(week([["11:30", "14:00"], ["18:00", "22:00"]])), now), now);
  assert.deepEqual(today.filter((t) => t >= "13:30" && t <= "18:45"), ["13:30", "13:45", "18:30", "18:45"]);
  assert.equal(today[0], "12:00");
});

test("passage de minuit : le service de la veille donne des heures le lendemain matin, groupées au jour du calendrier", () => {
  const now = at("2026-11-30T22:00:00Z"); // lundi 23:00
  const days = slotDays(open(own(week([["18:00", "02:00"]])), now), now);
  assert.deepEqual(ends(days[0].slots.map((s) => s.time)), ["23:30", "23:45", 2]);
  const tomorrow = days[1].slots.map((s) => s.time);
  assert.equal(tomorrow[0], "00:00");
  assert.ok(tomorrow.includes("01:45") && !tomorrow.includes("02:00") && !tomorrow.includes("12:00"));
  assert.equal(tomorrow.find((t) => t > "02:00"), "18:30");
});

test("changement d'heure : l'heure qui n'existe pas n'est jamais proposée, les instants restent justes", () => {
  // Dimanche 28 mars 2027 : 02:00 devient 03:00.
  const now = at("2027-03-27T20:00:00Z");
  const days = slotDays(open(own(week([["00:00", "00:00"]])), now), now);
  const sunday = days.find((d) => d.day === "2027-03-28")!;
  assert.ok(!sunday.slots.some((s) => s.time.startsWith("02:")));
  assert.equal(sunday.slots.length, 24 * 4 - 4);
  assert.equal(sunday.slots.find((s) => s.time === "03:00")!.at, "2027-03-28T01:00:00.000Z");
  assert.equal(sunday.slots.find((s) => s.time === "12:00")!.at, "2027-03-28T10:00:00.000Z");
  // Retour à l'heure d'hiver, 25 octobre 2026 : chaque heure affichée une seule fois, midi à UTC+1.
  const autumn = at("2026-10-24T10:00:00Z");
  const back = slotDays(open(own(week([["00:00", "00:00"]])), autumn), autumn).find((d) => d.day === "2026-10-25")!;
  assert.equal(back.slots.length, 24 * 4);
  assert.equal(new Set(back.slots.map((s) => s.at)).size, back.slots.length);
  assert.equal(back.slots.find((s) => s.time === "12:00")!.at, "2026-10-25T11:00:00.000Z");
});

test("un jour fermé de la semaine n'a aucun créneau ; une fermeture saisie vide le jour (de 5 h à 5 h)", () => {
  const now = at("2026-11-30T07:00:00Z");
  const closedTuesday = times(open(own(week([["11:00", "22:00"]], [1])), now), now);
  assert.equal(closedTuesday[1].length, 0);
  const holiday = times(open(own(week([["11:00", "22:00"]]), { closures: [{ from: "2026-12-01", to: "2026-12-01" }] }), now), now);
  assert.deepEqual([holiday[0].length > 0, holiday[1].length, holiday[2].length > 0], [true, 0, true]);
  const today = times(open(own(week([["11:00", "22:00"]]), { closedToday: "2026-11-30" }), now), now);
  assert.deepEqual([today[0].length, today[1].length > 0], [0, true]);
  // Une soirée qui finit après minuit appartient à la veille : fermer mardi garde la nuit de lundi à mardi.
  const late = slotDays(open(own(week([["18:00", "02:00"]]), { closures: [{ from: "2026-12-01", to: "2026-12-01" }] }), now), now);
  assert.deepEqual(late[1].slots.map((s) => s.time).filter((t) => t > "01:45"), []);
  assert.ok(late[1].slots.some((s) => s.time === "00:30"));
});

test("jour férié, 24 et 31 décembre : aucun créneau tant que le gérant ne confirme pas", () => {
  const now = at("2026-12-23T07:00:00Z"); // mercredi
  const s = own(week([["11:00", "22:00"]]));
  assert.deepEqual(times(open(s, now), now).map((d) => d.length > 0), [true, false, false]); // 23, 24, 25
  assert.deepEqual(times(open(s, now, { ...ON, confirmedDays: ["2026-12-24"] }), now).map((d) => d.length > 0), [true, true, false]);
  assert.deepEqual(times(open(s, now, { ...ON, confirmedDays: ["2026-12-24", "2026-12-25"] }), now).map((d) => d.length > 0), [true, true, true]);
  const eve = at("2026-12-30T07:00:00Z");
  assert.deepEqual(times(open(s, eve), eve).map((d) => d.length > 0), [true, false, false]); // 30, 31, 1er janvier
  assert.equal(specialDayName("2026-12-24"), "Veille de Noël");
  assert.equal(specialDayName("2026-12-31"), "Saint-Sylvestre");
  assert.equal(specialDayName("2026-12-25"), "Noël");
  assert.equal(specialDayName("2027-03-29"), "Lundi de Pâques");
  assert.equal(specialDayName("2026-12-23"), null);
});

// ─── La fiche Google : ce que la règle sait des jours suivants ───────────────

const date = (day: string) => { const [year, month, d] = day.split("-").map(Number); return { year, month, day: d }; };
const dated = (day: string, from: number, to: number) => ({ open: { date: date(day), hour: from, minute: 0 }, close: { date: date(day), hour: to, minute: 0 } });
const info = (extra: Partial<PlaceOrderingInfo>): PlaceOrderingInfo => ({
  rating: null, reviewsCount: null, businessStatus: "OPERATIONAL", currentOpeningHours: null, regularOpeningHours: null, attributions: [], ...extra,
});
const fiche = (current: HoursBlock | null, extra: Partial<PlaceOrderingInfo> = {}): FicheRead => ({ ok: true, info: info({ currentOpeningHours: current, ...extra }) });

test("fiche : les horaires des sept prochains jours font foi pour les jours suivants, exceptions comprises", () => {
  const now = at("2026-11-30T07:00:00Z");
  // La fiche annonce : mardi fermé (aucune période), mercredi réduit ; les horaires ordinaires disent le contraire.
  const read = fiche(
    { periods: [dated("2026-11-30", 11, 22), dated("2026-12-02", 18, 20)], specialDays: [{ date: date("2026-12-01") }, { date: date("2026-12-02") }] },
    { regularOpeningHours: { periods: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ open: { day, hour: 9 }, close: { day, hour: 23 } })) } },
  );
  const days = times(open(NO_SETTINGS, now, ON, read), now);
  assert.deepEqual(days.map(ends), [["11:30", "21:45", 42], [undefined, undefined, 0], ["18:30", "19:45", 6]]);
});

test("fiche : un jour férié n'ouvre que si la fiche annonce des horaires exceptionnels ce jour-là, et qu'ils ouvrent", () => {
  const now = at("2026-12-23T07:00:00Z");
  const periods = [dated("2026-12-23", 11, 22), dated("2026-12-24", 11, 16), dated("2026-12-25", 11, 22)];
  // Des périodes ordinaires un jour férié ne confirment rien.
  assert.deepEqual(times(open(NO_SETTINGS, now, ON, fiche({ periods })), now).map((d) => d.length > 0), [true, false, false]);
  const confirmed = fiche({ periods, specialDays: [{ date: date("2026-12-24") }] });
  assert.deepEqual(ficheSpecialDays(confirmed), ["2026-12-24"]);
  const days = times(open(NO_SETTINGS, now, ON, confirmed), now);
  assert.deepEqual(days.map((d) => d.length > 0), [true, true, false]);
  assert.equal(days[1][days[1].length - 1], "15:45");
  // Des horaires exceptionnels « fermé » : aucune période, aucun créneau.
  const shut = fiche({ periods: [dated("2026-12-23", 11, 22)], specialDays: [{ date: date("2026-12-24") }] });
  assert.deepEqual(times(open(NO_SETTINGS, now, ON, shut), now).map((d) => d.length > 0), [true, false, false]);
  // Le restaurant montre ses propres horaires : la fiche n'a plus son mot à dire sur ce jour.
  assert.deepEqual(times(open(own(week([["11:00", "22:00"]])), now, ON, confirmed), now).map((d) => d.length > 0), [true, false, false]);
});

test("pas de planification : migration absente, coupée, horaires inconnus, fiche fermée, aucun créneau", () => {
  const now = at("2026-11-30T07:00:00Z");
  const s = own(week([["11:00", "22:00"]]));
  assert.equal(planPickup(s, PLANNING_NOT_READY, null, now).state, "non_activee");
  assert.equal(planPickup(s, { ...ON, off: true }, null, now).state, "coupee");
  assert.equal(planPickup(NO_SETTINGS, ON, { ok: false, cause: "lecture_impossible" }, now).state, "horaires_inconnus");
  assert.equal(planPickup(NO_SETTINGS, ON, null, now).state, "horaires_inconnus");
  const running = { periods: [dated("2026-11-30", 11, 22)] };
  assert.equal(planPickup(NO_SETTINGS, ON, fiche(running, { businessStatus: "CLOSED_TEMPORARILY" }), now).state, "aucun_creneau");
  assert.equal(planPickup(own(week([["11:00", "22:00"]], [0, 1, 2])), ON, null, now).state, "aucun_creneau");
  // Fiche muette et horaires saisis : le repli sert aussi pour les jours suivants.
  const fallback: PageSettings = { ...NO_SETTINGS, weekly: week([["11:00", "22:00"]]) };
  assert.equal(planPickup(fallback, ON, { ok: false, cause: "lecture_impossible" }, now).state, "ouverte");
  assert.equal(PREP_DEFAULT_MINUTES, 20);
});

test("la page et le serveur tirent les mêmes créneaux de la même réponse, et ceux-ci se périment avec l'heure", () => {
  const now = at("2026-11-30T11:00:00Z");
  const view = ficheView(null, now, own(week([["11:00", "22:00"]])), ON);
  const plan = JSON.parse(JSON.stringify(view.plan)) as PickupPlan; // ce que le navigateur reçoit
  const first = firstSlot(slotDays(plan, now))!;
  assert.equal(first.time, "12:30");
  assert.ok(findSlot(slotDays(plan, now), first.at));
  assert.equal(findSlot(slotDays(plan, at("2026-11-30T11:11:00Z")), first.at), null);
  assert.equal(findSlot(slotDays(plan, now), "2026-11-30T11:37:00.000Z"), null); // pas un quart d'heure
  assert.equal(findSlot(slotDays(plan, now), "2026-12-05T11:30:00.000Z"), null); // au-delà de l'horizon
  assert.equal(kitchenAt(first.at, 20), "2026-11-30T11:10:00.000Z");
});

test("ficheView : sans réglage lu, rien de plus qu'avant ; la mention Google accompagne des créneaux tirés de la fiche", () => {
  const now = at("2026-11-30T07:00:00Z");
  const read = fiche({ periods: [dated("2026-11-30", 11, 22), dated("2026-12-01", 11, 22)] });
  assert.ok(!("plan" in ficheView(read, now)));
  assert.equal(ficheView(read, now, NO_SETTINGS, PLANNING_NOT_READY).plan, null);
  const closedToday: PageSettings = { ...NO_SETTINGS, closedToday: "2026-11-30", closures: [{ from: "2026-12-01", to: "2026-12-01" }] };
  const view = ficheView(fiche({ periods: [dated("2026-12-02", 11, 22)] }), now, closedToday, ON);
  assert.equal(view.openness.state, "ferme");
  assert.ok(view.plan);
  assert.equal(view.hoursFromGoogle, true);
});

test("jour devenu fermé : une fermeture saisie ou ses propres horaires changés, jamais une supposition sur la fiche", () => {
  const now = at("2026-11-30T07:00:00Z");
  const order = (pickupAt: string, status = "recue") => ({ id: pickupAt, status, createdAt: "2026-11-29T10:00:00Z", pickupAt });
  const tomorrow = order("2026-12-01T11:30:00.000Z");
  const later = order("2026-12-02T11:30:00.000Z");
  const closed: PageSettings = { ...NO_SETTINGS, closures: [{ from: "2026-12-01", to: "2026-12-01" }] };
  assert.deepEqual(plannedOnClosedDay([tomorrow, later], closed, now), [tomorrow]);
  assert.deepEqual(plannedOnClosedDay([order(tomorrow.pickupAt, "annulee"), order(tomorrow.pickupAt, "retiree")], closed, now), []);
  assert.deepEqual(plannedOnClosedDay([{ ...tomorrow, pickupAt: null }], closed, now), []);
  // Ses horaires ne couvrent plus 12:30 : à appeler.
  assert.equal(closedByRestaurantAt(own(week([["18:00", "22:00"]])), at(tomorrow.pickupAt)), true);
  assert.equal(closedByRestaurantAt(own(week([["11:00", "22:00"]])), at(tomorrow.pickupAt)), false);
  // Horaires de Google : rien n'est affirmé sans fermeture saisie.
  assert.equal(closedByRestaurantAt(NO_SETTINGS, at(tomorrow.pickupAt)), false);
  // Longtemps après l'heure, l'alerte n'a plus d'objet.
  assert.deepEqual(plannedOnClosedDay([order("2026-11-30T03:00:00.000Z")], { ...NO_SETTINGS, closedToday: "2026-11-29" }, now), []);
});
