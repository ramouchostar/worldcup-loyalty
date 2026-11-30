// ADR 0112 §11 — l'avertissement donné à la saisie doit dire la même chose que la publication automatique.

import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPublication } from "../check";
import { offerTitleProblem } from "./offer-title";
import { NO_OFFERINGS } from "./offerings";
import { VARIANTS, compose } from "./phrases";
import type { PromoFacts } from "./types";

test("un titre qui bloque l'article est dit en une phrase", () => {
  for (const [title, why] of [
    ["Menu burger à 9,90 €", /il cite un prix/],
    ["Boisson sans sucre offerte", /promesse de santé/],
    ["Frites sans gluten offertes", /allergènes/],
    ["Menu offert sur www.exemple.be", /un lien/],
  ] as const) assert.match(offerTitleProblem(title) ?? "", why, title);
});

test("un titre ordinaire, ou pas encore écrit, ne dit rien", () => {
  for (const title of ["", "   ", "Frites offertes avec le menu poulet", "2 + 1 sur les wraps !", "-20 % sur les boissons"]) {
    assert.equal(offerTitleProblem(title), null, title);
  }
});

test("même verdict que l'article réellement composé, quels que soient les jours et la version", () => {
  const titles = ["Frites offertes avec le menu poulet", "Menu burger à 9,90 €", "Boisson sans sucre offerte", "2 + 1 sur les wraps !", "9,90 le menu", "Dessert offert."];
  const periods = [
    { startsDay: "2026-12-03", endsDay: "2026-12-03", weekdays: null },
    { startsDay: "2026-12-01", endsDay: "2026-12-31", weekdays: [1, 2, 4] },
  ];
  for (const label of titles) {
    for (const p of periods) {
      const facts: PromoFacts = { kind: "promo", offerId: "x", label, day: p.startsDay, itemId: null, hasConditions: true, ...p };
      for (let variant = 0; variant < VARIANTS; variant++) {
        const refused = checkPublication(compose(facts, { offerings: NO_OFFERINGS, dishId: null, variant }), new Set()).length > 0;
        assert.equal(offerTitleProblem(label) !== null, refused, `${label} (version ${variant})`);
      }
    }
  }
});
