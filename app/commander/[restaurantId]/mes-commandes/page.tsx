import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MyOrders } from "@/components/commander/MyOrders";
import { TopBack } from "@/components/commander/articles/TopBack";
import { getRestaurantBranding } from "@/lib/restaurant";
import { siteOrdersAvailable } from "@/lib/site-orders/access";
import { commanderStyle } from "@/lib/site-orders/theme";

// ADR 0109 §8 — « Mes commandes à venir » : les commandes planifiées du compte connecté, et l'annulation tant que la cuisine
// n'a pas commencé. FERMÉE comme la page de commande (404 sans le drapeau ET le forfait), non indexée.

export const metadata: Metadata = { title: "Mes commandes à venir", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function MyOrdersPage({ params }: { params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await params;
  if (!(await siteOrdersAvailable(restaurantId))) notFound();
  const branding = await getRestaurantBranding(restaurantId);
  return (
    <div data-app="commander" className="min-h-screen bg-white font-brand" style={commanderStyle(branding)}>
      <main className="mx-auto max-w-2xl pb-12">
        <TopBack href={`/commander/${restaurantId}`} label="Retour à la carte" />
        <MyOrders restaurantId={restaurantId} />
      </main>
    </div>
  );
}
