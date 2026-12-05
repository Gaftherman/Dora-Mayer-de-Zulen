-- Concepto y fecha de vencimiento por saldo (opcionales). La reversión de lotes también los restaura.
ALTER TABLE portal_balances ADD COLUMN concept VARCHAR(60) NULL;
ALTER TABLE portal_balances ADD COLUMN due_date DATE NULL;
ALTER TABLE portal_treasury_import_changes ADD COLUMN old_concept VARCHAR(60) NULL;
ALTER TABLE portal_treasury_import_changes ADD COLUMN old_due_date DATE NULL;
