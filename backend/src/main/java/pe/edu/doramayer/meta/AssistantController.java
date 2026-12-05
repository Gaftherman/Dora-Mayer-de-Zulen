package pe.edu.doramayer.meta;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.time.Duration;
import java.util.List;

/**
 * Asistente público del colegio: preguntas frecuentes con respuestas aprobadas.
 * Solo GET, sin cookies ni persistencia, y no registra lo que escribe la familia.
 */
@RestController
@RequestMapping("/api/assistant")
class AssistantController {
    private static final int MAX_QUESTION = 300;
    private final SchoolKnowledge knowledge;

    AssistantController(SchoolKnowledge knowledge) {
        this.knowledge = knowledge;
    }

    @GetMapping("/topics")
    ResponseEntity<List<SchoolKnowledge.Topic>> topics() {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(10)).cachePublic()).body(knowledge.topics());
    }

    @GetMapping("/answer")
    ResponseEntity<SchoolKnowledge.Reply> answer(@RequestParam(required = false) String topic,
                                                 @RequestParam(required = false) String q) {
        if (topic != null && !topic.isBlank()) {
            var reply = knowledge.topic(topic);
            if (reply == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tema desconocido");
            return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(10)).cachePublic()).body(reply);
        }
        if (q == null || q.isBlank() || q.length() > MAX_QUESTION) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Consulta vacía o demasiado larga");
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(knowledge.ask(q));
    }
}
