package pe.edu.doramayer.meta;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;
import pe.edu.doramayer.portal.PortalChatService;
import pe.edu.doramayer.service.LeadInterestService;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class MetaIntegrationTest {
    private static final String SECRET = "local-test-secret";

    @Test
    void verifiesSourceBeforeStoringAndDispatchesADuplicateOnlyOnce() throws Exception {
        var source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V11__meta_messages.sql"),
            new ClassPathResource("db/migration/V19__meta_provider_time.sql")).execute(source);
        var db = new JdbcTemplate(source);
        var inbox = mock(PortalChatService.class);
        var endpoint = new MetaIntegration(SECRET, "verify-me", "123", "456", db, new ObjectMapper(),
            new TransactionTemplate(new DataSourceTransactionManager(source)), inbox, mock(LeadInterestService.class));
        assertThat(endpoint.challenge("subscribe","verify-me","challenge").getBody()).isEqualTo("challenge");
        assertThat(endpoint.challenge("subscribe","wrong","challenge").getStatusCode().value()).isEqualTo(403);
        var payload = """
                {"object":"whatsapp_business_account","entry":[{"changes":[{"value":{
                "metadata":{"phone_number_id":"123"},"messages":[{"from":"51999999001","id":"test-inbound",
                "timestamp":"1700000000","text":{"body":"Ubicación"}}]}}]}]}
                """.getBytes(StandardCharsets.UTF_8);
        assertThat(endpoint.receive("",payload).getStatusCode().value()).isEqualTo(403);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM meta_inbox", Integer.class)).isZero();
        var hmac = Mac.getInstance("HmacSHA256");
        hmac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String signature = "sha256=" + HexFormat.of().formatHex(hmac.doFinal(payload));
        assertThat(endpoint.receive(signature,payload).getStatusCode().value()).isEqualTo(200);
        assertThat(endpoint.receive(signature,payload).getStatusCode().value()).isEqualTo(200);
        verifyNoInteractions(inbox);
        endpoint.dispatch();
        endpoint.dispatch();
        verify(inbox).receiveExternal("WHATSAPP", "51999999001", "test-inbound", "Ubicación", Instant.ofEpochSecond(1700000000L));
        verifyNoMoreInteractions(inbox);
        assertThat(db.queryForObject("SELECT body FROM meta_inbox WHERE processed_at IS NOT NULL", String.class)).isEmpty();
    }
}
