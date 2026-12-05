ALTER TABLE leads
    ALTER COLUMN acepta_datos SET DEFAULT FALSE,
    ALTER COLUMN acepta_terminos SET DEFAULT FALSE,
    ADD COLUMN consent_timestamp DATETIME(6) NULL,
    ADD COLUMN ip_address VARCHAR(45) NULL,
    ADD COLUMN user_agent VARCHAR(512) NULL,
    ADD COLUMN idempotency_key VARCHAR(36) NULL,
    ADD COLUMN idempotency_fingerprint VARCHAR(64) NULL;

-- TiDB no admite añadir una columna y una restricción sobre ella en el mismo ALTER.
ALTER TABLE leads
    ADD CONSTRAINT uk_leads_idempotency_key UNIQUE (idempotency_key);

ALTER TABLE reclamos
    ADD COLUMN fecha_limite_respuesta DATE NULL,
    ADD COLUMN consent_timestamp DATETIME(6) NULL,
    ADD COLUMN ip_address VARCHAR(45) NULL,
    ADD COLUMN user_agent VARCHAR(512) NULL;

CREATE TABLE IF NOT EXISTS reclamo_correlativos (
    anio INT NOT NULL PRIMARY KEY,
    ultimo_numero INT NOT NULL
) ENGINE=InnoDB;
