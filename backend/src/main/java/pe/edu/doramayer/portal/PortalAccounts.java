package pe.edu.doramayer.portal;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

@Service
class PortalAccounts {
    static final Duration SESSION_AGE = Duration.ofHours(2);
    private static final String DUMMY_HASH = PortalSecrets.passwordHash(PortalSecrets.token());
    private final Cache<String, Session> sessions = Caffeine.newBuilder()
            .expireAfterWrite(SESSION_AGE).maximumSize(10_000).build();
    private final JdbcTemplate jdbc;
    private final PortalMfa mfa;

    PortalAccounts(JdbcTemplate jdbc, PortalMfa mfa) {
        this.jdbc = jdbc;
        this.mfa = mfa;
    }

    enum Role { SECRETARIA, TESORERIA, FAMILY }
    enum Area {
        STAFF, FAMILY;

        boolean admits(Role role) {
            return (this == FAMILY) == (role == Role.FAMILY);
        }
    }
    record Account(String username, String displayName, Role role, String accountCode, String passwordHash,
                   String mfaSecret) {}
    record Session(String username, String csrf, String credentialVersion) {}
    record Authenticated(Account account, Session session) {}
    record Login(String token, Authenticated auth) {}

    Login login(String username, String password, String otp, Area area, String previousToken) {
        var account = find(username.strip().toLowerCase(Locale.ROOT));
        boolean valid = PortalSecrets.verifies(password, account == null ? DUMMY_HASH : account.passwordHash());
        if (!valid || account == null || !area.admits(account.role()) || !verifyMfa(account, otp)) {
            throw new PortalError(HttpStatus.UNAUTHORIZED, "Revisa tus credenciales y el código de verificación si corresponde.");
        }
        logout(previousToken);
        var token = PortalSecrets.token();
        var session = new Session(account.username(), PortalSecrets.token(), credentialVersion(account));
        sessions.put(PortalSecrets.sha256(token), session);
        return new Login(token, new Authenticated(account, session));
    }

    Authenticated require(String token, Role role) {
        var session = token == null ? null : sessions.getIfPresent(PortalSecrets.sha256(token));
        var account = session == null ? null : find(session.username());
        if (account == null || !PortalSecrets.same(session.credentialVersion(), credentialVersion(account))) {
            throw new PortalError(HttpStatus.UNAUTHORIZED, "Inicia sesión para continuar.");
        }
        if (role != null && role != account.role()) {
            throw new PortalError(HttpStatus.FORBIDDEN, "Esta cuenta no tiene acceso a esta área.");
        }
        return new Authenticated(account, session);
    }

    void logout(String token) {
        if (token != null) {
            sessions.invalidate(PortalSecrets.sha256(token));
        }
    }

    private Account find(String username) {
        return jdbc.query("""
                SELECT username, display_name, role, account_code, password_hash, mfa_secret
                FROM portal_accounts WHERE username = ? AND enabled = TRUE
                """, (rs, i) -> new Account(rs.getString("username"), rs.getString("display_name"),
                Role.valueOf(rs.getString("role")), rs.getString("account_code"), rs.getString("password_hash"),
                rs.getString("mfa_secret")),
                username).stream().findFirst().orElse(null);
    }

    private boolean verifyMfa(Account account, String otp) {
        if (account.role() == Role.FAMILY) return true;
        if (!mfa.configured()) return account.mfaSecret() == null;
        if (account.mfaSecret() == null) return false;
        long step = mfa.matchingStep(mfa.decrypt(account.username(), account.mfaSecret()), otp, Instant.now());
        return step >= 0 && jdbc.update("""
                UPDATE portal_accounts SET mfa_last_step = ?
                WHERE username = ? AND mfa_secret = ? AND mfa_last_step < ? AND enabled = TRUE
                """, step, account.username(), account.mfaSecret(), step) == 1;
    }

    private static String credentialVersion(Account account) {
        return PortalSecrets.sha256(account.role() + ":" + account.passwordHash() + ":" + account.mfaSecret());
    }
}
