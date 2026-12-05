package pe.edu.doramayer.web.api;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import pe.edu.doramayer.config.CacheConfig;
import pe.edu.doramayer.domain.Event;
import pe.edu.doramayer.dto.ApiResponse;
import pe.edu.doramayer.meta.FacebookAnnouncements;
import pe.edu.doramayer.repository.EventRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@RestController
@RequestMapping("/api/events")
public class EventApiController {

    private final EventRepository eventRepository;
    private final ObjectProvider<FacebookAnnouncements> facebook;
    private final Cache localEvents;

    public EventApiController(EventRepository eventRepository, ObjectProvider<FacebookAnnouncements> facebook,
                              CacheManager cacheManager) {
        this.eventRepository = eventRepository;
        this.facebook = facebook;
        this.localEvents = cacheManager.getCache(CacheConfig.CACHE_PUBLIC_EVENTS);
    }

    @GetMapping
    @Cacheable(cacheNames = CacheConfig.CACHE_PUBLIC_EVENTS, key = "{'list', #p0, #p1, #p2}", sync = true)
    public ResponseEntity<ApiResponse<List<Event>>> getPublishedEvents(
            @RequestParam(required = false) String tipo,
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false, defaultValue = "false") Boolean all) {

        boolean hasTipo = (tipo != null && !tipo.isBlank() && !"TODOS".equalsIgnoreCase(tipo));
        List<Event> events;

        if (year != null) {
            if (year < 1 || year > 9999) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ingrese un año válido.");
            }
            LocalDate primero = LocalDate.of(year, 1, 1);
            LocalDate ultimo = LocalDate.of(year, 12, 31);
            events = hasTipo
                    ? eventRepository.findByFechaBetweenAndTipoIgnoreCaseAndPublicadoTrueOrderByFechaDesc(
                            primero, ultimo, tipo)
                    : eventRepository.findByFechaBetweenAndPublicadoTrueOrderByFechaDesc(primero, ultimo);
        } else if (Boolean.TRUE.equals(all)) {
            events = hasTipo
                    ? eventRepository.findByPublicadoTrueAndTipoIgnoreCaseOrderByFechaDesc(tipo)
                    : eventRepository.findByPublicadoTrueOrderByFechaDesc();
        } else {
            events = hasTipo
                    ? eventRepository.findTop5ByPublicadoTrueAndTipoIgnoreCaseOrderByFechaDesc(tipo)
                    : eventRepository.findTop5ByPublicadoTrueOrderByFechaDesc();
        }

        return ResponseEntity.ok(ApiResponse.ok("Eventos obtenidos exitosamente", events));
    }

    @GetMapping("/latest")
    public ResponseEntity<ApiResponse<Event>> getLatestAnnouncement(
            @RequestParam(required = false, defaultValue = "COMUNICADO") String tipo) {
        String tipoNormalizado = tipo.trim().toUpperCase(Locale.ROOT);
        Optional<Event> anuncioFacebook = "COMUNICADO".equals(tipoNormalizado)
                ? Optional.ofNullable(facebook.getIfAvailable()).flatMap(FacebookAnnouncements::latest)
                : Optional.empty();
        return anuncioFacebook.or(() -> localEvents.get(List.of("latest", tipoNormalizado),
                        () -> eventRepository.findFirstByPublicadoTrueAndTipoIgnoreCaseOrderByFechaDesc(tipoNormalizado)
                                .or(eventRepository::findFirstByPublicadoTrueOrderByFechaDesc)))
                .map(event -> ResponseEntity.ok(ApiResponse.ok("Último comunicado obtenido", event)))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/years")
    @Cacheable(cacheNames = CacheConfig.CACHE_PUBLIC_EVENTS, key = "'years'", sync = true)
    public ResponseEntity<ApiResponse<List<Integer>>> getAvailableYears() {
        List<Integer> years = eventRepository.findDistinctYears();
        return ResponseEntity.ok(ApiResponse.ok("Años disponibles obtenidos", years));
    }

    @GetMapping("/{id}")
    @Cacheable(cacheNames = CacheConfig.CACHE_PUBLIC_EVENTS, key = "{'detail', #p0}", sync = true)
    public ResponseEntity<ApiResponse<Event>> getEventById(@PathVariable Long id) {
        return eventRepository.findByIdAndPublicadoTrue(id)
                .map(e -> ResponseEntity.ok(ApiResponse.ok("Evento encontrado", e)))
                .orElse(ResponseEntity.notFound().build());
    }
}
