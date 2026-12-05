package pe.edu.doramayer.service;

import org.springframework.stereotype.Component;
import pe.edu.doramayer.domain.ConsentRecord;
import pe.edu.doramayer.repository.ConsentRecordRepository;

import java.time.LocalDateTime;
import java.time.ZoneId;

/** Escribe una fila por finalidad consentida. Finalidades: ADMISION, CONSULTAS, SERVICIO, TESORERIA, PUBLICIDAD, FOTOS, ANALITICA. */
@Component
public class ConsentLedger {
    private static final ZoneId LIMA = ZoneId.of("America/Lima");
    private final ConsentRecordRepository records;

    public ConsentLedger(ConsentRecordRepository records) {
        this.records = records;
    }

    public void grant(String subjectType, Object subjectId, String purpose, String noticeVersion,
                      String ip, String userAgent) {
        records.save(new ConsentRecord(subjectType, String.valueOf(subjectId), purpose, noticeVersion, true, ip,
                userAgent == null ? null : userAgent.substring(0, Math.min(userAgent.length(), 512)),
                LocalDateTime.now(LIMA)));
    }
}
