package pe.edu.doramayer.portal;

import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Vacía la cola de respuestas de secretaría fuera de la petición HTTP. */
@Component
@EnableScheduling
class StaffOutboxWorker {
    private final PortalChatService chat;

    StaffOutboxWorker(PortalChatService chat) {
        this.chat = chat;
    }

    @Scheduled(fixedDelay = 2000)
    void drain() {
        try {
            chat.dispatchPending();
        } catch (RuntimeException ignored) {
            // La siguiente ejecución reintenta; los mensajes siguen en la cola.
        }
    }
}
