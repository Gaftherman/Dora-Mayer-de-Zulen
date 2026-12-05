package pe.edu.doramayer.web.api;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import pe.edu.doramayer.domain.Testimonial;
import pe.edu.doramayer.dto.ApiResponse;
import pe.edu.doramayer.service.TestimoniosPublicosService;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@RestController
@RequestMapping("/api/testimonials")
public class TestimonialApiController {

    private final TestimoniosPublicosService service;

    public TestimonialApiController(TestimoniosPublicosService service) {
        this.service = service;
    }

    @GetMapping("/random")
    public ResponseEntity<ApiResponse<List<Testimonial>>> getRandomTestimonials(
            @RequestParam(defaultValue = "3") int limit) {

        int safeLimit = Math.max(1, Math.min(limit, 20));
        List<Testimonial> testimonials = new ArrayList<>(service.activos());
        Collections.shuffle(testimonials);
        return ResponseEntity.ok(ApiResponse.ok("Testimonios aleatorios obtenidos",
                List.copyOf(testimonials.subList(0, Math.min(safeLimit, testimonials.size())))));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Testimonial>>> getAllActiveTestimonials() {
        List<Testimonial> testimonials = service.activos();
        return ResponseEntity.ok(ApiResponse.ok("Todos los testimonios obtenidos", testimonials));
    }
}
