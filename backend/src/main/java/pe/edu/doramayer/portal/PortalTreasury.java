package pe.edu.doramayer.portal;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Collections;
import java.util.HashMap;
import java.util.Objects;

@Service
class PortalTreasury {
    private static final String CODE = "[A-Z0-9][A-Z0-9-]{0,39}";
    private static final String PERIOD = "[0-9]{4}-(0[1-9]|1[0-2])";
    private static final String CONCEPT = "[\\p{L}0-9][\\p{L}0-9 ._()/-]{0,59}";
    private static final String BALANCE = "[0-9]{1,10}(\\.[0-9]{1,2})?";
    private final JdbcTemplate jdbc;
    private final Cache<String, Reviewed> previews = Caffeine.newBuilder().maximumSize(1_000)
            .expireAfterWrite(Duration.ofMinutes(15)).build();

    PortalTreasury(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    record Balance(String period, BigDecimal amount, Instant importedAt, String concept,
                   @com.fasterxml.jackson.annotation.JsonFormat(shape = com.fasterxml.jackson.annotation.JsonFormat.Shape.STRING)
                   LocalDate dueDate) {}
    record ImportResult(int count, boolean repeated) {}
    record ImportReceipt(long id, int count, Instant importedAt, Instant reversedAt, boolean reversible) {}
    record Reversal(int count, boolean repeated) {}
    record Row(String accountCode, String studentCode, String period, BigDecimal amount, int number,
               String concept,
               @com.fasterxml.jackson.annotation.JsonFormat(shape = com.fasterxml.jackson.annotation.JsonFormat.Shape.STRING)
               LocalDate dueDate) {}
    record Preview(String token, int count, BigDecimal total, int families, int zeroBalances, List<Row> rows) {}
    record Reviewed(String actor, String digest) {}
    record Key(String accountCode, String studentCode, String period) {}
    record Previous(BigDecimal amount, Long importId, Timestamp importedAt, String concept, LocalDate dueDate) {}
    record Change(Key key, Previous previous) {}

    List<Balance> balances(String accountCode, String studentCode) {
        return jdbc.query("""
                SELECT period_key, amount, imported_at, concept, due_date FROM portal_balances
                WHERE account_code = ? AND student_code = ? ORDER BY period_key DESC LIMIT 120
                """, (rs, i) -> new Balance(rs.getString("period_key"), rs.getBigDecimal("amount"),
                rs.getTimestamp("imported_at").toInstant(), rs.getString("concept"),
                dateOf(rs.getDate("due_date"))), accountCode, studentCode);
    }

    List<ImportReceipt> receipts() {
        return jdbc.query("""
                SELECT i.id, i.row_count, i.imported_at, i.reversed_at,
                    EXISTS(SELECT 1 FROM portal_treasury_import_changes c WHERE c.import_id = i.id) AS audited
                FROM portal_treasury_imports i ORDER BY i.id DESC LIMIT 20
                """, (rs, i) -> {
            var reversed = rs.getTimestamp("reversed_at");
            return new ImportReceipt(rs.getLong("id"), rs.getInt("row_count"), rs.getTimestamp("imported_at").toInstant(),
                    reversed == null ? null : reversed.toInstant(), reversed == null && rs.getBoolean("audited"));
        });
    }

    Preview preview(String csv, String actor) {
        var rows = parse(csv);
        validateStudents(rows);
        var token = PortalSecrets.token();
        previews.put(token, new Reviewed(actor, digest(csv)));
        var total = rows.stream().map(Row::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        int families = (int) rows.stream().map(Row::accountCode).distinct().count();
        int zeros = (int) rows.stream().filter(row -> row.amount().signum() == 0).count();
        return new Preview(token, rows.size(), total, families, zeros, rows.subList(0, Math.min(20, rows.size())));
    }

    @Transactional
    public ImportResult importCsv(String csv, String token, String actor) {
        var digest = digest(csv);
        var reviewed = previews.getIfPresent(token);
        if (reviewed == null || !reviewed.actor().equals(actor) || !reviewed.digest().equals(digest)) {
            throw new PortalError(HttpStatus.CONFLICT, "Revisa el archivo antes de confirmar la importación.");
        }
        var rows = parse(csv);
        lock();
        var existing = jdbc.queryForList("SELECT row_count FROM portal_treasury_imports WHERE digest = ?",
                Integer.class, digest);
        if (!existing.isEmpty()) {
            return new ImportResult(existing.getFirst(), true);
        }
        validateStudents(rows);
        long importId = createReceipt(digest, actor, rows.size());
        auditChanges(importId, rows);
        jdbc.batchUpdate("""
                INSERT INTO portal_balances (account_code, student_code, period_key, amount, import_id, concept, due_date)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE amount = VALUES(amount), import_id = VALUES(import_id),
                    concept = VALUES(concept), due_date = VALUES(due_date), imported_at = CURRENT_TIMESTAMP
                """, rows, 100, (statement, row) -> {
            statement.setString(1, row.accountCode());
            statement.setString(2, row.studentCode());
            statement.setString(3, row.period());
            statement.setBigDecimal(4, row.amount());
            statement.setLong(5, importId);
            statement.setString(6, row.concept());
            statement.setObject(7, row.dueDate() == null ? null : java.sql.Date.valueOf(row.dueDate()));
        });
        return new ImportResult(rows.size(), false);
    }

    @Transactional
    public Reversal reverse(long importId, String actor) {
        lock();
        var receipt = jdbc.query("""
                SELECT row_count, reversed_at FROM portal_treasury_imports WHERE id = ?
                """, (rs, i) -> new Reversal(rs.getInt("row_count"), rs.getTimestamp("reversed_at") != null),
                importId).stream().findFirst().orElseThrow(() ->
                new PortalError(HttpStatus.NOT_FOUND, "El lote no está disponible."));
        if (receipt.repeated()) return receipt;
        var changes = jdbc.query("""
                SELECT account_code, student_code, period_key, old_amount, old_import_id, old_imported_at,
                    old_concept, old_due_date
                FROM portal_treasury_import_changes WHERE import_id = ?
                """, (rs, i) -> new Change(new Key(rs.getString(1), rs.getString(2), rs.getString(3)),
                new Previous(rs.getBigDecimal(4), rs.getObject(5, Long.class), rs.getTimestamp(6),
                        rs.getString(7), dateOf(rs.getDate(8)))), importId);
        if (changes.size() != receipt.count()) {
            throw new PortalError(HttpStatus.CONFLICT, "El lote no tiene un historial completo para revertirlo.");
        }
        int current = Objects.requireNonNull(jdbc.queryForObject(
                "SELECT COUNT(*) FROM portal_balances WHERE import_id = ?", Integer.class, importId));
        if (current != receipt.count()) {
            throw new PortalError(HttpStatus.CONFLICT, "Revierte primero los lotes posteriores que cambiaron estos saldos.");
        }
        var prior = changes.stream().filter(change -> change.previous().amount() != null).toList();
        jdbc.batchUpdate("""
                UPDATE portal_balances SET amount = ?, import_id = ?, imported_at = ?, concept = ?, due_date = ?
                WHERE account_code = ? AND student_code = ? AND period_key = ? AND import_id = ?
                """, prior, 100, (statement, change) -> {
            statement.setBigDecimal(1, change.previous().amount());
            statement.setObject(2, change.previous().importId());
            statement.setTimestamp(3, change.previous().importedAt());
            statement.setString(4, change.previous().concept());
            statement.setObject(5, change.previous().dueDate() == null ? null
                    : java.sql.Date.valueOf(change.previous().dueDate()));
            statement.setString(6, change.key().accountCode());
            statement.setString(7, change.key().studentCode());
            statement.setString(8, change.key().period());
            statement.setLong(9, importId);
        });
        jdbc.update("DELETE FROM portal_balances WHERE import_id = ?", importId);
        jdbc.update("UPDATE portal_treasury_imports SET reversed_by = ?, reversed_at = CURRENT_TIMESTAMP WHERE id = ?",
                actor, importId);
        return receipt;
    }

    private void lock() {
        jdbc.queryForObject("SELECT lock_id FROM portal_treasury_lock WHERE lock_id = 1 FOR UPDATE", Integer.class);
    }

    private long createReceipt(String digest, String actor, int count) {
        var key = new GeneratedKeyHolder();
        jdbc.update(connection -> {
            var statement = connection.prepareStatement("""
                    INSERT INTO portal_treasury_imports (digest, imported_by, row_count) VALUES (?, ?, ?)
                    """, new String[]{"id"});
            statement.setString(1, digest);
            statement.setString(2, actor);
            statement.setInt(3, count);
            return statement;
        }, key);
        return Objects.requireNonNull(key.getKey()).longValue();
    }

    private void auditChanges(long importId, List<Row> rows) {
        var keys = rows.stream().flatMap(row -> List.of(row.accountCode(), row.studentCode(), row.period()).stream()).toArray();
        var prior = jdbc.query("""
                SELECT account_code, student_code, period_key, amount, import_id, imported_at, concept, due_date
                FROM portal_balances WHERE (account_code, student_code, period_key) IN (
                """ + String.join(",", Collections.nCopies(rows.size(), "(?,?,?)")) + ")",
                (rs, i) -> new Change(new Key(rs.getString(1), rs.getString(2), rs.getString(3)),
                        new Previous(rs.getBigDecimal(4), rs.getObject(5, Long.class), rs.getTimestamp(6),
                                rs.getString(7), dateOf(rs.getDate(8)))), keys);
        var previousByKey = new HashMap<Key, Previous>();
        prior.forEach(change -> previousByKey.put(change.key(), change.previous()));
        jdbc.batchUpdate("""
                INSERT INTO portal_treasury_import_changes
                    (import_id, account_code, student_code, period_key, old_amount, old_import_id, old_imported_at, new_amount,
                     old_concept, old_due_date)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, rows, 100, (statement, row) -> {
            var previous = previousByKey.get(new Key(row.accountCode(), row.studentCode(), row.period()));
            statement.setLong(1, importId);
            statement.setString(2, row.accountCode());
            statement.setString(3, row.studentCode());
            statement.setString(4, row.period());
            statement.setBigDecimal(5, previous == null ? null : previous.amount());
            statement.setObject(6, previous == null ? null : previous.importId());
            statement.setTimestamp(7, previous == null ? null : previous.importedAt());
            statement.setBigDecimal(8, row.amount());
            statement.setString(9, previous == null ? null : previous.concept());
            statement.setObject(10, previous == null || previous.dueDate() == null ? null
                    : java.sql.Date.valueOf(previous.dueDate()));
        });
    }

    private void validateStudents(List<Row> rows) {
        var students = new HashSet<>(jdbc.query("""
                SELECT s.account_code, s.student_code FROM portal_students s
                JOIN portal_accounts a ON a.account_code = s.account_code
                WHERE a.role = 'FAMILY' AND a.enabled = TRUE
                """, (rs, i) -> rs.getString(1) + "/" + rs.getString(2)));
        for (var row : rows) {
            if (!students.contains(row.accountCode() + "/" + row.studentCode())) {
                throw invalid(row.number(), "El estudiante no está vinculado a esa familia habilitada.");
            }
        }
    }

    private static String digest(String csv) {
        return PortalSecrets.sha256(csv.replaceFirst("^\uFEFF", "").replace("\r\n", "\n").strip());
    }

    static List<Row> parse(String csv) {
        var lines = csv.replaceFirst("^\uFEFF", "").split("\\R", -1);
        var header = lines[0].strip();
        boolean extended = "cuenta,estudiante,periodo,saldo,concepto,vencimiento".equals(header);
        if (!extended && !"cuenta,estudiante,periodo,saldo".equals(header)) {
            throw invalid(1, "La cabecera debe ser cuenta,estudiante,periodo,saldo o añadir ,concepto,vencimiento.");
        }
        int width = extended ? 6 : 4;
        var rows = new ArrayList<Row>();
        var keys = new HashSet<String>();
        for (int i = 1; i < lines.length; i++) {
            if (lines[i].isBlank()) {
                continue;
            }
            var cells = lines[i].split(",", -1);
            if (cells.length != width) {
                throw invalid(i + 1, "Se esperaban " + width + " columnas separadas por comas.");
            }
            var code = cells[0].strip();
            var student = cells[1].strip();
            var period = cells[2].strip();
            var amount = cells[3].strip();
            if (!code.matches(CODE) || !student.matches(CODE) || !period.matches(PERIOD) || !amount.matches(BALANCE)) {
                throw invalid(i + 1, "Revisa los códigos, el periodo AAAA-MM y el saldo decimal.");
            }
            if (!keys.add(code + "/" + student + "/" + period)) {
                throw invalid(i + 1, "El estudiante y el periodo ya aparecen en el archivo.");
            }
            String concept = null;
            LocalDate dueDate = null;
            if (extended) {
                concept = cells[4].strip().isEmpty() ? null : cells[4].strip();
                if (concept != null && !concept.matches(CONCEPT)) {
                    throw invalid(i + 1, "El concepto admite letras, números y . _ ( ) / - hasta 60 caracteres.");
                }
                if (!cells[5].isBlank()) {
                    try {
                        dueDate = LocalDate.parse(cells[5].strip());
                    } catch (DateTimeParseException ex) {
                        throw invalid(i + 1, "El vencimiento debe tener el formato AAAA-MM-DD.");
                    }
                }
            }
            rows.add(new Row(code, student, period, new BigDecimal(amount), i + 1, concept, dueDate));
            if (rows.size() > 1_000) {
                throw invalid(i + 1, "El archivo supera el límite de 1.000 filas.");
            }
        }
        if (rows.isEmpty()) {
            throw invalid(2, "Incluye al menos un saldo.");
        }
        return rows;
    }

    private static LocalDate dateOf(java.sql.Date date) {
        return date == null ? null : date.toLocalDate();
    }

    private static PortalError invalid(int line, String detail) {
        return new PortalError(HttpStatus.BAD_REQUEST, "Fila " + line + ". " + detail);
    }
}
