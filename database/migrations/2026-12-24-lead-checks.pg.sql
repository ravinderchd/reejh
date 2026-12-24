-- Lead checks: "Checked" ticks on notes / measurements / colours, a "verified" tick to complete each stage,
-- and lead visibility (only Owner + Manager see every lead; others see the leads assigned to them)
ALTER TABLE lead_stages ADD COLUMN IF NOT EXISTS verified_by INTEGER NULL;
ALTER TABLE lead_stages ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP(0) NULL;
CREATE TABLE IF NOT EXISTS lead_checks (
  lead_id    INTEGER      NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  item_key   VARCHAR(80)  NOT NULL,
  checked_by INTEGER      NULL,
  checked_at TIMESTAMP(0) NOT NULL DEFAULT LOCALTIMESTAMP(0),
  PRIMARY KEY (lead_id, item_key)
);
INSERT INTO permissions (code, module, name, sort) VALUES
 ('leads.view_all', 'leads', 'See all leads (not only the ones assigned to them)', 19)
ON CONFLICT (code) DO NOTHING;
-- Owner and Manager see every lead
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code = 'leads.view_all'
 WHERE r.code IN ('owner', 'manager')
ON CONFLICT DO NOTHING;
