-- Lead checks: "Checked" ticks on notes / measurements / colours, a "verified" tick to complete each stage,
-- and lead visibility (only Owner + Manager see every lead; others see the leads assigned to them)
ALTER TABLE lead_stages ADD COLUMN verified_by INT UNSIGNED NULL, ADD COLUMN verified_at DATETIME NULL;
CREATE TABLE IF NOT EXISTS lead_checks (
  lead_id    INT UNSIGNED NOT NULL,
  item_key   VARCHAR(80)  NOT NULL,
  checked_by INT UNSIGNED NULL,
  checked_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (lead_id, item_key),
  CONSTRAINT fk_lck_lead FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
) ENGINE=InnoDB;
INSERT IGNORE INTO permissions (code, module, name, sort) VALUES
 ('leads.view_all', 'leads', 'See all leads (not only the ones assigned to them)', 19);
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code = 'leads.view_all'
 WHERE r.code IN ('owner', 'manager');
