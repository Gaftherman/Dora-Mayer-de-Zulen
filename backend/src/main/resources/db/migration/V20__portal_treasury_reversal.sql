ALTER TABLE portal_treasury_imports ADD COLUMN reversed_by VARCHAR(64) NULL;
ALTER TABLE portal_treasury_imports ADD COLUMN reversed_at TIMESTAMP NULL;
ALTER TABLE portal_balances ADD COLUMN import_id BIGINT NULL;
CREATE INDEX idx_portal_balances_import ON portal_balances(import_id);

CREATE TABLE portal_treasury_import_changes (
    import_id BIGINT NOT NULL,
    account_code VARCHAR(40) NOT NULL,
    student_code VARCHAR(40) NOT NULL,
    period_key VARCHAR(7) NOT NULL,
    old_amount DECIMAL(12, 2),
    old_import_id BIGINT,
    old_imported_at TIMESTAMP NULL,
    new_amount DECIMAL(12, 2) NOT NULL,
    PRIMARY KEY (import_id, account_code, student_code, period_key),
    FOREIGN KEY (import_id) REFERENCES portal_treasury_imports(id)
);
