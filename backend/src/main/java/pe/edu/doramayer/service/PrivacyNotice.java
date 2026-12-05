package pe.edu.doramayer.service;

/** Version of the privacy notice shown on the public forms; stored with every consent. */
public final class PrivacyNotice {

    public static final String WEB_VERSION = "web-v1";
    /** Aviso mostrado por WhatsApp antes del ACEPTO (tabla whatsapp_admission_notice). */
    public static final String WHATSAPP_VERSION = "admision-v1";

    private PrivacyNotice() {}
}
