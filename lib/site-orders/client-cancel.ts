// ADR 0109 §8 — l'annulation par le client : un membre connecté annule SA commande planifiée tant que la cuisine n'a pas
// commencé (état « reçue » et heure de lancement pas encore arrivée). Logique PURE et testée ; la base est derrière une
// interface. Le compte vient de la session, jamais du corps de la demande. Aucun point n'est jamais donné pour une commande
// annulée : le crédit exige l'état « retirée » (migration 20261130-1500) et une annulée ne change plus d'état.

import { formatNumber, readLines, type OrderLine } from "./order";
import { pickupWhen } from "./pickup-text";

/** La ligne lue pour décider : rien de plus. */
export type CancelRow = { member_id: string | null; status: string; pickup_at: string | null; kitchen_at: string | null };

export type CancelVerdict = "ok" | "introuvable" | "pas_planifiee" | "deja_annulee" | "plus_possible" | "cuisine_commencee";

/** Peut-elle être annulée par ce compte à cet instant ? Une commande d'un autre compte se lit « introuvable », jamais « refusée ». */
export function cancelVerdict(row: CancelRow | null, memberId: string, now: Date): CancelVerdict {
  if (!row || row.member_id === null || row.member_id !== memberId) return "introuvable";
  if (!row.pickup_at) return "pas_planifiee";
  if (row.status === "annulee") return "deja_annulee";
  if (row.status !== "recue") return "plus_possible";
  const kitchen = Date.parse(row.kitchen_at ?? row.pickup_at);
  return Number.isFinite(kitchen) && kitchen > now.getTime() ? "ok" : "cuisine_commencee";
}

export type MineRow = CancelRow & { id: string; number: number; lines: unknown; created_at: string };

/** Ce que la base fait pour une annulation : tout dans UNE requête, pour qu'un « prête » ou un lancement au même instant gagne. */
export interface ClientCancelDb {
  find(restaurantId: string, id: string): Promise<(CancelRow & { id: string }) | null>;
  /** Passe « reçue » à « annulée par le client » SEULEMENT si c'est encore le cas et que le lancement n'est pas arrivé. */
  cancel(restaurantId: string, id: string, memberId: string, nowIso: string): Promise<boolean>;
  /** Les commandes planifiées encore ouvertes de ce compte, retrait après `sinceIso`. */
  listOpen(restaurantId: string, memberId: string, sinceIso: string): Promise<MineRow[]>;
}

export type CancelOutcome = { ok: true } | { ok: false; status: number; code: Exclude<CancelVerdict, "ok">; message: string };

const MESSAGES: Record<Exclude<CancelVerdict, "ok">, { status: number; message: string }> = {
  introuvable: { status: 404, message: "Commande introuvable. Recharge la page." },
  pas_planifiee: { status: 409, message: "Cette commande part tout de suite en cuisine : appelle le restaurant pour l'annuler." },
  deja_annulee: { status: 409, message: "Cette commande est déjà annulée." },
  plus_possible: { status: 409, message: "Le restaurant a déjà avancé cette commande : appelle-le pour l'annuler." },
  cuisine_commencee: { status: 409, message: "La cuisine a commencé : cette commande ne peut plus s'annuler ici. Appelle le restaurant." },
};

const refuse = (code: Exclude<CancelVerdict, "ok">): CancelOutcome => ({ ok: false, status: MESSAGES[code].status, code, message: MESSAGES[code].message });

export async function cancelOwnOrder(db: ClientCancelDb, restaurantId: string, memberId: string, id: string, now: Date = new Date()): Promise<CancelOutcome> {
  const verdict = cancelVerdict(await db.find(restaurantId, id), memberId, now);
  if (verdict !== "ok") return refuse(verdict);
  if (await db.cancel(restaurantId, id, memberId, now.toISOString())) return { ok: true };
  // La cuisine ou le restaurant a bougé entre la lecture et l'écriture : on dit ce qui s'est passé, jamais un succès.
  const again = cancelVerdict(await db.find(restaurantId, id), memberId, now);
  return refuse(again === "ok" ? "cuisine_commencee" : again);
}

/** Ce que la page « Mes commandes à venir » montre d'une commande : jamais un prénom ni un téléphone, jamais des points. */
export type MineView = {
  id: string; number: string; pickupAt: string; kitchenAt: string; lines: string[];
  status: "recue" | "prete";
  /** Le bouton existe : « reçue », le lancement pas arrivé, migration appliquée. */
  canCancel: boolean;
  /** « demain à 12:30 » : jusqu'à quand le bouton existe. */
  cancelUntil: string | null;
};

const lineText = (l: OrderLine) => `${l.qty}× ${l.name}`;

export function mineView(row: MineRow, now: Date, cancelReady: boolean): MineView | null {
  if (!row.pickup_at || (row.status !== "recue" && row.status !== "prete")) return null;
  const kitchenAt = row.kitchen_at ?? row.pickup_at;
  const can = cancelReady && cancelVerdict(row, row.member_id ?? "", now) === "ok";
  return {
    id: row.id, number: formatNumber(row.number), pickupAt: row.pickup_at, kitchenAt, lines: readLines(row.lines).map(lineText),
    status: row.status, canCancel: can, cancelUntil: can ? pickupWhen(kitchenAt, now) : null,
  };
}
