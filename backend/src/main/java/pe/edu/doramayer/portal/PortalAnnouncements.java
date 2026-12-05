package pe.edu.doramayer.portal;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;

@Service
class PortalAnnouncements {
    private final JdbcTemplate jdbc;

    PortalAnnouncements(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    record Announcement(long id, String title, String body, Instant publishedAt, String accountCode,
                        String studentCode) {}
    record FamilyOption(String code, String name) {}
    record InviteOption(String code, String name, String students) {}
    record StudentOption(String code, String accountCode, String name) {}

    List<Announcement> forFamily(String accountCode, String studentCode) {
        return list("WHERE account_code IS NULL OR (account_code = ? AND (student_code IS NULL OR student_code = ?))",
                accountCode, studentCode);
    }

    List<Announcement> forStaff() {
        return list("");
    }

    private List<Announcement> list(String filter, Object... args) {
        return jdbc.query("""
                SELECT id, title, body, published_at, account_code, student_code FROM portal_announcements
                """ + filter + " ORDER BY id DESC LIMIT 50", (rs, i) -> new Announcement(
                rs.getLong("id"), rs.getString("title"), rs.getString("body"),
                rs.getTimestamp("published_at").toInstant(), rs.getString("account_code"),
                rs.getString("student_code")), args);
    }

    List<FamilyOption> families(boolean includeDisabled) {
        return jdbc.query("""
                SELECT account_code, display_name FROM portal_accounts
                WHERE role = 'FAMILY' AND account_code IS NOT NULL AND (enabled = TRUE OR ?)
                ORDER BY display_name, account_code
                """, (rs, i) -> new FamilyOption(rs.getString("account_code"), rs.getString("display_name")), includeDisabled);
    }

    /** Familias invitables con los estudiantes vinculados, también en cuentas aún deshabilitadas. */
    List<InviteOption> inviteOptions() {
        return jdbc.query("""
                SELECT a.account_code, a.display_name,
                       (SELECT GROUP_CONCAT(s.display_name ORDER BY s.student_code SEPARATOR ', ')
                          FROM portal_students s WHERE s.account_code = a.account_code) AS students
                FROM portal_accounts a WHERE a.role = 'FAMILY' AND a.account_code IS NOT NULL
                ORDER BY a.display_name, a.account_code
                """, (rs, i) -> new InviteOption(rs.getString(1), rs.getString(2), rs.getString(3)));
    }

    List<StudentOption> students(String accountCode) {
        var sql = """
                SELECT s.student_code, s.account_code, s.display_name FROM portal_students s
                JOIN portal_accounts a ON a.account_code = s.account_code WHERE a.enabled = TRUE
                """;
        var args = accountCode == null ? new String[0] : new String[] { accountCode };
        var filter = accountCode == null ? "" : " AND s.account_code = ?";
        return jdbc.query(sql + filter + " ORDER BY s.student_code", (rs, i) ->
                new StudentOption(rs.getString(1), rs.getString(2), rs.getString(3)), (Object[]) args);
    }

    void publish(String title, String body, String accountCode, String studentCode, String actor) {
        var target = accountCode == null || accountCode.isBlank() ? null : accountCode.strip();
        var student = studentCode == null || studentCode.isBlank() ? null : studentCode.strip();
        if (target != null && !Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM portal_accounts
                WHERE account_code = ? AND role = 'FAMILY' AND enabled = TRUE)
                """, Boolean.class, target))) {
            throw new PortalError(HttpStatus.BAD_REQUEST, "Selecciona una familia habilitada.");
        }
        if (student != null && (target == null || students(target).stream().noneMatch(s -> s.code().equals(student)))) {
            throw new PortalError(HttpStatus.BAD_REQUEST, "El estudiante no pertenece a la familia seleccionada.");
        }
        jdbc.update("""
                INSERT INTO portal_announcements (title, body, account_code, student_code, published_by)
                VALUES (?, ?, ?, ?, ?)
                """, title.strip(), body.strip(), target, student, actor);
    }
}
