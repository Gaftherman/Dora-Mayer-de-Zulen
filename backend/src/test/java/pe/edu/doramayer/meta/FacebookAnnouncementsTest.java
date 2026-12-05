package pe.edu.doramayer.meta;

import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestToUriTemplate;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class FacebookAnnouncementsTest {
    private static final String PAGE = "123456";
    private JdbcTemplate db;
    private MockRestServiceServer server;
    private FacebookAnnouncements announcements;

    @BeforeEach
    void setup() {
        var source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V11__meta_messages.sql"),
                new ClassPathResource("db/migration/V14__facebook_media.sql")).execute(source);
        db = new JdbcTemplate(source);
        var builder = RestClient.builder().baseUrl("https://graph.facebook.com/v21.0");
        server = MockRestServiceServer.bindTo(builder).build();
        announcements = new FacebookAnnouncements(db, builder.build(), PAGE);
    }

    private void feed(String json) {
        server.expect(method(HttpMethod.GET)).andRespond(withSuccess(json, MediaType.APPLICATION_JSON));
    }

    @Test
    void storesTheLatestPostAndServesItAsAnAnnouncement() {
        feed("{\"data\":[{\"id\":\"" + PAGE + "_1\",\"message\":\"Reunión de padres el lunes\","
                + "\"created_time\":\"2026-12-01T15:00:00+0000\",\"permalink_url\":\"https://www.facebook.com/p/1\"}]}");
        announcements.refresh();
        var event = announcements.latest().orElseThrow();
        assertThat(event.getContenido()).isEqualTo("Reunión de padres el lunes");
        assertThat(event.getTipo()).isEqualTo("COMUNICADO");
        assertThat(event.getFacebookPermalink()).isEqualTo("https://www.facebook.com/p/1");
        assertThat(event.getImagenUrl()).isNull();
    }

    @Test
    void approvedMediaUsesThumbnailForTheCardAndFullSizeForTheEnlargement() {
        feed("{\"data\":[{\"id\":\"" + PAGE + "_7\",\"message\":\"Con foto\",\"created_time\":\"2026-12-01T15:00:00+0000\","
                + "\"permalink_url\":\"https://www.facebook.com/p/7\"}]}");
        announcements.refresh();
        db.update("INSERT INTO facebook_media_approval VALUES (?, DATEADD('DAY', 30, CURRENT_DATE), 'DERECHOS-1')", PAGE + "_7");
        db.update("INSERT INTO facebook_media VALUES (?, 'fb/7', CURRENT_TIMESTAMP, 1280, 720)", PAGE + "_7");
        var fresh = new FacebookAnnouncements(db, RestClient.builder().build(), PAGE);
        var event = fresh.latest().orElseThrow();
        assertThat(event.getImagenUrl()).isEqualTo("/media/fb/7/photo-480.webp");
        assertThat(event.getImagenes()).isEqualTo("[\"/media/fb/7/photo-1280.webp\"]");
    }

    @Test
    void ignoresPostsFromAnotherPageOrAnUnexpectedLink() {
        feed("{\"data\":[{\"id\":\"999_1\",\"message\":\"Ajeno\",\"created_time\":\"2026-12-01T15:00:00+0000\","
                + "\"permalink_url\":\"https://www.facebook.com/p/1\"}]}");
        announcements.refresh();
        assertThat(announcements.latest()).isEmpty();
        server.reset();
        feed("{\"data\":[{\"id\":\"" + PAGE + "_2\",\"message\":\"Enlace raro\",\"created_time\":\"2026-12-01T15:00:00+0000\","
                + "\"permalink_url\":\"https://evil.example.test/p\"}]}");
        announcements.refresh();
        assertThat(announcements.latest()).isEmpty();
    }

    @Test
    void keepsTheStoredSnapshotWhenFacebookFails() {
        feed("{\"data\":[{\"id\":\"" + PAGE + "_1\",\"message\":\"Vigente\",\"created_time\":\"2026-12-01T15:00:00+0000\","
                + "\"permalink_url\":\"https://www.facebook.com/p/1\"}]}");
        announcements.refresh();
        server.reset();
        server.expect(method(HttpMethod.GET)).andRespond(withServerError());
        announcements.refresh();
        assertThat(db.queryForObject("SELECT COUNT(*) FROM facebook_snapshot", Integer.class)).isEqualTo(1);
    }

    @Test
    void anEmptyFeedRemovesTheSnapshotAndAStaleOneIsNotServed() {
        feed("{\"data\":[{\"id\":\"" + PAGE + "_1\",\"message\":\"Antiguo\",\"created_time\":\"2026-12-01T15:00:00+0000\","
                + "\"permalink_url\":\"https://www.facebook.com/p/1\"}]}");
        announcements.refresh();
        db.update("UPDATE facebook_snapshot SET checked_at = ?", Timestamp.from(Instant.now().minusSeconds(8 * 86400)));
        var fresh = new FacebookAnnouncements(db, RestClient.builder().build(), PAGE);
        assertThat(fresh.latest()).isEmpty();
        server.reset();
        feed("{\"data\":[]}");
        announcements.refresh();
        assertThat(db.queryForObject("SELECT COUNT(*) FROM facebook_snapshot", Integer.class)).isZero();
    }
}
