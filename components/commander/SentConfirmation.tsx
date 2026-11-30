import { euro } from "@/lib/site-orders/cart";
import { capital, fullDay, pickupDay, pickupWhen } from "@/lib/site-orders/pickup-text";
import type { PublicRestaurant } from "@/lib/site-orders/menu";
import { accentFill, ghost, notice, primary, telHref } from "./ui";

// La confirmation : la commande est enregistrée, son numéro et le montant à payer au comptoir.
// ADR 0109 — pour une heure choisie (maquette, écran 4) : le jour et l'heure en grand, l'adresse, le numéro à appeler pour
// changer ou annuler. Elle dit ce qui est enregistré, jamais que le restaurant l'a lue ou acceptée.

export type Sent = {
  number: string; totalCents: number; phone: string; points: boolean; offers: { id: string; title: string }[];
  /** Commande à l'avance : le retrait demandé, et si le restaurant était fermé à l'envoi. */
  pickupAt?: string;
  closed?: boolean;
};

function Offers({ offers }: { offers: Sent["offers"] }) {
  if (offers.length === 0) return null;
  return (
    <div className={notice}>
      {offers.map((o) => <b key={o.id} className="block break-words font-semibold">Offre à demander : {o.title}</b>)}
      <p>Le total ne compte pas {offers.length > 1 ? "les offres. Dis-le" : "l'offre. Dis-le"} au comptoir.</p>
    </div>
  );
}

const POINTS = "Ils arrivent quand tu as retiré et payé ta commande. Pas besoin de photographier ton ticket de caisse.";

export function SentConfirmation({ sent, restaurant, now = new Date(), onAgain }: { sent: Sent; restaurant?: PublicRestaurant; now?: Date; onAgain: () => void }) {
  if (sent.pickupAt) {
    const phone = restaurant?.phone ?? null;
    return (
      <main className="mx-auto flex max-w-2xl flex-col gap-5 p-4 pt-6">
        {restaurant && (
          <p className="flex items-center gap-3">
            {restaurant.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={restaurant.logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-full border border-paper-border bg-white object-contain" />
            ) : (
              <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[17px] font-semibold ${accentFill}`}>{restaurant.name.trim().charAt(0).toLocaleUpperCase("fr-BE")}</span>
            )}
            <b className="min-w-0 break-words text-[17px] font-semibold text-ink">{restaurant.name}</b>
          </p>
        )}
        <div>
          <h1 className="text-[24px] font-semibold text-ink">Commande enregistrée</h1>
          <p className="text-[15px] text-ink-muted">N° {sent.number}, pour le jour du retrait</p>
        </div>
        <div className="rounded-lg border-2 border-[color:var(--co-accent-edge,#6B7C3F)] bg-paper-subtle p-3.5 text-ink">
          <p className="text-[13px]">Viens la chercher</p>
          <p className="text-[32px] font-semibold leading-tight">{capital(pickupWhen(sent.pickupAt, now))}</p>
          {/* La date en entier : une capture d'écran relue le lendemain reste juste. */}
          <p className="text-[13px]">{capital(fullDay(pickupDay(sent.pickupAt)))}</p>
          {restaurant?.address && <p className="mt-1 break-words text-[15px]">{restaurant.address}</p>}
        </div>
        <Offers offers={sent.offers} />
        <div className="flex flex-col gap-2.5 rounded-lg border border-paper-border p-3.5">
          <p className="text-[17px] font-semibold text-ink">À payer au comptoir : <b className="tabular-nums">{euro(sent.totalCents)}</b></p>
          <p className="text-[15px] text-ink-muted">{sent.closed ? "Le restaurant est fermé pour le moment : il n'a pas encore lu ta commande." : "Le restaurant n'a peut-être pas encore lu ta commande."}</p>
          <p className="text-[15px] text-ink-muted">
            Pour la changer ou l&apos;annuler, appelle {phone ? <>le <a href={telHref(phone)} className="whitespace-nowrap underline">{phone}</a></> : "le restaurant"} et donne ton numéro de commande.
          </p>
        </div>
        {sent.points && (
          <div className={notice}>
            <b className="block text-[17px] font-semibold">Tes points</b>
            <p>{POINTS}</p>
          </div>
        )}
        <p className="text-[13px] text-ink-muted">Fais une capture d&apos;écran pour garder le numéro et l&apos;heure.</p>
        <button type="button" className={`${ghost} w-full`} onClick={onAgain}>Retour à la carte</button>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <h1 className="text-[24px] font-semibold text-ink">Commande envoyée</h1>
      <p className="text-[32px] font-semibold leading-tight text-ink">N° {sent.number}</p>
      <p className="text-[17px] text-ink">À payer au comptoir en venant la chercher : <b className="tabular-nums">{euro(sent.totalCents)}</b>.</p>
      {/* ADR 0110 §5 — les offres que le serveur jugeait valables à l'enregistrement. Aucune n'est dans le montant. */}
      <Offers offers={sent.offers} />
      <p className="text-[15px] text-ink">
        {sent.phone !== "" ? `Le restaurant t'appelle au ${sent.phone} quand elle est prête. ` : "Le restaurant prépare ta commande. "}
        Si tu n&apos;as pas de nouvelles au bout de dix minutes, appelle le restaurant en donnant ce numéro.
      </p>
      {/* ADR 0108 §5 — dit seulement quand la commande est liée à ton compte, sans aucun nombre : jamais un gain à côté d'un prix (ADR 0028). */}
      {sent.points && <p className="text-[15px] text-ink">Tes points arrivent quand tu as retiré et payé ta commande. Pas besoin de photographier ton ticket de caisse.</p>}
      <button type="button" className={primary} onClick={onAgain}>Faire une autre commande</button>
    </main>
  );
}
