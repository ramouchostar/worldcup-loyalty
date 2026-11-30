// ADR 0071 — Google Places API (New), pour l'audit gratuit public.
// SERVEUR UNIQUEMENT : la clé GOOGLE_PLACES_API_KEY ne sort jamais vers le
// navigateur (pas de NEXT_PUBLIC_). Seules les URL de photos renvoyées par
// Google (lh3.googleusercontent.com, sans clé) descendent au client.
//
// Coûts indicatifs (grille Google 2026) : suggestions gratuites quand la
// session se termine par une fiche ; fiche avec avis et photos = niveau
// Enterprise + Atmosphere ; voisins avec note = Enterprise ; photo = Essentials.
// Chaque appel est compté dans `calls` pour mesurer le coût réel.

const BASE = "https://places.googleapis.com/v1";

// Rectangle qui couvre la Belgique : la recherche d'inscription restaurateur
// (ADR 0075 §1) n'est pas limitée à Bruxelles, seul l'audit l'est.
const BELGIUM_RECT = {
  low: { latitude: 49.49, longitude: 2.54 },
  high: { latitude: 51.51, longitude: 6.41 },
};

// Rectangle qui couvre la Région de Bruxelles-Capitale. Le filtre exact se
// fait ensuite sur le code postal de la fiche (ADR 0069 §2).
const BRUSSELS_RECT = {
  low: { latitude: 50.763, longitude: 4.244 },
  high: { latitude: 50.914, longitude: 4.482 },
};

export class PlacesError extends Error {
  constructor(message: string, readonly status: number | null = null) {
    super(message);
    this.name = "PlacesError";
  }
}

export function isPlacesConfigured(): boolean {
  return !!process.env.GOOGLE_PLACES_API_KEY;
}

function key(): string {
  const k = process.env.GOOGLE_PLACES_API_KEY;
  if (!k) throw new PlacesError("clé GOOGLE_PLACES_API_KEY absente");
  return k;
}

async function call<T>(path: string, init: { method?: "GET" | "POST"; body?: unknown; fieldMask: string; timeoutMs?: number }): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 10_000);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: init.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key(),
        "X-Goog-FieldMask": init.fieldMask,
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: ctrl.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new PlacesError(`Places ${res.status}${detail ? ` : ${detail.slice(0, 200)}` : ""}`, res.status);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

// ─── Suggestions ─────────────────────────────────────────────────────────────

export interface Suggestion {
  placeId: string;
  name: string;
  address: string;
}

export async function suggest(input: string, sessionToken: string, zone: "bruxelles" | "belgique" = "bruxelles"): Promise<Suggestion[]> {
  const j = await call<{ suggestions?: { placePrediction?: { placeId: string; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } }; text?: { text: string } } }[] }>(
    "/places:autocomplete",
    {
      method: "POST",
      fieldMask: "suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.text",
      body: {
        input,
        sessionToken,
        languageCode: "fr",
        regionCode: "be",
        includedRegionCodes: ["be"],
        locationRestriction: { rectangle: zone === "belgique" ? BELGIUM_RECT : BRUSSELS_RECT },
      },
    },
  );
  return (j.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter((p): p is NonNullable<typeof p> => !!p?.placeId)
    .map((p) => ({
      placeId: p.placeId,
      name: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "",
      address: (p.structuredFormat?.secondaryText?.text ?? "").replace(/,\s*Belgi(que|um|ë)$/i, ""),
    }))
    .slice(0, 5);
}

// ─── Fiche ───────────────────────────────────────────────────────────────────

export interface PlaceReview {
  rating: number | null;
  text: string | null;
  when: string | null;
  publishTime: string | null;
  /** Initiale de l'auteur seulement (ADR 0025, ADR 0071 §2). */
  initial: string;
}

