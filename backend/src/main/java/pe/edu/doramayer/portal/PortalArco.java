package pe.edu.doramayer.portal;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import pe.edu.doramayer.domain.model.reclamaciones.PlazoReclamacion;
import pe.edu.doramayer.service.IdempotencyKeys;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Ley 29733 · solicitudes de acceso, rectificación, cancelación, oposición y revocación de consentimiento. */
@Service
class PortalArco {
    // Plazos en días hábiles previstos para cada derecho; dirección debe confirmarlos con el reglamento vigente.
    private static final int DIAS_ACCESO = 20;
    private static final int DIAS_OTROS = 10;
    private static final Set<String> TIPOS = Set.of("ACCESO", "RECTIFICACION", "CANCELACION", "OPOSICION", "REVOCACION");
    private static final Set<String> RESOLUCIONES = Set.of("ATENDIDA", "DENEGADA");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcTemplate jdbc;
    private final IdempotencyKeys keys;

    PortalArco(JdbcTemplate jdbc, IdempotencyKeys keys) {
        this.jdbc = jdbc;
        this.keys = keys;
    }

    record Submission(String tipo, String nombre, String documento, String correo, String detalle) {}
    record Receipt(String codigo, LocalDate fechaLimite) {}
    record Item(long id, String codigo, String tipo, String estado, String nombre, String documento,
                String correo, String detalle, LocalDate fechaLimite, LocalDateTime createdAt) {}

    Receipt submit(Submission request, String ip, String userAgent, String keyHeader) {
        String tipo = request.tipo().toUpperCase(Locale.ROOT);
        if (!TIPOS.contains(tipo)) {
            throw new PortalError(HttpStatus.BAD_REQUEST, "Tipo de solicitud no válido.");
        }
        String key = keys.parse(keyHeader);
        String fingerprint = key == null ? null : keys.fingerprint(request);
        if (key != null) {
            var previous = find(key);
            if (previous != null) {
                return verified(previous, fingerprint);
            }
        }
        LocalDateTime now = LocalDateTime.now(PlazoReclamacion.LIMA);
        LocalDate limit = PlazoReclamacion.fechaLimite(now.toLocalDate(), "ACCESO".equals(tipo) ? DIAS_ACCESO : DIAS_OTROS);
        String codigo = "ARCO-%d-%s".formatted(now.getYear(), randomSuffix());
        try {
            jdbc.update("""
                    INSERT INTO arco_request (codigo, tipo, solicitante_nombre, solicitante_documento,
                        solicitante_correo, detalle, fecha_limite, ip_address, user_agent,
                        idempotency_key, idempotency_fingerprint, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, codigo, tipo, request.nombre().trim(), request.documento().trim(),
                    request.correo().trim().toLowerCase(Locale.ROOT), request.detalle().trim(), limit, ip,
                    userAgent == null ? null : userAgent.substring(0, Math.min(userAgent.length(), 512)),
                    key, fingerprint, now);
        } catch (DataIntegrityViolationException exception) {
            var winner = key == null ? null : find(key);
            if (winner == null) {
                throw exception;
            }
            return verified(winner, fingerprint);
        }
        return new Receipt(codigo, limit);
    }

    List<Item> pending() {
        return jdbc.query("""
                SELECT id, codigo, tipo, estado, solicitante_nombre, solicitante_documento, solicitante_correo,
                       detalle, fecha_limite, created_at
                FROM arco_request WHERE estado = 'RECIBIDA' ORDER BY fecha_limite, id LIMIT 100
                """, (rs, i) -> new Item(rs.getLong("id"), rs.getString("codigo"), rs.getString("tipo"),
                rs.getString("estado"), rs.getString("solicitante_nombre"), rs.getString("solicitante_documento"),
                rs.getString("solicitante_correo"), rs.getString("detalle"),
                rs.getDate("fecha_limite").toLocalDate(), rs.getTimestamp("created_at").toLocalDateTime()));
    }

    void resolve(long id, String estado, String resolucion) {
        if (!RESOLUCIONES.contains(estado)) {
            throw new PortalError(HttpStatus.BAD_REQUEST, "Estado de resolución no válido.");
        }
        int updated = jdbc.update("""
                UPDATE arco_request SET estado = ?, resolucion = ?, resuelta_en = ?
                WHERE id = ? AND estado = 'RECIBIDA'
                """, estado, resolucion.trim(), LocalDateTime.now(PlazoReclamacion.LIMA), id);
        if (updated == 0) {
            throw new PortalError(HttpStatus.NOT_FOUND, "La solicitud no existe o ya fue resuelta.");
        }
    }

    private record Stored(String codigo, LocalDate fechaLimite, String fingerprint) {}

    private Stored find(String key) {
        return jdbc.query("""
                SELECT codigo, fecha_limite, idempotency_fingerprint FROM arco_request WHERE idempotency_key = ?
                """, rs -> rs.next()
                ? new Stored(rs.getString(1), rs.getDate(2).toLocalDate(), rs.getString(3)) : null, key);
    }

    private Receipt verified(Stored stored, String fingerprint) {
        if (!fingerprint.equals(stored.fingerprint())) {
            throw new PortalError(HttpStatus.CONFLICT, "La clave de envío ya pertenece a otra solicitud.");
        }
        return new Receipt(stored.codigo(), stored.fechaLimite());
    }

    private static String randomSuffix() {
        byte[] bytes = new byte[4];
        RANDOM.nextBytes(bytes);
        return HexFormat.of().withUpperCase().formatHex(bytes);
    }
}
