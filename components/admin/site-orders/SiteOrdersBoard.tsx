"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, StatusBadge } from "@/components/admin/ui";
import { TicketView } from "@/components/admin/menu-options/KitchenTickets";
import { readJsonSafe } from "@/lib/fetch-json";
import { plural } from "@/lib/menu-options/copy";
import { buildTickets, distinctZones } from "@/lib/menu-options/tickets";
import { STATUS_LABEL, isOpen, isPlanned, isUpcoming, launchAt, minutesToReady, toTicketLines, type OrderStatus } from "@/lib/site-orders/order";
import { dayName, dayWord, fullDay, pickupDay, pickupTime, pickupWhen } from "@/lib/site-orders/pickup-text";
import { acknowledge, alertTitle, gaveUp, initialAlert, stepAlert, type AlertState } from "@/lib/site-orders/alert";
import type { ConsoleOrder } from "@/lib/site-offers/console";
import type { OfferAnswer } from "@/lib/site-offers/offers";
import { chime, createAudio, keepScreenOn, readSoundPref, resumeAudio, writeSoundPref } from "./order-sound";

// ADR 0099 §2 — « Commandes du site » : ce que les clients ont commandé sur le site, retrait et paiement au comptoir.
// Pas d'imprimante pour l'instant : le restaurateur lit l'écran, et un carillon l'avertit d'une nouvelle commande (ADR 0099 §10,
// lib/site-orders/alert.ts). La liste se rafraîchit seule : toutes les 10 secondes avec le son, 15 sinon.
// ADR 0109 §6 — les commandes à l'avance attendent dans « Planifiées », par jour et par heure, et montent dans « À préparer »
// à leur lancement en cuisine (maquette, écran 5). L'heure passe même sans nouvelle lecture : un lancement sonne à son heure.

type Phase = "loading" | "closed" | "unavailable" | "error" | "ready";
/** « blocked » : le restaurateur a activé le son, mais le navigateur veut un nouvel appui avant de jouer (page rechargée, iPhone). */
type SoundState = "off" | "on" | "blocked";

const btn = "min-h-[44px] rounded-lg px-4 py-2 text-[15px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink";
const ghost = `${btn} border border-paper-border bg-white text-ink hover:border-ink-faint`;
const primary = `${btn} bg-ink text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50`;
const euro = (cents: number) => (cents / 100).toLocaleString("fr-BE", { style: "currency", currency: "EUR" });

function ago(iso: string, now: number): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  return `il y a ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

type CardProps = {
  o: ConsoleOrder;
  now: number;
  busy: boolean;
  /** Les commandes à l'avance existent : une commande « dès que possible » le dit. */
  planning: boolean;
  onChange: (id: string, status: OrderStatus, reason?: string) => void;
  onAnswer: (orderId: string, offerId: string, answer: OfferAnswer) => void;
};

/** Les raisons proposées à l'annulation d'une commande à l'avance : la trace les regroupe (ADR 0109). */
const CANCEL_REASONS = ["Fermé à cette heure-là", "Horaires affichés faux", "Plat épuisé", "Le client a appelé", "Client injoignable"];

const answerBtn = (on: boolean) => `${btn} min-w-0 flex-1 basis-[140px] border text-ink disabled:cursor-not-allowed disabled:opacity-50 ${on ? "border-boost-olive-dark bg-boost-olive/10" : "border-ink-faint bg-white hover:border-ink"}`;

/** « Avec un menu. » : les conditions finissent par un point avant la phrase suivante. */
/** ADR 0109 §8 : une annulation du client se dit. */
const statusLabel = (o: { status: keyof typeof STATUS_LABEL; cancelledBy?: "client" | "restaurant" | null }): string =>
  o.status === "annulee" && o.cancelledBy === "client" ? "Annulée par le client" : STATUS_LABEL[o.status];

const sentence = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`);

