-- The 24-hour reply window starts when the parent sent the message.
ALTER TABLE meta_inbox ADD COLUMN provider_time_ms BIGINT NULL;
