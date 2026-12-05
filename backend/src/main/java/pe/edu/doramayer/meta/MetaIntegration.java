package pe.edu.doramayer.meta;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import pe.edu.doramayer.portal.PortalChatDelivery;
import pe.edu.doramayer.portal.PortalChatService;
import pe.edu.doramayer.service.LeadInterestService;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Map;

@Configuration
@EnableScheduling
@ConditionalOnProperty(name="school.meta.enabled", havingValue="true")
class MetaScheduling {}

@RestController
@RequestMapping("/api/webhooks/meta")
@ConditionalOnProperty(name="school.meta.enabled", havingValue="true")
class MetaIntegration {
    private final String secret, verifyToken, numberId, pageId;
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final TransactionTemplate tx;
    private final PortalChatService inbox;
    private final LeadInterestService interests;
    private static final java.util.regex.Pattern REFERENCE = java.util.regex.Pattern.compile(
        "(?i)\\bRef:\\s*([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])");

    MetaIntegration(@Value("${school.meta.app-secret}") String secret,
                    @Value("${school.meta.verify-token}") String verifyToken,
                    @Value("${school.meta.number-id}") String numberId,
                    @Value("${school.meta.page-id}") String pageId,
                    JdbcTemplate db, ObjectMapper json, TransactionTemplate tx, PortalChatService inbox,
                    LeadInterestService interests) {
        if (secret.isBlank() || verifyToken.isBlank() || pageId.isBlank() || numberId.isBlank())
            throw new IllegalArgumentException("Missing Meta configuration");
        this.secret=secret; this.verifyToken=verifyToken; this.numberId=numberId; this.pageId=pageId;
        this.db=db; this.json=json; this.tx=tx; this.inbox=inbox; this.interests=interests;
    }

    @GetMapping
    ResponseEntity<String> challenge(@RequestParam("hub.mode") String mode,
        @RequestParam("hub.verify_token") String token, @RequestParam("hub.challenge") String challenge) {
        if ("subscribe".equals(mode) && MessageDigest.isEqual(verifyToken.getBytes(StandardCharsets.UTF_8),
                token.getBytes(StandardCharsets.UTF_8))) return ResponseEntity.ok(challenge);
        return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
    }

    @PostMapping
    ResponseEntity<Void> receive(@RequestHeader(value="X-Hub-Signature-256", defaultValue="") String signature,
                                  @RequestBody byte[] raw) throws Exception {
        if (raw.length > 1024 * 1024) return ResponseEntity.status(413).build();
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        if (!signature.matches("sha256=[a-fA-F0-9]{64}") ||
            !MessageDigest.isEqual(mac.doFinal(raw), HexFormat.of().parseHex(signature.substring(7))))
            return ResponseEntity.status(403).build();
        JsonNode payload = json.readTree(raw);
        tx.executeWithoutResult(status -> {
            for (JsonNode entry : payload.path("entry")) {
                if ("page".equals(payload.path("object").asText()) && pageId.equals(entry.path("id").asText())) {
                    for (JsonNode event : entry.path("messaging")) {
                        JsonNode msg=event.path("message");
                        if (!msg.path("is_echo").asBoolean() && pageId.equals(event.path("recipient").path("id").asText()))
                            store("MESSENGER", msg.path("mid").asText(), event.path("sender").path("id").asText(),
                                msg.path("text").asText(), event.path("timestamp").asLong());
                    }
                } else if ("whatsapp_business_account".equals(payload.path("object").asText())) {
                    for (JsonNode change : entry.path("changes")) {
                        JsonNode value=change.path("value");
                        if (!numberId.equals(value.path("metadata").path("phone_number_id").asText())) continue;
                        for (JsonNode msg : value.path("messages"))
                            store("WHATSAPP",msg.path("id").asText(),msg.path("from").asText(),
                                msg.path("text").path("body").asText(),msg.path("timestamp").asLong() * 1000L);
                    }
                }
            }
        });
        return ResponseEntity.ok().build();
    }

