# World Cup Loyalty — Belchicken

Programme de fidélité communautaire pour Belchicken (Bruxelles). Les clients forment des **équipes** qu'ils créent eux-mêmes (élèves d'une école, salariés d'une entreprise, habitants d'un quartier, chauffeurs de taxi…) et débloquent des récompenses collectives en dépensant directement au restaurant. *(Historique : le programme a d'abord été lancé autour de la Coupe du Monde 2026 — pivot acté par l'ADR 0014.)*

## Language

### Commandes & Achats

**Commande directe** :
Achat effectué en salle ou par téléphone/WhatsApp, directement auprès du restaurant. Seules les commandes directes comptent dans le programme.
_Avoid_ : commande, achat, order — toujours qualifier de "directe" pour distinguer des plateformes.

**Commande via plateforme** :
Achat passé via Uber Eats, Takeaway ou Deliveroo. Ne compte PAS dans le programme. Ne doit jamais apparaître dans la table `orders`.
_Avoid_ : livraison (trop générique — on peut livrer directement).

**Commande du site** *(ADR 0099)* :
Commande passée par un client sur le site de commande d'un établissement (retrait au comptoir, paiement au comptoir dans la première version). C'est le module de Nina : forfait Pro, en pilote, jamais présenté comme disponible pour tous (ADR 0099 §8). Sort sur l'imprimante du restaurant (à venir ; en attendant, le restaurateur la lit dans la console « Commandes du site », ADR 0099 §7). États : reçue, prête, retirée, annulée. **Ne s'écrit jamais dans `orders`** (les tickets du programme) ; **crédite des points au passage à « retirée »**, sans photo de ticket (ADR 0108 §5), et exige un **compte** pour être envoyée (ADR 0108 §2).
_Avoid_ : commande (seule — réservé à la commande directe d'un membre), ticket (c'est la photo de la caisse), order.

**Espace de commande** *(ADR 0108)* :
La page `/commander/<établissement>` d'un restaurant, pour l'app et pour le navigateur : identité du restaurant, carte, panier. **Un compte Boosteats est demandé pour envoyer** (e-mail ou Google), jamais pour regarder. Remplace l'idée de site vitrine (ADR 0088). Une commande retirée crédite des points au membre ; **Nina** s'occupe de tout : création, personnalisation, alertes, rapports (elle propose, le gérant valide). La fiche Google sert en coulisse (identité, horaires par défaut, note) : aucun lien visible n'est décidé, et rien de son contenu n'est gardé. L'accueil montre le restaurant, ouvert ou fermé ; dans l'app, le bloc « Commander à emporter » n'apparaît que si l'espace est ouvert. Le panier est gardé dans le navigateur pour deux heures.
_Avoid_ : site vitrine, site internet (réservés à l'ancien ADR 0088), commande anonyme.

**Commande planifiée** *(ADR 0109)* :
Commande du site dont le client choisit l'heure de retrait, même restaurant fermé (aujourd'hui ou les deux jours suivants). Pas de nouvel état : « planifiée » = reçue dont le lancement en cuisine est à venir. Téléphone obligatoire, deux en cours au plus par compte et restaurant, prix figés à l'envoi, changement ou annulation par téléphone. Son numéro est celui du jour de retrait. Le restaurant reçoit un e-mail à l'envoi ; la console sonne une fois à l'arrivée, puis au lancement. Sans la migration `20261130-1500`, elle n'existe pas.
_Avoid_ : précommande, réservation, livraison programmée.

**Heure de retrait** *(ADR 0109)* :
L'heure demandée par le client (`site_orders.pickup_at`). Une demande : la page ne dit pas que le restaurant l'a lue ni acceptée. Tout ce qui compte « quand la commande est servie » part d'elle (numéro, rapport, purge, double compte des points).
_Avoid_ : heure de livraison, créneau garanti.

