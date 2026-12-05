package pe.edu.doramayer.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import pe.edu.doramayer.domain.Lead;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
public interface LeadRepository extends JpaRepository<Lead, Long> {
    Optional<Lead> findByIdempotencyKey(String idempotencyKey);

    @Modifying
    @Query("""
            update Lead l set l.whatsappLinkedAt = :now, l.whatsappChannelEvidence = :evidence
            where l.whatsappReference = :reference and l.celular = :phone
              and l.whatsappLinkedAt is null and l.whatsappReferenceExpiresAt > :now
            """)
    int linkWhatsAppReference(String reference, String phone, String evidence, LocalDateTime now);

    boolean existsByWhatsappReferenceAndCelularAndWhatsappChannelEvidence(String whatsappReference, String celular,
                                                                         String whatsappChannelEvidence);
}
