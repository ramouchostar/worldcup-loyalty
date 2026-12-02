// ADR 0109 — la commande planifiée : quelles heures de retrait sont proposées. Logique PURE et testée, LA MÊME à la page, au
// serveur et au retour de la connexion : le serveur calcule les ouvertures à venir (`planPickup`), la page et le serveur en
// tirent les créneaux avec la même fonction (`slotDays`).
//
// Les règles (§2, §3 et points 5 à 7, défauts recommandés) : un créneau tous les quarts d'heure ; le premier à l'ouverture ou
// à maintenant PLUS le temps de préparation ; le dernier 15 minutes avant la fermeture ; aujourd'hui et les deux jours
// suivants ; aucune limite par créneau. Un jour férié belge, le 24 et le 31 décembre n'ont aucun créneau tant que le gérant,
// ou les horaires exceptionnels de la fiche, ne confirment pas l'ouverture. La fiche est lue à l'instant, jamais gardée.

import { addDays } from "../console-journey";
import { brusselsInstant } from "../mission-cancellation";
import type { FicheRead } from "./fiche";
import { evaluateHours, isClosedDay, openSpans, serviceDay, weeklyBase, type Closure } from "./hours";
import { sourceBase, usesOwnHours } from "./hours-source";
import { brusselsDay, isPlanned } from "./order";
import { allClosures, type PageSettings } from "./page-settings";
import { pickupDay, pickupTime } from "./pickup-text";
import { specialDayName } from "./special-days";

export const SLOT_MINUTES = 15;
/** Aujourd'hui et les deux jours suivants. */
export const HORIZON_DAYS = 3;
export const LAST_PICKUP_BEFORE_CLOSE_MINUTES = 15;
export const PREP_DEFAULT_MINUTES = 20;
export const PREP_MIN_MINUTES = 5;
export const PREP_MAX_MINUTES = 180;
/** Les choix proposés au restaurant ; la base accepte tout entier entre le minimum et le maximum. */
export const PREP_CHOICES = [10, 15, 20, 30, 45, 60, 90, 120] as const;
/** Deux commandes planifiées en cours au plus, par compte et par restaurant. La base le garde aussi (déclencheur). */
export const MAX_OPEN_PLANNED = 2;
/** Au-delà de ce délai après l'heure de retrait, une commande jamais clôturée ne compte plus comme « en cours ». */
export const OPEN_PLANNED_STALE_HOURS = 24;

const MINUTE = 60_000;

/** Ce que le restaurant a réglé pour les commandes à l'avance (`site_page_settings`, migration 20261130-1500). */
export type PlanningSettings = {
  /** `false` : la migration n'est pas appliquée. La planification n'existe pas : ni proposée, ni acceptée. */
  ready: boolean;
  /** Le restaurant a coupé les commandes à l'avance. */
  off: boolean;
  prepMinutes: number;
  /** Les jours fériés (et veilles) que le gérant a confirmés ouverts. */
  confirmedDays: string[];
  /** ADR 0109 §8 : au plus ce nombre de commandes à l'avance par quart d'heure ; vide = aucune limite. */
  slotMax?: number | null;
  /** ADR 0109 §8 : la migration 20261202-1500 est appliquée (limite par créneau et annulation par le client). */
  cancelReady?: boolean;
};

export const PLANNING_NOT_READY: PlanningSettings = { ready: false, off: false, prepMinutes: PREP_DEFAULT_MINUTES, confirmedDays: [] };

/** Une ouverture à venir, en instants ISO. `null` : sans borne connue de ce côté. */
export type PickupWindow = { opens: string | null; closes: string | null };
/** Ce que le serveur donne à la page : de quoi calculer les créneaux, rien de plus. */
export type PickupPlan = {
  prepMinutes: number;
  windows: PickupWindow[];
  /** La limite par créneau, quand le restaurant en a réglé une (ADR 0109 §8). */
  slotMax?: number;
  /** Les créneaux (instants ISO) qui ont atteint la limite : jamais proposés. Rempli par `withFullSlots`. */
  full?: string[];
};

