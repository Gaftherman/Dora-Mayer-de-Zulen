package pe.edu.doramayer.service;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import pe.edu.doramayer.domain.Reclamo;
import pe.edu.doramayer.domain.model.reclamaciones.PlazoReclamacion;
import pe.edu.doramayer.repository.ReclamoRepository;
import pe.edu.doramayer.web.api.dto.ReclamoRequest;

import java.time.LocalDateTime;
import java.util.Locale;

@Service
public class RegistrarReclamoService {

    private final ReclamoRepository repository;
    private final CorrelativoReclamacionService correlativos;
    private final IdempotencyKeys keys;
    private final TransactionTemplate transaction;
    private final ConsentLedger ledger;

    public RegistrarReclamoService(ReclamoRepository repository, CorrelativoReclamacionService correlativos,
                                   IdempotencyKeys keys, PlatformTransactionManager transactionManager,
                                   ConsentLedger ledger) {
        this.ledger = ledger;
        this.repository = repository;
        this.correlativos = correlativos;
        this.keys = keys;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    public Reclamo registrar(ReclamoRequest request, String clientIp, String userAgent) {
        return registrar(request, clientIp, userAgent, null);
    }

    /**
     * A retry with the same Idempotency-Key returns the stored complaint and does not consume
     * another correlativo. The correlativo and the row share one short transaction.
     */
    public Reclamo registrar(ReclamoRequest request, String clientIp, String userAgent, String keyHeader) {
        String key = keys.parse(keyHeader);
        String fingerprint = key == null ? null : keys.fingerprint(request);
        if (key != null) {
            Reclamo previous = repository.findByIdempotencyKey(key).orElse(null);
            if (previous != null) {
                return verificar(previous, fingerprint);
            }
        }
        try {
            return transaction.execute(status -> crear(request, clientIp, userAgent, key, fingerprint));
        } catch (DataIntegrityViolationException exception) {
            if (key == null) {
                throw exception;
            }
            Reclamo winner = repository.findByIdempotencyKey(key).orElseThrow(() -> exception);
            return verificar(winner, fingerprint);
        }
    }

    private Reclamo verificar(Reclamo previous, String fingerprint) {
        if (!fingerprint.equals(previous.getIdempotencyFingerprint())) {
            throw keys.conflict();
        }
        return previous;
    }

    private Reclamo crear(ReclamoRequest request, String clientIp, String userAgent,
                          String key, String fingerprint) {
        LocalDateTime ahora = LocalDateTime.now(PlazoReclamacion.LIMA);
        Reclamo reclamo = new Reclamo();
        reclamo.setReclamanteNombres(request.reclamanteNombres().trim());
        reclamo.setReclamanteApellidos(request.reclamanteApellidos().trim());
        reclamo.setReclamanteDocumento(request.reclamanteDocumento());
        reclamo.setReclamanteTelefono(request.reclamanteTelefono());
        reclamo.setReclamanteCorreo(request.reclamanteCorreo().trim().toLowerCase(Locale.ROOT));
        reclamo.setReclamanteDomicilio(request.reclamanteDomicilio().trim());
        reclamo.setAlumnoAfectado(request.alumnoAfectado() == null ? null : request.alumnoAfectado().trim());
        reclamo.setTipoAccion(request.tipoAccion().toUpperCase(Locale.ROOT));
        reclamo.setDescripcionBienServicio(request.descripcionBienServicio().trim());
        reclamo.setDetalle(request.detalle().trim());
        reclamo.setPedido(request.pedido().trim());
        reclamo.setCreatedAt(ahora);
        reclamo.setFechaLimiteRespuesta(PlazoReclamacion.fechaLimite(ahora.toLocalDate()));
        reclamo.setConsentTimestamp(ahora);
        reclamo.setNoticeVersion(PrivacyNotice.WEB_VERSION);
        reclamo.setIpAddress(clientIp);
        reclamo.setUserAgent(userAgent == null ? null : userAgent.substring(0, Math.min(userAgent.length(), 512)));
        reclamo.setIdempotencyKey(key);
        reclamo.setIdempotencyFingerprint(fingerprint);
        reclamo.setCodigoReclamacion(correlativos.siguiente(ahora.getYear()).getCodigo());
        Reclamo saved = repository.saveAndFlush(reclamo);
        ledger.grant("RECLAMO", saved.getId(), "SERVICIO", PrivacyNotice.WEB_VERSION, clientIp, userAgent);
        return saved;
    }
}
