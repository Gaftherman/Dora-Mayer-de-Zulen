package pe.edu.doramayer.meta;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import pe.edu.doramayer.domain.Event;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.sql.Timestamp;
import java.util.Optional;

@Service
@EnableScheduling
@ConditionalOnProperty(name="school.facebook.enabled", havingValue="true")
public class FacebookAnnouncements {
    private final JdbcTemplate db;
    private final RestClient graph;
    private final String pageId;
    private final com.github.benmanes.caffeine.cache.Cache<String,Optional<Event>> cache =
        com.github.benmanes.caffeine.cache.Caffeine.newBuilder().expireAfterWrite(Duration.ofMinutes(10)).build();

    FacebookAnnouncements(JdbcTemplate db, @Value("${school.meta.graph-version}") String version,
                          @Value("${school.meta.page-id}") String pageId, @Value("${school.meta.page-token}") String token) {
        this(db, client(version, pageId, token), pageId);
    }

    /** Para pruebas: permite inyectar un cliente con servidor simulado. */
    FacebookAnnouncements(JdbcTemplate db, RestClient graph, String pageId) {
        this.db=db; this.graph=graph; this.pageId=pageId;
    }

    private static RestClient client(String version, String pageId, String token) {
        if (!version.matches("v[0-9]+\\.[0-9]+") || !pageId.matches("[0-9]+"))
            throw new IllegalArgumentException("Invalid Facebook configuration");
        var requests = new SimpleClientHttpRequestFactory();
        requests.setConnectTimeout(Duration.ofSeconds(3));
        requests.setReadTimeout(Duration.ofSeconds(5));
        return RestClient.builder().requestFactory(requests).baseUrl("https://graph.facebook.com/"+version)
            .defaultHeaders(h -> h.setBearerAuth(token)).build();
    }
    @Scheduled(initialDelay=5000, fixedDelay=900000)
    public void refresh() {
        JsonNode batch;
        try {
            batch=graph.get().uri("/{page}/published_posts?fields=id,message,created_time,permalink_url&limit=1",pageId)
                .retrieve().body(JsonNode.class);
        } catch (org.springframework.web.client.RestClientException error) {
            org.slf4j.LoggerFactory.getLogger(getClass()).warn("Facebook synchronization unavailable");
            return;
        }
        if (batch==null || !batch.path("data").isArray()) return;
        if (batch.path("data").isEmpty()) {
            db.update("DELETE FROM facebook_snapshot WHERE slot_id=1");
        } else {
            var post=batch.path("data").get(0);
            String id=post.path("id").asText(), link=post.path("permalink_url").asText();
            if (!id.startsWith(pageId+"_") || !link.startsWith("https://www.facebook.com/")) return;
            String date=post.path("created_time").asText().replaceFirst("([+-]\\d{2})(\\d{2})$","$1:$2");
            Timestamp instant=Timestamp.from(OffsetDateTime.parse(date).toInstant());
            db.update("""
                INSERT INTO facebook_snapshot(slot_id,post_id,message_text,permalink,published_at,checked_at)
                VALUES(1,?,?,?,?,?) ON DUPLICATE KEY UPDATE post_id=VALUES(post_id),
                message_text=VALUES(message_text),permalink=VALUES(permalink),published_at=VALUES(published_at),
                checked_at=VALUES(checked_at)
                """,id,post.path("message").asText(),link,instant,Timestamp.from(java.time.Instant.now()));
        }
        cache.invalidateAll();
    }
    public Optional<Event> latest() {
        return cache.get("latest", ignored -> db.query("""
            SELECT f.*,m.object_prefix FROM facebook_snapshot f
            LEFT JOIN facebook_media_approval a ON a.post_id=f.post_id AND a.approved_until>=?
            LEFT JOIN facebook_media m ON m.post_id=a.post_id
            WHERE f.slot_id=1 AND f.checked_at >= ?
            """, (rs,n) -> {
            Event e=new Event();
            String message=rs.getString("message_text");
            e.setId(-1L); e.setTipo("COMUNICADO"); e.setPublicado(true);
            e.setFecha(rs.getTimestamp("published_at").toInstant().atZone(ZoneId.of("America/Lima")).toLocalDate());
            e.setAnio(e.getFecha().getYear()); e.setTitulo("Comunicado del colegio");
            e.setContenido(message); e.setResumen(message.substring(0,Math.min(400,message.length())));
            e.setSyncedAt(rs.getTimestamp("checked_at").toInstant().toString());
            e.setFacebookPostId(rs.getString("post_id")); e.setFacebookPermalink(rs.getString("permalink"));
            String media=rs.getString("object_prefix");
            if (media!=null) {
                e.setImagenUrl("/media/"+media+"/photo-480.webp");
                e.setImagenes("[\"/media/"+media+"/photo-1280.webp\"]");
            }
            return e;
        },java.sql.Date.valueOf(java.time.LocalDate.now(java.time.ZoneOffset.UTC)),
            Timestamp.from(java.time.Instant.now().minus(Duration.ofDays(7)))).stream().findFirst());
    }
}
