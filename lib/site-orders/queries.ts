// ADR 0109 §6 — la lecture des commandes de la console. À part de `db.ts` pour être testée avec un faux client.
//
// Avec la planification (migration 20261130-1500), deux lectures : TOUTES les commandes encore ouvertes, la plus tardive au
// lancement d'abord (aucune commande à venir ne peut être coupée), puis les terminées depuis 24 h, comptées depuis la remise ou
// l'annulation. Sans elle, la lecture d'avant, à l'identique.

import type { OrderRow } from "./service";

/** Le message levé par la base quand un compte passerait sa troisième commande à venir (déclencheur de la migration). */
export const PLANNED_LIMIT_ERROR = "site_orders_planned_limit";
/** Le message levé par la base quand un créneau a atteint la limite du restaurant (migration 20261202-1500). */
export const SLOT_FULL_ERROR = "site_orders_slot_full";

/** Un plafond de sécurité sur les commandes ouvertes ; les commandes à venir, lues d'abord, n'y sont jamais coupées. */
export const OPEN_LIMIT = 500;
export const DONE_LIMIT = 200;

type DbError = { code?: string; message: string };
type Answer = { data: unknown; error: DbError | null };
/** Ce qu'on demande au client Supabase, ni plus. */
type Query = PromiseLike<Answer> & {
  eq(column: string, value: string): Query;
  in(column: string, values: string[]): Query;
  or(filters: string): Query;
  order(column: string, options: { ascending: boolean }): Query;
  limit(n: number): Query;
};
export type ConsoleClient = { from(table: string): { select(columns: string): unknown } };

const COLUMNS = "id, number, first_name, phone, lines, total_cents, status, created_at, ready_at, picked_up_at, cancelled_at, cancel_reason";
/** Qui a annulé (migration 20261202-1500) : facultatif, comme les heures et les offres. */
const BY = "cancelled_by";
const TIMES = "pickup_at, kitchen_at";

const missing = (error: DbError | null, column: RegExp): boolean =>
  !!error && (error.code === "PGRST204" || error.code === "42703" || /column .*(does not exist|schema cache)|Could not find the '.*' column/i.test(error.message)) && column.test(error.message);

export async function consoleReads(client: unknown, restaurantId: string, sinceIso: string): Promise<{ rows: OrderRow[]; error: DbError | null }> {
  const base = (columns: string) => ((client as ConsoleClient).from("site_orders").select(columns) as Query).eq("restaurant_id", restaurantId);
  let offers = true;
  let by = true;
  const columns = (planned: boolean) => [COLUMNS, ...(offers ? ["offer_ids"] : []), ...(by ? [BY] : []), ...(planned ? [TIMES] : [])].join(", ");

  const planned = async (): Promise<Answer[]> => Promise.all([
    base(columns(true)).in("status", ["recue", "prete"]).order("kitchen_at", { ascending: false }).limit(OPEN_LIMIT),
    base(columns(true)).in("status", ["retiree", "annulee"])
      .or(`created_at.gte.${sinceIso},picked_up_at.gte.${sinceIso},cancelled_at.gte.${sinceIso}`)
      .order("created_at", { ascending: false }).limit(DONE_LIMIT),
  ]);
  const plain = async (): Promise<Answer[]> => [
    await base(columns(false)).or(`created_at.gte.${sinceIso},status.in.(recue,prete)`).order("created_at", { ascending: false }).limit(200),
  ];

  let read = planned;
  let answers = await read();
  // Deux colonnes facultatives au plus peuvent manquer : les heures (migration 20261130-1500), les offres (20261127-1400).
  for (let i = 0; i < 3; i++) {
    const error = answers.find((a) => a.error)?.error ?? null;
    if (read === planned && missing(error, /pickup_at|kitchen_at/)) read = plain;
    else if (offers && missing(error, /offer_ids/)) offers = false;
    else if (by && missing(error, /cancelled_by/)) by = false;
    else break;
    answers = await read();
  }
  const error = answers.find((a) => a.error)?.error ?? null;
  if (error) return { rows: [], error };
  const rows = answers.flatMap((a) => (a.data ?? []) as OrderRow[]);
  return { rows: rows.sort((a, b) => b.created_at.localeCompare(a.created_at)), error: null };
}
