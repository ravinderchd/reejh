-- Who may assign a lead to a tailor / staff member (Owner + Manager)
INSERT INTO permissions (code, module, name, sort) VALUES
 ('leads.assign', 'leads', 'Assign leads to a tailor / staff member', 19)
ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code = 'leads.assign'
 WHERE r.code IN ('owner', 'manager')
ON CONFLICT DO NOTHING;
