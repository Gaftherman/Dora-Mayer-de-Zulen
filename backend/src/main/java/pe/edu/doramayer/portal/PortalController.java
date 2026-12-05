package pe.edu.doramayer.portal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;

import static pe.edu.doramayer.portal.PortalAccounts.Role.FAMILY;
import static pe.edu.doramayer.portal.PortalAccounts.Role.SECRETARIA;
import static pe.edu.doramayer.portal.PortalAccounts.Role.TESORERIA;

@RestController
@RequestMapping(value = "/api/portal", produces = MediaType.APPLICATION_JSON_VALUE)
final class PortalController {
    private static final String SESSION = "dora_portal_session";
    private static final String VISITOR = "dora_portal_chat";
    private static final Duration VISITOR_AGE = Duration.ofDays(14);
    private final PortalAccounts accounts;
    private final PortalTreasury treasury;
    private final PortalAnnouncements announcements;
    private final PortalChatService chat;
    private final PortalInvitations invitations;
    private final PortalArco arco;
    private final boolean secureCookies;
    private final boolean privateEnabled;

    PortalController(PortalAccounts accounts, PortalTreasury treasury, PortalAnnouncements announcements,
                     PortalChatService chat, PortalInvitations invitations, PortalArco arco,
                     @Value("${portal.cookie.secure:true}") boolean secureCookies,
                     Environment environment) {
        this.accounts = accounts;
        this.treasury = treasury;
        this.announcements = announcements;
        this.chat = chat;
        this.invitations = invitations;
        this.arco = arco;
        this.secureCookies = secureCookies;
        this.privateEnabled = PortalAccess.privateEnabled(environment);
    }

    record Credentials(@NotBlank @Size(max = 64) String username, @NotBlank @Size(max = 128) String password,
                       @Pattern(regexp = "([0-9]{6})?") String otp, @NotNull PortalAccounts.Area role) {}
    record SessionView(String username, String displayName, PortalAccounts.Role role, String csrf) {}
    record FamilyView(List<PortalAnnouncements.StudentOption> students, String selectedStudent,
                      List<PortalTreasury.Balance> balances, List<PortalAnnouncements.Announcement> announcements) {}
    record StaffView(List<PortalChatService.Summary> conversations, List<PortalTreasury.ImportReceipt> imports,
                     List<PortalAnnouncements.Announcement> announcements, List<PortalAnnouncements.FamilyOption> families,
                     List<PortalAnnouncements.StudentOption> students, List<PortalAnnouncements.InviteOption> inviteFamilies) {}
    record TreasuryFile(@Size(max = 120_000) String csv, @Size(max = 160_000) String xlsx) {}
    record TreasuryConfirmation(@Valid @NotNull TreasuryFile file,
                                @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token) {}
    record AnnouncementRequest(@NotBlank @Size(max = 120) String title, @NotBlank @Size(max = 4_000) String body,
                               @Pattern(regexp = "([A-Z0-9][A-Z0-9-]{0,39})?") String accountCode,
                               @Pattern(regexp = "([A-Z0-9][A-Z0-9-]{0,39})?") String studentCode) {}
    record MessageInput(@NotBlank @Size(max = 2_000) String body) {}
    record FamilyInvitation(@NotBlank @Pattern(regexp = "[A-Z0-9][A-Z0-9-]{0,39}") String accountCode, Boolean restablecer) {}
    record InvitationToken(@NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token) {}
    record InvitationRedemption(@NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token,
                                @NotBlank @Size(min = 12, max = 128) String password,
                                @Pattern(regexp = "([0-9]{6})?") String otp) {}

    @PostMapping(path = "/session", consumes = MediaType.APPLICATION_JSON_VALUE)
    SessionView login(@Valid @RequestBody Credentials credentials, HttpServletRequest request,
                      HttpServletResponse response) {
        requirePrivateEnabled();
        requirePortalRequest(request);
        var login = accounts.login(credentials.username(), credentials.password(), credentials.otp(), credentials.role(),
                cookie(request, SESSION));
        response.addHeader(HttpHeaders.SET_COOKIE, cookieHeader(SESSION, login.token(), PortalAccounts.SESSION_AGE));
        return sessionView(login.auth());
    }

    @PostMapping(path = "/invite/setup", consumes = MediaType.APPLICATION_JSON_VALUE)
    PortalInvitations.Setup invitation(@Valid @RequestBody InvitationToken payload, HttpServletRequest request) {
        requirePrivateEnabled();
        requirePortalRequest(request);
        return invitations.setup(payload.token());
    }

