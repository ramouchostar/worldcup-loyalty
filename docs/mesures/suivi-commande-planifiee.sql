-- Suivi de la commande planifiée (ADR 0109, « Trace », ADR 0065). À lancer en lecture seule dans l'éditeur SQL de Supabase,
-- après la migration 20261130-1500. « Planifiée » = `pickup_at` rempli. Aucune donnée du client n'est lue.
-- Les seuils sont des défauts à recalibrer.

-- A. Part des commandes envoyées RESTAURANT FERMÉ, sur toutes les commandes reçues depuis l'activation (28 derniers jours).
-- Seuil : sous une sur vingt après un mois, la fonction ne sert pas.
SELECT
  restaurant_id,
  COUNT(*)                                                                     AS commandes,
  COUNT(*) FILTER (WHERE pickup_at IS NOT NULL)                                AS a_l_avance,
  COUNT(*) FILTER (WHERE sent_closed)                                          AS envoyees_ferme,
  ROUND(100.0 * COUNT(*) FILTER (WHERE sent_closed) / NULLIF(COUNT(*), 0))     AS pct_envoyees_ferme,
  MIN(created_at)::date                                                        AS depuis
FROM site_orders
WHERE created_at >= NOW() - INTERVAL '28 days'
GROUP BY 1
ORDER BY commandes DESC;

-- B. Les planifiées jamais retirées, encore « reçues » à leur heure, prêtes à l'heure (retraits passés depuis plus de 24 h).
-- Seuils : jamais retirées au-delà d'une sur dix = raccourcir l'horizon ou rappeler le client ; encore « reçues » à l'heure de
-- retrait au-delà d'une sur vingt = le restaurant n'est pas prévenu à temps ; prêtes à l'heure sous quatre sur cinq = revoir le
-- temps de préparation ou limiter les commandes par créneau.
SELECT
  restaurant_id,
  COUNT(*)                                                                     AS planifiees_passees,
  COUNT(*) FILTER (WHERE status = 'retiree')                                   AS retirees,
  COUNT(*) FILTER (WHERE status = 'annulee')                                   AS annulees,
  COUNT(*) FILTER (WHERE status IN ('recue', 'prete'))                         AS jamais_cloturees,
  ROUND(100.0 * COUNT(*) FILTER (WHERE status <> 'retiree') / NULLIF(COUNT(*), 0))  AS pct_jamais_retirees,
  -- « Encore reçue à l'heure » : jamais prête, ou prête après l'heure, sans avoir été annulée avant.
  COUNT(*) FILTER (WHERE (ready_at IS NULL OR ready_at > pickup_at) AND (cancelled_at IS NULL OR cancelled_at > pickup_at))      AS encore_recues_a_l_heure,
  ROUND(100.0 * COUNT(*) FILTER (WHERE (ready_at IS NULL OR ready_at > pickup_at) AND (cancelled_at IS NULL OR cancelled_at > pickup_at)) / NULLIF(COUNT(*), 0)) AS pct_encore_recues,
  COUNT(*) FILTER (WHERE status <> 'annulee' AND ready_at <= pickup_at)        AS pretes_a_l_heure,
  ROUND(100.0 * COUNT(*) FILTER (WHERE status <> 'annulee' AND ready_at <= pickup_at) / NULLIF(COUNT(*) FILTER (WHERE status <> 'annulee'), 0)) AS pct_pretes_a_l_heure
FROM site_orders
WHERE pickup_at IS NOT NULL AND pickup_at < NOW() - INTERVAL '24 hours' AND pickup_at >= NOW() - INTERVAL '56 days'
GROUP BY 1
ORDER BY planifiees_passees DESC;

