import type { OpeningRefusal } from "@/lib/site-orders/hours";
import { pickupWhen } from "@/lib/site-orders/pickup-text";
import { ghost, primary, telHref } from "./ui";

// Le bas du panier en temps normal : l'erreur éventuelle, le bouton d'envoi et le rappel du paiement au comptoir. Quand le
// restaurant est fermé (ou ses horaires inconnus), le bouton le dit et n'envoie rien ; le serveur le refuse aussi.
// ADR 0109 — fermé mais des heures proposées : le bouton fait choisir l'heure. Une heure choisie : il la redit.

type Props = {
  canSend: boolean;
  sending: boolean;
  error: string | null;
  /** Pourquoi l'envoi est fermé maintenant, selon la fiche ; `null` s'il est ouvert (ou si on ne sait pas : le serveur jugera). */
  blocked: OpeningRefusal | null;
  phone: string | null;
  signedIn: boolean | null; // null = on ne sait pas encore
  /** L'heure de retrait choisie (instant ISO) ; `null` = dès que possible. */
  pickup?: string | null;
  /** Fermé, et aucune heure choisie : il faut en choisir une. */
  needsPickup?: boolean;
  /** Le restaurant est fermé maintenant. */
  closed?: boolean;
  /** Une heure choisie a disparu : le bouton dit clairement ce qu'il enverrait. */
  lost?: boolean;
  now?: Date;
  onChoose?: () => void;
  onSend: () => void;
};

const note = "text-center text-[13px] leading-snug text-ink-muted";
const alert = "rounded-lg border border-danger px-3 py-2 text-[15px] text-danger";

export function SendPanel({ canSend, sending, error, blocked, phone, signedIn, pickup = null, needsPickup = false, closed = false, lost = false, now = new Date(), onChoose, onSend }: Props) {
  const account = signedIn === false && " Un compte te sera demandé à l'envoi. Ton panier est gardé.";
  if (needsPickup) {
    return (
      <>
        {error && <p role="alert" className={alert}>{error}</p>}
        <button type="button" onClick={onChoose} className={`${primary} w-full`}>Choisir l&apos;heure de retrait</button>
        <p role="status" className={note}>{closed ? "Le restaurant est fermé pour le moment : choisis quand venir la chercher." : "Choisis de nouveau quand venir la chercher."} Ton panier est gardé.</p>
      </>
    );
  }
  if (blocked) {
    return (
      <>
        {error && <p role="alert" className={alert}>{error}</p>}
        <button type="button" disabled className={`${primary} w-full`}>{blocked.code === "ferme" ? "Envoi possible à l'ouverture" : "Envoi en ligne fermé"}</button>
        <p role="status" className={note}>
          {blocked.message}
        </p>
        {blocked.code === "horaires_inconnus" && phone && <a href={telHref(phone)} className={`${ghost} w-full`}>Appeler le {phone}</a>}
      </>
    );
  }
  const label = pickup ? `Envoyer pour ${pickupWhen(pickup, now)}` : lost ? "Envoyer, pour dès que possible" : "Envoyer ma commande";
  return (
    <>
      {error && <p role="alert" className={alert}>{error}</p>}
      <button type="button" disabled={!canSend} onClick={onSend} className={`${primary} w-full`}>{sending ? "Envoi…" : label}</button>
      <p className={note}>
        {pickup ? "Tu ne paies rien en ligne." : "Tu paies au comptoir, en retirant ta commande."}
        {pickup && closed && " Le restaurant est fermé : il verra ta commande plus tard."}
        {account}
      </p>
    </>
  );
}
