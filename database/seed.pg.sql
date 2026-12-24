-- GENERATED from seed.sql by make-pg-seed.php — edit seed.sql, then re-run the script.
SET TIME ZONE 'Asia/Kolkata';
-- =====================================================================
--  Reejh Closet — seed / master data
--  Everything here is editable by the Owner from Settings later.
-- =====================================================================


-- ---------- Roles ----------
INSERT INTO roles (id, code, name, description) VALUES
 (1, 'owner',   'Owner',   'Full access to everything, including permanent delete and settings'),
 (2, 'manager', 'Manager', 'Daily operations: leads, customers, measurements, stock usage. No permanent delete'),
 (3, 'staff',   'Staff',   'View and update leads. No stock information');

-- ---------- Permissions ----------
INSERT INTO permissions (code, module, name, sort) VALUES
 ('leads.view',        'leads',     'View & search leads',                     10),
 ('leads.view_all',    'leads',     'See all leads (not only the ones assigned to them)', 19),
 ('leads.assign',      'leads',     'Assign leads to a tailor / staff member', 19),
 ('leads.create',      'leads',     'Create leads',                            11),
 ('leads.update',      'leads',     'Update leads, measurements, stages',      12),
 ('leads.reuse',       'leads',     'Reuse old order as new lead',             13),
 ('leads.delete',      'leads',     'Delete / cancel leads (soft delete)',     14),
 ('leads.print',       'leads',     'Print / PDF lead sheet',                  15),
 ('leads.view_amount', 'leads',     'See order amount & payments',             16),
 ('leads.undo_stage',  'leads',     'Undo a completed production stage',       18),
 ('finance.view',      'finance',   'Payments & Finance summary',              17),
 ('customers.view',    'customers', 'View customers & order history',          20),
 ('customers.create',  'customers', 'Add customers',                           21),
 ('customers.update',  'customers', 'Edit customers',                          22),
 ('customers.delete',  'customers', 'Delete customers (soft delete)',          23),
 ('stock.view',        'stock',     'View fabric & lace stock sheets',         30),
 ('stock.add',         'stock',     'Add stock (purchase / return)',           31),
 ('stock.use',         'stock',     'Record stock usage / reserve for order',  32),
 ('stock.adjust',      'stock',     'Adjust, remove or void stock entries',    33),
 ('stock.export',      'stock',     'Export / print stock sheets',             34),
 ('materials.manage',  'stock',     'Add / edit / delete fabric & lace types and categories', 35),
 ('catalog.manage',    'settings',  'Manage product categories, measurement fields, stages', 40),
 ('reports.view',      'reports',   'View lead & delivery reports',            50),
 ('reports.stock',     'reports',   'View daily & complete stock reports',     51),
 ('users.manage',      'admin',     'Manage users & permissions',              60),
 ('settings.manage',   'admin',     'Change system settings',                  61),
 ('audit.view',        'admin',     'View audit log',                          62),
 ('records.restore',   'admin',     'Restore deleted records',                 63),
 ('records.purge',     'admin',     'Permanently delete records',              64),
 ('website.manage',    'website',   'Manage the public website (pictures, texts, gallery, enquiries)', 70);

-- Owner: everything
INSERT INTO role_permissions (role_id, permission_id) SELECT 1, id FROM permissions;

-- Manager
INSERT INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions WHERE code IN (
 'leads.view','leads.view_all','leads.assign','leads.create','leads.update','leads.reuse','leads.print',
 'customers.view','customers.create','customers.update',
 'stock.view','stock.add','stock.use','stock.export',
 'reports.view','reports.stock');

-- Staff (no stock). leads.create left OFF until the client confirms (open question #1)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions WHERE code IN (
 'leads.view','leads.update','leads.print','customers.view');

-- ---------- Owner account (temporary password: Reejh@2026 — forced change on first login) ----------
INSERT INTO users (role_id, name, username, password_hash, must_change_password) VALUES
 (1, 'Owner', 'owner', '$2y$10$jXptlHWGpXMJYImVZlm2Aejje4t9gRorQ2PbxvBK3N9VGMc6N5jT6', 1);

-- ---------- Settings ----------
INSERT INTO settings ("key", "value", description) VALUES
 ('business_name',        'Reejh Closet',   'Shown on screens and printouts'),
 ('business_phone',       '',               'Shown on printouts'),
 ('business_address',     '',               'Shown on printouts'),
 ('timezone',             'Asia/Kolkata',   'System time zone'),
 ('measurement_unit',     'in',             'Measurements are in inches'),
 ('delivery_alert_days',  '3',              'Alert when delivery is within N days'),
 ('stage_alert_hours',    '24',             'Alert when an order has not moved to the next step for N hours'),
 ('alert_emails',         '',               'Extra email addresses for step alerts (comma separated)'),
 ('default_min_qty_metre','5',              'Default low-stock level for metre items'),
 ('default_min_qty_piece','2',              'Default low-stock level for piece items'),
 ('allow_negative_stock', '0',              '1 = Owner may record usage beyond available stock'),
 ('reserve_converts_at',  'fabric_selection','Stage at which reserved fabric becomes used (open question #5)'),
 ('print_hide_phone',     '1',              'Hide customer phone on workshop copies');

