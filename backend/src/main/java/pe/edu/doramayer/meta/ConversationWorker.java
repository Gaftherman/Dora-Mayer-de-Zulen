package pe.edu.doramayer.meta;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import pe.edu.doramayer.portal.PortalChatDelivery;
import java.util.List;

@Component
@EnableScheduling
@ConditionalOnProperty(name="school.bot.enabled", havingValue="true")
class ConversationWorker {
    record Turn(String conversation,String channel,String recipient,long lastId,String text) {}
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final SchoolKnowledge knowledge;
    private final WhatsAppAdmission admission;
    private final ObjectProvider<PortalChatDelivery> provider;

    ConversationWorker(JdbcTemplate db,TransactionTemplate tx,SchoolKnowledge knowledge,ObjectProvider<PortalChatDelivery> provider,
                       WhatsAppAdmission admission) {
        this.db=db; this.tx=tx; this.knowledge=knowledge; this.provider=provider; this.admission=admission;
    }

    @Scheduled(fixedDelay=1000)
    void process() {
        // If the process died during an external send, leave its delivery for human review.
        db.update("""
            UPDATE portal_conversations SET bot_dispatching=false,handoff_requested=true
            WHERE bot_dispatching=true AND bot_reserved_at < ?
            """,ago(120));
        var due=db.queryForList("""
            SELECT c.reference_id FROM portal_conversations c JOIN portal_chat_messages m
              ON m.conversation_ref=c.reference_id AND m.id>c.bot_last_id AND m.direction='INBOUND'
            WHERE c.state='OPEN' AND c.assigned_to IS NULL AND c.bot_dispatching=false AND c.handoff_requested=false
            GROUP BY c.reference_id HAVING MAX(m.created_at) <= ?
              OR MIN(m.created_at) <= ?
            ORDER BY MIN(m.created_at) LIMIT 16
            """,String.class,ago(5),ago(15));
        for (var ref:due) {
            Turn turn=tx.execute(s -> reserve(ref));
            if (turn!=null) deliver(turn);
        }
    }

    /**
     * Umbral relativo a la hora de la BASE DE DATOS, no de la JVM: created_at lo escribe MySQL con su propio reloj
     * y la zona del driver (serverTimezone) puede diferir de la del servidor. Leer y reescribir el mismo
     * Timestamp es simétrico, así que la comparación no depende de esa zona.
     */
    private java.sql.Timestamp ago(long seconds) {
        var now=db.queryForObject("SELECT CURRENT_TIMESTAMP",java.sql.Timestamp.class);
        return java.sql.Timestamp.from(now.toInstant().minusSeconds(seconds));
    }

    private Turn reserve(String ref) {
        int changed=db.update("""
            UPDATE portal_conversations SET bot_dispatching=true,bot_reserved_at=CURRENT_TIMESTAMP
            WHERE reference_id=? AND bot_dispatching=false AND state='OPEN'
              AND assigned_to IS NULL AND handoff_requested=false
            """,ref);
        if(changed==0) return null;
        var turns=db.query("""
            SELECT c.channel,c.participant_key,m.id,m.body FROM portal_conversations c JOIN portal_chat_messages m
            ON m.conversation_ref=c.reference_id WHERE c.reference_id=? AND m.id>c.bot_last_id AND m.direction='INBOUND'
            ORDER BY m.id LIMIT 64
            """,(rs,n)->new Turn(ref,rs.getString(1),rs.getString(2),rs.getLong(3),rs.getString(4)),ref);
        if(turns.isEmpty()) {
            db.update("UPDATE portal_conversations SET bot_dispatching=false WHERE reference_id=?",ref);
            return null;
        }
        var last=turns.getLast();
        return new Turn(ref,last.channel(),last.recipient(),last.lastId(),
            String.join("\n",turns.stream().map(Turn::text).toList()));
    }

    private void deliver(Turn turn) {
        var answer="WHATSAPP".equals(turn.channel())
            ? admission.handle(turn.recipient(),turn.lastId(),turn.text()).orElseGet(()->knowledge.answer(turn.text()))
            : knowledge.answer(turn.text());
        String delivery="SENT";
        if (!"WEB_CHAT".equals(turn.channel())) {
            try {
                Integer recent=db.queryForObject("SELECT COUNT(*) FROM portal_chat_messages WHERE id=? AND created_at>?",Integer.class,turn.lastId(),ago(24*3600));
                if (recent==null || recent!=1) delivery="EXPIRED";
                else provider.getObject().send(turn.channel(),turn.recipient(),answer.text());
            } catch(RuntimeException failure) {
                delivery="UNCERTAIN";
            }
        }
        String result=delivery;
        tx.executeWithoutResult(status->{
            db.update("INSERT INTO portal_chat_messages(conversation_ref,direction,body,delivery,sender_role) VALUES(?,'OUTBOUND',?,?,'BOT')",
                turn.conversation(),answer.text(),result);
            db.update("""
                UPDATE portal_conversations SET bot_last_id=?,bot_dispatching=false,bot_reserved_at=NULL,
                handoff_requested=?,updated_at=CURRENT_TIMESTAMP WHERE reference_id=?
                """,turn.lastId(),answer.needsStaff() || !"SENT".equals(result),turn.conversation());
        });
    }
}
