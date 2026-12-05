package pe.edu.doramayer.web.api.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ContactRequest(
        @NotBlank(message = "El nombre es obligatorio")
        @Size(max = 150)
        String nombre,

        @NotBlank(message = "El celular es obligatorio")
        @Pattern(regexp = "9[0-9]{8}", message = "Ingrese un celular peruano de 9 dígitos")
        String celular,

        @NotBlank(message = "El correo electrónico es obligatorio")
        @Email(message = "Ingrese un correo electrónico válido")
        @Size(max = 150)
        String correo,

        @NotBlank(message = "El asunto es obligatorio")
        @Size(max = 180)
        String asunto,

        @NotBlank(message = "El mensaje no puede estar vacío")
        @Size(max = 4000)
        String mensaje,

        @AssertTrue(message = "Debe aceptar la política de tratamiento de datos")
        boolean aceptaPoliticaDatos,

        // Honeypot anti-spam
        String website
) {}
