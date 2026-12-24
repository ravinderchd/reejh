-- =====================================================================
--  Reejh Closet: CLEAR CUSTOMERS + LEADS, SET ALL STOCK TO 0 (MySQL / MariaDB, phpMyAdmin → SQL)
--
--  Removes: customers and leads (measurements, colours, design notes, stages, ticks,
--           photo records, payments, fabric planned for orders), lead / stock alerts,
--           and every stock movement, so every fabric and lace item now shows 0 in stock.
--  Keeps:   the fabric & lace items themselves (names, colours, photos, low-stock levels),
--           users and passwords, roles, categories, stages, measurement fields, settings,
--           and the history log.
--  Lead numbers start again at LS-0001.
--
--  CANNOT BE UNDONE. Take a backup first: phpMyAdmin → your database → Export → Go.
--  Order photo files stay on the server: delete the folder  public_html/crm/uploads/leads
--  in File Manager afterwards (keep uploads/materials: those are the fabric photos).
-- =====================================================================

SET FOREIGN_KEY_CHECKS = 0;

-- customers and leads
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

-- stock to 0: the stock figure is the sum of its movements, so no movements = 0
TRUNCATE TABLE stock_transactions;
TRUNCATE TABLE stock_daily;

-- alerts about the removed leads and the old stock levels
DELETE FROM notifications WHERE ref_type IN ('lead', 'material') OR type IN ('low_stock', 'delivery_due', 'delivery_overdue');

-- next lead is LS-0001 again
UPDATE counters SET next_value = 1 WHERE name = 'lead';

SET FOREIGN_KEY_CHECKS = 1;

-- check: customers, leads and movements 0; stock items kept, each with 0 available
SELECT 'customers' AS what, COUNT(*) AS how_many FROM customers
UNION ALL SELECT 'leads', COUNT(*) FROM leads
UNION ALL SELECT 'stock movements', COUNT(*) FROM stock_transactions
UNION ALL SELECT 'stock items kept', COUNT(*) FROM materials
UNION ALL SELECT 'items with stock above 0', COUNT(*) FROM v_material_stock WHERE available_stock <> 0;
