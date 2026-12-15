-- Liens directs vers un plat (ADR 0111 §1, « ?plat=<identifiant> ») : les liens des articles, des offres et des messages mènent-ils
-- à un plat qui existe encore ? Table site_order_refusals, motifs `plat_lien_ouvert` (la fiche s'est ouverte) et `plat_lien_absent`
-- (plat retiré, caché, sans prix ou identifiant inconnu : la page s'est ouverte avec une phrase). Des compteurs, aucune donnée du client.
-- Les robots et les aperçus de liens ne chargent pas la page (elle lit la carte dans le navigateur) : ils ne sont pas comptés.
-- Seuil : plus d'un lien sur cinq qui tombe sur « absent » = les articles ou les offres citent des plats qui disparaissent de la carte
-- (ou un constructeur de lien a changé) : relire lib/restaurant-posts/auto/ et lib/site-offers/.
SELECT
  restaurant_id,
  COUNT(*) FILTER (WHERE reason = 'plat_lien_ouvert')  AS ouverts,
  COUNT(*) FILTER (WHERE reason = 'plat_lien_absent')  AS absents,
  ROUND(100.0 * COUNT(*) FILTER (WHERE reason = 'plat_lien_absent')
        / NULLIF(COUNT(*), 0))                         AS pct_absents,
  MIN(created_at)::date                                AS depuis
FROM site_order_refusals
WHERE reason IN ('plat_lien_ouvert', 'plat_lien_absent') AND created_at >= NOW() - INTERVAL '28 days'
GROUP BY 1
ORDER BY absents DESC;
