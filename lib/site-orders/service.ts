// ADR 0099 §2 — passer une commande du site, la lire, changer son état. La base est derrière une interface (`OrdersDb`)
// pour être testée sans Supabase. Aucune règle de prix ici : tout vient de `order.ts`.

import type { OptionGroup } from "../menu-options/types";
import { openingRefusal, type Openness } from "./hours";
import {
  brusselsDay, canTransition, checkRequest, formatNumber, isOrderStatus, priceOrder, readLines,
  type CatalogItem, type OrderLine, type OrderStatus, type RefusalCode,
} from "./order";
import { MAX_OPEN_PLANNED, OPEN_PLANNED_STALE_HOURS, findSlot, kitchenAt, slotDays, type PlanOutcome } from "./planning";

export class SiteOrdersUnavailableError extends Error {
  constructor() {
    super("Les commandes du site ne sont pas encore activées.");
    this.name = "SiteOrdersUnavailableError";
  }
}

/** Une offre affichée à la commande (ADR 0110) : ce que le client est en droit de demander au comptoir. */
export type OrderOffer = { id: string; title: string; conditions: string | null };

export type NewOrderRow = {
  restaurant_id: string; order_day: string; number: number; first_name: string; phone: string | null;
  lines: OrderLine[]; total_cents: number;
  /** Les offres que le serveur juge valables à l'enregistrement (ADR 0110 §5). Aucune n'entre dans le total. */
  offer_ids: string[];
  /** Le compte qui a passé la commande (ADR 0108 §2). `null` seulement pour un test ou un appel interne : la route exige un compte. */
  member_id: string | null;
  /** Commande planifiée seulement (ADR 0109 §5). Absents = dès que possible : la base pose alors le lancement à l'envoi. */
  pickup_at?: string;
  kitchen_at?: string;
  /** Envoyée restaurant fermé (la trace de l'ADR 0109). */
  sent_closed?: boolean;
};

export type OrderRow = {
  id: string; number: number; first_name: string; phone: string | null; lines: unknown; total_cents: number; status: string;
  created_at: string; ready_at: string | null; picked_up_at: string | null; cancelled_at: string | null; cancel_reason: string | null;
  /** Absent tant que la migration 20261127-1400 n'est pas appliquée. */
  offer_ids?: string[] | null;
  /** Absent tant que la migration 20261202-1500 n'est pas appliquée (ADR 0109 §8). */
  cancelled_by?: string | null;
  /** Absents tant que la migration 20261130-1500 n'est pas appliquée. */
  pickup_at?: string | null;
  kitchen_at?: string | null;
};

export interface OrdersDb {
  /** Le restaurant est-il ouvert maintenant selon sa fiche (ADR 0108 §4, ADR 0109 §3) ? Lève sur une panne de NOTRE côté. */
  readOpenness(restaurantId: string, now: Date): Promise<Openness>;
  /**
   * Ce qu'il faut pour juger une heure demandée (ADR 0109), d'UNE lecture : l'état maintenant et les heures proposées.
   * Planification pas activée ou coupée : la fiche n'est pas lue. Lève sur une panne de NOTRE côté.
   */
  readPickup(restaurantId: string, now: Date): Promise<{ openness: Openness; outcome: PlanOutcome }>;
  /** Les commandes planifiées encore en cours de ce compte dans ce restaurant, retrait après `sinceIso`. */
  countOpenPlanned(restaurantId: string, memberId: string, sinceIso: string): Promise<number>;
  /** ADR 0109 §8 : les commandes planifiées non annulées déjà prises pour ce retrait (la limite par créneau). */
  countSlot?(restaurantId: string, pickupAt: string): Promise<number>;
  /** ADR 0109 §8 : les commandes planifiées non annulées par instant de retrait, depuis `fromIso` (la page n'affiche plus un créneau plein). */
  slotCounts?(restaurantId: string, fromIso: string): Promise<Record<string, number>>;
  /** Les offres valables maintenant. Une panne rend une liste VIDE (dite au journal) : jamais une commande perdue pour une offre. */
  liveOffers(restaurantId: string, now: Date): Promise<OrderOffer[]>;
  loadCatalog(restaurantId: string, ids: string[]): Promise<Map<string, CatalogItem>>;
  loadTrees(restaurantId: string, ids: string[]): Promise<Map<string, OptionGroup[]>>;
  /** Le plus grand numéro déjà pris ce jour-là (0 si aucun). */
  lastNumber(restaurantId: string, day: string): Promise<number>;
  /** `conflict` = ce numéro vient d'être pris par une autre commande : on réessaie avec le suivant. */
  /** `linked` = la commande a été écrite AVEC le lien vers le compte (faux si la migration `member_id` n'est pas appliquée).
   *  `offersKept` = faux quand les offres affichées n'ont pas pu être gardées avec la commande. */
  /** `limit` = la base a refusé une commande planifiée de plus (deux envois en même temps). */
  insert(row: NewOrderRow): Promise<{ ok: true; id: string; linked: boolean; offersKept?: boolean } | { ok: false; conflict: true } | { ok: false; conflict: false; limit: true } | { ok: false; conflict: false; limit?: false; slotFull: true }>;
  recordRefusal(restaurantId: string, reason: string): Promise<void>;
  /** Les refus de l'établissement depuis `sinceIso`, comptés par motif (`site_order_refusals`) : la matière des alertes de Nina (ADR 0108 §6). */
  countRefusals(restaurantId: string, sinceIso: string): Promise<Record<string, number>>;
  listOrders(restaurantId: string, sinceIso: string): Promise<OrderRow[]>;
  /** Change l'état SEULEMENT si la commande est encore dans l'état `from` ; renvoie `false` sinon. */
  transition(restaurantId: string, id: string, from: OrderStatus, patch: Record<string, unknown>): Promise<boolean>;
  getStatus(restaurantId: string, id: string): Promise<OrderStatus | null>;
}