export interface PlaceDetails {
  id: string;
  name: string;
  address: string | null;
  postalCode: string | null;
  /** Commune (« locality » Google) — le secteur d'un établissement inscrit. */
  locality: string | null;
  lat: number | null;
  lng: number | null;
  rating: number | null;
  reviewsCount: number | null;
  website: string | null;
  phone: string | null;
  primaryType: string | null;
  category: string | null;
  types: string[];
  mapsUri: string | null;
  summary: string | null;
  hasHours: boolean;
  openNow: boolean | null;
  photoNames: string[];
  reviews: PlaceReview[];
  services: { dineIn: boolean | null; takeout: boolean | null; delivery: boolean | null };
}

interface RawPlace {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  addressComponents?: { longText?: string; types?: string[] }[];
  location?: { latitude?: number; longitude?: number };
  rating?: number;
  userRatingCount?: number;
  websiteUri?: string;
  nationalPhoneNumber?: string;
  primaryType?: string;
  primaryTypeDisplayName?: { text?: string };
  types?: string[];
  googleMapsUri?: string;
  editorialSummary?: { text?: string };
  regularOpeningHours?: { openNow?: boolean; weekdayDescriptions?: string[] };
  photos?: { name: string }[];
  reviews?: { rating?: number; text?: { text?: string }; originalText?: { text?: string }; relativePublishTimeDescription?: string; publishTime?: string; authorAttribution?: { displayName?: string } }[];
  dineIn?: boolean;
  takeout?: boolean;
  delivery?: boolean;
}

/** Initiale d'un nom d'auteur, jamais le nom lui-même. */
export function initialOf(name: string | null | undefined): string {
  const c = (name ?? "").trim().charAt(0).toUpperCase();
  return /\p{L}/u.test(c) ? c : "·";
}

export function toDetails(p: RawPlace): PlaceDetails {
  const postal = p.addressComponents?.find((c) => c.types?.includes("postal_code"))?.longText ?? null;
  const locality =
    p.addressComponents?.find((c) => c.types?.includes("locality"))?.longText ??
    p.addressComponents?.find((c) => c.types?.includes("postal_town"))?.longText ??
    null;
  return {
    id: p.id,
    name: p.displayName?.text ?? "",
    address: p.formattedAddress?.replace(/,\s*Belgi(que|um|ë)$/i, "") ?? null,
    postalCode: postal,
    locality,
    lat: p.location?.latitude ?? null,
    lng: p.location?.longitude ?? null,
    rating: p.rating ?? null,
    reviewsCount: p.userRatingCount ?? null,
    website: p.websiteUri ?? null,
    phone: p.nationalPhoneNumber ?? null,
    primaryType: p.primaryType ?? null,
    category: p.primaryTypeDisplayName?.text ?? null,
    types: p.types ?? [],
    mapsUri: p.googleMapsUri ?? null,
    summary: p.editorialSummary?.text ?? null,
    hasHours: !!p.regularOpeningHours?.weekdayDescriptions?.length,
    openNow: p.regularOpeningHours?.openNow ?? null,
    photoNames: (p.photos ?? []).map((x) => x.name),
    reviews: (p.reviews ?? []).map((r) => ({
      rating: r.rating ?? null,
      text: (r.originalText?.text ?? r.text?.text ?? "").trim() || null,
      when: r.relativePublishTimeDescription ?? null,
      publishTime: r.publishTime ?? null,
      initial: initialOf(r.authorAttribution?.displayName),
    })),
    services: { dineIn: p.dineIn ?? null, takeout: p.takeout ?? null, delivery: p.delivery ?? null },
  };
}

const DETAILS_FIELDS = [
  "id", "displayName", "formattedAddress", "addressComponents", "location", "rating", "userRatingCount",
  "websiteUri", "nationalPhoneNumber", "primaryType", "primaryTypeDisplayName", "types", "googleMapsUri",
  "editorialSummary", "regularOpeningHours", "photos", "reviews", "dineIn", "takeout", "delivery",
].join(",");

export async function placeDetails(placeId: string, sessionToken?: string | null): Promise<PlaceDetails> {
  if (!/^[\w-]{10,300}$/.test(placeId)) throw new PlacesError("identifiant de fiche invalide");
  const qs = new URLSearchParams({ languageCode: "fr", regionCode: "be" });
  if (sessionToken) qs.set("sessionToken", sessionToken);
  const p = await call<RawPlace>(`/places/${encodeURIComponent(placeId)}?${qs}`, { fieldMask: DETAILS_FIELDS });
  return toDetails(p);
}