export type PlanOutcome =
  | { state: "ouverte"; plan: PickupPlan; fromGoogle: boolean }
  | { state: "non_activee" | "coupee" | "horaires_inconnus" | "aucun_creneau" };

export type Slot = { at: string; time: string };
/** `hiddenFull` : combien de créneaux ouverts sont cachés parce qu'ils sont pleins (ADR 0109 §8). */
export type SlotDay = { day: string; slots: Slot[]; hiddenFull?: number };

/** Les quarts d'heure d'un jour de Bruxelles. L'heure qui n'existe pas (passage à l'heure d'été) n'est jamais proposée. */
const quarterCache = new Map<string, { at: string; time: string; ms: number }[]>();
function quarters(day: string): { at: string; time: string; ms: number }[] {
  const known = quarterCache.get(day);
  if (known) return known;
  const out: { at: string; time: string; ms: number }[] = [];
  for (let m = 0; m < 24 * 60; m += SLOT_MINUTES) {
    const time = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const instant = brusselsInstant(day, time);
    const at = instant.toISOString();
    if (pickupTime(at) !== time || pickupDay(at) !== day) continue;
    out.push({ at, time, ms: instant.getTime() });
  }
  if (quarterCache.size > 32) quarterCache.clear();
  quarterCache.set(day, out);
  return out;
}

/** Les créneaux proposés à l'instant `now`, jour par jour (un jour sans créneau garde sa liste vide). */
export function slotDays(plan: PickupPlan, now: Date): SlotDay[] {
  const prep = plan.prepMinutes * MINUTE;
  const earliest = now.getTime() + prep;
  const windows = plan.windows.map((w) => ({
    from: w.opens ? Date.parse(w.opens) + prep : -Infinity,
    to: w.closes ? Date.parse(w.closes) - LAST_PICKUP_BEFORE_CLOSE_MINUTES * MINUTE : Infinity,
  }));
  const today = brusselsDay(now);
  const full = new Set((plan.full ?? []).map((at) => Date.parse(at)));
  return Array.from({ length: HORIZON_DAYS }, (_, offset) => {
    const day = addDays(today, offset);
    const open = quarters(day).filter((q) => q.ms >= earliest && windows.some((w) => q.ms >= w.from && q.ms <= w.to));
    const slots = open.filter((q) => !full.has(q.ms)).map(({ at, time }) => ({ at, time }));
    return full.size > 0 ? { day, slots, hiddenFull: open.length - slots.length } : { day, slots };
  });
}

/** Le créneau demandé, s'il est proposé à cet instant. Comparé à l'instant près : une heure approchante ne passe pas. */
export function findSlot(days: readonly SlotDay[], at: string): Slot | null {
  const ms = Date.parse(at);
  for (const d of days) for (const s of d.slots) if (Date.parse(s.at) === ms) return s;
  return null;
}

export const firstSlot = (days: readonly SlotDay[]): Slot | null => days.find((d) => d.slots.length > 0)?.slots[0] ?? null;

/** L'heure de lancement en cuisine : le retrait moins le temps de préparation, figée à l'envoi. */
export const kitchenAt = (pickupAt: string, prepMinutes: number): string => new Date(Date.parse(pickupAt) - prepMinutes * MINUTE).toISOString();

/** Les jours dont la fiche annonce des horaires exceptionnels (fenêtre de sept jours de Google). */
export function ficheSpecialDays(read: FicheRead | null): string[] {
  if (!read?.ok) return [];
  return (read.info.currentOpeningHours?.specialDays ?? []).flatMap((s) => {
    const d = s.date;
    return d?.year && d.month && d.day ? [`${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`] : [];
  });
}

