package pe.edu.doramayer.portal;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.time.Duration;
import java.util.List;
import java.util.Optional;

/** Versiones de marca en MySQL (transacciones cortas) y lectura pública cacheada en Caffeine. */
@Service
class SchoolBrandStore {
    private static final String PUBLISHED_KEY = "published";

    record Published(long version, String publishedAt, JsonNode config) {}
    record Draft(JsonNode config, String updatedBy, String updatedAt) {}
    record Version(long id, String note, String createdBy, String createdAt, Long revertedFrom, boolean published) {}

    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaction;
    private final ObjectMapper mapper;
    private final Cache<String, Optional<Published>> cache = Caffeine.newBuilder()
            .expireAfterWrite(Duration.ofMinutes(10)).maximumSize(1).build();

    SchoolBrandStore(JdbcTemplate jdbc, TransactionTemplate transaction, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.transaction = transaction;
        this.mapper = mapper;
    }

    ObjectMapper mapper() {
        return mapper;
    }

    /** Lectura pública: respeta el TTL de 10 min pero se invalida al publicar/revertir. */
    Optional<Published> published() {
        return cache.get(PUBLISHED_KEY, key -> loadPublished());
    }

    Optional<Draft> draft() {
        return jdbc.query("""
                SELECT draft_json, draft_by, draft_updated_at FROM school_brand_state
                WHERE state_id = 1 AND draft_json IS NOT NULL
                """, (rs, i) -> new Draft(parse(rs.getString("draft_json")), rs.getString("draft_by"),
                instant(rs.getTimestamp("draft_updated_at")))).stream().findFirst();
    }

    void saveDraft(JsonNode normalized, String actor) {
        jdbc.update("""
                UPDATE school_brand_state SET draft_json = ?, draft_by = ?, draft_updated_at = CURRENT_TIMESTAMP
                WHERE state_id = 1
                """, write(normalized), actor);
    }

    Published publishDraft(String note, String actor) {
        transaction.executeWithoutResult(status -> {
            var draft = lockedState().draft();
            if (draft == null) {
                throw new PortalError(HttpStatus.CONFLICT, "No hay borrador para publicar. Guarda un borrador primero.");
            }
            publishVersion(draft, clean(note, "Publicación"), actor, null);
        });
        return afterChange();
    }

    Published revertTo(long versionId, String actor) {
        transaction.executeWithoutResult(status -> {
            lockedState();
            var config = versionJson(versionId);
            publishVersion(config, "Revertida a la versión " + versionId, actor, versionId);
        });
        return afterChange();
    }

    List<Version> versions() {
        return jdbc.query("""
                SELECT v.id, v.note, v.created_by, v.created_at, v.reverted_from,
                       (v.id = s.published_version_id) AS is_published
                FROM school_brand_versions v CROSS JOIN school_brand_state s WHERE s.state_id = 1
                ORDER BY v.id DESC LIMIT 50
                """, (rs, i) -> new Version(rs.getLong("id"), rs.getString("note"), rs.getString("created_by"),
                instant(rs.getTimestamp("created_at")), (Long) rs.getObject("reverted_from"),
                rs.getBoolean("is_published")));
    }

    JsonNode versionConfig(long id) {
        return parse(versionJson(id));
    }

    private record State(String draft, Long publishedId) {}

    private State lockedState() {
        return jdbc.query("SELECT draft_json, published_version_id FROM school_brand_state WHERE state_id = 1 FOR UPDATE",
                (rs, i) -> new State(rs.getString("draft_json"), (Long) rs.getObject("published_version_id")))
                .stream().findFirst().orElseThrow(() ->
                        new PortalError(HttpStatus.SERVICE_UNAVAILABLE, "El editor de marca no está inicializado."));
    }

    private void publishVersion(String json, String note, String actor, Long revertedFrom) {
        var keys = new GeneratedKeyHolder();
        jdbc.update(connection -> {
            var statement = connection.prepareStatement("""
                    INSERT INTO school_brand_versions (config_json, note, created_by, reverted_from)
                    VALUES (?, ?, ?, ?)
                    """, new String[]{"id"});
            statement.setString(1, json);
            statement.setString(2, note);
            statement.setString(3, actor);
            statement.setObject(4, revertedFrom);
            return statement;
        }, keys);
        var id = keys.getKey();
        if (id == null) {
            throw new IllegalStateException("No se obtuvo el id de la versión");
        }
        jdbc.update("UPDATE school_brand_state SET published_version_id = ? WHERE state_id = 1", id.longValue());
    }

    private String versionJson(long id) {
        return jdbc.query("SELECT config_json FROM school_brand_versions WHERE id = ?",
                        (rs, i) -> rs.getString("config_json"), id).stream().findFirst()
                .orElseThrow(() -> new PortalError(HttpStatus.NOT_FOUND, "La versión no existe."));
    }

    private Published afterChange() {
        cache.invalidateAll();
        return published().orElseThrow();
    }

    private Optional<Published> loadPublished() {
        return jdbc.query("""
                SELECT v.id, v.config_json, v.created_at FROM school_brand_state s
                JOIN school_brand_versions v ON v.id = s.published_version_id WHERE s.state_id = 1
                """, (rs, i) -> new Published(rs.getLong("id"), instant(rs.getTimestamp("created_at")),
                parse(rs.getString("config_json")))).stream().findFirst();
    }

    private String write(JsonNode node) {
        try {
            return mapper.writeValueAsString(node);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private JsonNode parse(String json) {
        try {
            return mapper.readTree(json);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Configuración almacenada corrupta", e);
        }
    }

    private static String instant(Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toInstant().toString();
    }

    private static String clean(String note, String fallback) {
        var value = note == null ? "" : note.strip();
        return value.isEmpty() ? fallback : value;
    }
}