function OrderCard({ o, now, busy, planning, onChange, onAnswer }: CardProps) {
  const [tickets, setTickets] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const lines = toTicketLines(o.lines);
  const zones = distinctZones(lines.map((l) => l.zone));
  const scheduled = o.pickupAt ? { day: fullDay(pickupDay(o.pickupAt)), time: pickupTime(o.pickupAt) } : undefined;
  const shown = tickets
    ? buildTickets({ number: o.number, firstName: o.firstName, pickup: "", lines, scheduled }, { split: zones.length > 1, cashier: zones.length > 1 })
    : [];
  const prep = isPlanned(o) ? null : minutesToReady(o.createdAt, o.readyAt);
  const tone = o.status === "annulee" ? "danger" : o.status === "prete" ? "good" : o.status === "retiree" ? "neutral" : "warn";
  const otherDay = o.pickupAt && pickupDay(o.pickupAt) !== pickupDay(new Date(now).toISOString());

  return (
    <li className="min-w-0 space-y-3 rounded-xl border border-paper-border bg-white p-4">
      {o.pickupAt ? (
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <div className="min-w-0">
            <span className="block text-[32px] font-semibold leading-tight tabular-nums text-ink">{pickupTime(o.pickupAt)}</span>
            {otherDay && <span className="block text-[15px] font-semibold text-ink">{dayName(pickupDay(o.pickupAt), new Date(now))}</span>}
            <span className="break-words text-[17px] font-semibold text-ink">{o.firstName}</span>{" "}
            <span className="text-[15px] text-ink-muted">N° {o.number}</span>
          </div>
          <span className="flex flex-wrap gap-2">
            <StatusBadge tone="neutral">Planifiée</StatusBadge>
            {o.status !== "recue" && <StatusBadge tone={tone}>{statusLabel(o)}</StatusBadge>}
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="break-words text-[32px] font-semibold leading-tight text-ink">{o.firstName}</span>
          <span className="text-[15px] text-ink-muted">N° {o.number}</span>
          <StatusBadge tone={tone}>{statusLabel(o)}</StatusBadge>
          {planning && <StatusBadge tone="warn">Dès que possible</StatusBadge>}
          <span className="text-[13px] text-ink-muted">{ago(o.createdAt, now)}</span>
          {prep !== null && <span className="text-[13px] text-ink-muted">prête en {prep} min</span>}
        </div>
      )}

      {o.phone && (
        <p className="text-[15px] text-ink">
          Téléphone : <a href={`tel:${o.phone}`} className="font-semibold underline">{o.phone}</a>
        </p>
      )}

      {/* ADR 0110 §5 — l'offre affichée à la commande reste due, même arrêtée depuis : le comptoir n'a pas à s'en souvenir. */}
      {o.offers.map((offer) => (
        <div key={offer.id} className="rounded-lg border border-warn bg-warn/10 px-3.5 py-3 text-[15px] text-ink">
          <p className="break-words font-semibold">Offre affichée à la commande : {offer.title}</p>
          <p className="break-words">{offer.conditions ? `${sentence(offer.conditions)} ` : ""}Le total ci-dessous ne la compte pas : fais la remise en caisse.</p>
        </div>
      ))}
      {o.offersUnreadable && (
        <p role="alert" className="rounded-lg border border-warn bg-warn/10 px-3.5 py-3 text-[15px] text-ink">Cette commande avait une offre qui n&apos;a pas pu être lue. Recharge la page, ou demande au client ce qu&apos;il a vu.</p>
      )}

      <ul className="space-y-2 border-t border-dashed border-paper-border pt-3">
        {o.lines.map((l, i) => {
          const without = l.details.filter((d) => d.kind === "sans");
          const rest = l.details.filter((d) => d.kind !== "sans");
          return (
            <li key={i}>
              <div className="flex justify-between gap-3 text-[15px] font-semibold text-ink"><span className="min-w-0 break-words">{l.qty}× {l.name}</span><span className="shrink-0 tabular-nums">{euro(l.cents)}</span></div>
              {rest.length > 0 && <div className="pl-4 text-[13px] text-ink-muted">{rest.map((d) => (d.kind === "extra" ? `+ ${d.name}${d.qty > 1 ? ` ×${d.qty}` : ""}` : d.name)).join(", ")}</div>}
              {without.map((d) => <div key={d.name} className="pl-4 text-[15px] font-semibold text-ink">SANS {d.name.toLocaleUpperCase("fr-BE")}</div>)}
            </li>
          );
        })}
      </ul>

      <div className="flex justify-between gap-3 border-t border-dashed border-paper-border pt-2 text-[17px] font-semibold text-ink">
        <span>{o.offerIds.length === 0 ? "À PAYER AU COMPTOIR" : o.offerIds.length > 1 ? "Total avant les offres" : "Total avant l'offre"}</span>
        <span className="tabular-nums">{euro(o.totalCents)}</span>
      </div>
      {o.status === "annulee" && o.cancelledBy === "client" && o.cancelledAt && <p className="text-[13px] text-ink-muted">Annulée par le client {ago(o.cancelledAt, now)}. Ne la prépare pas.</p>}
      {o.status === "annulee" && o.cancelReason && <p className="text-[13px] text-ink-muted">Raison : {o.cancelReason}</p>}

      {/* La trace (ADR 0110) : facultative, elle ne bloque jamais « Retirée ». */}
      {o.status !== "annulee" && o.offers.map((offer) => (
        <fieldset key={offer.id} className="min-w-0">
          <legend className="mb-1.5 break-words text-[15px] font-semibold text-ink">{o.offers.length > 1 ? `« ${offer.title} »` : "L'offre"}, au retrait (facultatif)</legend>
          <div className="flex flex-wrap gap-2">
            {([["appliquee", "Offre appliquée"], ["pas_appliquee", "Pas appliquée"]] as const).map(([answer, label]) => (
              <button key={answer} type="button" aria-pressed={offer.answer === answer} disabled={busy} className={answerBtn(offer.answer === answer)} onClick={() => onAnswer(o.id, offer.id, answer)}>{label}</button>
            ))}
          </div>
        </fieldset>
      ))}

      <div className="flex flex-wrap gap-2">
        {o.status === "recue" && <button type="button" className={primary} disabled={busy} onClick={() => onChange(o.id, "prete")}>Prête</button>}
        {o.status === "prete" && <button type="button" className={primary} disabled={busy} onClick={() => onChange(o.id, "retiree")}>Retirée par le client</button>}
        {isOpen(o.status) && !cancelling && <button type="button" className={ghost} disabled={busy} onClick={() => setCancelling(true)}>Annuler</button>}
        <button type="button" className={ghost} aria-expanded={tickets} onClick={() => setTickets((t) => !t)}>{tickets ? "Cacher les tickets" : "Voir les tickets de cuisine"}</button>
      </div>

      {cancelling && (
        <div className="space-y-2 rounded-lg border border-paper-border p-3">
          <label className="block text-[15px] font-semibold text-ink" htmlFor={`reason-${o.id}`}>Pourquoi ? Le client n&apos;est pas prévenu, appelle-le.</label>
          <input id={`reason-${o.id}`} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Plus de poulet, client injoignable…"
            list={isPlanned(o) ? `reasons-${o.id}` : undefined}
            className="block min-h-[44px] w-full min-w-0 rounded-lg border border-paper-border bg-white px-2.5 py-1.5 text-[15px] text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink" />
          {isPlanned(o) && <datalist id={`reasons-${o.id}`}>{CANCEL_REASONS.map((r) => <option key={r} value={r} />)}</datalist>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={busy} onClick={() => onChange(o.id, "annulee", reason)}>Confirmer l&apos;annulation</button>
            <button type="button" className={ghost} onClick={() => { setCancelling(false); setReason(""); }}>Garder la commande</button>
          </div>
        </div>
      )}

      {tickets && <div className="grid gap-3 sm:grid-cols-2">{shown.map((t) => <TicketView key={t.title} t={t} />)}</div>}
    </li>
  );
}

/** Une commande à venir, repliée (maquette, écran 5) : l'heure, le prénom, le lancement ; le détail s'ouvre. */
function PlannedCard(props: CardProps) {
  const { o } = props;
  const [open, setOpen] = useState(false);
  const dishes = o.lines.reduce((n, l) => n + l.qty, 0);
  if (open) {
    return (
      <>
        <OrderCard {...props} />
        <li><button type="button" className={`${ghost} w-full`} aria-expanded onClick={() => setOpen(false)}>Replier la commande N° {o.number}</button></li>
      </>
    );
  }
  return (
    <li className="min-w-0 space-y-2.5 rounded-xl border border-paper-border bg-white p-4">
      <div>
        <p className="break-words text-ink"><b className="text-[17px] font-semibold tabular-nums">{pickupTime(o.pickupAt!)}</b> <b className="text-[15px] font-semibold">{o.firstName}</b></p>
        <p className="text-[13px] text-ink-muted">N° {o.number}, {plural(dishes, "plat", "plats")}, {euro(o.totalCents)}</p>
        <p className="text-[13px] text-ink-muted">En cuisine à {pickupTime(launchAt(o))}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={ghost} aria-expanded={false} onClick={() => setOpen(true)}>Voir le détail</button>
        {o.phone && <a href={`tel:${o.phone}`} className={`${ghost} inline-flex items-center`}>Appeler</a>}
      </div>
    </li>
  );
}

/** `manages` : gérant ou manager, qui seuls règlent les commandes à l'avance. */
export function SiteOrdersBoard({ restaurantId, manages = false }: { restaurantId: string; manages?: boolean }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [orders, setOrders] = useState<ConsoleOrder[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = useRef(true);

  const [sound, setSound] = useState<SoundState>("off");
  const [soundError, setSoundError] = useState<string | null>(null);
  const [screenKept, setScreenKept] = useState<boolean | null>(null);
  const [waiting, setWaiting] = useState<string[]>([]);
  const [announced, setAnnounced] = useState<string[]>([]);
  const [soundStopped, setSoundStopped] = useState(false);
  const [planning, setPlanning] = useState<{ ready: boolean; off: boolean; slotMax?: number | null }>({ ready: false, off: false });
  const soundRef = useRef<SoundState>("off");
  const ctxRef = useRef<AudioContext | null>(null);
  const alertRef = useRef<AlertState>(initialAlert());
  const ordersRef = useRef<ConsoleOrder[] | null>(null);
  const baseTitle = useRef("");

  const updateSound = useCallback((v: SoundState) => { soundRef.current = v; setSound(v); }, []);

  /** Joue le carillon si le son est actif ; s'il a été coupé par le navigateur, le dit au lieu de se taire. */
  const playChime = useCallback(() => {
    const ctx = ctxRef.current;
    if (soundRef.current !== "on" || !ctx) return;
    void resumeAudio(ctx).then((ok) => { if (ok) chime(ctx); else updateSound("blocked"); });
  }, [updateSound]);

  /** Fait avancer l'alerte avec les commandes connues, à l'heure qu'il est. */
  const ringFor = useCallback((list: ConsoleOrder[]) => {
    const step = stepAlert(alertRef.current, list, Date.now());
    alertRef.current = step.state;
    setWaiting([...step.state.waiting]);
    setAnnounced([...step.state.announced]);
    setSoundStopped(gaveUp(step.state));
    if (step.ring) playChime();
  }, [playChime]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/site-orders?restaurantId=${encodeURIComponent(restaurantId)}`, { cache: "no-store" });
      const { data } = await readJsonSafe<{ orders?: ConsoleOrder[]; planning?: { ready: boolean; off: boolean; slotMax?: number | null }; error?: string }>(res);
      if (!live.current) return;
      if (res.status === 404) { setPhase("closed"); return; }
      if (res.status === 503) { setPhase("unavailable"); return; }
      if (!res.ok || !data?.orders) { setPhase((p) => (p === "ready" ? p : "error")); return; }
      ordersRef.current = data.orders;
      setOrders(data.orders);
      setPlanning(data.planning ?? { ready: false, off: false });
      setNow(Date.now());
      setPhase("ready");
      ringFor(data.orders);
    } catch {
      if (live.current) setPhase((p) => (p === "ready" ? p : "error"));
    }
  }, [restaurantId, ringFor]);

  // L'heure passe sans lecture (réseau coupé, page lue il y a un instant) : un lancement et ses rappels sonnent à leur heure.
  useEffect(() => {
    const t = setInterval(() => {
      if (!ordersRef.current) return;
      setNow(Date.now());
      ringFor(ordersRef.current);
    }, 5000);
    return () => clearInterval(t);
  }, [ringFor]);

  // Avec le son, on lit toutes les 10 secondes MÊME onglet en arrière-plan (le son joue, le navigateur ne le ralentit pas) ;
  // sans le son, toutes les 15 secondes et seulement si la page est visible.
  useEffect(() => {
    live.current = true;
    void load();
    const on = sound === "on";
    const t = setInterval(() => { if (on || document.visibilityState === "visible") void load(); }, on ? 10000 : 15000);
    return () => { live.current = false; clearInterval(t); };
  }, [load, sound]);

  // Le choix fait sur cet appareil : le navigateur veut un appui avant de jouer un son, donc « à réactiver ».
  useEffect(() => { if (readSoundPref(restaurantId)) updateSound("blocked"); }, [restaurantId, updateSound]);

  // L'onglet porte l'alerte : on la voit même quand la page est derrière une autre.
  const unseen = waiting.length + announced.length;
  useEffect(() => {
    if (!baseTitle.current) baseTitle.current = document.title;
    document.title = alertTitle(unseen, baseTitle.current);
  }, [unseen]);
  useEffect(() => () => { if (baseTitle.current) document.title = baseTitle.current; }, []);

  // Une tablette qui se met en veille n'entend plus rien : on garde l'écran allumé tant que le son est actif.
  useEffect(() => {
    if (sound !== "on") { setScreenKept(null); return; }
    let lock: { release(): Promise<void> } | null = null;
    let cancelled = false;
    const get = async () => {
      const l = await keepScreenOn();
      if (cancelled) { void l?.release(); return; }
      lock = l;
      setScreenKept(l !== null);
    };
    void get();
    const onVisible = () => { if (document.visibilityState === "visible") void get(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { cancelled = true; document.removeEventListener("visibilitychange", onVisible); void lock?.release(); };
  }, [sound]);

  // Le geste du restaurateur : seul moment où le navigateur accepte de créer le son.
  async function enableSound() {
    setSoundError(null);
    const ctx = ctxRef.current ?? createAudio();
    if (!ctx) { setSoundError("Ce navigateur ne sait pas jouer de son. Essaie avec Chrome, Edge ou Safari."); return; }
    ctxRef.current = ctx;
    if (!(await resumeAudio(ctx))) { setSoundError("Le navigateur a refusé le son. Vérifie qu'il n'est pas coupé pour ce site, puis réessaie."); return; }
    chime(ctx);
    writeSoundPref(restaurantId, true);
    updateSound("on");
  }

  function disableSound() {
    writeSoundPref(restaurantId, false);
    updateSound("off");
    setSoundError(null);
  }

  /** « J'ai vu » : l'alerte s'éteint. Les commandes restent à préparer. */
  function seen() {
    alertRef.current = acknowledge(alertRef.current);
    setWaiting([]);
    setAnnounced([]);
    setSoundStopped(false);
  }

  async function change(id: string, status: OrderStatus, reason?: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/site-orders", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ restaurantId, id, status, reason }) });
      const { data } = await readJsonSafe<{ error?: string }>(res);
      if (!res.ok) setError(data?.error ?? "Le changement n'a pas pu être enregistré. Réessaie.");
      await load();
    } catch {
      setError("Le changement n'a pas pu partir. Vérifie ta connexion et réessaie.");
    } finally {
      setBusy(false);
    }
  }

  async function answer(orderId: string, offerId: string, value: OfferAnswer) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/site-orders/offers", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ restaurantId, action: "answer", orderId, offerId, answer: value }) });
      const { data } = await readJsonSafe<{ error?: string }>(res);
      if (!res.ok) setError(data?.error ?? "Ta réponse n'a pas pu être enregistrée. Réessaie.");
      await load();
    } catch {
      setError("Ta réponse n'a pas pu partir. Vérifie ta connexion et réessaie.");
    } finally {
      setBusy(false);
    }
  }

  if (phase === "loading") return <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="h-32 animate-pulse rounded-xl border border-paper-border bg-white" />)}</div>;
  if (phase === "closed") return <Card><p className="text-[15px] text-ink">Les commandes de ton site (Nina, en pilote) ne sont pas encore ouvertes pour ton établissement. Nous te prévenons dès que c&apos;est le cas.</p></Card>;
  if (phase === "unavailable") return <Card><p className="text-[15px] text-ink">Les commandes du site ne sont pas encore activées pour ton compte. Réessaie dans un moment : nous nous en occupons.</p></Card>;
  if (phase === "error") return <Card><p role="alert" className="text-[15px] text-danger">Impossible de lire les commandes pour le moment. Recharge la page, ou réessaie dans un instant.</p></Card>;

  const received = orders.filter((o) => o.status === "recue");
  const planned = received.filter((o) => isUpcoming(o, now)).sort((a, b) => Date.parse(a.pickupAt!) - Date.parse(b.pickupAt!));
  // À préparer : les commandes à l'avance lancées d'abord, par heure de retrait, puis les « dès que possible » comme avant.
  const toPrepare = [
    ...received.filter((o) => isPlanned(o) && !isUpcoming(o, now)).sort((a, b) => Date.parse(a.pickupAt!) - Date.parse(b.pickupAt!)),
    ...received.filter((o) => !isPlanned(o)),
  ];
  const ready = orders.filter((o) => o.status === "prete");
  const done = orders.filter((o) => !isOpen(o.status));
  /** Les commandes à l'avance existent ici : activées, ou déjà dans la liste. */
  const withPlanning = (planning.ready && !planning.off) || orders.some(isPlanned);
  const today = new Date(now);
  const plannedDays = [...new Set(planned.map((o) => pickupDay(o.pickupAt!)))];
  const card = (o: ConsoleOrder) => <OrderCard key={o.id} o={o} now={now} busy={busy} planning={withPlanning} onChange={change} onAnswer={answer} />;
  const ringing = orders.filter((o) => waiting.includes(o.id));
  const arriving = orders.filter((o) => announced.includes(o.id));
  const soundHelp = (
    <>
      {sound === "off" && <p className="text-[13px] text-ink-muted">Le son est coupé : tu ne l&apos;entends pas. Active-le ci-dessous.</p>}
      {sound === "blocked" && <p className="text-[13px] text-ink-muted">Le son attend un appui de ta part : touche « Réactiver le son » ci-dessous.</p>}
    </>
  );

  return (
    <div className="space-y-5">
      <p className="text-[15px] text-ink-muted">Retrait au comptoir, paiement au comptoir. Cette page se met à jour toute seule : garde-la ouverte pendant le service. Aucune imprimante n&apos;est branchée pour l&apos;instant : active le son pour être prévenu d&apos;une nouvelle commande.</p>

      {unseen > 0 && (
        <div role="alert" className="sticky top-2 z-20 space-y-2 rounded-xl border border-warn bg-white p-4 shadow-[0_8px_24px_rgba(12,21,9,.10)]">
          {ringing.length > 0 && (
            <>
              <p className="text-[17px] font-semibold text-ink">
                {ringing.every(isPlanned) ? "À préparer maintenant" : ringing.length > 1 ? "Nouvelles commandes" : "Nouvelle commande"} :{" "}
                {ringing.map((o) => `${o.firstName} (N° ${o.number}${o.pickupAt ? `, retrait ${pickupWhen(o.pickupAt, today)}` : ""})`).join(", ")}
              </p>
              {soundStopped && <p className="text-[13px] text-ink-muted">Le son s&apos;est arrêté après 5 minutes. Cette commande attend toujours.</p>}
            </>
          )}
          {arriving.length > 0 && (
            <>
              <p className="text-[17px] font-semibold text-ink">{arriving.length > 1 ? "Nouvelles commandes planifiées" : "Nouvelle commande planifiée"}</p>
              {arriving.map((o) => <p key={o.id} className="break-words text-[15px] text-ink">{o.firstName}, N° {o.number}, pour {pickupWhen(o.pickupAt!, today)}.</p>)}
              <p className="text-[15px] text-ink">{ringing.length > 0 ? "Pour plus tard." : "Rien à préparer maintenant."}</p>
            </>
          )}
          {soundHelp}
          <button type="button" className={primary} onClick={seen}>J&apos;ai vu</button>
        </div>
      )}

      <div className="space-y-2 rounded-xl border border-paper-border bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <b className="text-[17px] text-ink">Son des nouvelles commandes</b>
          <StatusBadge tone={sound === "on" ? "good" : sound === "blocked" ? "warn" : "neutral"}>{sound === "on" ? "Son activé" : sound === "blocked" ? "À réactiver" : "Son coupé"}</StatusBadge>
          <span className="ml-auto flex flex-wrap gap-2">
            {sound !== "on" && <button type="button" className={primary} onClick={() => void enableSound()}>{sound === "blocked" ? "Réactiver le son" : "Activer le son"}</button>}
            {sound === "on" && <button type="button" className={ghost} onClick={() => playChime()}>Tester le son</button>}
            {sound !== "off" && <button type="button" className={ghost} onClick={disableSound}>Couper le son</button>}
          </span>
        </div>
        <p className="text-[13px] text-ink-muted">
          {sound === "on"
            ? "Un carillon sonne à chaque nouvelle commande, puis toutes les 30 secondes jusqu'à ce que tu touches « J'ai vu ». Garde cette page ouverte et le volume monté."
            : sound === "blocked"
              ? "Ton navigateur demande un appui à chaque ouverture de la page avant de jouer un son. Touche « Réactiver le son »."
              : "Sans le son, tu ne vois une commande que si tu regardes l'écran. Active-le sur cet appareil et garde cette page ouverte."}
          {sound === "on" && withPlanning && " Pour une commande à l'avance : un seul son à son arrivée, puis le carillon quand il faut la préparer."}
        </p>
        {sound === "on" && screenKept === true && <p className="text-[13px] text-ink-muted">L&apos;écran reste allumé tant que cette page est ouverte.</p>}
        {sound === "on" && screenKept === false && <p className="text-[13px] text-warn">Cet appareil peut se mettre en veille, et il n&apos;entendra plus rien. Branche-le et règle la veille sur « jamais ».</p>}
        {soundError && <p role="alert" className="text-[13px] text-danger">{soundError}</p>}
      </div>
      {error && <div role="alert" className="rounded-lg border border-danger px-3 py-2 text-[15px] text-danger">{error}</div>}

      <section className="space-y-3" aria-label="À préparer">
        <h2 className="text-[17px] font-semibold text-ink">À préparer ({toPrepare.length})</h2>
        {toPrepare.length === 0 ? <p className="text-[15px] text-ink-muted">Aucune commande à préparer.</p> : <ul className="space-y-3">{toPrepare.map(card)}</ul>}
      </section>

      {withPlanning && (
        <section className="space-y-3" aria-label="Planifiées">
          <h2 className="text-[17px] font-semibold text-ink">Planifiées ({planned.length})</h2>
          {planned.length === 0 && <p className="text-[15px] text-ink-muted">Aucune commande à venir.</p>}
          {plannedDays.map((day) => (
            <div key={day} className="space-y-3">
              <h3 className="text-[13px] font-semibold text-ink-muted">{dayWord(day, today).startsWith("le ") ? fullDay(day) : dayName(day, today)}</h3>
              {[...new Set(planned.filter((o) => pickupDay(o.pickupAt!) === day).map((o) => pickupTime(o.pickupAt!)))].map((time) => {
                const here = planned.filter((o) => pickupDay(o.pickupAt!) === day && pickupTime(o.pickupAt!) === time);
                // ADR 0109 §8 : « 2 sur 3 » quand le restaurant a réglé une limite ; les commandes annulées ne comptent pas.
                const taken = orders.filter((o) => isPlanned(o) && o.status !== "annulee" && o.pickupAt === here[0].pickupAt).length;
                return (
                  <div key={time} className="space-y-3">
                    {planning.slotMax ? (
                      <p className="flex items-center justify-between gap-2 text-[13px] text-ink-muted">
                        <span>{time}</span>
                        <StatusBadge tone={taken >= planning.slotMax ? "warn" : "neutral"}>{taken} sur {planning.slotMax}{taken >= planning.slotMax ? " · complet" : ""}</StatusBadge>
                      </p>
                    ) : null}
                    <ul className="space-y-3">
                      {here.map((o) => <PlannedCard key={o.id} o={o} now={now} busy={busy} planning onChange={change} onAnswer={answer} />)}
                    </ul>
                  </div>
                );
              })}
            </div>
          ))}
        </section>
      )}

      <section className="space-y-3" aria-label="Prêtes">
        <h2 className="text-[17px] font-semibold text-ink">Prêtes, à retirer ({ready.length})</h2>
        {ready.length === 0 ? <p className="text-[15px] text-ink-muted">Aucune commande n&apos;attend le client.</p> : <ul className="space-y-3">{ready.map(card)}</ul>}
      </section>

      {done.length > 0 && (
        <details className="space-y-3">
          <summary className="cursor-pointer text-[17px] font-semibold text-ink">Terminées depuis 24 h ({done.length})</summary>
          <ul className="mt-3 space-y-3">{done.map(card)}</ul>
        </details>
      )}
      <p className="text-[13px] text-ink-muted">
        {withPlanning
          ? `${plural(orders.length, "commande", "commandes")} : celles en cours, à venir comprises, et les terminées depuis 24 heures.`
          : `${plural(orders.length, "commande", "commandes")} sur les dernières 24 heures.`}
      </p>
      {manages && planning.ready && (
        <Link href={`/admin/${restaurantId}/commandes-du-site/avance`} className={`${ghost} flex w-full items-center justify-center text-center`}>
          Fermer un jour ou couper les commandes à l&apos;avance
        </Link>
      )}
    </div>
  );
}
