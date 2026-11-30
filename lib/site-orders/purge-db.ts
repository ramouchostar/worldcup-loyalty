// ADR 0099 §7 — la purge côté base (service role). Une table absente (migration pas appliquée) se dit « rien à purger ».

import { createAdminClient } from "../supabase";
import { ERASED_NAME, purgeDueFilter, type PurgeDb } from "./purge";

const isMissingTable = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === "PGRST205" || error.code === "42P01" || (/site_orders/.test(error.message ?? "") && /(does not exist|Could not find the table)/i.test(error.message ?? "")));

/** Une commande « porte encore » des données si son téléphone existe ou si son prénom n'est pas déjà effacé. */
const STILL_HOLDS = `phone.not.is.null,first_name.neq.${ERASED_NAME}`;

/** Sans la colonne de l'heure de retrait (migration 20261130-1500) : la règle d'avant, depuis l'envoi. */
const isMissingPickup = (error: { code?: string; message?: string } | null) =>
  !!error && /pickup_at/.test(error.message ?? "") && (error.code === "PGRST204" || error.code === "42703" || /does not exist|Could not find/i.test(error.message ?? ""));

export function supabasePurgeDb(): PurgeDb {
  const admin = createAdminClient();
  const hasPickupColumn = async (): Promise<boolean> => {
    // Toute autre erreur se redira, avec son message, sur la vraie requête.
    const { error } = await admin.from("site_orders").select("pickup_at").limit(1);
    return !isMissingPickup(error);
  };
  return {
    async count(cutoffIso) {
      const base = admin.from("site_orders").select("id", { count: "exact", head: true }).or(STILL_HOLDS);
      const { count, error } = await ((await hasPickupColumn()) ? base.or(purgeDueFilter(cutoffIso)) : base.lt("created_at", cutoffIso));
      if (error) {
        if (isMissingTable(error)) return null;
        throw new Error(`site_orders (purge, compte) : ${error.message}`);
      }
      return count ?? 0;
    },
    async erase(cutoffIso) {
      const base = admin.from("site_orders").update({ first_name: ERASED_NAME, phone: null }).or(STILL_HOLDS);
      const { data, error } = await ((await hasPickupColumn()) ? base.or(purgeDueFilter(cutoffIso)) : base.lt("created_at", cutoffIso)).select("id");
      if (error) {
        if (isMissingTable(error)) return null;
        throw new Error(`site_orders (purge, effacement) : ${error.message}`);
      }
      return (data ?? []).length;
    },
  };
}
