-- Ley 29733: consentimiento por finalidad, versión del aviso y atención ARCO.
ALTER TABLE leads
    ADD COLUMN notice_version VARCHAR(20) NULL;

ALTER TABLE contact_messages
    ADD COLUMN acepta_datos BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN notice_version VARCHAR(20) NULL,
    ADD COLUMN consent_timestamp DATETIME(6) NULL,
    ADD COLUMN ip_address VARCHAR(45) NULL,
    ADD COLUMN user_agent VARCHAR(512) NULL,
    ADD COLUMN idempotency_key VARCHAR(36) NULL,
    ADD COLUMN idempotency_fingerprint VARCHAR(64) NULL,
    ADD CONSTRAINT uk_contact_idempotency_key UNIQUE (idempotency_key);

ALTER TABLE reclamos
    ADD COLUMN notice_version VARCHAR(20) NULL,
    ADD COLUMN idempotency_key VARCHAR(36) NULL,
    ADD COLUMN idempotency_fingerprint VARCHAR(64) NULL,
    ADD CONSTRAINT uk_reclamos_idempotency_key UNIQUE (idempotency_key);
