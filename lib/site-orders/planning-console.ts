// ADR 0109 — l'écran « Commandes à l'avance » de la console et la question des jours fériés : ce qu'ils montrent et ce qu'un
// geste écrit. Logique PURE et testée ; les lectures et écritures sont faites par la route
// (`app/api/admin/site-orders/planning/route.ts`). Aucun contenu Google n'est écrit.

import { addDays } from "../console-journey";
import { isClosedDay, serviceDay, type Closure } from "./hours";
import { addClosure, allClosures, closureLabel, isDay, removeClosure, type PageSettings } from "./page-settings";
import { PREP_CHOICES, PREP_DEFAULT_MINUTES, PREP_MAX_MINUTES, PREP_MIN_MINUTES, type PlanningSettings } from "./planning";
import { capital, fullDay } from "./pickup-text";
import { specialDayName } from "./special-days";
import { SLOT_MAX_CHOICES, SLOT_MAX_MAX, SLOT_MAX_MIN, isSlotMax, readSlotMax } from "./slots";

/** La question « ouvres-tu ? » est posée à partir de six jours avant : la fenêtre où la fiche Google sait répondre. */
export const QUESTION_DAYS = 7;
/** La liste de l'écran de réglage. */
export const HOLIDAY_LIST_DAYS = 75;

/** Une ligne de `site_page_settings`, relue sans rien croire. Pas de ligne = les réglages par défaut. */
export function readPlanningRow(row: unknown): PlanningSettings {
  const r = (typeof row === "object" && row !== null ? row : {}) as { prep_minutes?: unknown; planning_off?: unknown; confirmed_days?: unknown; slot_max?: unknown };
  const prep = typeof r.prep_minutes === "number" && Number.isInteger(r.prep_minutes) && r.prep_minutes >= PREP_MIN_MINUTES && r.prep_minutes <= PREP_MAX_MINUTES
    ? r.prep_minutes : PREP_DEFAULT_MINUTES;
  return {
    ready: true,
    off: r.planning_off === true,
    prepMinutes: prep,
    confirmedDays: Array.isArray(r.confirmed_days) ? r.confirmed_days.filter(isDay) : [],
    // La colonne `slot_max` (migration 20261202-1500) n'est lue que si elle existe : la ligne la porte alors, même vide.
    slotMax: readSlotMax(r.slot_max),
    cancelReady: "slot_max" in r,
  };
}

export type HolidayState = "a_confirmer" | "ouvert" | "ferme";
/** `label` : « Noël, vendredi 25 décembre ». */
export type HolidayRow = { day: string; label: string; state: HolidayState };

/** Les jours fériés et veilles des `days` prochains jours, aujourd'hui compris. Une fermeture saisie l'emporte. */
export function holidayRows(s: PageSettings, planning: PlanningSettings, today: string, days: number = HOLIDAY_LIST_DAYS): HolidayRow[] {
  const closures = allClosures(s);
  const out: HolidayRow[] = [];
  for (let offset = 0; offset < days; offset++) {
    const day = addDays(today, offset);
    const name = specialDayName(day);
    if (!name) continue;
    const state: HolidayState = isClosedDay(closures, day) ? "ferme" : planning.confirmedDays.includes(day) ? "ouvert" : "a_confirmer";
    out.push({ day, label: `${capital(name)}, ${fullDay(day)}`, state });
  }
  return out;
}

/** Les questions à poser maintenant : ni répondues, ni déjà dites par les horaires exceptionnels de la fiche. */
export function holidayQuestions(s: PageSettings, planning: PlanningSettings, today: string, onFiche: readonly string[] = []): HolidayRow[] {
  if (!planning.ready || planning.off) return [];
  return holidayRows(s, planning, today, QUESTION_DAYS).filter((h) => h.state === "a_confirmer" && !onFiche.includes(h.day));
}

export type PlanningView = {
  /** `false` : la migration n'est pas appliquée. */
  ready: boolean;
  off: boolean;
  prepMinutes: number;
  prepChoices: number[];
  /** La limite par créneau réglée (`null` = aucune) et les choix proposés ; `slotReady` faux : migration pas appliquée. */
  slotMax: number | null;
  slotChoices: number[];
  slotReady: boolean;
  holidays: HolidayRow[];
  /** Les fermetures saisies à venir. */
  closures: (Closure & { label: string })[];
};

