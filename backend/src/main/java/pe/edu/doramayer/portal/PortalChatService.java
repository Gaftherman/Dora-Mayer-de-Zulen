package pe.edu.doramayer.portal;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Service
public class PortalChatService {
    private static final String WEB = "WEB_CHAT";
    private static final RowMapper<Conversation> CONVERSATION = (rs, i) -> new Conversation(
            rs.getString("reference_id"), rs.getString("channel"), rs.getString("participant_key"),
            rs.getString("assigned_to"), rs.getString("state"), rs.getBoolean("handoff_requested"),
            rs.getTimestamp("updated_at").toInstant());

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final ObjectProvider<PortalChatDelivery> delivery;

    public PortalChatService(JdbcTemplate jdbc, TransactionTemplate tx, ObjectProvider<PortalChatDelivery> delivery) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.delivery = delivery;
    }

    record Conversation(String reference, String channel, String participant, String assignedTo, String state,
                        boolean handoffRequested, Instant updatedAt) {
        Summary summary() {
            return new Summary(reference, channel, assignedTo, state, handoffRequested, updatedAt);
        }
    }
    record Summary(String reference, String channel, String assignedTo, String state,
                   boolean handoffRequested, Instant updatedAt) {}
    record Message(long id, String direction, String body, String delivery, String senderRole, Instant createdAt) {}
    record Thread(Summary conversation, List<Message> messages) {}
    record WebChat(boolean assigned, boolean closed, List<Message> messages) {}
    record Outbound(long id, Conversation conversation, boolean external) {}

    WebChat webChat(String token) {
        var conversation = token == null ? null : byParticipant(WEB, PortalSecrets.sha256(token));
        return conversation == null ? null : new WebChat(conversation.assignedTo() != null,
                "CLOSED".equals(conversation.state()),
                messages(conversation.reference()));
    }

    WebChat webMessage(String token, String body) {
        var participant = PortalSecrets.sha256(token);
        tx.executeWithoutResult(status -> {
            var conversation = ensureConversation(WEB, participant);
            if ("CLOSED".equals(conversation.state())) {
                throw new PortalError(HttpStatus.CONFLICT, "Secretaría cerró esta conversación.");
            }
            jdbc.update("""
                    INSERT INTO portal_chat_messages (conversation_ref, direction, body, delivery)
                    VALUES (?, 'INBOUND', ?, 'RECEIVED')
                    """, conversation.reference(), body.strip());
            touch(conversation.reference());
        });
        return webChat(token);
    }

    /** Receives text from a webhook whose provider signature has already been validated. */
    public void receiveExternal(String channel, String senderId, String externalMessageId, String body) {
        receiveExternal(channel, senderId, externalMessageId, body, Instant.now());
    }

    public void receiveExternal(String channel, String senderId, String externalMessageId, String body,
                                Instant receivedAt) {
        if (!List.of("MESSENGER", "WHATSAPP").contains(channel)
                || senderId == null || !senderId.matches("[A-Za-z0-9._-]{1,100}")
                || externalMessageId == null || externalMessageId.isBlank() || externalMessageId.length() > 256
                || body == null || body.isBlank() || body.length() > 4_000 || receivedAt == null) {
            throw new IllegalArgumentException("Evento de texto externo inválido.");
        }
        var key = PortalSecrets.sha256(channel + ":" + externalMessageId);
        tx.executeWithoutResult(status -> {
            var conversation = ensureConversation(channel, senderId);
            int inserted = jdbc.update("""
                    INSERT INTO portal_chat_messages (conversation_ref, direction, body, delivery, external_key, created_at)
                    VALUES (?, 'INBOUND', ?, 'RECEIVED', ?, ?)
                    ON DUPLICATE KEY UPDATE id = id
                    """, conversation.reference(), body.strip(), key, Timestamp.from(
                            receivedAt.isAfter(Instant.now()) ? Instant.now() : receivedAt));
            if (inserted > 0) {
                touch(conversation.reference());
            }
        });
    }

    List<Summary> inbox() {
        return jdbc.query("""
                SELECT * FROM portal_conversations ORDER BY updated_at DESC, reference_id DESC LIMIT 100
                """, CONVERSATION).stream().map(Conversation::summary).toList();
    }

    Thread thread(String reference) {
        var conversation = requireConversation(reference);
        return new Thread(conversation.summary(), messages(reference));
    }

    Thread assign(String reference, String staff) {
        int assigned = jdbc.update("""
                UPDATE portal_conversations SET assigned_to = ?, updated_at = CURRENT_TIMESTAMP
                WHERE reference_id = ? AND state = 'OPEN' AND bot_dispatching = FALSE
                AND (assigned_to IS NULL OR assigned_to = ?)
                """, staff, reference, staff);
        var thread = thread(reference);
        if (assigned == 0 && (!staff.equals(thread.conversation().assignedTo())
                || !"OPEN".equals(thread.conversation().state()))) {
            throw new PortalError(HttpStatus.CONFLICT, "La conversación está ocupada o cerrada. Actualiza la bandeja.");
        }
        return thread;
    }

    Thread changeState(String reference, String staff, String action) {
        tx.executeWithoutResult(status -> {
            var conversation = requireConversation(reference, true);
            if (conversation.assignedTo() != null && !staff.equals(conversation.assignedTo())) {
                throw new PortalError(HttpStatus.CONFLICT, "Otra persona atiende esta conversación.");
            }
            jdbc.update("""
                    UPDATE portal_chat_messages SET delivery = 'FAILED'
                    WHERE conversation_ref = ? AND delivery = 'PENDING' AND created_at < ?
                    """, reference, Timestamp.from(Instant.now().minus(Duration.ofMinutes(2))));
            var pending = jdbc.queryForObject("""
                    SELECT COUNT(*) FROM portal_chat_messages WHERE conversation_ref = ? AND delivery = 'PENDING'
                    """, Integer.class, reference);
            if (pending != null && pending > 0) {
                throw new PortalError(HttpStatus.CONFLICT, "Hay una respuesta en proceso de envío.");
            }
            var expected = "reopen".equals(action) ? "CLOSED" : "OPEN";
            var next = "close".equals(action) ? "CLOSED" : "OPEN";
            boolean release = "release".equals(action);
            int changed = jdbc.update("""
                    UPDATE portal_conversations SET state = ?, updated_at = CURRENT_TIMESTAMP,
                        assigned_to = CASE WHEN ? THEN NULL ELSE assigned_to END,
                        handoff_requested = CASE WHEN ? THEN FALSE ELSE handoff_requested END,
                        bot_last_id = CASE WHEN ? THEN GREATEST(bot_last_id,
                            COALESCE((SELECT MAX(id) FROM portal_chat_messages
                                WHERE conversation_ref = ? AND direction = 'INBOUND'), 0)) ELSE bot_last_id END
                    WHERE reference_id = ? AND state = ? AND bot_dispatching = FALSE
                    """, next, release, release, release, reference, reference, expected);
            if (changed != 1) {
                throw new PortalError(HttpStatus.CONFLICT, "La conversación cambió o el asistente está enviando. Actualiza la bandeja.");
            }
        });
        return thread(reference);
    }

    private static final int MAX_ATTEMPTS = 3;

    /** Envía los mensajes de secretaría en cola (llamado por el worker, nunca dentro de la petición HTTP). */
    public int dispatchPending() {
        var externalDelivery = delivery.getIfAvailable();
        if (externalDelivery == null) return 0;
        jdbc.update("""
                UPDATE portal_chat_messages SET delivery = 'UNCERTAIN'
                WHERE delivery = 'SENDING' AND next_attempt_at < ?
                """, Timestamp.from(Instant.now().minus(Duration.ofMinutes(2))));
        var due = jdbc.query("""
                SELECT m.id, c.channel, c.participant_key, m.body, m.delivery_attempts
                FROM portal_chat_messages m JOIN portal_conversations c ON c.reference_id = m.conversation_ref
                WHERE m.delivery = 'PENDING' AND m.sender_role = 'STAFF' AND m.direction = 'OUTBOUND'
                  AND (m.next_attempt_at IS NULL OR m.next_attempt_at <= ?)
                ORDER BY m.id LIMIT 20
                """, (rs, i) -> new Queued(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getInt(5)),
                Timestamp.from(Instant.now()));
        int sent = 0;
        for (var item : due) {
            if (jdbc.update("""
                    UPDATE portal_chat_messages SET delivery = 'SENDING', next_attempt_at = ?
                    WHERE id = ? AND delivery = 'PENDING'
                    """, Timestamp.from(Instant.now()), item.id()) != 1) continue;
            try {
                externalDelivery.send(item.channel(), item.participant(), item.body());
                jdbc.update("UPDATE portal_chat_messages SET delivery = 'SENT', next_attempt_at = NULL WHERE id = ?", item.id());
                sent++;
            } catch (RuntimeException ex) {
                int attempts = item.attempts() + 1;
                if (attempts >= MAX_ATTEMPTS) {
                    jdbc.update("UPDATE portal_chat_messages SET delivery = 'FAILED', delivery_attempts = ? WHERE id = ?",
                            attempts, item.id());
                } else {
                    jdbc.update("""
                            UPDATE portal_chat_messages SET delivery = 'PENDING', delivery_attempts = ?, next_attempt_at = ?
                            WHERE id = ?
                            """, attempts, Timestamp.from(Instant.now().plus(Duration.ofSeconds(30L * attempts))), item.id());
                }
            }
        }
        return sent;
    }

    private record Queued(long id, String channel, String participant, String body, int attempts) {}

    Thread reply(String reference, String staff, String body) {
        var externalDelivery = delivery.getIfAvailable();
        var outgoing = Objects.requireNonNull(tx.execute(status -> {
            var conversation = requireConversation(reference, true);
            if (!staff.equals(conversation.assignedTo()) || !"OPEN".equals(conversation.state())) {
                throw new PortalError(HttpStatus.CONFLICT, "Toma la conversación antes de responder.");
            }
            boolean external = !WEB.equals(conversation.channel());
            if (external && externalDelivery == null) {
                throw new PortalError(HttpStatus.SERVICE_UNAVAILABLE, "El canal no tiene envío configurado.");
            }
            if (external) {
                var lastInbound = jdbc.queryForObject("""
                        SELECT MAX(created_at) FROM portal_chat_messages
                        WHERE conversation_ref = ? AND direction = 'INBOUND'
                        """, Timestamp.class, reference);
                if (lastInbound == null || !lastInbound.toInstant().isAfter(Instant.now().minus(Duration.ofHours(24)))) {
                    throw new PortalError(HttpStatus.CONFLICT, "La ventana de 24 horas cerró. Espera un nuevo mensaje del contacto.");
                }
            }
            var key = new GeneratedKeyHolder();
            jdbc.update(connection -> {
                var statement = connection.prepareStatement("""
                        INSERT INTO portal_chat_messages (conversation_ref, direction, body, delivery, sender_role)
                        VALUES (?, 'OUTBOUND', ?, ?, 'STAFF')
                        """, new String[]{"id"});
                statement.setString(1, reference);
                statement.setString(2, body.strip());
                statement.setString(3, external ? "PENDING" : "SENT");
                return statement;
            }, key);
            touch(reference);
            return new Outbound(Objects.requireNonNull(key.getKey()).longValue(), conversation, external);
        }));
        return thread(reference);
    }

    private Conversation ensureConversation(String channel, String participant) {
        jdbc.update("""
                INSERT INTO portal_conversations (reference_id, channel, participant_key) VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE reference_id = reference_id
                """, UUID.randomUUID().toString(), channel, participant);
        return Objects.requireNonNull(byParticipant(channel, participant));
    }

    private Conversation byParticipant(String channel, String participant) {
        return jdbc.query("SELECT * FROM portal_conversations WHERE channel = ? AND participant_key = ?",
                CONVERSATION, channel, participant).stream().findFirst().orElse(null);
    }

    private Conversation requireConversation(String reference) {
        return requireConversation(reference, false);
    }

    private Conversation requireConversation(String reference, boolean lock) {
        return jdbc.query("SELECT * FROM portal_conversations WHERE reference_id = ?" + (lock ? " FOR UPDATE" : ""),
                        CONVERSATION, reference)
                .stream().findFirst().orElseThrow(() ->
                        new PortalError(HttpStatus.NOT_FOUND, "La conversación no está disponible."));
    }

    private List<Message> messages(String reference) {
        return jdbc.query("""
                SELECT * FROM portal_chat_messages WHERE conversation_ref = ? ORDER BY id DESC LIMIT 100
                """, (rs, i) -> new Message(rs.getLong("id"), rs.getString("direction"), rs.getString("body"),
                rs.getString("delivery"), rs.getString("sender_role"), rs.getTimestamp("created_at").toInstant()), reference).reversed();
    }

    private void touch(String reference) {
        jdbc.update("UPDATE portal_conversations SET updated_at = CURRENT_TIMESTAMP WHERE reference_id = ?", reference);
    }
}
