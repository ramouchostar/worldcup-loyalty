// ADR 0099 §2 — la base des commandes du site (service role uniquement : prénom et téléphone d'un client, des euros).
// Une table absente (migration pas appliquée) se dit « pas encore activé », jamais une erreur obscure.

import { createAdminClient } from "../supabase";
import { loadOptionTrees } from "../menu-options/store";
import { supabaseOffersDb } from "../site-offers/db";
import { OffersUnavailableError, liveOffers } from "../site-offers/service";
import { VIEW_REASON_PREFIX } from "./fiche";
import { readFiche } from "./fiche-db";
import { decideForOrder, decideHours, usesOwnHours } from "./hours-source";
import { readPageSettings } from "./page-settings-db";
import { planPickup } from "./planning";
import { readPlanning } from "./planning-db";
import { PLANNED_LIMIT_ERROR, SLOT_FULL_ERROR, consoleReads } from "./queries";
import { slotCounts } from "./slots";
import type { ClientCancelDb, MineRow } from "./client-cancel";
import type { CatalogItem, OrderStatus } from "./order";
import { SiteOrdersUnavailableError, type NewOrderRow, type OrderRow, type OrdersDb } from "./service";

export const isMissingSiteTable = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === "PGRST205" || error.code === "42P01" || (/site_order/.test(error.message ?? "") && /(does not exist|Could not find the table)/i.test(error.message ?? "")));

export const isMissingColumn = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === "PGRST204" || error.code === "42703" || /column .*(does not exist|schema cache)|Could not find the '.*' column/i.test(error.message ?? ""));

