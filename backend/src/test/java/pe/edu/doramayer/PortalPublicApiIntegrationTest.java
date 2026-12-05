package pe.edu.doramayer;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import pe.edu.doramayer.domain.Event;
import pe.edu.doramayer.domain.model.reclamaciones.PlazoReclamacion;
import pe.edu.doramayer.repository.EventRepository;
import pe.edu.doramayer.repository.LeadRepository;
import pe.edu.doramayer.repository.ReclamoRepository;
import pe.edu.doramayer.service.LeadInterestService;
import pe.edu.doramayer.service.RegistrarReclamoService;
import pe.edu.doramayer.web.api.dto.LeadRequest;
import pe.edu.doramayer.web.api.dto.ReclamoRequest;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static pe.edu.doramayer.service.LeadInterestService.WhatsAppReferenceResult.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class PortalPublicApiIntegrationTest {

    private static final String LEAD = """
            {
              "apoderadoNombres": "Apoderado ficticio",
              "apoderadoApellidos": "Caso de prueba",
              "documento": "12345678",
              "celular": "900000000",
              "correo": "prueba@example.test",
              "alumnoNombre": "Alumno ficticio",
              "nivel": "Primaria",
              "grado": "1",
              "aceptaPoliticaDatos": true,
              "aceptaTerminos": true
            }
            """;

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired LeadRepository leads;
    @Autowired EventRepository events;
    @Autowired ReclamoRepository reclamos;
    @Autowired RegistrarReclamoService registrarReclamo;
    @Autowired LeadInterestService interest;
    @Autowired JdbcTemplate jdbc;

    @Test
    void confirmsOnlyAfterPersistingConsentAndReplaysTheSameLead() throws Exception {
        UUID key = UUID.randomUUID();
        long before = leads.count();
        var response = mvc.perform(post("/api/leads").contentType(MediaType.APPLICATION_JSON)
                        .header("Idempotency-Key", key)
                        .header("X-Forwarded-For", "198.51.100.99")
                        .header("User-Agent", "integration-test")
                        .with(request -> { request.setRemoteAddr("192.0.2.42"); return request; })
                        .content(LEAD))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.excelExportUrl").doesNotExist())
                .andReturn().getResponse();
        long id = json.readTree(response.getContentAsString()).path("data").path("id").asLong();

        var saved = leads.findById(id).orElseThrow();
        assertThat(saved.getConsentTimestamp()).isEqualTo(saved.getCreatedAt());
        assertThat(saved.getIpAddress()).isEqualTo("192.0.2.42");
        assertThat(saved.getUserAgent()).isEqualTo("integration-test");
        assertThat(response.getContentAsString()).doesNotContain("12345678", "Alumno ficticio");

        mvc.perform(post("/api/leads").contentType(MediaType.APPLICATION_JSON)
                        .header("Idempotency-Key", key).content(LEAD))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(id));
        mvc.perform(post("/api/leads").contentType(MediaType.APPLICATION_JSON)
                        .header("Idempotency-Key", key).content(LEAD.replace("Caso de prueba", "Cambio")))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        assertThat(leads.count()).isEqualTo(before + 1);
    }

    @Test
    void rejectsMissingConsentAndKeepsTheExportPrivate() throws Exception {
        long before = leads.count();
        mvc.perform(post("/api/leads").contentType(MediaType.APPLICATION_JSON)
                        .content(LEAD.replace("\"aceptaPoliticaDatos\": true,", "")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.invalidParams.aceptaPoliticaDatos").exists());
        mvc.perform(post("/api/leads").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"website\":\"bots\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").doesNotExist());
        assertThat(leads.count()).isEqualTo(before);
        mvc.perform(get("/api/leads/export/excel"))
                .andExpect(status().isNotFound())
                .andExpect(header().string("X-Frame-Options", "DENY"));
    }

    @Test
    void linksAnOpaqueReferenceOnlyOnceAndToTheCorrectPhone() throws Exception {
        LeadRequest request = json.readValue(LEAD, LeadRequest.class);
        String key = UUID.randomUUID().toString();
        var initial = interest.registrarWeb(request, "192.0.2.10", "integration-test", key);
        String query = URI.create(initial.whatsappRedirectUrl()).getRawQuery();
        String reference = URLDecoder.decode(query, StandardCharsets.UTF_8).split("Ref: ")[1];
        assertThat(reference).matches("[A-Za-z0-9_-]{43}");
        assertThat(interest.consumeWhatsAppReference(reference, "+51900000001", "wamid.wrong"))
                .isEqualTo(INVALID);
        assertThat(interest.consumeWhatsAppReference(reference, "+51900000000", "wamid.link"))
                .isEqualTo(LINKED);
        assertThat(interest.consumeWhatsAppReference(reference, "51900000000", "wamid.link"))
                .isEqualTo(ALREADY_LINKED);
        assertThat(interest.consumeWhatsAppReference(reference, "+51900000000", "wamid.other"))
                .isEqualTo(INVALID);
        assertThat(interest.registrarWeb(request, "192.0.2.10", "integration-test", key)).isEqualTo(initial);
        var saved = leads.findById(initial.id()).orElseThrow();
        assertThat(saved.getOrigen()).isEqualTo("WEB");
        assertThat(saved.getWhatsappLinkedAt()).isNotNull();
        assertThat(saved.getWhatsappChannelEvidence()).isEqualTo("wamid.link");
    }

    @Test
    void simultaneousRetriesReturnTheSameRegistration() throws Exception {
        LeadRequest request = json.readValue(LEAD, LeadRequest.class);
        String key = UUID.randomUUID().toString();
        long before = leads.count();
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            Callable<LeadInterestService.Registro> registration = () -> {
                if (!start.await(5, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Timeout waiting for concurrent lead");
                }
                return interest.registrarWeb(request, "192.0.2.10", "integration-test", key);
            };
            var first = executor.submit(registration);
            var second = executor.submit(registration);
            start.countDown();
            assertThat(first.get(15, TimeUnit.SECONDS)).isEqualTo(second.get(15, TimeUnit.SECONDS));
        }
        assertThat(leads.count()).isEqualTo(before + 1);
    }

    @Test
    void rejectsExpiredReferencesAndRecordsASeparateWhatsAppOrigin() throws Exception {
        LeadRequest request = json.readValue(LEAD, LeadRequest.class);
        var initial = interest.registrarWeb(request, "192.0.2.10", "integration-test", UUID.randomUUID().toString());
        var expired = leads.findById(initial.id()).orElseThrow();
        assertThat(expired.getWhatsappReferenceExpiresAt()).isEqualTo(expired.getCreatedAt().plusMinutes(30));
        jdbc.update("update leads set whatsapp_reference_expires_at = TIMESTAMP '2000-01-01 00:00:00' where id = ?",
                expired.getId());
        assertThat(interest.consumeWhatsAppReference(expired.getWhatsappReference(), "51900000000", "wamid.expired"))
                .isEqualTo(INVALID);

        var registered = interest.registrarWhatsApp(request, "51900000000", "wamid.direct");
        assertThat(interest.registrarWhatsApp(request, "900000000", "wamid.direct")).isEqualTo(registered);
        var saved = leads.findById(registered.id()).orElseThrow();
        assertThat(saved.getOrigen()).isEqualTo("WHATSAPP");
        assertThat(saved.getWhatsappChannelEvidence()).isEqualTo("wamid.direct");
        assertThat(saved.getWhatsappReference()).isNull();
        assertThat(saved.getNoticeVersion()).isEqualTo("admision-v1");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM consent_record WHERE subject_type = 'LEAD' "
                + "AND subject_ref = ? AND notice_version = 'admision-v1'", Integer.class,
                String.valueOf(registered.id()))).isEqualTo(1);
    }

    @Test
    void concurrentlyPersistsUniqueComplaintCodesAndDeadlines() throws Exception {
        ReclamoRequest request = new ReclamoRequest("Solicitante", "Ficticio", "12345678",
                "900000001", "reclamo@example.test", "Domicilio ficticio", null,
                "RECLAMO", "Servicio educativo", "Detalle del reclamo", "Solicito revisión", true, "");
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var tasks = List.of(executor.submit(() -> submitComplaint(request, ready, start)),
                    executor.submit(() -> submitComplaint(request, ready, start)));
            try {
                assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            } finally {
                start.countDown();
            }
            String first = tasks.get(0).get(15, TimeUnit.SECONDS);
            String second = tasks.get(1).get(15, TimeUnit.SECONDS);
            assertThat(first).isNotEqualTo(second).startsWith("DMS-LR-");
            assertThat(Math.abs(Integer.parseInt(first.substring(12)) - Integer.parseInt(second.substring(12))))
                    .isEqualTo(1);
            var saved = reclamos.findByCodigoReclamacion(first).orElseThrow();
            assertThat(saved.getFechaLimiteRespuesta())
                    .isEqualTo(PlazoReclamacion.fechaLimite(saved.getCreatedAt().toLocalDate()));
            assertThat(saved.getConsentTimestamp()).isEqualTo(saved.getCreatedAt());
        }
    }

    @Test
    void retriedComplaintKeepsOneRowAndDoesNotConsumeAnotherCorrelativo() throws Exception {
        String key = UUID.randomUUID().toString();
        ReclamoRequest request = new ReclamoRequest("Reintento", "Ficticio", "12345678",
                "900000002", "reintento@example.test", "Domicilio ficticio", null,
                "QUEJA", "Atención administrativa", "Detalle de la queja", "Solicito respuesta", true, "");
        long before = reclamos.count();
        var first = registrarReclamo.registrar(request, "192.0.2.4", "integration-test", key);
        var retry = registrarReclamo.registrar(request, "192.0.2.4", "integration-test", key);
        assertThat(retry.getCodigoReclamacion()).isEqualTo(first.getCodigoReclamacion());
        assertThat(reclamos.count()).isEqualTo(before + 1);
        assertThat(first.getNoticeVersion()).isEqualTo("web-v1");
        var other = new ReclamoRequest("Reintento", "Distinto", "12345678",
                "900000002", "reintento@example.test", "Domicilio ficticio", null,
                "QUEJA", "Atención administrativa", "Detalle de la queja", "Solicito respuesta", true, "");
        org.junit.jupiter.api.Assertions.assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> registrarReclamo.registrar(other, "192.0.2.4", "integration-test", key));
        assertThat(reclamos.count()).isEqualTo(before + 1);
    }

    @Test
    void contactRequiresConsentAndStoresAuditData() throws Exception {
        String body = """
                {"nombre":"Contacto ficticio","celular":"900000003","correo":"contacto@example.test",
                 "asunto":"Consulta","mensaje":"Mensaje de prueba","aceptaPoliticaDatos":%s}
                """;
        mvc.perform(post("/api/contact").contentType(MediaType.APPLICATION_JSON).content(body.formatted("false")))
                .andExpect(status().isBadRequest());
        String key = UUID.randomUUID().toString();
        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/api/contact").contentType(MediaType.APPLICATION_JSON)
                            .header("Idempotency-Key", key).header("User-Agent", "integration-test")
                            .with(request -> { request.setRemoteAddr("192.0.2.5"); return request; })
                            .content(body.formatted("true")))
                    .andExpect(status().isOk());
        }
        var row = jdbc.queryForMap("SELECT acepta_datos, notice_version, ip_address, user_agent, consent_timestamp "
                + "FROM contact_messages WHERE idempotency_key = ?", key);
        assertThat(row.get("ACEPTA_DATOS")).isEqualTo(true);
        assertThat(row.get("NOTICE_VERSION")).isEqualTo("web-v1");
        assertThat(row.get("IP_ADDRESS")).isEqualTo("192.0.2.5");
        assertThat(row.get("USER_AGENT")).isEqualTo("integration-test");
        assertThat(row.get("CONSENT_TIMESTAMP")).isNotNull();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM consent_record WHERE subject_type = 'CONTACT' "
                + "AND purpose = 'CONSULTAS' AND notice_version = 'web-v1' AND granted = TRUE", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM contact_messages WHERE idempotency_key = ?",
                Integer.class, key)).isEqualTo(1);
    }

    private String submitComplaint(ReclamoRequest request, CountDownLatch ready, CountDownLatch start)
            throws InterruptedException {
        ready.countDown();
        if (!start.await(10, TimeUnit.SECONDS)) {
            throw new IllegalStateException("Timeout waiting for concurrent complaint");
        }
        return registrarReclamo.registrar(request, "192.0.2.3", "integration-test").getCodigoReclamacion();
    }

    @Test
    void countsOnlyBusinessDaysAroundEasterAndIndependenceDay() {
        assertThat(PlazoReclamacion.fechaLimite(LocalDate.of(2026, 4, 1)))
                .isEqualTo(LocalDate.of(2026, 4, 24));
        assertThat(PlazoReclamacion.fechaLimite(LocalDate.of(2026, 7, 22)))
                .isEqualTo(LocalDate.of(2026, 8, 18));
    }

    @Test
    void listsPublishedYearsFromDatesAndKeepsDraftsPrivate() throws Exception {
        Event visible = saveEvent(LocalDate.of(2035, 7, 9), true);
        Event draft = saveEvent(LocalDate.of(2036, 7, 9), false);
        mvc.perform(get("/api/events/years")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0]").value(2035));
        mvc.perform(get("/api/events").param("year", "2035")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(visible.getId()))
                .andExpect(jsonPath("$.data[0].anio").value(2035));
        mvc.perform(get("/api/events/{id}", draft.getId())).andExpect(status().isNotFound());
    }

    private Event saveEvent(LocalDate date, boolean published) {
        Event event = new Event();
        event.setTitulo("Evento ficticio");
        event.setTipo("EVENTO");
        event.setFecha(date);
        event.setResumen("Prueba de años publicados");
        event.setContenido("Contenido de prueba");
        event.setAnio(2026);
        event.setPublicado(published);
        return events.saveAndFlush(event);
    }
}
