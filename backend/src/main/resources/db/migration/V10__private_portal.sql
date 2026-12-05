CREATE TABLE IF NOT EXISTS portal_accounts (
    username VARCHAR(64) PRIMARY KEY,
    password_hash VARCHAR(200) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    role VARCHAR(12) NOT NULL,
    account_code VARCHAR(40) UNIQUE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS portal_students (
    student_code VARCHAR(40) PRIMARY KEY,
    account_code VARCHAR(40) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    UNIQUE (account_code, student_code),
    FOREIGN KEY (account_code) REFERENCES portal_accounts(account_code)
);

CREATE TABLE IF NOT EXISTS portal_balances (
    account_code VARCHAR(40) NOT NULL,
    student_code VARCHAR(40) NOT NULL,
    period_key VARCHAR(7) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    imported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (account_code, student_code, period_key),
    FOREIGN KEY (account_code, student_code) REFERENCES portal_students(account_code, student_code)
);

CREATE TABLE IF NOT EXISTS portal_treasury_lock (
    lock_id INT PRIMARY KEY
);

INSERT INTO portal_treasury_lock (lock_id)
SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM portal_treasury_lock WHERE lock_id = 1);

CREATE TABLE IF NOT EXISTS portal_treasury_imports (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    digest VARCHAR(64) NOT NULL UNIQUE,
    imported_by VARCHAR(64) NOT NULL,
    row_count INTEGER NOT NULL,
    imported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS portal_announcements (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(120) NOT NULL,
    body TEXT NOT NULL,
    account_code VARCHAR(40),
    student_code VARCHAR(40),
    published_by VARCHAR(64) NOT NULL,
    published_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (account_code) REFERENCES portal_accounts(account_code),
    FOREIGN KEY (account_code, student_code) REFERENCES portal_students(account_code, student_code)
);

CREATE TABLE IF NOT EXISTS portal_conversations (
    reference_id VARCHAR(36) PRIMARY KEY,
    channel VARCHAR(15) NOT NULL,
    participant_key VARCHAR(100) NOT NULL,
    assigned_to VARCHAR(64),
    state VARCHAR(12) NOT NULL DEFAULT 'OPEN',
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (channel, participant_key)
);

CREATE TABLE IF NOT EXISTS portal_chat_messages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    conversation_ref VARCHAR(36) NOT NULL,
    direction VARCHAR(12) NOT NULL,
    body TEXT NOT NULL,
    delivery VARCHAR(12) NOT NULL,
    external_key VARCHAR(64) UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (conversation_ref) REFERENCES portal_conversations(reference_id)
);
