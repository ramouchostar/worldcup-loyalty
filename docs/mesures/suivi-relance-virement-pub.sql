-- ============================================================
-- Suivi des RELANCES DE VIREMENT de la Pub (ADR 0086 §2, amendé le 2026-12-03) — LECTURE SEULE.
-- Un virement attendu est relancé à J+2 et J+5 (e-mail + notification console), ou à la main
-- depuis /platform/pub.
--
-- Ce qui dirait que la règle est fausse :
-- * après 5 avis relancés, moins d'un sur trois payé ou annulé dans les 7 jours qui suivent la
--   relance → la relance ne sert à rien : appeler le restaurateur plutôt que l'écrire ;
-- * plus de la moitié des notifications « Aucun appareil abonné » → la notification n'atteint
--   personne : faire activer les alertes au gérant (carte « Recevoir les alertes ») ;
-- * un e-mail `pub_payment_reminder` en « failed » ou « bounced » → adresse à corriger.
-- ============================================================

-- 1. Chaque avis relancé : relances, puis ce qu'est devenue la demande.
SELECT n.restaurant_id,
       n.structured_ref,
       n.kind,
       n.created_at::date                          AS avis_le,
       count(a.id)                                 AS relances,
       max(a.created_at)::date                     AS derniere_relance,
       r.status                                    AS etat_demande,
       n.confirmed_at::date                        AS paye_le,
       r.cancelled_at::date                        AS annule_le
FROM ad_payment_notices n
JOIN ad_requests r ON r.id = n.request_id
LEFT JOIN ad_alerts a ON a.kind = 'payment_reminder' AND a.ref = n.id::text AND a.ok
GROUP BY n.id, r.id
HAVING count(a.id) > 0
ORDER BY n.created_at DESC;

-- 2. Les envois au journal : e-mail et notification, par état.
SELECT channel, status, coalesce(error, '') AS erreur, count(*) AS envois
FROM message_sends
WHERE message_key = 'pub_payment_reminder'
GROUP BY 1, 2, 3
ORDER BY 1, 2;
