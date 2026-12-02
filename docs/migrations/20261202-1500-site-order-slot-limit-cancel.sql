-- ============================================================
-- Commande planifiée : une limite par créneau et l'annulation par le client (ADR 0109 §8)
--
-- À APPLIQUER APRÈS 20261130-1500-site-order-planning.sql (vérifié en tête).
--
--   site_orders.cancelled_by   qui a annulé : 'client' ou 'restaurant' ; vide pour l'existant (lu comme « restaurant »).
--   déclencheur                au plus `site_page_settings.slot_max` commandes planifiées non annulées pour un même retrait
--                              (même instant), même sur deux envois au même instant (verrou par restaurant et créneau).
--   site_page_settings.slot_max  la limite par quart d'heure, 1 à 50 ; vide = aucune limite. AJOUTÉE EN DERNIER : sa présence
--                              dit au code que tout le reste est en place.
--
-- Sans cette migration : aucune limite proposée ni appliquée, pas de bouton d'annulation pour le client ; tout le reste est
-- inchangé. L'annulation par le client ne crédite jamais de points : le crédit exige l'état « retirée » (migration 20261130-1500).
--
-- Idempotente, non cassante. À APPLIQUER À LA MAIN dans l'éditeur SQL Supabase.
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'site_orders' AND column_name = 'kitchen_at'
  ) THEN
    RAISE EXCEPTION 'Applique d''abord docs/migrations/20261130-1500-site-order-planning.sql';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'site_page_settings' AND column_name = 'planning_off'
  ) THEN
    RAISE EXCEPTION 'Applique d''abord docs/migrations/20261130-1500-site-order-planning.sql';
  END IF;
END $$;

-- 1. Qui a annulé ----------------------------------------------------------------------------------------------------------------
ALTER TABLE site_orders ADD COLUMN IF NOT EXISTS cancelled_by TEXT;
ALTER TABLE site_orders DROP CONSTRAINT IF EXISTS site_orders_cancelled_by_check;
ALTER TABLE site_orders ADD CONSTRAINT site_orders_cancelled_by_check CHECK (cancelled_by IS NULL OR cancelled_by IN ('client', 'restaurant'));
COMMENT ON COLUMN site_orders.cancelled_by IS 'Qui a annulé la commande (ADR 0109 §8) : client ou restaurant. Vide pour l''existant.';

-- 2. Une limite par créneau ---------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION limit_slot_site_orders()
RETURNS TRIGGER AS $$
DECLARE
  v_max INTEGER;
BEGIN
  IF NEW.pickup_at IS NULL THEN RETURN NEW; END IF;
  SELECT slot_max INTO v_max FROM site_page_settings WHERE restaurant_id = NEW.restaurant_id;
  IF v_max IS NULL THEN RETURN NEW; END IF;
  -- Deux envois au même créneau passent l'un après l'autre : le second voit le premier.
  PERFORM pg_advisory_xact_lock(hashtext('site_orders_slot:' || NEW.restaurant_id || ':' || NEW.pickup_at::text));
  IF (
    SELECT COUNT(*) FROM site_orders
    WHERE restaurant_id = NEW.restaurant_id
      AND pickup_at = NEW.pickup_at
      AND status <> 'annulee'
  ) >= v_max THEN
    RAISE EXCEPTION 'site_orders_slot_full' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION limit_slot_site_orders() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_site_order_slot_limit ON site_orders;
CREATE TRIGGER on_site_order_slot_limit
  BEFORE INSERT ON site_orders
  FOR EACH ROW
  WHEN (NEW.pickup_at IS NOT NULL)
  EXECUTE FUNCTION limit_slot_site_orders();

-- 3. Le réglage — EN DERNIER (sa présence active la limite et l'annulation) --------------------------------------------------------
ALTER TABLE site_page_settings ADD COLUMN IF NOT EXISTS slot_max INTEGER CHECK (slot_max IS NULL OR slot_max BETWEEN 1 AND 50);

-- ── Vérification ──────────────────────────────────────────────────────────
--   SELECT column_name FROM information_schema.columns WHERE (table_name, column_name) IN (('site_orders', 'cancelled_by'), ('site_page_settings', 'slot_max'));  -- 2 lignes
--   SELECT tgname FROM pg_trigger WHERE tgname IN ('on_site_order_slot_limit', 'on_site_order_planned_limit');   -- 2 lignes
