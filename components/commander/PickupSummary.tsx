import { capital, pickupWhen } from "@/lib/site-orders/pickup-text";
import { accentLink, ghost, notice as box } from "./ui";

// ADR 0109 — dans le panier : l'heure de retrait reste visible et modifiable jusqu'à l'envoi (maquette, écran 3).
// Sur la carte, quand le restaurant est fermé : « Commande maintenant, retire plus tard » (écran 1).

type SummaryProps = {
  /** L'heure choisie (instant ISO), ou `null`. */
  pickup: string | null;
  /** Aucune heure choisie et le restaurant est fermé : il faut en choisir une. */
  needed: boolean;
  now: Date;
  notice: string | null;
  /** Absent quand la page n'a aucune heure à proposer : le bouton disparaît au lieu de ne rien faire. */
  onChange?: () => void;
};

export function PickupSummary({ pickup, needed, now, notice, onChange }: SummaryProps) {
  const title = pickup ? "Retrait demandé" : "Retrait";
  const value = pickup ? capital(pickupWhen(pickup, now)) : needed ? "Choisis le jour et l'heure" : "Dès que possible";
  const action = needed ? "Choisir" : "Modifier";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-[64px] items-center justify-between gap-3 rounded-lg border-2 border-[color:var(--co-accent-edge,#6B7C3F)] bg-paper-subtle py-2 pl-3.5 pr-1">
        <p className="min-w-0">
          <span className="block text-[13px] text-ink">{title}</span>
          <b className="block break-words text-[17px] font-semibold text-ink">{value}</b>
        </p>
        {onChange && <button type="button" onClick={onChange} className={`${accentLink} shrink-0`} aria-label={`${action} le moment du retrait`}>{action}</button>}
      </div>
      {notice && <p role="status" className="text-[15px] text-ink">{notice}</p>}
    </div>
  );
}

type BannerProps = {
  pickup: string | null;
  /** Le premier retrait possible (instant ISO). */
  first: string;
  now: Date;
  onChoose: () => void;
};

export function PlanBanner({ pickup, first, now, onChoose }: BannerProps) {
  return (
    <div className={`${box} flex flex-col gap-2.5`}>
      <p><b className="font-semibold">Commande maintenant, retire plus tard.</b> Choisis le jour et l&apos;heure. Tu paies au comptoir.</p>
      <p className="text-[13px] text-ink-muted">{pickup ? `Retrait demandé : ${pickupWhen(pickup, now)}.` : `Premier retrait possible : ${pickupWhen(first, now)}.`}</p>
      <button type="button" onClick={onChoose} className={`${ghost} w-full lg:w-auto lg:self-start`}>{pickup ? "Changer l'heure de retrait" : "Choisir l'heure de retrait"}</button>
    </div>
  );
}
