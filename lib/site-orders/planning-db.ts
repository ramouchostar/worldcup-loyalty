// ADR 0109 — les réglages des commandes à l'avance (colonnes de `site_page_settings`, migration 20261130-1500), SERVEUR
// UNIQUEMENT. Migration pas appliquée : la planification n'existe pas, ni proposée ni acceptée, et rien d'autre ne change.

import { createAdminClient } from "../supabase";
import { PLANNING_NOT_READY, type PlanningSettings } from "./planning";
import { readPlanningRow } from "./planning-console";

type DbError = { code?: string; message?: string } | null;

const isNotThere = (error: DbError) =>
  !!error && (
    error.code === "PGRST205" || error.code === "42P01" || error.code === "PGRST204" || error.code === "42703"
    || /column .*(does not exist|schema cache)|Could not find the '.*' column|Could not find the table/i.test(error.message ?? "")
    || (/site_page_settings/.test(error.message ?? "") && /does not exist/i.test(error.message ?? ""))
  );

/**
 * Ces trois colonnes sont les DERNIÈRES que la migration ajoute : les lire prouve que le reste (heures de la commande, limite,
 * crédit des points) est en place. Absentes = pas activé. Une autre panne de notre base lève.
 */
export async function readPlanning(restaurantId: string): Promise<PlanningSettings> {
  const admin = createAdminClient();
  // `slot_max` est la dernière colonne de la migration 20261202-1500 : absente, la limite et l'annulation ne sont pas activées,
  // mais la planification d'avant reste.
  let { data, error } = await admin.from("site_page_settings").select("prep_minutes, planning_off, confirmed_days, slot_max").eq("restaurant_id", restaurantId).maybeSingle();
  if (error && /slot_max/.test(error.message ?? "")) {
    ({ data, error } = await admin.from("site_page_settings").select("prep_minutes, planning_off, confirmed_days").eq("restaurant_id", restaurantId).maybeSingle());
  }
  if (error) {
    if (isNotThere(error)) return PLANNING_NOT_READY;
    throw new Error(`site_page_settings (commandes à l'avance) : ${error.message}`);
  }
  return readPlanningRow(data);
}