/** Ce qui s'ajoute pour une commande planifiée. `closed` : le restaurant était fermé à l'envoi. */
export type PlacedPickup = { at: string; kitchenAt: string; closed: boolean; lines: OrderLine[] };

export type PlaceOutcome =
  | { ok: true; id: string; number: string; totalCents: number; linked: boolean; offers: OrderOffer[]; pickup?: PlacedPickup }
  | { ok: false; status: number; code: RefusalCode; message: string };

const MAX_NUMBER_TRIES = 4;

const OUR_FAULT = { ok: false as const, status: 500, code: "indisponible" as const, message: "Un souci de notre côté. Réessaie dans un instant, ou appelle le restaurant." };

const refused = (code: RefusalCode, message: string) => ({ ok: false as const, status: 409, code, message });
const slotFull = () => refused("creneau_complet", "Ce créneau vient d'être pris. Choisis une autre heure. Ton panier est gardé.");
const tooManyPlanned = () => refused("planifiees_max", "Tu as déjà deux commandes à venir ici. Attends d'en avoir retiré une, ou appelle le restaurant. Ton panier est gardé.");

/**
 * Une heure demandée est-elle recevable ? (ADR 0109 §3, §4) La même règle que la page (`slotDays`), revérifiée à l'envoi sur
 * une lecture à l'instant. Tout refus répond 409 : le panier reste, la page propose d'autres heures.
 */
async function checkPickup(db: OrdersDb, restaurantId: string, pickupAt: string, now: Date, memberId: string | null) {
  const { openness, outcome } = await db.readPickup(restaurantId, now);
  if (outcome.state !== "ouverte") {
    if (outcome.state === "horaires_inconnus") return refused("horaires_inconnus", openingRefusal({ state: "inconnu" }, now)!.message);
    if (outcome.state === "aucun_creneau") return refused("ferme", "Le restaurant ne prend aucune commande aujourd'hui ni les deux jours suivants. Ton panier est gardé.");
    return refused("planification_fermee", "Les commandes à l'avance ne sont pas ouvertes pour le moment. Ton panier est gardé.");
  }
  if (!findSlot(slotDays(outcome.plan, now), pickupAt)) {
    return refused("heure_indisponible", "Cette heure n'est plus disponible. Choisis-en une autre. Ton panier est gardé.");
  }
  // ADR 0109 §8 : la même règle que la page (qui ne montre plus un créneau plein), revérifiée à l'envoi sur le décompte de la base.
  if (outcome.plan.slotMax && db.countSlot && (await db.countSlot(restaurantId, pickupAt)) >= outcome.plan.slotMax) return slotFull();
  if (memberId !== null) {
    const since = new Date(now.getTime() - OPEN_PLANNED_STALE_HOURS * 3600 * 1000).toISOString();
    if ((await db.countOpenPlanned(restaurantId, memberId, since)) >= MAX_OPEN_PLANNED) return tooManyPlanned();
  }
  return { ok: true as const, pickup: { at: pickupAt, kitchenAt: kitchenAt(pickupAt, outcome.plan.prepMinutes), closed: openness.state === "ferme" } };
}

