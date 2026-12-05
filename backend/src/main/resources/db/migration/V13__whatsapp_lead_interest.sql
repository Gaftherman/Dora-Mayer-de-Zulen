ALTER TABLE leads
    MODIFY COLUMN idempotency_key VARCHAR(64) NULL,
    ADD COLUMN origen VARCHAR(8) NOT NULL DEFAULT 'WEB',
    ADD COLUMN whatsapp_reference VARCHAR(43) CHARACTER SET ascii COLLATE ascii_bin NULL,
    ADD COLUMN whatsapp_reference_expires_at DATETIME(6) NULL,
    ADD COLUMN whatsapp_linked_at DATETIME(6) NULL,
    ADD COLUMN whatsapp_channel_evidence VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NULL;

-- Separado: TiDB no admite columna y restricción sobre ella en el mismo ALTER.
ALTER TABLE leads
    ADD CONSTRAINT uk_leads_whatsapp_reference UNIQUE (whatsapp_reference);
