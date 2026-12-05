CREATE TABLE IF NOT EXISTS meta_inbox (
  channel VARCHAR(16) NOT NULL,
  event_key VARCHAR(255) NOT NULL,
  sender_key VARCHAR(150) NOT NULL,
  body TEXT NOT NULL,
  received_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  processed_at TIMESTAMP(6) NULL,
  PRIMARY KEY(channel,event_key),
  INDEX idx_meta_pending(processed_at,received_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS facebook_snapshot (
  slot_id INT PRIMARY KEY,
  post_id VARCHAR(150) NOT NULL,
  message_text TEXT NOT NULL,
  permalink VARCHAR(1024) NOT NULL,
  published_at TIMESTAMP NOT NULL,
  checked_at TIMESTAMP NOT NULL
) ENGINE=InnoDB;