/**
 * Reçoit une commande : forme, restaurant ouvert (ou heure demandée proposée), plats, choix, prix recalculé, numéro du jour de
 * retrait. Rien n'est écrit si quoi que ce soit est faux. Restaurant fermé (`ferme`), horaires inconnus (`horaires_inconnus`),
 * heure plus proposée (`heure_indisponible`) : 409, jamais un 5xx (le secours WhatsApp ne doit pas s'ouvrir).
 * Une demande avec une heure n'est JAMAIS enregistrée comme « dès que possible ».
 * `memberId` = le compte connecté qui l'envoie (ADR 0108 §2) : la route le lit de la session, jamais du corps de la demande.
 */
export async function placeSiteOrder(db: OrdersDb, restaurantId: string, raw: unknown, now: Date = new Date(), memberId: string | null = null): Promise<PlaceOutcome> {
  const checked = checkRequest(raw);
  if (!checked.ok) return { ok: false, status: 400, code: checked.code, message: checked.message };
  const { request } = checked;
  const ids = [...new Set(request.lines.map((l) => l.articleId))];

  // Les horaires avant les plats : un restaurant fermé n'a pas à juger une carte. La page a pu lire « ouvert » plus tôt.
  let pickup: { at: string; kitchenAt: string; closed: boolean } | null = null;
  try {
    if (request.pickupAt) {
      const judged = await checkPickup(db, restaurantId, request.pickupAt, now, memberId);
      if (!judged.ok) return judged;
      pickup = judged.pickup;
    } else {
      const closed = openingRefusal(await db.readOpenness(restaurantId, now), now);
      if (closed) return refused(closed.code, closed.message);
    }
  } catch (e) {
    if (e instanceof SiteOrdersUnavailableError) return { ok: false, status: 503, code: "indisponible", message: e.message };
    console.error("[site-orders] lecture des horaires :", e);
    return OUR_FAULT;
  }

  let catalog: Map<string, CatalogItem>;
  let trees: Map<string, OptionGroup[]>;
  try {
    [catalog, trees] = await Promise.all([db.loadCatalog(restaurantId, ids), db.loadTrees(restaurantId, ids)]);
  } catch (e) {
    if (e instanceof SiteOrdersUnavailableError) return { ok: false, status: 503, code: "indisponible", message: e.message };
    console.error("[site-orders] lecture du catalogue :", e);
    return OUR_FAULT;
  }

  const priced = priceOrder(request, catalog, trees);
  if (!priced.ok) return { ok: false, status: 422, code: priced.code, message: priced.message };

  // Les offres ne changent aucun prix : elles accompagnent la commande, pour le client et pour le comptoir. Ce sont celles de
  // l'ENVOI : une commande reçue pendant l'offre y a droit, même retirée après sa fin (ADR 0110 §5).
  const offers = await db.liveOffers(restaurantId, now).catch((e) => {
    console.error("[site-orders] offres illisibles, commande prise sans elles :", e instanceof Error ? e.message : e);
    return [] as OrderOffer[];
  });

  const day = brusselsDay(pickup ? new Date(pickup.at) : now);
  try {
    for (let i = 0; i < MAX_NUMBER_TRIES; i++) {
      const number = (await db.lastNumber(restaurantId, day)) + 1;
      const r = await db.insert({
        restaurant_id: restaurantId, order_day: day, number, first_name: request.firstName, phone: request.phone,
        lines: priced.lines, total_cents: priced.totalCents, member_id: memberId, offer_ids: offers.map((o) => o.id),
        ...(pickup ? { pickup_at: pickup.at, kitchen_at: pickup.kitchenAt, sent_closed: pickup.closed } : {}),
      });
      // Offres non gardées : le comptoir ne les verrait pas sur la commande, la page ne les rappelle donc pas.
      if (r.ok) {
        return {
          ok: true, id: r.id, number: formatNumber(number), totalCents: priced.totalCents, linked: r.linked,
          offers: r.offersKept === false ? [] : offers, ...(pickup ? { pickup: { ...pickup, lines: priced.lines } } : {}),
        };
      }
      if (!r.conflict) return "slotFull" in r ? slotFull() : tooManyPlanned();
    }
    return { ok: false, status: 503, code: "indisponible", message: "Beaucoup de commandes en même temps. Réessaie dans un instant." };
  } catch (e) {
    if (e instanceof SiteOrdersUnavailableError) return { ok: false, status: 503, code: "indisponible", message: e.message };
    console.error("[site-orders] écriture :", e);
    return OUR_FAULT;
  }
}