export function supabaseOrdersDb(): OrdersDb {
  const admin = createAdminClient();
  const fail = (what: string, error: { message: string }) => new Error(`site_orders (${what}) : ${error.message}`);

  return {
    // La fiche n'est lue que si elle peut changer la réponse : jamais avec les horaires saisis par le restaurant ni pendant une
    // fermeture qu'il a annoncée. Aucun cache (conditions Google Maps Platform).
    async readOpenness(restaurantId, now) {
      return (await decideForOrder(await readPageSettings(restaurantId), () => readFiche(restaurantId), now)).openness;
    },
    // ADR 0109 — une heure demandée se juge sur les jours à venir : la fiche est lue (une fois) même un jour fermé par le
    // restaurant, jamais avec ses propres horaires, ni quand les commandes à l'avance ne sont pas ouvertes.
    async readPickup(restaurantId, now) {
      const planning = await readPlanning(restaurantId);
      if (!planning.ready || planning.off) return { openness: { state: "inconnu" as const }, outcome: { state: planning.ready ? ("coupee" as const) : ("non_activee" as const) } };
      const settings = await readPageSettings(restaurantId);
      const read = usesOwnHours(settings) ? null : await readFiche(restaurantId);
      return { openness: decideHours(settings, read, now).openness, outcome: planPickup(settings, planning, read, now) };
    },
    async countOpenPlanned(restaurantId, memberId, sinceIso) {
      const { count, error } = await admin
        .from("site_orders")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .eq("member_id", memberId)
        .in("status", ["recue", "prete"])
        .gt("pickup_at", sinceIso);
      if (error) throw fail("commandes à venir", error);
      return count ?? 0;
    },
    async countSlot(restaurantId, pickupAt) {
      const { count, error } = await admin
        .from("site_orders")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .eq("pickup_at", pickupAt)
        .neq("status", "annulee");
      if (error) throw fail("commandes du créneau", error);
      return count ?? 0;
    },
    async slotCounts(restaurantId, fromIso) {
      const { data, error } = await admin
        .from("site_orders")
        .select("pickup_at, status")
        .eq("restaurant_id", restaurantId)
        .neq("status", "annulee")
        .gte("pickup_at", fromIso)
        .limit(2000);
      if (error) throw fail("créneaux pris", error);
      return slotCounts((data ?? []) as { pickup_at: string | null; status: string }[]);
    },
    async liveOffers(restaurantId, now) {
      try {
        return (await liveOffers(supabaseOffersDb(), restaurantId, now)).map((o) => ({ id: o.id, title: o.title, conditions: o.conditions }));
      } catch (e) {
        if (e instanceof OffersUnavailableError) return []; // migration 20261127-1400 pas appliquée : pas d'offres
        throw e;
      }
    },
    async loadCatalog(restaurantId, ids) {
      // Le coin de cuisine est facultatif (migration 20261113-2300) : sans sa colonne, les plats sortent sur « CUISINE ».
      for (const cols of ["id, name, menu_price, is_active, kitchen_zone", "id, name, menu_price, is_active"]) {
        const { data, error } = await admin.from("menu_items").select(cols).eq("restaurant_id", restaurantId).in("id", ids);
        if (error) {
          if (isMissingColumn(error)) continue;
          throw fail("catalogue", error);
        }
        return new Map(((data ?? []) as unknown as { id: string; name: string; menu_price: number | string; is_active: boolean; kitchen_zone?: string | null }[]).map((r) => [
          r.id, { id: r.id, name: r.name, price: Number(r.menu_price), active: !!r.is_active, zone: r.kitchen_zone ?? null } satisfies CatalogItem,
        ]));
      }
      return new Map();
    },
    loadTrees: (restaurantId, ids) => loadOptionTrees(restaurantId, ids),
    async lastNumber(restaurantId, day) {
      const { data, error } = await admin.from("site_orders").select("number").eq("restaurant_id", restaurantId).eq("order_day", day).order("number", { ascending: false }).limit(1);
      if (error) {
        if (isMissingSiteTable(error)) throw new SiteOrdersUnavailableError();
        throw fail("numéro", error);
      }
      return ((data ?? [])[0] as { number: number } | undefined)?.number ?? 0;
    },
    async insert(row: NewOrderRow) {
      let linked = row.member_id !== null;
      let offersKept = row.offer_ids.length > 0;
      // Une commande sans offre ne dépend pas de la colonne des offres.
      const payload: Partial<NewOrderRow> = { ...row };
      if (!offersKept) delete payload.offer_ids;
      let { data, error } = await admin.from("site_orders").insert(payload).select("id").single();
      // Une colonne pas encore créée (migration 20261120-2000 pour le compte, 20261127-1400 pour les offres) : la commande part
      // quand même, SANS ce lien (fail-open), et le journal le dit : jamais une commande perdue pour une colonne manquante.
      for (const column of ["member_id", "offer_ids"] as const) {
        if (!error || !isMissingColumn(error)) break;
        const missing = (["member_id", "offer_ids"] as const).find((c) => c in payload && payload[c] !== null && (error!.message ?? "").includes(c));
        if (!missing) break;
        console.warn(`[site-orders] colonne ${missing} absente (migration à appliquer) : commande enregistrée sans elle.`);
        delete payload[missing];
        if (missing === "member_id") linked = false;
        else offersKept = false;
        ({ data, error } = await admin.from("site_orders").insert(payload).select("id").single());
      }
      // Jamais de repli sans les heures : une commande planifiée ne s'enregistre pas comme « dès que possible » (ADR 0109 §5).
      if (error) {
        if (isMissingSiteTable(error)) throw new SiteOrdersUnavailableError();
        if ((error.message ?? "").includes(PLANNED_LIMIT_ERROR)) return { ok: false as const, conflict: false as const, limit: true as const };
        if ((error.message ?? "").includes(SLOT_FULL_ERROR)) return { ok: false as const, conflict: false as const, slotFull: true as const };
        if (error.code === "23505") return { ok: false as const, conflict: true as const };
        throw fail("écriture", error);
      }
      return { ok: true as const, id: (data as { id: string }).id, linked, offersKept };
    },
    async recordRefusal(restaurantId, reason) {
      const { error } = await admin.from("site_order_refusals").insert({ restaurant_id: restaurantId, reason: reason.slice(0, 60) });
      if (error && !isMissingSiteTable(error)) console.error("[site-orders] refus non tracé :", error.message);
    },
    async countRefusals(restaurantId, sinceIso) {
      const { data, error } = await admin
        .from("site_order_refusals")
        .select("reason")
        .eq("restaurant_id", restaurantId)
        .gte("created_at", sinceIso)
        // Les compteurs de visites (lib/site-orders/fiche.ts) ne sont pas des refus : ils ne doivent pas remplir le plafond.
        .not("reason", "like", `${VIEW_REASON_PREFIX}%`)
        .limit(5000); // un plafond : au-delà, le compte exact n'importe plus, l'alerte est déjà allumée
      if (error) {
        if (isMissingSiteTable(error)) throw new SiteOrdersUnavailableError();
        throw fail("refus", error);
      }
      const counts: Record<string, number> = {};
      for (const r of (data ?? []) as { reason: string }[]) counts[r.reason] = (counts[r.reason] ?? 0) + 1;
      return counts;
    },
    async listOrders(restaurantId, sinceIso) {
      const result = await consoleReads(admin, restaurantId, sinceIso);
      if (result.error) {
        if (isMissingSiteTable(result.error)) throw new SiteOrdersUnavailableError();
        throw fail("liste", result.error);
      }
      return result.rows;
    },
    async transition(restaurantId, id, from: OrderStatus, patch) {
      const { data, error } = await admin.from("site_orders").update(patch).eq("id", id).eq("restaurant_id", restaurantId).eq("status", from).select("id");
      if (error) {
        if (isMissingSiteTable(error)) throw new SiteOrdersUnavailableError();
        throw fail("état", error);
      }
      return (data ?? []).length > 0;
    },
    async getStatus(restaurantId, id) {
      const { data, error } = await admin.from("site_orders").select("status").eq("id", id).eq("restaurant_id", restaurantId).maybeSingle();
      if (error) {
        if (isMissingSiteTable(error)) throw new SiteOrdersUnavailableError();
        throw fail("lecture", error);
      }
      const s = (data as { status?: string } | null)?.status;
      return s === "recue" || s === "prete" || s === "retiree" || s === "annulee" ? s : null;
    },
  };
}

