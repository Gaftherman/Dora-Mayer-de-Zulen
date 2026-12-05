ALTER TABLE portal_conversations
  ADD COLUMN bot_dispatching BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN bot_last_id BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN handoff_requested BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN bot_reserved_at TIMESTAMP NULL;
CREATE INDEX idx_turn_message ON portal_chat_messages(conversation_ref,direction,id);
