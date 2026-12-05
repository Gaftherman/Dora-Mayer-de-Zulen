package pe.edu.doramayer.portal;

import org.springframework.core.env.Environment;

final class PortalAccess {
    private PortalAccess() {}

    static boolean privateEnabled(Environment environment) {
        boolean development = environment.matchesProfiles("demo & !prod", "dev & !prod");
        boolean requested = environment.getProperty("portal.private.enabled", Boolean.class, development);
        return requested && (development || (PortalMfa.configured(environment.getProperty("portal.mfa.key", ""))
                && environment.getProperty("portal.cookie.secure", Boolean.class, true)));
    }
}