/** ADR 0109 §8 — l'annulation par le client et « Mes commandes à venir » (service role : le compte est vérifié par la route). */
export function supabaseClientCancelDb(): ClientCancelDb {
  const admin = createAdminClient();
  const fail = (what: string, error: { message: string }) => new Error(`site_orders (${what}) : ${error.message}`);
  return {
    async find(restaurantId, id) {
      const { data, error } = await admin.from("site_orders").select("id, member_id, status, pickup_at, kitchen_at").eq("id", id).eq("restaurant_id", restaurantId).maybeSingle();
      if (error) {
        if (isMissingSiteTable(error)) throw new SiteOrdersUnavailableError();
        throw fail("lecture", error);
      }
      return (data as (MineRow & { id: string }) | null) ?? null;
    },
    async cancel(restaurantId, id, memberId, nowIso) {
      const { data, error } = await admin
        .from("site_orders")
        .update({ status: "annulee", cancelled_at: nowIso, cancelled_by: "client" })
        .eq("id", id).eq("restaurant_id", restaurantId).eq("member_id", memberId)
        .eq("status", "recue")
        .not("pickup_at", "is", null)
        .gt("kitchen_at", nowIso)
        .select("id");
      if (error) {
        if (isMissingSiteTable(error)) throw new SiteOrdersUnavailableError();
        throw fail("annulation", error);
      }
      return (data ?? []).length > 0;
    },
    async listOpen(restaurantId, memberId, sinceIso) {
      const { data, error } = await admin
        .from("site_orders")
        .select("id, number, lines, status, created_at, member_id, pickup_at, kitchen_at")
        .eq("restaurant_id", restaurantId).eq("member_id", memberId)
        .in("status", ["recue", "prete"])
        .gt("pickup_at", sinceIso)
        .order("pickup_at", { ascending: true })
        .limit(10);
      if (error) {
        if (isMissingSiteTable(error)) throw new SiteOrdersUnavailableError();
        throw fail("mes commandes", error);
      }
      return (data ?? []) as MineRow[];
    },
  };
}
