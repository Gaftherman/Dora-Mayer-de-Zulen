package pe.edu.doramayer.web.api;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.BindException;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import pe.edu.doramayer.dto.ApiResponse;
import pe.edu.doramayer.service.LeadInterestService;

import pe.edu.doramayer.web.api.dto.LeadRequest;

import java.util.Map;

@RestController
@RequestMapping("/api/leads")
public class LeadApiController {

    private final LeadInterestService service;

    public LeadApiController(LeadInterestService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Map<String, Object>>> registerLead(
            @Valid @RequestBody LeadRequest request, BindingResult validation,
            HttpServletRequest servletRequest,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) throws BindException {
        if (request.website() != null && !request.website().isBlank()) {
            return ResponseEntity.ok(ApiResponse.ok("Solicitud procesada", Map.of()));
        }
        if (validation.hasErrors()) {
            throw new BindException(validation);
        }

        var registro = service.registrarWeb(request, servletRequest.getRemoteAddr(),
                servletRequest.getHeader("User-Agent"), idempotencyKey);
        String mensaje = "Solicitud de admisión registrada correctamente.";
        return ResponseEntity.ok(ApiResponse.okWithWhatsApp(mensaje,
                Map.of("id", registro.id(), "codigoAuditable", registro.codigoAuditable(),
                        "fechaHora", registro.fechaHora(), "whatsappRedirectUrl", registro.whatsappRedirectUrl(),
                        "mensaje", mensaje),
                registro.whatsappRedirectUrl()));
    }
}
