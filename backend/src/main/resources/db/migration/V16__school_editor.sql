-- Configuración de marca por colegio: versiones inmutables + estado (borrador y versión publicada).
CREATE TABLE IF NOT EXISTS school_brand_versions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    config_json MEDIUMTEXT NOT NULL,
    note VARCHAR(200) NOT NULL DEFAULT '',
    created_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reverted_from BIGINT NULL
);

CREATE TABLE IF NOT EXISTS school_brand_state (
    state_id INT PRIMARY KEY,
    draft_json MEDIUMTEXT NULL,
    draft_by VARCHAR(64) NULL,
    draft_updated_at TIMESTAMP NULL,
    published_version_id BIGINT NULL,
    FOREIGN KEY (published_version_id) REFERENCES school_brand_versions(id)
);

INSERT IGNORE INTO school_brand_state (state_id) VALUES (1);
