package pe.edu.doramayer.service;

import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import pe.edu.doramayer.config.CacheConfig;
import pe.edu.doramayer.domain.Testimonial;
import pe.edu.doramayer.repository.TestimonialRepository;

import java.util.List;

@Service
public class TestimoniosPublicosService {
    private final TestimonialRepository repository;

    public TestimoniosPublicosService(TestimonialRepository repository) {
        this.repository = repository;
    }

    @Cacheable(cacheNames = CacheConfig.CACHE_TESTIMONIALS, sync = true)
    public List<Testimonial> activos() {
        return List.copyOf(repository.findByActivoTrue());
    }
}
