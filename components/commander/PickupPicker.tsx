"use client";

import { useEffect, useRef, useState } from "react";
import { findSlot, type SlotDay } from "@/lib/site-orders/planning";
import { dayName, pickupWhen } from "@/lib/site-orders/pickup-text";
import { accentLink, notice as box, primary } from "./ui";

// ADR 0109 §1, §2 — « Quand viens-tu la chercher ? » (maquette validée le 2026-11-26). « Dès que possible » seulement quand le
// restaurant est ouvert, coché d'office ; « Choisir une heure » toujours : aujourd'hui ou les deux jours suivants, par quart
// d'heure. Plein écran sur téléphone, fenêtre sur ordinateur. L'heure est une heure DEMANDÉE.

type Props = {
  days: SlotDay[];
  now: Date;
  /** Le restaurant est ouvert maintenant : « dès que possible » peut être choisi. */
  asapOpen: boolean;
  prepMinutes: number;
  /** L'heure déjà choisie (instant ISO), ou `null`. */
  initial: string | null;
  /** Ce que la page a à dire (une heure qui n'est plus proposée). */
  notice: string | null;
  onConfirm: (pickup: string | null) => void;
  onClose: () => void;
};

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const option = (on: boolean, disabled: boolean) =>
  `flex min-h-[56px] w-full items-start gap-3 rounded-lg border px-3.5 py-3 text-left ${disabled ? "border-[#CFCDC2] bg-paper-subtle text-ink-muted" : on ? "cursor-pointer border-2 border-[color:var(--co-accent-text,#4F5C2D)] bg-paper-subtle text-ink" : "cursor-pointer border-[#8A8A80] bg-white text-ink hover:bg-paper-subtle"}`;
const pill = (on: boolean) =>
  `min-h-[44px] rounded-full border px-4 text-[15px] font-semibold ${focus} ${on ? "border-ink bg-ink text-white" : "border-[#8A8A80] bg-white text-ink hover:bg-paper-subtle"} disabled:cursor-not-allowed disabled:border-[#CFCDC2] disabled:bg-paper-subtle disabled:font-normal disabled:text-ink-muted`;
const slotButton = (on: boolean) =>
  `min-h-[48px] rounded-lg border text-[15px] tabular-nums ${focus} ${on ? "border-[color:var(--co-accent-edge,#6B7C3F)] bg-[color:var(--co-accent,#6B7C3F)] font-semibold text-[color:var(--co-on-accent,#FFFFFF)]" : "border-[#8A8A80] bg-white text-ink hover:bg-paper-subtle"}`;

export function PickupPicker({ days, now, asapOpen, prepMinutes, initial, notice, onConfirm, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // Ouverte parce qu'une heure vient d'être perdue : on fait choisir une autre heure, « dès que possible » n'est pas coché d'office.
  const [mode, setMode] = useState<"asap" | "planned">(initial === null && asapOpen && !notice ? "asap" : "planned");
  const [slot, setSlot] = useState<string | null>(initial);
  const [pickedDay, setDay] = useState<string | null>(() => days.find((d) => d.slots.some((s) => s.at === initial))?.day ?? null);

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  // Le restaurant ferme pendant qu'on choisit : « dès que possible » n'est plus possible.
  const asap = mode === "asap" && asapOpen;
  const day = days.find((d) => d.day === pickedDay && d.slots.length > 0) ?? days.find((d) => d.slots.length > 0) ?? null;
  // L'heure choisie a pu passer entre-temps : elle ne part pas.
  const chosen = slot !== null && findSlot(days, slot) ? slot : null;
  const confirm = asap ? "Retirer dès que possible" : chosen ? `Retirer ${pickupWhen(chosen, now)}` : "Choisis une heure";

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-white sm:items-center sm:bg-[rgba(28,28,26,0.5)] sm:p-6" onClick={onClose}>
      <div
        ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="co-quand" onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col bg-white outline-none sm:h-auto sm:max-h-full sm:rounded-lg sm:shadow-[0_8px_24px_rgba(12,21,9,0.10)]"
      >
        <div className="px-1 pt-2">
          <button type="button" className={accentLink} onClick={onClose}>Retour</button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4 pt-1">
          <h2 id="co-quand" className="text-[24px] font-semibold text-ink">Quand viens-tu la chercher ?</h2>
          {notice && <p role="status" className={box}>{notice}</p>}

          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="sr-only">Moment du retrait</legend>
            <label className={option(asap, !asapOpen)}>
              <input type="radio" name="co-moment" checked={asap} disabled={!asapOpen} onChange={() => setMode("asap")} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--co-accent-text,#4F5C2D)]" />
              <span className="min-w-0">
                <b className="block text-[15px] font-semibold">Dès que possible</b>
                <span className="block text-[13px] text-ink-muted">{asapOpen ? "Le restaurant est ouvert pour le moment." : "Le restaurant est fermé pour le moment."}</span>
              </span>
            </label>
            <label className={option(!asap, false)}>
              <input type="radio" name="co-moment" checked={!asap} onChange={() => setMode("planned")} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--co-accent-text,#4F5C2D)]" />
              <span className="min-w-0">
                <b className="block text-[15px] font-semibold">Choisir une heure</b>
                <span className="block text-[13px] text-ink-muted">Aujourd&apos;hui ou dans les deux jours qui suivent.</span>
              </span>
            </label>
          </fieldset>

          {!asap && (
            <>
              <h3 id="co-jour" className="text-[17px] font-semibold text-ink">Jour</h3>
              <div role="group" aria-labelledby="co-jour" className="flex flex-wrap gap-2">
                {days.map((d) => (
                  <button key={d.day} type="button" disabled={d.slots.length === 0} aria-pressed={d.day === day?.day} className={pill(d.day === day?.day)} onClick={() => { setDay(d.day); setSlot(null); }}>
                    {dayName(d.day, now)}{d.slots.length === 0 ? ", fermé" : ""}
                  </button>
                ))}
              </div>
              <h3 id="co-heure" className="text-[17px] font-semibold text-ink">Heure</h3>
              {day ? (
                <div role="group" aria-labelledby="co-heure" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {day.slots.map((s) => (
                    <button key={s.at} type="button" aria-pressed={s.at === chosen} className={slotButton(s.at === chosen)} onClick={() => { setDay(day.day); setSlot(s.at); }}>{s.time}</button>
                  ))}
                </div>
              ) : (
                <p className="text-[15px] text-ink-muted">Aucune heure à proposer pour le moment.</p>
              )}
              <p className="text-[13px] text-ink-muted">Le premier créneau laisse {prepMinutes} minutes de préparation après l&apos;ouverture. Un jour sans créneau est marqué fermé.</p>
            </>
          )}
        </div>
        <div className="border-t border-paper-border p-4" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom, 0px))" }}>
          <button type="button" disabled={!asap && chosen === null} className={`${primary} w-full`} onClick={() => onConfirm(asap ? null : chosen)}>{confirm}</button>
        </div>
      </div>
    </div>
  );
}
