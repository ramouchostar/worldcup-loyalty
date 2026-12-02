import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase";
import { siteOrdersAvailable } from "@/lib/site-orders/access";
import { mineView } from "@/lib/site-orders/client-cancel";
import { supabaseClientCancelDb } from "@/lib/site-orders/db";
import { readPlanning } from "@/lib/site-orders/planning-db";
import { readRestaurantContact } from "@/lib/site-orders/page-settings-db";
import { OPEN_PLANNED_STALE_HOURS } from "@/lib/site-orders/planning";
import { SiteOrdersUnavailableError } from "@/lib/site-orders/service";

// ADR 0109 §8 — « Mes commandes à venir » : les commandes planifiées encore ouvertes DU COMPTE CONNECTÉ dans ce restaurant. FERMÉE
// comme le reste. Ni prénom ni téléphone du client, ni prix, ni points : seulement ce qu'il faut pour savoir quoi annuler.
//
// GET /api/site-orders/mine?restaurantId=…  →  { signedIn, cancelReady, phone, orders: MineView[] }

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const restaurantId = req.nextUrl.searchParams.get("restaurantId") ?? "";
  if (!restaurantId || !(await siteOrdersAvailable(restaurantId))) return NextResponse.json({ error: "Introuvable." }, { status: 404 });
  const headers = { "cache-control": "no-store" };
  try {
    const { data: { user } } = await (await createServerSupabaseClient()).auth.getUser();
    if (!user) return NextResponse.json({ signedIn: false, cancelReady: false, phone: null, orders: [] }, { headers });
    const now = new Date();
    const since = new Date(now.getTime() - OPEN_PLANNED_STALE_HOURS * 3600 * 1000).toISOString();
    const [planning, rows, contact] = await Promise.all([
      readPlanning(restaurantId),
      supabaseClientCancelDb().listOpen(restaurantId, user.id, since),
      readRestaurantContact(restaurantId).catch(() => null),
    ]);
    const orders = rows.flatMap((r) => { const v = mineView(r, now, planning.cancelReady === true); return v ? [v] : []; });
    return NextResponse.json({ signedIn: true, cancelReady: planning.cancelReady === true, phone: contact?.phone ?? null, orders }, { headers });
  } catch (e) {
    if (e instanceof SiteOrdersUnavailableError) return NextResponse.json({ signedIn: true, cancelReady: false, phone: null, orders: [] }, { headers });
    console.error(`[site-orders] restaurant=${restaurantId} mes commandes :`, e);
    return NextResponse.json({ error: "Un souci de notre côté." }, { status: 500, headers });
  }
}
