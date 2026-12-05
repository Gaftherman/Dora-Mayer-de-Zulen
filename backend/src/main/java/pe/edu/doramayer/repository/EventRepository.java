package pe.edu.doramayer.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import pe.edu.doramayer.domain.Event;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface EventRepository extends JpaRepository<Event, Long> {
    List<Event> findTop5ByPublicadoTrueOrderByFechaDesc();
    List<Event> findTop5ByPublicadoTrueAndTipoIgnoreCaseOrderByFechaDesc(String tipo);

    List<Event> findByPublicadoTrueOrderByFechaDesc();
    List<Event> findByPublicadoTrueAndTipoIgnoreCaseOrderByFechaDesc(String tipo);

    List<Event> findByFechaBetweenAndPublicadoTrueOrderByFechaDesc(LocalDate desde, LocalDate hasta);
    List<Event> findByFechaBetweenAndTipoIgnoreCaseAndPublicadoTrueOrderByFechaDesc(
            LocalDate desde, LocalDate hasta, String tipo);

    Optional<Event> findFirstByPublicadoTrueAndTipoIgnoreCaseOrderByFechaDesc(String tipo);
    Optional<Event> findFirstByPublicadoTrueOrderByFechaDesc();

    Optional<Event> findByIdAndPublicadoTrue(Long id);

    @Query("SELECT DISTINCT year(e.fecha) FROM Event e WHERE e.publicado = true ORDER BY year(e.fecha) DESC")
    List<Integer> findDistinctYears();
}