export function planningView(s: PageSettings, planning: PlanningSettings, now: Date): PlanningView {
  const today = serviceDay(now);
  return {
    ready: planning.ready,
    off: planning.off,
    prepMinutes: planning.prepMinutes,
    // La valeur en place reste proposée, même si elle n'est pas dans la liste.
    prepChoices: [...new Set<number>([...PREP_CHOICES, planning.prepMinutes])].sort((a, b) => a - b),
    slotMax: planning.slotMax ?? null,
    slotChoices: [...new Set<number>([...SLOT_MAX_CHOICES, ...(planning.slotMax ? [planning.slotMax] : [])])].sort((a, b) => a - b),
    slotReady: planning.cancelReady === true,
    holidays: planning.ready ? holidayRows(s, planning, today) : [],
    closures: s.closures.filter((c) => c.to >= today).map((c) => ({ ...c, label: closureLabel(c) })),
  };
}

export type PlanningPatch = Partial<{ planning_off: boolean; prep_minutes: number; slot_max: number | null; confirmed_days: string[]; closures: Closure[]; closed_today: string | null }>;
export type PlanningPlan = { ok: true; patch: PlanningPatch } | { ok: false; status: number; error: string };

const refused = (error: string, status = 400): PlanningPlan => ({ ok: false, status, error });

/** Ce qu'un geste écrit : couper ou rouvrir, régler le temps de préparation, répondre pour un jour férié. */
export function planPlanningAction(body: unknown, s: PageSettings, planning: PlanningSettings, now: Date): PlanningPlan {
  if (typeof body !== "object" || body === null) return refused("Requête invalide.");
  const b = body as Record<string, unknown>;
  if (!planning.ready) return refused("Les commandes à l'avance ne sont pas encore activées.", 503);
  if (b.action === "off") return typeof b.off === "boolean" ? { ok: true, patch: { planning_off: b.off } } : refused("Requête invalide.");
  if (b.action === "prep") {
    const m = b.minutes;
    if (typeof m !== "number" || !Number.isInteger(m) || m < PREP_MIN_MINUTES || m > PREP_MAX_MINUTES) {
      return refused(`Le temps de préparation va de ${PREP_MIN_MINUTES} à ${PREP_MAX_MINUTES} minutes.`);
    }
    return { ok: true, patch: { prep_minutes: m } };
  }
  if (b.action === "slot") {
    // Vide = aucune limite. Baisser la limite ne touche pas les commandes déjà prises (ADR 0109 §8).
    if (!planning.cancelReady) return refused("La limite par créneau n'est pas encore activée.", 503);
    const n = b.max;
    if (n === null) return { ok: true, patch: { slot_max: null } };
    if (!isSlotMax(n)) return refused(`La limite va de ${SLOT_MAX_MIN} à ${SLOT_MAX_MAX} commandes par quart d'heure.`);
    return { ok: true, patch: { slot_max: n } };
  }
  if (b.action !== "holiday" || typeof b.open !== "boolean") return refused("Requête invalide.");
  const today = serviceDay(now);
  const day = b.day;
  if (!isDay(day) || !specialDayName(day) || day < today) return refused("Ce jour n'est plus à confirmer. Recharge la page.");
  const kept = planning.confirmedDays.filter((d) => d >= today && d !== day);
  if (b.open) {
    // « Ouvert » retire la fermeture de ce seul jour ; une fermeture de plusieurs jours se retire là où elle a été posée.
    const closures = removeClosure(s.closures, { from: day, to: day });
    if (isClosedDay(closures, day)) return refused("Ce jour fait partie d'une fermeture de plusieurs jours : retire-la dans « Mes horaires ».", 409);
    return { ok: true, patch: { confirmed_days: [...kept, day].sort(), closures, ...(s.closedToday === day ? { closed_today: null } : {}) } };
  }
  if (isClosedDay(s.closures, day)) return { ok: true, patch: { confirmed_days: kept } };
  const added = addClosure(s.closures, { from: day, to: day }, today);
  return added.ok ? { ok: true, patch: { confirmed_days: kept, closures: added.value } } : refused(added.message);
}
