-- Ley 29733: registro de consentimientos por finalidad y solicitudes ARCO.
CREATE TABLE IF NOT EXISTS consent_record (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    subject_type VARCHAR(20) NOT NULL,
    subject_ref VARCHAR(64) NOT NULL,
    purpose VARCHAR(20) NOT NULL,
    notice_version VARCHAR(20) NOT NULL,
    granted BOOLEAN NOT NULL,
    ip_address VARCHAR(45) NULL,
    user_agent VARCHAR(512) NULL,
    recorded_at DATETIME(6) NOT NULL,
    INDEX idx_consent_subject (subject_type, subject_ref),
    INDEX idx_consent_purpose (purpose, recorded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS arco_request (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    codigo VARCHAR(24) NOT NULL UNIQUE,
    tipo VARCHAR(20) NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'RECIBIDA',
    solicitante_nombre VARCHAR(150) NOT NULL,
    solicitante_documento VARCHAR(20) NOT NULL,
    solicitante_correo VARCHAR(150) NOT NULL,
    detalle TEXT NOT NULL,
    fecha_limite DATE NOT NULL,
    resolucion TEXT NULL,
    resuelta_en DATETIME(6) NULL,
    ip_address VARCHAR(45) NULL,
    user_agent VARCHAR(512) NULL,
    idempotency_key VARCHAR(36) NULL,
    idempotency_fingerprint VARCHAR(64) NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_arco_idempotency_key UNIQUE (idempotency_key),
    INDEX idx_arco_estado (estado, fecha_limite)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
