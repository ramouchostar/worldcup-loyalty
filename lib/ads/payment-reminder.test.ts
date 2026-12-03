import { test } from "node:test";
import assert from "node:assert/strict";
import { dueReminderStep, reminderText, type ReminderInput } from "./payment-reminder";

const created = "2026-11-21T20:00:00Z";
const at = (iso: string) => new Date(iso);

test("relance n°1 à J+2, n°2 à J+5, puis plus rien", () => {
  assert.equal(dueReminderStep(created, at("2026-11-23T10:00:00Z"), 0), null); // 1,5 jour
  assert.equal(dueReminderStep(created, at("2026-11-23T21:00:00Z"), 0), 1);
  assert.equal(dueReminderStep(created, at("2026-11-24T10:00:00Z"), 1), null);
  assert.equal(dueReminderStep(created, at("2026-11-27T10:00:00Z"), 1), 2);
  assert.equal(dueReminderStep(created, at("2026-12-20T10:00:00Z"), 2), null);
});

test("une relance à la main compte : pas de doublon automatique", () => {
  // Mehdi a relancé à J+1 : la relance de J+2 ne repart pas, celle de J+5 si.
  assert.equal(dueReminderStep(created, at("2026-11-24T10:00:00Z"), 1), null);
  assert.equal(dueReminderStep(created, at("2026-11-27T10:00:00Z"), 1), 2);
});

test("avis très ancien jamais relancé : une seule relance, pas deux d'un coup", () => {
  assert.equal(dueReminderStep(created, at("2026-12-03T10:00:00Z"), 0), 1);
});

test("deux relances jamais à moins de 2 jours d'écart", () => {
  // Avis du 21/11 relancé le 3/12 : la n°2 attend le 5/12.
  assert.equal(dueReminderStep(created, at("2026-12-04T09:00:00Z"), 1, "2026-12-03T09:00:00Z"), null);
  assert.equal(dueReminderStep(created, at("2026-12-05T09:00:00Z"), 1, "2026-12-03T09:00:00Z"), 2);
});

test("date illisible : rien", () => {
  assert.equal(dueReminderStep("pas une date", at("2026-12-03T10:00:00Z"), 0), null);
});

const base: ReminderInput = {
  restaurantName: "Resto Test",
  kind: "initial",
  objectiveLabel: "Visites",
  expectedCents: 11000,
  ref: "+++999/0000/00097+++",
  startsOn: "2026-11-22",
  endsOn: "2026-12-05",
  today: "2026-12-03",
  payment: { holder: "Boosteats", iban: "BE00123412341234", bic: "GEBABEBB" },
};

test("dates passées (cas réel) : on demande s'il la veut toujours, sans IBAN", () => {
  const t = reminderText(base);
  assert.equal(t.datesPassed, true);
  assert.equal(t.title, "Tu veux toujours ta pub ?");
  assert.match(t.intro, /110,00 €/);
  assert.match(t.intro, /n'a pas démarré/);
  assert.ok(!t.rows.some(([k]) => k === "IBAN"), "pas d'IBAN : on ne pousse pas à payer des dates passées");
  assert.match(t.note, /réponds/);
});

test("dates à venir : il manque le virement, avec l'IBAN et la communication", () => {
  const t = reminderText({ ...base, today: "2026-11-21" });
  assert.equal(t.datesPassed, false);
  assert.equal(t.title, "Il manque ton virement");
  assert.ok(t.rows.some(([k, v]) => k === "IBAN" && v === "BE00 1234 1234 1234"));
  assert.ok(t.rows.some(([, v]) => v === "+++999/0000/00097+++"));
});

test("complément de budget : jamais « dates passées »", () => {
  const t = reminderText({ ...base, kind: "recharge" });
  assert.equal(t.datesPassed, false);
  assert.match(t.intro, /complément de budget/);
});

test("jamais d'euros dans un sens trompeur : le montant est celui attendu", () => {
  for (const today of ["2026-11-21", "2026-12-03"]) {
    const t = reminderText({ ...base, today });
    assert.ok(t.rows.some(([k, v]) => k === "Montant" && v === "110,00 €"));
  }
});
