import { field } from "./ui";

// Le prénom (obligatoire) et le téléphone saisis avant l'envoi. Le téléphone est facultatif pour « dès que possible » et
// obligatoire pour une heure choisie (ADR 0109 §4). La durée de conservation court depuis le retrait (ADR 0109 §6).

type Props = {
  firstName: string;
  phone: string;
  phoneOk: boolean;
  retentionDays: number;
  /** Une heure de retrait est choisie : le téléphone est obligatoire. */
  planned?: boolean;
  onFirstName: (value: string) => void;
  onPhone: (value: string) => void;
};

export function ContactFields({ firstName, phone, phoneOk, retentionDays, planned = false, onFirstName, onPhone }: Props) {
  const unreadable = phone.trim() !== "" && !phoneOk;
  const help = planned
    ? unreadable ? "Ce numéro n'est pas lisible. Exemple : 0470 12 34 56." : `Obligatoire pour une commande à l'avance : le restaurant t'appelle s'il y a un souci. Effacé ${retentionDays} jours après le retrait.`
    : unreadable ? "Ce numéro n'est pas lisible. Exemple : 0470 12 34 56. Tu peux aussi le laisser vide." : `Pour que le restaurant t'appelle quand c'est prêt. Ton prénom et ton téléphone sont effacés après ${retentionDays} jours.`;
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="co-prenom" className="mb-1 block text-[15px] font-semibold text-ink">Ton prénom</label>
        <input id="co-prenom" value={firstName} maxLength={24} autoComplete="given-name" onChange={(e) => onFirstName(e.target.value)} className={field} />
      </div>
      <div>
        <label htmlFor="co-tel" className="mb-1 block text-[15px] font-semibold text-ink">{planned ? "Ton téléphone" : "Ton téléphone (facultatif)"}</label>
        <input id="co-tel" type="tel" inputMode="tel" value={phone} maxLength={20} autoComplete="tel" placeholder="0470 12 34 56" required={planned} onChange={(e) => onPhone(e.target.value)} className={field} aria-describedby="co-tel-aide" aria-invalid={unreadable || undefined} />
        <p id="co-tel-aide" className="mt-1 text-[13px] text-ink-muted">{help}</p>
      </div>
    </div>
  );
}
