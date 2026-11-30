// ADR 0109 §6 — les ports réels de l'avis au restaurant (SERVEUR UNIQUEMENT) : le propriétaire de l'établissement, `dispatch`.

import { sendPlannedOrderEmail } from "../email";
import { getRestaurantContactEmail } from "../missions-contact";
import { createAdminClient } from "../supabase";
import { supabaseOrdersDb } from "./db";
import { runPlannedNotice, type NoticeOutcome, type PlannedOrderNotice } from "./planned-notice";

export function notifyPlannedOrder(order: PlannedOrderNotice): Promise<NoticeOutcome> {
  return runPlannedNotice({
    contact: (restaurantId) => getRestaurantContactEmail(restaurantId, null),
    async restaurantName(restaurantId) {
      const { data } = await createAdminClient().from("restaurants").select("name").eq("id", restaurantId).maybeSingle();
      return (data as { name?: string } | null)?.name ?? restaurantId;
    },
    send: (to, mail) => sendPlannedOrderEmail(to, mail),
    record: (restaurantId, reason) => supabaseOrdersDb().recordRefusal(restaurantId, reason),
    now: () => new Date(),
  }, order);
}
