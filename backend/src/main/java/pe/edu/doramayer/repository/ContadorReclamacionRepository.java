package pe.edu.doramayer.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import pe.edu.doramayer.domain.ContadorReclamacion;

import java.util.Optional;

public interface ContadorReclamacionRepository extends JpaRepository<ContadorReclamacion, Integer> {

    @Modifying
    @Query(value = """
            INSERT INTO reclamo_correlativos (anio, ultimo_numero) VALUES (:anio, 0)
            ON DUPLICATE KEY UPDATE ultimo_numero = ultimo_numero
            """, nativeQuery = true)
    void initializeYear(int anio);

    @Override
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<ContadorReclamacion> findById(Integer anio);
}
