package pe.edu.doramayer.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import pe.edu.doramayer.domain.ContadorReclamacion;
import pe.edu.doramayer.domain.model.reclamaciones.CodigoReclamacion;
import pe.edu.doramayer.repository.ContadorReclamacionRepository;
import pe.edu.doramayer.repository.LibroReclamacionesRepository;
import pe.edu.doramayer.repository.ReclamoRepository;

import java.util.Optional;

@Service
public class CorrelativoReclamacionService {
    private final ContadorReclamacionRepository contadores;
    private final ReclamoRepository reclamos;
    private final LibroReclamacionesRepository libro;

    public CorrelativoReclamacionService(ContadorReclamacionRepository contadores,
                                         ReclamoRepository reclamos, LibroReclamacionesRepository libro) {
        this.contadores = contadores;
        this.reclamos = reclamos;
        this.libro = libro;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public CodigoReclamacion siguiente(int anio) {
        contadores.initializeYear(anio);
        ContadorReclamacion contador = contadores.findById(anio).orElseThrow();
        int ultimo = contador.getUltimoNumero();
        if (ultimo == 0) {
            int ultimoPublico = reclamos.maxCorrelativoPorPrefijo("DMS-LR-" + anio + "-").orElse(0);
            int ultimoLegado = Optional.ofNullable(libro.findMaxCorrelativoByAnio(anio)).orElse(0);
            ultimo = Math.max(ultimoPublico, ultimoLegado);
        }
        CodigoReclamacion siguiente = new CodigoReclamacion(anio, ultimo + 1);
        contador.setUltimoNumero(siguiente.getCorrelativo());
        return siguiente;
    }
}
