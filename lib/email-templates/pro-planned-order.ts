import { pickupFull, pickupTime } from "../site-orders/pickup-text";
import { appLink, button, esc, paragraph, proShell, small, softCard, MAIL, type RenderedEmail } from "./kit";

// ADR 0109 §6 — le message au restaurant à l'envoi d'une commande planifiée. Le jour et l'heure sont écrits en entier : il
// peut être lu le lendemain. AUCUNE donnée du client (ni prénom ni téléphone) : elles sont dans la console, où elles
// s'effacent après le retrait (ADR 0099 §7), ce qu'une boîte e-mail ne ferait pas.

export type ProPlannedOrderMail = {
  restaurantName: string;
  restaurantId: string;
  logoUrl?: string | null;
  number: string;
  totalCents: number;
  pickupAt: string;
  kitchenAt: string;
  /** Le lancement en cuisine est déjà passé : la commande est à préparer tout de suite. */
  startNow: boolean;
  /** « 2× Menu Tenders ». */
  dishes: string[];
};

const euro = (cents: number) => (cents / 100).toLocaleString("fr-BE", { style: "currency", currency: "EUR" });

export function proPlannedOrderEmail(p: ProPlannedOrderMail): RenderedEmail {
  const when = pickupFull(p.pickupAt);
  const subject = `Commande à l'avance pour ${when} (N° ${p.number})`;
  const preheader = p.startNow ? "À préparer maintenant." : `En cuisine à ${pickupTime(p.kitchenAt)}. Rien à préparer avant.`;
  const intro = `Une commande à l'avance vient d'arriver chez ${p.restaurantName}.`;
  const kitchen = p.startNow
    ? "Elle est à préparer maintenant."
    : `Elle est à préparer à partir de ${pickupTime(p.kitchenAt)}, le jour du retrait. La console sonnera à cette heure-là si elle est ouverte, son activé.`;
  const contact = "Le prénom et le téléphone du client sont dans « Commandes du site ».";
  const total = `À payer au comptoir : ${euro(p.totalCents)}`;
  const url = appLink(`/admin/${p.restaurantId}/commandes-du-site`);
  const settingsUrl = appLink(`/admin/${p.restaurantId}/commandes-du-site/avance`);
  const reason = "Tu reçois ce message parce que ta page de commande prend des commandes à l'avance.";

  const card = [
    `<div style="color:${MAIL.ink}; font-size:17px; font-weight:700; line-height:1.35; margin-bottom:8px;">Retrait ${esc(when)}</div>`,
    `<div style="margin-bottom:8px;">N° ${esc(p.number)}</div>`,
    ...p.dishes.map((d) => `<div>${esc(d)}</div>`),
    `<div style="margin-top:8px; color:${MAIL.ink}; font-weight:700;">${esc(total)}</div>`,
  ].join("");

  const html = proShell({
    restaurantName: p.restaurantName,
    logoUrl: p.logoUrl ?? null,
    kicker: "Commandes du site",
    subject,
    preheader,
    body: [
      paragraph("Bonjour,"),
      paragraph(esc(intro)),
      softCard(card),
      paragraph(esc(kitchen)),
      button("Voir mes commandes", url, MAIL.proDark),
      small(esc(contact)),
    ].join("\n"),
    footer: { reason, manageUrl: settingsUrl, manageLabel: "Commandes à l'avance" },
  });
  const text = [
    subject, "", "Bonjour,", intro, "", `Retrait ${when}`, `N° ${p.number}`, ...p.dishes, total, "",
    kitchen, "", `Voir mes commandes : ${url}`, contact, "", reason,
  ].join("\n");
  return { subject, preheader, html, text };
}