// ADR 0087 §4 — les seules périodes d'ouverture, pour l'heure du rappel du soir
// (CA du jour). null : la fiche n'a pas d'horaires.
export type OpeningPeriod = { open?: { day?: number; hour?: number; minute?: number }; close?: { day?: number; hour?: number; minute?: number } };

export async function placeOpeningPeriods(placeId: string): Promise<OpeningPeriod[] | null> {
  if (!/^[\w-]{10,300}$/.test(placeId)) throw new PlacesError("identifiant de fiche invalide");
  const p = await call<{ regularOpeningHours?: { periods?: OpeningPeriod[] } }>(`/places/${encodeURIComponent(placeId)}`, {
    fieldMask: "regularOpeningHours.periods",
  });
  return p.regularOpeningHours?.periods?.length ? p.regularOpeningHours.periods : null;
}

// ADR 0105 (Max, horaires des jours fériés) — les jours qui ont des horaires
// exceptionnels sur la fiche. Google ne les rend que pour les 7 prochains jours
// (`currentOpeningHours.specialDays`). Liste vide : aucun jour exceptionnel posé.
type PlaceDate = { year?: number; month?: number; day?: number };

export async function placeSpecialDays(placeId: string): Promise<string[]> {
  if (!/^[\w-]{10,300}$/.test(placeId)) throw new PlacesError("identifiant de fiche invalide");
  const p = await call<{ currentOpeningHours?: { specialDays?: { date?: PlaceDate }[] } }>(`/places/${encodeURIComponent(placeId)}`, {
    fieldMask: "currentOpeningHours.specialDays",
  });
  return (p.currentOpeningHours?.specialDays ?? [])
    .map((s) => s.date)
    .filter((d): d is Required<PlaceDate> => !!d?.year && !!d.month && !!d.day)
    .map((d) => `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`);
}

// Fiche réduite pour l'inscription (ADR 0075) : pas d'avis, de photos ni
// d'horaires — seulement ce qui pré-remplit l'établissement.
const SIGNUP_FIELDS = [
  "id", "displayName", "formattedAddress", "addressComponents", "location", "websiteUri",
  "nationalPhoneNumber", "primaryType", "primaryTypeDisplayName", "types", "googleMapsUri",
].join(",");

export async function placeForSignup(placeId: string, sessionToken?: string | null): Promise<PlaceDetails> {
  if (!/^[\w-]{10,300}$/.test(placeId)) throw new PlacesError("identifiant de fiche invalide");
  const qs = new URLSearchParams({ languageCode: "fr", regionCode: "be" });
  if (sessionToken) qs.set("sessionToken", sessionToken);
  const p = await call<RawPlace>(`/places/${encodeURIComponent(placeId)}?${qs}`, { fieldMask: SIGNUP_FIELDS });
  return toDetails(p);
}

// Position seule d'une fiche (inscription, rattrapage) : le champ le moins cher
// de Places. null : la fiche n'a pas de position.
export async function placeLocation(placeId: string): Promise<{ lat: number; lng: number } | null> {
  if (!/^[\w-]{10,300}$/.test(placeId)) throw new PlacesError("identifiant de fiche invalide");
  const p = await call<{ location?: { latitude?: number; longitude?: number } }>(`/places/${encodeURIComponent(placeId)}`, {
    fieldMask: "location",
  });
  const lat = p.location?.latitude;
  const lng = p.location?.longitude;
  return typeof lat === "number" && typeof lng === "number" ? { lat, lng } : null;
}

// Note et nombre d'avis seuls (page Stats de la console) : deux champs, sans
// avis ni photos. null : la fiche n'a pas encore de note.
export async function placeRating(placeId: string): Promise<{ rating: number; count: number } | null> {
  if (!/^[\w-]{10,300}$/.test(placeId)) throw new PlacesError("identifiant de fiche invalide");
  const p = await call<{ rating?: number; userRatingCount?: number }>(`/places/${encodeURIComponent(placeId)}`, {
    fieldMask: "rating,userRatingCount",
  });
  return typeof p.rating === "number" ? { rating: p.rating, count: p.userRatingCount ?? 0 } : null;
}

