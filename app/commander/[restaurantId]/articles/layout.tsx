import { getRestaurantBranding } from "@/lib/restaurant";
import { commanderStyle } from "@/lib/site-orders/theme";
import { openArticles } from "./load";

// ADR 0111 §1, ADR 0108 §4 — les pages d'articles sont à l'image du restaurant, comme la page de commande : ses couleurs
// (rendues lisibles par lib/site-orders/theme.ts) et sa police, posées une fois ici pour la liste et chaque article.
// Même porte que les pages (drapeau ET forfait Pro, sinon 404) : `openArticles` est mis en cache par requête, la page
// ne la repaie pas. `getRestaurantBranding` ne lève jamais : sans marque lisible, les couleurs de Boosteats servent.

export default async function ArticlesLayout({ children, params }: { children: React.ReactNode; params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await params;
  await openArticles(restaurantId);
  const branding = await getRestaurantBranding(restaurantId);
  return (
    <div data-app="commander" className="min-h-screen bg-white font-brand" style={commanderStyle(branding)}>
      {children}
    </div>
  );
}
