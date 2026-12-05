package pe.edu.doramayer.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** Consentimiento por finalidad (Ley N° 29733). Tabla creada por V25. */
@Entity
@Table(name = "consent_record")
public class ConsentRecord {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "subject_type", nullable = false, length = 20)
    private String subjectType;
    @Column(name = "subject_ref", nullable = false, length = 64)
    private String subjectRef;
    @Column(nullable = false, length = 20)
    private String purpose;
    @Column(name = "notice_version", nullable = false, length = 20)
    private String noticeVersion;
    @Column(nullable = false)
    private boolean granted;
    @Column(name = "ip_address", length = 45)
    private String ipAddress;
    @Column(name = "user_agent", length = 512)
    private String userAgent;
    @Column(name = "recorded_at", nullable = false)
    private LocalDateTime recordedAt;

    protected ConsentRecord() {}

    public ConsentRecord(String subjectType, String subjectRef, String purpose, String noticeVersion,
                         boolean granted, String ipAddress, String userAgent, LocalDateTime recordedAt) {
        this.subjectType = subjectType;
        this.subjectRef = subjectRef;
        this.purpose = purpose;
        this.noticeVersion = noticeVersion;
        this.granted = granted;
        this.ipAddress = ipAddress;
        this.userAgent = userAgent;
        this.recordedAt = recordedAt;
    }

    public Long getId() { return id; }
    public String getPurpose() { return purpose; }
    public String getSubjectType() { return subjectType; }
    public String getSubjectRef() { return subjectRef; }
    public boolean isGranted() { return granted; }
}
