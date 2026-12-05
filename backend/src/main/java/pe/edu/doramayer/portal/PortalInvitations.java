package pe.edu.doramayer.portal;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;

@Service
class PortalInvitations {
    private static final Duration VALIDITY = Duration.ofHours(12);
    private final JdbcTemplate jdbc;
    private final PortalMfa mfa;
    private final TransactionTemplate tx;

    PortalInvitations(JdbcTemplate jdbc, PortalMfa mfa, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.mfa = mfa;
        this.tx = tx;
    }

    record Issued(String token, Instant expiresAt) {}
    record Setup(String username, String setupKey) {}
    record Invite(String username, PortalAccounts.Role role, String encryptedSecret) {}

    Issued issueFamily(String accountCode, String actor, boolean reset) {
        var account = jdbc.queryForList("""
                SELECT username, enabled FROM portal_accounts WHERE role = 'FAMILY' AND account_code = ?
                """, accountCode).stream().findFirst().orElseThrow(PortalInvitations::invalid);
        var username = (String) account.get("username");
        if (Boolean.TRUE.equals(account.get("enabled")) && !reset) {
            throw new PortalError(HttpStatus.CONFLICT,
                    "La cuenta ya está activa. Marca «Restablecer acceso» para emitir un código nuevo.");
        }
        var token = PortalSecrets.token();
        var expiresAt = Instant.now().plus(VALIDITY);
        jdbc.update("""
                INSERT INTO portal_invitations (username, token_digest, expires_at, issued_by) VALUES (?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE token_digest = VALUES(token_digest), expires_at = VALUES(expires_at),
                    issued_by = VALUES(issued_by), redeemed_at = NULL, pending_mfa_secret = NULL
                """, username, PortalSecrets.sha256(token), Timestamp.from(expiresAt), actor);
        return new Issued(token, expiresAt);
    }

    Setup setup(String token) {
        return tx.execute(status -> {
            var invite = findForUpdate(token);
            if (invite.role() == PortalAccounts.Role.FAMILY || !mfa.configured()) {
                return new Setup(invite.username(), null);
            }
            if (invite.encryptedSecret() != null) {
                return new Setup(invite.username(), PortalMfa.base32(mfa.decrypt(invite.username(), invite.encryptedSecret())));
            }
            var secret = mfa.generate();
            jdbc.update("UPDATE portal_invitations SET pending_mfa_secret = ? WHERE username = ?",
                    mfa.encrypt(invite.username(), secret), invite.username());
            return new Setup(invite.username(), PortalMfa.base32(secret));
        });
    }

    void redeem(String token, String password, String otp) {
        var hash = PortalSecrets.passwordHash(password);
        tx.executeWithoutResult(status -> {
            var invite = findForUpdate(token);
            var secret = invite.encryptedSecret();
            long step = -1;
            if (invite.role() != PortalAccounts.Role.FAMILY && mfa.configured()) {
                if (secret == null) throw invalid();
                step = mfa.matchingStep(mfa.decrypt(invite.username(), secret), otp, Instant.now());
                if (step < 0) {
                    throw new PortalError(HttpStatus.BAD_REQUEST, "Verifica el código de tu aplicación autenticadora.");
                }
            }
            jdbc.update("""
                    UPDATE portal_accounts SET password_hash = ?, enabled = TRUE, mfa_secret = ?, mfa_last_step = ?
                    WHERE username = ?
                    """, hash, secret, step, invite.username());
            jdbc.update("""
                    UPDATE portal_invitations SET redeemed_at = CURRENT_TIMESTAMP, pending_mfa_secret = NULL
                    WHERE username = ?
                    """, invite.username());
        });
    }

    private Invite findForUpdate(String token) {
        return jdbc.query("""
                SELECT i.username, a.role, i.pending_mfa_secret FROM portal_invitations i
                JOIN portal_accounts a ON a.username = i.username
                WHERE i.token_digest = ? AND i.redeemed_at IS NULL AND i.expires_at > CURRENT_TIMESTAMP
                FOR UPDATE
                """, (rs, i) -> new Invite(rs.getString(1), PortalAccounts.Role.valueOf(rs.getString(2)), rs.getString(3)),
                PortalSecrets.sha256(token)).stream().findFirst().orElseThrow(PortalInvitations::invalid);
    }

    private static PortalError invalid() {
        return new PortalError(HttpStatus.BAD_REQUEST, "La invitación no está disponible o ya venció.");
    }
}
