-- ============================================================
-- La commande planifiée : choisir son heure de retrait (ADR 0109)
--
-- À APPLIQUER APRÈS 20261113-2330-site-orders.sql, 20261120-2000-site-orders-member.sql,
-- 20261123-1000-site-order-points.sql et 20261126-2300-site-page-settings.sql (vérifié en tête).
-- ⚠️ Ne JAMAIS rejouer 20261123-1000 après celle-ci (elle remettrait l'ancien crédit des points), ni 20260918-0420.
--
--   site_orders.pickup_at     l'heure de retrait demandée ; vide = « dès que possible ».
--   site_orders.kitchen_at    l'heure de lancement en cuisine (retrait moins le temps de préparation), figée à l'envoi.
--                             « Dès que possible » = l'heure d'envoi (valeur par défaut de la base).
--   site_orders.sent_closed   commande à l'avance envoyée restaurant fermé (la trace de l'ADR 0109).
--   déclencheur               deux commandes à l'avance en cours au plus par compte et par restaurant, même sur deux envois
--                             au même instant (une commande reçue ou prête, retrait il y a moins de 24 h ou à venir).
--   credit_site_order_points  le « même repas » qu'un ticket de caisse court, pour une commande à l'avance, de 6 h avant le
--                             RETRAIT (heure demandée ou remise, la plus tôt) à 6 h après la remise. Inchangé sinon.
--   site_page_settings        prep_minutes (20 si vide), planning_off (couper les commandes à l'avance), confirmed_days (jours
--                             fériés que le gérant confirme ouverts). AJOUTÉES EN DERNIER : leur présence dit au code que tout
--                             le reste est en place.
--
-- `order_day` devient le jour de RETRAIT (écrit par l'application) : le numéro est unique parmi les commandes servies ce jour-là.
-- RLS déjà activée sans policy sur les deux tables : service role uniquement, rien à changer.
--
-- Sans cette migration : les commandes à l'avance n'existent pas (ni proposées, ni acceptées) ; la commande « dès que
-- possible » est inchangée.
--
-- Idempotente, non cassante. À APPLIQUER À LA MAIN dans l'éditeur SQL Supabase.
-- ============================================================

DO $$
BEGIN
  IF to_regclass('public.site_orders') IS NULL THEN
    RAISE EXCEPTION 'Applique d''abord docs/migrations/20261113-2330-site-orders.sql';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'site_orders' AND column_name = 'member_id'
  ) THEN
    RAISE EXCEPTION 'Applique d''abord docs/migrations/20261120-2000-site-orders-member.sql';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'credit_site_order_points') THEN
    RAISE EXCEPTION 'Applique d''abord docs/migrations/20261123-1000-site-order-points.sql';
  END IF;
  IF to_regclass('public.site_page_settings') IS NULL THEN
    RAISE EXCEPTION 'Applique d''abord docs/migrations/20261126-2300-site-page-settings.sql';
  END IF;
END $$;

-- 1. Les heures d'une commande ---------------------------------------------------------------------------------------------------
ALTER TABLE site_orders ADD COLUMN IF NOT EXISTS pickup_at TIMESTAMPTZ;
ALTER TABLE site_orders ADD COLUMN IF NOT EXISTS kitchen_at TIMESTAMPTZ;
-- Les commandes déjà là sont des « dès que possible » : lancées à leur envoi.
UPDATE site_orders SET kitchen_at = created_at WHERE kitchen_at IS NULL;
-- Posé APRÈS l'ajout : un défaut mis à la création de la colonne aurait daté les anciennes commandes d'aujourd'hui.
ALTER TABLE site_orders ALTER COLUMN kitchen_at SET DEFAULT NOW();
ALTER TABLE site_orders ADD COLUMN IF NOT EXISTS sent_closed BOOLEAN;

ALTER TABLE site_orders DROP CONSTRAINT IF EXISTS site_orders_pickup_check;
ALTER TABLE site_orders ADD CONSTRAINT site_orders_pickup_check
  CHECK (pickup_at IS NULL OR (kitchen_at IS NOT NULL AND kitchen_at <= pickup_at));

-- La console lit les commandes ouvertes par heure de lancement ; la purge et le rapport lisent l'heure de retrait.
CREATE INDEX IF NOT EXISTS site_orders_open_kitchen_idx ON site_orders (restaurant_id, kitchen_at DESC) WHERE status IN ('recue', 'prete');
CREATE INDEX IF NOT EXISTS site_orders_pickup_idx ON site_orders (restaurant_id, pickup_at) WHERE pickup_at IS NOT NULL;

COMMENT ON COLUMN site_orders.pickup_at IS 'Heure de retrait demandée (ADR 0109). Vide = dès que possible. Une demande : le restaurant ne l''a pas « acceptée ».';
COMMENT ON COLUMN site_orders.kitchen_at IS 'Lancement en cuisine : retrait moins le temps de préparation, figé à l''envoi ; envoi pour « dès que possible ».';

