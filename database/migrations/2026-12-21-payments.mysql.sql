-- Payments & Finance (owner): advance / part / final payments, close a lead after the final payment
ALTER TABLE lead_payments
  MODIFY method VARCHAR(10) NOT NULL DEFAULT 'cash',
  ADD COLUMN kind VARCHAR(10) NOT NULL DEFAULT 'part' AFTER amount,
  ADD KEY idx_lp_paid (paid_on);
ALTER TABLE leads
  ADD COLUMN closed_at DATETIME NULL AFTER copied_from_lead_id,
  ADD COLUMN closed_by INT UNSIGNED NULL AFTER closed_at;
-- + owner-only permissions: Payments & Finance page, undo a completed stage
INSERT IGNORE INTO permissions (code, module, name, sort) VALUES ('finance.view', 'finance', 'Payments & Finance summary', 17), ('leads.undo_stage', 'leads', 'Undo a completed production stage', 18);
INSERT IGNORE INTO role_permissions (role_id, permission_id) SELECT 1, id FROM permissions WHERE code IN ('finance.view', 'leads.undo_stage');
