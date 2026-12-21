-- Payments & Finance (owner): advance / part / final payments, close a lead after the final payment
ALTER TABLE lead_payments DROP CONSTRAINT IF EXISTS lead_payments_method_check;
ALTER TABLE lead_payments ADD CONSTRAINT lead_payments_method_check CHECK (method IN ('cash','online','upi','card','bank','other'));
ALTER TABLE lead_payments ADD COLUMN IF NOT EXISTS kind VARCHAR(10) NOT NULL DEFAULT 'part';
ALTER TABLE lead_payments DROP CONSTRAINT IF EXISTS lead_payments_kind_check;
ALTER TABLE lead_payments ADD CONSTRAINT lead_payments_kind_check CHECK (kind IN ('advance','part','final'));
CREATE INDEX IF NOT EXISTS idx_lp_paid ON lead_payments (paid_on);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP(0) NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS closed_by INTEGER NULL;
-- + owner-only permissions: Payments & Finance page, undo a completed stage
INSERT INTO permissions (code, module, name, sort) VALUES ('finance.view', 'finance', 'Payments & Finance summary', 17), ('leads.undo_stage', 'leads', 'Undo a completed production stage', 18) ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id) SELECT 1, id FROM permissions WHERE code IN ('finance.view', 'leads.undo_stage') ON CONFLICT DO NOTHING;
