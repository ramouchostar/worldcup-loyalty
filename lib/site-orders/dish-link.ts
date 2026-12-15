// ADR 0111 §1 (« Reste à raccorder ») — le lien direct vers un plat : `/commander/<établissement>?plat=<identifiant>`.
// Un article, une offre ou un message peut renvoyer vers un plat précis ; la page de commande ouvre alors la fiche de CE plat.
// Logique PURE et testée. L'identifiant vient de l'adresse : il n'est JAMAIS interprété autrement que comme une clé cherchée dans
// la carte du jour de CET établissement (aucune requête, aucun motif de recherche, aucune comparaison partielle).
//
// `?panier=1` (« Voir mon panier » d'une page d'article) ouvre le panier gardé dans le navigateur, quand il y en a un.

import type { PublicItem, PublicMenu } from "./menu";

/** Longueur maximale d'un identifiant lu dans l'adresse (un UUID en fait 36) : au-delà, ce n'est pas un identifiant. */
const MAX_ID = 64;

/** La phrase quand le plat du lien n'est pas (ou plus) sur la carte d'aujourd'hui : absent, caché, sans prix ou inconnu. */
export const DISH_GONE_NOTE = "Ce plat n'est plus proposé aujourd'hui. Voici la carte du jour.";

/** Les compteurs de la trace (`site_order_refusals.reason`, aucune donnée du client). */
export const DISH_LINK_EVENTS = {
  plat_ouvert: "plat_lien_ouvert",
  plat_absent: "plat_lien_absent",
} as const;
export type DishLinkEvent = keyof typeof DISH_LINK_EVENTS;

export type LinkParams = { plat: string | null; panier: boolean };

/** Ce que l'adresse demande : un plat (identifiant brut, borné), et/ou l'ouverture du panier. Rien d'autre n'est lu. */
export function readLinkParams(search: string): LinkParams {
  let p: URLSearchParams;
  try {
    p = new URLSearchParams(search);
  } catch {
    return { plat: null, panier: false };
  }
  const raw = p.get("plat");
  const plat = raw !== null && raw.trim() !== "" && raw.length <= MAX_ID ? raw.trim() : null;
  return { plat, panier: p.get("panier") === "1" };
}

export type DishLinkResult =
  | { kind: "none" }
  | { kind: "open"; item: PublicItem }
  | { kind: "gone"; note: string };

/** Le plat du lien dans la carte d'aujourd'hui : égalité stricte sur l'identifiant, rien d'autre. */
export function resolveDishLink(plat: string | null, menu: Pick<PublicMenu, "categories">): DishLinkResult {
  if (plat === null) return { kind: "none" };
  for (const category of menu.categories) {
    for (const item of category.items) if (item.id === plat) return { kind: "open", item };
  }
  return { kind: "gone", note: DISH_GONE_NOTE };
}

/** L'adresse d'un plat : un seul constructeur, pour que les articles, les offres et les messages disent la même chose. */
export const dishLink = (restaurantId: string, itemId: string): string => `/commander/${restaurantId}?plat=${encodeURIComponent(itemId)}`;
/** L'adresse du panier gardé (page de commande, panier ouvert). */
export const cartLink = (restaurantId: string): string => `/commander/${restaurantId}?panier=1`;

/** L'adresse sans les paramètres du lien (le reste, par exemple `depuis=app`, est gardé) : recharger ne rouvre pas la fiche. */
export function withoutLinkParams(search: string): string {
  const p = new URLSearchParams(search);
  p.delete("plat");
  p.delete("panier");
  const rest = p.toString();
  return rest === "" ? "" : `?${rest}`;
}
