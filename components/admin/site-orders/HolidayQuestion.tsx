"use client";

import { useEffect, useState } from "react";
import { readJsonSafe } from "@/lib/fetch-json";
import type { HolidayRow } from "@/lib/site-orders/planning-console";

// ADR 0109 §3 — « [Jour férié] : ouvres-tu ? » (maquette, écran 5). Sans réponse, aucune commande à l'avance n'est proposée ce
// jour-là. Lu UNE fois à l'ouverture de la page, jamais en boucle : la lecture peut coûter un appel Google (la fiche dit
// parfois déjà ses horaires du jour, et on ne demande alors rien).

const btn = "min-h-[44px] rounded-lg border border-ink-faint bg-white px-4 py-2 text-[15px] font-semibold text-ink hover:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50";

export function HolidayQuestion({ restaurantId }: { restaurantId: string }) {
  const [questions, setQuestions] = useState<HolidayRow[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answered, setAnswered] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch(`/api/admin/site-orders/planning?restaurantId=${encodeURIComponent(restaurantId)}&vue=questions`, { cache: "no-store" });
        const { data } = await readJsonSafe<{ questions?: HolidayRow[] }>(res);
        if (!live) return;
        if (res.status === 404 || res.status === 403) return; // fermé, ou pas le droit : la page le dit ailleurs
        if (!res.ok || !data?.questions) { setFailed(true); return; }
        setQuestions(data.questions);
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => { live = false; };
  }, [restaurantId]);

  async function answer(q: HolidayRow, open: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/site-orders/planning", {
        method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ restaurantId, action: "holiday", day: q.day, open }),
      });
      const { data } = await readJsonSafe<{ error?: string }>(res);
      if (!res.ok) { setError(data?.error ?? "Ta réponse n'a pas été enregistrée. Réessaie."); return; }
      setQuestions((all) => all.filter((x) => x.day !== q.day));
      setAnswered(`Noté : ${open ? "ouvert, à tes horaires habituels" : "fermé"} (${q.label}).`);
    } catch {
      setError("Ta réponse n'a pas pu partir. Vérifie ta connexion et réessaie.");
    } finally {
      setBusy(false);
    }
  }

  if (failed) return <p role="alert" className="rounded-lg border border-paper-border px-3 py-2 text-[13px] text-ink-muted">Les jours fériés à confirmer n&apos;ont pas pu être lus. Recharge la page dans un instant.</p>;
  if (questions.length === 0 && !answered) return null;

  return (
    <div className="space-y-3">
      {questions.map((q) => (
        <section key={q.day} aria-label={q.label} className="space-y-2 rounded-lg border border-warn bg-warn/10 p-4">
          <h2 className="text-[17px] font-semibold text-ink">{q.label} : ouvres-tu ?</h2>
          <p className="text-[15px] text-ink">Sans réponse, aucune commande à l&apos;avance n&apos;est proposée ce jour-là.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} className={btn} onClick={() => void answer(q, true)}>Ouvert</button>
            <button type="button" disabled={busy} className={btn} onClick={() => void answer(q, false)}>Fermé</button>
          </div>
        </section>
      ))}
      {error && <p role="alert" className="rounded-lg border border-danger bg-white px-3 py-2 text-[15px] text-danger">{error}</p>}
      {answered && <p role="status" className="text-[13px] text-ink-muted">{answered} Tu peux changer ta réponse dans « Commandes à l&apos;avance ».</p>}
    </div>
  );
}
