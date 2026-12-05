package pe.edu.doramayer.meta;

import jakarta.validation.ConstraintViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import pe.edu.doramayer.service.LeadInterestService;
import pe.edu.doramayer.web.api.dto.LeadRequest;

import java.util.Locale;
import java.util.Optional;

@Component
class WhatsAppAdmission {
    private final LeadInterestService interests;
    private final JdbcTemplate db;
    WhatsAppAdmission(LeadInterestService interests,JdbcTemplate db) {
        this.interests=interests; this.db=db;
    }
    Optional<SchoolKnowledge.Answer> handle(String sender,long id,String message) {
        String text=message.strip();
        if(text.matches("(?iu)(admisión|admision|inscribirme|solicitar información de admisión)")) {
            db.update("""
                INSERT INTO whatsapp_admission_notice(sender_key,policy_version) VALUES(?,'admision-v1')
                ON DUPLICATE KEY UPDATE shown_at=CURRENT_TIMESTAMP,policy_version='admision-v1'
                """,sender);
            return say("Usaremos tus datos y los del estudiante para atender la admisión. Revisa las condiciones y el aviso en https://doramayerdezulen.edu.pe/privacidad.html. Si aceptas ambos, responde en una línea separando con |: ACEPTO ADMISIÓN | Nombres del apoderado | Apellidos | Nombre del estudiante | Nivel | Grado | Correo opcional. Puedes pedir atención humana.");
        }
        if(!text.toUpperCase(Locale.ROOT).startsWith("ACEPTO ADMIS")) return Optional.empty();
        var parts=text.split("\\s*\\|\\s*",-1);
        if(parts.length<6 || parts.length>7 || !parts[0].matches("(?iu)ACEPTO ADMISI[ÓO]N")) return say("Revisa los campos del mensaje de admisión o solicita atención de secretaría.");
        Integer consent=db.queryForObject("""
            SELECT COUNT(*) FROM whatsapp_admission_notice WHERE sender_key=? AND policy_version='admision-v1'
            AND shown_at>CURRENT_TIMESTAMP - INTERVAL 30 MINUTE
            """,Integer.class,sender);
        if(consent==null || consent==0) return say("Para revisar el aviso vigente y comenzar, escribe ADMISIÓN.");
        String phone=sender.replaceFirst("^\\+?51","");
        try {
            var request=new LeadRequest(parts[1],parts[2],null,phone,parts.length==7&&!parts[6].isBlank()?parts[6]:null,
                parts[3],parts[4].toUpperCase(Locale.ROOT),parts[5],true,true,null);
            var result=interests.registrarWhatsApp(request,sender,"chat-message-"+id);
            db.update("DELETE FROM whatsapp_admission_notice WHERE sender_key=?",sender);
            return say("Tu solicitud quedó registrada con el código "+result.codigoAuditable()+". Secretaría podrá continuar la atención.");
        } catch(ConstraintViolationException | ResponseStatusException invalid) {
            return say("Revisa el número, el nivel y los campos del registro. Puedes solicitar atención de secretaría.");
        }
    }
    private static Optional<SchoolKnowledge.Answer> say(String text) {
        return Optional.of(new SchoolKnowledge.Answer(text,false));
    }
}
