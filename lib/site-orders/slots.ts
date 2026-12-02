// ADR 0109 §8 — la limite par créneau : quels créneaux sont pleins. Logique PURE et testée ; les décomptes viennent de la base
// (`db.ts`), aucun appel Google. Un créneau est un instant de retrait (un quart d'heure) ; ce qui compte, ce sont les commandes
// planifiées de cet instant qui ne sont pas annulées.

import { firstSlot, slotDays, type PickupPlan } from "./planning";

export const SLOT_MAX_MIN = 1;
export const SLOT_MAX_MAX = 50;
/** Les choix proposés au restaurant ; la base accepte tout entier entre le minimum et le maximum. */
export const SLOT_MAX_CHOICES = [1, 2, 3, 4, 5, 6, 8, 10] as const;

export const isSlotMax = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= SLOT_MAX_MIN && v <= SLOT_MAX_MAX;

/** Une valeur lue en base : une limite valable, ou `null` (aucune limite). */
export const readSlotMax = (v: unknown): number | null => (isSlotMax(v) ? v : null);

/** Les commandes par instant de retrait (ISO normalisé), les annulées exclues. */
export function slotCounts(rows: readonly { pickup_at: string | null; status: string }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    if (!r.pickup_at || r.status === "annulee") continue;
    const ms = Date.parse(r.pickup_at);
    if (!Number.isFinite(ms)) continue;
    const key = new Date(ms).toISOString();
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

/** Les instants qui ont atteint la limite. */
export const fullSlots = (counts: Readonly<Record<string, number>>, max: number): string[] => Object.keys(counts).filter((at) => counts[at] >= max);

/** Le plan avec les créneaux pleins retirés. Sans limite réglée, le plan ne change pas. */
export function withFullSlots(plan: PickupPlan, counts: Readonly<Record<string, number>>): PickupPlan {
  return plan.slotMax ? { ...plan, full: fullSlots(counts, plan.slotMax) } : plan;
}

/** Il reste des créneaux ouverts, mais tous sont pleins. */
export function allSlotsFull(plan: PickupPlan, now: Date): boolean {
  const days = slotDays(plan, now);
  return firstSlot(days) === null && days.some((d) => (d.hiddenFull ?? 0) > 0);
}
