# Maquettes : livraison et paiement en ligne

Maquettes de l'[ADR 0113](../../adr/0113-livraison-et-paiement-en-ligne.md) (**Proposé**, rien n'est décidé ni construit), faites avec Omar le 2026-12-02 et après. Chaque fichier est une page HTML autonome : on l'ouvre dans un navigateur. **Valeurs fictives : rien n'est enregistré, envoyé ni payé.** Les hypothèses sont écrites à chaque fois dans la réponse qui accompagnait la maquette ; les décisions restantes sont dans l'ADR (« Restent ouverts »).

Charte : olive `#6B7C3F` (ADR 0090). La feuille commune est [`_base.css`](_base.css). Les icônes viennent de Tabler (CDN) : sans réseau, elles ne s'affichent pas.

## Client

| Fichier | Écran |
|---|---|
| [01](01-retrait-ou-livraison.html) | Choix retrait ou livraison dans le panier |
| [06](06-client-creneau-livraison.html) | Choix du créneau de livraison |
| [07](07-recapitulatif-commande.html) | Récapitulatif avant l'envoi |
| [08](08-suivi-livraison.html), [09](09-suivi-retrait.html) | Suivi d'une livraison, d'un retrait |
| [10](10-paye-en-ligne.html) | Parcours payé en ligne (paiement, refusé, suivi, annulation, ticket) |
| [21](21-client-paiement-en-ligne-coupe.html) | Paiements en ligne coupés |
| [22](22-retrait-paye-en-ligne.html), [23](23-retrait-planifie-paye-en-ligne.html) | Retrait payé en ligne, immédiat et planifié |

## Tickets imprimés

[03](03-ticket-livraison.html) ticket de livraison et bon du livreur · [04](04-ticket-planifie-livraison.html) livraison planifiée · [05](05-ticket-annulation.html) annulation · [11](11-mode-paiement-et-bon-livreur.html) mode de paiement et bon du livreur.

## Console du restaurateur

| Fichier | Écran |
|---|---|
| [02](02-console-activer-livraison.html) | Activer la livraison |
| [12](12-console-reglages-paiement.html) | Réglages de paiement |
| [13](13-console-fiche-commande-rembourser.html) | Fiche d'une commande, bouton Rembourser |
| [14](14-console-liste-commandes-paiement.html) | Liste des commandes, colonne Paiement |
| [24](24-console-annulation-par-le-client.html) | Quand le client annule |
| [15](15-alertes-nina-paiement.html) | Alertes de Nina sur le paiement |
| [16](16-rapport-semaine-paiement.html), [17](17-comparaison-semaine-precedente.html) | Rapport de la semaine, comparaison |
| [29](29-carte-recevoir-les-alertes.html), [30](30-choix-categories-notifications.html), [31](31-alertes-vue-manager.html) | Activer les alertes, choisir les catégories, vue manager |
| [32](32-escalade-gerant-injoignable.html), [34](34-console-designer-contact-de-secours.html) | Escalade, désigner son contact de secours |
| [39](39-resume-incident-gerant.html), [40](40-liste-incidents-passes.html) | Résumé d'un incident, liste des incidents |

## Messages au client et au restaurateur

[18](18-rapport-mensuel-email.html) / [19](19-rapport-mensuel-version-texte.html) rapport mensuel (HTML, texte) · [20](20-email-alerte-rouge-nina.html) alerte rouge de Nina · [25](25-message-client-annulation.html) message d'annulation au client · [26](26-emails-annulation-texte-et-couleurs.html) mêmes e-mails en texte et aux couleurs du restaurant · [27](27-notification-poussee-annulation.html) notification au client · [28](28-notifications-poussees-restaurateur.html) notifications au restaurateur.

## Contact de secours et équipe Boosteats

[33](33-ecran-contact-de-secours.html) écrans du contact · [35](35-email-invitation-contact-de-secours.html) invitation · [36](36-email-alerte-contact-de-secours.html) alerte · [37](37-email-fin-alerte-contact-de-secours.html) fin d'alerte · [38](38-email-retrait-contact-de-secours.html) retrait · [41](41-plateforme-incidents-equipe.html) page de l'équipe Boosteats.

## Ce que ces maquettes ne sont pas

- Pas du code de production : aucun fichier de `app/` ni de `components/` n'est touché.
- Pas des décisions : chaque point nouveau (code de retrait, annulation par le client, chaîne d'escalade, contact de secours, répartition gérant et manager) est une proposition.
- Pas vérifiées sur un vrai appareil : les rendus de notification et d'e-mail sont des approximations.
