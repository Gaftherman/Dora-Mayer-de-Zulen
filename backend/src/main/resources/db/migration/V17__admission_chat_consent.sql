CREATE TABLE whatsapp_admission_notice (
  sender_key VARCHAR(100) PRIMARY KEY,
  shown_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  policy_version VARCHAR(32) NOT NULL
);