-- C. Les planifiées annulées par le restaurant, par raison (la console propose des raisons toutes faites, le texte reste libre).
-- À lire : « Fermé à cette heure-là » ou « Horaires affichés faux » = les horaires montrés sont faux, à corriger avec lui.
SELECT
  restaurant_id,
  COALESCE(cancel_reason, '(sans raison)')                                     AS raison,
  COUNT(*)                                                                     AS annulees,
  COUNT(*) FILTER (WHERE cancelled_at < kitchen_at)                            AS avant_le_lancement
FROM site_orders
WHERE status = 'annulee' AND pickup_at IS NOT NULL AND cancelled_at >= NOW() - INTERVAL '56 days'
GROUP BY 1, 2
ORDER BY 1, annulees DESC;

-- D. Les refus propres aux heures (compteurs sans donnée du client, dans site_order_refusals).
--   heure_indisponible   l'heure demandée n'est plus proposée (trop proche, restaurant fermé depuis, page restée ouverte) ;
--   ferme                aucune commande possible ;
--   horaires_inconnus    ni la fiche ni le restaurant ne donnent d'horaires ;
--   planifiees_max       troisième commande à venir du même compte ;
--   planification_fermee coupée ou pas activée au moment de l'envoi ;
--   telephone            numéro absent ou illisible.
-- Seuil : plus d'un « heure_indisponible » pour dix commandes à l'avance = la page propose des heures que le serveur refuse
-- (délai de connexion trop long, ou calcul qui diverge) : à chercher.
SELECT
  restaurant_id,
  reason                                                                       AS motif,
  COUNT(*)                                                                     AS refus,
  MAX(created_at)                                                              AS derniere_fois
FROM site_order_refusals
WHERE reason IN ('heure_indisponible', 'ferme', 'horaires_inconnus', 'planifiees_max', 'planification_fermee', 'telephone')
  AND created_at >= NOW() - INTERVAL '28 days'
GROUP BY 1, 2
ORDER BY 1, refus DESC;

-- E. Le restaurant est-il prévenu ? Un e-mail par commande à l'avance (message_sends, clé site_order_planned), et les motifs
-- comptés quand rien n'est parti. Seuil : une seule commande sans e-mail parti ou délivré est à traiter le jour même.
SELECT
  o.restaurant_id,
  COUNT(*)                                                                     AS planifiees,
  (SELECT COUNT(*) FROM message_sends m WHERE m.message_key = 'site_order_planned' AND m.restaurant_id = o.restaurant_id AND m.status IN ('sent', 'delivered') AND m.created_at >= NOW() - INTERVAL '28 days')   AS emails_partis,
  (SELECT COUNT(*) FROM message_sends m WHERE m.message_key = 'site_order_planned' AND m.restaurant_id = o.restaurant_id AND m.status IN ('failed', 'bounced', 'complained') AND m.created_at >= NOW() - INTERVAL '28 days') AS emails_en_echec,
  (SELECT COUNT(*) FROM site_order_refusals r WHERE r.restaurant_id = o.restaurant_id AND r.reason = 'email_planifiee_sans_adresse' AND r.created_at >= NOW() - INTERVAL '28 days')                     AS sans_adresse
FROM site_orders o
WHERE o.pickup_at IS NOT NULL AND o.created_at >= NOW() - INTERVAL '28 days'
GROUP BY 1
ORDER BY planifiees DESC;

-- F. Contrôles : les deux premières lignes DOIVENT rester à 0.
SELECT 'planifiée sans heure de lancement' AS controle, COUNT(*) AS lignes FROM site_orders WHERE pickup_at IS NOT NULL AND kitchen_at IS NULL
UNION ALL
SELECT 'compte avec plus de deux planifiées en cours', COUNT(*) FROM (
  SELECT 1 FROM site_orders
  WHERE pickup_at > NOW() - INTERVAL '24 hours' AND status IN ('recue', 'prete') AND member_id IS NOT NULL
  GROUP BY restaurant_id, member_id HAVING COUNT(*) > 2
) x
UNION ALL
-- Planifiées retirées « sans point » à cause d'un ticket proche (la correction de l'ADR 0109 §6 : doit rester rare).
SELECT 'planifiées retirées à 0 point (ticket proche)', COUNT(*)
FROM site_orders o JOIN point_transactions p ON p.site_order_id = o.id AND p.reason = 'site_order_points'
WHERE o.pickup_at IS NOT NULL AND p.delta = 0;

