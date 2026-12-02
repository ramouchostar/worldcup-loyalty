"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { readJsonSafe } from "@/lib/fetch-json";
import type { MineView } from "@/lib/site-orders/client-cancel";
import { pickupWhen } from "@/lib/site-orders/pickup-text";
import { ghost, notice, primary, telHref } from "./ui";

// ADR 0109 §8 — « Mes commandes à venir ». Une commande « reçue » dont la cuisine n'a pas commencé s'annule en deux temps
// (jamais de boîte du navigateur). Passé le lancement, ou si le restaurant l'a avancée : plus de bouton, le téléphone.
// AUCUN point ni euro ici (ADR 0007, 0028).

type Mine = { signedIn: boolean; cancelReady: boolean; phone: string | null; orders: MineView[] };

export function MyOrders({ restaurantId }: { restaurantId: string }) {
  const [data, setData] = useState<Mine | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelled, setCancelled] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/site-orders/mine?restaurantId=${encodeURIComponent(restaurantId)}`, { cache: "no-store" });
      const { data: body } = await readJsonSafe<Mine>(res);
      if (!res.ok || !body) { setLoadError(true); return; }
      setData(body);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [restaurantId]);

  useEffect(() => { void load(); }, [load]);

  async function cancel(id: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/site-orders/cancel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ restaurantId, id }) });
      const { data: body } = await readJsonSafe<{ error?: string }>(res);
      if (res.ok) setCancelled((c) => c + 1);
      else setError(body?.error ?? "L'annulation n'a pas abouti. Appelle le restaurant.");
      setAsking(null);
      await load();
    } catch {
      setError("L'annulation n'a pas abouti. Vérifie ta connexion, ou appelle le restaurant.");
    } finally {
      setBusy(false);
    }
  }

  const call = data?.phone ? <a href={telHref(data.phone)} className={`${ghost} w-full`}>Appeler le restaurant</a> : null;

  return (
    <div className="space-y-4 p-4">
      <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-ink">Mes commandes à venir</h1>

      {loadError && !data && (
        <div className="space-y-3">
          <p role="alert" className="text-[15px] text-danger">Tes commandes n&apos;ont pas pu être lues. Vérifie ta connexion.</p>
          <button type="button" className={`${ghost} w-full`} onClick={() => void load()}>Réessayer</button>
        </div>
      )}
      {!data && !loadError && <p className="text-[15px] text-ink-muted">Lecture de tes commandes…</p>}

      {data && !data.signedIn && (
        <div className="space-y-3">
          <p className={notice}>Connecte-toi pour voir tes commandes à venir.</p>
          <Link href="/login" className={`${primary} w-full`}>Me connecter</Link>
        </div>
      )}

      {error && <p role="alert" className="rounded-lg border border-danger bg-white px-3.5 py-3 text-[15px] text-danger">{error}</p>}

      {cancelled > 0 && (
        <div role="status" className="space-y-3 rounded-lg border border-paper-border bg-paper-subtle px-3.5 py-3">
          <p className="text-[15px] font-semibold text-ink">{cancelled > 1 ? "Tes commandes sont annulées." : "Ta commande est annulée."}</p>
          <p className="text-[13px] text-ink-muted">Le restaurant en est prévenu dans sa console. Aucun point n&apos;est donné pour une commande annulée.</p>
          <Link href={`/commander/${restaurantId}`} className={`${primary} w-full`}>Passer une autre commande</Link>
        </div>
      )}

      {data?.signedIn && data.orders.length === 0 && cancelled === 0 && (
        <div className="space-y-3">
          <p className={notice}>Tu n&apos;as aucune commande à venir ici.</p>
          <Link href={`/commander/${restaurantId}`} className={`${primary} w-full`}>Passer une commande</Link>
        </div>
      )}

      {data?.signedIn && data.orders.map((o) => (
        <section key={o.id} aria-label={`Commande n° ${o.number}`} className="space-y-2 rounded-lg border border-paper-border bg-white px-3.5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold text-ink">Commande n° {o.number}</h2>
            <span className="rounded-full bg-paper-subtle px-2.5 py-0.5 text-[13px] font-semibold text-ink">{o.status === "prete" ? "Prête" : o.canCancel ? "Reçue" : "En préparation"}</span>
          </div>
          <p className="text-[15px] text-ink">Retrait {pickupWhen(o.pickupAt, new Date())}</p>
          <ul className="text-[13px] text-ink-muted">{o.lines.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>

          {o.canCancel && asking !== o.id && (
            <>
              <p className="text-[13px] text-ink-muted">Tu peux annuler jusqu&apos;à {o.cancelUntil} : la cuisine s&apos;y met ensuite.</p>
              <button type="button" className={`${ghost} w-full`} onClick={() => { setAsking(o.id); setError(null); }}>Annuler cette commande</button>
            </>
          )}
          {o.canCancel && asking === o.id && (
            <div className="space-y-2 border-t border-paper-border pt-3">
              <p className="text-[15px] font-semibold text-ink">Annuler cette commande ?</p>
              <p className="text-[13px] text-ink-muted">C&apos;est définitif. Pour retrouver cette heure, il faudra repasser commande, et la place peut être prise.</p>
              <button type="button" disabled={busy} className={`${primary} w-full`} onClick={() => void cancel(o.id)}>{busy ? "Annulation…" : "Oui, annuler"}</button>
              <button type="button" disabled={busy} className={`${ghost} w-full`} onClick={() => setAsking(null)}>Non, la garder</button>
            </div>
          )}
          {!o.canCancel && (
            <>
              <p className="rounded-lg border border-paper-border bg-paper-subtle px-3 py-2 text-[13px] text-ink-muted">
                {data.cancelReady
                  ? "La cuisine a commencé : cette commande ne peut plus s'annuler ici. Appelle le restaurant."
                  : "Pour annuler cette commande, appelle le restaurant."}
              </p>
              {call}
            </>
          )}
        </section>
      ))}
    </div>
  );
}