// ADR 0108 §4, ADR 0109 §3 — ce que l'espace de commande lit sur la fiche : horaires (ordinaires et des sept prochains jours,
// exceptions comprises), état de l'établissement, note et nombre d'avis. UN seul appel « Place Details Enterprise ».
// Rien n'est gardé : les conditions Google Maps Platform n'autorisent le cache que de la latitude, de la longitude et de
// l'identifiant de fiche (voir la note de mise en œuvre de l'ADR 0108). L'appelant lit à chaque besoin.
export type HoursPoint = {
  day?: number; hour?: number; minute?: number;
  /** Jour local de l'établissement : présent sur les horaires « courants » seulement. */
  date?: { year?: number; month?: number; day?: number };
  /** Borne coupée à la fenêtre de sept jours : l'heure réelle est au-delà. */
  truncated?: boolean;
};
export type HoursBlock = {
  openNow?: boolean; periods?: { open?: HoursPoint; close?: HoursPoint }[]; nextOpenTime?: string;
  /** Horaires « courants » seulement : les jours dont la fiche annonce des horaires exceptionnels (fenêtre de sept jours). */
  specialDays?: { date?: { year?: number; month?: number; day?: number } }[];
};

export interface PlaceOrderingInfo {
  rating: number | null;
  reviewsCount: number | null;
  businessStatus: string | null;
  currentOpeningHours: HoursBlock | null;
  regularOpeningHours: HoursBlock | null;
  /** Fournisseurs tiers que Google demande de citer avec ce résultat. */
  attributions: { provider?: string; providerUri?: string }[];
  /** Lecture de la console seulement : pour dire si l'adresse et le téléphone du restaurant sont ceux de la fiche. */
  address?: string | null;
  phone?: string | null;
}

const ORDERING_FIELDS = [
  "rating", "userRatingCount", "businessStatus",
  "currentOpeningHours.openNow", "currentOpeningHours.periods", "currentOpeningHours.nextOpenTime", "currentOpeningHours.specialDays",
  "regularOpeningHours.openNow", "regularOpeningHours.periods", "regularOpeningHours.nextOpenTime",
  "attributions",
].join(",");

/** Quand le restaurant montre ses propres horaires, la page ne demande que la note : les horaires reviennent alors vides. */
const RATING_FIELDS = ["rating", "userRatingCount", "attributions"].join(",");

/** La console ajoute l'adresse et le téléphone de la fiche, écrits comme à l'inscription. */
const CONSOLE_FIELDS = `${ORDERING_FIELDS},formattedAddress,nationalPhoneNumber`;

/** `timeoutMs` court : une page de commande n'attend pas dix secondes une réponse de Google. */
export async function placeOrderingInfo(placeId: string, timeoutMs = 4_000, wanted: "horaires" | "note" | "console" = "horaires"): Promise<PlaceOrderingInfo> {
  if (!/^[\w-]{10,300}$/.test(placeId)) throw new PlacesError("identifiant de fiche invalide");
  const p = await call<{
    rating?: number; userRatingCount?: number; businessStatus?: string; currentOpeningHours?: HoursBlock;
    regularOpeningHours?: HoursBlock; attributions?: { provider?: string; providerUri?: string }[];
    formattedAddress?: string; nationalPhoneNumber?: string;
  }>(`/places/${encodeURIComponent(placeId)}?languageCode=fr&regionCode=be`, { fieldMask: wanted === "note" ? RATING_FIELDS : wanted === "console" ? CONSOLE_FIELDS : ORDERING_FIELDS, timeoutMs });
  return {
    rating: typeof p.rating === "number" ? p.rating : null,
    reviewsCount: typeof p.userRatingCount === "number" ? p.userRatingCount : null,
    businessStatus: p.businessStatus ?? null,
    currentOpeningHours: p.currentOpeningHours ?? null,
    regularOpeningHours: p.regularOpeningHours ?? null,
    attributions: p.attributions ?? [],
    ...(wanted === "console" ? { address: p.formattedAddress ?? null, phone: p.nationalPhoneNumber ?? null } : {}),
  };
}

