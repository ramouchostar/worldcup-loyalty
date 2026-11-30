// ADR 0112 §11 — pourquoi le titre d'une offre ne donnera pas d'article. Le gérant le lit pendant la saisie : on compose
// l'article avec les mêmes phrases et on lui joue le même contrôle que la publication automatique, pour ne pas tenir une
// seconde liste de mots qui finirait par dire autre chose. PUR : joué dans le navigateur.

import { cleanOfferText } from "../../site-offers/offers";
import { checkPublication, type IssueCode } from "../check";
import { NO_OFFERINGS } from "./offerings";
import { VARIANTS, compose } from "./phrases";
import type { PromoFacts } from "./types";

/** Les refus qu'un titre peut provoquer, dits à propos du titre (le contrôle, lui, parle d'un article à corriger). */
const WHY: Partial<Record<IssueCode, string>> = {
  prix: "il cite un prix",
  sante: "il fait une promesse de santé",
  allergene: "il fait une promesse sur les allergènes",
  lien: "il contient un lien",
  email: "il contient une adresse e-mail",
  telephone: "il contient un numéro de téléphone",
  html: "il ressemble à du code",
  champ_a_remplir: "il reste un champ à remplir",
};

/** « il cite un prix » ; `null` quand le titre ne bloque rien. */
export function offerTitleProblem(title: string): string | null {
  const label = cleanOfferText(title);
  if (label === "") return null;
  // Les jours ne changent rien au refus d'un titre : un jour fixe suffit.
  const day = "2026-01-05";
  const facts: PromoFacts = { kind: "promo", offerId: "", label, day, startsDay: day, endsDay: day, weekdays: null, itemId: null, hasConditions: false };
  const found = new Set<string>();
  for (let variant = 0; variant < VARIANTS; variant++) {
    for (const issue of checkPublication(compose(facts, { offerings: NO_OFFERINGS, dishId: null, variant }), new Set())) {
      const why = WHY[issue.code];
      if (why) found.add(why);
    }
  }
  return found.size > 0 ? [...found].join(", ") : null;
}
