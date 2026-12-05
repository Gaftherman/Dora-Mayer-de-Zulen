package pe.edu.doramayer.portal;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.core.env.Environment;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;

import static pe.edu.doramayer.portal.PortalAccounts.Role.SECRETARIA;

/**
 * Editor administrable de la marca del colegio. Solo SECRETARIA; reutiliza la sesión y el CSRF del portal
 * (cookie dora_portal_session, X-Portal-CSRF, X-Requested-With). El GET público no requiere sesión.
 */
@RestController
final class SchoolEditorController {
    private static final String SESSION = "dora_portal_session";
    private static final String EDITOR = "/api/portal/staff/school-editor";
    private final PortalAccounts accounts;
    private final SchoolBrandStore store;
    private final boolean privateEnabled;

    SchoolEditorController(PortalAccounts accounts, SchoolBrandStore store, Environment environment) {
        this.accounts = accounts;
        this.store = store;
        // Mismo gate que PortalController: habilitado por propiedad; por defecto solo en demo/dev (nunca prod).
        this.privateEnabled = PortalAccess.privateEnabled(environment);
    }

    record PublishRequest(@Size(max = 200) String note) {}
    record EditorView(JsonNode draft, String draftBy, String draftUpdatedAt, SchoolBrandStore.Published published,
                      List<SchoolBrandStore.Version> versions, boolean unpublishedChanges) {}
    record PublicBrand(long version, String publishedAt, JsonNode config) {}

    @GetMapping(path = EDITOR, produces = MediaType.APPLICATION_JSON_VALUE)
    EditorView editor(HttpServletRequest request) {
        requirePrivateEnabled();
        accounts.require(cookie(request), SECRETARIA);
        return view();
    }

    @PutMapping(path = EDITOR + "/draft", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    EditorView saveDraft(@RequestBody JsonNode body, HttpServletRequest request) {
        var actor = requireMutation(request);
        store.saveDraft(SchoolBrandValidator.normalize(store.mapper(), body), actor);
        return view();
    }

    @PostMapping(path = EDITOR + "/publish", produces = MediaType.APPLICATION_JSON_VALUE)
    EditorView publish(@Valid @RequestBody(required = false) PublishRequest body, HttpServletRequest request) {
        var actor = requireMutation(request);
        store.publishDraft(body == null ? null : body.note(), actor);
        return view();
    }

    @GetMapping(path = EDITOR + "/versions/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    JsonNode version(@PathVariable long id, HttpServletRequest request) {
        requirePrivateEnabled();
        accounts.require(cookie(request), SECRETARIA);
        return store.versionConfig(id);
    }

    @PostMapping(path = EDITOR + "/versions/{id}/revert", produces = MediaType.APPLICATION_JSON_VALUE)
    EditorView revert(@PathVariable long id, HttpServletRequest request) {
        var actor = requireMutation(request);
        store.revertTo(id, actor);
        return view();
    }

    /** Público: usado por el sitio y por CI (SCHOOL_BRAND_URL). 404 si aún no se publicó nada. */
    @GetMapping(path = "/api/public/school-brand", produces = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<PublicBrand> publicBrand() {
        var published = store.published();
        if (published.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        var brand = published.get();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic())
                .header(HttpHeaders.ETAG, "\"brand-v" + brand.version() + "\"")
                .body(new PublicBrand(brand.version(), brand.publishedAt(), brand.config()));
    }

    private EditorView view() {
        var draft = store.draft();
        var published = store.published().orElse(null);
        boolean changes = draft.isPresent() && (published == null || !draft.get().config().equals(published.config()));
        return new EditorView(draft.map(SchoolBrandStore.Draft::config).orElse(null),
                draft.map(SchoolBrandStore.Draft::updatedBy).orElse(null),
                draft.map(SchoolBrandStore.Draft::updatedAt).orElse(null),
                published, store.versions(), changes);
    }

    private String requireMutation(HttpServletRequest request) {
        requirePrivateEnabled();
        var fetchSite = request.getHeader("Sec-Fetch-Site");
        if (!"DoraPortal".equals(request.getHeader("X-Requested-With"))
                || (fetchSite != null && !"same-origin".equals(fetchSite) && !"none".equals(fetchSite))) {
            throw new PortalError(HttpStatus.FORBIDDEN, "Solicitud de portal no permitida.");
        }
        var auth = accounts.require(cookie(request), SECRETARIA);
        if (!PortalSecrets.same(request.getHeader("X-Portal-CSRF"), auth.session().csrf())) {
            throw new PortalError(HttpStatus.FORBIDDEN, "La verificación de la sesión falló. Vuelve a iniciar sesión.");
        }
        return auth.account().username();
    }

    private void requirePrivateEnabled() {
        if (!privateEnabled) {
            throw new PortalError(HttpStatus.SERVICE_UNAVAILABLE, "El acceso privado aún no está habilitado.");
        }
    }

    private static String cookie(HttpServletRequest request) {
        if (request.getCookies() != null) {
            for (var cookie : request.getCookies()) {
                if (SESSION.equals(cookie.getName()) && cookie.getValue().matches("[A-Za-z0-9_-]{43}")) {
                    return cookie.getValue();
                }
            }
        }
        return null;
    }
}
