# Livraison et paiement en ligne — note de cadrage

**Date** : 2026-12-02. **Statut** : cadrage sur le papier, **aucune décision, aucun code, aucun contact pris**. Rédigé pour Omar (puis Mehdi). Débouche sur le brouillon [ADR 0113](../adr/0113-livraison-et-paiement-en-ligne.md) (« Proposé », numéro à réserver quand Omar le demande).

> **Règle de lecture** : chaque chiffre porte sa source et la date de lecture (2026-12-02, pages marketing ou officielles lues par nous, pas des grilles contractuelles). **« Non vérifié »** = je n'ai pas pu le lire, je ne le devine pas. Rien ici n'est un conseil juridique ou fiscal : ce sont des questions à poser à un professionnel (§9).

---

## 0. En une minute

1. **Uber Direct n'est pas proposé en Belgique** d'après la page marchand belge (bandeau « Ce produit n'est pas disponible dans votre pays »). Stuart (pays : UK, France, Pologne) et Wolt Drive (liste de pays sans la Belgique) non plus. **Seul prestataire de coursiers trouvé qui affiche la Belgique : Shippr** (Bruxelles, Anvers, Gand, Liège, Charleroi, Namur, API REST, sur devis, « jour même »). Prix et délai de prise en charge **non vérifiés**.
2. **Deliveroo Express** (coursiers Deliveroo pour les commandes du site propre) : produit existant, **Belgique non confirmée**, tarif non publié. En Belgique, la ligne connue est **Marketplace+** : le restaurant livre lui-même les commandes venues *de l'app Deliveroo*.
3. **Paiement** : Bancontact coûte **0,39 € chez Mollie** et **0,35 € chez Stripe** par transaction (pages belges, 2026-12-02). Sur 750 commandes de 18 € par mois, ≈ 260 à 290 € de frais par restaurant, soit **≈ 2 % du panier**. Stripe Connect ajoute 2 € par compte actif et par mois si la plateforme fixe ses prix. **Le vrai coût est ailleurs** : conformité (qui encaisse), caisse, litiges, support.
4. **Plus petite chose utile d'abord** : la **livraison par le restaurant lui-même**, payée à la porte, avec rayon, minimum et frais saisis par le restaurateur (aucun prestataire, aucun encaissement chez nous). Puis le **paiement en ligne** (retrait d'abord). Puis un **coursier tiers** (Shippr ou autre), qui exige le paiement avant livraison.

---

## 1. La scène aujourd'hui (rappel du dépôt)

- ADR 0099 §2 : retrait au comptoir, paiement au comptoir ; « ni paiement en ligne ni livraison : chacun aura son ADR ». ADR 0108 §7 et ADR 0109 : inchangé (commande planifiée comprise). ADR 0109 exclut explicitement le « paiement d'avance contre les absents ».
- Le ticket du site s'ouvre par « COMMANDE DU SITE — À retirer et payer au comptoir » (ADR 0107) pour ne pas être pris pour une livraison : **l'imprimante de Kraainem sort aussi Deliveroo, Uber Eats et Takeaway**.
- Le restaurant est l'unique vendeur ; la page ne fait aucune promesse d'heure (ADR 0099 §9). Données client : prénom, téléphone (facultatif), purge à 30 jours.
- Ouverture bloquée par : caisse certifiée (à confirmer), juriste, usages de l'API Places. **Rien de cela n'est levé par cette note.**
- ADR 0074 §4 / 0088 §3 : « prise de commande, paiement, livraison » hors du produit ; Stripe Connect n'est admis que pour payer des prestataires de contenu (ADR 0084) et Revolut pour le budget de pub (ADR 0086), **jamais pour un repas**.

---

## 2. Livraison — ce qui existe en Belgique

### 2.1 Tableau des prestataires

