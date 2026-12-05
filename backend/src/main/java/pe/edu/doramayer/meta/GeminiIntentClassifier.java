package pe.edu.doramayer.meta;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Component
@ConditionalOnProperty(name="school.llm.enabled",havingValue="true")
class GeminiIntentClassifier implements IntentClassifier {
    private static final Set<String> VOCABULARY=Set.of("llegar","visitar","telefono","llamar","comunicarme",
        "escribir","cursos","primaria","secundaria","inicial","historia","fundadores","fundaron","fundaronlo");
    private static final List<String> LABELS=List.of("location","contact","levels","history","unknown");
    private final RestClient client;
    private final String model;

    GeminiIntentClassifier(@Value("${school.llm.api-key}") String key,
                     @Value("${school.llm.model:gemini-3.1-flash-lite}") String model) {
        if (!model.matches("gemini-[a-zA-Z0-9.-]+")) throw new IllegalArgumentException("Invalid classifier model");
        this.model=model;
        var requests=new SimpleClientHttpRequestFactory();
        requests.setConnectTimeout(Duration.ofSeconds(2));
        requests.setReadTimeout(Duration.ofSeconds(3));
        client=RestClient.builder().requestFactory(requests).baseUrl("https://generativelanguage.googleapis.com")
            .defaultHeader("x-goog-api-key",key).build();
    }

    @Override
    public String classify(String normalized) {
        // Only transmit approved vocabulary. Free text, numbers and conversational history stay local.
        String words=String.join(" ",Arrays.stream(normalized.split("[^a-z]+")).filter(VOCABULARY::contains).distinct().limit(8).toList());
        if(words.isBlank()) return "unknown";
        var payload=Map.of("contents",List.of(Map.of("parts",List.of(Map.of("text",
            "Clasifica estas palabras de admisión escolar. Ante ambigüedad elige unknown. Palabras: "+words)))),
            "generationConfig",Map.of("temperature",0.0,"responseMimeType","text/x.enum",
                "responseSchema",Map.of("type","STRING","enum",LABELS),"maxOutputTokens",64));
        try {
            JsonNode result=client.post().uri("/v1beta/models/{model}:generateContent",model)
                .body(payload).retrieve().body(JsonNode.class);
            if(result==null) return "unknown";
            String key=result.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText().strip();
            return LABELS.contains(key)?key:"unknown";
        } catch(org.springframework.web.client.RestClientException unavailable) { return "unknown"; }
    }
}
