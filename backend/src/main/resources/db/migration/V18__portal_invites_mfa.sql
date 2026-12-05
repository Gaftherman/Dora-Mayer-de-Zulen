ALTER TABLE portal_accounts ADD COLUMN mfa_secret VARCHAR(160) NULL;
ALTER TABLE portal_accounts ADD COLUMN mfa_last_step BIGINT NOT NULL DEFAULT -1;

CREATE TABLE portal_invitations (
    username VARCHAR(64) PRIMARY KEY,
    token_digest VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    redeemed_at TIMESTAMP NULL,
    pending_mfa_secret VARCHAR(160),
    issued_by VARCHAR(64) NOT NULL,
    FOREIGN KEY (username) REFERENCES portal_accounts(username)
);
