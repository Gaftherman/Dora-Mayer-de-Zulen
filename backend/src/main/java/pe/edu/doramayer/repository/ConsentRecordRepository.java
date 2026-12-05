package pe.edu.doramayer.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pe.edu.doramayer.domain.ConsentRecord;

import java.util.List;

public interface ConsentRecordRepository extends JpaRepository<ConsentRecord, Long> {
    List<ConsentRecord> findBySubjectTypeAndSubjectRef(String subjectType, String subjectRef);
}
