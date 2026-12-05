package pe.edu.doramayer.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "leads", uniqueConstraints = {
        @UniqueConstraint(name = "uk_leads_idempotency_key", columnNames = "idempotency_key"),
        @UniqueConstraint(name = "uk_leads_whatsapp_reference", columnNames = "whatsapp_reference")
})
public class Lead {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "apoderado_nombres", nullable = false, length = 120)
    private String apoderadoNombres;

    @Column(name = "apoderado_apellidos", nullable = false, length = 120)
    private String apoderadoApellidos;

    @Column(length = 20)
    private String documento;

    @Column(length = 20)
    private String celular;

    @Column(length = 150)
    private String correo;

    @Column(name = "alumno_nombre", nullable = false, length = 150)
    private String alumnoNombre;

    @Column(nullable = false, length = 20)
    private String nivel; // INICIAL, PRIMARIA, SECUNDARIA

    @Column(nullable = false, length = 50)
    private String grado;

    @Column(name = "acepta_datos", nullable = false)
    private Boolean aceptaDatos = false;

    @Column(name = "acepta_terminos", nullable = false)
    private Boolean aceptaTerminos = false;

    // Nullable for admissions created before consent audit was introduced.
    @Column(name = "consent_timestamp", updatable = false)
    private LocalDateTime consentTimestamp;

    @Column(name = "ip_address", length = 45, updatable = false)
    private String ipAddress;

    @Column(name = "user_agent", length = 512, updatable = false)
    private String userAgent;

    @Column(name = "idempotency_key", length = 64, updatable = false)
    private String idempotencyKey;

    @Column(name = "idempotency_fingerprint", length = 64, updatable = false)
    private String idempotencyFingerprint;

    @Column(name = "notice_version", length = 20)
    private String noticeVersion;

    public String getNoticeVersion() { return noticeVersion; }
    public void setNoticeVersion(String noticeVersion) { this.noticeVersion = noticeVersion; }

    @Column(name = "origen", nullable = false, length = 8, updatable = false)
    private String origen = "WEB";

    @Column(name = "whatsapp_reference", length = 43, updatable = false)
    private String whatsappReference;

    @Column(name = "whatsapp_reference_expires_at", updatable = false)
    private LocalDateTime whatsappReferenceExpiresAt;

    @Column(name = "whatsapp_linked_at")
    private LocalDateTime whatsappLinkedAt;

    @Column(name = "whatsapp_channel_evidence", length = 255)
    private String whatsappChannelEvidence;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public Lead() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getApoderadoNombres() { return apoderadoNombres; }
    public void setApoderadoNombres(String apoderadoNombres) { this.apoderadoNombres = apoderadoNombres; }

    public String getApoderadoApellidos() { return apoderadoApellidos; }
    public void setApoderadoApellidos(String apoderadoApellidos) { this.apoderadoApellidos = apoderadoApellidos; }

    public String getDocumento() { return documento; }
    public void setDocumento(String documento) { this.documento = documento; }

    public String getCelular() { return celular; }
    public void setCelular(String celular) { this.celular = celular; }

    public String getCorreo() { return correo; }
    public void setCorreo(String correo) { this.correo = correo; }

    public String getAlumnoNombre() { return alumnoNombre; }
    public void setAlumnoNombre(String alumnoNombre) { this.alumnoNombre = alumnoNombre; }

    public String getNivel() { return nivel; }
    public void setNivel(String nivel) { this.nivel = nivel; }

    public String getGrado() { return grado; }
    public void setGrado(String grado) { this.grado = grado; }

    public Boolean getAceptaDatos() { return aceptaDatos; }
    public void setAceptaDatos(Boolean aceptaDatos) { this.aceptaDatos = aceptaDatos; }

    public Boolean getAceptaTerminos() { return aceptaTerminos; }
    public void setAceptaTerminos(Boolean aceptaTerminos) { this.aceptaTerminos = aceptaTerminos; }

    public LocalDateTime getConsentTimestamp() { return consentTimestamp; }
    public void setConsentTimestamp(LocalDateTime consentTimestamp) { this.consentTimestamp = consentTimestamp; }

    public String getIpAddress() { return ipAddress; }
    public void setIpAddress(String ipAddress) { this.ipAddress = ipAddress; }

    public String getUserAgent() { return userAgent; }
    public void setUserAgent(String userAgent) { this.userAgent = userAgent; }

    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }

    public String getIdempotencyFingerprint() { return idempotencyFingerprint; }
    public void setIdempotencyFingerprint(String idempotencyFingerprint) { this.idempotencyFingerprint = idempotencyFingerprint; }

    public String getOrigen() { return origen; }
    public void setOrigen(String origen) { this.origen = origen; }

    public String getWhatsappReference() { return whatsappReference; }
    public void setWhatsappReference(String whatsappReference) { this.whatsappReference = whatsappReference; }

    public LocalDateTime getWhatsappReferenceExpiresAt() { return whatsappReferenceExpiresAt; }
    public void setWhatsappReferenceExpiresAt(LocalDateTime expiresAt) { this.whatsappReferenceExpiresAt = expiresAt; }

    public LocalDateTime getWhatsappLinkedAt() { return whatsappLinkedAt; }
    public void setWhatsappLinkedAt(LocalDateTime linkedAt) { this.whatsappLinkedAt = linkedAt; }

    public String getWhatsappChannelEvidence() { return whatsappChannelEvidence; }
    public void setWhatsappChannelEvidence(String evidence) { this.whatsappChannelEvidence = evidence; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