| Prestataire | Belgique ? | Ce qui est publié (source, 2026-12-02) | Non vérifié |
|---|---|---|---|
| **Uber Direct** | **Non, d'après la page belge** : les versions EN/FR/NL de [merchants.ubereats.com/be/…/uber-direct](https://merchants.ubereats.com/be/fr/services/uber-direct) affichent « Ce produit n'est pas disponible dans votre pays ». Le texte de présentation parle d'un réseau de coursiers pour des commandes du site, de l'appli ou du téléphone. | API : « Create Delivery » dépêche un coursier ([doc développeur](https://developer.uber.com/docs/deliveries/overview)) ; devis valable 15 min, pourboire modifiable jusqu'à 3 semaines après ([FAQ](https://developer.uber.com/docs/deliveries/faq)). Prix « à partir de » dans d'autres pays : France 5,90 € HT, Portugal 3,50 €, Pologne 7,99 zł, Suisse CHF 6,50 (résultats de recherche vers merchants.ubereats.com, **non relus par nous**). | Ouverture future en Belgique, villes, prix belge, assurance, délai de prise en charge, contrat, qui contacte le client final, preuve de livraison. |
| **Stuart** | **Non trouvé** : le sélecteur de pays de [stuart.com](https://stuart.com/) ne propose que Royaume-Uni, France, Pologne ; les pages /be/ et /cities/ répondent 404. Bandeau « acquise par Quiver ». | UK « from £5.50 », France « à partir de 7,5 € » (hors TVA) ; API directe pour « 8+ magasins » ; sans engagement pour les petits comptes. | Toute présence belge. |
| **Shippr** | **Oui** : « Belgique : notre marché d'origine », Bruxelles, Anvers, Gand, Liège, Charleroi, Namur ([shippr.io](https://www.shippr.io/)). | Tarif au simulateur (« tarifs en vigueur au 6 octobre 2026 ») : distance par tranches (< 5 km, 5-15, 15-40, > 40), véhicule, **« Express » +30 %**, minimum par véhicule ; dimanches et horaires hors 8 h-20 h en supplément ; prix HT ; remises pour volume et contrats de 2 ans ([simulateur](https://www.shippr.io/simulateur-prix/)). API REST (`POST /v1/deliveries`, devis instantané, webhooks signés, 20 créations/min), intégrations Deliverect/Shopify… ([API](https://www.shippr.io/plateforme/api/), vérifiée le 16/10/2026). Page restaurants : cuisines centrales, plateaux-repas, « assistance 6 h-22 h, 7j/7 », 97,4 % livrés au premier passage ([secteur](https://www.shippr.io/secteur/restaurant-traiteur/)). | **Montants** (le simulateur est interactif), **délai de prise en charge** pour un repas chaud seul, **assurance**, conditions générales, minimum de volume. Positionnement B2B colis/traiteurs : adaptation à 25 commandes/jour de 18 € **non démontrée**. Omar attend déjà une réponse de Shippr : voir §8. |
| **Deliveroo Express** (ex-Signature) | **Non confirmée** : [la page marchand](https://merchants.deliveroo.com/what-we-offer/deliveroo-express) ne cite aucun pays. | « Solution de livraison white-label qui s'intègre à votre site ou app » ; mise en service « environ 8 semaines » ; accès par « Register interest ». | Belgique, commission, frais, contrat. |
| **Deliveroo Marketplace+** | **Oui** (dépêche Belga du [14/02/2024](https://www.lalibre.be/dernieres-depeches/2024/02/14/deliveroo-setend-en-belgique-avec-un-service-de-livraison-distinct-U2RKZLBPJ5FXFCJZ7J4T35NGJ4/) : 16 villes flamandes, 6 localités wallonnes). | Le restaurant reçoit des commandes **via Deliveroo** et livre avec ses propres livreurs, avec option de demander un coursier Deliveroo aux heures chargées ([page](https://merchants.deliveroo.com/what-we-offer/marketplace)). | Commission ; commandes venant de **notre** page (probablement non : c'est un canal Deliveroo, pas le nôtre). |
| **Wolt Drive** | **Non** : la belge n'est pas dans la liste de pays de [merchant.wolt.com/wolt-drive](https://merchant.wolt.com/wolt-drive). | — | — |
| **Takeaway / Just Eat Takeaway** (livraison pour commandes propres) | **Non vérifié** (pages en 403 / hôte injoignable). | — | Tout. |
| **Uber Eats « livraison propre »** | Oui, mais c'est la place de marché, pas un service pour notre page : [barème belge](https://merchants.ubereats.com/be/en/pricing/) : **30 %** livraison Uber, **13 %** livraison propre et retrait, abonnement 3,99 €/semaine. | Sert de **point de comparaison** : à 13 500 €/mois, 30 % = 4 050 €. | — |
| **Livraison par le restaurant** | Oui, toujours possible. | Coût = livreur(s), scooter/vélo, assurance du restaurateur. Aucun prix à citer : dépend de chaque restaurant. | Statut et assurance du livreur (employé, indépendant, étudiant) : question comptable/assureur. |

**Lecture honnête** : le « Uber Direct et les autres » d'Omar bute sur une réalité de marché : **aucun des grands services de coursiers à la demande (Uber Direct, Stuart, Wolt Drive) n'est affiché en Belgique**. Il reste Shippr (à devis), Deliveroo Express (à confirmer) et la livraison par le restaurant. Point à vérifier directement auprès d'Uber (commercial) si Omar a un contact : l'absence de la Belgique pourrait n'être qu'un état de page (non vérifié).

### 2.2 Ce qui change pour le restaurant et pour nous (indépendamment du prestataire)

- **Rayon et zone** : un polygone ou un rayon par restaurant (Kraainem, Houba, De Bue sont dans des communes différentes). Au-delà, la page refuse ou ne propose que le retrait.
- **Frais de livraison, minimum de commande, pourboire** : décidés par le restaurateur. Un prestataire à devis impose un coût variable selon la distance : il faut soit un tarif fixe affiché (le restaurant absorbe l'écart), soit le devis du jour, valable peu de temps (Uber : 15 min). *Règle d'affichage* : prix total toutes taxes comprises avant l'envoi (vente à distance, §6).
- **Délai de préparation** : la promesse d'heure (aujourd'hui refusée, ADR 0099 §9) devient obligatoire pour une livraison : « 35-45 min » ou un créneau. Lien avec les créneaux de l'ADR 0109 : un créneau de livraison est un créneau de **départ du coursier**, pas de retrait ; capacité limitée.
- **Adresse du client = donnée personnelle de plus** (RGPD) : plus sensible qu'un prénom. Il faut une durée de conservation courte, la même purge que le téléphone (ADR 0099 §7, 30 jours à confirmer par le juriste), une information claire, et **le transfert à un tiers** (le coursier reçoit nom, adresse, téléphone) à déclarer dans les conditions. Le restaurant reste responsable de traitement, Boosteats sous-traitant ; le prestataire de coursiers devient **sous-traitant ultérieur** : contrat de sous-traitance nécessaire (non vérifié ce que Shippr propose).
- **Qui contacte le client** : avec un prestataire, c'est lui (SMS/appel du coursier). La doc Uber lit seulement un numéro anonymisé magasin-coursier, **non trouvé pour le client final**. À demander à chaque prestataire.
- **Imprimante et console** : un ticket de livraison doit porter adresse, étage/sonnette, heure de départ. Le ticket « COMMANDE DU SITE » ne doit pas être confondu avec les tickets des plateformes (ADR 0107).
- **Points de fidélité** : crédités à la remise (retrait). Pour une livraison : à la remise confirmée par le prestataire ? Non décidé, risque de fraude (ADR 0108 §5 : jamais à l'envoi).

---

## 3. Paiement en ligne — prestataires utilisables

### 3.1 Le choix d'architecture avant le choix du prestataire

Trois montages possibles ; **le premier est le seul qui garde Boosteats hors de l'encaissement** :

| Montage | Qui encaisse | Qui est commerçant | Commission Boosteats | Risque |
|---|---|---|---|---|
| **A. Compte du restaurant chez le PSP** (Mollie / Stripe / autre), lien ou clé du restaurateur ; Boosteats ne touche jamais l'argent | Le restaurant | Le restaurant | Facturée à part (abonnement Pro actuel, ou facture mensuelle) | Faible pour nous ; onboarding par restaurant (frottement) |
| **B. Plateforme avec comptes connectés** (Mollie Connect, Stripe Connect) | Le restaurant (compte connecté, KYC par le PSP) ; les fonds passent par le PSP, pas par notre compte bancaire | Le restaurant | Prélevée automatiquement par le PSP (« application fee ») | Moyen : notre rôle de plateforme (voir §3.3) ; litiges dans le compte du restaurant |
| **C. Boosteats encaisse puis reverse** | Boosteats | Boosteats (ou ambigu) | Retenue sur le reversement | **Élevé** : encaissement pour compte de tiers, agrément de paiement, TVA, remboursements. **À écarter** sans avis juridique. |

### 3.2 Prestataires (chiffres lus le 2026-12-02)

| Prestataire | Frais Bancontact | Cartes (EEE) | Frais de plateforme | Remarques |
|---|---|---|---|---|
| **Mollie** ([tarifs BE](https://www.mollie.com/be/pricing)) | **0,39 €** par transaction réussie | Visa/Mastercard consommateur **1,80 % + 0,25 €** ; commerciales 2,90 % + 0,25 € ; Amex 2,90 % + 0,25 € ; conversion de devise 2 % | **[Mollie Connect](https://www.mollie.com/products/connect)** : Mollie fait le KYC, le marchand reste le client de la plateforme, la plateforme fixe ses frais (« add margin to volumes »), Mollie « prend le risque de fraude, rétrofacturations et onboarding conforme » ; exemple illustratif 50 € = 48 € + 2 € plateforme | Montant exact de frais Connect, statut de « merchant of record » : **non trouvé** ; page docs Connect en 404. |
| **Stripe** ([tarifs BE](https://stripe.com/en-be/pricing), [Connect](https://stripe.com/en-be/connect/pricing)) | **0,35 €** (lu mot à mot ; un résumé automatique le contredisait : **à reconfirmer**) | Cartes EEE standard **1,5 % + 0,25 €** ; premium 2,8 % + 0,25 € ; internationales 3,15 % + 0,25 € (+2 % si conversion) | Connect : « aucun frais pour la plateforme » si Stripe facture les comptes ; sinon **2 € par compte actif et par mois** + **0,25 % + 0,10 € par versement sortant** ; frais de litige 20 € ; avec « direct charges », le compte connecté supporte frais, remboursements et rétrofacturations | Bancontact : Connect pris en charge, remboursements oui, **litiges non** ([doc](https://edge-docs.stripe.com/payments/bancontact), relevé par recherche). Apple Pay : non trouvé. |
| **Adyen for Platforms** | **Non vérifié** (page 404) | — | — | Probablement hors d'échelle pour 3 restaurants ; à ne pas retenir sans devis. |
| **Payconiq / Bancontact** | **Non vérifié** (le portail ne parle pas de frais ni d'intégration). Se prend en pratique via un PSP (Mollie, Stripe…). | — | — | Ne pas traiter comme un prestataire à part. |
| Worldline, Viva Wallet, Mangopay, Pay. | **Non lus** | — | — | À regarder seulement si Mollie et Stripe écartés. |

### 3.3 Les questions de fond (pour le juriste)

- **Qui est le commerçant ?** Le restaurant vend ses plats ; il doit être le titulaire du compte de paiement (montage A ou B). Si les fonds passent par un compte Boosteats (C), nous pourrions exercer une activité réglementée de paiement : **non vérifié**, à poser au juriste (exemption « agent commercial » ou intermédiaire).
- **Notre commission** : aujourd'hui Boosteats vend un abonnement Pro (ADR 0070, 0074). Une commission **par commande** change le modèle (ADR 0074 supprimait la commission de 5 %). Prélèvement possible en B (application fee) ; en A, facture séparée. À trancher par Omar et Mehdi.
- **Remboursement et litige** : Bancontact ne connaît pas de rétrofacturation côté Stripe (litiges non pris en charge), les cartes oui. Qui rembourse une commande refusée par la cuisine ? Le restaurateur, depuis un écran ; à tracer.
- **TVA** : le restaurant facture sa TVA ; la commission de Boosteats est une prestation séparée avec sa propre TVA. Taux du repas à emporter ou livré : voir §5.

### 3.4 Coût réel pour un restaurant type (25 commandes/jour × 18 € ≈ 13 500 €/mois, 750 commandes)

| Poste | Hypothèse | Coût/mois | Source |
|---|---|---|---|
| Mollie, 100 % Bancontact | 750 × 0,39 € | **≈ 292 €** (2,2 % du CA) | pricing Mollie BE |
| Mollie, 100 % carte EEE | 750 × (1,8 % × 18 + 0,25) | **≈ 431 €** (3,2 %) | idem |
| Stripe, 100 % Bancontact | 750 × 0,35 € | **≈ 262 €** (1,9 %) | pricing Stripe BE (à reconfirmer) |
| Stripe, 100 % carte EEE standard | 750 × (1,5 % × 18 + 0,25) | **≈ 390 €** (2,9 %) | idem |
| Stripe Connect, prix fixés par la plateforme | 2 € + 0,25 % × 13 500 + 0,10 € × versements | **≈ 2 € + ≈ 34 € + ≈ 3 €** (versement quotidien ≈ 30) | connect/pricing |
| Mélange réaliste | non vérifié (part Bancontact inconnue) | entre les deux lignes ci-dessus | — |
| **Comparaison : Uber Eats, livraison propre ou retrait** | 13 % | **1 755 €** | barème Uber Eats BE |
| **Comparaison : Uber Eats, livraison Uber** | 30 % | **4 050 €** | idem |

Hypothèse arithmétique, pas une promesse : les frais d'un PSP sont à peu près proportionnels aux **transactions**, donc **pénalisent les petits paniers** (0,39 € sur 18 € = 2,2 %, mais 4 % sur 10 €).

---

## 4. Comparaison des options (restaurant type)

Livraison : 25 commandes/jour dont **hypothèse de 6 livrées par jour (180/mois)**, panier 18 €, courses de 3 km. *L'hypothèse de 6 par jour est la mienne, non mesurée ; elle est à remplacer par un chiffre du restaurateur.*

| Option | Coût réel pour le restaurant | Risques principaux | Ce qu'il faut signer / faire |
|---|---|---|---|
| **0. Statu quo** (retrait, paiement au comptoir) | 0 € de frais de paiement ; ses propres coûts | Aucune nouvelle ; no-shows (non mesurés) | Rien (mais SCE, juriste, Places d'abord) |
| **1. Livraison par le restaurant, payée à la porte** | Livreur : coût propre du restaurant (salaire, scooter, assurance) ; **aucun frais de paiement** | Impayé à la porte, litiges, livreur non assuré, adresse = donnée personnelle, délai non tenu | Conditions mises à jour ; assurance du restaurateur (à vérifier) ; ticket de livraison. **Aucun contrat avec un tiers** |
| **2. Paiement en ligne, retrait** (Mollie ou Stripe, compte du restaurateur) | ≈ 260-430 €/mois selon le mode de paiement (§3.4) | Remboursements, support, SCE (§6), TVA, nouveau périmètre légal | Compte PSP (chaque restaurant), conditions de vente, politique de remboursement |
| **3. Paiement en ligne via plateforme** (Connect) | idem + ≈ 40 €/mois Stripe Connect ou marge Boosteats choisie | Notre rôle de plateforme, KYC des restaurateurs, litiges | Contrat plateforme PSP, conditions Boosteats ↔ restaurateur, avis du juriste |
| **4. Coursier tiers via Shippr** | **non vérifié** (devis) ; repère : Express +30 %, supplément hors 8 h-20 h et dimanches | Délai de prise en charge inconnu pour un repas chaud, assurance, minimum | Contrat Shippr + sous-traitance de données ; **paiement en ligne obligatoire avant** (le coursier n'encaisse pas, non vérifié) |
| **5. Deliveroo Express / Uber Direct** | **non vérifié** | Belgique non confirmée | Contrat avec Deliveroo / Uber ; mise en service ≈ 8 semaines (Deliveroo) |
| **Repère : plateformes** | 13 % à 30 % du CA (Uber Eats BE) → 1 755 à 4 050 €/mois | — | Déjà en place chez Kraainem (Deliveroo, Uber Eats, Takeaway) |

---

## 5. TVA — ce qui est lu, ce qui ne l'est pas

D'après le site officiel du système de caisse ([distinction livraison de biens / prestation de restauration](https://www.systemedecaisseenregistreuse.be/fr/entrepreneur/pour-qui/distinction-entre-livraison-de-biens-et-prestations-de-services), page datée 07/03/2019, lue le 2026-12-02) :

- À emporter, « avec ou sans préparation préalable » = **livraison de biens**, au taux des biens (6 % ou 21 %).
- Prestation de restauration (sur place, ou avec intervention humaine chez le client) hors boissons : **12 %** ; boissons servies : 21 %.
- Livraison au client **sans intervention humaine** sur place : « simple livraison de nourriture/de boissons » (donc plutôt livraison de biens).
- Taux généraux belges : 21 / 12 / 6 % ([SPF Finances](https://finances.belgium.be/fr/entreprises/tva/assujettissement-tva/taux-et-calcul/taux-tva)). **Le taux exact par plat (frites, boisson, sauce) et la TVA du frais de livraison : non vérifiés**, à demander au comptable.

---

## 6. Caisse certifiée et vente à distance

### 6.1 Caisse certifiée (SCE)

Source : [systemedecaisseenregistreuse.be](https://www.systemedecaisseenregistreuse.be/fr/klant/algemeen/qui-doit-utiliser-le-sce) (page 23/03/2018) et actualité du 03/06/2026.

- Obligation du ticket SCE pour les prestations de restaurant dont le CA hors TVA, **à l'exclusion des boissons**, dépasse **25 000 €** par établissement. **Correction à notre note de l'ADR 0099** (« repas sur place ou 10 % ») : les **livraisons de repas à emporter ne comptent pas** dans ce seuil, d'après cette page.
- **SCE 2.0 obligatoire depuis le 1er juillet 2026** (actualité du site).
- Sous le seuil : une note ou un reçu reste requis.
- **Vente en ligne, à distance, livraison : non traité sur les pages lues. Non vérifié.** C'est exactement la question ouverte de l'ADR 0099 : un restaurant déjà équipé doit-il enregistrer aussi la vente à emporter ou livrée payée en ligne ? Si le restaurant est au-dessus du seuil par ses ventes sur place, qu'exige le SPF Finances pour une vente à emporter payée en ligne ? **À poser au comptable, avec le restaurant concerné (Kraainem).**
- Le passage à l'encaissement en ligne **aggrave** la question : la vente n'est plus faite devant la caisse ; l'argent ne passe plus par le comptoir.

### 6.2 Vente à distance

Source : [SPF Economie, vente par internet](https://economie.fgov.be/fr/themes/line/commerce-electronique/vente-par-internet) (MAJ 14/09/2026), [délai de rétractation](https://economie.fgov.be/fr/themes/ventes/formes-de-vente/ventes-distance/ventes-distance-delai-de) (MAJ 07/09/2026).

- Le bouton de commande doit porter la mention « commande avec obligation de paiement » ou équivalent non ambigu (art. VI.46 §2 CDE), sinon le consommateur n'est pas lié.
- Prix total toutes taxes comprises ; **restrictions de livraison et moyens de paiement** indiqués au début de la commande (art. VI.46 §3).
- Rétractation : 14 jours calendrier, sans motif (art. VI.47 à 53). **Exceptions (lues le 2026-12-02 dans le [PDF officiel du SPF Economie](https://economie.fgov.be/sites/default/files/Files/Ventes/Droit-retractation-vente-a-distance.pdf), document créé le 19/03/2019, pas dans le texte de l'article)** : pas de rétractation pour « les biens fournis qui sont susceptibles de se détériorer ou de se périmer rapidement » et pour ceux « confectionnés selon [les] spécifications » du consommateur ou nettement personnalisés. Cela vise très probablement un repas préparé et livré, **mais le texte de l'art. VI.53 lui-même n'a pas pu être lu** (le texte consolidé en ligne est tronqué avant le Livre VI ; des articles du Livre VI sont modifiés au 20/11/2026) : à confirmer par le juriste, avec la mention d'information obligatoire.
- Mentions légales (identité du vendeur, TVA, adresse, CGV, politique de remboursement, médiation) : liste exacte **non vérifiée**.

---

## 7. Les liens entre livraison et paiement

| Point | Constat |
|---|---|
| **Paiement avant livraison** | Un coursier tiers n'encaisse pas pour le restaurant (**non vérifié** chez Shippr). Donc option 4 ou 5 ⇒ paiement en ligne obligatoire. |
| **Livraison par le restaurant** | Peut s'appuyer sur le paiement à la porte (cash, terminal du livreur) — c'est l'option 1 : plus petite, mais l'argent comptant à la porte revient à une vente hors caisse si le livreur n'a pas de terminal : **question comptable**. |
| **Remboursement si la livraison échoue** | Qui décide (restaurant, prestataire) ? Le remboursement se fait dans le compte du restaurant (A/B). Il faut des **états de livraison** (en route, remise, échec) et un motif tracé, comme `site_order_refusals`. |
| **Planning (ADR 0109)** | Une commande planifiée payée d'avance supprime le risque d'absent (aujourd'hui exclu, ADR 0109), mais rend le remboursement et l'annulation indispensables. Le créneau d'une livraison est un départ de coursier. |
| **Annulation par le client** | Pas faite aujourd'hui (« pas encore » dans l'état actuel). Obligatoire dès qu'un paiement est pris. |
| **Points de fidélité** | Crédités à la remise (ADR 0108 §5). En livraison, la remise = confirmation par le livreur/prestataire. À écrire. |
| **ADR 0028 / 0007** | Rien d'un euro côté client ne change : le client a toujours vu des prix de plats (c'est sa commande), pas de CA ni de seuil. À revérifier pour les frais de livraison. |

---

## 8. Ordre conseillé

1. **Étape 0 — les préalables qui ne bougent pas** : SCE, juriste, usages Places, avant la **première vraie commande** (même sans livraison ni paiement). Ajouter au dossier du comptable la question de §6.1 sur l'encaissement en ligne.
2. **Étape 1 — livraison par le restaurant, paiement à la porte** (la plus petite chose utile) : rayon, minimum, frais et heure saisis par le restaurateur ; adresse chiffrée de la même purge que le téléphone ; ticket de livraison ; aucun tiers. Valide la demande réelle (**quel pourcentage des commandes demande la livraison ?**) avant d'investir dans un prestataire. *Réserve* : impayés et assurance du livreur.
3. **Étape 2 — paiement en ligne, retrait d'abord**, montage A ou B, Bancontact en premier (frais fixes, pas de rétrofacturation côté Stripe). Annulation par le client et remboursement par le restaurateur. Commencer par **un seul restaurant** (Kraainem).
4. **Étape 3 — coursier tiers** (Shippr si ses conditions tiennent, ou Deliveroo Express / Uber Direct si leur ouverture belge se confirme) : paiement en ligne obligatoire, API, webhooks d'état.
5. **Ensuite** : points sur livraison, offres, rapport hebdomadaire par canal.

*Pourquoi ne pas commencer par le coursier tiers* : aucun des trois grands n'est affiché en Belgique ; Shippr est positionné colis et traiteurs ; et il impose de faire le paiement en ligne d'abord. Les deux étapes difficiles (paiement, contrat) arrivent avant d'avoir mesuré la demande.

---

## 9. Questions à poser

### À Omar
1. Quel pourcentage des commandes visées sera livré ? (Hypothèse du tableau : 6 sur 25.)
2. Livraison : pour tous les restaurants Pro ou le pilote Kraainem seulement ? Rayon visé ?
3. Qui paie la livraison : le client (frais affichés), le restaurant, ou partagé ?
4. Paiement en ligne : obligatoire (supprime le no-show) ou option ? Au retrait aussi ?
5. Montage A ou B ? Boosteats veut-il une commission par commande (change le modèle d'abonnement ADR 0074) ?
6. Où en est la réponse de Shippr et que lui a-t-on demandé ? Y a-t-il un contact chez Uber ou Deliveroo ?
7. Le restaurant livre-t-il déjà lui-même (scooter, livreurs) ou seulement via les plateformes ?

### À Mehdi
1. Même ouverture à tous les forfaits ou Pro seulement pour livraison et paiement (reste ouvert ADR 0108) ?
2. Une commission sur les commandes est-elle compatible avec le positionnement « pas outil d'exploitation » (ADR 0074) ?
3. Prêt à nous exposer comme plateforme de paiement (montage B) ?

### Au juriste
1. Montage B : quelle responsabilité de Boosteats (agrément, agent commercial, information client) ? Montage C : impossible ?
2. Rétractation de 14 jours : exception pour repas préparés (art. VI.53 CDE) ; mentions légales d'une vente à distance de repas ; médiation.
3. Adresse du client : base légale, durée, transfert à un coursier tiers (sous-traitant ultérieur), conditions.
4. Qui est responsable en cas d'allergène mal indiqué sur une commande payée ? (déjà ouvert ; plus aigu avec le paiement)
5. Un restaurant peut-il vendre des repas livrés par un coursier tiers sans que celui-ci soit un « livreur du restaurant » ?

### Au comptable
1. SCE : un restaurant au-dessus du seuil doit-il enregistrer dans sa caisse une vente à emporter/livrée **payée en ligne** ? Un restaurant sous le seuil ?
2. Cash à la porte par un livreur : traitement ?
3. TVA : taux des repas livrés (6 % ou 12 %), des boissons, et du frais de livraison ; TVA sur la commission Boosteats.
4. Où comptabiliser les frais de PSP et les remboursements ?

### Aux prestataires (§10)
Prix à Bruxelles et dans les trois communes, délai de prise en charge, plage horaire, assurance de la marchandise, qui contacte le client, preuve de livraison, retour en cas d'échec, contrat (minimum, durée), sous-traitance de données.

---

## 10. Brouillon de message à un prestataire de livraison (à envoyer par un humain, pas par Claude)

> **Objet** : Conditions pour livraison de repas à Bruxelles (restaurants Belchicken)
>
> Bonjour,
>
> Je suis X, de Boosteats, une plateforme belge qui aide des restaurants (Belchicken : Kraainem, Houba, Uccle) à recevoir des commandes de leurs clients. Nous étudions la livraison de repas chauds, environ 6 à 25 commandes par jour et par restaurant, panier moyen de 18 €, courses de 1 à 5 km.
>
> Pouvez-vous nous indiquer : 1) vos tarifs à ce volume (grille ou exemple de devis pour une course de 3 km) et le minimum éventuel ; 2) le délai de prise en charge moyen pour un repas chaud, et vos plages horaires (soirs, week-ends, dimanche) ; 3) l'assurance de la marchandise ; 4) qui contacte le client final et comment ; 5) l'accès par API (devis, création, suivi, annulation, preuve de livraison) et un environnement de test ; 6) le contrat (durée, engagement, facturation, sous-traitance des données personnelles) ; 7) le traitement d'un échec de livraison (retour, remboursement).
>
> Pourriez-vous aussi nous dire si vous opérez ces points pour des restaurants à Kraainem, Houba (Bruxelles) et Uccle ?
>
> Merci d'avance, cordialement,

*(Aucun envoi fait par Claude. Ne pas mettre de données personnelles ni de chiffres internes de Boosteats dans ce message.)*

---

## 11. Bouclier (ADR 0065) pour le futur chantier

- **Scène** : le client voit-il le prix total et le délai avant de payer ? Qui voit l'adresse, quand, et pour combien de jours ? Que voit le livreur ? Preuve à obtenir : maquette validée par Omar, un vrai ticket de livraison, une vraie commande payée en test (mode test du PSP, jamais de vraie carte).
- **Trace** : commandes livrées vs retirées par restaurant ; part de paiements échoués ; remboursements et motifs ; délai commande → remise ; échecs de livraison ; frais payés par restaurant. Seuils à fixer dans l'ADR avant d'ouvrir.
- **Échos** : textes de la page, ticket, rapport hebdomadaire, points (ADR 0108 §5), purge (adresse), alertes de Nina (une commande payée jamais prête), ADR 0099 §2, §7, §9 ; 0074 §4 ; 0088 §3 ; 0108 §7 ; 0109 (« paiement d'avance exclu »), CONTEXT.md (« à emporter », _Avoid_ : livraison), articles de blog et pages marketing qui disent « Boosteats ne prend ni commande ni paiement ».

---

## 12. Sources et non-vérifié

Lues le **2026-12-02** : pages marchands Uber Eats BE, doc développeur Uber Direct, stuart.com, shippr.io (accueil, simulateur, API, restaurants), merchants.deliveroo.com, La Libre/Belga 14/02/2024, merchant.wolt.com/wolt-drive, mollie.com/be/pricing et /products/connect, stripe.com/en-be/pricing et /connect/pricing, economie.fgov.be, systemedecaisseenregistreuse.be, finances.belgium.be.
**Non vérifié** : tout tarif belge d'Uber Direct, Stuart, Deliveroo Express, Shippr ; assurance des quatre ; Adyen ; Payconiq ; Takeaway Delivery ; art. VI.53 CDE ; vente en ligne et SCE ; taux de TVA par produit ; statut des livreurs ; cadre d'agrément de paiement.
