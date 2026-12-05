package pe.edu.doramayer.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import pe.edu.doramayer.domain.Reclamo;

import java.util.Optional;

@Repository
public interface ReclamoRepository extends JpaRepository<Reclamo, Long> {
    Optional<Reclamo> findByCodigoReclamacion(String codigoReclamacion);

    Optional<Reclamo> findByIdempotencyKey(String idempotencyKey);

    @Query("select max(cast(substring(r.codigoReclamacion, 13) as integer)) from Reclamo r "
            + "where r.codigoReclamacion like concat(:prefix, '%')")
    Optional<Integer> maxCorrelativoPorPrefijo(@Param("prefix") String prefix);
}