    @PostMapping(path = "/invite/redeem", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void redeem(@Valid @RequestBody InvitationRedemption payload, HttpServletRequest request) {
        requirePrivateEnabled();
        requirePortalRequest(request);
        invitations.redeem(payload.token(), payload.password(), payload.otp());
    }

    @GetMapping("/session")
    SessionView session(HttpServletRequest request) {
        requirePrivateEnabled();
        return sessionView(accounts.require(cookie(request, SESSION), null));
    }

    @PostMapping("/session/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest request, HttpServletResponse response) {
        requireMutation(request, null);
        accounts.logout(cookie(request, SESSION));
        response.addHeader(HttpHeaders.SET_COOKIE, cookieHeader(SESSION, "", Duration.ZERO));
    }

    @GetMapping("/family")
    FamilyView family(@RequestParam(required = false) String student, HttpServletRequest request) {
        requirePrivateEnabled();
        var code = accounts.require(cookie(request, SESSION), FAMILY).account().accountCode();
        if (code == null) {
            throw new PortalError(HttpStatus.FORBIDDEN, "La cuenta aún no está vinculada a una familia.");
        }
        var students = announcements.students(code);
        if (student != null && students.stream().noneMatch(item -> item.code().equals(student))) {
            throw new PortalError(HttpStatus.NOT_FOUND, "El estudiante no está disponible para esta cuenta.");
        }
        var selected = student == null && !students.isEmpty() ? students.getFirst().code() : student;
        var balances = selected == null ? List.<PortalTreasury.Balance>of() : treasury.balances(code, selected);
        return new FamilyView(students, selected, balances, announcements.forFamily(code, selected));
    }

    @GetMapping("/staff")
    StaffView staff(HttpServletRequest request) {
        requirePrivateEnabled();
        var role = accounts.require(cookie(request, SESSION), null).account().role();
        if (role == SECRETARIA) {
            return new StaffView(chat.inbox(), List.of(), announcements.forStaff(), announcements.families(false),
                    announcements.students(null), announcements.inviteOptions());
        }
        if (role == TESORERIA) {
            return new StaffView(List.of(), treasury.receipts(), List.of(), List.of(), List.of(), List.of());
        }
        throw new PortalError(HttpStatus.FORBIDDEN, "Esta cuenta no tiene acceso al panel interno.");
    }

    record ArcoResolution(@NotBlank @Pattern(regexp = "ATENDIDA|DENEGADA") String estado,
                          @NotBlank @Size(max = 4_000) String resolucion) {}

    @GetMapping("/staff/arco")
    List<PortalArco.Item> pendingArco(HttpServletRequest request) {
        requirePrivateEnabled();
        accounts.require(cookie(request, SESSION), SECRETARIA);
        return arco.pending();
    }

    @PostMapping(path = "/staff/arco/{id}/resolve", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resolveArco(@PathVariable long id, @Valid @RequestBody ArcoResolution payload, HttpServletRequest request) {
        requireMutation(request, SECRETARIA);
        arco.resolve(id, payload.estado(), payload.resolucion());
    }

    @PostMapping(path = "/staff/invitations", consumes = MediaType.APPLICATION_JSON_VALUE)
    PortalInvitations.Issued inviteFamily(@Valid @RequestBody FamilyInvitation payload, HttpServletRequest request) {
        var actor = requireMutation(request, SECRETARIA);
        return invitations.issueFamily(payload.accountCode(), actor.username(), Boolean.TRUE.equals(payload.restablecer()));
    }

    @PostMapping(path = "/staff/treasury/preview", consumes = MediaType.APPLICATION_JSON_VALUE)
    PortalTreasury.Preview previewTreasury(@Valid @RequestBody TreasuryFile payload, HttpServletRequest request) {
        var actor = requireMutation(request, TESORERIA);
        return treasury.preview(treasuryCsv(payload), actor.username());
    }

    @PostMapping(path = "/staff/treasury", consumes = MediaType.APPLICATION_JSON_VALUE)
    PortalTreasury.ImportResult importTreasury(@Valid @RequestBody TreasuryConfirmation payload, HttpServletRequest request) {
        var actor = requireMutation(request, TESORERIA);
        return treasury.importCsv(treasuryCsv(payload.file()), payload.token(), actor.username());
    }

    @PostMapping("/staff/treasury/{id}/reverse")
    PortalTreasury.Reversal reverseTreasury(@PathVariable long id, HttpServletRequest request) {
        return treasury.reverse(id, requireMutation(request, TESORERIA).username());
    }

    @PostMapping(path = "/staff/announcements", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void publish(@Valid @RequestBody AnnouncementRequest payload, HttpServletRequest request) {
        var actor = requireMutation(request, SECRETARIA);
        announcements.publish(payload.title(), payload.body(), payload.accountCode(), payload.studentCode(), actor.username());
    }

    @GetMapping("/staff/chat")
    List<PortalChatService.Summary> inbox(HttpServletRequest request) {
        requirePrivateEnabled();
        accounts.require(cookie(request, SESSION), SECRETARIA);
        return chat.inbox();
    }

    @GetMapping("/staff/chat/{reference}")
    PortalChatService.Thread thread(@PathVariable String reference, HttpServletRequest request) {
        requirePrivateEnabled();
        accounts.require(cookie(request, SESSION), SECRETARIA);
        return chat.thread(reference);
    }

    @PostMapping("/staff/chat/{reference}/assign")
    PortalChatService.Thread assign(@PathVariable String reference, HttpServletRequest request) {
        return chat.assign(reference, requireMutation(request, SECRETARIA).username());
    }

    @PostMapping("/staff/chat/{reference}/{action:close|reopen|release}")
    PortalChatService.Thread changeState(@PathVariable String reference, @PathVariable String action,
                                         HttpServletRequest request) {
        return chat.changeState(reference, requireMutation(request, SECRETARIA).username(), action);
    }

    @PostMapping(path = "/staff/chat/{reference}/messages", consumes = MediaType.APPLICATION_JSON_VALUE)
    PortalChatService.Thread reply(@PathVariable String reference, @Valid @RequestBody MessageInput input,
                                   HttpServletRequest request) {
        return chat.reply(reference, requireMutation(request, SECRETARIA).username(), input.body());
    }

    @GetMapping("/chat")
    ResponseEntity<PortalChatService.WebChat> webChat(HttpServletRequest request) {
        var conversation = chat.webChat(cookie(request, VISITOR));
        return conversation == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(conversation);
    }

    @PostMapping(path = "/chat", consumes = MediaType.APPLICATION_JSON_VALUE)
    PortalChatService.WebChat webChat(@Valid @RequestBody MessageInput input, HttpServletRequest request,
                                     HttpServletResponse response) {
        requirePortalRequest(request);
        var token = cookie(request, VISITOR);
        if (token == null) {
            token = PortalSecrets.token();
        }
        var conversation = chat.webMessage(token, input.body());
        response.addHeader(HttpHeaders.SET_COOKIE, cookieHeader(VISITOR, token, VISITOR_AGE));
        return conversation;
    }

    private SessionView sessionView(PortalAccounts.Authenticated auth) {
        var account = auth.account();
        return new SessionView(account.username(), account.displayName(), account.role(), auth.session().csrf());
    }

    private static String treasuryCsv(TreasuryFile file) {
        boolean hasCsv = file.csv() != null && !file.csv().isBlank();
        boolean hasXlsx = file.xlsx() != null && !file.xlsx().isBlank();
        if (hasCsv == hasXlsx) {
            throw new PortalError(HttpStatus.BAD_REQUEST, "Selecciona un único archivo CSV o XLSX.");
        }
        return hasCsv ? file.csv() : PortalTreasuryWorkbook.csv(file.xlsx());
    }

    private PortalAccounts.Account requireMutation(HttpServletRequest request, PortalAccounts.Role role) {
        requirePrivateEnabled();
        requirePortalRequest(request);
        var auth = accounts.require(cookie(request, SESSION), role);
        if (!PortalSecrets.same(request.getHeader("X-Portal-CSRF"), auth.session().csrf())) {
            throw new PortalError(HttpStatus.FORBIDDEN, "La verificación de la sesión falló. Vuelve a iniciar sesión.");
        }
        return auth.account();
    }

    private void requirePrivateEnabled() {
        if (!privateEnabled) {
            throw new PortalError(HttpStatus.SERVICE_UNAVAILABLE, "El acceso privado aún no está habilitado.");
        }
    }

    private static void requirePortalRequest(HttpServletRequest request) {
        var fetchSite = request.getHeader("Sec-Fetch-Site");
        if (!"DoraPortal".equals(request.getHeader("X-Requested-With"))
                || (fetchSite != null && !"same-origin".equals(fetchSite) && !"none".equals(fetchSite))) {
            throw new PortalError(HttpStatus.FORBIDDEN, "Solicitud de portal no permitida.");
        }
    }

    private static String cookie(HttpServletRequest request, String name) {
        if (request.getCookies() != null) {
            for (var cookie : request.getCookies()) {
                if (name.equals(cookie.getName()) && cookie.getValue().matches("[A-Za-z0-9_-]{43}")) {
                    return cookie.getValue();
                }
            }
        }
        return null;
    }

    private String cookieHeader(String name, String value, Duration maxAge) {
        return ResponseCookie.from(name, value).path("/api/portal").maxAge(maxAge)
                .httpOnly(true).secure(secureCookies).sameSite("Strict").build().toString();
    }
}
