// ADR 0108 §5 — une commande du site retirée rapporte ses points. Les points se créditent DANS LA BASE (déclencheur sur
// `site_orders`, migration 20261123-1000) ; ce fichier ne garde que ce que l'application partage avec elle : la fenêtre « même
// repas » et le motif de revue du ticket. Logique PURE et testée.

/**
 * Un ticket de caisse et une commande du site du MÊME compte, dans le MÊME restaurant, à moins de six heures l'un de l'autre,
 * sont lus comme un seul repas : le second ne rapporte pas de points. Même valeur que la migration (`INTERVAL '6 hours'`) : si
 * l'une change, l'autre change.
 */
export const SITE_ORDER_TICKET_WINDOW_HOURS = 6;

/** Le motif de revue d'un ticket envoyé peu après une commande du site (affiché au restaurateur, orders/page.tsx). */
export const SITE_ORDER_RECENT_FLAG = "site_order_recent";

/** La raison du crédit dans le registre `point_transactions`. */
export const SITE_ORDER_POINTS_REASON = "site_order_points";

/** À partir de quand une commande du site compte comme « récente » pour un ticket envoyé à `now` (ISO, pour une requête). */
export const recentSiteOrderSince = (now: Date): string => new Date(now.getTime() - SITE_ORDER_TICKET_WINDOW_HOURS * 3600 * 1000).toISOString();

/** Les états d'une commande du site qui comptent comme « un repas en cours ou fait » : tout sauf annulée. */
export const SITE_ORDER_LIVE_STATUSES = ["recue", "prete", "retiree"] as const;

/** Les heures d'une commande telles que la base les rend. `pickup_at` absent ou vide : « dès que possible ». */
export type SiteOrderTimes = { created_at: string; picked_up_at: string | null; pickup_at?: string | null };

/**
 * Un ticket envoyé à `now` est-il probablement le repas de cette commande ?
 *  - « dès que possible » : commande envoyée ou retirée dans les six dernières heures ;
 *  - planifiée (ADR 0109 §6) : de six heures avant le retrait (heure demandée ou remise, la plus tôt) à six heures après la
 *    remise ; tant qu'elle n'est pas retirée, l'heure demandée tient lieu de remise. Son envoi ne compte pas : une commande
 *    passée deux jours avant ne concerne pas le repas d'aujourd'hui.
 * La même règle que le crédit dans la base (migration 20261130-1500).
 */
export function isSameMeal(o: SiteOrderTimes, now: Date): boolean {
  const since = now.getTime() - SITE_ORDER_TICKET_WINDOW_HOURS * 3600 * 1000;
  const until = now.getTime() + SITE_ORDER_TICKET_WINDOW_HOURS * 3600 * 1000;
  const picked = o.picked_up_at ? Date.parse(o.picked_up_at) : null;
  if (!o.pickup_at) return Date.parse(o.created_at) >= since || (picked !== null && picked >= since);
  const asked = Date.parse(o.pickup_at);
  const from = Math.min(asked, picked ?? asked);
  const handover = picked ?? asked;
  return handover >= since && from <= until;
}
