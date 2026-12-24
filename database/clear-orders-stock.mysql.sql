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

-- Works even where the server ignores "foreign key checks off" (Hostinger did).
-- Safe to run again if an earlier try stopped half way.

-- 1. stock to 0: the stock figure is the sum of its movements, so no movements = 0.
--    Nothing points at these two tables, so they can be emptied first.
TRUNCATE TABLE stock_transactions;
TRUNCATE TABLE stock_daily;

-- 2. everything that belongs to a lead, then the leads, then the customers
DELETE FROM lead_checks;
DELETE FROM lead_payments;
DELETE FROM lead_attachments;
DELETE FROM lead_materials;
DELETE FROM lead_design;
DELETE FROM lead_colors;
DELETE FROM lead_measurements;
DELETE FROM lead_stages;
UPDATE leads SET copied_from_lead_id = NULL;
DELETE FROM leads;
DELETE FROM customers;

-- 3. new rows start again at 1
ALTER TABLE lead_payments    AUTO_INCREMENT = 1;
ALTER TABLE lead_attachments AUTO_INCREMENT = 1;
ALTER TABLE lead_materials   AUTO_INCREMENT = 1;
ALTER TABLE lead_colors      AUTO_INCREMENT = 1;
ALTER TABLE lead_stages      AUTO_INCREMENT = 1;
ALTER TABLE leads            AUTO_INCREMENT = 1;
ALTER TABLE customers        AUTO_INCREMENT = 1;

-- 4. alerts about the removed leads and the old stock levels
DELETE FROM notifications WHERE ref_type IN ('lead', 'material') OR type IN ('low_stock', 'delivery_due', 'delivery_overdue');

-- 5. next lead is LS-0001 again
UPDATE counters SET next_value = 1 WHERE name = 'lead';

-- check: customers, leads and movements 0; stock items kept, each with 0 available
SELECT 'customers' AS what, COUNT(*) AS how_many FROM customers
UNION ALL SELECT 'leads', COUNT(*) FROM leads
UNION ALL SELECT 'stock movements', COUNT(*) FROM stock_transactions
UNION ALL SELECT 'stock items kept', COUNT(*) FROM materials
UNION ALL SELECT 'items with stock above 0', COUNT(*) FROM v_material_stock WHERE available_stock <> 0;
