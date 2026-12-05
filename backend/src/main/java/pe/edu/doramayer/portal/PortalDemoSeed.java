package pe.edu.doramayer.portal;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@Profile("demo & !prod")
final class PortalDemoSeed implements ApplicationRunner {
    private final JdbcTemplate jdbc;
    private final Environment environment;

    PortalDemoSeed(JdbcTemplate jdbc, Environment environment) {
        this.jdbc = jdbc;
        this.environment = environment;
    }

    @Override
    public void run(ApplicationArguments arguments) {
        seed("secretaria.demo", "Secretaría de demostración", "SECRETARIA", null,
                "PORTAL_DEMO_STAFF_PASSWORD");
        seed("tesoreria.demo", "Tesorería de demostración", "TESORERIA", null,
                "PORTAL_DEMO_TREASURY_PASSWORD");
        seed("familia.demo", "Familia de demostración", "FAMILY", "FAM-DEMO-001",
                "PORTAL_DEMO_FAMILY_PASSWORD");
        seed("familia.vecina", "Segunda familia de demostración", "FAMILY", "FAM-DEMO-002",
                "PORTAL_DEMO_SECOND_FAMILY_PASSWORD");
        student("ALU-DEMO-001", "FAM-DEMO-001", "Álex Ríos (demo)");
        student("ALU-DEMO-002", "FAM-DEMO-001", "Mar Ríos (demo)");
        student("ALU-DEMO-003", "FAM-DEMO-002", "Luz Prado (demo)");
    }

    private void seed(String username, String name, String role, String accountCode, String property) {
        String password = environment.getProperty(property);
        if (password == null || password.isBlank()) {
            return;
        }
        if (password.length() < 12 || password.length() > 128) {
            throw new IllegalStateException(property + " debe tener entre 12 y 128 caracteres.");
        }
        String hash = PortalSecrets.passwordHash(password);
        jdbc.update("""
                INSERT INTO portal_accounts (username, password_hash, display_name, role, account_code)
                VALUES (?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role)
                """, username, hash, name, role, accountCode);
    }

    private void student(String code, String account, String name) {
        jdbc.update("""
                INSERT INTO portal_students (student_code, account_code, display_name)
                SELECT ?, account_code, ? FROM portal_accounts WHERE account_code = ?
                ON DUPLICATE KEY UPDATE display_name = VALUES(display_name)
                """, code, name, account);
    }
}