-- ─── ADR 0109 §8 : la limite par créneau et l'annulation par le client (migration 20261202-1500) ────────────────────────────────

-- G. Les annulations par le client : part des planifiées, et combien de temps avant le lancement en cuisine.
-- Seuil : au-delà d'une planifiée sur cinq annulée par le client, l'horizon est trop long ou le téléphone suffisait ;
-- des annulations dans les 30 dernières minutes avant le lancement = des places perdues.
SELECT
  restaurant_id,
  COUNT(*)                                                                           AS planifiees,
  COUNT(*) FILTER (WHERE status = 'annulee' AND cancelled_by = 'client')             AS annulees_par_le_client,
  ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'annulee' AND cancelled_by = 'client') / NULLIF(COUNT(*), 0), 1) AS pct_annulees_par_le_client,
  COUNT(*) FILTER (WHERE status = 'annulee' AND cancelled_by = 'client' AND kitchen_at - cancelled_at < INTERVAL '30 minutes') AS annulees_dans_les_30_min_avant_lancement,
  COUNT(*) FILTER (WHERE status = 'annulee' AND cancelled_by IS DISTINCT FROM 'client') AS annulees_par_le_restaurant
FROM site_orders
WHERE pickup_at IS NOT NULL AND created_at >= NOW() - INTERVAL '28 days'
GROUP BY 1
ORDER BY planifiees DESC;

-- H. Les refus de l'annulation (« cuisine_commencee » = le client a tardé) et les créneaux pleins refusés.
SELECT restaurant_id, reason, COUNT(*) AS refus
FROM site_order_refusals
WHERE (reason LIKE 'annulation_%' OR reason = 'creneau_complet') AND created_at >= NOW() - INTERVAL '28 days'
GROUP BY 1, 2
ORDER BY 1, refus DESC;

-- I. Les créneaux qui atteignent la limite : si presque tous les créneaux d'un service sont pleins, la limite est trop basse.
SELECT o.restaurant_id, o.pickup_at, COUNT(*) AS commandes, s.slot_max
FROM site_orders o JOIN site_page_settings s ON s.restaurant_id = o.restaurant_id
WHERE o.pickup_at IS NOT NULL AND o.status <> 'annulee' AND s.slot_max IS NOT NULL AND o.created_at >= NOW() - INTERVAL '28 days'
GROUP BY o.restaurant_id, o.pickup_at, s.slot_max
HAVING COUNT(*) >= s.slot_max
ORDER BY o.pickup_at DESC;

-- J. Contrôles : ces lignes DOIVENT rester à 0.
SELECT 'points crédités sur une commande annulée' AS controle, COUNT(*) AS lignes
FROM point_transactions p JOIN site_orders o ON o.id = p.site_order_id
WHERE p.reason = 'site_order_points' AND o.status = 'annulee'
UNION ALL
SELECT 'créneau au-dessus de la limite (commandes prises avant que la limite baisse exclues à la main)', COUNT(*) FROM (
  SELECT 1 FROM site_orders o JOIN site_page_settings s ON s.restaurant_id = o.restaurant_id
  WHERE o.pickup_at > NOW() AND o.status <> 'annulee' AND s.slot_max IS NOT NULL
  GROUP BY o.restaurant_id, o.pickup_at, s.slot_max HAVING COUNT(*) > s.slot_max
) x
UNION ALL
SELECT 'annulée par le client sans heure de retrait', COUNT(*) FROM site_orders WHERE cancelled_by = 'client' AND pickup_at IS NULL;