**Lancement en cuisine** *(ADR 0109)* :
Retrait moins le temps de préparation, figé à l'envoi (`site_orders.kitchen_at`). La commande monte alors dans « À préparer » et les délais d'alerte partent de là.
_Avoid_ : heure d'envoi (autre chose pour une planifiée), heure d'impression (rien n'imprime).

**Créneau de retrait** *(ADR 0109)* :
Un quart d'heure proposé : après l'ouverture (ou maintenant) plus la préparation, jusqu'à 15 minutes avant la fermeture. Calculé à l'instant à partir des mêmes horaires que « ouvert ou fermé » ; aucune limite par créneau.
_Avoid_ : réservation, place disponible.

**Jour à confirmer** *(ADR 0109 §3)* :
Jour férié belge, 24 ou 31 décembre : aucun créneau tant que le gérant n'a pas répondu « Ouvert » (« ouvres-tu ? ») ou que la fiche n'annonce pas d'horaires exceptionnels ouverts. Ne touche pas « dès que possible ».
_Avoid_ : jour férié fermé (il n'est pas fermé d'office pour « dès que possible »).

**Offre de la page de commande** *(ADR 0110)* :
Offre écrite par le gérant ou le manager, publiée après « Oui, publier » avec « Mon équipe est prévenue », montrée sur la page de commande les seuls jours où elle vaut (3 en même temps au plus, 31 jours au plus). Elle ne change aucun prix : la remise se fait au comptoir. Publiée, elle ne se modifie plus : on l'arrête (tout siège, avec un motif) et on la reprend. La commande garde les offres affichées à l'envoi et y a droit même si l'offre s'arrête ensuite (`site_offers`, `site_offer_events`).
_Avoid_ : coupon, cadeau, bon, code promo, remise appliquée.

**Article de blog** *(ADR 0111, 0112)* :
Texte publié par le restaurant dans son espace de commande (`restaurant_posts`), non indexé par Google. Écrit à la main, il n'est jamais public sans « Oui, publier » d'un gérant ou d'un manager ; seul l'**article automatique** fait exception. Le client lit « Nos articles ». États : brouillon, en ligne, retiré, masqué par Boosteats (la plateforme masque, ne publie jamais). Brouillon et version publiée sont séparés ; un bloc « plat » lit le nom et le prix sur la carte, et disparaît si le plat est retiré.
_Avoid_ : « article » seul (réservé à une ligne de la carte), annonce (c'est un envoi), idée.

**Article automatique** *(ADR 0112)* :
Article de blog composé de phrases préparées à partir d'une occasion, que le restaurant a accepté de voir paraître sans accord un par un : prévenu la veille à 17 h par un message qui doit être délivré, publié à 10 h s'il ne dit rien, retiré tout seul après l'occasion. Jamais pour un moment où la page refuserait la commande (fermé, horaires inconnus). L'article d'une promo suit son offre : retiré dès qu'elle s'arrête, caché les jours où elle ne vaut pas et dès qu'elle est finie. Un titre que le contrôle refuse est signalé à la saisie de l'offre. Le restaurant en répond ; Boosteats le compose et le publie.
_Avoid_ : article de Nina, article IA (aucune IA ne l'écrit), campagne, annonce.

**Occasion** *(ADR 0112)* :
Fait daté qui peut donner un article automatique : événement près du restaurant, match, météo (pluie ou soleil annoncés pour le lendemain, d'après MET Norway), promo (une par offre publiée) (`restaurant_post_occasions`). États : prévue, prévenu, publiée, refusée (quelqu'un a dit non), écartée (une règle ou une vérification l'a empêchée, raison gardée).
_Avoid_ : événement (un seul des quatre types), idée (écran « Idées »), opportunité.

**Secours WhatsApp** *(ADR 0107 §10)* :
Quand une commande du site ne peut pas être prise (panne, pas de réseau, plus tard imprimante hors ligne), le client **garde son panier** et le restaurateur reçoit sa commande par un **message WhatsApp ordinaire** que le client envoie lui-même (bouton « Envoyer ma commande via WhatsApp », lien `wa.me`, sans l'API WhatsApp Business). **Rien n'est enregistré** dans ce cas : pas de numéro de commande, donc aucun doublon avec l'imprimante. Ne s'ouvre jamais pour une erreur que le client corrige (prénom, choix) ni pour la limite par adresse. Les deux coches bleues de WhatsApp dépendent du téléphone du restaurateur : elles disent « ouvert », pas « en préparation ».
_Avoid_ : envoi automatique (c'est le client qui appuie sur « Envoyer »), commande WhatsApp (ce n'est pas une commande du site).

**Numéro WhatsApp de commande** *(ADR 0107 §10)* :
Le numéro que le restaurateur choisit pour recevoir les messages du secours (`site_order_settings.whatsapp`, chiffres seuls, indicatif compris). Distinct du téléphone de la fiche Google (`restaurants.phone`, parfois un fixe). **Montré aux clients** quand le secours s'ouvre : le restaurateur le sait (texte du réglage).
_Avoid_ : téléphone du restaurant.

**Horaires de la page de commande** *(ADR 0109 §3, amendé le 2026-11-26)* :
Ce qui dit « ouvert » ou « fermé » sur l'espace de commande. Dans l'ordre : une fermeture saisie ; les horaires du restaurant s'il a choisi « Les miens » ; ceux de Google ; les siens si Google ne donne rien ; sinon « Horaires non vérifiés » et aucune commande. Une fiche qui dit « fermé » n'est pas un silence. La fiche n'est jamais modifiée.
_Avoid_ : horaires synchronisés, importés ; horaires de la fiche (quand ce sont les siens).

**Fermeture saisie** *(ADR 0109 §3)* :
« Fermer pour aujourd'hui » ou un jour spécial (un jour ou plusieurs). Court de 5 h à 5 h et passe avant toute source d'horaires. Une commande planifiée tombée sur une fermeture déclenche l'alerte « appelle le client ».
_Avoid_ : fermeture Google, jour à confirmer (autre chose).

**Infos de ma page** *(ADR 0108 §4)* :
Écran du gérant et du manager : ce que les clients voient quand ils commandent, avec la source de chaque information (« Google » ou « Toi »).
_Avoid_ : « Mon établissement » (autre page), fiche Google.

**Ce que tu proposes** *(ADR 0108 §4)* :
Terrasse, manger sur place, écran pour les matchs, cochés par le restaurant. Pas montré sur la page de commande ; un article automatique n'en parle que si c'est coché.
_Avoid_ : équipements, services.

**Vente caisse** *(ADR 0027)* :
Encaissement enregistré par le système de caisse du restaurateur (membre ou non), importé par CSV/Excel à part de `orders`. **Jamais affichée ligne à ligne** (le resto a le détail dans sa caisse) — c'est la matière brute du **forecast de CA total**. Ce qui EST montré, c'est la prévision qui en découle, réservée à l'**admin/restaurateur** (jamais côté client/membre — c'est la vue admin, qui a toujours le droit aux euros ; l'ADR 0007 ne vise que le membre). Table `restaurant_sales`, **service-role only**. Une **commande directe** est une vente caisse qui a *en plus* été scannée par un membre. Le rapport est **déposé tel quel** (2026-08-22) : colonnes devinées par en-têtes + contenu (`guessMappingSmart`), **granularité détectée** (`detectGranularity` : jour / semaine / mois) — détail journalier → prévision 7 jours ; totaux hebdo/mensuels → **lecture de tendance** (moyenne récente, dernière période, direction), jamais de prévision jour par jour inventée.
_Avoid_ : vente (seul — ambigu), CA / chiffre d'affaires **côté client** (interdit ADR 0007 ; autorisé côté admin), commande (réservé aux commandes directes des membres).

**CA du jour** *(ADR 0078)* :
Chiffre d'affaires d'une journée, TVA comprise, **demandé au restaurant** (le gérant ou le propriétaire qui fait la caisse) au lieu d'être lu dans sa caisse — à l'origine sans connexion (ADR 0078). **Depuis l'ADR 0103 (proposé, 2026-11-14)** : Belpeople (portail du franchiseur Belchicken) expose une **API de données** et sa lecture devient possible, en lecture seule, pour le seul CA d'un restaurant (mot de passe dans Vault, accord du siège), pilote Kraainem. **Amendé le 2026-11-14** : pour un établissement connecté à Belpeople, **Belpeople remplace la saisie** — le cron de nuit écrit le CA TTC de chaque jour rempli comme CA du jour (`source = 'belpeople'`, issue « historique », commandes = tickets, et la vente caisse qui va avec) ; plus de rappel, plus de tâche « À faire », plus d'idée de Chloé ; un jour encore vide chez Belpeople n'est jamais un 0 € (Belpeople a quelques jours de retard). En test manuel d'abord (WhatsApp à 10 h, relance à 15 h, objectif 10 réponses sur 14 jours ouverts), noté par un super-admin dans `/platform/ca` (hors menu). Table `daily_revenue_entries` (un jour par établissement, avec l'issue : répondu, après relance, de lui-même — envoyé sans demande à la fermeture de caisse —, pas de réponse, fermé, historique) ; chaque jour avec montant est aussi une **vente caisse** (`restaurant_sales`, sans heure) lue par la prévision. Un jour fermé ou sans réponse n'a **jamais** de vente à 0 €. **Depuis l'ADR 0087** : le restaurateur le saisit lui-même dans la console (`/admin/[id]/ca/[jour]`, hors menu, atteinte par les rappels et « À faire »), en **deux blocs** — **caisse** (carte, cash, commandes internet sans commission) et **plateformes** (Uber Eats, Deliveroo, Takeaway), chacun avec son sous-total ; le **total se calcule**, jamais tapé (amendé le 2026-10-29) —, nombre de commandes facultatif ; rappels le soir après la fermeture (fiche Google, 23 h 30 par défaut) puis 10 h, 15 h, 18 h, et le dimanche 15 h pour les jours manquants, arrêtés dès la saisie. _Avoid_ : « CA saisi automatiquement », « connexion caisse » (on ne fait qu'enregistrer une **demande** de connexion).
_Avoid_ : « connexion à la caisse » (on demande le chiffre), « ventes du jour » (ambigu avec les ventes par plat).

**Connexion caisse (HubRise)** *(ADR 0102)* :
Lecture seule des commandes d'un point de vente via **HubRise** (concentrateur où caisse et plateformes de livraison déposent leurs commandes), autorisée par OAuth (portée `location[orders.read]`, jeton dans Supabase Vault, jamais d'identifiant de portail). Tables `pos_connections` et `pos_orders` (sans donnée client). **Ne remplace pas le CA du jour** tant que l'écart n'est pas mesuré : d'abord affiché à côté dans `/platform/ca`, puis pré-remplit un canal après 14 jours à ≤ 2 % d'écart ; le total sans saisie n'arrive que si la caisse elle-même est sur HubRise. Pilote : Kraainem, Uber Eats seul.
_Avoid_ : « CA automatique » tant que seule une plateforme est branchée (c'est la ligne Uber Eats, pas le CA du jour).

**Caisse déclarée** *(ADR 0102 §6)* :
Réponse du restaurateur à « Quelle caisse utilisez-vous ? » (inscription, étape des tickets ; ou en visite), gardée telle que tapée dans `restaurants.pos_system` (« Je ne sais pas » compris, NULL = pas demandée). Sert à mesurer quelles caisses ont nos restaurants avant de construire une connexion. _Avoid_ : « caisse compatible » tant que personne n'a vérifié le catalogue HubRise.

**Prévision (forecast)** *(ADR 0027)* :
Estimation du **CA total** à venir de l'établissement, calculée **uniquement sur les ventes caisse** (jamais les commandes scannées). Réservée à l'**admin/restaurateur** — jamais côté membre (l'ADR 0007 ne vise que le membre). Toujours exprimée en **fourchette + niveau de confiance**, avec un **plancher** en dessous duquel elle ne s'affiche pas (« pas assez de données »). Moteur déterministe et explicable (facteurs visibles).
_Avoid_ : prédiction (trop absolu — c'est une aide à la décision, pas une garantie), CA / chiffre d'affaires **côté client** (interdit ADR 0007).

**Plan** *(ADR 0029)* :
Niveau d'abonnement du **restaurateur** — jamais du membre (le membre ne paie jamais, expérience identique quel que soit le plan). Trois plans (prix HTVA par établissement, ADR 0070) : **Gratuit** (programme membre complet + jusqu'à **500 tickets lus par mois** + parrainage + broadcast manuel + baromètre de base — le moteur qui génère la donnée et verrouille les membres), **Croissance** (**299 €/mois + 5 %** des commandes passées sur le **site de commande** à la marque du resto ; origine de chaque commande ; **Analytique établissement**), **Pro** (**500 €/mois, sans commission**, 3 mois minimum : Croissance + site sur le domaine du resto + **référencement Google** + rapport mensuel + **Repères secteur**). Jamais de points contre un avis Google (ADR 0070 §5). Les fonctions payantes se débloquent *data-ready* ou à la 1ʳᵉ utilisation, 30 j d'essai, puis **paywall doux** (valeur visible mais verrouillée).
_Avoid_ : freemium (jargon — on dit « plan ») ; abonnement du client (le client payant EST le restaurateur).

**Analytique établissement** *(ADR 0029)* :
Les fonctions payantes qui tournent sur les données **propres** du resto (forecast, ventes par plat, opportunités, broadcasts programmés, baromètre avancé) — le contenu du plan Croissance. À distinguer des **Repères secteur**.

**Site de référencement** *(ADR 0088)* :
Site public d'un établissement en plan **Pro**, sur `<établissement>.boosteats.be`, **généré depuis la base** (identité, carte, prix de vente, photos, horaires) pour être trouvé sur Google : accueil, une page par plat phare (vraie photo et description validée), données structurées, plan du site. Le bouton « Commander » ouvre la commande que le restaurant utilise déjà — **jamais de paiement chez nous** ; la commande du site (retrait et paiement au comptoir) est un module à part, celui de Nina, fermé et en pilote (ADR 0099 §8, qui amende l'ADR 0074 §4 et l'ADR 0088 §3). Va avec la fiche Google gérée (ADR 0082) et le **rapport mensuel** (place sur Google Maps mesurée sur une grille par DataForSEO, actions venues de Google).
_Avoid_ : SEO (côté restaurateur, on dit « référencement »), « grâce à nous ».

**Repères secteur** *(ADR 0029)* :
Agrégats **anonymisés** de la donnée de **tous** les restos (Gratuit inclus contribue), consultables uniquement en plan **Pro** — « la médiane de ton secteur fait +18 % le jeudi ». Jamais de chiffres bruts identifiables ; **seuil plancher** (≥ N restos) anti-ré-identification (esprit ADR 0016) ; contribution actée en CGU.
_Avoid_ : benchmark (anglicisme — « repères secteur ») ; données concurrents (ce ne sont jamais des chiffres identifiables d'un resto).

**Ticket de caisse** :
Photo du reçu papier soumise par le membre comme preuve de sa commande directe. Stockée dans Supabase Storage bucket `receipts`, **conservée 30 jours puis effacée** (ADR 0036) — la commande, elle, reste. Obligatoire pour toute soumission de commande.
_Avoid_ : reçu, preuve, justificatif.

**Atterrissage** *(ADR 0037)* :
Arrivée sur la page publique d'un établissement (`/r/[id]`), comptée côté serveur dans `qr_landings` par jour, provenance (`qr_code` = QR imprimé, `direct` = lien partagé ou saisie) et visiteur (`anonyme` / `membre`). Premier étage de l'**entonnoir** — atterrissage → inscription → scan → commande — visible sur `/platform/scans`. Compte des **chargements de page**, pas des personnes : dédupliquer exigerait un cookie, donc du consentement, donc l'angle mort qu'on cherchait à sortir.
_Avoid_ : visite, visiteur unique, session (rien n'est identifié) ; « scan du QR » (le QR n'est pas mesurable, seule l'arrivée l'est).

**Taux cadeaux** *(ADR 0068)* :
La part des encaissements du programme qu'un établissement rend en cadeaux — **4 à 12 %**, réglée par son gérant (console, page « Taux cadeaux »), 8 % par défaut. Elle pilote TOUT : prix du catalogue en points, plafond mensuel (ADR 0012), couverture des cadeaux d'équipe (ADR 0017), plafonds de paliers, cadeau 4 jetons, anniversaire. Se lit toujours via `getRestaurantBudgetPct`. Baisser le taux RENCHÉRIT les cadeaux : les soldes des clients sont ajustés dans la même transaction (`set_reward_pct`) pour que personne ne perde. Montré au restaurateur en **vitesse** (« Beef Menu : 6 tickets ») et en **coût** (« au plus 49 € ce mois-ci ») — jamais en promesse d'acquisition.
_Avoid_ : « remise » ou « pourcentage de réduction » (le client ne voit jamais d'euros), promettre un gain de clients.

**Taille d'un plat** *(ADR 0067)* :
Le nombre de pièces d'un article de la carte — « Nugget (4) », « Churros (6) ». La caisse l'écrit autrement (« Nuggets (4PC.) », « 3pc Mozzarella Sticks ») : `lib/menu-quantity.ts` sépare le **plat** (casse, accents, espaces et pluriel ignorés) de sa **taille** (exacte) avant toute comparaison. Une taille absente de la carte n'est **jamais suggérée** au restaurateur : c'est **n fois l'unité** (ligne rattachée à l'article « (1) » du même plat, quantité multipliée, prix ramené à l'unité). Côté client, la taille se lit devant : « **6 Churros** » (`displayItemName`, affichage seulement — la carte du restaurateur et l'historique des cadeaux gardent leurs libellés).
_Avoid_ : « variante » (ambigu avec les options), renommer les articles en base pour l'affichage.

**Carte d'identité du ticket** *(ADR 0066)* :
Ce qui identifie une commande sur un ticket, au-delà du numéro : date imprimée, **heure de commande** (lue dans 85–90 % des cas), canal (« Self-order kiosk »…), numéro de séquence du jour, sous-total, remise, moyen de paiement, articles et prix. Relevée par la découverte à l'onboarding (`restaurant_receipt_config.receipt_profile`) et conservée à chaque lecture (`receipt_scans`). Sert à juger une lecture (contrôles nommés `ocr_checks` : heure lue, articles reconnus au menu, somme ≈ total, date du numéro = date imprimée) et à reconnaître deux photos du même ticket. **Jamais de donnée bancaire** (ADR 0025). Phase 1 : mesuré, ne refuse rien.
_Avoid_ : « empreinte » (réservé à l'ADR 0052), utiliser le numéro du jour seul comme identifiant.

**Scan** *(ADR 0036)* :
Un passage d'image dans Claude Vision, qu'il aboutisse ou non à une commande. Table `receipt_scans` : l'image, la lecture du modèle, et ce qu'elle est devenue (`parsed` = jamais soumis, `header_rejected` = ticket non reconnu, `submitted` = devenue commande). **Lecture** *(ADR 0072)* : Sonnet lit la photo ; si le total ou la clé manque, Fable la relit et comble les trous — sans jamais réécrire une valeur déjà lue (`ocr_trace` garde qui a lu, combien de temps, ce qui a été comblé). C'est l'unité de mesure du coût OCR (ADR 0029 §6) et la matière de `/platform/scans`, où l'on compare image ↔ lecture ↔ encodage. **Terme interne/plateforme uniquement** : depuis le 2026-09-07, le mot « scanner » (et l'icône viseur) est BANNI des surfaces client pour l'action ticket — voir **Photo du ticket**.
_Avoid_ : upload (le scan existe même sans soumission) ; « scanner » côté client pour l'action ticket.

**Photo du ticket** *(2026-09-07)* :
Le geste client central : **prendre son ticket de caisse en photo** (« Prends ton ticket en photo », « Photographier un autre ticket », icône appareil photo lucide `Camera`). « Scanner » décrivait le geste QR — le téléphone qui plane, la lecture instantanée — et créait une attente fausse (clients qui « scannaient » leur ticket de loin, photos illisibles). Le mot « scanner » reste juste pour le **QR code** (« Scanne le code ») et pour les surfaces plateforme/restaurateur (« tickets scannés », `/platform/scans`).
Tout bouton ticket ouvre **directement la caméra** (ADR 0057) ; la croix ramène à l'écran d'avant. Une photo **incomplète** (total ou clé illisible, année de la clé réparée) se **reprend** : le message dit quoi recadrer — jamais de saisie à la main (ADR 0058). La photo se prend **dans l'app** (vue caméra plein écran, cadre total + clé de commande — ADR 0056) ; l'appareil photo du téléphone et la galerie restent le repli. Tout message (photo refusée, erreur d'envoi, doublon) s'affiche **en haut de l'écran**, jamais sous la ligne de flottaison.
_Avoid_ : scanner / scan (côté client, action ticket) ; icône viseur lucide `Scan` sur une surface client ; un message d'erreur qu'il faut scroller pour voir.

**Envoi automatique du ticket** *(ADR 0055)* :
Après la photo, un ticket **bien lu** (montant accepté, numéro lu, année non réparée, pas de doublon) part tout seul : « Vérification en cours... » puis le résultat, sans tap. **Aucun récap, aucune saisie** (ADR 0058) : le montant et le numéro ne se modifient pas ; le serveur relit la photo et n'utilise que sa propre lecture. Une lecture incomplète (total ou numéro absent, année du numéro réparée) se reprend en photo. La confirmation « commande passée directement au restaurant, pas via une plateforme » accompagne la photo (« En prenant la photo, tu confirmes… »). La photo reste sur l'appareil jusqu'à la réponse du serveur, visiteur comme membre.
_Avoid_ : toute saisie ou correction du montant ou du numéro par le membre (ADR 0058) ; un bouton d'envoi qu'il faut scroller pour atteindre ; traiter la photo prise comme la fin du parcours (rien n'est gagné tant que le serveur n'a pas le ticket).

**Doublon** :
Tentative de soumettre deux fois la même commande. Détecté d'abord via le **Bestelnummer** (`order_number` en base, ex. `2026-06-01/258/03993`) — identifiant de commande imprimé par la borne sur chaque ticket client, de la forme `AAAA-MM-JJ/code/0NNNN` (ex. `2026-09-20/223/01645`) : le **code d'établissement** du milieu est celui du restaurant (223 Kraainem, 258 Houba — ADR 0073), le dernier groupe est un nombre libre précédé d'un 0 (3 à 5 caractères), pas un compteur. Depuis l'**ADR 0052**, le numéro n'est plus le seul verrou : une **empreinte de contenu** (resto + montant + lignes triées), l'heure à ±2 min et un hachage de la photo rattrapent le même ticket relu avec un chiffre d'écart ; un cas ambigu part en file « Doublons » de la console, et **deux membres différents ne sont jamais rejetés automatiquement**. Message membre unique : « Ce ticket a déjà été utilisé. » Remplace l'ancien `DATE_HH:MM_MONTANT` qui permettait des collisions.
_Avoid_ : fraude (le doublon peut être accidentel).

**Validation automatique** :
Les commandes sont validées automatiquement côté serveur si : (1) l'OCR confirme que le montant est lisible sur la photo du ticket, (2) le Bestelnummer (`order_number`) est absent de la base, (3) le montant est dans la plage normale (€8–€200). Un délai artificiel de 3–5 secondes est affiché côté client pour entretenir la perception d'une vérification humaine — effet dissuasif contre la fraude sans charge opérationnelle. Les cas suspects (montant > €200, confiance OCR < 70%, 3+ commandes le même jour par le même membre) sont mis en file d'attente admin pour revue manuelle.
_Avoid_ : vérification automatique, validation instantanée (ne jamais révéler le mécanisme au client).

**WhatsApp** :
Utilisé pour deux usages distincts — jamais pour la soumission de tickets (le scan direct dans l'app est plus simple et plus rapide).

1. **Partage de lien de parrainage** : schéma universel `wa.me/?text=...` qui ouvre WhatsApp nativement avec le message pré-rempli. Aucun appel API, coût zéro.
2. **Notifications proactives** : API Meta WhatsApp Business directe (sans Twilio) pour les notifications d'incitation à commander (ADR 0009). Implémentation via `fetch` natif vers `graph.facebook.com/v19.0/`.

Variables d'env par déploiement : `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TOKEN`.
_Avoid_ : bot WhatsApp (pas de bot de soumission), Twilio (non utilisé), chatbot.

---

### Score & Récompenses

**Mes points** *(ADR 0061)* :
Solde personnel du membre, tenu par le registre `point_transactions` (jamais de colonne solde, corrections en `admin_adjust`). Chaque ticket validé rapporte **10 points par euro** (raison `order_points`, crédité par le déclencheur `on_order_validated_points`), utilisables **4 h après** le ticket. Se dépensent au **catalogue « Mes points »** contre l'article de son choix. Jamais convertibles en euros, jamais affichés en euros (ADR 0007).
_Avoid_ : réserve, cagnotte, crédit, épargne.

**Points d'équipe** :
Unité d'affichage du score communautaire côté client : somme des **points courbés** des tickets validés de l'équipe (ADR 0028) — jamais en euros, jamais en relation avec le CA restaurant. Exemple : « 4 750 points d'équipe ». Ne s'échangent pas : ils font franchir les paliers d'équipe.
_Avoid_ : euros pour le score communautaire, chiffre d'affaires, « points » seul quand il y a ambiguïté avec « Mes points ».

**Score communautaire** :
Valeur numérique d'une équipe = somme des points courbés de ses commandes validées (`points_for_order`, ADR 0028 — plus `membres × euros`). Détermine quels paliers d'équipe sont franchis. Jamais calculé sur les commandes en attente. Affiché en points d'équipe côté client.
_Avoid_ : score d'équipe, classement.

**Double verrou** :
Condition nécessaire et suffisante pour débloquer les paliers collectifs et le bonus communautaire : (1) le score communautaire dépasse le seuil du palier ET (2) le seuil CA du restaurant est atteint. Les deux conditions doivent être vraies simultanément. Entièrement invisible côté client — un palier non satisfait s'affiche simplement comme verrouillé sans explication du pourquoi.
_Avoid_ : conditions de déblocage (trop vague).

**Couverture communautaire** :
Troisième verrou (ADR 0017), qui s'ajoute au double verrou pour les cadeaux d'équipe : `membres × coût du cadeau ≤ dépense cumulée de l'équipe × budget cadeaux (8 %)`. Vérifiée au moment d'offrir le cadeau (taille d'équipe variable). Un palier franchi mais pas encore couvert **attend** : il est offert dès que l'équipe a assez dépensé, jamais perdu (ADR 0061 §7). Comme le double verrou, entièrement invisible côté client (ADR 0007).
_Avoid_ : verrou budgétaire (réservé au plafond mensuel ADR 0012), seuil dynamique.

**Plafond de palier** :
Coût réel maximal du cadeau d'un palier solo : `seuil du palier × budget cadeaux (8 %)` (ADR 0017). Enforcé au moment de l'enregistrement des paliers — une assignation au-dessus du plafond est rejetée. Les paliers solo eux-mêmes sont dimensionnés par établissement à partir du panier moyen.
_Avoid_ : plafond budget (réservé au plafond mensuel ADR 0012).

**Palier d'équipe** *(ADR 0061 §7)* :
Seuil en points d'équipe associé à un article choisi par le restaurateur (écran Menu, `reward_tiers` layer `community`). Quand l'équipe le **franchit**, **chaque membre** reçoit ce cadeau **une fois** (`team_tier_awards`), si le double verrou, le budget du mois (ADR 0012) et la couverture communautaire le permettent. Une promotion financée parce que l'argent est déjà rentré, qui fait découvrir la carte.
_Avoid_ : niveau, bonus communautaire (ancien cadeau ajouté à chaque ticket), récompense d'avancement.

**Cadeau d'équipe** *(ADR 0061 §7)* :
Le cadeau offert à chaque membre au franchissement d'un palier d'équipe : `pending_rewards.source = 'team'`, ouvert tout de suite, récupérable **7 jours**, annoncé par message. Il attend **à côté** du cadeau personnel (l'index un-seul-actif ne porte que sur les cadeaux personnels) ; rien à rendre s'il expire.
_Avoid_ : bonus communautaire, cadeau de ticket.

**Cadeau d'accueil** *(ADR 0061 §4)* :
Le seul cadeau encore imposé par un ticket : offert au **premier ticket validé** d'un membre dans l'établissement, en plus de ses points. C'est le premier palier de la grille solo (`welcomeReward`) ; les autres paliers solo ne servent plus.
_Avoid_ : palier solo, cadeau de base.

**Catalogue « Mes points »** *(ADR 0061 §3)* :
Les articles que le membre peut choisir avec ses points (`/r/[id]/points`) : actifs, « au catalogue » (`reward_eligible`), prix de revient connu. Prix en points **calculé**, jamais saisi : `arrondi au 5 supérieur (coût ÷ taux du catalogue × 10)` (`catalog_price_points`) ; taux cadeaux par établissement (`restaurant_reward_settings.budget_pct`, qui pilote aussi plafond mensuel, paliers, jetons et cadeaux d'équipe), 8 % par défaut, **4 % à Kraainem** depuis le 2026-09-19 (cadeaux deux fois plus chers en points). Choisir crée un cadeau personnel (`source = 'catalog'`, 48 h) ; s'il expire, ses points sont **rendus** (`refund_catalog_reward`). Jamais de prix de revient côté membre.
_Avoid_ : boutique, gros cadeaux (ancienne réserve).

**Palier solo** *(historique — ADR 0006, remplacé par l'ADR 0061)* :
Ancienne couche 1 : un cadeau promis à chaque ticket selon son montant. Depuis le 2026-09-18, seul le premier palier de la grille sert, comme cadeau d'accueil.
_Avoid_ : l'utiliser pour parler d'un cadeau actuel.

**Bonus communautaire / récompense d'avancement** *(historique — ADR 0006/0014, remplacés par l'ADR 0061 §7)* :
Anciennes couches 2 et 3 : un article ajouté au cadeau de chaque ticket selon le score de l'équipe, et des paliers sur la dépense cumulée (`team_tiers`, plus lus). Remplacés par les cadeaux d'équipe. Les colonnes `community_item` / `advancement_item` de `pending_rewards` restent pour l'historique ; un cadeau d'équipe porte son article dans `community_item`.

**Récompense en attente** :
Une ligne `pending_rewards` au statut `available` : cadeau d'accueil (`order`), cadeau choisi au catalogue (`catalog`), anniversaire (`birthday`) ou cadeau d'équipe (`team`). **Un seul cadeau personnel actif** à la fois (ADR 0011) ; un cadeau d'équipe peut attendre à côté. Fenêtres (`lib/reward-window.ts`) : cadeau de ticket ouvert 4 h après le ticket puis 48 h ; catalogue et anniversaire 48 h tout de suite ; équipe 7 jours. Récupéré via coupon actif au comptoir (le coupon vise un cadeau précis).
_Avoid_ : crédit, cagnotte, reward (anglicisme).

**Coupon de récupération** :
Jeton à durée de vie de **10 minutes** généré quand le membre active "Récupérer mon cadeau" au restaurant. Affiché sur `/coupon/[token]` avec un countdown animé et une horloge live (mise à jour chaque seconde) — anti-capture d'écran : le cashier vérifie que l'heure affichée correspond à sa montre et que le timer tourne. Contient le nom du membre (vérification identité), les items à remettre, et expire côté serveur (pas seulement côté client). Invalidé immédiatement après validation cashier. Commande minimum **€10** sur la visite de récupération (règle opérationnelle, vérifiée par le cashier). Voir ADR 0011.
_Avoid_ : QR code (non utilisé), voucher, bon de réduction.

**Récupération** :
Action du cashier qui valide le coupon de récupération depuis `/admin/coupon/[token]` → bouton "Cadeau remis" → `redeemed_at = NOW()`, `pending_rewards.status = 'redeemed'`. Idempotente (double-tap ignoré). Débloque la génération d'une nouvelle récompense à la prochaine commande du membre.
_Avoid_ : remboursement, échange, validation (terme réservé à la validation des commandes).

**Réserve** *(historique — ADR 0021/0060, remplacée par « Mes points », ADR 0061)* :
Ancien solde alimenté par « Mettre de côté » (cadeau `banked`, points courbés) et échangé contre des gros cadeaux `saver`. Retirée le 2026-09-18 : les soldes ont été convertis en « Mes points », `/r/[id]/reserve` redirige vers `/points`. Les lignes `banked` et les raisons `bank_reward` restent lisibles dans l'historique.
_Avoid_ : le mot dans un texte membre actuel.

**Micro-récompense** :
Action sociale unique récompensée par un jeton : avis Google, abonnement Instagram, abonnement TikTok, abonnement Facebook. Non soumise au double verrou. Une seule fois par type par membre. Maximum 4 jetons sociaux par membre. **Validée automatiquement 4 h après la demande** si le restaurateur ne l'a pas refusée (décision du porteur, 2026-09-18 — la vérification réelle est quasi impossible) ; le client voit « vérification en cours » (`lib/micro-rewards-auto.ts`, passage horaire).
_Avoid_ : petite récompense, bonus, action marketing.

**Parrainage** :
Mécanique distincte des micro-récompenses. Le membre partage un **lien d'invitation unique** (`/join?ref=CODE`) via WhatsApp (`wa.me/?text=...` — gratuit, natif, pas d'API). Le jeton est comptabilisé uniquement quand l'ami **complète son inscription** via ce lien — pas au moment du partage. Un ami ne peut être attribué qu'à un seul parrain (premier lien utilisé). 5 inscriptions validées via le lien = 1 jeton parrainage. Illimité — le membre peut accumuler plusieurs jetons en atteignant des multiples de 5. Ne compte pas dans les 4 jetons sociaux.

Tables : `referral_links` (code unique par membre, compteurs clicks/conversions) + `referrals` (une ligne par ami inscrit, `referee_id UNIQUE` pour éviter le double comptage).
_Avoid_ : référence, invitation par email, micro-récompense (c'est une catégorie séparée).

**Jeton** :
Unité de valeur gagnée via les micro-récompenses sociales (1 par action) ou les parrainages (1 par tranche de 5 validés). 4 jetons = 1 cadeau à récupérer au comptoir : un article du catalogue de l'établissement (`restaurants.jetons_gift_menu_item_id`, ADR 0017), plafonné à `panier moyen × budget cadeaux` car aucune commande n'est en face — fallback hérité « 12 Churros » tant que rien n'est configuré. Calculé à l'affichage uniquement à partir des claims validés — non stocké en base. Les jetons s'accumulent : 8 jetons = 2 cadeaux, etc. Côté membre, seul le nom de l'article est affiché.
_Avoid_ : point, crédit, token (anglicisme).

**Membre actif** :
Membre ayant au moins une commande directe validée par le système. Seuls les membres actifs peuvent recevoir les cadeaux des paliers et les récompenses d'avancement.
_Avoid_ : membre vérifié, membre validé.

**Seuil CA restaurant** :
Condition de croissance que le restaurant doit atteindre avant que les paliers collectifs et les bonus communautaires puissent se débloquer. Basé sur la **croissance** vs la moyenne des 4 semaines précédentes (`baseline × (1 + GROWTH_TARGET_PCT)`), pas un montant absolu — le restaurant ne débloque que s'il vend plus qu'avant le programme (ADR 0012). Validé par l'admin. La moitié du double verrou. Entièrement invisible côté client.
_Avoid_ : objectif, quota, seuil de CA absolu.

**Plafond de budget cadeaux** :
Filet de sécurité financier (ADR 0012). Le coût total des récompenses distribuées dans un mois ne peut jamais dépasser `CA_programme_mois × REWARD_BUDGET_PCT` (défaut 8%). Quand le plafond est atteint : la couche 1 (palier solo) reste active, les couches 2 et 3 se désactivent jusqu'au mois suivant. Garantit que le restaurant reste bénéficiaire quelle que soit la participation — le budget grandit proportionnellement au CA généré. Stocké dans `reward_budget_tracking`. Invisible côté client : "Bonus communautaire en pause" sans explication.
Le coût total est calculé à partir des prix de revient du catalogue menu (`menu_items.cost_price`, ADR 0013).
_Avoid_ : enveloppe, quota cadeaux, limite (trop vague).

**Bonus de tour** *(obsolète — ADR 0014)* :
Ancien multiplicateur ×1.5 sur le score affiché pendant 48h après qu'une équipe passait un tour de Coupe du Monde. Retiré avec le pivot vers les équipes communautaires (plus de tours).

---

### Catalogue menu & coûts

**Catalogue menu** :
Ensemble des articles d'un établissement (table `menu_items`), chacun avec son prix de vente et son prix de revient. Source de vérité unique des articles et coûts utilisés par les récompenses (ADR 0013) — remplace les grilles codées en dur. Importé par le restaurateur depuis un lien, des captures, un PDF ou le fichier CSV (colonnes `nom`, `categorie`, `prix_vente`, `prix_revient`), puis vérifié par lui dans un tableau (ADR 0083). Strictement admin, jamais exposé côté membre (ADR 0007).
_Avoid_ : carte (ambigu), menu (réservé aux combos type "Menu 4 Tenders"), base produits.

**Import du catalogue** *(ADR 0083)* :
Lecture d'une carte existante (lien — le site de la fiche Google pré-rempli —, captures, PDF, ou CSV) par le modèle de lecture, **mise au format du catalogue par notre code** (catégories, tailles ADR 0067, doublons), puis **tableau à vérifier** par le restaurateur : prix de vente pré-rempli (« prix livraison, vérifie ton prix en salle » quand il vient d'une plateforme), **prix de revient toujours saisi par lui**, lignes à ajouter ou retirer. Enregistré par le même chemin que le CSV. Un lien bloqué (Uber Eats, Takeaway…) est dit à l'écran (`link_blocked`), jamais contourné.
_Avoid_ : scraping, « on récupère ton menu Uber Eats ».

**Article** :
Une ligne du catalogue menu (`menu_items`) — un produit vendu par l'établissement. Possède un nom, une catégorie, un prix de vente et un prix de revient. Marqué `reward_eligible` s'il peut être proposé en cadeau. Re-téléverser le catalogue met à jour les articles existants (upsert sur le nom) et désactive ceux absents du nouveau fichier — jamais de suppression (préserve l'historique des récompenses). Prix de vente et prix de revient d'un article se corrigent aussi un par un dans le tableau (« Modifier »), sans re-téléverser.
_Avoid_ : produit, item (anglicisme), plat (exclut à tort boissons et accompagnements).

**Option** *(ADR 0099)* :
Ce que le client choisit en plus d'un article : une sauce, une taille, un supplément, un retrait (« sans oignons »). Quatre sortes de **groupes d'options** : inclus (compris dans le prix), variante (taille), extra (supplément payant), retrait (toujours à 0 €, imprimé en gros sur le ticket). Un groupe a un minimum et un maximum de sélections ; une option a une quantité maximale, peut être cochée d'office et peut ouvrir des sous-groupes. Les options ne sont **jamais** dans `menu_items`.
_Avoid_ : supplément (seul — c'est une sorte de groupe), ingrédient, topping, modificateur.

**Bibliothèque d'options** *(ADR 0099)* :
Les options d'un établissement, saisies une fois (la sauce « Samouraï ») et réutilisées par tous les groupes qui la proposent ; son prix est porté par chaque groupe, ses allergènes par la bibliothèque (jamais préremplis comme des faits).
_Avoid_ : liste de sauces, catalogue d'options.

**Catégorie** :
Famille d'un article dans le catalogue (ex. "Burger", "Accompagnement", "Dessert", "Boisson"). Sert à regrouper les articles, à restreindre les suggestions de cadeaux à une taille cohérente avec le palier, et à composer les combos (évolution future). Sans rapport avec une communauté/équipe.
_Avoid_ : type, segment, rayon.

**Famille de plats** *(ADR 0100, proposé)* :
Ce que nous reconnaissons d'un article d'après son nom puis sa catégorie : mitraillette, durum, pizza, pâtes, boisson… (`lib/menu-options/families.ts`, dictionnaire écrit à la main). Elle sert à mettre ensemble les articles qui ont les mêmes options et à préparer un lot de départ ; elle porte une **confiance** (forte, moyenne, faible, aucune) mesurée sur des cartes. Ce n'est pas la **catégorie** que le restaurateur a écrite, et elle n'est jamais affichée aux membres.
_Avoid_ : type de plat, catégorie (c'est le champ du catalogue), rayon.

**Groupe de plats** *(ADR 0100, proposé)* :
Des articles qui ont les mêmes options, réglés d'un seul geste (« Je valide ce groupe ») sur l'écran « Options de mes plats ». Dans le code, un `Lot` (`lib/menu-options/lots.ts`). Ne pas confondre avec un **groupe d'options** (la liste de choix « Sauces » d'un article) ni avec une équipe.
_Avoid_ : cluster, lot (dans un texte visible), paquet, groupe (seul — ambigu avec le groupe d'options et l'équipe).

**Description de plat** *(ADR 0100 §7)* :
Le texte que le client lit sous le nom d'un plat. Composée d'après le **nom seul** (jamais un ingrédient, une viande ou une origine absents du nom), en ton sobre, gourmand ou fun ; le restaurateur la réécrit librement et son texte n'est jamais remplacé. Source gardée : `generated`, `restaurateur` ou `pdf`. Ne dit jamais d'allergène.
_Avoid_ : « description IA », « texte marketing ».

**Allergènes confirmés** *(ADR 0100 §8)* :
La liste des allergènes d'un plat (les 14 du règlement UE 1169/2011), valable **seulement si le restaurateur l'a confirmée plat par plat**. Elle vient de son PDF ou de sa main, jamais déduite d'un nom. Non confirmée (`NULL`), le site dit « demande-nous au comptoir » ; jamais « aucun » sans sa confirmation.
_Avoid_ : « allergènes détectés », « allergènes automatiques », « sans allergène » (sauf confirmé).

**Coin de cuisine** *(ADR 0100 §9)* :
L'endroit de la cuisine où se prépare un plat (« Pizza », « Pâtes », « Grill », « Comptoir »), choisi par le restaurateur. Il découpe le ticket de cuisine en un ticket par coin, le prénom du client en grand sur chacun. Sans coin, le plat sort sur le ticket « Cuisine ». Dans le code, `kitchen_zone` / `zone`.
_Avoid_ : poste, station, zone (dans un texte visible).

**Aperçu du site** *(ADR 0100 §10)* :
Dans la console, ce que les clients verraient du menu du restaurateur (plats, prix, photos, choix, descriptions, allergènes confirmés), avec une liste de ce qui reste à finir. Il ne publie rien et n'est pas le site public (ADR 0088).
_Avoid_ : « mise en ligne », « publication » (rien n'est publié).

**Lecture du menu** *(ADR 0100 §11)* :
Le premier geste de l'écran « Options de mes plats » : le restaurateur donne son menu par un **PDF** ou par le **lien de son menu en ligne**, et nous en tirons ses rubriques, ses sauces et ses accompagnements gratuits pour ranger ses plats. Une proposition à relire, jamais enregistrée seule. Les liens des plateformes de livraison ne sont pas encore lus.
_Avoid_ : « import automatique », « scraping » (dans un texte visible).

**Prix de vente** :
Prix carte d'un article (`menu_items.menu_price`) — la valeur perçue par le client quand il reçoit l'article en cadeau. Sert de numérateur au calcul d'attractivité d'une suggestion. Donnée euros, admin uniquement.
_Avoid_ : prix public, tarif, prix client.

**Prix de revient** :
Coût matière réel d'un article (`menu_items.cost_price`), saisi par le restaurateur lui-même — jamais calculé à sa place (ADR 0013). C'est ce coût qui alimente le plafond de budget cadeaux (ADR 0012) et le coût figé dans `pending_rewards`. Donnée euros, admin uniquement, jamais côté membre (ADR 0007).
_Avoid_ : coût (trop vague seul), prix d'achat, marge.

**Suggestion de cadeau** :
Proposition automatique de l'app indiquant quel article placer à un palier donné, classée par attractivité (`prix_vente / prix_revient` — forte valeur perçue par euro de coût réel) et filtrée pour rester sous le plafond de budget cadeaux. Formulée en clair via `@anthropic-ai/sdk`. L'app propose, l'admin décide : jamais appliquée automatiquement (ADR 0013). Distincte de la grille par défaut (ci-dessous).
_Avoid_ : attribution automatique, recommandation auto, cadeau imposé.

**Grille par défaut** :
Configuration calculée de façon déterministe (sans IA) et appliquée dès la soumission du catalogue si — et seulement si — rien n'est encore configuré (ADR 0017 §4) : paliers solo dimensionnés sur le panier moyen, articles sous plafond de palier, cadeau des 4 jetons. Non-destructive (une couche configurée n'est jamais écrasée) ; le restaurateur révise et ajuste depuis `/admin/menu`. Évite qu'un établissement retombe sur la grille héritée Belchicken.
_Avoid_ : suggestion de cadeau (celle-ci est proposée, pas appliquée), grille héritée (c'est ce qu'elle remplace).

---

### Établissements

**Établissement** :
*(Pivot ADR 0015, 2026-07-01 — remplace le modèle "3 restaurants Belchicken" ci-dessous, historique conservé pour mémoire.)* Un restaurant du réseau, avec son propre programme isolé : communautés, scores, seuils CA, récompenses et liens sociaux séparés — l'isolation par `restaurant_id` reste inchangée. Ce qui change : un membre peut désormais appartenir à **plusieurs établissements simultanément** (au plus une équipe par établissement, ADR 0014 §1 amendé), au lieu d'un seul établissement choisi à l'inscription et non modifiable. Les données d'un établissement restent invisibles aux membres/admins d'un autre établissement — seul le compte membre lui-même est partagé entre établissements qu'il a rejoints.
_Avoid_ : tenant, instance ; "restaurant" reste acceptable mais préférer "établissement" dans les textes de domaine.

**Déploiement par établissement** *(obsolète — ADR 0015 supersede ADR 0005)* :
Ancien modèle : chaque établissement disposait de sa propre URL Vercel et de ses propres variables d'environnement (`RESTAURANT_ID`, liens sociaux), le même codebase déployé une fois par restaurant. Remplacé par un **déploiement unique** servant tous les établissements du réseau — l'isolation reste assurée par `restaurant_id` sur toutes les tables, mais n'est plus figée par l'environnement de déploiement.
_Avoid_ : multi-tenant (jargon technique), site, instance.

**Restaurateur / Admin établissement** *(ADR 0015)* :
Compte qui a créé l'établissement (self-service), sur le modèle du capitaine d'équipe (ADR 0014). Gère uniquement son propre établissement (menu, seuils, équipes, commandes suspectes). Un restaurateur peut posséder plusieurs établissements. Distinct du **super-admin plateforme**, qui approuve les nouveaux établissements avant leur mise en ligne et voit les statistiques cross-établissements.
_Avoid_ : propriétaire. (« gérant » n'est plus à éviter — c'est un rôle établissement défini, voir **Rôle établissement**, ADR 0041.)

**Rôle établissement** *(ADR 0041)* :
Statut d'un compte dans `restaurant_admins` pour UN établissement donné : **gérant**, **manager** ou **équipe (accès établissement)**. Maximum 2 gérants et 2 managers par établissement — plafond tenu **en base** (trigger sur `restaurant_admins`, jamais une vérification applicative) ; équipe est illimité, et tout siège proposé au-delà du plafond gérant/manager y est automatiquement affecté. En V1, le rôle conditionne le droit d'inviter (gérant et manager peuvent inviter, super-admin aussi ; équipe ne peut pas) et le droit de retirer un siège existant (même ensemble de rôles, plancher d'un gérant minimum tenu par trigger), ainsi que l'accès à **trois pages** : Seuils CA, Paliers d'équipe, Réglages établissement — réservées à gérant/manager, invisibles pour un siège équipe (page bloquée côté serveur, pas seulement le lien caché). Le reste de la console (dashboard, commandes, cadeaux, clients, équipes, broadcasts, actions, parrainages, ventes, prévisions, opportunités, baromètre, repères secteur, menu & coûts, QR, lecture de la liste des sièges) reste identique quel que soit le rôle, même principe que le mode plateforme (ADR 0030 §3, « même console, un bandeau signale seulement le contexte »). Une matrice de droits par rôle × surface généralisée (au-delà de ces trois pages) est un chantier séparé, pas encore construit. Le rôle est **proposé** sur le lien d'invitation et **confirmé** — jamais librement choisi — par l'invité à l'acceptation. `restaurants.owner_id` reste la colonne historique (voir **Restaurateur / Admin établissement**), désormais **dérivée** du premier gérant inséré — inchangée pour tout le code qui la lisait déjà ; si ce gérant est retiré, un gérant restant reprend automatiquement `owner_id` (trigger).
_Avoid_ : « équipe » nu dans un contexte admin — toujours qualifié « équipe (accès établissement) » ou « siège équipe », jamais confondu avec l'équipe communautaire membre (voir **Communauté**, **Capitaine**) ; « tous les mêmes droits » (vrai pour l'essentiel de la console, faux pour les trois pages financières/réglages listées ci-dessus).

**Lien d'invitation restaurateur** *(ADR 0032, rôle ajouté par ADR 0041)* :
Lien à usage unique généré depuis `/platform` (super-admin, n'importe quel établissement) ou depuis la console d'un établissement par un gérant/manager (`/admin/[id]/access`) — table `owner_invites`, 14 jours, envoyé par WhatsApp ou email. Porte un **rôle établissement proposé** ; son acceptation ajoute un **siège** (`restaurant_admins`) à ce rôle, sans jamais évincer les sièges existants — seul le tout premier gérant pose `restaurants.owner_id`. Un seul lien actif par établissement (en générer un nouveau révoque le précédent) ; révocable à tout moment. Remplace comme voie principale le rattachement par email d'un compte déjà existant (`assignOwner`), qui reste disponible en voie secondaire et ajoute désormais un siège plutôt que de réassigner.
_Avoid_ : magic link (réservé à la connexion Supabase), invitation membre (le parrainage, ADR 0006, est un autre objet), « évince »/« remplace » (une invitation ordinaire n'évince plus personne depuis ADR 0041 — seul un futur transfert de gérance, non construit, le ferait).

**Statut établissement** *(ADR 0015)* :
`pending` (créé en self-service, invisible aux membres, en attente de validation par le super-admin) ou `active` (visible et rejoignable). Contrôle qualité en phase de lancement — jamais de mise en ligne automatique. Depuis l'ADR 0075, un établissement `pending` n'est validable qu'avec sa **carte** (au moins un article actif) et son **ticket** (`restaurant_receipt_config.confirmed_at`) ; `disabled` = refusé ou désactivé.
_Avoid_ : publié.

**Brouillon d'inscription** *(ADR 0075)* :
Les établissements trouvés sur Google et corrigés par le restaurateur **avant** qu'il ait un compte. Ne touche pas la base : vit dans le navigateur et part avec la demande de compte ; les établissements sont créés (`pending`) à la création du compte, revalidés côté serveur.
_Avoid_ : établissement pending (le brouillon n'existe pas encore en base).

**Page d'avancement** *(ADR 0075)* :
La seule page qu'un restaurateur voit tant qu'un de ses établissements `pending` n'a pas sa carte ou son ticket : ligne d'étapes (faites en vert, restantes en orange, validation en gris) et une carte par étape restante avec son bouton. Les étapes sont déduites des données, jamais déclarées.
_Avoid_ : liste de lancement (ADR 0064, c'est la checklist de la console d'un établissement déjà ouvert), onboarding (trop vague).

**Accès à la fiche Google** *(ADR 0082)* :
Boosteats **gestionnaire** de la fiche Google d'un établissement, sur **invitation** du restaurateur (« Personnes et accès » → adresse Boosteats → rôle Gestionnaire) — **jamais propriétaire**, jamais demandé par nous. Étape facultative de l'inscription et de la page d'avancement, verte quand l'accès est effectif (invitation acceptée seulement si la fiche correspond au `google_place_id` d'un établissement). Permet de lire tous les avis, la carte et les liens de la fiche, de préparer des réponses et des modifications — **rien n'est publié sans l'accord du restaurateur**, toute écriture est journalisée. Retiré par lui en un clic : la console le dit, le suivi retombe sur la lecture publique (Places).
_Avoid_ : « propriété de la fiche », « connecter ton compte Google » (la connexion Google sert à s'identifier, elle ne donne pas la fiche).

**Compte démo** *(ADR 0033)* :
Établissement fictif (`restaurants.is_demo`) créé pour démontrer le produit à un prospect. Ce n'est **pas un mode** : même table, même code, même parcours, aucune branche conditionnelle — seule sa **visibilité** change. Il est exclu de l'accueil, de `/secteurs`, de la liste « Choisis ton restaurant » et des chiffres réseau ; son URL directe `/r/[id]` reste accessible, c'est ce qu'on ouvre pendant la démonstration. Bascule réversible d'un clic depuis `/platform`. Depuis m56, tous les établissements sauf Belchicken Kraainem sont des comptes démo. Toute nouvelle surface publique listant des établissements passe par `listLiveRestaurants()` (`lib/demo.ts`) — `status = 'active' AND is_demo = false`.
_Avoid_ : mode démo, environnement de test, sandbox (réservé à `/admin/[id]/sandbox`), faux restaurant.

**Date d'activation** *(ADR 0033)* :
`restaurants.activated_at` — moment du passage en statut `active`, **distinct de `created_at`** : un établissement démarché est créé le jour du rendez-vous et mis en ligne plus tard. Maille de la courbe « établissements activés par mois ». Seule la **première** activation est retenue : réactiver un établissement désactivé ne le recompte pas comme nouveau.
_Avoid_ : date de création (c'est autre chose), date d'inscription.

**Secteur** *(ADR 0016)* :
Ville ou quartier d'un établissement (`restaurants.sector`, texte libre) — la maille d'agrégation de la page publique `/secteurs`, qui montre l'activité du réseau (établissements actifs, membres, équipes actives) comme preuve sociale pour les restaurateurs prospects. Distinct de l'adresse (qui localise un établissement précis). Obligatoire à l'inscription partenaire. Jamais d'euros/CA sur cette page (ADR 0007 s'applique au public).
_Avoid_ : zone (vague), région (trop large), localisation (c'est l'adresse).

---

### Communautés & Équipes

**Équipe** :
Groupe créé par un membre et rejoint par d'autres (`teams`) : élèves d'une école, professeurs, salariés d'une entreprise, habitants d'une rue ou d'un quartier, chauffeurs de taxi… Permanente (aucune élimination). Appartient à un seul établissement — même nom dans deux établissements = deux équipes distinctes (membres, score et dépense cumulée séparés). Un membre appartient à au plus une équipe par établissement.
_Avoid_ : équipe nationale (obsolète — ADR 0014), groupe, clan, team (anglicisme dans les textes UI).

**Communauté** :
Synonyme métier d'« équipe » côté affichage. Ensemble des membres d'une même équipe partageant un score communautaire commun.
_Avoid_ : groupe, clan.

**Capitaine** :
Membre qui a créé l'équipe (`teams.created_by`) — soit en la créant lui-même, soit en étant **le premier à se reconnaître dans une communauté** proposée par l'établissement (ADR 0031). Peut la renommer et partager le lien d'adhésion. L'admin établissement garde un droit de modération (renommer, fusionner, désactiver une équipe, corriger son type).
_Avoid_ : chef, propriétaire, admin (réservé à l'admin établissement).

**Communauté déclarée** *(ADR 0031)* :
Nom d'école, d'entreprise ou de quartier que le **restaurateur** déclare (onboarding étape 1, modifiable dans ses réglages) comme provenance réelle de ses clients — `team_suggestions`, 8 maximum. Ce n'est **pas** une équipe : ni score, ni membres, ni place au classement, et le nom n'est jamais publié tant que personne ne s'y reconnaît. Le premier membre qui répond « oui » **matérialise** l'équipe (`team_suggestions.team_id`) et en devient le capitaine.
_Avoid_ : équipe pré-créée, équipe automatique, équipe officielle, partenaire.

**Question de reconnaissance** *(ADR 0031)* :
« Te reconnais-tu dans une de ces équipes ? » — posée en fin de tutoriel, **un seul écran**, 4 communautés maximum affichées ensemble, le membre tape la sienne (ou « Aucune de ces équipes »). **Jamais de points ni de nombre de membres affichés** (c'est une question d'identité, pas une comparaison d'équipes), **jamais d'ordre par score** (sinon le membre rejoint le leader, pas les siens). Aucune reconnaissance → la page équipe, avec un message explicite : sans équipe, les cadeaux personnels tombent quand même. Toute sortie sans équipe arme une relance **une semaine** plus tard (`memberships.team_prompt_next_at`) ; « Aucune de ces équipes » mémorise en plus les propositions vues (`team_prompt_declined`) pour en montrer d'autres à la relance.
_Avoid_ : quiz, sondage, obligatoire, « choisis ton équipe » (c'est une reconnaissance, pas un choix stratégique), enchaînement oui/non (remplacé — trop de décisions pour rien).

**Type d'équipe** :
Catégorie d'une équipe (`teams.type`) : `ecole`, `entreprise`, `rue_quartier`, `taxis`, `autre`. Sert au ciblage des broadcasts admin (ex. « menu étudiant » → toutes les équipes de type `ecole`). À ne pas confondre avec la catégorie d'un article du catalogue menu.
_Avoid_ : catégorie (réservé au catalogue menu), segment.

**Adhésion** :
Action de rejoindre une équipe via un lien/QR partageable (`/join-team?code=`, sur le modèle du parrainage), en un clic depuis la liste « Équipes dans ta zone » (ADR 0018), ou en se reconnaissant dans une **communauté déclarée** par l'établissement (ADR 0031). Ouverte par défaut : le lien, la zone ou la reconnaissance suffit. *Rejoindre* pour faire grandir son équipe est libre et encouragé — c'est le moteur de recrutement.
_Avoid_ : inscription (réservé à la création de compte), invitation.

**Zone** :
Ville ou quartier déclaré par le membre à l'inscription (`profiles.zones`, 1 à 3 : là où il vit, travaille, va à l'école — ADR 0018). Les équipes portent aussi une zone (`teams.zone`) ; la page équipe propose au membre les équipes actives dans ses zones, joignables en un clic. L'équipe n'est **jamais obligatoire** : sans équipe, l'app reste entièrement accessible et la couche solo fonctionne. Texte libre, correspondance insensible à la casse et aux accents. À ne pas confondre avec le **secteur** d'un établissement (ADR 0016) — même maille géographique, mais l'un décrit un resto, l'autre un membre ou une équipe.
_Avoid_ : secteur (réservé aux établissements), région (trop large), localisation (suggère du GPS — c'est déclaratif).

**Changement d'équipe** :
Un membre peut quitter son équipe pour une autre, **au plus une fois par mois** (anti score-surfing : empêche de sauter sur une équipe juste avant un palier). Remplace l'ancien « transfert » lié à l'élimination (ADR 0004, superseded par ADR 0014). L'historique de dépenses du membre le suit (principe ADR 0001).
_Avoid_ : transfert (obsolète — lié à l'élimination), switch.

---

### Administration

**Audit restaurant** *(ADR 0069)* :
Diagnostic d'un restaurant **prospect** des 19 communes de Bruxelles, lancé depuis `/platform/audit` (super-admin uniquement) : fiche Google, avis, concurrents, réseaux sociaux, puis questions au gérant qui **révisent** l'audit jusqu'à une **version finale** figée (PDF imprimé depuis le lien, lien `boosteats.tech/audit/<nom>/v<N>-<jeton>` valable 90 jours, envoi par e-mail). Le rapport se termine par « Ce que Boosteats fait pour vous » (A + B = résultat) et un seul appel à l'action : le plan Gratuit. Tous les audits sont gardés (`restaurant_audits`). Les solutions viennent d'une bibliothèque de scénarios (`lib/audit/scenarios.ts`), jamais d'une rédaction libre ; un critère **non vérifié** ne compte ni pour ni contre. Sans lien avec le programme de fidélité : un restaurant audité n'est pas un établissement du réseau.
_Avoid_ : « audit » pour l'audit des doublons de tickets (`npm run audit:doublons`, autre chose) ; « scraper » côté client.

**Prospect** *(ADR 0076)* :
Établissement qu'on pourrait signer, suivi dans l'onglet **Outbound** (ex-CRM, URL `/platform/crm`) (super-admin) : coordonnées publiées par l'établissement, gérant inscrit au registre BCE, fiche Google, **stratégie** (pilier du quartier · réputation à reprendre · jeune adresse · enseigne en croissance), **offre** (démarrer gratuitement · 2 mois Pro offerts = place pilote), statut dans l'entonnoir (à qualifier → à contacter → contacté → RDV audit → audit présenté → signé / perdu). Les compteurs de la semaine et les taux de conversion se lisent dans le journal (`crm_prospect_events`), jamais saisis. Aucune donnée de prospect dans le dépôt (public) : elles s'importent depuis la console. `do_not_contact` = droit d'opposition.
_Avoid_ : « lead » pour un prospect du CRM (un lead est une demande d'audit gratuit venue de la landing, `audit_leads`, ADR 0071) ; « client » pour un restaurateur non signé.

**Admin** :
Utilisateur avec `is_admin = true`. Peut valider/rejeter les commandes suspectes, gérer les paliers, les équipes, les seuils CA et marquer les récompenses en attente comme récupérées. Bootstrappé via la variable d'environnement `ADMIN_EMAILS`.
_Avoid_ : superuser ; « manager »/« gérant » seuls sans préciser le rôle établissement (ADR 0041 — voir **Rôle établissement**, un objet différent de ce pont legacy).

**Validation** :
Action de l'admin qui passe une commande de `pending` à `validated` (cas suspects uniquement — les commandes normales sont auto-validées). Déclenche la mise à jour du score communautaire via trigger Supabase et la création de la récompense en attente. Irréversible sans action admin explicite.
_Avoid_ : approbation, confirmation.

**Période** :
Intervalle de temps associé à un seuil CA restaurant (ex : "Phase de groupes — Semaine 1"). Défini par l'admin. Plusieurs périodes peuvent coexister dans l'historique.
_Avoid_ : phase, semaine (trop lié au calendrier de la Coupe du Monde).

**Membre actif** *(ADR 0033)* :
Compte ayant fait **valider au moins un ticket** sur la période considérée (30 jours, 90 jours, ou le mois d'une série). Seule mesure qui distingue un compte créé d'un client réellement fidélisé — « nombre de membres » se confond avec le nombre d'inscriptions. Chiffre de la console plateforme (`/platform/stats`) exclusivement.
_Avoid_ : utilisateur actif, MAU/DAU (jargon), membre engagé.

**Backlog plateforme** *(ADR 0033)* :
Plan d'action partagé entre les associés de la plateforme (`platform_backlog`, `/platform/backlog`). Une action = un titre, un chantier (`produit`, `tech`, `vente`, `marketing`, `ops`, `legal`), un état (`idee`, `a_faire`, `en_cours`, `bloque`, `fait`, `abandonne`), un impact et un effort notés 1–5. **La priorité n'est jamais saisie : elle se calcule** (`impact ÷ effort`) — noter deux échelles force la comparaison entre actions, poser « P1 » ne force rien. Vit dans la console, à un onglet des chiffres, parce que les décisions se prennent devant eux.
_Avoid_ : roadmap (c'est un plan d'action court terme, pas une feuille de route produit), sprint, ticket (réservé au ticket de caisse), tâche.

**Action co-attribuée** *(ADR 0033, backlog plateforme)* :
Une même action du backlog attribuée à **plusieurs personnes** qui la font **chacune de son côté** (« tester le parcours ticket sur iPhone *et* Android »). Chacune valide **sa part** d'un clic sur son propre « Fait » ; l'action n'est close que **quand tout le monde a validé** — la carte montre qui a validé et quand (pastille verte sur l'avatar, date sur le bouton). Retirer sa validation, ou ajouter quelqu'un à une action close, la rouvre. Sans personne attribuée, le statut reste piloté à la main.
_Avoid_ : assigné/assignation (jargon), responsable unique, « valider pour l'équipe » (personne ne valide la part d'un autre).

**Jeu de la croissance** *(ADR 0081)* :
Accueil simple de la console en **deux étapes**, déduites des données à chaque affichage. **Étape 1 · Lancer la machine** : 100 tickets validés **et** 200 nouveaux contacts (adhésions) sur 90 jours, le CA y est montré verrouillé. **Étape 2 · Faire grandir le chiffre** : le **palier** de CA par jour. Le **départ** = moyenne par jour ouvert des 28 premiers jours notés (`restaurant_sales`) ; les **paliers** montent d'une marche fixe de 5 % du départ arrondie à 10 € (350 € → 370, 390… 450 €) ; le **cap** = cinquième palier. On monte d'un **niveau** en tenant le palier suivant 3 semaines sur les 4 dernières ; un niveau ne se perd jamais. Logique pure dans `lib/growth-game.ts`. Console seulement (ADR 0007).
_Avoid_ : « objectif CA » pour un palier (l'objectif du jour reste en tickets, ADR 0064) ; « score » ou « points » pour le niveau (les points sont ceux du membre) ; « seuil CA » (réservé au double verrou, ADR 0012).

**Demande de service** *(ADR 0081 §6)* :
Clic d'un restaurateur sur une mission « Une pub dans ta zone » ou « Des vidéos de ta maison » de l'accueil console : une ligne `service_requests` (`pub` | `video`, une seule en attente par établissement et par service), visible sur `/platform` jusqu'à ce que l'équipe l'ait traitée en rappelant. Les frais de la pub dépendent du forfait (`AD_FEE_PCT` : 20 / 15 / 5 %).
_Avoid_ : « commande » de pub (rien n'est acheté ni lancé au clic) ; « demande de plan » (autre table, `plan_requests`).

**Demande de pub** *(ADR 0086)* :
Une campagne publicitaire demandée et payée par le restaurateur depuis sa console (`ad_requests`) : objectif, budget (≥ 100 €), budget par jour, dates, zone, création (une de ses 5 à 10 meilleures publications Instagram, ou un fichier envoyé). États : paiement attendu → payée → préparée (créée en pause chez Meta) ⇄ à corriger → en diffusion ⇄ en pause → terminée. Deux gestes humains, ceux du porteur : **confirmer le paiement** (tant que Revolut n'a pas d'API) et **valider le lancement** ; pause, relance, alertes et rapports sont automatiques. Remplace, pour la pub, la demande de rappel (`service_requests`). Paiement par **virement** avec la communication structurée de la demande (amendé le 2026-10-23) ; objectifs ouverts au formulaire : `TRAFIC`, `NOTORIETE`, `VIDEO` ; ouverte par établissement (`PUB_RESTAURANTS`). Depuis le 2026-10-29 : **estimation** en fourchette avant paiement (comparée ensuite au réel), repère 10-15 €/jour, **offre + mot clé** facultatifs.
_Avoid_ : commande de pub ; « recharge » pour une première demande (une recharge relève le plafond d'une campagne existante).

**Bon de pub** *(ADR 0104)* :
Ce qu'obtient un passant qui appuie sur « Obtenir l'offre » dans une pub avec offre : page publique `/bon/<établissement>/<n° de demande>`, puis un bon (`ad_vouchers`) avec un code court (6 caractères) et un QR que la caisse scanne depuis la console (`/admin/bon/<jeton>`, ou le code tapé sur `/admin/<id>/bon`). Une seule utilisation, valable aux dates de l'offre, aucune donnée personnelle. Mesure de la pub : clics (Meta) → bons obtenus → bons utilisés.
_Avoid_ : « coupon » (réservé au cadeau du membre, ADR 0011) ; « code promo » (rien ne se tape dans la caisse du restaurant) ; « cadeau » (l'offre est celle du restaurateur, pas du programme).

**Espace Marketing** *(ADR 0104)* :
L'onglet « Marketing » de la vue simple (ex-« Annonces »), `/admin/<id>/marketing` : la recommandation de la semaine, ce qui tourne, la galerie d'actions, qui on peut toucher, ce que les actions ont donné. Porte d'entrée de Pub, Annonces, Prestataires et Actions, qui restent des pages.
_Avoid_ : « Pub » pour l'espace entier (la Pub est une de ses actions).

**Crédit pub** *(ADR 0086)* :
Ce qu'un restaurateur a payé pour une campagne publicitaire, frais de service exclus : registre `ad_credit_transactions`, jamais de solde stocké. Le plafond Meta de la campagne vaut le total payé, donc tout le crédit est dépensé ; non remboursable (conditions de la Pub).
_Avoid_ : solde, porte-monnaie, « points » (réservés au membre, ADR 0061).

**Code client** *(ADR 0085)* :
`restaurants.client_code` — `BE001`, `BE002`… : numéro d'un établissement **réel** (`active` et non démo), attribué en base une seule fois dans l'ordre d'entrée (`activated_at`, à défaut `created_at`), jamais réutilisé, même après un départ. Un compte démo n'en a jamais ; un établissement `pending` le reçoit à sa validation. Un code par établissement, pas par restaurateur. Clé de rattachement des campagnes publicitaires.
_Avoid_ : identifiant client (ambigu avec `restaurants.id`), numéro de compte, `client_number` / `B0042` (forme envisagée le 2026-09-28, remplacée par `BE001`), « client » pour un prospect (ADR 0076).

**Campagne publicitaire** *(ADR 0085)* :
Campagne payante diffusée sur une régie (Meta aujourd'hui) depuis le **compte publicitaire unique** de Boosteats, pour un établissement. Son nom suit la convention `<code client>_<établissement>_<régie>_<objectif>_v<N>` (`BE001_kraainem_META_TRAFIC_v1`), prolongée par `_<ciblage>` pour un ensemble et `_<création>` pour une publicité ; `_` ne sert qu'à séparer, on ne renomme pas, on recrée en `v2` ; le nom **détecte** le client à la première lecture, puis le lien identifiant de campagne → établissement fait foi. Résultats lus chaque jour dans Supabase (agrégés), budget prépayé suivi par un registre de versements (restant = versements − dépense lue). Console et plateforme seulement (ADR 0007).
_Avoid_ : « campagne » nu (réservé au message ponctuel composé sur la plateforme, voir **Séquence de messages**) ; pub boostée (c'est un geste Facebook, pas une campagne gérée).

**Objectif de campagne** *(ADR 0085)* :
Quatrième segment du nom d'une campagne publicitaire (après la régie `META` | `TIKTOK`), dans une liste fermée qui s'allonge : `TRAFIC`, `NOTORIETE`, `VIDEO`, `MESSAGES`, `INSCRIPTION`, `UBEREATS`, `DELIVEROO`, `TAKEAWAY`. Un objectif inconnu ne bloque pas le rattachement, il est signalé.
_Avoid_ : l'« objectif » de campagne de Meta (le réglage de la régie, autre chose) ; objectif du jour (tickets, ADR 0064).

**Campagne non rattachée** *(ADR 0085)* :
Campagne publicitaire dont le nom ne permet pas de trouver le client (illisible, code inconnu, code et établissement incohérents). Listée sur `/platform` avec sa dépense jusqu'à rattachement manuel — jamais ignorée : sa dépense n'est refacturée à personne. La dépense non rattachée sur 7 jours doit rester à 0.
_Avoid_ : campagne orpheline, campagne inconnue.

**Identité publicitaire** *(ADR 0086, amendé le 2026-10-23)* :
La page Facebook et le compte Instagram qui **signent** la pub d'un établissement (`restaurant_ad_identities`), choisis sur `/platform/pub` parmi ceux que le System User Boosteats peut utiliser (page partagée en partenaire). Sans page, aucune campagne ne se prépare. La pub déclare l'établissement **bénéficiaire** et Boosteats **payeur** (DSA).
_Avoid_ : « compte pub » du restaurant (il n'y en a pas : un seul compte publicitaire, celui de Boosteats).

**Suivi du CA** *(ADR 0081 §7)* :
Carte « Ton chiffre d'affaires » de l'accueil console (forfaits Croissance et Pro, fonction `revenue_tracker`) : dernier jour noté face aux mêmes jours de la semaine, semaine jusqu'à hier, 14 derniers jours, **part du programme** (CA des tickets validés ÷ CA de caisse des jours notés) et **taux de capture** (tickets du programme ÷ tickets de caisse, quand la caisse les donne). Alimentée par le CA du jour (ADR 0078) et les ventes importées. Console seulement (ADR 0007).
_Avoid_ : « CA additionnel » ou « grâce à nous » pour la part du programme (ce sont les clients qui participent, ADR 0064).

**Opportunité** :
Suggestion commerciale chiffrée de la page admin `/admin/[id]/insights`, calculée par le moteur de stratégies terrain (`lib/insights.ts`, ADR 0022) à partir des ventes scannées (ADR 0020) et du catalogue (ADR 0013) : jour/heure creux, promo sûre, combo, formule dégressive. Fonctions pures et déterministes — chaque suggestion est explicable par ses chiffres, préserve la marge unité par unité, et n'est jamais appliquée automatiquement (l'app propose, l'admin décide). Surface admin uniquement : les coûts et marges n'apparaissent jamais dans le message broadcast proposé (ADR 0007).
_Avoid_ : conseil IA (le calcul est déterministe), recommandation automatique.

**Promo planifiée** :
Opportunité liée à un jour de semaine (jour creux, jour de rush) transformée en promo datée (ADR 0023) : la suggestion vise la prochaine occurrence du jour ciblé (au plus tôt J+2) et son annonce aux membres part **la veille ou l'avant-veille, jamais plus tôt** — une annonce précoce ferait reporter des commandes plein tarif vers le jour remisé. Fenêtre J-1/J-2 verrouillée côté serveur. Le broadcast attend dans `scheduled_broadcasts` et part via le cron du soir (`/api/cron/broadcasts`), avec la même enveloppe anti-spam que les broadcasts immédiats. Le restaurateur voit la date de la promo à l'avance (préparation du stock) et peut annuler tant que l'annonce n'est pas partie.
_Avoid_ : campagne programmée, notification différée (c'est un broadcast admin, même pipeline).

**Stratégies membres** :
Trois notifications personnalisées jouées par le cron quotidien pour tous les membres, avec ou sans équipe (ADR 0024) : **nudge de palier** (panier habituel juste sous un palier solo → montrer le cadeau à quelques euros près, zéro remise), **cadeau d'anniversaire** (article offert via `pending_rewards` `source='birthday'`, plafond de coût `max(panier moyen × budget %, dépense cumulée × 1 %)` — la reconnaissance grandit avec la fidélité ; le coupon cashier affiche la dépense cumulée du membre), **réactivation** (silence ≥ 2× l'intervalle médian du membre → rappel personnalisé). Même enveloppe anti-spam que les notifications d'incitation (ADR 0009). Les euros cités sont les dépenses propres du membre (ADR 0007).
_Avoid_ : campagne CRM, marketing automation, segment (les décisions sont par membre, pas par segment).


---

### Dashboard membre

**Accueil membre** *(ADR 0059, remplace l'« aperçu prochaine commande » de l'ADR 0010)* :
L'écran répond à trois questions sans défiler : **qu'est-ce que j'ai** (le cadeau qui attend — le personnel d'abord, un cadeau d'équipe signalé à côté —, « Récupérer au comptoir » et la règle du cadeau unique), **qu'est-ce que je peux viser** (la carte « Mes points » : « tu peux déjà avoir X » ou « plus que N points pour Y », jamais de seuil en euros — ADR 0061 §5), **qu'est-ce que je fais** (grand bouton photo). Ensuite, en compact : Mes points (si un cadeau occupe le haut), jetons en une ligne, installation, équipe, tuiles, Mes tickets.
_Avoid_ : un compteur de points qui ne s'échange contre rien ; projeter le cadeau du « panier habituel » ; demander (installation, parrainage) avant de montrer le cadeau ; masquer le bloc équipe quand l'établissement a seulement masqué la compétition (ADR 0059 §4).

**Bandeau membre** *(ADR 0059 §3)* :
En-tête de chaque écran membre : logo, menu, et deux pastilles cliquables — l'état (« 🎁 Cadeau prêt » → Mes cadeaux ; sinon « N points » là où le catalogue propose un article → Mes points ; sinon rien) et les jetons X/4 → Actions.
_Avoid_ : un total de points qui ne s'échange contre rien ; une pastille qui ne mène nulle part.

**Notification d'incitation** :
Message proactif envoyé à un membre montrant l'état de sa communauté et le cadeau concret qu'il obtiendrait en commandant maintenant. Toujours spécifique (« Plus que 120 points d'équipe avant Churros (6) pour chaque membre ») — jamais générique. Trois déclencheurs : cadeau d'équipe offert (palier franchi, annoncé une fois par cadeau — ADR 0061 §7), membre inactif 72h+ avec +500 pts absolus depuis sa dernière commande, proximité du prochain seuil (< 10%). Anti-spam : 48h minimum, max 3/semaine. Canal : PWA push (gratuit) → WhatsApp (~€0,05/conversation) en fallback. Voir ADR 0009.
_Avoid_ : rappel, relance, marketing push (toujours ancré dans le score réel).

**Séquence de messages** *(ADR 0063)* :
Suite de messages déclenchée par l'état d'un membre ou d'un établissement, écrite une fois et jouée par la plateforme : « Ton premier ticket », « Rejoins ton équipe », « Invite tes amis », « Installe l'app » côté membres ; « Cap franchi », « Ta semaine », « L'idée de la semaine » côté restaurateurs. Chaque séquence a un plafond, un arrêt propre (« Ne plus recevoir ces rappels » — coupe cette séquence pour cette personne, jamais le programme ni les informations de service) et un seul critère de réussite mesuré sur 7 jours. Une étape n'est due que dans les 3 jours qui suivent sa date : allumer une séquence ne relance pas les inscrits d'avant. **Éteinte par défaut**, allumée par établissement depuis `/platform`. Distincte du broadcast (composé à la main) et des notifications d'incitation (ADR 0009, déclenchées par le score d'équipe).
_Avoid_ : campagne (réservé au message ponctuel composé sur la plateforme), newsletter, drip, automation, relance marketing.

**Journal des messages** *(ADR 0063, PR 2)* :
Une ligne par tentative d'envoi d'un message du programme (`message_sends`) — e-mail ou push, séquence ou transactionnel —, **réussie ou non** : message, canal, statut (parti, pas parti et pourquoi, délivré, rebond, plainte, témoin, non joignable), premier clic. Jamais l'adresse du destinataire. Se lit sur `/platform/messages`.
_Avoid_ : logs (technique), historique des notifications (c'est `notification_log`, l'ancien journal des notifications automatiques).

**Groupe témoin** *(ADR 0063)* :
Les 10 % de membres éligibles à une séquence, tirés au sort, qui ne la reçoivent pas. L'**effet** d'une séquence est l'écart entre le taux de réussite de ceux qui l'ont reçue et celui du groupe témoin — un taux seul ne dit pas si le message a fait revenir quelqu'un qui serait revenu de toute façon.
_Avoid_ : A/B test (il n'y a pas deux versions), taux d'ouverture (non mesuré — pas de pixel).

**Broadcast admin** :
Notification composée et envoyée par le restaurateur à **tous les membres de l'établissement** (canal général, avec ou sans équipe — ADR 0039), à une équipe, plusieurs équipes, ou tout un type d'équipe (ex. « menu étudiant » → type `ecole` ; « service de nuit » → type `taxis`). Distincte des notifications d'incitation automatiques (ADR 0009) : enveloppe anti-spam dédiée (≈ 2/semaine/membre). Canal PWA push → WhatsApp en fallback → in-app.

Deux **natures** (ADR 0039), qui décident du public et de la base légale : une **information** (cadeau prêt, incident, changement de règle) exécute le programme et part à tous les membres visés ; une **promotion** est une offre commerciale et ne part qu'aux membres ayant accepté les offres. Chaque nature a son enveloppe anti-spam — une promo ne consomme pas le droit d'informer.
_Avoid_ : « tous » pour dire « toutes les équipes » (c'était le bug de l'ADR 0039) ; appeler « information » un message qui vante un plat.
_Avoid_ : campagne, marketing de masse, newsletter.

---

### Navigation & parcours *(ADR 0030)*

**Règle du retour** :
Toute page qui n'est pas un onglet de la BottomNav (membre) ou une entrée de la sidebar (admin) DOIT avoir un header avec `←` vers son parent logique. Pas de breadcrumb (profondeur max 2, PWA mobile). S'applique à toute nouvelle vue.
_Avoid_ : breadcrumb, fil d'Ariane.

**Hub membre** :
Le dashboard membre comme point d'accès permanent à toutes les fonctionnalités. Principe : **on ne cache jamais une fonctionnalité, on montre ce qui manque pour l'utiliser** — un lien conditionnel devient une entrée permanente à état progressif (« Encore 2 commandes pour donner ton avis »). Ordre des sections (ADR 0059) : carte gérant → cadeau qui attend ou carte « Mes points » → photo → Mes points (si un cadeau occupe le haut) → jetons → installation → équipe (si active) → tuiles d'accès → Mes tickets.
_Avoid_ : page d'accueil (vague), menu (réservé au catalogue).

**Tuile d'accès** :
Petite tuile permanente du hub membre (grille compacte 2×2) : icône + label + **micro-état** (« 2 paliers atteints », « 3ᵉ/12 »). Jamais de grande carte empilée. Tuiles (ADR 0059) : Cadeaux d'équipe · Classement (si la compétition n'est pas masquée) · Mon resto. « Mes points » est une carte à part entière au-dessus.
_Avoid_ : carte (réservé aux grandes sections du dashboard), widget.

**Carte gérant** :
Carte en position 0 du dashboard membre, visible uniquement par l'owner du resto courant : « Vous êtes le gérant de ce restaurant → Console ». Le pont membre → admin.
_Avoid_ : bannière admin.

**Mode plateforme** :
État de la console admin quand le viewer est super-admin mais pas owner du resto : bandeau « 🛠️ Mode plateforme — vous consultez [resto] · ← Retour à la plateforme ». Mêmes pouvoirs que le gérant (outil de support) — seule la signalétique change.
_Avoid_ : mode support, impersonation (le super-admin agit en son nom).

**Refus parlant** :
Tout refus d'autorisation redirige avec `?reason=…` et la page d'atterrissage affiche un bandeau clair (« Cette section est réservée aux restaurateurs », « Ta demande est en cours d'examen »). Jamais de redirection silencieuse vers `/join`.
_Avoid_ : page d'erreur (pas de nouvelle page — un bandeau contextuel).

**Onboarding visiteur** *(ADR 0040, assoupli par ADR 0045, converti par ADR 0048, prolongé par ADR 0049)* :
La valeur d'abord, le compte au premier ticket. Un visiteur (QR scanné, pas de compte) arrive sur la vitrine (le tour de bienvenue en modal a été retiré — ADR 0044), navigue librement, photographie son ticket — l'aperçu OCR tourne tout de suite (non authentifié, bridé par IP, ADR 0045) et affiche **l'écran de gain** (ci-dessous) — et c'est à l'ENVOI que le compte est demandé (« réclame ton cadeau », Google en un tap d'abord). La photo attend sur l'appareil (IndexedDB, 24 h) et la soumission reprend seule après connexion (`?resume=1`). Le cadeau continue de payer les demandes suivantes — app, notifications, équipe (voir **Feuille post-ticket**). Un membre qui rescanne le QR arrive directement sur son dashboard.
_Avoid_ : mode invité (pas de points en suspens sur session anonyme), mur de connexion, « garde tes points » comme argument du compte quand un cadeau est atteint (c'est le cadeau qui paie la demande — ADR 0048).

**Écran de gain** *(ADR 0048)* :
L'état « photo lue » de l'écran ticket côté visiteur (`TicketGainCard`) — **l'écran de conversion du parcours**. Dit ce que le ticket VAUT avant que quoi que ce soit ne soit demandé, dans cet ordre : les **points** en très gros, puis le **cadeau de couche 1 nommé et illustré** (« Ton cadeau : X · À récupérer au comptoir ») ou, sous le premier palier, la **distance nommée** au prochain (« Prochain cadeau — Y » + barre), puis le **montant relu** en petit (« Lu sur ton ticket : 36,10 € »). Couche 1 seulement : c'est la seule due sans équipe (ADR 0034) et la seule qu'aucun verrou invisible ne coupe. Séquence du parcours : **gain → compte → app → notifications → équipes**, chaque demande payée par le cadeau déjà gagné.
_Avoid_ : « Scan réussi » / « Montant détecté » (l'ancien libellé — une preuve technique, pas un argument), « points gagnés » (dire « points sur ce ticket » : rien n'est crédité avant validation), « validé »/« vérifié »/« automatique »/« instantané » (ADR 0008), tout seuil ou écart chiffré vers le palier suivant (ADR 0007/0028).

**Feuille post-ticket** *(ADR 0049, complète ADR 0038)* :
La feuille (`PostTicketSheet`) qui propose **l'app puis les notifications** sur l'écran de résultat du ticket — donc **après le compte ET après la soumission** : sur iOS, ajouter le site à l'écran d'accueil crée un conteneur de stockage séparé de Safari, où la photo en attente (IndexedDB) ne suit pas. Tant que le serveur n'a pas le ticket, quitter Safari le perd. Chaque ligne est **payée par le cadeau déjà gagné** — « pour **récupérer** ton {cadeau} à ta prochaine visite », « pour **savoir quand** il t'attend » — et retombe sur un libellé neutre quand aucun cadeau n'est nommé. Portée : **une fois par visite** (clé `sessionStorage`), plus une fois par appareil ; « Plus tard » et un tap sur le fond ne valent que pour la visite, seule une réponse explicite (dialogue natif annulé, ou « C'est fait ✅ » sur le chemin manuel iOS) est définitive. Passe **avant** la question d'équipe, et la libère même quand elle ne s'ouvre pas. La **carte d'installation permanente** (ADR 0038) reste le rattrapage et n'est jamais silencée par un refus.
_Avoid_ : « une fois par appareil » (c'était le bug — un tap à côté consommait la seule proposition du parcours) ; proposer l'app avant le compte ou avant l'envoi du ticket (perte de ticket sur iOS) ; « Et maintenant ? » comme titre (un menu, pas un argument) ; interrupteur ou accent rouge sur cet écran (ADR 0048 §7).

**Carte de la vitrine** *(ADR 0062, remplace les ADR 0042/0043)* :
La carte « Ce que ton ticket te rapporte » de la vitrine publique (`/r/[id]`, cible des QR) : le **cadeau d'accueil** nommé (« {article} offert — pour ton premier ticket »), **des points à chaque ticket** avec trois articles du catalogue (photo et prix en points, repères ≈ 1, 3 et 6 tickets moyens), et **des cadeaux d'équipe** là où l'établissement a des paliers d'équipe. Jamais d'euro ni de taux de points.
_Avoid_ : un article tiré au hasard par tranche de prix (ancien aperçu), promettre des points sans ticket.

**Membres (écran plateforme)** :
Liste nominative complète des membres (nom, email, inscription, équipe, points, dernière activité, nb commandes) — **réservée au super-admin** (la plateforme est l'unique responsable de traitement, ADR 0025). Accessible depuis `/platform` et depuis la console d'un resto en mode plateforme.
_Avoid_ : CRM, fichier client, annuaire.

**Mes clients (écran resto)** :
Liste d'activité **pseudonymisée** des membres d'un établissement pour son restaurateur : prénom/pseudo, équipe, points, nb commandes, dernière visite. **Jamais** email/téléphone, **jamais** d'export (ADR 0025 : le resto ne reçoit pas de coordonnées ; il agit via le ciblage broadcast). Entrée dédiée en sidebar, section Fidélisation.
_Avoid_ : fichier client, export clients, contacts.

**Vue simple / vue pro** *(ADR 0064)* :
Les deux affichages de la console restaurateur, sur les **mêmes pages et les mêmes droits**. La **vue simple**, par défaut, a cinq onglets — Idées · Stats · Tickets · Annonces · Plus (ADR 0064 amendé par l'ADR 0089) — en bas de l'écran sur téléphone, en colonne sur ordinateur ; « Plus » liste tout le reste, en mots de restaurateur. L'onglet **Stats** montre les chiffres de la période selon le forfait (ADR 0064 amendé le 2026-11-14) ; l'ancien accueil simple s'appelle **Ta progression** (`/admin/<id>/progression`). La **vue pro** est la console complète (quatre sections, tableau de bord détaillé du mois). Préférence d'affichage par appareil (cookie `console_vue`), jamais un droit.
_Avoid_ : mode simple/expert, console allégée (rien n'est retiré, tout est dans « Plus »), « Broadcasts » (on dit « Annonces »).

**Étape du parcours** *(ADR 0064)* :
Où en est un établissement, **déduit de ses tickets**, jamais saisi : **Lancer** (moins de 10 tickets validés), **Prendre le rythme** (moins de 100 tickets validés sur 90 jours — la fenêtre de la page Opportunités), **Faire grandir** (les idées ont de quoi se calculer). L'accueil de la vue simple pousse une seule prochaine étape, propre à l'étape.
_Avoid_ : niveau (réservé aux paliers de l'objectif), statut (réservé au statut établissement `pending`/`active`), onboarding (l'inscription partenaire est un autre parcours).

**Objectif du jour** *(ADR 0064)* :
Nombre de tickets **reçus** (validés ou en attente) à atteindre dans la journée belge. Règle : le premier palier (3, 4, 5, 6, 8, 10, 12, 15, 20…) pas encore tenu **5 jours sur les 7 derniers** ; le tenir 5 jours sur 7 fait passer au suivant, une mauvaise semaine le fait redescendre. Pas de série de jours d'affilée : un objectif qui monte la casserait à qui garde son rythme.
_Avoid_ : quota (subi), série/streak, objectif CA (le chiffre d'affaires ne se pilote pas à la journée ; le « Seuil CA restaurant » est une autre notion).

**Liste de lancement** *(ADR 0064)* :
Les quatre gestes de l'étape « Lancer » — logo, menu et coûts, QR affiché, 10 premiers tickets — **cochés par les données** (logo en base, articles avec prix de revient, arrivées anonymes sur la vitrine, tickets validés), jamais à la main. Le QR de l'équipe en salle n'en fait pas partie : c'est la **première tâche « À faire »** de l'accueil, à toutes les étapes, tant que moins de 3 QR sont actifs (ADR 0064, amendement).
_Avoid_ : checklist d'onboarding (l'inscription partenaire `become-a-partner` est antérieure), tutoriel.

**Audit gratuit** *(ADR 0071)* :
Appel à l'action principal de la landing restaurateurs (`/audit-gratuit`) : le prospect choisit son établissement (suggestions Google, 19 communes de Bruxelles), voit l'**analyse en direct** (six étapes cochées quand leur donnée est arrivée, ses vrais voisins, avis et photos sous la ligne verte), reçoit une **note rapide** sur 100, puis laisse son numéro WhatsApp pour recevoir le **rapport complet** (l'audit de l'ADR 0069, relu par l'équipe). Chaque analyse est une **demande** (`audit_leads`), gardée même sans numéro.
_Avoid_ : scan (réservé au ticket côté membre, et « scanner » est banni des textes membres), grader, lead magnet (jargon interne), « score provisoire » en gros (une ligne suffit : « Score rapide, affiné dans le rapport complet »).

**Registre de la landing restaurateurs** *(2026-09-26)* :
La landing prospects (`/`, `components/restaurateurs/**`, y compris les maquettes de console qu'elle affiche) et le bandeau restaurateur de `/secteurs` s'écrivent en **impersonnel** : « le comptoir », « les clients », « l'établissement ». Le lecteur peut être le dirigeant d'un groupe de plusieurs établissements — registre professionnel pour tous. Vouvoiement seulement si une adresse directe est inévitable. Les écrans membres, et leurs reproductions dans la visite guidée (écrans client de `TourScreens`), restent tutoyés ; les écrans console de la visite passent en impersonnel.
_Avoid_ : tutoiement (« ton comptoir », « tes clients », « lance-toi ») sur une page prospect.

---

### Qualité & retours *(ADR 0023 — proposé)*

**Retour** :
Message qu'un membre adresse à **son** établissement dans le canal qualité privé, en choisissant une **intention** — un **encouragement** ou un **signalement**, jamais mitigé. Rattaché à une commande validée (anti-faux-avis). Donnée personnelle du membre (export / effacement, ADR 0022).
_Avoid_ : avis (réservé à l'avis Google public), note, review, commentaire (le commentaire n'est qu'un champ optionnel du retour).

**Encouragement** :
Retour **positif**. Le **prénom** du membre est visible par le restaurateur — c'est ce qui crée le lien. Nourrit le baromètre côté positif.
_Avoid_ : like, avis positif.

**Signalement** :
Retour **négatif** (précision de commande, attente, qualité/température, accueil). **Anonyme par défaut** vis-à-vis du restaurateur (le membre peut toujours forcer l'anonymat) ; contexte **grossi** (jour + créneau, jamais le Bestelnummer ni la minute) pour ne pas ré-identifier. Le membre peut demander à être recontacté (opt-in par incident) via un fil **médié par la plateforme**.
_Avoid_ : plainte / réclamation (usage oral toléré, mais « signalement » est le terme canonique — moins accusatoire), avis négatif.

**Baromètre de confiance** :
Lecture qualité d'un établissement **réservée au restaurateur** (jamais exposée au client — miroir de l'ADR 0007). **Ce n'est pas une note chiffrée** : un **état** (vert / orange / rouge) + une **tendance** (vs période précédente) + une **décomposition** actionnable (encouragements vs signalements, axes récurrents, taux de réponse). « Pas assez de signaux » tant que les retours sont trop peu nombreux.
_Avoid_ : score (réservé au **score communautaire**), score de confiance, note, grade, notation.

**Service recovery** :
Réponse du restaurateur à un signalement, via un **fil médié par la plateforme** — il **ne reçoit jamais** le numéro/email du membre. Transforme un mécontentement en relation réparée.
_Avoid_ : SAV, réclamation, support.

### Prestataires *(ADR 0084 — accepté le 2026-10-19 ; paiement par virement, amendé le 2026-10-23)*

**Prestataire** :
Professionnel indépendant (vidéaste, photographe, graphiste, imprimeur) invité par la plateforme à exécuter des **missions** pour des restaurateurs. Rôle distinct du restaurateur et du membre : aucun siège d'établissement, il ne voit que ses missions. Espace `/prestataire`.
_Avoid_ : freelance, fournisseur (réservé aux fournisseurs de marchandises), agence.

**Mission** :
Une commande de contenu d'un restaurateur à un prestataire, de la demande au versement, avec ses états tracés (`mission_events`). Un restaurateur ne « commande » pas : il **réserve** un prestataire.
_Avoid_ : commande (réservé aux commandes directes des membres, ADR 0008), projet, job.

**Brief** :
Les réponses du restaurateur aux questions du métier choisi (cases à cocher d'abord, précisions libres en dernier, pièces jointes). **Verrouillé** à l'envoi : tout changement ensuite est une **demande de modification** chiffrée par le prestataire.
_Avoid_ : cahier des charges, demande, ticket (réservé à la photo de ticket de caisse).

**Devis** :
Prix, durée, contenu inclus et exclu proposés par le prestataire sur un brief verrouillé. **Ferme** : le prestataire ne le relève pas parce qu'il a sous-estimé.
_Avoid_ : offre, estimation.

**Prix du devis / Prix payé** :
Le prestataire reçoit 87,5 % du **prix du devis**. Le restaurateur paie ce prix (plans Gratuit et Croissance) ou 92,5 % de ce prix (plan Pro). La commission de Boosteats est **comprise** : jamais une ligne séparée côté restaurateur. Montants en euros côté restaurateur et plateforme uniquement, **jamais côté membre** (ADR 0007).
_Avoid_ : frais de service, commission affichée au restaurateur.

**Messagerie (d'une mission)** :
Le fil d'écriture entre le restaurateur et le prestataire, dans la mission. Gardé en entier ; numéros, e-mails et liens de messagerie masqués tant que le travail n'a pas commencé.
_Avoid_ : chat, DM, conversation (réservé aux échanges avec un membre, ADR 0025).

**Bon à tirer (BAT)** :
L'épreuve d'une impression que l'imprimeur envoie avant d'imprimer. Le restaurateur la vérifie point par point et la **signe de son nom** (ou demande des corrections, deux tours). Signé, c'est exactement ce qui sera imprimé : plus d'annulation, le solde est dû, une erreur visible n'est pas réimprimée gratuitement.
_Avoid_ : maquette, épreuve de validation, devis (réservé au prix du prestataire).

**Métier d'atelier** :
Un métier sans date de tournage (graphiste, imprimeur) : le restaurateur indique pour quand il veut son travail, le prestataire commence quand il le décide (« Je commence »). Annulation gratuite avant le début, l'acompte reste au prestataire ensuite. S'oppose au **métier de tournage** (vidéaste, photographe), lié par une date.
_Avoid_ : métier créatif, studio.

**Revenus (du prestataire)** :
L'écran où le prestataire voit ce qu'il **reçoit** (sa part figée, jamais le prix du devis comme gain) : à venir, en attente d'une décision, à verser, versé. Avant Stripe, Boosteats verse à la main.
_Avoid_ : gains, salaire, facture (la facture est un autre document).

**Profil (du prestataire)** :
La fiche que le restaurateur lit avant de confier un brief : ce que le prestataire fait **et ne fait pas**, matériel, zone, langues, exemples de travaux. Sans coordonnées : tout passe par la plateforme.
_Avoid_ : portfolio (réservé aux exemples de travaux), CV, annonce.

**Avis (d'une mission)** :
La note de 1 à 5 (et un mot) donnée une fois la livraison validée. Celle du restaurateur est publique, sans son nom, la moyenne n'apparaît qu'à partir de trois avis ; celle du prestataire est privée, lue par Boosteats seul. Définitif, masquable par la plateforme.
_Avoid_ : témoignage, review, étoiles (ne pas confondre avec la note Google d'un restaurant).

**Demande de modification** :
Un changement demandé par le restaurateur au brief verrouillé, après l'acceptation du devis et jusqu'à 7 jours avant le tournage. Le prestataire la chiffre (un **supplément**, éventuellement nul) ou la refuse avec sa raison ; le restaurateur accepte ou non. Une à la fois, deux au total ; refus ou silence : le brief d'origine tient.
_Avoid_ : avenant, changement de dernière minute, retouche (réservé aux tours de retours après la livraison).

**Compte-rendu de tournage** :
Fiche remplie à la fin du jour J, validée par les deux parties (arrivée réelle, durée, éléments manquants). Pièce de référence d'un **litige**.
_Avoid_ : rapport, feuille de route.

**Proposition créative** :
Une idée de tournage proposée par le prestataire après la date bloquée : titre, idée en quelques phrases, ce qu'il faut prévoir sur place, un exemple en lien. Par série de 2 ou 3, la première est celle qu'il **recommande** ; le restaurateur en choisit une (verrouillée), sinon la première est **retenue d'office** à J-2. Une seule nouvelle série possible, avec une raison par idée refusée.
_Avoid_ : pitch, concept (réservé à l'écran « idée retenue » côté équipe), variante.

**Pièce jointe** :
Un fichier joint au brief, à une idée de tournage ou à une retouche (25 Mo au plus). Format utile seulement, contenu vérifié, espace privé, téléchargement forcé. Une livraison n'est PAS une pièce jointe : elle reste un lien de téléchargement.
_Avoid_ : upload, document (réservé aux documents légaux), livrable.

**Règles du jeu** :
Les règles du module Prestataires, écrites dans le produit et acceptées par case à cocher : par le restaurateur à chaque brief envoyé, par le prestataire une fois par version avant son premier devis. Elles portent une **version** ; l'acceptation garde laquelle.
_Avoid_ : conditions générales (réservé au contrat juridique relu par un juriste), charte.

**Message d'équipe** :
Texte généré à partir du brief que le restaurateur partage à son équipe **au moins 7 jours avant** le tournage (qui est présent, uniforme, plats, contact sur place).
_Avoid_ : consigne, mémo.

---

### La brigade *(ADR 0089)*

**Brigade** :
Les sept **assistants** marketing de Boosteats qui préparent des **idées** pour un établissement ; le gérant les valide en cinq minutes par jour. Le nombre d'assistants dépend du forfait (ADR 0070).
_Avoid_ : IA, robot, bot, agent (côté restaurateur — « agent » ne vit que dans le code : `lib/agents/`) ; seule exception, le titre de la landing (`components/restaurateurs/Hero.tsx`) dit « 7 agents IA », décidé par Mehdi le 2026-11-05.

**Assistant** :
Un personnage de la brigade, un poste chacun : **Léa** inscrit les clients et gère les cadeaux · **Hugo** relance les clients · **Chloé** suit les chiffres · **Emma** lance et gère les publicités en ligne (Gratuit) · **Louis** répond aux avis Google (Croissance) · **Nina** crée un site qui donne envie de commander, et reçoit les commandes du site (ADR 0099 §8) · **Max** améliore votre visibilité sur Google (Pro, Nina et Max **en pilote** avec quelques établissements — jamais présentés comme disponibles pour tous). Jamais présenté comme une personne de l'équipe. Jamais vu par un membre.
_Avoid_ : employé, conseiller, coach.

**Idée** :
Une proposition toute prête d'un assistant (ou de l'équipe, « préparée par l'équipe »), enregistrée dans `agent_proposals` : trois lignes (quoi · pour qui · combien), une estimation en fourchette ou rien, une date limite, un geste joué sur « Oui ». Statuts : proposée, acceptée, refusée, expirée, exécutée, écartée (jamais montrée : sous la barre, plafond de 3 par jour, doublon). Rien ne part et aucun euro n'est dépensé sans « Oui ».

**Barre** *(ADR 0105)* :
Les cinq conditions qu'une idée d'un assistant doit passer avant d'être montrée : une **fiche de jeu** active (mécanisme, source, mesure, `lib/agents/playbook.ts`), un constat lu sur la **caisse** et pas sur les seuls tickets du programme, au moins **50 clients joignables** pour un message aux membres, **rentable** dans le cas bas quand elle coûte, et un type qui réussit au moins **8 fois sur 10** une fois 10 résultats mesurés. Une idée qui rate est écartée « sous la barre », avec la condition ratée. Ne juge pas les idées préparées par l'équipe.
_Avoid_ : score de confiance, filtre IA.

**Fiche de jeu** *(ADR 0105)* :
La carte d'un type d'idée : ce qui produit le gain, pourquoi on y croit (guide officiel, mesure maison), le chiffre qui dira si ça a marché. Statut active, retirée ou tâche. Un type sans fiche ne se montre pas.

**Raison du refus** :
Le choix du gérant quand il dit « Non » à une idée, dans une liste : pas le moment · trop cher · déjà fait · pas pour mon établissement · autre (avec saisie libre, jamais obligatoire). Chaque raison règle ce que la brigade propose ensuite à CET établissement (ADR 0089 §8) : délai avant de reproposer la même idée, type d'idée mis en pause 30 jours, tri par goût. Le gérant lit en une phrase ce qui a été retenu.
_Avoid_ : motif, feedback, commentaire.
_Avoid_ : suggestion, recommandation, tâche, opportunité (la page Opportunités est une **source** des idées de Chloé).

**Réponse de Louis** *(ADR 0089 §9)* :
Le brouillon d'une réponse publique à un avis Google, écrit par Louis pour un avis récent sans réponse et avec un texte. Trois au plus par idée ; le gérant les relit, les modifie ou les écarte avant le « Oui », et l'équipe publie le texte qu'il a validé (tant que l'API Google manque). Jamais de promesse, jamais de nom ni de contact dans la réponse.
_Avoid_ : réponse automatique (il n'y en a pas : tout passe par le « Oui » du gérant).

## Example dialogue

> ⚠️ *Dialogue d'époque Coupe du Monde — les échanges mentionnant « bonus de tour », « avancement », « Belgique en quarts » ou `round_reached` sont obsolètes (ADR 0014). Les notions de double verrou, de couches de récompense, de doublon (Bestelnummer) et de commande directe restent valables. À rafraîchir lors de l'implémentation du pivot.*

> **Dev** : "Je dois afficher le score de la communauté belge avec le bonus — comment je calcule ça ?"
>
> **Expert** : "Tu prends le score communautaire brut — membres × euros validés — et si la Belgique a passé un tour il y a moins de 48h, tu affiches score × 1.5. Mais tu ne stockes rien de différent en base. Et tu affiches 'points', jamais 'euros'."
>
> **Dev** : "Et la récompense en attente d'Ahmed qui vient de commander €30, Belgique en quarts avec score 7 500 — comment je la calcule ?"
>
> **Expert** : "Palier solo : €30 → Finest burger. Bonus communautaire : score 7 500 → tranche 6 000–9 999 → +Finest burger. Récompense d'avancement : Belgique en quarts → +Finest burger. Double verrou vérifié pour le bonus communautaire seulement. Total : 3× Finest burger en attente. C'est ça que tu insères dans pending_rewards."
>
> **Dev** : "Mais le double verrou n'est pas satisfait cette semaine — le bonus communautaire tombe ?"
>
> **Expert** : "Exactement. Le palier solo et la récompense d'avancement restent. Seul le bonus communautaire disparaît. Le client voit un message neutre, jamais la raison."
>
> **Dev** : "Est-ce qu'une commande Uber Eats peut être soumise si le client a un ticket papier ?"
>
> **Expert** : "Non. Peu importe le ticket — si la commande a été passée via une plateforme, elle ne compte pas. C'est la case à cocher obligatoire dans le formulaire de soumission."
>
> **Dev** : "Un client soumet un ticket mais l'OCR ne trouve pas de Bestelnummer — que se passe-t-il ?"
>
> **Expert** : "La commande passe en file admin (status pending). L'admin la voit dans /admin/orders et valide ou rejette manuellement. Le client voit 'Vérification en cours' sans délai artificiel supplémentaire — il sera notifié quand c'est traité."
