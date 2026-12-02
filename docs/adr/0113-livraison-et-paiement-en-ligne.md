# ADR 0113 — La livraison et le paiement en ligne de la commande du site

**Statut** : Proposé (2026-12-02). **Brouillon de cadrage : rien n'est décidé, rien n'est construit.** Numéro 0113 pris sur `origin/master` le 2026-12-02 (dernier fusionné : 0112 ; 0106 est réservé par la PR #474) : **à revérifier avant d'ouvrir la PR de réservation**. Si accepté, **amende** l'[ADR 0099](0099-le-site-de-commande-en-option.md) (§2, §7, §9, Alternatives rejetées), l'[ADR 0074](0074-boosteats-outil-marketing-pas-outil-d-exploitation.md) (§4), l'[ADR 0088](0088-site-referencement-pro.md) (§3), l'[ADR 0108](0108-l-espace-de-commande-du-restaurant-un-compte-des-points-nina.md) (§7) et l'[ADR 0109](0109-la-commande-planifiee.md) (« paiement d'avance exclu »). Analyse détaillée et sources : [`docs/strategie/livraison-et-paiement-en-ligne.md`](../strategie/livraison-et-paiement-en-ligne.md).

## Contexte

L'espace de commande est aujourd'hui « à emporter, payé au comptoir » (ADR 0099 §2, 0108 §7, 0109). Omar veut aller vers : être livré (Uber Direct « et les autres »), puis payer en ligne. Constats du 2026-12-02 (pages publiques, non contractuelles) :

- **Uber Direct, Stuart et Wolt Drive ne sont pas affichés en Belgique** ; seul **Shippr** l'est (six villes, API, sur devis). Deliveroo Express : Belgique non confirmée. Le restaurant peut aussi livrer lui-même.
- Paiement : Bancontact ≈ 0,35 à 0,39 € par transaction, cartes ≈ 1,5 à 1,8 % + 0,25 € (Mollie et Stripe, pages belges) ; ≈ 260 à 430 € par mois pour 750 commandes de 18 €.
- Les ventes à emporter ne comptent pas dans le seuil de 25 000 € de la caisse certifiée, mais **l'obligation d'enregistrer une vente payée en ligne n'est pas établie** (ADR 0099, Restent ouverts 3, toujours sans réponse).
- La rétractation de 14 jours s'applique à la vente à distance ; l'exception pour repas préparés n'a **pas** été lue.

## Décision proposée (à trancher par Omar et Mehdi)

> Chaque point est une **proposition**. Les options entre crochets sont à choisir ; aucune n'est actée.

### 1. Trois étapes, dans cet ordre, chacune ouverte seulement quand la précédente a prouvé sa valeur

1. **Livraison par le restaurant lui-même**, payée à la porte : rayon, minimum, frais et heure saisis par le restaurateur ; aucun tiers.
2. **Paiement en ligne**, retrait d'abord, **sur le compte du restaurant** (§3), un restaurant pilote.
3. **Coursier tiers** (Shippr ou autre), avec paiement en ligne obligatoire.

### 2. Livraison

- Un mode de service par commande : **retrait** ou **livraison** ; la livraison n'existe que si le restaurateur l'active et fixe rayon, minimum, frais, pourboire [oui / non] et délai annoncé. Le prix total (plats + frais) s'affiche avant l'envoi.
- **L'adresse du client est une donnée personnelle de plus** : même purge que le téléphone (30 jours, à confirmer par le juriste), jamais visible hors du restaurant et du livreur, jamais croisée avec le programme sans consentement (ADR 0025).
- Un coursier tiers est **sous-traitant ultérieur** : contrat de sous-traitance avant le premier envoi.
- Le restaurateur reste responsable de la livraison, de l'assurance de ses livreurs et des allergènes.
- Aucun prestataire n'est choisi ici : **[Shippr / Deliveroo Express / autre]** après réception de conditions écrites.

### 3. Paiement en ligne — qui encaisse

- **Le restaurant est le commerçant et le titulaire du compte de paiement.** Boosteats ne détient jamais les fonds des clients (montage C écarté).
- **[A — compte propre du restaurant, commission facturée à part] ou [B — comptes connectés Mollie Connect / Stripe Connect, commission prélevée par le prestataire]** : à trancher après l'avis du juriste sur notre rôle de plateforme.
- Prestataire : **[Mollie / Stripe]**, Bancontact en premier. Adyen, Payconiq, autres : non étudiés faute de données.
- **Commission Boosteats par commande** : **[oui, X % / non, forfait Pro inchangé]**. Amende l'ADR 0074 (qui avait retiré la commission de 5 %).
- **Remboursement** : par le restaurateur depuis la console, motif tracé ; **annulation par le client** construite avant la première prise de paiement.
- Jamais de vraie carte pendant le développement : mode test du prestataire seulement.

### 3 bis. Le restaurateur choisit son mode de paiement, par service

Demande d'Omar (2026-12-02) : **toutes les possibilités se développent, le restaurateur choisit.** Un réglage **par type de service** (retrait au comptoir, livraison, commande planifiée) : **sur place ou à la porte seulement**, **en ligne seulement**, ou **au choix du client**. Les modes en ligne ne s'ouvrent que si le compte de paiement du restaurant est connecté ; un restaurant sans compte reste en « sur place / à la porte ». Chaque ticket dit ce qui est dû : « DÉJÀ PAYÉ : NE RIEN ENCAISSER » ou « À ENCAISSER À LA PORTE : montant ». Une commande planifiée payée d'avance répond au risque d'absent que l'ADR 0109 excluait ; **chaque restaurant décide**, rien n'est imposé.

**Écrans maquettés** (conversation du 2026-12-02, non versés au dépôt) : choix retrait ou livraison et créneau côté client, récapitulatif, suivi (retrait, livraison), paiement et paiement refusé, tickets de cuisine et bon du livreur (immédiat, planifié, annulé, payé en ligne ou à la porte) ; console : réglage de la livraison, réglages de paiement, fiche d'une commande avec remboursement, liste avec colonne « Paiement », alertes de Nina sur le paiement, rapport de la semaine et comparaison, rapport mensuel par e-mail (HTML et texte), e-mail d'alerte rouge. **Rien de cela n'est construit** ; les valeurs des maquettes sont fictives.

### 4. Caisse, TVA et mentions légales

- **Pas de paiement réel avant la réponse écrite du comptable** sur l'enregistrement d'une vente à emporter/livrée payée en ligne (SCE) et sur la TVA (taux des repas livrés, frais de livraison, commission).
- Bouton « commande avec obligation de paiement » (art. VI.46 §2 CDE), prix total TTC, restrictions de livraison et moyens de paiement indiqués dès le début de la commande ; information sur le droit de rétractation à valider par le juriste.

### 5. Planning (ADR 0109) et points (ADR 0108)

- Une commande planifiée payée d'avance supprime le risque d'absent ; elle exige l'annulation et le remboursement (§3).
- Un créneau de livraison est un **départ du livreur**, avec capacité propre.
- Les points restent crédités **à la remise** : pour une livraison, à la confirmation de remise ; jamais à l'envoi ni au paiement.

## Conséquences

- **ADR à amender si accepté** : 0099 (§2 « ni paiement en ligne ni livraison », §7 purge de l'adresse, §9 « aucun paiement » et « pas de promesse d'heure »), 0074 §4, 0088 §3, 0108 §7, 0109 (« paiement d'avance exclu »), 0107 (ticket de livraison distinct de « COMMANDE DU SITE »).
- **Échos** : textes de la page de commande (« tu règles au comptoir »), ticket, e-mail `site_order_planned`, rapport hebdomadaire (canaux, remboursements), alertes de Nina (commande payée jamais prête, livraison échouée), purge, conditions, `CONTEXT.md` (« Commande du site », _Avoid_ : livraison), pages marketing et articles de blog qui disent « ni commande ni paiement ».
- **Trace** (ADR 0065) à poser dans la même PR que chaque étape : livrées / retirées par restaurant, paiements échoués, remboursements et motifs, délai commande → remise, échecs de livraison, frais par restaurant. Seuils à fixer avant l'ouverture.
- **Données** : adresse du client (nouvelle), transfert au coursier ; à écrire dans les conditions et à valider par le juriste.
- **Migration** : à déterminer (états de livraison, paiement, remboursement) ; fail-open.
- **Drapeaux** : une porte supplémentaire par fonction (livraison, paiement), fermées par défaut ; les deux portes existantes (`SITE_ORDER_RESTAURANTS`, forfait Pro) restent.

## Alternatives écartées (provisoirement)

- **Boosteats encaisse puis reverse** (montage C) : activité d'encaissement pour compte de tiers, agrément et TVA non établis.
- **Commencer par un coursier tiers** : aucun des trois grands services n'est affiché en Belgique ; paiement en ligne et contrat à faire avant d'avoir mesuré la demande.
- **Paiement en ligne obligatoire dès le départ** : retire le canal « payer au comptoir » que les restaurateurs connaissent ; à reconsidérer après mesure des absents.
- **Rester sur le statu quo** : possible ; le restaurateur garde alors les plateformes (13 à 30 % chez Uber Eats Belgique).

## Restent ouverts

1. Pourcentage de commandes qui demandent la livraison (Omar). Zone : un restaurant pilote ?
2. Montage A ou B ; commission oui / non ; prestataire de paiement (Omar, Mehdi, juriste).
3. Prestataire de coursiers : réponse de Shippr ; confirmation Belgique pour Uber Direct et Deliveroo Express.
4. **Caisse certifiée et vente en ligne** : réponse du comptable (ADR 0099, Restent ouverts 3), toujours bloquante.
5. Rétractation et mentions légales : exception VI.53 à lire ; avis du juriste.
6. Cash à la porte, statut et assurance du livreur : comptable et assureur.
7. Forfait : Pro seulement ou tous (ADR 0108, Restent ouverts 1).
8. Modes de paiement : un réglage par service (§3 bis) ou un seul pour tout le restaurant ? Les maquettes supposent un réglage par service.
9. Alertes de Nina sur le paiement (paiements refusés, compte suspendu, remboursement refusé, carte contestée) : seuils et e-mail le jour même, aujourd'hui « pas encore » (ADR 0108 §6).
10. Comportement quand le compte de paiement est suspendu : couper les modes en ligne automatiquement (proposé dans les maquettes) ou seulement alerter.
11. Qui peut rembourser (gérant seulement ou aussi le manager) et qui voit les montants dans les listes et rapports.
