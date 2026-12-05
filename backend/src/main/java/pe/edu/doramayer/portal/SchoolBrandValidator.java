package pe.edu.doramayer.portal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.http.HttpStatus;

import java.time.Year;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Valida y normaliza la configuración de marca (mismo esquema que frontend brand.config.ts y
 * frontend/scripts/load-brand.mjs). Estricto: rechaza campos desconocidos y devuelve un JSON canónico.
 */
final class SchoolBrandValidator {
    static final int MAX_BYTES = 20_000;
    private static final Pattern HEX = Pattern.compile("^#[0-9A-Fa-f]{6}$");
    private static final Pattern GA = Pattern.compile("^(G-[A-Z0-9]{6,12})?$");
    private static final Pattern SLUG = Pattern.compile("^[a-z0-9][a-z0-9-]{1,63}$");
    private static final Pattern URL_LOCAL_OR_HTTPS = Pattern.compile("^(/[A-Za-z0-9_./-]{1,200}|https://[^\\s\"'<>]{4,300})$");
    private static final Pattern URL_HTTPS = Pattern.compile("^https://[^\\s\"'<>]{4,300}$");
    private static final Pattern URL_PATH = Pattern.compile("^/[A-Za-z0-9_./-]{1,200}$");
    private static final Pattern TEL = Pattern.compile("^\\+?[0-9]{6,15}$");
    private static final Pattern WHATSAPP = Pattern.compile("^[0-9]{8,15}$");
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]{1,64}@[^@\\s]{1,190}\\.[^@\\s]{2,}$");
    private static final Pattern CONTROL = Pattern.compile("\\p{Cntrl}");

    private final ObjectMapper mapper;
    private final List<String> errors = new ArrayList<>();

    private SchoolBrandValidator(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    static ObjectNode normalize(ObjectMapper mapper, JsonNode input) {
        return new SchoolBrandValidator(mapper).run(input);
    }

    private ObjectNode run(JsonNode in) {
        var out = mapper.createObjectNode();
        if (in == null || !in.isObject()) {
            throw invalid(List.of("la raíz debe ser un objeto"));
        }
        if (in.toString().length() > MAX_BYTES) {
            throw invalid(List.of("la configuración supera " + MAX_BYTES + " caracteres"));
        }
        unknown(in, Set.of("schemaVersion", "installationId", "analytics", "identity", "palette", "contact",
                "header", "hero", "footer"), "");
        if (!in.path("schemaVersion").isInt() || in.path("schemaVersion").asInt() != 1) {
            errors.add("schemaVersion debe ser 1");
        }
        out.put("schemaVersion", 1);
        out.put("installationId", text(in, "installationId", "installationId", 64, SLUG, false));

        var analytics = section(in, "analytics", Set.of("gaMeasurementId"));
        out.set("analytics", mapper.createObjectNode()
                .put("gaMeasurementId", text(analytics, "gaMeasurementId", "analytics.gaMeasurementId", 20, GA, true)));

        var id = section(in, "identity", Set.of("shortName", "legalName", "motto", "foundedYear", "city", "crestUrl", "crestAlt"));
        var identity = mapper.createObjectNode();
        identity.put("shortName", text(id, "shortName", "identity.shortName", 120, null, false));
        identity.put("legalName", text(id, "legalName", "identity.legalName", 200, null, false));
        identity.put("motto", text(id, "motto", "identity.motto", 120, null, false));
        var year = id.path("foundedYear");
        if (!year.isInt() || year.asInt() < 1800 || year.asInt() > Year.now().getValue()) {
            errors.add("identity.foundedYear (entero entre 1800 y el año actual)");
        }
        identity.put("foundedYear", year.asInt());
        identity.put("city", text(id, "city", "identity.city", 80, null, false));
        identity.put("crestUrl", text(id, "crestUrl", "identity.crestUrl", 300, URL_LOCAL_OR_HTTPS, false));
        identity.put("crestAlt", text(id, "crestAlt", "identity.crestAlt", 160, null, false));
        out.set("identity", identity);

        var pal = section(in, "palette", Set.of("navy", "sky", "gold", "red", "fog", "action"));
        var palette = mapper.createObjectNode();
        for (var key : List.of("navy", "sky", "gold", "red", "fog", "action")) {
            palette.put(key, text(pal, key, "palette." + key, 7, HEX, false));
        }
        out.set("palette", palette);

        var c = section(in, "contact", Set.of("phoneDisplay", "phoneTel", "whatsappE164", "whatsappDisplay", "emails",
                "address", "addressShort", "mapQuery", "facebookUrl", "facebookHandle", "scheduleLabel"));
        var contact = mapper.createObjectNode();
        contact.put("phoneDisplay", text(c, "phoneDisplay", "contact.phoneDisplay", 40, null, false));
        contact.put("phoneTel", text(c, "phoneTel", "contact.phoneTel", 20, TEL, false));
        contact.put("whatsappE164", text(c, "whatsappE164", "contact.whatsappE164", 15, WHATSAPP, false));
        contact.put("whatsappDisplay", text(c, "whatsappDisplay", "contact.whatsappDisplay", 40, null, false));
        var emails = mapper.createArrayNode();
        var rawEmails = c.path("emails");
        if (!rawEmails.isArray() || rawEmails.isEmpty() || rawEmails.size() > 5) {
            errors.add("contact.emails (de 1 a 5 correos)");
        } else {
            for (int i = 0; i < rawEmails.size(); i++) {
                var mail = rawEmails.get(i);
                if (!mail.isTextual() || !EMAIL.matcher(mail.asText().strip()).matches() || mail.asText().length() > 254) {
                    errors.add("contact.emails[" + i + "]");
                } else {
                    emails.add(mail.asText().strip());
                }
            }
        }
        contact.set("emails", emails);
        contact.put("address", text(c, "address", "contact.address", 200, null, false));
        contact.put("addressShort", text(c, "addressShort", "contact.addressShort", 120, null, false));
        contact.put("mapQuery", text(c, "mapQuery", "contact.mapQuery", 200, null, false));
        contact.put("facebookUrl", text(c, "facebookUrl", "contact.facebookUrl", 300, URL_HTTPS, false));
        contact.put("facebookHandle", text(c, "facebookHandle", "contact.facebookHandle", 80, null, false));
        contact.put("scheduleLabel", text(c, "scheduleLabel", "contact.scheduleLabel", 160, null, false));
        out.set("contact", contact);

        var h = section(in, "header", Set.of("tagline", "badgeTemplate"));
        out.set("header", mapper.createObjectNode()
                .put("tagline", text(h, "tagline", "header.tagline", 160, null, false))
                .put("badgeTemplate", text(h, "badgeTemplate", "header.badgeTemplate", 160, null, false)));

        var he = section(in, "hero", Set.of("badge", "title", "subtitle", "primaryCta", "visitCta", "visitMessage",
                "quickLinks", "formTitle", "formSubtitle", "imageBase"));
        var hero = mapper.createObjectNode();
        hero.put("badge", text(he, "badge", "hero.badge", 120, null, false));
        hero.put("title", text(he, "title", "hero.title", 200, null, false));
        hero.put("subtitle", text(he, "subtitle", "hero.subtitle", 500, null, false));
        hero.put("primaryCta", text(he, "primaryCta", "hero.primaryCta", 60, null, false));
        hero.put("visitCta", text(he, "visitCta", "hero.visitCta", 60, null, false));
        hero.put("visitMessage", text(he, "visitMessage", "hero.visitMessage", 300, null, false));
        var links = mapper.createArrayNode();
        var rawLinks = he.path("quickLinks");
        if (!rawLinks.isArray() || rawLinks.size() > 6) {
            errors.add("hero.quickLinks (arreglo de hasta 6)");
        } else {
            for (int i = 0; i < rawLinks.size(); i++) {
                var item = rawLinks.get(i);
                var path = "hero.quickLinks[" + i + "]";
                if (!item.isObject()) {
                    errors.add(path);
                    continue;
                }
                unknown(item, Set.of("label", "message"), path);
                links.add(mapper.createObjectNode()
                        .put("label", text((ObjectNode) item, "label", path + ".label", 80, null, false))
                        .put("message", text((ObjectNode) item, "message", path + ".message", 300, null, false)));
            }
        }
        hero.set("quickLinks", links);
        hero.put("formTitle", text(he, "formTitle", "hero.formTitle", 120, null, false));
        hero.put("formSubtitle", text(he, "formSubtitle", "hero.formSubtitle", 300, null, false));
        hero.put("imageBase", text(he, "imageBase", "hero.imageBase", 200, URL_PATH, false));
        out.set("hero", hero);

        var f = section(in, "footer", Set.of("sectionBadge", "sectionTitle", "sectionIntro", "sedeTitle", "copyrightSuffix"));
        out.set("footer", mapper.createObjectNode()
                .put("sectionBadge", text(f, "sectionBadge", "footer.sectionBadge", 120, null, false))
                .put("sectionTitle", text(f, "sectionTitle", "footer.sectionTitle", 160, null, false))
                .put("sectionIntro", text(f, "sectionIntro", "footer.sectionIntro", 400, null, false))
                .put("sedeTitle", text(f, "sedeTitle", "footer.sedeTitle", 120, null, false))
                .put("copyrightSuffix", text(f, "copyrightSuffix", "footer.copyrightSuffix", 200, null, false)));

        if (!errors.isEmpty()) {
            throw invalid(errors);
        }
        return out;
    }

    private ObjectNode section(JsonNode parent, String key, Set<String> allowed) {
        var node = parent.get(key);
        if (node == null || !node.isObject()) {
            errors.add(key + " debe ser un objeto");
            return mapper.createObjectNode();
        }
        unknown(node, allowed, key);
        return (ObjectNode) node;
    }

    private void unknown(JsonNode node, Set<String> allowed, String path) {
        node.fieldNames().forEachRemaining(name -> {
            if (!allowed.contains(name)) {
                errors.add((path.isEmpty() ? "" : path + ".") + name + " (campo desconocido)");
            }
        });
    }

    private String text(JsonNode source, String key, String path, int max, Pattern pattern, boolean allowEmpty) {
        var node = source.get(key);
        if (node == null || !node.isTextual()) {
            errors.add(path + " (texto requerido)");
            return "";
        }
        var value = node.asText().strip();
        if (value.isEmpty() && !allowEmpty) {
            errors.add(path + " (no puede estar vacío)");
        } else if (value.length() > max) {
            errors.add(path + " (máximo " + max + " caracteres)");
        } else if (CONTROL.matcher(value).find()) {
            errors.add(path + " (caracteres no permitidos)");
        } else if (pattern != null && !pattern.matcher(value).matches()) {
            errors.add(path + " (formato inválido)");
        }
        return value;
    }

    private static PortalError invalid(List<String> problems) {
        var shown = problems.subList(0, Math.min(6, problems.size()));
        var more = problems.size() > shown.size() ? " (+" + (problems.size() - shown.size()) + " más)" : "";
        return new PortalError(HttpStatus.BAD_REQUEST, "Configuración inválida: " + String.join("; ", shown) + more);
    }
}
