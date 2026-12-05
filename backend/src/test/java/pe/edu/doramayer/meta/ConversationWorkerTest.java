package pe.edu.doramayer.meta;

import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;
import pe.edu.doramayer.portal.PortalChatDelivery;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ConversationWorkerTest {
    private JdbcTemplate db;
    private ConversationWorker worker;

    @BeforeEach
    void setup() {
        var source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V10__private_portal.sql"),
                new ClassPathResource("db/migration/V23__chat_author.sql")).execute(source);
        db = new JdbcTemplate(source);
        // V12 usa varias columnas en un solo ALTER, que H2 no acepta: mismas columnas, una por sentencia.
        db.execute("ALTER TABLE portal_conversations ADD COLUMN bot_dispatching BOOLEAN NOT NULL DEFAULT FALSE");
        db.execute("ALTER TABLE portal_conversations ADD COLUMN bot_last_id BIGINT NOT NULL DEFAULT 0");
        db.execute("ALTER TABLE portal_conversations ADD COLUMN handoff_requested BOOLEAN NOT NULL DEFAULT FALSE");
        db.execute("ALTER TABLE portal_conversations ADD COLUMN bot_reserved_at TIMESTAMP NULL");
        var knowledge = mock(SchoolKnowledge.class);
        when(knowledge.answer(anyString())).thenReturn(new SchoolKnowledge.Answer("Respuesta automática", false));
        worker = new ConversationWorker(db, new TransactionTemplate(new DataSourceTransactionManager(source)), knowledge,
                new StaticListableBeanFactory().getBeanProvider(PortalChatDelivery.class), mock(WhatsAppAdmission.class));
    }

    private String conversation(String participant, boolean handoff) {
        String ref = UUID.randomUUID().toString();
        db.update("INSERT INTO portal_conversations (reference_id, channel, participant_key, handoff_requested) "
                + "VALUES (?, 'WEB_CHAT', ?, ?)", ref, participant, handoff);
        return ref;
    }

    private void inbound(String ref, String body, int secondsAgo) {
        db.update("INSERT INTO portal_chat_messages (conversation_ref, direction, body, delivery, created_at) "
                + "VALUES (?, 'INBOUND', ?, 'RECEIVED', ?)", ref, body,
                Timestamp.from(Instant.now().minusSeconds(secondsAgo)));
    }

    private int botReplies(String ref) {
        return db.queryForObject("SELECT COUNT(*) FROM portal_chat_messages WHERE conversation_ref = ? "
                + "AND sender_role = 'BOT'", Integer.class, ref);
    }

    @Test
    void answersOnlyAfterTheQuietWindowAndOnlyOnce() {
        String quiet = conversation("quiet", false);
        inbound(quiet, "Horario", 20);
        String fresh = conversation("fresh", false);
        inbound(fresh, "Hola", 1);
        worker.process();
        assertThat(botReplies(quiet)).isEqualTo(1);
        assertThat(botReplies(fresh)).isZero();
        worker.process();
        assertThat(botReplies(quiet)).isEqualTo(1);
    }

    @Test
    void groupsBurstMessagesIntoOneReply() {
        String ref = conversation("burst", false);
        inbound(ref, "Primera", 30);
        inbound(ref, "Segunda", 29);
        worker.process();
        assertThat(botReplies(ref)).isEqualTo(1);
    }

    @Test
    void skipsConversationsAlreadyHandedOffToStaff() {
        String handed = conversation("handoff", true);
        inbound(handed, "Necesito a una persona", 30);
        String assigned = conversation("assigned", false);
        db.update("UPDATE portal_conversations SET assigned_to = 'secretaria.demo' WHERE reference_id = ?", assigned);
        inbound(assigned, "Gracias", 30);
        worker.process();
        assertThat(botReplies(handed)).isZero();
        assertThat(botReplies(assigned)).isZero();
    }

    @Test
    void abandonedReservationIsEscalatedToStaff() {
        String ref = conversation("stuck", false);
        db.update("UPDATE portal_conversations SET bot_dispatching = TRUE, bot_reserved_at = ? WHERE reference_id = ?",
                Timestamp.from(Instant.now().minusSeconds(300)), ref);
        worker.process();
        assertThat(db.queryForObject("SELECT handoff_requested FROM portal_conversations WHERE reference_id = ?",
                Boolean.class, ref)).isTrue();
    }
}
