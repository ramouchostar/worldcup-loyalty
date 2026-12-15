# ADR 0114 — Une application Android reçoit les commandes du site et les imprime sur l'imprimante du restaurant

**Statut** : Proposé (2026-12-15). Maquettes : https://claude.ai/artifact/3jVo6rjHtwLFbkxJ3jGTjU (privée). Choisit la forme de « l'application relais » que l'[ADR 0107](0107-les-tickets-de-cuisine-sortent-sur-l-imprimante-du-restaurant.md) §1 laissait ouverte (Restent ouverts 6) et tranche le canal de Kraainem, que l'ADR 0107 §13 gardait ouvert jusqu'au ticket d'auto-test. **Complète l'ADR 0107** (§1, §2, §8, §13) ; ne change ni le forfait (§12), ni le secours WhatsApp (§10), ni le contenu des tickets (ADR 0100 §9). Décidé par Omar le 2026-12-04 après l'essai de Kraainem ; **Mehdi pas consulté**. À la rédaction, **aucune application n'est écrite** : cet ADR et les maquettes se valident avant le code. La commande du site reste fermée par `SITE_ORDER_RESTAURANTS` (vide).

## Contexte

**Ce qui a été essayé** (Kraainem, 2026-12-04, rapporté par Omar, photo du ticket). L'imprimante est une **Epson TM-m30II sans suffixe**, sans adresse réseau (ni câble Ethernet), liée en **Bluetooth** à la tablette Android du restaurant, qui porte aussi l'application Uber ; la même imprimante sort les tickets Deliveroo, Uber Eats et Takeaway, chacun venant de son appareil. Elle n'est pas dans la liste « Server Direct Print » d'Epson (ADR 0107 §13). Essai : une page de Boosteats (`/essai-impression.html`, PR #507) ouvre l'application gratuite **Epson TM Print Assistant** par un lien `tmprintassistant://…` qui porte le ticket en XML ePOS-Print. **Un ticket « COMMANDE DU SITE » est sorti** : accents, €, tailles, largeur et coupe corrects, et le retour dans la PWA Boosteats s'est fait sans repasser par Epson.

**Ce qui n'a pas marché pour un usage de tous les jours** (Omar, 2026-12-04, après essai en écran partagé avec Uber) :

- L'écran partagé **ferme des applications** : Android ouvre l'application Epson, puis rouvre Boosteats, et **le premier essai d'impression échoue** (il ouvre l'application Epson), le second marche.
- Chaque ticket demande un **geste** : rien ne sort tout seul quand une commande arrive.
- Le restaurateur doit garder Boosteats **à l'écran** pour entendre le carillon et voir la commande.

Contrainte héritée de l'ADR 0107 §Contexte : notre serveur est sans état, il ne peut pas ouvrir une connexion vers l'imprimante ; **c'est l'appareil du restaurant qui vient chercher ses tickets**. Une page web ne sait pas parler à une imprimante Bluetooth.

**Ce qui est dit mais pas vérifié** : l'imprimante accepte des ordres ESC/POS bruts en Bluetooth (le ticket d'auto-test de Kraainem l'annonce « ESC/POS », micrologiciel 02.17A) ; une imprimante Bluetooth n'accepte souvent **qu'un appareil à la fois** ; l'application d'Uber (ou le mode de liaison qu'elle emploie) peut occuper l'imprimante. **Rien de cela n'a été essayé avec une application à nous.**

## Décision (proposée)

### 1. Une application Android « Boosteats Cuisine », qui reçoit et imprime

Une application Android à nous, installée sur l'appareil qui est déjà à côté de l'imprimante (tablette, téléphone). Elle fait trois choses, et pas une de plus :

1. elle **vient chercher** les tickets en attente chez nous (§3) ;
2. elle les **imprime** sur l'imprimante liée à l'appareil (§4) ;
3. elle **dit au serveur** ce qui est sorti, et dans quel état est l'appareil (§6).

Elle tourne en **service de premier plan** avec une notification fixe (« Boosteats Cuisine : connecté »), pour qu'Android ne l'endorme pas. Elle sonne à l'arrivée d'une commande, comme la console (ADR 0099 §10), **et imprime sans qu'on touche l'écran**. Elle fonctionne **à côté d'Uber** : plus d'écran partagé, plus d'application Epson au milieu.

