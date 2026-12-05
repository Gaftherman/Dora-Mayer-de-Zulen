-- Cola de salida del chat: los envíos de secretaría salen de la petición HTTP y se reintentan.
ALTER TABLE portal_chat_messages ADD COLUMN delivery_attempts INT NOT NULL DEFAULT 0;
ALTER TABLE portal_chat_messages ADD COLUMN next_attempt_at TIMESTAMP NULL;
