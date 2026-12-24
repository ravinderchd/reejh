-- Who may assign a lead to a tailor / staff member (Owner + Manager)
INSERT IGNORE INTO permissions (code, module, name, sort) VALUES
 ('leads.assign', 'leads', 'Assign leads to a tailor / staff member', 19);
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code = 'leads.assign'
 WHERE r.code IN ('owner', 'manager');
