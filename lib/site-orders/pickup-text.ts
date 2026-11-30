// ADR 0109 — comment l'heure de retrait se dit : à la page, dans la console, sur le ticket, dans l'e-mail et dans le message
// WhatsApp. Logique PURE et testée, toujours à l'heure de Bruxelles.
//
// Deux familles : « demain à 12:30 » (lu tout de suite, par rapport à maintenant) et « mardi 1er décembre à 12:30 » (lu plus
// tard : e-mail, message, papier).

import { addDays } from "../console-journey";
import { brusselsDay } from "./order";

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Brussels", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const weekdayName = new Intl.DateTimeFormat("fr-BE", { weekday: "long", timeZone: "UTC" });
const dateName = new Intl.DateTimeFormat("fr-BE", { day: "numeric", month: "long", timeZone: "UTC" });

const noon = (day: string) => new Date(`${day}T12:00:00Z`);
export const capital = (s: string): string => s.charAt(0).toLocaleUpperCase("fr-BE") + s.slice(1);

/** « 12:30 », à Bruxelles. */
export const pickupTime = (at: string): string => clock.format(new Date(at));
/** Le jour de retrait (AAAA-MM-JJ) : le jour du calendrier à Bruxelles. */
export const pickupDay = (at: string): string => brusselsDay(new Date(at));

/** « mardi 1er décembre ». */
export const fullDay = (day: string): string => `${weekdayName.format(noon(day))} ${dateName.format(noon(day)).replace(/^1 /, "1er ")}`;

/** « mardi 1er décembre à 12:30 » : ce qui reste juste quand on le lit plus tard. */
export const pickupFull = (at: string): string => `${fullDay(pickupDay(at))} à ${pickupTime(at)}`;

/** « aujourd'hui », « demain », « hier », « mercredi » (dans les six jours qui viennent), sinon « le mardi 1er décembre ». */
export function dayWord(day: string, now: Date): string {
  const today = brusselsDay(now);
  if (day === today) return "aujourd'hui";
  if (day === addDays(today, 1)) return "demain";
  if (day === addDays(today, -1)) return "hier";
  return day > today && day < addDays(today, 7) ? weekdayName.format(noon(day)) : `le ${fullDay(day)}`;
}

/** « Aujourd'hui », « Demain », « Mercredi » : l'étiquette d'un jour. */
export const dayName = (day: string, now: Date): string => capital(dayWord(day, now));

/** « demain à 12:30 ». */
export const pickupWhen = (at: string, now: Date): string => `${dayWord(pickupDay(at), now)} à ${pickupTime(at)}`;