-- ---------- Counters ----------
INSERT INTO counters (name, prefix, next_value, pad) VALUES ('lead', 'LS-', 1, 4);

-- ---------- Collections & product categories ----------
INSERT INTO collections (id, code, name, sort) VALUES (1,'adult','Adult Collection',1), (2,'kids','Kids Collection',2);

INSERT INTO product_categories (collection_id, name, has_custom_type, sort)
SELECT c.id, x.name, x.custom, x.sort
FROM collections c
CROSS JOIN (
  SELECT 'Lehenga' AS name, 0 AS custom, 1 AS sort UNION ALL
  SELECT 'Salwar Style Suit', 0, 2  UNION ALL
  SELECT 'Sharara Suit',      0, 3  UNION ALL
  SELECT 'Garara Suit',       0, 4  UNION ALL
  SELECT 'Anarkali Suit',     0, 5  UNION ALL
  SELECT 'Co-ord Set',        0, 6  UNION ALL
  SELECT 'Pant Palazzo Suit', 0, 7  UNION ALL
  SELECT 'Kurti',             0, 8  UNION ALL
  SELECT 'Others',            1, 9  UNION ALL   -- shawls, shirts ... (Type column)
  SELECT 'Special Items',     1, 10             -- Type column
) x;

-- ---------- Production stages ----------
INSERT INTO stages (code, name, sort, has_tracking, color) VALUES
 ('fabric_selection', 'Fabric Selection',     1, 0, '#E7B4C3'),
 ('dye',              'Dye',                  2, 0, '#D98AA3'),
 ('work',             'Hand / Machine Work',  3, 0, '#C2577A'),
 ('lining_laces',     'Lining & Laces',       4, 0, '#A8436A'),
 ('stitching',        'Stitching (Tailor)',   5, 0, '#8E365B'),
 ('final_check',      'Final Check',          6, 0, '#7B2D4F'),
 ('shipping',         'Shipping',             7, 1, '#5A1F3A');