// ─── Voisins ─────────────────────────────────────────────────────────────────

export interface Neighbor {
  id: string;
  name: string;
  rating: number | null;
  reviewsCount: number | null;
  lat: number;
  lng: number;
  category: string | null;
}

export async function nearby(lat: number, lng: number, primaryType: string | null, radiusM = 600): Promise<Neighbor[]> {
  const j = await call<{ places?: RawPlace[] }>("/places:searchNearby", {
    method: "POST",
    fieldMask: "places.id,places.displayName,places.location,places.rating,places.userRatingCount,places.primaryTypeDisplayName",
    body: {
      // Même type que la fiche quand il est précis (« fast_food_restaurant »),
      // sinon tous les restaurants autour.
      includedTypes: [primaryType && primaryType !== "point_of_interest" ? primaryType : "restaurant"],
      maxResultCount: 12,
      rankPreference: "DISTANCE",
      languageCode: "fr",
      locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: radiusM } },
    },
  });
  return (j.places ?? [])
    .filter((p) => p.location?.latitude != null && p.location?.longitude != null)
    .map((p) => ({
      id: p.id,
      name: p.displayName?.text ?? "",
      rating: p.rating ?? null,
      reviewsCount: p.userRatingCount ?? null,
      lat: p.location!.latitude!,
      lng: p.location!.longitude!,
      category: p.primaryTypeDisplayName?.text ?? null,
    }));
}

// ─── Photos ──────────────────────────────────────────────────────────────────

/** URL publique d'une photo (sans clé), pour l'afficher telle quelle dans le navigateur. */
export async function photoUri(photoName: string, maxWidthPx = 640): Promise<string | null> {
  if (!/^places\/[\w-]+\/photos\/[\w-]+$/.test(photoName)) return null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8_000);
  try {
    const res = await fetch(`${BASE}/${photoName}/media?maxWidthPx=${maxWidthPx}&skipHttpRedirect=true`, {
      headers: { "X-Goog-Api-Key": key() },
      signal: ctrl.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { photoUri?: string };
    return j.photoUri && /^https:\/\/[\w.-]+\.googleusercontent\.com\//.test(j.photoUri) ? j.photoUri : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

// ─── Recherche par texte (ADR 0076, CRM de prospection) ─────────────────────

const SEARCH_FIELDS = [
  "places.id", "places.displayName", "places.formattedAddress", "places.addressComponents", "places.location",
  "places.rating", "places.userRatingCount", "places.websiteUri", "places.nationalPhoneNumber",
  "places.primaryType", "places.primaryTypeDisplayName", "places.types", "places.googleMapsUri",
  "places.businessStatus", "places.delivery", "places.takeout", "places.dineIn",
].join(",");

/**
 * Text Search limité au rectangle de Bruxelles : jusqu'à 20 fiches ouvertes.
 * Les fiches fermées (businessStatus ≠ OPERATIONAL) sont retirées ici ; le
 * filtre exact sur le code postal reste à l'appelant (ADR 0069 §2).
 * Niveau Enterprise (note, téléphone, site) : un appel par recherche.
 */
export async function searchText(textQuery: string, maxResultCount = 20): Promise<PlaceDetails[]> {
  const j = await call<{ places?: (RawPlace & { businessStatus?: string })[] }>("/places:searchText", {
    method: "POST",
    fieldMask: SEARCH_FIELDS,
    body: {
      textQuery,
      languageCode: "fr",
      regionCode: "be",
      maxResultCount: Math.min(Math.max(maxResultCount, 1), 20),
      locationRestriction: { rectangle: BRUSSELS_RECT },
    },
  });
  return (j.places ?? []).filter((p) => !p.businessStatus || p.businessStatus === "OPERATIONAL").map(toDetails);
}
