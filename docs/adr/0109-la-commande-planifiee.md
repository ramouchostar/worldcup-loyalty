# ADR 0109 — La commande planifiée : choisir son heure de retrait, même quand le restaurant est fermé

**Statut** : Accepté (2026-11-26) par le porteur (Omar) : maquette et choix conseillés validés (https://claude.ai/artifact/GJmwiP9NYQtaNdeQQhQ5cN) ; Mehdi pas encore consulté. **Construit le 2026-11-30** (§1 à §7, hors impression ; voir §7). **Amendement du 2026-12-02 (§8 : limite par créneau et annulation par le client) : **Accepté par Omar le 2026-12-02, Mehdi pas consulté** (maquette : https://claude.ai/artifact/NUGNC1FymUxXr2pFtrUR2C), construit le 2026-12-02, en relecture**, jamais exécuté sur une base ni un appareil réels ; migration `20261202-1500` à appliquer à la main, **jamais exécuté sur une base, une fiche, une messagerie ni un téléphone réels**. La validation ne tranche pas le point 8 de « Restent ouverts » ni le juridique ; les points 5 à 7 appliquent les défauts recommandés. **Amende** : l'[ADR 0108](0108-l-espace-de-commande-du-restaurant-un-compte-des-points-nina.md) §2 (téléphone facultatif), §4 (fermé = pas de commande), §5 (fenêtre « même repas »), §6 (alertes, rapport) et §7 (numéro, purge) ; l'[ADR 0099](0099-le-site-de-commande-en-option.md) §2 (imprimante hors ligne), §7 (numéro, purge), §9 (aucune heure annoncée) et §10 (carillon) ; l'[ADR 0107](0107-les-tickets-de-cuisine-sortent-sur-l-imprimante-du-restaurant.md) §3, §8 et §10.

## Contexte

Demande du porteur : « possibilité de planifier une commande même si le resto est fermé ». Défaut retenu avec lui (corrigeable) : le client commande pour un retrait plus tard, y compris restaurant fermé. Retrait et paiement au comptoir ne changent pas (ni livraison, ni paiement en ligne).

Ce que le code fait aujourd'hui :

- **Aucun contrôle des horaires.** `POST /api/site-orders` accepte une commande à toute heure ; le motif `ferme` est déclaré (`lib/site-orders/order.ts`) mais la commande ne l'émet pas. L'ADR 0108 §4 (« fermé : la page le dit ») n'est pas construit.
- **Une commande n'a qu'une heure : son envoi.** `site_orders` n'a pas d'heure de retrait. En dépendent : le numéro du jour, les alertes de Nina, le rapport de la semaine, les points, la purge et la liste de la console.
- **Une commande déjà là à l'ouverture de la console ne sonne pas** (`alert.ts`). Une commande prise la nuit ne sonnerait donc jamais, et rien d'autre ne prévient le restaurant.
- **Horaires** : le code sait lire les horaires ordinaires de la fiche (`placeOpeningPeriods`) et les **dates** exceptionnelles des 7 prochains jours (`placeSpecialDays`), pas leurs heures. La base ne garde que les heures de fermeture (`restaurants.closing_times`, pour un rappel).
- La page de commande ne montre ni horaires ni téléphone du restaurant.

Aucun restaurateur ni client n'a utilisé la commande du site : tout ce qui suit est une décision de principe.

## Décision

### 1. Deux choix de retrait

- **« Dès que possible »** : seulement quand le restaurant est ouvert. Coché d'office.
- **« Choisir une heure »** : toujours proposé. Restaurant fermé, c'est le seul choix, et la page le dit.

L'heure est une **heure demandée**. La page ne dit pas que le restaurant l'a lue ni acceptée (il n'y a toujours pas d'étape d'acceptation). La consigne « sans nouvelles au bout de dix minutes, appelle » ne vaut plus que pour « dès que possible ».

### 2. Les créneaux

Un créneau tous les quarts d'heure. Premier : maintenant ou l'ouverture, **plus le délai de préparation** (réglé par le restaurant). Dernier : 15 minutes avant la fermeture. Horizon court. Valeurs : Restent ouverts 1 et 5.

### 3. Les horaires : la fiche, corrigée par le gérant

- La fiche Google reste la source (ADR 0108 §4), lue et **gardée côté serveur** : horaires ordinaires et exceptionnels.
- Le gérant peut **fermer un jour** et **couper la planification** dans la console. Son réglage l'emporte.
- Jour férié légal (`belgianPublicHolidays`, `lib/forecast.ts`), 24 et 31 décembre : aucun créneau tant que l'ouverture n'est pas confirmée (Restent ouverts 3).
- **Horaires inconnus** (jamais lus, ou lus il y a plus de 7 jours) : aucune commande, la page dit d'appeler. Motif tracé `horaires_inconnus`.
- Le serveur revérifie l'heure à l'envoi (motifs `heure_indisponible`, `ferme`) : le panier reste, la page propose d'autres heures. Même contrôle au retour de la connexion.

**Amendement du 2026-11-26** (Accepté par Omar le 2026-11-26, Mehdi pas consulté ; la planification elle-même n'est toujours pas construite). Les trois premiers points ci-dessus se lisent désormais ainsi : la fiche Google reste utilisée mais **n'est gardée nulle part** (conditions Google Maps Platform, ADR 0108 §4) ; le gérant ou le manager peut **montrer ses propres horaires**, les saisir en repli, **fermer pour aujourd'hui** ou **plusieurs jours** ; l'ordre de priorité est celui de l'amendement de l'ADR 0108 §4, et la page et le serveur appliquent la même règle (`lib/site-orders/hours-source.ts`). Les horaires saisis tiennent en deux services par jour, passage de minuit compris, à l'heure de Bruxelles. « Horaires inconnus » veut dire : ni la fiche ni le restaurant n'en donnent ; le gérant le lit sur « Infos de ma page » et dans une alerte de Nina. **À trancher avant d'ouvrir** : les usages permis de l'API Places à un client de l'Espace économique européen. **Couper la planification** reste à construire avec elle.

### 4. Les garde-fous

Un compte, comme aujourd'hui. **Téléphone obligatoire** pour une heure choisie (le restaurant doit pouvoir joindre le client s'il annule), et **deux commandes planifiées en cours au plus** par compte et par restaurant. Prix et choix sont **figés à l'envoi** ; un plat retiré ensuite se règle par téléphone. Le client change ou annule en appelant : la confirmation et la page montrent le numéro du restaurant.

### 5. En base

- `site_orders.pickup_at` : l'heure demandée (vide = dès que possible).
- `site_orders.kitchen_at` : l'heure de **lancement en cuisine** (retrait moins le délai), figée à l'envoi. Dès que possible = heure d'envoi.
- **Pas de nouvel état** : « planifiée » = reçue dont le lancement est à venir.
- `order_day` devient le **jour de retrait** : le numéro est unique parmi les commandes servies le même jour. Les numéros ne suivent plus l'ordre d'arrivée.
- **Sans la migration, la planification n'existe pas** (ni proposée, ni acceptée). On n'enregistre jamais une commande planifiée comme immédiate.

### 6. Ce qui se compte désormais depuis le retrait ou le lancement

| Sujet | Aujourd'hui | Commande planifiée |
|---|---|---|
| Console | tri par envoi ; terminées gardées 24 h après l'envoi | section « Planifiées » par jour et heure ; passe dans « À préparer » au lancement ; terminées gardées 24 h après la remise ou l'annulation ; aucune commande à venir coupée par la limite de 200 lignes |
| Carillon | à l'arrivée | à l'arrivée : un bandeau et un seul son ; au lancement : le carillon répété, **même si la commande était là à l'ouverture** |
| Prévenir le restaurant | rien | **un e-mail à l'envoi** de chaque commande planifiée, par `dispatch`, journalisé (ADR 0063) |
| Ticket de cuisine (pas encore branché) | à l'enregistrement | **au lancement** : le travail attend en file jusqu'à `kitchen_at` ; jour et heure de retrait **en grand** ; annulée avant = rien ne sort |
| Imprimante hors ligne (à venir) | bloque l'envoi | ne bloque pas l'envoi d'une commande planifiée ; le bandeau rouge part 2 minutes après le lancement sans impression |
| Alerte « attend 10 minutes » | depuis l'envoi | depuis le lancement |
| Alerte « prête depuis 2 heures » | depuis « prête » | depuis la plus tardive : « prête » ou l'heure de retrait |
| Nouvelle alerte | aucune | commande planifiée sur un jour devenu fermé : « appelle le client » |
| Rapport de la semaine | tout depuis l'envoi | une commande compte le **jour de son retrait** ; heures de pointe à l'heure de retrait ; délai « reçue → prête » pour « dès que possible » seul ; en plus, part des planifiées prêtes à l'heure ; nouveaux membres toujours comptés à l'envoi |
| Double compte des points | de 6 h avant l'envoi à 6 h après la remise | de 6 h avant le retrait (heure demandée ou remise, la plus tôt) à 6 h après la remise ; même règle pour le drapeau du ticket (`hasRecentSiteOrder`) |
| Purge du prénom et du téléphone | depuis l'envoi | depuis l'heure de retrait, et la page l'écrit ainsi |
| Secours WhatsApp | message sans heure | le message porte le jour et l'heure demandés ; la page prévient que le restaurant, fermé, ne le lira peut-être qu'à l'ouverture ; rien n'est enregistré |

Sans correction des points, une commande passée deux jours à l'avance serait mise à 0 point par n'importe quel ticket validé entre-temps, pour un autre repas.

### 7. Construit le 2026-11-30 : ce que la décision ne disait pas

- **Activation** : migration `20261130-1500-site-order-planning` (à appliquer à la main). Elle ajoute les réglages **en dernier** : leur présence dit au code que les colonnes, la limite et le crédit des points sont en place. Sans elle, aucune heure n'est proposée ni acceptée (409 `planification_fermee`), et la console, le rapport, la purge et le drapeau des tickets se comportent comme avant.
- **Une colonne de plus** que le §5 : `site_orders.sent_closed` (envoyée restaurant fermé), pour la Trace.
- **Les créneaux** (`lib/site-orders/planning.ts`, la même fonction à la page, au serveur et au retour de connexion) sortent de la **même lecture** que « ouvert ou fermé » : le serveur donne à la page les ouvertures des trois jours, la page en tire les heures au fil du temps. **Aucun appel Places de plus à la visite ni à l'envoi.** S'ajoutent : un envoi avec une heure un jour que le restaurant a fermé (horaires de Google), et la question des jours fériés (une lecture par ouverture de la console, les jours qui précèdent un jour sans réponse).
- **Ce que la règle sait des jours suivants** : avec Google, les horaires « courants » de la fiche couvrent sept jours, exceptions comprises (on demande aussi `currentOpeningHours.specialDays`) ; s'ils manquent, les horaires ordinaires servent, **sans** les exceptions. « Les miens » et le repli ne connaissent que la semaine saisie et les fermetures.
- **Jours fériés** : la règle vise les **heures choisies**. « Dès que possible » suit les horaires en cours, comme avant. Confirment : la réponse du gérant, ou une date que la fiche annonce « exceptionnelle » quand la fiche est la source (ses périodes décident alors). La question est posée à partir de six jours avant (la fenêtre de la fiche) ; sa phrase dit « aucune commande **à l'avance** ».
- **Une heure** est jugée à l'instant près, sans tolérance : choisie à la limite puis envoyée après une longue connexion, elle est refusée (`heure_indisponible`) et la page en propose d'autres. La date et le numéro suivent le jour **du calendrier** à Bruxelles (00 h 30 compte pour le lendemain).
- **Deux planifiées en cours au plus** : reçues ou prêtes dont le retrait date de moins de 24 heures ou est à venir ; gardé aussi par un déclencheur en base.
- **Jour devenu fermé** : vu pour une fermeture saisie et pour les horaires saisis par le restaurant. **Un changement fait sur la fiche Google après la commande n'est pas vu** (la console se relit toutes les trente secondes : on n'y appelle pas Google).
- **Carillon** : une planifiée déjà lancée à l'ouverture de la page sonne (même après un « J'ai vu » d'avant le rechargement), jusqu'à deux heures après son heure.
- **E-mail** : au propriétaire de l'établissement (`site_order_planned`), **sans prénom ni téléphone** du client (une boîte e-mail ne se purge pas). Un échec se compte (`email_planifiee_echec`, `email_planifiee_sans_adresse`) et ne change rien à la commande.
- **Réglages** : écran « Commandes à l'avance » (`/admin/<id>/commandes-du-site/avance`), gérant et manager, les droits de « Infos de ma page » : couper, temps de préparation (5 à 180 minutes, 20 par défaut), jours fériés, fermer un jour. Alertes et cartes visibles de tout siège ; la question des jours fériés réservée au gérant et au manager.
- **Pas encore** : l'impression et le bandeau d'imprimante du §6 ; la limite par créneau et l'annulation par le client sont proposées au §8.

### 8. Amendement du 2026-12-02 : une limite par créneau, et l'annulation par le client

Deux compléments, demandés par le porteur, maquette validée par lui. Construits le 2026-12-02 ; ce qui reste est en fin de section.

**8.1 Limite par créneau**

- Le gérant ou le manager fixe, sur « Commandes à l'avance », **combien de commandes planifiées** il accepte **pour un même quart d'heure de retrait** (`site_page_settings.slot_max`, 1 à 50). **Pas de limite par défaut** (vide) : le point 6 de « Restent ouverts » reste vrai tant que personne ne règle.
- Ce qui compte : les commandes **planifiées** de ce créneau qui ne sont pas annulées (reçue, prête ou retirée). Une commande « dès que possible » ne compte pas : elle n'a pas de créneau. Une annulation, par le client ou le restaurant, **libère la place**.
- **Même règle trois fois** : la page ne montre plus un créneau plein (une ligne dit qu'il y en a, pour ne pas laisser croire à une panne) ; le serveur refuse l'envoi (409 `creneau_complet`, le panier reste, la page propose d'autres heures) ; un **déclencheur en base** le garde pour deux envois au même instant (verrou par restaurant et créneau, comme la limite de deux commandes par compte). Les décomptes viennent d'une lecture de la base, **aucun appel Places de plus**.
- Tous les créneaux pleins : message à part (« Tous les créneaux sont pris »), jamais « fermé ».
- Baisser la limite **ne touche pas** les commandes déjà prises : le créneau est seulement montré plein. La console montre « 2 sur 3 » à côté de l'heure d'un créneau quand une limite est réglée.
- Sans la migration, aucune limite n'est proposée ni appliquée (fail-open, comme la planification).

**8.2 Annulation par le client**

- Un membre **connecté** annule **sa** commande **planifiée** depuis « Mes commandes à venir » (`/commander/<id>/mes-commandes`, lien depuis le bloc « Commander à emporter » et la confirmation), **tant que la commande est « reçue » et que l'heure de lancement en cuisine (`kitchen_at`, « En cuisine à ») n'est pas arrivée**. Passé ce moment, ou si le restaurant l'a déjà passée à « prête » : plus de bouton, la page donne le téléphone du restaurant. Une commande « dès que possible » ne s'annule pas par la page : la cuisine la prépare tout de suite.
- Le compte vient de la session, jamais du corps de la demande ; la commande d'un autre compte répond « introuvable ». Le changement d'état est **atomique** (« reçue » et lancement pas encore arrivé, dans la même requête) : un clic au même instant que « prête » ou que le lancement ne gagne jamais contre la cuisine.
- Confirmation en deux temps sur la page (pas de boîte du navigateur) ; une annulation est définitive.
- En base : `site_orders.cancelled_by` (`client` ou `restaurant`, vide pour l'existant), posé avec `cancelled_at`. **Prénom et téléphone ne bougent pas** : la purge reste celle de l'heure de retrait (ADR 0099 §7) ; le restaurant garde de quoi comprendre ce qui s'est passé.
- **Points : jamais** sur une commande annulée. Déjà vrai (le crédit exige « retirée », et une annulée ne change plus d'état) ; un test et une mesure le gardent.
- La place libérée redonne au client une des deux commandes planifiées en cours (§4) et libère le créneau (§8.1).
- **Console** : alerte « Annulée par le client » (numéro, heure de retrait, plats : ne prépare rien), visible jusqu'à l'heure de retrait ou 12 h, un son, « J'ai vu » comme les autres alertes ; la carte passe en « Annulée par le client » avec l'heure de l'annulation, hors de « À préparer » et de « Planifiées ». Le rapport sépare « annulées par le client » et « annulées par le restaurant » (seules ces dernières disent un problème).
- **Pas d'e-mail au restaurant** (décision proposée, à confirmer par Omar). L'e-mail du §6 existe parce qu'une commande de nuit ne sonne nulle part ; une annulation avant le lancement ne demande aucun geste de la cuisine, qui ne voit plus la commande dans « À préparer », et l'alerte de la console suffit. Un deuxième message par commande ajouterait du bruit sans rien qu'on puisse défaire. Si Omar le veut : même gabarit, sans donnée du client, journalisé par `dispatch`.
- Sans la migration, le bouton n'est pas proposé (la page dit d'appeler).

**Pas encore (volontairement, hors de ce chantier)** : le lien « Mes commandes à venir » depuis la confirmation d'envoi, la ligne « des créneaux sont complets » et le message « Tous les créneaux sont pris » sur la page de commande (ils touchent `components/commander/OrderApp.tsx` ; la réponse de la page porte déjà `full` et `hiddenFull`, il reste à les afficher ; en attendant, un client qui n'a plus de créneau voit la page sans heure à choisir) ; la connexion renvoie à l'accueil, pas à « Mes commandes à venir » (pas de paramètre de retour sur `/login`).

**Trace (ADR 0065)** : part des planifiées annulées par le client (au-delà d'une sur cinq, l'horizon est trop long ou le téléphone suffisait) ; délai entre l'annulation et le lancement (annulations dans les 30 dernières minutes = places perdues) ; refus `creneau_complet` et `cuisine_commencee` ; créneaux qui atteignent la limite ; **points crédités sur une commande annulée = 0** ; comptes qui annulent plus de trois fois en sept jours. Requêtes dans `docs/mesures/suivi-commande-planifiee.sql`.

**Échos** : `lib/site-orders/planning.ts` (`slotDays`, `findSlot`), `service.ts` (`checkPickup`, nouveau motif), `db.ts` (insert, transition), `order.ts` (`RefusalCode`, états), `nina-alerts.ts` et `alert.ts`, `report.ts` (`annulee`), `planning-console.ts` et `PlanningView.tsx`, `SiteOrdersBoard.tsx` (carte), `MemberOrderBlock.tsx` ; le lien depuis la confirmation de `OrderApp.tsx` est à raccorder **hors de ce chantier** (une autre session y travaille) ; les textes « Le client change ou annule en appelant » (§4) ; l'e-mail `site_order_planned` ; ADR 0099 §7 (purge) ; une migration nouvelle, jamais une modification de `20261130-1500`.

## Conséquences

- La planification **ne s'ouvre qu'avec** tout le §6 déjà branché (hors impression) : une commande planifiée avec les règles actuelles donne de fausses alertes, un rapport faux et des points perdus.
- Ordre de construction : horaires et contrôle serveur ; heures, numéro, console, carillon, e-mail ; alertes, rapport, points, purge, WhatsApp. L'impression suit l'ADR 0107.
- Migrations nouvelles (colonnes, réglages, fonction de crédit), idempotentes ; ne jamais rejouer `20260918-0420`.
- Le risque de **commande jamais retirée** augmente : rien n'est payé d'avance.
- La lecture des horaires ajoute des appels à Google Places (coût à mesurer).
- Les préalables d'ouverture ne changent pas : caisse certifiée, conditions sur les données, imprimante ou écran surveillé accepté par écrit.

## Échos à suivre

- Code : `lib/site-orders/` (`order`, `service`, `db`, `cart` pour le panier gardé, `menu`, `alert`, `nina-alerts`, `report`, `report-db`, `points`, `points-db`, `purge`, `purge-db`, `whatsapp`) ; `components/commander/OrderApp.tsx` ; `components/admin/site-orders/` ; `lib/menu-options/tickets.ts` et `lib/printing/paper.ts` (l'heure de retrait est aujourd'hui une petite ligne) ; `lib/audit/places.ts` ; `lib/message-catalog.ts`.
- Base : le déclencheur de la migration `20261123-1000` ; requêtes 11, 12, 16 et 17 de `docs/mesures/suivi-options-menu.sql`.
- Textes : confirmation, aide du téléphone (« facultatif », durée de conservation), conditions.
- Documents : statuts des ADR 0099, 0107, 0108 ; `CONTEXT.md` (« Commande du site », nouveaux termes **Commande planifiée** et **Heure de retrait**, _Avoid_ : précommande, réservation, livraison programmée) ; `CLAUDE.md`.

## Trace (ADR 0065)

- Part des commandes envoyées **restaurant fermé** : sous une sur vingt après un mois, la fonction ne sert pas.
- Planifiées **jamais retirées** : au-delà d'une sur dix, raccourcir l'horizon ou rappeler le client.
- Planifiées encore « reçues » **à l'heure de retrait** : au-delà d'une sur vingt, le restaurant n'est pas prévenu à temps.
- Prêtes à l'heure : sous quatre sur cinq, revoir le délai ou limiter les commandes par créneau.
- Annulées par le restaurant, par raison (horaires faux).
- Refus `heure_indisponible`, `horaires_inconnus`, `ferme`.

Les seuils sont des défauts à recalibrer. Les requêtes partent avec le code : `docs/mesures/suivi-commande-planifiee.sql`, et les requêtes 11, 12 et 17 de `suivi-options-menu.sql`.

## Alternatives rejetées

- **Accepter sans heure quand c'est fermé** (« préparée à l'ouverture ») : le client ne sait pas quand venir, la cuisine reçoit tout d'un coup.
- **Garder toutes les règles sur l'heure d'envoi** et seulement afficher l'heure : fausses alertes, plats préparés trop tôt, points perdus.
- **Imprimer à l'envoi** : un ticket sorti des jours avant se perd.
- **Un état « planifiée » avec une tâche qui le fait avancer** : une panne de la tâche cacherait des commandes ; le calcul à la lecture suffit.
- **Numéro du jour d'envoi** : deux « N° 0001 » possibles le même jour de service.
- **Paiement d'avance contre les absents** : exclu (ADR 0099 §2).

## Restent ouverts

1. ~~Jusqu'à quand ?~~ **Tranché le 2026-11-26** : aujourd'hui et les deux jours suivants.
2. ~~Téléphone et absents.~~ **Tranché le 2026-11-26** : téléphone obligatoire pour une heure choisie, deux commandes planifiées en cours au plus.
3. ~~Jours fériés.~~ **Tranché le 2026-11-26** : fermés tant que le gérant (ou les horaires exceptionnels de la fiche) ne confirme pas l'ouverture.
4. ~~Prévenir le restaurant.~~ **Tranché le 2026-11-26** : e-mail à chaque commande planifiée, puis carillon au lancement. Reste vrai : personne n'est prévenu si l'e-mail n'est pas lu et la console fermée.
5. **Créneaux.** Recommandé : délai de préparation de 20 minutes par défaut, quarts d'heure, dernier retrait 15 minutes avant la fermeture ; à demander à chaque pilote. **Construit ainsi le 2026-11-30**, délai réglable par le restaurant.
6. **Trop de commandes au même créneau.** Recommandé : pas de limite au départ, mesurer. **Construit ainsi le 2026-11-30 ; le §8 ajoute la limite réglable, sans limite par défaut.**
7. **Annulation par le client.** Recommandé : par téléphone au début, bouton plus tard. **Construit ainsi le 2026-11-30 ; le §8 propose le bouton, avant l'heure de lancement seulement.**
8. **Caisse certifiée et conditions** : une commande prise à l'avance change-t-elle la réponse ? À poser au comptable et au juriste avec les questions des ADR 0099 et 0108.
