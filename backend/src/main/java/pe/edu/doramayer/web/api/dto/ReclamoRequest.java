package pe.edu.doramayer.web.api.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ReclamoRequest(
        @NotBlank(message = "Los nombres del reclamante son obligatorios")
        @Size(max = 120)
        String reclamanteNombres,

        @NotBlank(message = "Los apellidos del reclamante son obligatorios")
        @Size(max = 120)
        String reclamanteApellidos,

        @NotBlank(message = "El documento de identidad es obligatorio")
        @Pattern(regexp = "[0-9]{8}|[A-Za-z0-9]{9,12}", message = "Ingrese un DNI o carné de extranjería válido")
        String reclamanteDocumento,

        @NotBlank(message = "El teléfono de contacto es obligatorio")
        @Pattern(regexp = "9[0-9]{8}", message = "Ingrese un celular peruano de 9 dígitos")
        String reclamanteTelefono,

        @NotBlank(message = "El correo electrónico es obligatorio")
        @Email(message = "Ingrese un correo válido")
        @Size(max = 150)
        String reclamanteCorreo,

        @NotBlank(message = "El domicilio es obligatorio")
        @Size(max = 250)
        String reclamanteDomicilio,

        @Size(max = 180)
        String alumnoAfectado,

        @NotBlank(message = "Debe indicar si es RECLAMO o QUEJA")
        @Pattern(regexp = "(?i:RECLAMO|QUEJA)")
        String tipoAccion,

        @NotBlank(message = "La descripción del bien o servicio es obligatoria")
        @Size(max = 300)
        String descripcionBienServicio,

        @NotBlank(message = "El detalle de la reclamación es obligatorio")
        @Size(max = 4000)
        String detalle,

        @NotBlank(message = "El pedido o solicitud es obligatorio")
        @Size(max = 4000)
        String pedido,

        @AssertTrue(message = "Debe aceptar la política de tratamiento de datos")
        boolean aceptaPoliticaDatos,

        // Honeypot anti-spam
        String website
) {}