export type OrderView = {
  id: string; number: string; firstName: string; phone: string | null; lines: OrderLine[]; totalCents: number; status: OrderStatus;
  createdAt: string; readyAt: string | null; pickedUpAt: string | null; cancelledAt: string | null; cancelReason: string | null;
  /** Les offres affichées à la commande, par identifiant ; la console y joint leur titre et la réponse du comptoir. */
  offerIds: string[];
  /** Qui a annulé (ADR 0109 §8) : `null` tant que la commande n'est pas annulée, ou si la base ne le dit pas (l'existant = restaurant). */
  cancelledBy?: "client" | "restaurant" | null;
  /** Commande planifiée seulement : le retrait demandé et le lancement en cuisine (ADR 0109 §5). */
  pickupAt?: string | null;
  kitchenAt?: string | null;
};

export function viewOf(r: OrderRow): OrderView {
  return {
    id: r.id, number: formatNumber(r.number), firstName: r.first_name, phone: r.phone, lines: readLines(r.lines), totalCents: r.total_cents,
    status: isOrderStatus(r.status) ? r.status : "recue", createdAt: r.created_at, readyAt: r.ready_at, pickedUpAt: r.picked_up_at,
    cancelledAt: r.cancelled_at, cancelReason: r.cancel_reason, offerIds: r.offer_ids ?? [],
    cancelledBy: r.status !== "annulee" ? null : r.cancelled_by === "client" ? "client" : "restaurant",
    ...(r.pickup_at ? { pickupAt: r.pickup_at, kitchenAt: r.kitchen_at ?? r.pickup_at } : {}),
  };
}

/**
 * Les commandes que la console montre, les plus récentes d'abord (elle les trie ensuite par état) : toutes celles encore
 * ouvertes, commandes à venir comprises, et les terminées des dernières 24 h (comptées depuis la remise ou l'annulation quand
 * la planification est activée, ADR 0109 §6).
 */
export async function listRecentOrders(db: OrdersDb, restaurantId: string, now: Date = new Date()): Promise<OrderView[]> {
  const since = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
  return (await db.listOrders(restaurantId, since)).map(viewOf);
}

export type TransitionOutcome = { ok: true } | { ok: false; status: number; error: string };

/** Fait avancer une commande : « prête », « retirée » ou « annulée » (avec une raison). Un état déjà dépassé est refusé, jamais écrasé. */
export async function changeStatus(db: OrdersDb, restaurantId: string, id: string, to: unknown, reason: unknown, now: Date = new Date()): Promise<TransitionOutcome> {
  if (!isOrderStatus(to) || to === "recue") return { ok: false, status: 400, error: "État inconnu." };
  const from = await db.getStatus(restaurantId, id);
  if (from === null) return { ok: false, status: 404, error: "Commande introuvable. Recharge la page." };
  if (!canTransition(from, to)) return { ok: false, status: 409, error: "Cette commande a déjà changé d'état. Recharge la page." };
  const iso = now.toISOString();
  const patch: Record<string, unknown> = { status: to };
  if (to === "prete") patch.ready_at = iso;
  if (to === "retiree") patch.picked_up_at = iso;
  if (to === "annulee") {
    patch.cancelled_at = iso;
    const r = typeof reason === "string" ? reason.replace(/[<>\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 200) : "";
    patch.cancel_reason = r === "" ? null : r;
  }
  // Deux personnes qui cliquent en même temps : la seconde trouve l'état déjà changé et le voit.
  const ok = await db.transition(restaurantId, id, from, patch);
  return ok ? { ok: true } : { ok: false, status: 409, error: "Cette commande a déjà changé d'état. Recharge la page." };
}
