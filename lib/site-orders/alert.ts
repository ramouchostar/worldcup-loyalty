// ADR 0099 §7 et §10 — l'alerte d'une nouvelle commande du site, dans la console. Sans imprimante, une commande n'est vue que
// si le restaurateur regarde son écran : le son est ce qui remplace le papier qui sort. Logique PURE et testée ; le son
// lui-même (Web Audio) et la veille d'écran vivent dans le composant, car ils exigent un navigateur.
//
// Règles :
//  - une commande « dès que possible » DÉJÀ là quand on ouvre la page ne sonne pas (il vient de la regarder), mais elle reste à
//    l'écran ;
//  - une nouvelle commande « reçue » à préparer sonne tout de suite, puis se rappelle toutes les 30 secondes, 10 fois au plus
//    (5 minutes), tant que le restaurateur n'a pas touché « J'ai vu » : un son sans fin finit coupé, un son qui s'arrête seul
//    est raté ;
//  - ADR 0109 §6, commande planifiée : à son ARRIVÉE, un bandeau et UN SEUL son ; à son LANCEMENT en cuisine, le carillon
//    répété, MÊME si elle était déjà là à l'ouverture de la page (une commande prise la nuit sonne le matin). Une commande dont
//    l'heure de retrait est passée depuis plus de deux heures ne sonne plus à l'ouverture : les alertes de Nina la disent ;
//  - passer une commande à « prête » ou l'annuler suffit à l'acquitter ; « J'ai vu » acquitte tout ce qui sonne ;
//  - le bandeau reste jusqu'à l'acquittement, même une fois le son arrêté : le son s'arrête, l'alerte non.

import { isPlanned, isUpcoming } from "./order";
import type { OrderView } from "./service";

export const REPEAT_MS = 30_000;
export const MAX_REPEATS = 10;
/** Au-delà de ce délai après l'heure de retrait, une commande planifiée trouvée à l'ouverture ne sonne plus. */
export const LAUNCH_CATCH_UP_MS = 2 * 60 * 60 * 1000;

export type AlertState = {
  /** Les commandes déjà vues par cette page ; `null` = première lecture pas encore faite. */
  seen: ReadonlySet<string> | null;
  /** Les commandes à préparer que personne n'a encore acquittées. */
  waiting: readonly string[];
  /** Combien de fois on a sonné pour l'alerte en cours (rappels compris). */
  rings: number;
  lastRingAt: number | null;
  /** Les commandes planifiées dont le lancement a déjà sonné. */
  launched: ReadonlySet<string>;
  /** Les commandes planifiées arrivées pendant que la page était ouverte, pas encore acquittées : un bandeau, rien à préparer. */
  announced: readonly string[];
  /** Les commandes annulées par le client déjà vues par cette page (ADR 0109 §8) : une annulation nouvelle sonne une fois. */
  cancelledSeen?: ReadonlySet<string>;
};

export const initialAlert = (): AlertState => ({ seen: null, waiting: [], rings: 0, lastRingAt: null, launched: new Set(), announced: [] });

export type AlertStep = { state: AlertState; ring: boolean; fresh: readonly OrderView[] };

/** Fait avancer l'alerte avec la dernière lecture des commandes, à l'instant `now` (millisecondes) : le temps seul peut lancer. */
export function stepAlert(state: AlertState, orders: readonly OrderView[], now: number): AlertStep {
  const first = state.seen === null;
  const open = new Set(orders.filter((o) => o.status === "recue").map((o) => o.id));
  const upcoming = new Set(orders.filter((o) => isUpcoming(o, now)).map((o) => o.id));
  const unseen = (o: OrderView) => !first && !state.seen!.has(o.id);

  // Les planifiées dont l'heure de lancement vient d'arriver (ou était déjà là à l'ouverture).
  const due = orders.filter((o) =>
    open.has(o.id) && isPlanned(o) && !upcoming.has(o.id) && !state.launched.has(o.id) && now - Date.parse(o.pickupAt!) < LAUNCH_CATCH_UP_MS);
  const fresh = [...orders.filter((o) => open.has(o.id) && !isPlanned(o) && unseen(o)), ...due];
  const arrivals = orders.filter((o) => upcoming.has(o.id) && unseen(o));
  // Une annulation du client déjà là à l'ouverture de la page ne sonne pas ; une nouvelle sonne une fois, sans rappel.
  const cancelledNow = orders.filter((o) => o.status === "annulee" && o.cancelledBy === "client").map((o) => o.id);
  const knownCancelled = state.cancelledSeen ?? new Set<string>();
  const newCancelled = first ? [] : cancelledNow.filter((id) => !knownCancelled.has(id));
  const cancelledSeen = new Set([...knownCancelled, ...cancelledNow]);

  const seen = new Set([...(state.seen ?? []), ...orders.map((o) => o.id)]);
  const launched = new Set([...state.launched, ...due.map((o) => o.id)]);
  // Une commande préparée, annulée ou disparue n'a plus besoin d'être acquittée ; une commande lancée quitte le bandeau d'arrivée.
  const kept = state.waiting.filter((id) => open.has(id));
  const waiting = [...kept, ...fresh.map((o) => o.id).filter((id) => !kept.includes(id))];
  const announced = [...state.announced.filter((id) => upcoming.has(id)), ...arrivals.map((o) => o.id)];
  const next = { seen, waiting, launched, announced, cancelledSeen };

  if (fresh.length > 0) return { state: { ...next, rings: 1, lastRingAt: now }, ring: true, fresh };
  // Une arrivée seule : un son, sans toucher au rappel en cours.
  const once = arrivals.length > 0 || newCancelled.length > 0;
  if (waiting.length === 0) return { state: { ...next, rings: 0, lastRingAt: null }, ring: once, fresh };
  const repeat = state.lastRingAt !== null && now - state.lastRingAt >= REPEAT_MS && state.rings < MAX_REPEATS;
  return repeat
    ? { state: { ...next, rings: state.rings + 1, lastRingAt: now }, ring: true, fresh }
    : { state: { ...next, rings: state.rings, lastRingAt: state.lastRingAt }, ring: once, fresh };
}

/** « J'ai vu » : l'alerte s'éteint ; les commandes restent vues, elles ne sonneront plus (une planifiée sonnera à son lancement). */
export const acknowledge = (state: AlertState): AlertState => ({ ...state, waiting: [], announced: [], rings: 0, lastRingAt: null });

/** Le son s'est arrêté seul (10 rappels) alors que des commandes attendent : le bandeau le dit. */
export const gaveUp = (state: AlertState): boolean => state.waiting.length > 0 && state.rings >= MAX_REPEATS;

/** Le titre de l'onglet : on le voit même quand la page est derrière une autre. */
export const alertTitle = (waiting: number, base = "Commandes du site"): string =>
  waiting > 0 ? `(${waiting}) ${waiting > 1 ? "Nouvelles commandes" : "Nouvelle commande"} · ${base}` : base;
