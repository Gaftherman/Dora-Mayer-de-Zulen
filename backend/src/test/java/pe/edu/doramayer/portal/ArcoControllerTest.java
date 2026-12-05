package pe.edu.doramayer.portal;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import pe.edu.doramayer.service.IdempotencyKeys;

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ArcoControllerTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private JdbcTemplate jdbc;
    private PortalArco arco;
    private MockMvc mvc;

    @BeforeEach
    void setup() {
        var dataSource = new JdbcDataSource();
        dataSource.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V25__consent_record_arco_request.sql"))
                .execute(dataSource);
        jdbc = new JdbcTemplate(dataSource);
        arco = new PortalArco(jdbc, new IdempotencyKeys(mapper));
        mvc = MockMvcBuilders.standaloneSetup(new ArcoController(arco))
                .setControllerAdvice(new PortalProblemHandler()).build();
    }

    @Test
    void storesRequestWithDeadlineAndAuditData() throws Exception {
        mvc.perform(request(body("ACCESO", "ejemplo@example.test"), null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.codigo").value(org.hamcrest.Matchers.startsWith("ARCO-")));
        var row = jdbc.queryForMap("SELECT tipo, estado, ip_address, user_agent FROM arco_request");
        assertEquals("ACCESO", row.get("TIPO"));
        assertEquals("RECIBIDA", row.get("ESTADO"));
        assertEquals("203.0.113.9", row.get("IP_ADDRESS"));
        assertEquals("arco-test", row.get("USER_AGENT"));
    }

    @Test
    void retryWithSameKeyDoesNotDuplicateAndDifferentContentConflicts() throws Exception {
        String key = UUID.randomUUID().toString();
        var payload = body("OPOSICION", "uno@example.test");
        mvc.perform(request(payload, key)).andExpect(status().isOk());
        mvc.perform(request(payload, key)).andExpect(status().isOk());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM arco_request", Integer.class));
        mvc.perform(request(body("OPOSICION", "otro@example.test"), key)).andExpect(status().isConflict());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM arco_request", Integer.class));
    }

    @Test
    void honeypotAndInvalidDocumentAreNotStored() throws Exception {
        var bot = new java.util.HashMap<>(body("ACCESO", "bot@example.test"));
        bot.put("website", "http://spam.example.test");
        mvc.perform(request(bot, null)).andExpect(status().isOk());
        var invalid = new java.util.HashMap<>(body("ACCESO", "x@example.test"));
        invalid.put("documento", "12");
        mvc.perform(request(invalid, null)).andExpect(status().isBadRequest());
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM arco_request", Integer.class));
    }

    @Test
    void resolveClosesPendingRequestOnce() throws Exception {
        mvc.perform(request(body("REVOCACION", "rev@example.test"), null)).andExpect(status().isOk());
        long id = jdbc.queryForObject("SELECT id FROM arco_request", Long.class);
        assertEquals(1, arco.pending().size());
        arco.resolve(id, "ATENDIDA", "Consentimiento revocado y datos eliminados.");
        assertEquals(0, arco.pending().size());
        org.junit.jupiter.api.Assertions.assertThrows(PortalError.class,
                () -> arco.resolve(id, "ATENDIDA", "Segunda resolución."));
    }

    private static Map<String, String> body(String tipo, String correo) {
        return Map.of("tipo", tipo, "nombre", "Persona Ficticia", "documento", "12345678",
                "correo", correo, "detalle", "Solicitud de prueba con datos ficticios.");
    }

    private MockHttpServletRequestBuilder request(Map<String, String> data, String key) throws Exception {
        var builder = post("/api/privacy/arco").contentType(MediaType.APPLICATION_JSON)
                .header("User-Agent", "arco-test").with(r -> {
                    r.setRemoteAddr("203.0.113.9");
                    return r;
                }).content(mapper.writeValueAsBytes(data));
        return key == null ? builder : builder.header("Idempotency-Key", key);
    }
}
