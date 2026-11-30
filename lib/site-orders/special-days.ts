// ADR 0109 §3 — les jours où une commande à l'avance n'est proposée que si l'ouverture est confirmée : les jours fériés
// légaux belges, le 24 et le 31 décembre. Logique PURE et testée.

import { belgianPublicHolidays } from "../forecast";

/** « Noël », « veille de Noël »… ou `null` pour un jour ordinaire (AAAA-MM-JJ). */
export function specialDayName(day: string): string | null {
  if (day.endsWith("-12-24")) return "Veille de Noël";
  if (day.endsWith("-12-31")) return "Saint-Sylvestre";
  return belgianPublicHolidays(Number(day.slice(0, 4))).get(day) ?? null;
}
