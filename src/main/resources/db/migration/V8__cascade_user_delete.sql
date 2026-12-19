-- Deleting an account (DELETE /api/account) is one DELETE FROM app_users: the database removes the
-- user's consumption, deliveries and stock levels with it (user_identities already cascades, V6).
-- Production was created by Hibernate before Flyway, so its foreign keys have generated names; they are
-- looked up instead of dropped by name, and recreated with fixed names.
DO $$
DECLARE
    fk RECORD;
BEGIN
    FOR fk IN
        SELECT c.conrelid::regclass AS table_name, c.conname
        FROM pg_constraint c
        WHERE c.contype = 'f'
          AND c.confrelid = 'app_users'::regclass
          AND c.conrelid IN ('pellet_entries'::regclass, 'pellet_deliveries'::regclass, 'stock_levels'::regclass)
    LOOP
        EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', fk.table_name, fk.conname);
    END LOOP;
END $$;

ALTER TABLE pellet_entries
    ADD CONSTRAINT fk_pellet_entries_user FOREIGN KEY (user_id) REFERENCES app_users (id) ON DELETE CASCADE;
ALTER TABLE pellet_deliveries
    ADD CONSTRAINT fk_pellet_deliveries_user FOREIGN KEY (user_id) REFERENCES app_users (id) ON DELETE CASCADE;
ALTER TABLE stock_levels
    ADD CONSTRAINT fk_stock_levels_user FOREIGN KEY (user_id) REFERENCES app_users (id) ON DELETE CASCADE;