-- ---------- Measurement fields (inches) ----------
INSERT INTO measurement_fields (section, code, label, input_type, options, unit, sort, is_system) VALUES
 -- Shirt
 ('shirt','shirt_length',      'Shirt Length',          'number',  NULL,'in', 1,1),
 ('shirt','teera',             'Teera',                 'number',  NULL,'in', 2,1),
 ('shirt','ghera',             'Ghera',                 'number',  NULL,'in', 3,1),
 ('shirt','chest',             'Chest',                 'number',  NULL,'in', 4,1),
 ('shirt','kamar',             'Kamar (Waist)',         'number',  NULL,'in', 5,1),
 ('shirt','hip',               'Hip',                   'number',  NULL,'in', 6,1),
 ('shirt','silaye',            'Silaye',                'number',  NULL,'in', 7,1),
 ('shirt','shoulder',          'Shoulder',              'number',  NULL,'in', 8,1),
 ('shirt','bicep',             'Bicep',                 'number',  NULL,'in', 9,1),
 ('shirt','arm_length',        'Arm / Sleeve Length',   'number',  NULL,'in',10,1),
 ('shirt','arm_width',         'Arm / Sleeve Width',    'number',  NULL,'in',11,1),
 ('shirt','armhole',           'Armhole',               'number',  NULL,'in',12,1),
 ('shirt','arm_style',         'Arm Style',             'text',    NULL,NULL,13,1),
 ('shirt','front_neck',        'Front Neck',            'number',  NULL,'in',14,1),
 ('shirt','front_neck_style',  'Front Neck Style',      'text',    NULL,NULL,15,1),
 ('shirt','back_neck',         'Back Neck',             'number',  NULL,'in',16,1),
 ('shirt','back_neck_style',   'Back Neck Style',       'text',    NULL,NULL,17,1),
 ('shirt','zip',               'Zip',                   'yesno',   NULL,NULL,18,1),
 ('shirt','plates',            'Plates',                'yesno',   NULL,NULL,19,1),
 ('shirt','shirt_patti',       'Finishing Patti / Piping on Shirt','yesno',NULL,NULL,20,1),
 ('shirt','shirt_lace',        'Lace on Shirt',         'yesno',   NULL,NULL,21,1),
 ('shirt','shirt_latkan',      'Latkan on Shirt',       'yesno',   NULL,NULL,22,1),
 ('shirt','shirt_specs',       'Shirt Specifications',  'longtext',NULL,NULL,23,1),
 -- Bottom
 ('bottom','bottom_type',      'Bottom Type',           'select',
    json_build_array('Heavy','Medium','Simple','Straight','Farshi','Pant Palazzo','Sharara','Garara'),NULL,1,1),
 ('bottom','bottom_length',    'Bottom Length',         'number',  NULL,'in', 2,1),
 ('bottom','belt',             'Belt',                  'number',  NULL,'in', 3,1),
 ('bottom','assan',            'Assan',                 'number',  NULL,'in', 4,1),
 ('bottom','thigh',            'Thigh',                 'number',  NULL,'in', 5,1),
 ('bottom','garara_frills',    'Garara Frills',         'number',  NULL,'in', 6,1),
 ('bottom','flair',            'Lehenga / Sharara Flair','number', NULL,'in', 7,1),
 ('bottom','ponche_style',     'Ponche Style',          'text',    NULL,NULL, 8,1),
 ('bottom','ponche_length',    'Ponche Length',         'number',  NULL,'in', 9,1),
 ('bottom','ponche_width',     'Ponche Width',          'number',  NULL,'in',10,1),
 ('bottom','bottom_attachment','Bottom Attachment',     'select',  json_build_array('Elastic','Nala'),NULL,11,1),
 ('bottom','bottom_lace',      'Lace on Bottom',        'yesno',   NULL,NULL,12,1),
 ('bottom','bottom_patti',     'Finishing Patti on Bottom','yesno',NULL,NULL,13,1),
 ('bottom','bottom_specs',     'Bottom Specifications', 'longtext',NULL,NULL,14,1),
 -- Dupatta
 ('dupatta','dupatta_length',  'Dupatta Length',        'number',  NULL,'in', 1,1),
 ('dupatta','dye_style',       'Dye Style',             'text',    NULL,NULL, 2,1),
 ('dupatta','dupatta_lace',    'Lace on Dupatta',       'yesno',   NULL,NULL, 3,1),
 ('dupatta','dupatta_patti',   'Finishing Patti on Dupatta','yesno',NULL,NULL,4,1),
 ('dupatta','dupatta_latkan',  'Latkan on Dupatta',     'yesno',   NULL,NULL, 5,1),
 ('dupatta','dupatta_specs',   'Dupatta Specifications','longtext',NULL,NULL, 6,1),
 -- Other (from the PDF list, hidden-by-default candidates)
 ('other','salwar_length',     'Salwar Length',         'number',  NULL,'in', 1,1),
 ('other','pant_length',       'Pant Length',           'number',  NULL,'in', 2,1),
 ('other','palazzo_length',    'Palazzo Length',        'number',  NULL,'in', 3,1),
 ('other','other_measurements','Other Measurements',    'longtext',NULL,NULL, 4,1);

-- ---------- Material categories ----------
INSERT INTO material_categories (kind, name, sort) VALUES
 ('fabric','Silk',1), ('fabric','Georgette',2), ('fabric','Cotton',3), ('fabric','Crepe',4),
 ('fabric','Velvet',5), ('fabric','Pashmina',6), ('fabric','Lining',7), ('fabric','Other',99),
 ('lace','Gota',1), ('lace','Zari',2), ('lace','Embroidered',3), ('lace','Cotton Lace',4),
 ('lace','Latkan / Tassel',5), ('lace','Finishing Patti / Piping',6), ('lace','Other',99);

-- ---------- Fabric types named in the docs (stock starts at 0; enter OPENING later) ----------
INSERT INTO materials (kind, category_id, name, unit, min_qty)
SELECT 'fabric', c.id, x.name, 'metre', 5
FROM (
  SELECT 'Crepe Silk' AS name, 'Crepe' AS cat UNION ALL
  SELECT 'Georgette',        'Georgette' UNION ALL
  SELECT 'Cotton',           'Cotton'    UNION ALL
  SELECT 'Raw Silk',         'Silk'      UNION ALL
  SELECT 'Gabardine Silk',   'Silk'      UNION ALL
  SELECT 'Pashmina',         'Pashmina'  UNION ALL
  SELECT 'Velvet',           'Velvet'
) x
JOIN material_categories c ON c.kind = 'fabric' AND c.name = x.cat;

-- explicit ids above: move the identity counters past them
SELECT setval(pg_get_serial_sequence('roles','id'), (SELECT MAX(id) FROM roles));
SELECT setval(pg_get_serial_sequence('collections','id'), (SELECT MAX(id) FROM collections));
