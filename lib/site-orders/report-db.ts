// ADR 0108 §6 — les lectures du rapport de la semaine (service role : des euros et des comptes). Lecture seule.
// Lu PAR PAGES et refusé s'il est tronqué (`fetchAllRowsStrict`) : un rapport construit sur un échantillon serait faux sans
// que rien ne le dise. La liste de la console (`listOrders`, 200 lignes) ne convient donc pas ici.

import { createAdminClient } from "../supabase";
import { fetchAllRowsStrict } from "../paged-select";
import { isMissingColumn, isMissingSiteTable } from "./db";
import { isOrderStatus, readLines } from "./order";
import { REPORT_REASONS, buildWeeklyReport, reportWindow, type ReportMembership, type ReportOrder, type WeeklyReport } from "./report";
import { SiteOrdersUnavailableError } from "./service";

type Row = {
  id: string; status: string; created_at: string; ready_at: string | null; total_cents: number; lines: unknown;
  member_id?: string | null; pickup_at?: string | null; kitchen_at?: string | null; cancelled_by?: string | null;
};

const COLUMNS = "id, status, created_at, ready_at, total_cents, lines";

export async function loadWeeklyReport(restaurantId: string, now: Date = new Date()): Promise<WeeklyReport> {
  const admin = createAdminClient();
  const { sinceIso } = reportWindow(now);

  // Envoyées dans la fenêtre (les nouveaux membres) OU à retirer dans la fenêtre (le reste du rapport, ADR 0109 §6).
  const readOrders = (columns: string, planned: boolean) =>
    fetchAllRowsStrict<Row>("rapport, commandes", async (from, to) => {
      const query = admin.from("site_orders").select(columns).eq("restaurant_id", restaurantId);
      const windowed = planned ? query.or(`created_at.gte.${sinceIso},pickup_at.gte.${sinceIso}`) : query.gte("created_at", sinceIso);
      const { data, error } = await windowed.order("created_at").order("id").range(from, to);
      return { data: data as unknown as Row[] | null, error };
    });

  try {
    let linked = true;
    let planned = true;
    let by = true;
    let rows: Row[] | null = null;
    while (rows === null) {
      const columns = [COLUMNS, ...(linked ? ["member_id"] : []), ...(by ? ["cancelled_by"] : []), ...(planned ? ["pickup_at, kitchen_at"] : [])].join(", ");
      try {
        rows = await readOrders(columns, planned);
      } catch (e) {
        // Une migration absente : le rapport sort quand même, sans ce qu'elle apporte (fail-open), et le journal le dit.
        const error = { message: e instanceof Error ? e.message : String(e) };
        if (planned && isMissingColumn(error) && /pickup_at|kitchen_at/.test(error.message)) planned = false;
        else if (by && isMissingColumn(error) && /cancelled_by/.test(error.message)) by = false;
        else if (linked && isMissingColumn(error) && /member_id/.test(error.message)) {
          console.warn("[site-orders] colonne member_id absente (migration 20261120-2000 à appliquer) : rapport sans les nouveaux membres.");
          linked = false;
        } else throw e;
      }
    }

    const [refusals, memberships] = await Promise.all([
      fetchAllRowsStrict<{ reason: string; created_at: string }>("rapport, refus", (from, to) =>
        admin.from("site_order_refusals").select("reason, created_at").eq("restaurant_id", restaurantId).gte("created_at", sinceIso).in("reason", [...REPORT_REASONS]).order("created_at").order("id").range(from, to)),
      linked
        ? fetchAllRowsStrict<{ user_id: string; joined_at: string }>("rapport, adhésions", (from, to) =>
            admin.from("memberships").select("user_id, joined_at").eq("restaurant_id", restaurantId).gte("joined_at", sinceIso).order("joined_at").order("user_id").range(from, to))
        : Promise.resolve(null),
    ]);

    const orders: ReportOrder[] = rows.map((r) => ({
      id: r.id, status: isOrderStatus(r.status) ? r.status : "recue", createdAt: r.created_at, readyAt: r.ready_at, totalCents: r.total_cents,
      lines: readLines(r.lines), memberId: r.member_id ?? null, pickupAt: r.pickup_at ?? null, kitchenAt: r.kitchen_at ?? null,
      cancelledBy: r.cancelled_by === "client" ? "client" : r.status === "annulee" ? "restaurant" : null,
    }));
    const joined: ReportMembership[] | null = memberships === null ? null : memberships.map((m) => ({ userId: m.user_id, joinedAt: m.joined_at }));
    return buildWeeklyReport({ orders, refusals: refusals.map((r) => ({ reason: r.reason, createdAt: r.created_at })), memberships: joined, now, planning: planned });
  } catch (e) {
    // `fetchAllRowsStrict` ne garde que le message : la table absente se reconnaît à lui.
    if (e instanceof Error && isMissingSiteTable({ message: e.message })) throw new SiteOrdersUnavailableError();
    throw e;
  }
}
