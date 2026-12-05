package pe.edu.doramayer.config;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.Refill;
import jakarta.annotation.PostConstruct;
import jakarta.servlet.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UrlPathHelper;

import java.io.IOException;
import java.time.Duration;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Filtro de Protección de Concurrencia y Anti-Spam por IP (Token Bucket).
 * Limita el envío de formularios de admisión y contacto a un máximo de 5 peticiones por minuto por IP.
 */
@Component
@Order(1)
public class RateLimitingFilter implements Filter {

    private static final Set<String> PUBLIC_WRITES = Set.of(
            "/api/leads", "/api/contact", "/api/reclamos", "/api/privacy/arco",
            "/api/portal/session", "/api/portal/chat",
            "/api/portal/invite/setup", "/api/portal/invite/redeem");
    private static final Pattern CHAT_MESSAGE = Pattern.compile("/api/portal/chat/[^/]+/messages");

    private Cache<String, Bucket> ipBuckets;

    @Value("${app.security.rate-limit.capacity:5}")
    private long capacity;

    @Value("${app.security.rate-limit.refill-tokens:5}")
    private long refillTokens;

    @Value("${app.security.rate-limit.refill-duration-seconds:60}")
    private long refillDurationSeconds;

    @PostConstruct
    void init() {
        ipBuckets = Caffeine.newBuilder()
                .expireAfterAccess(Duration.ofSeconds(refillDurationSeconds * 2))
                .maximumSize(20_000)
                .build();
    }

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {

        HttpServletRequest httpRequest = (HttpServletRequest) request;
        HttpServletResponse httpResponse = (HttpServletResponse) response;

        String path = UrlPathHelper.defaultInstance.getPathWithinApplication(httpRequest);
        if ("POST".equalsIgnoreCase(httpRequest.getMethod())
                && (PUBLIC_WRITES.contains(path) || CHAT_MESSAGE.matcher(path).matches())) {
            Bucket bucket = ipBuckets.get(httpRequest.getRemoteAddr(), ignored -> createNewBucket());

            if (!bucket.tryConsume(1)) {
                httpResponse.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
                httpResponse.setHeader("Retry-After", Long.toString(refillDurationSeconds));
                httpResponse.setContentType("application/problem+json");
                httpResponse.setCharacterEncoding("UTF-8");
                httpResponse.getWriter().write("""
                    {
                      "type": "https://doramayerdezulen.edu.pe/errors/rate-limit-exceeded",
                      "title": "Demasiadas Solicitudes",
                      "status": 429,
                      "detail": "Ha superado el límite de envíos de formulario por minuto. Por favor espere unos momentos antes de reintentar.",
                      "timestamp": "%s"
                    }
                    """.formatted(java.time.Instant.now()));
                return;
            }
        }

        chain.doFilter(request, response);
    }

    private Bucket createNewBucket() {
        Refill refill = Refill.intervally(refillTokens, Duration.ofSeconds(refillDurationSeconds));
        Bandwidth limit = Bandwidth.classic(capacity, refill);
        return Bucket.builder().addLimit(limit).build();
    }

}