    private void store(String channel, String key, String sender, String body, long timestamp) {
        if (key.isBlank() || key.length()>255 || !sender.matches("[A-Za-z0-9._-]{1,100}") || body.isBlank()) return;
        if (body.length()>4000) body=body.substring(0,4000);
        long trustedTime = timestamp > 0 && timestamp <= System.currentTimeMillis() + 60_000L
            ? Math.min(timestamp, System.currentTimeMillis()) : 1000L;
        db.update("INSERT INTO meta_inbox(channel,event_key,sender_key,body,provider_time_ms) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE event_key=event_key",
                channel,key,sender,body,trustedTime);
    }

    @Scheduled(fixedDelay=1000)
    void dispatch() {
        tx.executeWithoutResult(status -> {
            var rows=db.queryForList("SELECT channel,event_key,sender_key,body,provider_time_ms FROM meta_inbox WHERE processed_at IS NULL ORDER BY received_at LIMIT 20 FOR UPDATE SKIP LOCKED");
            for (var row: rows) {
                String channel=(String)row.get("channel"), key=(String)row.get("event_key");
                String sender=(String)row.get("sender_key"), body=(String)row.get("body");
                var reference=REFERENCE.matcher(body);
                if ("WHATSAPP".equals(channel) && reference.find()) {
                    var result=interests.consumeWhatsAppReference(reference.group(1),sender,key);
                    body=result==LeadInterestService.WhatsAppReferenceResult.INVALID
                        ? "Solicitud de continuidad que requiere verificación de secretaría."
                        : "Solicitud web vinculada con el número de admisión verificado.";
                }
                Number sentAt=(Number)row.get("provider_time_ms");
                inbox.receiveExternal(channel,sender,key,body,java.time.Instant.ofEpochMilli(sentAt==null?1000L:sentAt.longValue()));
                db.update("UPDATE meta_inbox SET processed_at=CURRENT_TIMESTAMP, body='' WHERE channel=? AND event_key=?",channel,key);
            }
        });
    }
}

@org.springframework.stereotype.Component
@ConditionalOnProperty(name="school.meta.enabled", havingValue="true")
class MetaDelivery implements PortalChatDelivery {
    private final RestClient graph;
    private final String waToken, pageToken, numberId, pageId;
    MetaDelivery(@Value("${school.meta.graph-version}") String version, @Value("${school.meta.wa-token}") String waToken,
                 @Value("${school.meta.page-token}") String pageToken, @Value("${school.meta.number-id}") String numberId,
                 @Value("${school.meta.page-id}") String pageId) {
        if (!version.matches("v[0-9]+\\.[0-9]+")) throw new IllegalArgumentException("Invalid Graph version");
        var requestFactory = new org.springframework.http.client.SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(2));
        requestFactory.setReadTimeout(Duration.ofSeconds(5));
        graph=RestClient.builder().baseUrl("https://graph.facebook.com/"+version).requestFactory(requestFactory).build();
        this.waToken=waToken; this.pageToken=pageToken; this.numberId=numberId; this.pageId=pageId;
    }
    @Override public void send(String channel, String recipientId, String body) {
        boolean wa="WHATSAPP".equals(channel);
        if (!wa && !"MESSENGER".equals(channel)) throw new IllegalArgumentException("Unknown channel");
        Map<String,Object> payload = wa
            ? Map.of("messaging_product","whatsapp","to",recipientId,"type","text","text",Map.of("body",body))
            : Map.of("recipient",Map.of("id",recipientId),"messaging_type","RESPONSE","message",Map.of("text",body));
        graph.post().uri("/{id}/messages",wa?numberId:pageId)
             .headers(h -> h.setBearerAuth(wa?waToken:pageToken)).body(payload).retrieve().toBodilessEntity();
    }
}
