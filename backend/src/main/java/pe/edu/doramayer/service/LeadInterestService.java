package pe.edu.doramayer.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Validator;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pe.edu.doramayer.domain.Lead;
import pe.edu.doramayer.repository.LeadRepository;
import pe.edu.doramayer.web.api.dto.LeadRequest;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class LeadInterestService {

    public enum WhatsAppReferenceResult {
        LINKED,
        ALREADY_LINKED,
        INVALID
    }

    public record Registro(long id, String codigoAuditable, String fechaHora, String whatsappRedirectUrl) {}

    private static final ZoneId LIMA = ZoneId.of("America/Lima");
    private static final DateTimeFormatter DATE_TIME_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss");
    private static final Pattern REFERENCE = Pattern.compile("[A-Za-z0-9_-]{43}");
    private static final Pattern WHATSAPP_PHONE = Pattern.compile("(?:\\+?51)?(9[0-9]{8})");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final LeadRepository leads;
    private final ObjectMapper json;
    private final Validator validator;
    private final String whatsappNumber;
    private final ConsentLedger ledger;

    public LeadInterestService(LeadRepository leads, ObjectMapper json, Validator validator,
                               @Value("${app.school.whatsapp}") String whatsappNumber, ConsentLedger ledger) {
        this.ledger = ledger;
        this.leads = leads;
        this.json = json;
        this.validator = validator;
        this.whatsappNumber = whatsappNumber.replaceAll("[^0-9]", "");
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Registro registrarWeb(LeadRequest request, String clientIp, String userAgent, String keyHeader) {
        validate(request);
        LocalDateTime now = LocalDateTime.now(LIMA);
        Lead lead = nuevoLead(request, now);
        lead.setOrigen("WEB");
        lead.setIpAddress(clientIp);
        lead.setUserAgent(userAgent == null ? null : userAgent.substring(0, Math.min(userAgent.length(), 512)));
        if (lead.getCelular() != null) {
            byte[] nonce = new byte[32];
            RANDOM.nextBytes(nonce);
            lead.setWhatsappReference(Base64.getUrlEncoder().withoutPadding().encodeToString(nonce));
            lead.setWhatsappReferenceExpiresAt(now.plusMinutes(30));
        }
        String key = keyHeader == null ? null : parseIdempotencyKey(keyHeader);
        Lead saved = guardar(lead, request, key);
        if (saved == lead) {
            ledger.grant("LEAD", saved.getId(), "ADMISION", PrivacyNotice.WEB_VERSION, clientIp, userAgent);
        }
        return receipt(saved);
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Registro registrarWhatsApp(LeadRequest request, String senderPhone, String providerMessageId) {
        validate(request);
        String phone = nationalNumber(senderPhone);
        if (phone == null || !phone.equals(request.celular()) || !validEvidence(providerMessageId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El remitente de WhatsApp no pudo verificarse.");
        }
        LocalDateTime now = LocalDateTime.now(LIMA);
        Lead lead = nuevoLead(request, now);
        lead.setOrigen("WHATSAPP");
        lead.setWhatsappLinkedAt(now);
        lead.setWhatsappChannelEvidence(providerMessageId);
        lead.setNoticeVersion(PrivacyNotice.WHATSAPP_VERSION);
        Lead saved = guardar(lead, request, sha256(providerMessageId.getBytes(StandardCharsets.UTF_8)));
        if (saved == lead) {
            ledger.grant("LEAD", saved.getId(), "ADMISION", PrivacyNotice.WHATSAPP_VERSION, null, null);
        }
        return receipt(saved);
    }

    @Transactional
    public WhatsAppReferenceResult consumeWhatsAppReference(String reference, String senderPhone, String providerMessageId) {
        String phone = nationalNumber(senderPhone);
        if (reference == null || !REFERENCE.matcher(reference).matches()
                || phone == null || !validEvidence(providerMessageId)) {
            return WhatsAppReferenceResult.INVALID;
        }
        if (leads.linkWhatsAppReference(reference, phone, providerMessageId, LocalDateTime.now(LIMA)) == 1) {
            return WhatsAppReferenceResult.LINKED;
        }
        return leads.existsByWhatsappReferenceAndCelularAndWhatsappChannelEvidence(reference, phone, providerMessageId)
                ? WhatsAppReferenceResult.ALREADY_LINKED : WhatsAppReferenceResult.INVALID;
    }

    private void validate(LeadRequest request) {
        if (optionalText(request.website()) != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La solicitud no pudo procesarse.");
        }
        var violations = validator.validate(request);
        if (!violations.isEmpty()) {
            throw new ConstraintViolationException(violations);
        }
    }

    private static Lead nuevoLead(LeadRequest request, LocalDateTime now) {
        String celular = optionalText(request.celular());
        String correo = optionalText(request.correo());
        if (celular == null && correo == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Debe proporcionar un celular o un correo electrónico.");
        }
        Lead lead = new Lead();
        lead.setApoderadoNombres(request.apoderadoNombres().trim());
        lead.setApoderadoApellidos(request.apoderadoApellidos().trim());
        lead.setDocumento(optionalText(request.documento()));
        lead.setCelular(celular);
        lead.setCorreo(correo == null ? null : correo.toLowerCase(Locale.ROOT));
        lead.setAlumnoNombre(request.alumnoNombre().trim());
        lead.setNivel(request.nivel().toUpperCase(Locale.ROOT));
        lead.setGrado(request.grado().trim());
        lead.setAceptaDatos(request.aceptaPoliticaDatos());
        lead.setAceptaTerminos(request.aceptaTerminos());
        lead.setCreatedAt(now);
        lead.setConsentTimestamp(now);
        lead.setNoticeVersion(PrivacyNotice.WEB_VERSION);
        return lead;
    }

    private Lead guardar(Lead lead, LeadRequest request, String key) {
        if (key == null) {
            return leads.saveAndFlush(lead);
        }
        String fingerprint = fingerprint(request);
        Lead previous = leads.findByIdempotencyKey(key).orElse(null);
        if (previous != null) {
            return verificarContenido(previous, fingerprint);
        }
        lead.setIdempotencyKey(key);
        lead.setIdempotencyFingerprint(fingerprint);
        try {
            // Each repository call commits or rolls back before the receipt is created.
            return leads.saveAndFlush(lead);
        } catch (DataIntegrityViolationException exception) {
            Lead winner = leads.findByIdempotencyKey(key).orElseThrow(() -> exception);
            return verificarContenido(winner, fingerprint);
        }
    }

    private static Lead verificarContenido(Lead previous, String fingerprint) {
        if (!fingerprint.equals(previous.getIdempotencyFingerprint())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "La clave de envío ya pertenece a otra solicitud de admisión.");
        }
        return previous;
    }

    private static String parseIdempotencyKey(String header) {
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

    private String fingerprint(LeadRequest request) {
        try {
            return sha256(json.writeValueAsBytes(request));
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("No se pudo verificar la identidad del envío.", exception);
        }
    }

    private static String sha256(byte[] value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 no está disponible.", exception);
        }
    }

    private Registro receipt(Lead lead) {
        String codigo = String.format(Locale.ROOT, "ADM-%d-%04d", lead.getCreatedAt().getYear(), lead.getId());
        String text = lead.getWhatsappReference() == null ? "Hola, quisiera información sobre admisión."
                : "Hola, registré una solicitud de admisión. Ref: " + lead.getWhatsappReference();
        String whatsappUrl = "https://wa.me/" + whatsappNumber + "?text=" + URLEncoder.encode(text, StandardCharsets.UTF_8);
        return new Registro(lead.getId(), codigo, lead.getCreatedAt().format(DATE_TIME_FORMATTER), whatsappUrl);
    }

    private static String optionalText(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String nationalNumber(String phone) {
        if (phone == null) {
            return null;
        }
        var matcher = WHATSAPP_PHONE.matcher(phone);
        return matcher.matches() ? matcher.group(1) : null;
    }

    private static boolean validEvidence(String providerMessageId) {
        return providerMessageId != null && providerMessageId.length() <= 255
                && !providerMessageId.isEmpty() && providerMessageId.chars().allMatch(c -> c >= 33 && c <= 126);
    }
}