-- 2. Deux commandes à l'avance en cours au plus -------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION limit_open_planned_site_orders()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.pickup_at IS NULL OR NEW.member_id IS NULL THEN RETURN NEW; END IF;
  -- Deux envois au même instant passent l'un après l'autre : le second voit le premier.
  PERFORM pg_advisory_xact_lock(hashtext('site_orders_planned:' || NEW.restaurant_id || ':' || NEW.member_id::text));
  IF (
    SELECT COUNT(*) FROM site_orders
    WHERE restaurant_id = NEW.restaurant_id
      AND member_id = NEW.member_id
      AND status IN ('recue', 'prete')
      AND pickup_at > NOW() - INTERVAL '24 hours'
  ) >= 2 THEN
    RAISE EXCEPTION 'site_orders_planned_limit' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION limit_open_planned_site_orders() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_site_order_planned_limit ON site_orders;
CREATE TRIGGER on_site_order_planned_limit
  BEFORE INSERT ON site_orders
  FOR EACH ROW
  WHEN (NEW.pickup_at IS NOT NULL)
  EXECUTE FUNCTION limit_open_planned_site_orders();

-- 3. Le crédit des points : le « même repas » autour du retrait ------------------------------------------------------------------
-- Sans cela, une commande passée deux jours à l'avance serait mise à 0 point par n'importe quel ticket validé entre-temps.
CREATE OR REPLACE FUNCTION credit_site_order_points(p_site_order_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_member     UUID;
  v_restaurant TEXT;
  v_total      INTEGER;
  v_status     TEXT;
  v_created    TIMESTAMPTZ;
  v_picked     TIMESTAMPTZ;
  v_pickup     TIMESTAMPTZ;
  v_from       TIMESTAMPTZ;
  v_points     INTEGER;
  v_near       BOOLEAN;
  v_delta      INTEGER;
  v_inserted   INTEGER;
BEGIN
  SELECT member_id, restaurant_id, total_cents, status, created_at, picked_up_at, pickup_at
    INTO v_member, v_restaurant, v_total, v_status, v_created, v_picked, v_pickup
  FROM site_orders WHERE id = p_site_order_id;
  IF NOT FOUND OR v_status <> 'retiree' OR v_member IS NULL THEN RETURN 0; END IF;

  v_points := personal_points_for_order(v_total / 100.0);
  IF v_points <= 0 THEN RETURN 0; END IF;

  -- « Dès que possible » : à partir de l'envoi. À l'avance : à partir du retrait, l'heure demandée ou la remise, la plus tôt.
  v_from := CASE WHEN v_pickup IS NULL THEN v_created ELSE LEAST(v_pickup, COALESCE(v_picked, NOW())) END;

  -- Le même repas déjà compté par un ticket de caisse (ADR 0108 §5) : 6 heures avant ce moment, 6 heures après la remise.
  SELECT EXISTS (
    SELECT 1 FROM orders o
    WHERE o.user_id = v_member
      AND o.restaurant_id = v_restaurant
      AND o.status = 'validated'   -- seulement un ticket DÉJÀ validé : un ticket en attente pourrait être refusé, et le client ne gagnerait alors rien des deux côtés
      AND o.created_at BETWEEN v_from - INTERVAL '6 hours' AND COALESCE(v_picked, NOW()) + INTERVAL '6 hours'
  ) INTO v_near;
  v_delta := CASE WHEN v_near THEN 0 ELSE v_points END;

  INSERT INTO point_transactions (user_id, restaurant_id, delta, reason, site_order_id, available_at)
  VALUES (
    v_member, v_restaurant, v_delta, 'site_order_points', p_site_order_id,
    CASE WHEN v_near THEN NULL ELSE COALESCE(v_picked, NOW()) + INTERVAL '4 hours' END
  )
  ON CONFLICT (site_order_id) WHERE reason = 'site_order_points' DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN CASE WHEN v_inserted > 0 THEN v_delta ELSE 0 END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION credit_site_order_points(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION credit_site_order_points(UUID) TO service_role;

-- 4. Les réglages du restaurant — EN DERNIER (leur présence active la planification) ----------------------------------------------
ALTER TABLE site_page_settings ADD COLUMN IF NOT EXISTS prep_minutes INTEGER CHECK (prep_minutes IS NULL OR prep_minutes BETWEEN 5 AND 180);
ALTER TABLE site_page_settings ADD COLUMN IF NOT EXISTS confirmed_days JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(confirmed_days) = 'array');
ALTER TABLE site_page_settings ADD COLUMN IF NOT EXISTS planning_off BOOLEAN NOT NULL DEFAULT FALSE;

-- ── Vérification ──────────────────────────────────────────────────────────
--   SELECT column_name FROM information_schema.columns WHERE table_name = 'site_orders' AND column_name IN ('pickup_at', 'kitchen_at', 'sent_closed');  -- 3 lignes
--   SELECT tgname FROM pg_trigger WHERE tgname IN ('on_site_order_planned_limit', 'on_site_order_pickup_points');   -- 2 lignes
--   SELECT COUNT(*) FROM site_orders WHERE kitchen_at IS NULL;   -- 0
