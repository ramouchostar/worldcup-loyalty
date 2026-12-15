"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { readJsonSafe } from "@/lib/fetch-json";
import { cartStorageKey, savedCartCount } from "@/lib/restaurant-posts/cart-peek";
import type { PostCounter } from "@/lib/restaurant-posts/types";
import type { PublicMenu } from "@/lib/site-orders/menu";
import { cartLink } from "@/lib/site-orders/dish-link";
import { ghost, primary } from "../ui";

// Les gestes du lecteur (ADR 0111) : « Voir la carte », « Signaler cet article », et « Voir mon panier ». Les compteurs
// envoyés ne disent que l'article et le geste : rien sur le lecteur, et jamais une erreur à l'écran pour lui.

function count(restaurantId: string, slug: string, event: PostCounter) {
  void fetch("/api/restaurant-posts/count", {
    method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
    body: JSON.stringify({ restaurantId, slug, event }),
  }).catch(() => undefined);
}

function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-paper-border bg-white p-3" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom, 0px))" }}>
      <div className="mx-auto max-w-2xl">{children}</div>
    </div>
  );
}

/** Combien de plats attendent dans le panier gardé par la page de commande (0 : rien, périmé, illisible ou stockage refusé). Lu, jamais écrit. */
function useSavedCount(restaurantId: string, menu: PublicMenu | null): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!menu) return;
    try {
      setN(savedCartCount(localStorage.getItem(cartStorageKey(restaurantId)), menu));
    } catch {
      /* stockage refusé (navigation privée) : pas de bouton */
    }
  }, [restaurantId, menu]);
  return n;
}

const plats = (n: number) => `${n} ${n > 1 ? "plats" : "plat"}`;

/** Compte la lecture (une fois par affichage), pose « Voir la carte » (compté lui aussi) et, seulement s'il y a un panier gardé, « Voir mon panier » au-dessus. */
export function ReadAndMenuBar({ restaurantId, slug, menu }: { restaurantId: string; slug: string; menu: PublicMenu | null }) {
  const n = useSavedCount(restaurantId, menu);
  const counted = useRef<string | null>(null);
  useEffect(() => {
    if (counted.current === slug) return;
    counted.current = slug;
    count(restaurantId, slug, "lecture");
  }, [restaurantId, slug]);
  return (
    <BottomBar>
      <div className="flex flex-col gap-2">
        {n > 0 && (
          <Link href={cartLink(restaurantId)} className={`${primary} flex w-full items-center justify-center`}>
            Voir mon panier ({plats(n)})
          </Link>
        )}
        <Link href={`/commander/${restaurantId}`} onClick={() => count(restaurantId, slug, "carte")} className={`${n > 0 ? ghost : primary} flex w-full items-center justify-center`}>
          Voir la carte
        </Link>
      </div>
    </BottomBar>
  );
}

/** « Voir mon panier » : seulement quand la page de commande en a gardé un dans ce navigateur. Lu, jamais modifié. */
export function CartReturnBar({ restaurantId, menu }: { restaurantId: string; menu: PublicMenu }) {
  const n = useSavedCount(restaurantId, menu);
  if (n === 0) return null;
  return (
    <BottomBar>
      <Link href={cartLink(restaurantId)} className={`${primary} flex w-full items-center justify-center`}>
        Voir mon panier ({plats(n)})
      </Link>
    </BottomBar>
  );
}

export function ReportButton({ restaurantId, slug }: { restaurantId: string; slug: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  async function report() {
    setState("sending");
    setError(null);
    try {
      const res = await fetch("/api/restaurant-posts/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ restaurantId, slug }) });
      if (res.ok) { setState("done"); return; }
      const { data } = await readJsonSafe<{ error?: string }>(res);
      setError(data?.error ?? "Le signalement n'est pas parti. Réessaie.");
    } catch {
      setError("Le signalement n'est pas parti. Vérifie ta connexion et réessaie.");
    }
    setState("idle");
  }
  return (
    <div>
      {state === "done" ? (
        <p role="status" className="min-h-[44px] py-3 text-[15px] text-ink-muted">Merci, ton signalement est envoyé à Boosteats.</p>
      ) : (
        <button type="button" onClick={() => void report()} disabled={state === "sending"} className="inline-flex min-h-[44px] items-center text-[15px] font-semibold text-[color:var(--co-accent-text,#4F5C2D)] underline hover:text-ink disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
          Signaler cet article
        </button>
      )}
      {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
    </div>
  );
}
