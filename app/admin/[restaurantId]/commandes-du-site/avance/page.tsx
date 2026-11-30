import { notFound, redirect } from "next/navigation";
import { PageHeader, Restricted } from "@/components/admin/ui";
import { BackLink } from "@/components/admin/site-orders/info-ui";
import { PlanningView } from "@/components/admin/site-orders/PlanningView";
import { canManageEstablishment, getAdminAccess } from "@/lib/admin-guard";
import { createServerSupabaseClient } from "@/lib/supabase";
import { siteOrdersAvailable } from "@/lib/site-orders/access";

// ADR 0109 — les réglages des commandes à l'avance : les couper, le temps de préparation, les jours fériés, fermer un jour.
// Gérant et manager seulement (les droits de « Infos de ma page »), mêmes portes que les commandes du site.
export default async function SitePlanningPage({ params }: { params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await params;
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!canManageEstablishment(await getAdminAccess(user.id, restaurantId))) return <Restricted />;
  if (!(await siteOrdersAvailable(restaurantId))) notFound();

  return (
    <div className="max-w-lg space-y-4">
      <div>
        <BackLink href={`/admin/${restaurantId}/commandes-du-site`} label="Commandes du site" />
        <PageHeader title="Commandes à l'avance" subtitle="Tes clients choisissent leur heure de retrait. Retrait et paiement au comptoir." />
      </div>
      <PlanningView restaurantId={restaurantId} />
    </div>
  );
}