Elle sert aussi de **récepteur seul** : si l'imprimante est éteinte, elle montre la commande à l'écran et sonne, comme la console aujourd'hui.

### 2. L'application est bête, le serveur décide

Toute la logique reste chez nous, testée en TypeScript : découpage par coin, mise en page (`lib/printing/paper.ts`), repli des caractères, **octets de l'imprimante**. L'application ne reçoit pas un ticket à mettre en page : elle reçoit **les octets ESC/POS déjà prêts** (un nouveau module pur, `lib/printing/escpos.ts`, à côté de `epson.ts`) et les **écrit tels quels** sur la liaison. Raisons : un seul chemin de code pour toutes les marques qui parlent ESC/POS (Epson, Star en mode ESC/POS, Sunmi, beaucoup d'autres) ; une application qu'on met rarement à jour (chaque mise à jour passe par chaque tablette) ; un changement de mise en page se déploie avec le site, pas avec l'application.

La **page de codes** (accents, « € », « œ ») se choisit dans ces octets. Le tableau de repli de l'ADR 0107 §5 s'applique tant qu'un modèle n'a pas imprimé un ticket d'essai correct. À vérifier sur Kraainem : le ticket de l'essai du 2026-12-04 est sorti avec accents par le chemin XML, **pas par les octets bruts**.

### 3. La file : celle de l'ADR 0107 §2, avec un canal « récepteur »

L'ADR 0107 §2 (tables `print_printers` et `print_jobs`) devient **la file de ce canal** ; on y ajoute :

- `print_devices` : l'établissement, un nom (« Tablette cuisine »), le **jeton de l'appareil** (haché), le type d'imprimante liée (`bluetooth`, `integree`, `reseau`), les coins desservis, la version de l'application, la dernière vue et le dernier état (§6), la date de révocation.
- `print_pairing_codes` : code court à usage unique, valable 10 minutes (§5).
- `print_jobs` gagne un `device_id`, un **bail** (l'appareil qui le prend le garde 60 s, puis il peut être repris), le résultat (imprimé, erreur et sa cause) et les octets figés (§4 de l'ADR 0107 : le ticket est une photo).

L'application interroge `/api/print/recepteur` toutes les **3 à 5 secondes** quand l'écran est allumé ; l'intervalle exact et le coût sur Vercel se **mesurent** (ADR 0107 Conséquences). Une notification poussée (Firebase) pour réveiller l'appareil est une amélioration **à décider après mesure**, pas dans cette tranche.

### 4. Un ticket ne sort jamais deux fois sans qu'une personne le décide

Reprise de l'ADR 0107 §8, avec ce qu'une application ajoute :

- Le serveur donne un ticket à **un seul appareil à la fois** (le bail). L'application **note chaque identifiant de ticket imprimé** avant d'accuser réception : si elle plante entre l'impression et l'accusé, elle ne le réimprime pas quand le serveur le lui redonne ; elle l'accuse.
- Un ticket **en attente depuis plus de 15 minutes** n'est **plus imprimé tout seul** (état « abandonné », bandeau rouge et carillon sur la console) : un ticket de cuisine imprimé trop tard est pire qu'un ticket manquant. Les commandes planifiées (ADR 0109) comptent ce délai **depuis leur lancement en cuisine**, pas depuis leur envoi.
- « Réimprimer » est un geste du restaurateur, sur la console **et** sur l'application.

### 5. Un appairage par code, pas de connexion Google

Google refuse la connexion dans une page intégrée à une application. L'application n'a donc **aucune connexion de compte**. Le gérant (ou le manager) ouvre dans la console « Ajouter un appareil », reçoit un **code de 8 caractères** valable 10 minutes, le tape une fois dans l'application, qui reçoit en échange un **jeton propre à cet appareil**, rangé dans le coffre d'Android. Le jeton ne vaut que pour **un établissement** et peut être **révoqué** depuis la console (tablette perdue, restaurant qui part). Rien du compte du restaurateur ne vit sur l'appareil.

### 6. Aucun échec silencieux

À chaque interrogation l'application dit son état : **Bluetooth lié ou non, imprimante répond ou non, version, niveau de batterie**. La console affiche pour chaque appareil « vu il y a 3 s », « hors ligne depuis 4 min », ou la cause (« imprimante éteinte », « plus de papier » quand l'imprimante la donne, « batterie 8 % »). Appareil **hors ligne trois intervalles de suite** ou **un ticket non imprimé deux minutes après la commande** : bandeau rouge et carillon sur la console (ADR 0107 §8). Un refus de Bluetooth par Android (autorisations, économie d'énergie) est un **état nommé**, jamais un silence.

### 7. Les imprimantes que l'application sait servir

Un **pilote par type de liaison**, tous alimentés par les mêmes octets :

1. **Bluetooth classique vers une imprimante Epson ou compatible ESC/POS** : premier pilote, **Kraainem**. L'application **se connecte, imprime, puis relâche** la liaison, pour laisser l'imprimante aux autres appareils (Uber, Deliveroo, Takeaway) ; **à vérifier** qu'elle ne les gêne pas, et eux elle.
2. **Réseau (TCP, port 9100)** : une imprimante déjà sur le réseau du restaurant, sans rien changer à ses réglages. Même application.
3. **Imprimante intégrée** (petites tablettes à imprimante, de type Sunmi ou iMin) : l'application écrit dans l'imprimante de l'appareil. Papier souvent de 58 mm (32 colonnes : `paperLines(ticket, columns)` accepte déjà un nombre de colonnes). **Modèles et prix à vérifier avant tout achat**, jamais écrits ici sur mémoire.

Les pilotes 2 et 3 ne sont **pas** dans la première tranche (§10).

### 8. Pas de nouvel appareil à acheter pour commencer

À Kraainem, l'appareil est la **tablette qui est déjà là**. L'application ne tourne **pas** sur iPad ni iPhone (une autre application, une autre décision). Une imprimante Wi-Fi achetée pour l'occasion (ADR 0107 §13) reste le **repli** si la liaison Bluetooth se montre trop fragile à l'usage.

### 9. Où elle est publiée

**Première tranche : un fichier d'installation** (APK) distribué par un lien que Boosteats donne au restaurateur ; l'appareil demande d'autoriser les « sources inconnues ». Cela suffit pour **un pilote** et n'a aucun coût. **Au-delà de trois établissements**, ou si un restaurateur refuse cette autorisation : publication sur Google Play (compte développeur payant, vérification d'identité, essai fermé). **Décision à prendre par Omar et Mehdi** (Restent ouverts 3) ; aucune démarche n'est faite avant.

Le code vit **dans ce dépôt** (`android/recepteur/`), pas dans un autre : le contrat (octets, API, états) est testé en face du serveur. **Je n'ai pas vérifié que la machine de travail sait compiler une application Android** (SDK, Gradle) : à vérifier avant d'écrire la première ligne (Restent ouverts 1).

### 10. Ordre de construction

1. **Une application d'essai, sans commandes** : appairage par code, liaison Bluetooth, **un ticket d'essai en octets bruts**, sur la Epson de Kraainem, **avec Uber qui imprime à côté**. Terminé quand : le ticket sort avec accents, Uber, Deliveroo et Takeaway impriment toujours juste après, et la tablette redémarrée retrouve sa liaison. Sinon : on s'arrête et on revient à l'ADR 0107 §13 (imprimante Wi-Fi).
2. **Les vraies commandes** : file et bail, service de premier plan, accusés, abandon à 15 minutes, carillon, « Réimprimer ».
3. **L'écran « Appareils » de la console** : ajouter, état, révoquer, ticket de test.
4. **Réseau, puis imprimante intégrée.**

Chaque tranche est une PR, avec ses propres trois lignes du bouclier. La page `/essai-impression.html` (PR #507) est **retirée** avec la première tranche : elle ne sert plus.

## La scène

Le gérant de Kraainem pose sa tablette contre l'imprimante, ouvre « Boosteats Cuisine », tape le code de la console. L'application demande l'autorisation de Bluetooth, trouve l'imprimante, imprime un ticket de test, puis affiche « Connecté ». Il la laisse allumée et la tablette fait ce qu'elle faisait avant (Uber). Quand un client envoie une commande, **la tablette sonne et le ticket sort**, prénom en grand ; la console de l'ordinateur ou du téléphone du gérant montre « imprimé à 12:04 ». Si l'imprimante est éteinte, l'application et la console le disent en rouge et la commande reste lisible à l'écran.

## Trace (ADR 0065)

Délai entre la commande et « imprimé » (médiane et 90e centile ; **seuil : plus de 60 s au 90e centile**) ; tickets en erreur ou abandonnés, **par cause** ; **doublons de papier** (même commande imprimée deux fois sans geste du restaurateur : **seuil : un seul** est un défaut) ; passages manquants et durée hors ligne par appareil et par jour ; part des appareils en **économie d'énergie** qui coupent le service ; version de l'application par appareil (une ancienne version est dite) ; échecs d'appairage ; **gêne pour les autres plateformes** : à Kraainem, le restaurateur le dit, nous ne le voyons pas (question posée à chaque visite). Requêtes dans `docs/mesures/suivi-impression-recepteur.sql`.

## Échos à suivre (ADR 0065)

ADR 0107 §1 (relais), §2 (file), §8, §13, Restent ouverts 1 et 6 ; ADR 0109 (lancement en cuisine = départ du délai de 15 minutes) ; `lib/printing/` (nouveau `escpos.ts`) ; `public/essai-impression.html` (retirée) ; l'écran « Commandes du site » (état des appareils, « Réimprimer ») ; **`CONTEXT.md`** (termes **Récepteur** et **Appareil** : ni le ticket de caisse du programme, ni l'imprimante) ; `CLAUDE.md` (état actuel) ; **la durée de conservation** des octets figés (prénom dans le ticket) : même purge que la commande (ADR 0099 §7, 30 jours) ; les **conditions de la boutique d'applications** si elle est choisie ; la mention de la nouvelle application dans la page de confidentialité (l'application ne collecte rien d'autre que l'état de l'appareil, §6).

## Conséquences

- Le restaurateur n'a plus à garder Boosteats ouvert ni à toucher l'écran ; **un appareil Android reste allumé, chargé et appairé** (chargeur branché : à dire à l'installation).
- **Une application à écrire, signer, distribuer et maintenir** : c'est le vrai coût de cette décision, plus grand que celui d'un adaptateur serveur (ADR 0107 §1). Elle reste petite (§2).
- L'application dépend de **l'économie d'énergie d'Android** : à régler sur chaque tablette (exemption de batterie) et à tester sur une journée complète.
- Un seul **point de panne local** de plus (la tablette) ; la console et le secours WhatsApp (ADR 0107 §10) restent le filet.
- Pas d'iPad ni d'iPhone.

## Alternatives rejetées

- **Garder Epson TM Print Assistant et la PWA** : testé le 2026-12-04, **ça marche** mais le premier essai échoue en écran partagé, chaque ticket demande un geste, la page doit rester à l'écran. Reste utile en **dépannage** (la page d'essai).
- **Achat d'une imprimante Wi-Fi (TM-m30III) par restaurant** : fait une dépense de plus pour un matériel que le restaurateur a déjà ; gardé en repli (§8).
- **Une PWA qui parle directement à l'imprimante (Web Bluetooth)** : le navigateur de la tablette ne donne pas un accès fiable en arrière-plan, la page doit rester ouverte, et on retombe sur le problème du carillon.
- **Un service d'impression tiers** : un intermédiaire de plus avec les prénoms des clients (ADR 0107, alternatives rejetées).
- **Faire mettre le ticket en page par l'application** : une logique de plus à mettre à jour sur chaque tablette (§2).
- **Connexion Google dans l'application** : refusée par Google dans une page intégrée ; l'appairage par code est plus simple pour une tablette de cuisine (§5).

## Restent ouverts

1. **Peut-on compiler une application Android sur la machine de travail** (SDK, Gradle) ? À vérifier avant la première ligne.
2. **Uber, Deliveroo et Takeaway impriment-ils toujours** quand notre application a imprimé juste avant ? **C'est le test de la première tranche.**
3. **APK direct ou Google Play**, et qui possède le compte développeur (Omar et Mehdi).
4. **La page de codes** pour les octets bruts sur la TM-m30II (accents, €, œ).
5. **L'intervalle d'interrogation** et le coût sur Vercel (ADR 0107, Conséquences).
6. **Imprimantes intégrées** : quels modèles, quels prix, qui les fournit. À vérifier avant d'en parler à un restaurateur.
7. **Mehdi** : confirmer cette direction (l'ADR 0107 §12 attend déjà sa confirmation du forfait).
8. **Nom de l'application** et fiche de confidentialité.
