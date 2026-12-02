"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card, StatusBadge } from "@/components/admin/ui";
import { readJsonSafe } from "@/lib/fetch-json";
import type { HolidayRow, PlanningView as View } from "@/lib/site-orders/planning-console";
import { ghostButton, primaryButton, textField, textLink } from "./info-ui";

// ADR 0109 — « Commandes à l'avance » : les couper, le temps de préparation, les jours fériés, fermer un jour. Gérant et
// manager. Aucune lecture Google sur cet écran.

const STATE: Record<HolidayRow["state"], { label: string; tone: "good" | "neutral" | "warn" }> = {
  ouvert: { label: "Ouvert", tone: "good" },
  ferme: { label: "Fermé", tone: "neutral" },
  a_confirmer: { label: "À confirmer", tone: "warn" },
};

export function PlanningView({ restaurantId }: { restaurantId: string }) {
  const [view, setView] = useState<View | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [prep, setPrep] = useState(20);
  const [slot, setSlot] = useState<string>("");
  const [day, setDay] = useState("");
  const hoursPage = `/admin/${restaurantId}/commandes-du-site/infos/horaires`;

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/site-orders/planning?restaurantId=${encodeURIComponent(restaurantId)}`, { cache: "no-store" });
      const { data } = await readJsonSafe<View & { error?: string }>(res);
      if (!res.ok || !data?.holidays) { setLoadError(data?.error ?? "Tes réglages n'ont pas pu être lus."); return; }
      setView(data);
      setPrep(data.prepMinutes);
      setSlot(data.slotMax ? String(data.slotMax) : "");
      setLoadError(null);
    } catch {
      setLoadError("Tes réglages n'ont pas pu être lus. Vérifie ta connexion.");
    }
  }, [restaurantId]);

  useEffect(() => { void load(); }, [load]);

  /** Un geste enregistré tout de suite ; `path` : la route (les fermetures passent par « Infos de ma page »). */
  async function put(body: Record<string, unknown>, done: string, path: "planning" | "info" = "planning"): Promise<boolean> {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const res = await fetch(`/api/admin/site-orders/${path}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ restaurantId, ...body }) });
      const { data } = await readJsonSafe<{ error?: string }>(res);
      if (!res.ok) { setError(data?.error ?? "Rien n'a été enregistré. Réessaie."); return false; }
      await load();
      setSaved(done);
      return true;
    } catch {
      setError("Rien n'a été enregistré. Vérifie ta connexion et réessaie.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!view) {
    return loadError ? (
      <Card>
        <p role="alert" className="text-[15px] text-ink">{loadError}</p>
        <button type="button" onClick={() => void load()} className={`${ghostButton} mt-3`}>Réessayer</button>
      </Card>
    ) : <p className="text-[15px] text-ink-muted">Lecture de tes réglages…</p>;
  }

  if (!view.ready) {
    return <p role="status" className="rounded-xl border border-paper-border bg-paper-subtle p-4 text-[15px] text-ink">Les commandes à l&apos;avance ne sont pas encore activées. Tes clients commandent « dès que possible », quand tu es ouvert.</p>;
  }

  return (
    <div className="space-y-4">
      {loadError && <p role="alert" className="rounded-xl border border-danger bg-white p-4 text-[15px] text-danger">{loadError}</p>}
      {error && <p role="alert" className="rounded-xl border border-danger bg-white p-4 text-[15px] text-danger">{error}</p>}
      {saved && <p role="status" className="text-[15px] font-semibold text-good">{saved}</p>}

      <Card padding="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-semibold text-ink">Commandes à l&apos;avance</h2>
          <StatusBadge tone={view.off ? "neutral" : "good"}>{view.off ? "Coupées" : "Ouvertes"}</StatusBadge>
        </div>
        <p className="mt-2 text-[15px] text-ink">
          {view.off
            ? "Tes clients commandent seulement « dès que possible », quand tu es ouvert. Les commandes déjà prises restent à servir."
            : "Tes clients choisissent une heure, aujourd'hui ou dans les deux jours qui suivent, par quart d'heure, jusqu'à 15 minutes avant ta fermeture, même quand tu es fermé."}
        </p>
        <button type="button" disabled={busy} className={`${view.off ? primaryButton : ghostButton} mt-3 w-full`} onClick={() => void put({ action: "off", off: !view.off }, view.off ? "Enregistré : les commandes à l'avance sont rouvertes." : "Enregistré : les commandes à l'avance sont coupées.")}>
          {view.off ? "Rouvrir les commandes à l'avance" : "Couper les commandes à l'avance"}
        </button>
        <p className="mt-2 text-[13px] text-ink-muted">Tu reçois un e-mail à chaque commande à l&apos;avance, à l&apos;adresse du propriétaire de l&apos;établissement.</p>
      </Card>

      <Card padding="p-4">
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void put({ action: "prep", minutes: prep }, `Enregistré : ${prep} minutes de préparation.`); }}>
          <label htmlFor="pl-prep" className="block text-[17px] font-semibold text-ink">Temps de préparation</label>
          <p id="pl-prep-aide" className="text-[13px] text-ink-muted">La commande monte dans « À préparer » ce temps avant l&apos;heure demandée. Le premier créneau d&apos;un service est son ouverture plus ce temps. Une commande déjà prise garde le sien.</p>
          <select id="pl-prep" aria-describedby="pl-prep-aide" disabled={busy} value={prep} onChange={(e) => { setPrep(Number(e.target.value)); setSaved(null); }} className={textField}>
            {view.prepChoices.map((m) => <option key={m} value={m}>{m} minutes</option>)}
          </select>
          <button type="submit" disabled={busy || prep === view.prepMinutes} className={`${ghostButton} w-full`}>Enregistrer le temps de préparation</button>
        </form>
      </Card>

      {view.slotReady && (
        <Card padding="p-4">
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); const max = slot === "" ? null : Number(slot); void put({ action: "slot", max }, max === null ? "Enregistré : plus de limite par créneau." : `Enregistré : ${max} commande${max > 1 ? "s" : ""} par quart d'heure.`); }}>
            <label htmlFor="pl-slot" className="block text-[17px] font-semibold text-ink">Commandes par créneau</label>
            <p id="pl-slot-aide" className="text-[13px] text-ink-muted">Combien de commandes à l&apos;avance tu acceptes pour un même quart d&apos;heure de retrait. Quand c&apos;est plein, le créneau disparaît de ta page.</p>
            <select id="pl-slot" aria-describedby="pl-slot-aide" disabled={busy} value={slot} onChange={(e) => { setSlot(e.target.value); setSaved(null); }} className={textField}>
              <option value="">Pas de limite</option>
              {view.slotChoices.map((n) => <option key={n} value={n}>{n} commande{n > 1 ? "s" : ""}</option>)}
            </select>
            <ul className="list-disc space-y-1 pl-5 text-[13px] text-ink-muted">
              <li>Seules les commandes à l&apos;avance comptent, pas celles « dès que possible ».</li>
              <li>Une commande annulée libère sa place.</li>
              <li>Si tu baisses la limite, les commandes déjà prises restent : le créneau est seulement montré plein.</li>
            </ul>
            <button type="submit" disabled={busy || slot === (view.slotMax ? String(view.slotMax) : "")} className={`${ghostButton} w-full`}>Enregistrer la limite</button>
          </form>
        </Card>
      )}

      <Card padding="p-4">
        <h2 className="text-[17px] font-semibold text-ink">Jours fériés</h2>
        <p className="mt-1 text-[13px] text-ink-muted">Jours fériés, 24 et 31 décembre : sans réponse, aucune commande à l&apos;avance ce jour-là, sauf si ta fiche Google annonce des horaires exceptionnels.</p>
        {view.holidays.length === 0 ? <p className="mt-2 text-[15px] text-ink">Aucun dans les prochaines semaines.</p> : (
          <ul className="mt-1">
            {view.holidays.map((h) => (
              <li key={h.day} className="space-y-2 border-t border-paper-border py-3 first:border-t-0">
                <p className="flex flex-wrap items-center justify-between gap-2 text-[15px] text-ink">
                  <b className="font-semibold">{h.label}</b>
                  <StatusBadge tone={STATE[h.state].tone}>{STATE[h.state].label}</StatusBadge>
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy || h.state === "ouvert"} aria-label={`Ouvert : ${h.label}`} className={ghostButton} onClick={() => void put({ action: "holiday", day: h.day, open: true }, `Enregistré : ouvert (${h.label}).`)}>Ouvert</button>
                  <button type="button" disabled={busy || h.state === "ferme"} aria-label={`Fermé : ${h.label}`} className={ghostButton} onClick={() => void put({ action: "holiday", day: h.day, open: false }, `Enregistré : fermé (${h.label}).`)}>Fermé</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card padding="p-4">
        <h2 className="text-[17px] font-semibold text-ink">Fermer un jour</h2>
        <p className="mt-1 text-[13px] text-ink-muted">Ce jour-là, ta page ne prend aucune commande. Si une commande est déjà prévue, une alerte te dit d&apos;appeler le client.</p>
        {view.closures.length > 0 && (
          <ul className="mt-1">
            {view.closures.map((c) => (
              <li key={`${c.from}/${c.to}`} className="flex min-h-[44px] items-center justify-between gap-3 text-[15px] text-ink">
                <span className="min-w-0">{c.label}</span>
                <button type="button" disabled={busy} aria-label={`Retirer : ${c.label}`} className={`${textLink} shrink-0`} onClick={() => void put({ action: "remove_closure", from: c.from, to: c.to }, "Enregistré : la fermeture est retirée.", "info")}>Retirer</button>
              </li>
            ))}
          </ul>
        )}
        <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); void put({ action: "add_closure", from: day }, "Enregistré : ce jour est fermé.", "info").then((ok) => { if (ok) setDay(""); }); }}>
          <label className="flex min-w-0 flex-col gap-1 text-[13px] text-ink">Jour à fermer<input type="date" required value={day} onChange={(e) => setDay(e.target.value)} className={textField} /></label>
          <button type="submit" disabled={busy || day === ""} className={`${ghostButton} w-full`}>Fermer ce jour-là</button>
        </form>
        <Link href={`${hoursPage}#jours-speciaux`} className={textLink}>Fermer plusieurs jours</Link>
      </Card>
    </div>
  );
}
