import { NextResponse, type NextRequest } from "next/server";
import { requireEstablishmentManager } from "@/lib/admin-guard";
import { siteOrdersAvailable } from "@/lib/site-orders/access";
import { readFiche } from "@/lib/site-orders/fiche-db";
import { serviceDay } from "@/lib/site-orders/hours";
import { usesOwnHours } from "@/lib/site-orders/hours-source";
import { readPageSettings, savePageSettings, type SettingsPatch } from "@/lib/site-orders/page-settings-db";
import { ficheSpecialDays } from "@/lib/site-orders/planning";
import { holidayQuestions, planPlanningAction, planningView } from "@/lib/site-orders/planning-console";
import { readPlanning } from "@/lib/site-orders/planning-db";

// ADR 0109 — les commandes à l'avance dans la console : les couper, le temps de préparation, les jours fériés. Gérant et manager
// seulement (les droits de « Infos de ma page »), fermée comme le reste (404 sans le drapeau ET le forfait). Fermer un jour passe
// par `PUT /api/admin/site-orders/info` (action `add_closure`).
//
// GET /api/admin/site-orders/planning?restaurantId=…                → PlanningView (aucune lecture Google)
// GET /api/admin/site-orders/planning?restaurantId=…&vue=questions  → { questions: HolidayRow[] } : les « ouvres-tu ? » à poser.
//     La fiche n'est lue (UN appel Google) que si un jour férié des sept prochains jours attend une réponse et que ses horaires
//     viennent de Google : ceux qu'elle annonce ne sont pas demandés. La console l'appelle une fois par ouverture, jamais en boucle.
// PUT /api/admin/site-orders/planning { restaurantId, action, … }    → { ok: true }
//     action : off {off} | prep {minutes} | holiday {day, open}

export const dynamic = "force-dynamic";

const NOT_FOUND = () => NextResponse.json({ error: "Introuvable." }, { status: 404 });
const BROKEN = () => NextResponse.json({ error: "Erreur serveur. Réessaie dans un instant." }, { status: 500 });
const noStore = { headers: { "cache-control": "no-store" } };

export async function GET(req: NextRequest) {
  const restaurantId = req.nextUrl.searchParams.get("restaurantId") ?? "";
  if (!restaurantId) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  const guard = await requireEstablishmentManager(restaurantId);
  if (!guard.ok) return guard.response;
  if (!(await siteOrdersAvailable(restaurantId))) return NOT_FOUND();
  try {
    const now = new Date();
    const planning = await readPlanning(restaurantId);
    if (req.nextUrl.searchParams.get("vue") !== "questions") {
      return NextResponse.json(planningView(await readPageSettings(restaurantId), planning, now), noStore);
    }
    if (!planning.ready || planning.off) return NextResponse.json({ questions: [] }, noStore);
    const settings = await readPageSettings(restaurantId);
    const today = serviceDay(now);
    let questions = holidayQuestions(settings, planning, today);
    if (questions.length > 0 && !usesOwnHours(settings)) {
      questions = holidayQuestions(settings, planning, today, ficheSpecialDays(await readFiche(restaurantId)));
    }
    return NextResponse.json({ questions }, noStore);
  } catch (e) {
    console.error(`[site-order-planning] restaurant=${restaurantId} lecture :`, e);
    return BROKEN();
  }
}

export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const restaurantId = typeof body?.restaurantId === "string" ? body.restaurantId : "";
  if (!restaurantId) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  const guard = await requireEstablishmentManager(restaurantId);
  if (!guard.ok) return guard.response;
  if (!(await siteOrdersAvailable(restaurantId))) return NOT_FOUND();
  try {
    const [settings, planning] = await Promise.all([readPageSettings(restaurantId), readPlanning(restaurantId)]);
    const plan = planPlanningAction(body, settings, planning, new Date());
    if (!plan.ok) return NextResponse.json({ error: plan.error }, { status: plan.status });
    const saved = await savePageSettings(restaurantId, plan.patch as SettingsPatch, guard.userId);
    if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: saved.status });
    console.info(`[site-order-planning] restaurant=${restaurantId} user=${guard.userId} geste=${body.action}${typeof body.open === "boolean" ? ` ouvert=${body.open}` : ""}${typeof body.off === "boolean" ? ` coupees=${body.off}` : ""}`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(`[site-order-planning] restaurant=${restaurantId} écriture :`, e);
    return BROKEN();
  }
}
