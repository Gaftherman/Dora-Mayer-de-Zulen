package pe.edu.doramayer.web.api;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.BindException;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import pe.edu.doramayer.domain.ContactMessage;
import pe.edu.doramayer.dto.ApiResponse;
import pe.edu.doramayer.repository.ContactMessageRepository;
import pe.edu.doramayer.service.ConsentLedger;
import pe.edu.doramayer.service.IdempotencyKeys;
import pe.edu.doramayer.service.PrivacyNotice;
import pe.edu.doramayer.web.api.dto.ContactRequest;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/contact")
public class ContactApiController {

    private static final ZoneId LIMA = ZoneId.of("America/Lima");

    private final ContactMessageRepository contactMessageRepository;
    private final IdempotencyKeys keys;
    private final ConsentLedger ledger;

    public ContactApiController(ContactMessageRepository contactMessageRepository, IdempotencyKeys keys,
                                ConsentLedger ledger) {
        this.ledger = ledger;
        this.contactMessageRepository = contactMessageRepository;
        this.keys = keys;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Map<String, Object>>> submitContact(
            @Valid @RequestBody ContactRequest request, BindingResult validation,
            HttpServletRequest servletRequest,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) throws BindException {
        // Honeypot check
        if (request.website() != null && !request.website().isBlank()) {
            return ResponseEntity.ok(ApiResponse.ok("Mensaje recibido", Map.of()));
        }
        if (validation.hasErrors()) {
            throw new BindException(validation);
        }

        String key = keys.parse(idempotencyKey);
        String fingerprint = key == null ? null : keys.fingerprint(request);
        ContactMessage saved = key == null ? null : contactMessageRepository.findByIdempotencyKey(key).orElse(null);
        if (saved != null) {
            verificar(saved, fingerprint);
        } else {
            try {
                saved = contactMessageRepository.saveAndFlush(nuevo(request, servletRequest, key, fingerprint));
                ledger.grant("CONTACT", saved.getId(), "CONSULTAS", PrivacyNotice.WEB_VERSION,
                        servletRequest.getRemoteAddr(), servletRequest.getHeader("User-Agent"));
            } catch (DataIntegrityViolationException exception) {
                if (key == null) {
                    throw exception;
                }
                saved = contactMessageRepository.findByIdempotencyKey(key).orElseThrow(() -> exception);
                verificar(saved, fingerprint);
            }
        }

        return ResponseEntity.ok(ApiResponse.ok(
                "¡Mensaje enviado con éxito! Nos comunicaremos con usted a la brevedad.",
                Map.of("id", saved.getId())
        ));
    }

    private void verificar(ContactMessage previous, String fingerprint) {
        if (!fingerprint.equals(previous.getIdempotencyFingerprint())) {
            throw keys.conflict();
        }
    }

    private static ContactMessage nuevo(ContactRequest request, HttpServletRequest servletRequest,
                                        String key, String fingerprint) {
        String userAgent = servletRequest.getHeader("User-Agent");
        ContactMessage msg = new ContactMessage();
        msg.setNombre(request.nombre().trim());
        msg.setCelular(request.celular().trim());
        msg.setCorreo(request.correo().trim().toLowerCase(Locale.ROOT));
        msg.setAsunto(request.asunto().trim());
        msg.setMensaje(request.mensaje().trim());
        msg.setAceptaDatos(request.aceptaPoliticaDatos());
        msg.setNoticeVersion(PrivacyNotice.WEB_VERSION);
        msg.setConsentTimestamp(LocalDateTime.now(LIMA));
        msg.setIpAddress(servletRequest.getRemoteAddr());
        msg.setUserAgent(userAgent == null ? null : userAgent.substring(0, Math.min(userAgent.length(), 512)));
        msg.setIdempotencyKey(key);
        msg.setIdempotencyFingerprint(fingerprint);
        return msg;
    }
}
