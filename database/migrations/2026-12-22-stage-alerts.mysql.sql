-- Step alerts: order not moved for N hours → app bell + daily email
ALTER TABLE lead_stages ADD COLUMN alert_sent_at DATETIME NULL AFTER note;
INSERT IGNORE INTO settings (`key`, `value`, description) VALUES
 ('stage_alert_hours', '24', 'Alert when an order has not moved to the next step for N hours'),
 ('alert_emails',      '',   'Extra email addresses for step alerts (comma separated)');
