package pe.edu.doramayer.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;

/** Shared parsing and content fingerprinting for the Idempotency-Key header. */
@Component
public class IdempotencyKeys {

    private final ObjectMapper json;

    public IdempotencyKeys(ObjectMapper json) {
        this.json = json;
    }

    /** Returns null when the header is absent; rejects anything that is not a canonical UUID. */
    public String parse(String header) {
        if (header == null || header.isBlank()) {
            return null;
        }
        try {
            UUID uuid = UUID.fromString(header);
            if (uuid.toString().equalsIgnoreCase(header)) {
                return uuid.toString();
            }
        } catch (IllegalArgumentException ignored) {
            // Respond uniformly for malformed keys.
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La clave de envío debe ser un UUID.");
    }

    public String fingerprint(Object request) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(json.writeValueAsBytes(request)));
        } catch (JsonProcessingException | NoSuchAlgorithmException exception) {
            throw new IllegalStateException("No se pudo verificar la identidad del envío.", exception);
        }
    }

    public ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT,
                "La clave de envío ya pertenece a otra solicitud.");
    }
}
