package pe.edu.doramayer.web.api;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.BindException;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import pe.edu.doramayer.domain.Reclamo;
import pe.edu.doramayer.dto.ApiResponse;
import pe.edu.doramayer.service.RegistrarReclamoService;
import pe.edu.doramayer.web.api.dto.ReclamoRequest;

import java.util.Map;

@RestController
@RequestMapping("/api/reclamos")
public class ReclamoApiController {

    private final RegistrarReclamoService service;

    public ReclamoApiController(RegistrarReclamoService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Map<String, Object>>> submitReclamo(
            @Valid @RequestBody ReclamoRequest request, BindingResult validation,
            HttpServletRequest servletRequest,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) throws BindException {
        if (request.website() != null && !request.website().isBlank()) {
            return ResponseEntity.ok(ApiResponse.ok("Reclamación procesada", Map.of()));
        }
        if (validation.hasErrors()) {
            throw new BindException(validation);
        }

        Reclamo saved = service.registrar(request, servletRequest.getRemoteAddr(), servletRequest.getHeader("User-Agent"),
                idempotencyKey);
        String mensaje = "Su %s se registró con el código %s. La fecha límite de respuesta es el %s."
                .formatted(saved.getTipoAccion(), saved.getCodigoReclamacion(), saved.getFechaLimiteRespuesta());
        return ResponseEntity.ok(ApiResponse.ok(mensaje, Map.of(
                "codigoReclamacion", saved.getCodigoReclamacion(),
                "fechaRegistro", saved.getCreatedAt(),
                "fechaLimiteRespuesta", saved.getFechaLimiteRespuesta()
        )));
    }
}
