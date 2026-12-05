package pe.edu.doramayer.meta;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.text.Normalizer;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

@Component
class SchoolKnowledge {
    record Answer(String text, boolean needsStaff) {}
    private final Cache<String,String> facts=Caffeine.newBuilder().maximumSize(32).build();
    private static final Map<String, Pattern> INTENTS=Map.of(
        "location",Pattern.compile("\\b(direccion|ubicacion|ubicados|donde queda|como llego)\\b"),
        "levels",Pattern.compile("\\b(niveles|grados que ofrecen)\\b"),
        "contact",Pattern.compile("\\b(telefono|correo|contacto)\\b"),
        "history",Pattern.compile("\\b(historia|fundadores|fundacion|lema)\\b"));
    private final org.springframework.beans.factory.ObjectProvider<IntentClassifier> classifier;
    SchoolKnowledge(ObjectMapper mapper,@Value("${school.knowledge:classpath:school/facts.json}") Resource resource,
                    org.springframework.beans.factory.ObjectProvider<IntentClassifier> classifier) throws IOException {
        this.classifier=classifier;
        try (var input=resource.getInputStream()) {
            JsonNode doc=mapper.readTree(input);
            if (doc.path("version").asText().isBlank()) throw new IOException("Missing knowledge version");
            for (String key:INTENTS.keySet()) {
                String text=doc.path("answers").path(key).asText();
                if (text.isBlank()) throw new IOException("Missing approved answer: " + key);
                facts.put(key,text);
            }
        }
    }
    Answer answer(String body) {
        String query=Normalizer.normalize(body.toLowerCase(Locale.ROOT), Normalizer.Form.NFD).replaceAll("\\p{M}+","");
        if (!query.matches("(?s).*(pension|vacante|cupo|fecha|cuando|costo|cuanto|cuesta|cuota|beca|descuento|tarifa|mensualidad|saldo|deuda|pag[oa]|precio|persona|asesor|humano|reclamo|queja).*")) {
            var intents=INTENTS.entrySet().stream().filter(e -> e.getValue().matcher(query).find()).toList();
            if (intents.size()==1) return new Answer(facts.getIfPresent(intents.get(0).getKey()),false);
            if (intents.isEmpty() && classifier.getIfAvailable()!=null) {
                String known=facts.getIfPresent(classifier.getObject().classify(query));
                if(known!=null) return new Answer(known,false);
            }
            if (query.strip().matches("hola[!. ]*|buen[oa]s (dias|tardes|noches)[!. ]*"))
                return new Answer("Hola, soy el asistente del colegio. Puedo ayudarte con ubicación, niveles, contacto e historia. Puedes pedir atención de secretaría.",false);
        }
        return new Answer("Secretaría revisará tu consulta para darte información confirmada.",true);
    }
}
