import { NextResponse, type NextRequest } from "next/server";
import { checkIpRateLimit, hashIp } from "@/lib/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase";
import { siteOrdersAvailable } from "@/lib/site-orders/access";
import { cancelOwnOrder } from "@/lib/site-orders/client-cancel";
import { supabaseClientCancelDb, supabaseOrdersDb } from "@/lib/site-orders/db";
import { readPlanning } from "@/lib/site-orders/planning-db";
import { SiteOrdersUnavailableError } from "@/lib/site-orders/service";

// ADR 0109 §8 — le client annule SA commande planifiée, tant que la cuisine n'a pas commencé. FERMÉE comme le reste (404 sans le
// drapeau ET le forfait). Le compte vient de la session, jamais du corps de la demande ; la commande d'un autre compte répond
// « introuvable ». Aucun point n'est donné pour une commande annulée.
//
// POST /api/site-orders/cancel  { restaurantId, id }  →  200 { ok: true }  ou  4xx/5xx { error, code }
//   401 `connexion` · 404 · 409 `cuisine_commencee`, `plus_possible`, `deja_annulee`, `pas_planifiee` · 503 `non_activee`

export const dynamic = "force-dynamic";

const NOT_FOUND = () => NextResponse.json({ error: "Introuvable." }, { status: 404 });

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const restaurantId = typeof body?.restaurantId === "string" ? body.restaurantId : "";
  const id = typeof body?.id === "string" ? body.id : "";
  if (!restaurantId || !(await siteOrdersAvailable(restaurantId))) return NOT_FOUND();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NOT_FOUND();

  let memberId: string | null = null;
  try {
    const { data: { user } } = await (await createServerSupabaseClient()).auth.getUser();
    memberId = user?.id ?? null;
  } catch {
    memberId = null;
  }
  if (memberId === null) return NextResponse.json({ error: "Connecte-toi pour annuler ta commande.", code: "connexion" }, { status: 401 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "inconnue";
  if (!(await checkIpRateLimit(hashIp(ip), "site_order_cancel", 20, 600))) {
    return NextResponse.json({ error: "Trop de demandes en peu de temps. Réessaie dans quelques minutes, ou appelle le restaurant.", code: "limite" }, { status: 429 });
  }

  const record = (reason: string) => supabaseOrdersDb().recordRefusal(restaurantId, reason);
  try {
    // Sans la migration 20261202-1500, la colonne qui dit « annulée par le client » n'existe pas : le bouton n'est pas proposé.
    if (!(await readPlanning(restaurantId)).cancelReady) {
      return NextResponse.json({ error: "L'annulation en ligne n'est pas encore activée. Appelle le restaurant.", code: "non_activee" }, { status: 503 });
    }
    const result = await cancelOwnOrder(supabaseClientCancelDb(), restaurantId, memberId, id, new Date());
    if (!result.ok) {
      // La trace : les refus de l'annulation se comptent (« cuisine_commencee » = le client a tardé), les succès aussi.
      if (result.code !== "introuvable") await record(`annulation_refusee_${result.code}`);
      return NextResponse.json({ error: result.message, code: result.code }, { status: result.status });
    }
    await record("annulation_client");
    console.info(`[site-orders] restaurant=${restaurantId} commande=${id} annulée par le client`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof SiteOrdersUnavailableError) return NextResponse.json({ error: e.message, code: "indisponible" }, { status: 503 });
    console.error(`[site-orders] restaurant=${restaurantId} annulation :`, e);
    return NextResponse.json({ error: "Un souci de notre côté. Réessaie dans un instant, ou appelle le restaurant.", code: "indisponible" }, { status: 500 });
  }
}
