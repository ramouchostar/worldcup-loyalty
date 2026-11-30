// ADR 0109 §6 — prévenir le restaurant à l'envoi d'une commande planifiée : une commande prise la nuit ne sonnerait nulle
// part. Logique PURE et testée ; les lectures et l'envoi sont derrière des ports (`planned-notice-db.ts`).
//
// Jamais une erreur qui remonte : la commande est DÉJÀ enregistrée. Un message qui ne part pas se compte (motif nommé dans
// `site_order_refusals`) et se dit dans les journaux ; `dispatch` le journalise aussi (`message_sends`).

import type { ProPlannedOrderMail } from "../email-templates/pro-planned-order";
import type { OrderLine } from "./order";

/** Les motifs comptés quand le restaurant n'a pas été prévenu (la trace, ADR 0065). */
export const NOTICE_NO_ADDRESS = "email_planifiee_sans_adresse";
export const NOTICE_FAILED = "email_planifiee_echec";

export type PlannedOrderNotice = { restaurantId: string; number: string; totalCents: number; pickupAt: string; kitchenAt: string; lines: readonly OrderLine[] };

export type NoticePorts = {
  contact(restaurantId: string): Promise<string | null>;
  restaurantName(restaurantId: string): Promise<string>;
  /** `false` : l'envoi n'est pas parti. */
  send(to: string, mail: ProPlannedOrderMail): Promise<boolean>;
  record(restaurantId: string, reason: string): Promise<void>;
  now(): Date;
};

export type NoticeOutcome = "envoye" | "sans_adresse" | "echec";

/** Aucune donnée du client dans le message : ni prénom ni téléphone, ils sont dans la console et s'effacent (ADR 0099 §7). */
export function noticeMail(order: PlannedOrderNotice, restaurantName: string, now: Date): ProPlannedOrderMail {
  return {
    restaurantName, restaurantId: order.restaurantId, number: order.number, totalCents: order.totalCents,
    pickupAt: order.pickupAt, kitchenAt: order.kitchenAt, startNow: Date.parse(order.kitchenAt) <= now.getTime(),
    dishes: order.lines.map((l) => `${l.qty}× ${l.name}`),
  };
}

export async function runPlannedNotice(ports: NoticePorts, order: PlannedOrderNotice): Promise<NoticeOutcome> {
  const trace = async (reason: string) => {
    await ports.record(order.restaurantId, reason).catch((e) => console.error("[site-orders] échec d'envoi non compté :", e instanceof Error ? e.message : e));
  };
  try {
    const to = await ports.contact(order.restaurantId);
    if (!to) {
      console.error(`[site-orders] restaurant=${order.restaurantId} numero=${order.number} commande à l'avance : aucune adresse à prévenir.`);
      await trace(NOTICE_NO_ADDRESS);
      return "sans_adresse";
    }
    const name = await ports.restaurantName(order.restaurantId);
    if (await ports.send(to, noticeMail(order, name, ports.now()))) return "envoye";
    console.error(`[site-orders] restaurant=${order.restaurantId} numero=${order.number} commande à l'avance : e-mail non envoyé.`);
  } catch (e) {
    console.error(`[site-orders] restaurant=${order.restaurantId} numero=${order.number} commande à l'avance, restaurant non prévenu :`, e instanceof Error ? e.message : e);
  }
  await trace(NOTICE_FAILED);
  return "echec";
}
