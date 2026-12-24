-- =====================================================================
--  Reejh Closet: CLEAR ALL BUSINESS DATA (MySQL / MariaDB, phpMyAdmin → SQL or Import)
--
--  Removes: customers, leads (measurements, colours, design notes, stages, checks, photos records),
--           payments, fabric & lace stock items and every stock movement, alerts, history / audit log.
--  Keeps:   users and their passwords, roles and permissions, product categories, stages,
--           measurement fields, stock categories and all settings.
--  Lead numbers start again at LS-0001.
--
--  CANNOT BE UNDONE. Take a backup first: phpMyAdmin → your database → Export → Go.
--  Photo files stay on the server: delete the folder  public_html/crm/uploads/leads  (and uploads/materials)
--  in File Manager afterwards.
-- =====================================================================

SET FOREIGN_KEY_CHECKS = 0;

TRUNCATE TABLE lead_checks;
TRUNCATE TABLE lead_payments;
TRUNCATE TABLE lead_attachments;
TRUNCATE TABLE lead_materials;
TRUNCATE TABLE lead_design;
TRUNCATE TABLE lead_colors;
TRUNCATE TABLE lead_measurements;
TRUNCATE TABLE lead_stages;
TRUNCATE TABLE leads;
TRUNCATE TABLE customers;

TRUNCATE TABLE stock_daily;
TRUNCATE TABLE stock_transactions;
TRUNCATE TABLE materials;

TRUNCATE TABLE notifications;
TRUNCATE TABLE audit_log;

-- everyone signs in again (old sessions pointed at deleted history)
TRUNCATE TABLE refresh_tokens;

-- next lead is LS-0001 again
UPDATE counters SET next_value = 1 WHERE name = 'lead';

SET FOREIGN_KEY_CHECKS = 1;

-- what is left (should be 0 for each)
SELECT 'customers' AS what, COUNT(*) AS rows_left FROM customers
UNION ALL SELECT 'leads', COUNT(*) FROM leads
UNION ALL SELECT 'payments', COUNT(*) FROM lead_payments
UNION ALL SELECT 'stock items', COUNT(*) FROM materials
UNION ALL SELECT 'stock movements', COUNT(*) FROM stock_transactions
UNION ALL SELECT 'users kept', COUNT(*) FROM users;
