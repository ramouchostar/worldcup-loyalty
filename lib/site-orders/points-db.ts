// ADR 0108 §5 — ce que l'application demande à la base sur les commandes du site quand elle valide un ticket. Service role
// uniquement. FAIL-OPEN : une table ou une colonne absente (migrations pas appliquées) ou une panne se lit « non » — jamais un
// ticket refusé ou retardé parce que la base des commandes du site ne répond pas.

import { createAdminClient } from "../supabase";
import { SITE_ORDER_LIVE_STATUSES, isSameMeal, recentSiteOrderSince, type SiteOrderTimes } from "./points";

/**
 * Ce compte a-t-il, dans ce restaurant, une commande du site (reçue, prête ou retirée) qui tient au même repas (`isSameMeal` :
 * six heures autour de l'envoi ou de la remise ; autour du RETRAIT pour une commande planifiée) ? Alors le ticket qu'il envoie
 * va en revue au lieu d'être validé tout seul (le restaurateur voit « Commande du site récente »). Le sens inverse (commande
 * retirée après un ticket) est gardé par la base. Sans les heures de retrait (migration 20261130-1500), la règle d'avant.
 */
export async function hasRecentSiteOrder(userId: string, restaurantId: string, now: Date = new Date()): Promise<boolean> {
  try {
    const since = recentSiteOrderSince(now);
    const read = (columns: string, filter: string) =>
      createAdminClient()
        .from("site_orders")
        .select(columns)
        .eq("member_id", userId)
        .eq("restaurant_id", restaurantId)
        .in("status", [...SITE_ORDER_LIVE_STATUSES])
        .or(filter)
        .order("created_at", { ascending: false })
        .limit(50);
    const base = `created_at.gte.${since},picked_up_at.gte.${since}`;
    let { data, error } = await read("created_at, picked_up_at, pickup_at", `${base},pickup_at.gte.${since}`);
    if (error && /pickup_at/.test(error.message ?? "")) ({ data, error } = await read("created_at, picked_up_at", base));
    if (error) return false;
    return ((data ?? []) as unknown as SiteOrderTimes[]).some((o) => isSameMeal(o, now));
  } catch {
    return false;
  }
}
