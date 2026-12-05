package pe.edu.doramayer.web.api.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record LeadRequest(
        @NotBlank(message = "Los nombres del apoderado son obligatorios")
        @Size(max = 120)
        String apoderadoNombres,

        @NotBlank(message = "Los apellidos del apoderado son obligatorios")
        @Size(max = 120)
        String apoderadoApellidos,

        @Pattern(regexp = "(?:[0-9]{8}|[A-Za-z0-9]{9,12})?", message = "Ingrese un DNI o carné de extranjería válido")
        String documento,

        @Pattern(regexp = "(?:9[0-9]{8})?", message = "Ingrese un celular peruano de 9 dígitos")
        String celular,

        @Email(message = "Ingrese un correo electrónico válido")
        @Size(max = 150)
        String correo,

        @NotBlank(message = "El nombre del alumno es obligatorio")
        @Size(max = 150)
        String alumnoNombre,

        @NotBlank(message = "El nivel académico es obligatorio")
        @Pattern(regexp = "(?i:INICIAL|PRIMARIA|SECUNDARIA)")
        String nivel,

        @NotBlank(message = "El grado de ingreso es obligatorio")
        @Size(max = 50)
        String grado,

        @AssertTrue(message = "Debe aceptar la política de tratamiento de datos")
        @JsonAlias("aceptaDatos")
        boolean aceptaPoliticaDatos,

        @AssertTrue(message = "Debe aceptar los términos")
        boolean aceptaTerminos,

        // Campo Honeypot anti-spam (debe venir vacío en clientes legítimos)
        String website
) {}