/** Les jours fériés (et veilles) sans confirmation, autour de l'horizon : traités comme des jours fermés. */
function unconfirmed(planning: PlanningSettings, onFiche: readonly string[], today: string): Closure[] {
  const out: Closure[] = [];
  for (let offset = -1; offset <= HORIZON_DAYS; offset++) {
    const day = addDays(today, offset);
    if (specialDayName(day) && !planning.confirmedDays.includes(day) && !onFiche.includes(day)) out.push({ from: day, to: day });
  }
  return out;
}

/**
 * Les ouvertures à venir qui peuvent recevoir une commande à l'avance. `read` = la fiche lue à l'instant, ou `null` quand le
 * restaurant montre ses propres horaires. La priorité des sources est celle de la page (`sourceBase`) ; les fermetures
 * saisies passent avant tout, y compris pour les jours suivants.
 */
export function planPickup(s: PageSettings, planning: PlanningSettings, read: FicheRead | null, now: Date = new Date()): PlanOutcome {
  if (!planning.ready) return { state: "non_activee" };
  if (planning.off) return { state: "coupee" };
  const { base, origin } = sourceBase(s, read, now);
  if (base.kind === "unknown") return { state: "horaires_inconnus" };
  // « Fermé » dit par la fiche (temporairement ou non) n'est pas un silence : aucun créneau.
  if (base.kind === "closed") return { state: "aucun_creneau" };
  const today = brusselsDay(now);
  // Les horaires exceptionnels de la fiche ne confirment un jour que si la fiche est la source des horaires.
  const onFiche = origin === "google" ? ficheSpecialDays(read) : [];
  const horizonEnd = brusselsInstant(addDays(today, HORIZON_DAYS), "00:00").getTime();
  const windows: PickupWindow[] = openSpans(base, [...allClosures(s), ...unconfirmed(planning, onFiche, today)])
    .filter((w) => w.end > now.getTime() && w.start < horizonEnd)
    .map((w) => ({
      opens: Number.isFinite(w.start) ? new Date(w.start).toISOString() : null,
      // Une fermeture inconnue, ou bien au-delà des trois jours, ne borne rien.
      closes: w.endKnown && Number.isFinite(w.end) && w.end < horizonEnd + 24 * 60 * MINUTE ? new Date(w.end).toISOString() : null,
    }));
  const plan: PickupPlan = { prepMinutes: planning.prepMinutes, windows, ...(planning.slotMax ? { slotMax: planning.slotMax } : {}) };
  return firstSlot(slotDays(plan, now)) ? { state: "ouverte", plan, fromGoogle: origin === "google" } : { state: "aucun_creneau" };
}

/**
 * Le restaurant a-t-il fermé le moment d'une commande déjà prise ? Une fermeture saisie, ou ses propres horaires qui ne
 * couvrent plus l'heure. Ne lit PAS la fiche Google : un changement fait sur la fiche après la commande n'est pas vu.
 */
export function closedByRestaurantAt(s: PageSettings, at: Date): boolean {
  if (isClosedDay(allClosures(s), serviceDay(at))) return true;
  return usesOwnHours(s) && evaluateHours(weeklyBase(s.weekly!, at), [], at).state !== "ouvert";
}

/** Au-delà de ce délai après l'heure de retrait, l'alerte « jour devenu fermé » n'a plus d'objet. */
const CLOSED_ALERT_PAST_MINUTES = 120;

/** Les commandes à l'avance encore à servir qui tombent maintenant sur un moment fermé : « appelle le client ». */
export function plannedOnClosedDay<T extends { status: string; createdAt: string; pickupAt?: string | null }>(orders: readonly T[], s: PageSettings, now: Date): T[] {
  return orders.filter((o) =>
    isPlanned(o)
    && (o.status === "recue" || o.status === "prete")
    && Date.parse(o.pickupAt!) > now.getTime() - CLOSED_ALERT_PAST_MINUTES * MINUTE
    && closedByRestaurantAt(s, new Date(o.pickupAt!)));
}
