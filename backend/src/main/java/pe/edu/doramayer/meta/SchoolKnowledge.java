package pe.edu.doramayer.meta;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/** Respuestas aprobadas del colegio. Nunca inventa datos: lo sensible o desconocido se deriva a secretaría. */
@Component
class SchoolKnowledge {
    record Answer(String text, boolean needsStaff) {}
    record Action(String tipo, String etiqueta, String destino) {}
    record Topic(String id, String pregunta) {}
    /** Respuesta enriquecida del asistente web: texto, acciones sugeridas y si debe continuar con una persona. */
    record Reply(String texto, List<Action> acciones, boolean derivar) {}

    static final String HANDOFF_TEXT = "Esa información la confirma secretaría. Escríbenos por WhatsApp y te responderán en horario de atención.";
    static final String GREETING_TEXT = "Hola, soy el asistente del colegio. Elige una pregunta o escribe la tuya: te ayudo con ubicación, horario, admisión y más.";
    private static final String SENSITIVE =
        "(?s).*(pension|vacante|cupo|fecha|cuando|costo|cuanto|cuesta|cuota|beca|descuento|tarifa|mensualidad|saldo|deuda|pag[oa]|precio|persona|asesor|humano|reclamo|queja).*";

    private static final Map<String, Pattern> INTENTS = new LinkedHashMap<>();
    static {
        INTENTS.put("location", Pattern.compile("\\b(direccion|ubicacion|ubicados|donde queda|donde quedan|donde estan|donde se encuentran|como llego)\\b"));
        INTENTS.put("levels", Pattern.compile("\\b(niveles|grados que ofrecen)\\b"));
        INTENTS.put("contact", Pattern.compile("\\b(telefono|correo|contacto)\\b"));
        INTENTS.put("history", Pattern.compile("\\b(historia|fundadores|fundacion|lema)\\b"));
        INTENTS.put("schedule", Pattern.compile("\\b(horario|horarios|a que hora|hora de atencion)\\b"));
        INTENTS.put("secretaria", Pattern.compile("\\b(secretaria|hablo con|hablar con|comunicarme|comunico)\\b"));
        INTENTS.put("admission", Pattern.compile("\\b(inscribo|inscribir|inscripcion|matricular|matricula|postular|admision)\\b"));
        INTENTS.put("psychology", Pattern.compile("\\b(psicolog\\w*)\\b"));
        INTENTS.put("homework", Pattern.compile("\\b(tareas?)\\b"));
        INTENTS.put("summer", Pattern.compile("\\b(vacaciones utiles|verano)\\b"));
    }

    private final Map<String, String> facts = new LinkedHashMap<>();
    private final Map<String, List<Action>> actions = new LinkedHashMap<>();
    private final List<Topic> topics = new ArrayList<>();
    private final ObjectProvider<IntentClassifier> classifier;

    SchoolKnowledge(ObjectMapper mapper, @Value("${school.knowledge:classpath:school/facts.json}") Resource resource,
                    ObjectProvider<IntentClassifier> classifier) throws IOException {
        this.classifier = classifier;
        try (var input = resource.getInputStream()) {
            JsonNode doc = mapper.readTree(input);
            if (doc.path("version").asText().isBlank()) throw new IOException("Missing knowledge version");
            for (String key : INTENTS.keySet()) {
                String text = doc.path("answers").path(key).asText();
                if (text.isBlank()) throw new IOException("Missing approved answer: " + key);
                facts.put(key, text);
                var list = new ArrayList<Action>();
                for (JsonNode a : doc.path("actions").path(key)) {
                    list.add(new Action(a.path("tipo").asText(), a.path("etiqueta").asText(), a.path("destino").asText()));
                }
                actions.put(key, List.copyOf(list));
            }
            for (JsonNode t : doc.path("topics")) {
                String id = t.path("id").asText();
                if (!facts.containsKey(id)) throw new IOException("Topic without approved answer: " + id);
                topics.add(new Topic(id, t.path("pregunta").asText()));
            }
        }
    }

    List<Topic> topics() {
        return List.copyOf(topics);
    }

    /** Respuesta de un botón; null si el tema no existe. */
    Reply topic(String id) {
        return facts.containsKey(id) ? known(id) : null;
    }

    /** Respuesta a texto libre para el asistente web. */
    Reply ask(String body) {
        String key = resolve(body);
        if (key == null) return new Reply(HANDOFF_TEXT, handoffActions(), true);
        if ("greeting".equals(key)) return new Reply(GREETING_TEXT, List.of(), false);
        return known(key);
    }

    /** Respuesta de texto para el bot de canales externos (comportamiento previo). */
    Answer answer(String body) {
        String key = resolve(body);
        if (key == null) return new Answer("Secretaría revisará tu consulta para darte información confirmada.", true);
        if ("greeting".equals(key))
            return new Answer("Hola, soy el asistente del colegio. Puedo ayudarte con ubicación, niveles, contacto e historia. Puedes pedir atención de secretaría.", false);
        return new Answer(facts.get(key), false);
    }

    private Reply known(String key) {
        return new Reply(facts.get(key), actions.get(key), false);
    }

    private static List<Action> handoffActions() {
        return List.of(new Action("whatsapp", "Escribir por WhatsApp", "Hola, tengo una consulta para secretaría."));
    }

    /** Clave de intención única, "greeting", o null cuando hay que derivar a una persona. */
    private String resolve(String body) {
        String query = Normalizer.normalize(body.toLowerCase(Locale.ROOT), Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        if (query.matches(SENSITIVE)) return null;
        var intents = INTENTS.entrySet().stream().filter(e -> e.getValue().matcher(query).find()).toList();
        if (intents.size() == 1) return intents.get(0).getKey();
        if (intents.isEmpty()) {
            if (classifier.getIfAvailable() != null) {
                String key = classifier.getObject().classify(query);
                if (key != null && facts.containsKey(key)) return key;
            }
            if (query.strip().matches("hola[!. ]*|buen[oa]s (dias|tardes|noches)[!. ]*")) return "greeting";
        }
        return null;
    }
}
