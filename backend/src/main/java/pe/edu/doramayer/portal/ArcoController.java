package pe.edu.doramayer.portal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pe.edu.doramayer.dto.ApiResponse;

import java.util.Map;

/** Canal público para ejercer derechos ARCO y revocar consentimientos (Ley N° 29733). */
@RestController
@RequestMapping(value = "/api/privacy/arco", produces = MediaType.APPLICATION_JSON_VALUE)
final class ArcoController {
    private final PortalArco arco;

    ArcoController(PortalArco arco) {
        this.arco = arco;
    }

    record Request(
            @NotBlank @Pattern(regexp = "(?i)ACCESO|RECTIFICACION|CANCELACION|OPOSICION|REVOCACION") String tipo,
            @NotBlank @Size(max = 150) String nombre,
            @NotBlank @Pattern(regexp = "[0-9]{8}|[A-Za-z0-9]{9,12}",
                    message = "Ingrese un DNI de 8 dígitos o un carné de extranjería de 9 a 12 caracteres") String documento,
            @NotBlank @Email @Size(max = 150) String correo,
            @NotBlank @Size(max = 4000) String detalle,
            // Honeypot anti-spam
            String website) {}

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<ApiResponse<Map<String, Object>>> submit(
            @Valid @RequestBody Request request, HttpServletRequest servlet,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        if (request.website() != null && !request.website().isBlank()) {
            return ResponseEntity.ok(ApiResponse.ok("Solicitud procesada", Map.of()));
        }
        var receipt = arco.submit(new PortalArco.Submission(request.tipo(), request.nombre(), request.documento(),
                request.correo(), request.detalle()), servlet.getRemoteAddr(), servlet.getHeader("User-Agent"),
                idempotencyKey);
        String mensaje = "Su solicitud se registró con el código %s. La respuesta se enviará a su correo antes del %s."
                .formatted(receipt.codigo(), receipt.fechaLimite());
        return ResponseEntity.ok(ApiResponse.ok(mensaje, Map.of(
                "codigo", receipt.codigo(), "fechaLimite", receipt.fechaLimite())));
    }
}
