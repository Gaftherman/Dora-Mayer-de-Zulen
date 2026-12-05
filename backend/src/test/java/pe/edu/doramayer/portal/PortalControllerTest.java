package pe.edu.doramayer.portal;

import com.fasterxml.jackson.databind.ObjectMapper;
import pe.edu.doramayer.service.IdempotencyKeys;
import jakarta.servlet.http.Cookie;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Map;
import java.util.UUID;
import java.time.Instant;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import java.io.ByteArrayOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PortalControllerTest {
    private static final String API = "/api/portal";
    private static final String PASSWORD = "fictional-password-489";
    private static final String HASH = PortalSecrets.passwordHash(PASSWORD);
    private final ObjectMapper mapper = new ObjectMapper();
    private JdbcTemplate jdbc;
    private MockMvc mvc;
    private PortalChatService chat;
    private PortalMfa mfa;

    @BeforeEach
    void setup() {
        var dataSource = new JdbcDataSource();
        dataSource.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V10__private_portal.sql"),
                new ClassPathResource("db/migration/V18__portal_invites_mfa.sql"),
                new ClassPathResource("db/migration/V20__portal_treasury_reversal.sql"),
                new ClassPathResource("db/migration/V23__chat_author.sql"),
                new ClassPathResource("db/migration/V26__chat_outbox.sql"),
                new ClassPathResource("db/migration/V27__balance_concept_due_date.sql")).execute(dataSource);
        jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("ALTER TABLE portal_conversations ADD COLUMN bot_dispatching BOOLEAN NOT NULL DEFAULT FALSE");
        jdbc.execute("ALTER TABLE portal_conversations ADD COLUMN bot_last_id BIGINT NOT NULL DEFAULT 0");
        jdbc.execute("ALTER TABLE portal_conversations ADD COLUMN handoff_requested BOOLEAN NOT NULL DEFAULT FALSE");
        account("secretaria.demo", "SECRETARIA", null);
        account("tesoreria.demo", "TESORERIA", null);
        account("familia.demo", "FAMILY", "FAM-DEMO-001");
        account("familia.vecina", "FAMILY", "FAM-DEMO-002");
        student("ALU-DEMO-001", "FAM-DEMO-001");
        student("ALU-DEMO-002", "FAM-DEMO-001");
        student("ALU-DEMO-003", "FAM-DEMO-002");
        var transaction = new TransactionTemplate(new DataSourceTransactionManager(dataSource));
        chat = new PortalChatService(jdbc, transaction,
                new StaticListableBeanFactory().getBeanProvider(PortalChatDelivery.class));
        mfa = new PortalMfa("");
        var environment = new MockEnvironment();
        environment.setActiveProfiles("demo");
        var controller = new PortalController(new PortalAccounts(jdbc, mfa), new PortalTreasury(jdbc),
                new PortalAnnouncements(jdbc), chat, new PortalInvitations(jdbc, mfa, transaction),
                new PortalArco(jdbc, new IdempotencyKeys(mapper)), false, environment);
        mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new PortalProblemHandler())
                .addFilters(new PortalCacheFilter()).build();
    }

    @Test
    void familySeesOnlyOwnBalancesAndAnnouncements() throws Exception {
        var staff = login("secretaria.demo", "STAFF");
        var treasury = login("tesoreria.demo", "STAFF");
        var family = login("familia.demo", "FAMILY");
        var neighbor = login("familia.vecina", "FAMILY");
        var csv = """
                cuenta,estudiante,periodo,saldo
                FAM-DEMO-001,ALU-DEMO-001,2026-12,123.45
                FAM-DEMO-001,ALU-DEMO-002,2026-12,45.00
                FAM-DEMO-002,ALU-DEMO-003,2026-12,19.30
                """;
        mvc.perform(staff.post("/staff/treasury/preview", Map.of("csv", csv))).andExpect(status().isForbidden());
        var reviewed = mvc.perform(treasury.post("/staff/treasury/preview", Map.of("csv", csv)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.count").value(3)).andReturn();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM portal_balances", Integer.class)).isZero();
        var token = mapper.readTree(reviewed.getResponse().getContentAsString()).path("token").asText();
        var confirmation = Map.of("file", Map.of("csv", csv), "token", token);
        mvc.perform(treasury.post("/staff/treasury", confirmation))
                .andExpect(status().isOk()).andExpect(jsonPath("$.count").value(3));
        mvc.perform(treasury.post("/staff/treasury", confirmation))
                .andExpect(status().isOk()).andExpect(jsonPath("$.repeated").value(true));
        mvc.perform(treasury.post("/staff/treasury/preview", Map.of("csv",
                        "cuenta,estudiante,periodo,saldo\nFAM-DEMO-001,ALU-DEMO-003,2026-12,999\n")))
                .andExpect(status().isBadRequest());
        mvc.perform(staff.post("/staff/announcements", Map.of(
                        "title", "Aviso privado", "body", "Solo para este estudiante", "accountCode", "FAM-DEMO-001",
                        "studentCode", "ALU-DEMO-001")))
                .andExpect(status().isNoContent());
        mvc.perform(staff.post("/staff/announcements", Map.of(
                        "title", "Aviso general", "body", "Para las familias", "accountCode", "")))
                .andExpect(status().isNoContent());
        mvc.perform(get(API + "/family").cookie(family.cookie()))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.balances[0].amount").value(123.45))
                .andExpect(jsonPath("$.announcements.length()").value(2));
        mvc.perform(get(API + "/family").cookie(neighbor.cookie()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balances[0].amount").value(19.30))
                .andExpect(jsonPath("$.announcements.length()").value(1));
        mvc.perform(get(API + "/family").param("student", "ALU-DEMO-002").cookie(family.cookie()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balances[0].amount").value(45.00))
                .andExpect(jsonPath("$.announcements.length()").value(1));
        mvc.perform(get(API + "/family").param("student", "ALU-DEMO-001").cookie(neighbor.cookie()))
                .andExpect(status().isNotFound());
        mvc.perform(get(API + "/staff").cookie(family.cookie())).andExpect(status().isForbidden());
        mvc.perform(family.post("/staff/announcements", Map.of("title", "A", "body", "B")))
                .andExpect(status().isForbidden());
        mvc.perform(treasury.post("/staff/announcements", Map.of("title", "A", "body", "B")))
                .andExpect(status().isForbidden());
        mvc.perform(postJson("/staff/announcements", Map.of("title", "A", "body", "B")).cookie(staff.cookie()))
                .andExpect(status().isForbidden());
        mvc.perform(staff.post("/session/logout", null)).andExpect(status().isNoContent());
        mvc.perform(get(API + "/staff").cookie(staff.cookie())).andExpect(status().isUnauthorized());
    }

    @Test
    void webChatRequiresHandOffAndRemainsPrivateToVisitor() throws Exception {
        var staff = login("secretaria.demo", "STAFF");
        var start = mvc.perform(postJson("/chat", Map.of("body", "Consulta de visita")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.assigned").value(false)).andReturn();
        var visitor = cookie(start.getResponse().getHeader("Set-Cookie"));
        mvc.perform(get(API + "/chat")).andExpect(status().isNoContent());
        var inbox = mvc.perform(get(API + "/staff").cookie(staff.cookie())).andExpect(status().isOk()).andReturn();
        var reference = mapper.readTree(inbox.getResponse().getContentAsString())
                .at("/conversations/0/reference").asText();
        var resource = "/staff/chat/" + reference;
        mvc.perform(staff.post(resource + "/messages", Map.of("body", "Aún no asignado")))
                .andExpect(status().isConflict());
        mvc.perform(staff.post(resource + "/assign", null)).andExpect(status().isOk());
        mvc.perform(staff.post(resource + "/messages", Map.of("body", "Respuesta de secretaría")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.messages.length()").value(2));
        mvc.perform(get(API + "/chat").cookie(visitor))
                .andExpect(status().isOk()).andExpect(jsonPath("$.assigned").value(true))
                .andExpect(jsonPath("$.messages[1].delivery").value("SENT"));
        mvc.perform(staff.post(resource + "/close", null)).andExpect(status().isOk());
        mvc.perform(get(API + "/chat").cookie(visitor))
                .andExpect(status().isOk()).andExpect(jsonPath("$.closed").value(true));
        mvc.perform(staff.post(resource + "/reopen", null)).andExpect(status().isOk());
        mvc.perform(staff.post(resource + "/release", null)).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT bot_last_id FROM portal_conversations", Long.class)).isPositive();
        mvc.perform(get(API + resource)).andExpect(status().isUnauthorized());
    }

    @Test
    void repeatedExternalEventsAreDeduplicated() {
        chat.receiveExternal("WHATSAPP", "51955555555", "demo-message-a", "Consulta externa", Instant.now());
        chat.receiveExternal("WHATSAPP", "51955555555", "demo-message-a", "Consulta externa", Instant.now());
        assertThat(chat.inbox()).hasSize(1);
        assertThat(chat.thread(chat.inbox().getFirst().reference()).messages()).hasSize(1);
    }

    @Test
    void externalRepliesRequireAnInboundWithinTwentyFourHours() {
        var deliveries = new AtomicInteger();
        var factory = new StaticListableBeanFactory();
        factory.addBean("testDelivery", (PortalChatDelivery) (channel, recipient, body) -> deliveries.incrementAndGet());
        var transaction = new TransactionTemplate(new DataSourceTransactionManager(jdbc.getDataSource()));
        var externalChat = new PortalChatService(jdbc, transaction, factory.getBeanProvider(PortalChatDelivery.class));
        externalChat.receiveExternal("WHATSAPP", "51955555555", "old-inbound", "Consulta anterior",
                Instant.now().minus(Duration.ofHours(25)));
        var reference = externalChat.inbox().getFirst().reference();
        externalChat.assign(reference, "secretaria.demo");
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> externalChat.reply(reference, "secretaria.demo", "Respuesta"))
                .isInstanceOf(PortalError.class);
        assertThat(deliveries).hasValue(0);
        externalChat.receiveExternal("WHATSAPP", "51955555555", "new-inbound", "Nueva consulta", Instant.now());
        externalChat.reply(reference, "secretaria.demo", "Respuesta");
        assertThat(deliveries).hasValue(0);
        assertThat(externalChat.dispatchPending()).isEqualTo(1);
        assertThat(deliveries).hasValue(1);
        assertThat(externalChat.dispatchPending()).isZero();
    }

    @Test
    void failedStaffDeliveryIsRetriedThenMarkedFailed() {
        var factory = new StaticListableBeanFactory();
        factory.addBean("failing", (PortalChatDelivery) (channel, recipient, body) -> {
            throw new IllegalStateException("canal caído");
        });
        var transaction = new TransactionTemplate(new DataSourceTransactionManager(jdbc.getDataSource()));
        var chat = new PortalChatService(jdbc, transaction, factory.getBeanProvider(PortalChatDelivery.class));
        chat.receiveExternal("WHATSAPP", "51944444444", "in-1", "Consulta", Instant.now());
        var reference = chat.inbox().getFirst().reference();
        chat.assign(reference, "secretaria.demo");
        chat.reply(reference, "secretaria.demo", "Respuesta");
        for (int attempt = 0; attempt < 3; attempt++) {
            assertThat(chat.dispatchPending()).isZero();
            jdbc.update("UPDATE portal_chat_messages SET next_attempt_at = NULL WHERE delivery = 'PENDING'");
        }
        assertThat(jdbc.queryForObject(
                "SELECT delivery FROM portal_chat_messages WHERE sender_role = 'STAFF'", String.class)).isEqualTo("FAILED");
    }

    @Test
    void productionGateRequiresAnExplicitOptInMfaKeyAndSecureCookies() {
        var environment = new MockEnvironment();
        environment.setActiveProfiles("prod", "demo");
        assertThat(PortalAccess.privateEnabled(environment)).isFalse();
        environment.setProperty("portal.private.enabled", "true");
        assertThat(PortalAccess.privateEnabled(environment)).isFalse();
        environment.setProperty("portal.mfa.key", Base64.getEncoder().encodeToString(PortalSecrets.randomBytes(32)));
        assertThat(PortalAccess.privateEnabled(environment)).isTrue();
        environment.setProperty("portal.cookie.secure", "false");
        assertThat(PortalAccess.privateEnabled(environment)).isFalse();
    }

    @Test
    void inviteOptionsListLinkedStudents() throws Exception {
        var staff = login("secretaria.demo", "STAFF");
        mvc.perform(MockMvcRequestBuilders.get(API + "/staff").cookie(staff.cookie()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.inviteFamilies[?(@.code=='FAM-DEMO-001')].students")
                        .value("ALU-DEMO-001, ALU-DEMO-002"));
    }

    @Test
    void invitationOverActiveAccountRequiresExplicitReset() throws Exception {
        var staff = login("secretaria.demo", "STAFF");
        mvc.perform(staff.post("/staff/invitations", Map.of("accountCode", "FAM-DEMO-001")))
                .andExpect(status().isConflict());
        mvc.perform(staff.post("/staff/invitations", Map.of("accountCode", "FAM-DEMO-001", "restablecer", true)))
                .andExpect(status().isOk());
    }

    @Test
    void familyInvitationIsSingleUseAndRevokesPriorSession() throws Exception {
        var staff = login("secretaria.demo", "STAFF");
        var family = login("familia.demo", "FAMILY");
        var invite = mvc.perform(staff.post("/staff/invitations", Map.of("accountCode", "FAM-DEMO-001", "restablecer", true)))
                .andExpect(status().isOk()).andReturn();
        var token = mapper.readTree(invite.getResponse().getContentAsString()).path("token").asText();
        mvc.perform(postJson("/invite/setup", Map.of("token", token)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.username").value("familia.demo"));
        var activation = Map.of("token", token, "password", "new-fictional-password");
        mvc.perform(postJson("/invite/redeem", activation)).andExpect(status().isNoContent());
        mvc.perform(postJson("/invite/redeem", activation)).andExpect(status().isBadRequest());
        mvc.perform(get(API + "/family").cookie(family.cookie())).andExpect(status().isUnauthorized());
    }

    @Test
    void staffMfaMatchesRfcVectorAndRejectsReplay() {
        var key = "12345678901234567890".getBytes(StandardCharsets.US_ASCII);
        assertThat(PortalMfa.codeAt(key, 1)).isEqualTo("287082");
        var configured = new PortalMfa(Base64.getEncoder().encodeToString(PortalSecrets.randomBytes(32)));
        jdbc.update("UPDATE portal_accounts SET mfa_secret = ? WHERE username = ?",
                configured.encrypt("secretaria.demo", key), "secretaria.demo");
        var accounts = new PortalAccounts(jdbc, configured);
        var code = PortalMfa.codeAt(key, Instant.now().getEpochSecond() / 30);
        accounts.login("secretaria.demo", PASSWORD, code, PortalAccounts.Area.STAFF, null);
        org.assertj.core.api.Assertions.assertThatThrownBy(
                        () -> accounts.login("secretaria.demo", PASSWORD, code, PortalAccounts.Area.STAFF, null))
                .isInstanceOf(PortalError.class);
    }

    @Test
    void xlsxPreviewsTheSameColumnsAsCsv() throws Exception {
        try (var workbook = new XSSFWorkbook(); var bytes = new ByteArrayOutputStream()) {
            var sheet = workbook.createSheet();
            var labels = sheet.createRow(0);
            String[] header = { "cuenta", "estudiante", "periodo", "saldo" };
            for (int i = 0; i < header.length; i++) labels.createCell(i).setCellValue(header[i]);
            var row = sheet.createRow(1);
            row.createCell(0).setCellValue("FAM-DEMO-001");
            row.createCell(1).setCellValue("ALU-DEMO-001");
            row.createCell(2).setCellValue("2026-12");
            row.createCell(3).setCellValue(123.45);
            workbook.write(bytes);
            var payload = Map.of("xlsx", Base64.getEncoder().encodeToString(bytes.toByteArray()));
            var treasury = login("tesoreria.demo", "STAFF");
            mvc.perform(treasury.post("/staff/treasury/preview", payload))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.rows[0].amount").value(123.45));
        }
    }

    @Test
    void reversalRestoresBalancesAndRejectsOverlappingLaterBatch() throws Exception {
        var treasury = login("tesoreria.demo", "STAFF");
        var family = login("familia.demo", "FAMILY");
        var csv = "cuenta,estudiante,periodo,saldo\nFAM-DEMO-001,ALU-DEMO-001,2026-12,";
        importTreasury(treasury, csv + "45.00");
        importTreasury(treasury, csv + "98.00");
        var earlier = "/staff/treasury/1/reverse";
        var later = "/staff/treasury/2/reverse";
        mvc.perform(treasury.post(earlier, null)).andExpect(status().isConflict());
        mvc.perform(treasury.post(later, null)).andExpect(status().isOk());
        mvc.perform(treasury.post(later, null)).andExpect(status().isOk()).andExpect(jsonPath("$.repeated").value(true));
        mvc.perform(get(API + "/family").cookie(family.cookie()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balances[0].amount").value(45.0));
        mvc.perform(treasury.post(earlier, null)).andExpect(status().isOk());
        mvc.perform(get(API + "/family").cookie(family.cookie()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balances.length()").value(0));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM portal_treasury_imports WHERE reversed_by = ?",
                Integer.class, "tesoreria.demo")).isEqualTo(2);
    }

    @Test
    void conceptAndDueDateAreStoredShownAndRestoredOnReversal() throws Exception {
        var treasury = login("tesoreria.demo", "STAFF");
        var family = login("familia.demo", "FAMILY");
        var header = "cuenta,estudiante,periodo,saldo,concepto,vencimiento\n";
        importTreasury(treasury, header + "FAM-DEMO-001,ALU-DEMO-001,2026-12,45.00,Pensión diciembre,2026-12-15");
        importTreasury(treasury, header + "FAM-DEMO-001,ALU-DEMO-001,2026-12,98.00,Pensión con mora,2026-12-31");
        mvc.perform(get(API + "/family").cookie(family.cookie()))
                .andExpect(jsonPath("$.balances[0].concept").value("Pensión con mora"))
                .andExpect(jsonPath("$.balances[0].dueDate").value("2026-12-31"));
        mvc.perform(treasury.post("/staff/treasury/2/reverse", null)).andExpect(status().isOk());
        mvc.perform(get(API + "/family").cookie(family.cookie()))
                .andExpect(jsonPath("$.balances[0].amount").value(45.0))
                .andExpect(jsonPath("$.balances[0].concept").value("Pensión diciembre"))
                .andExpect(jsonPath("$.balances[0].dueDate").value("2026-12-15"));
        mvc.perform(treasury.post("/staff/treasury/preview", Map.of("csv",
                        header + "FAM-DEMO-001,ALU-DEMO-001,2026-11,10.00,Pensión,15/12/2026")))
                .andExpect(status().isBadRequest());
    }

    private void importTreasury(Login treasury, String csv) throws Exception {
        var file = Map.of("csv", csv);
        var response = mvc.perform(treasury.post("/staff/treasury/preview", file)).andExpect(status().isOk()).andReturn();
        var token = mapper.readTree(response.getResponse().getContentAsString()).path("token").asText();
        mvc.perform(treasury.post("/staff/treasury", Map.of("file", file, "token", token))).andExpect(status().isOk());
    }

    private void account(String username, String role, String code) {
        jdbc.update("""
                INSERT INTO portal_accounts (username, password_hash, display_name, role, account_code)
                VALUES (?, ?, ?, ?, ?)
                """, username, HASH, username, role, code);
    }

    private void student(String code, String accountCode) {
        jdbc.update("INSERT INTO portal_students (student_code, account_code, display_name) VALUES (?, ?, ?)",
                code, accountCode, code);
    }

    private Login login(String username, String role) throws Exception {
        var response = mvc.perform(postJson("/session", Map.of("username", username, "password", PASSWORD, "role", role)))
                .andExpect(status().isOk()).andReturn().getResponse();
        assertThat(response.getHeader("Set-Cookie")).contains("HttpOnly", "SameSite=Strict");
        return new Login(cookie(response.getHeader("Set-Cookie")),
                mapper.readTree(response.getContentAsString()).path("csrf").asText());
    }

    private static Cookie cookie(String setCookie) {
        var pair = setCookie.split(";", 2)[0].split("=", 2);
        return new Cookie(pair[0], pair[1]);
    }

    private MockHttpServletRequestBuilder postJson(String path, Object data) throws Exception {
        var builder = post(API + path).header("X-Requested-With", "DoraPortal");
        return data == null ? builder : builder.contentType(APPLICATION_JSON).content(mapper.writeValueAsBytes(data));
    }

    private record Login(Cookie cookie, String csrf) {
        MockHttpServletRequestBuilder post(String path, Object data) throws Exception {
            var builder = MockMvcRequestBuilders.post(API + path).cookie(cookie)
                    .header("X-Requested-With", "DoraPortal").header("X-Portal-CSRF", csrf);
            return data == null ? builder : builder.contentType(APPLICATION_JSON)
                    .content(new ObjectMapper().writeValueAsBytes(data));
        }
    }
}
