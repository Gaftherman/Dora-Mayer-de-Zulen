package pe.edu.doramayer.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "reclamo_correlativos")
public class ContadorReclamacion {

    @Id
    private Integer anio;

    @Column(name = "ultimo_numero", nullable = false)
    private int ultimoNumero;

    public int getUltimoNumero() { return ultimoNumero; }
    public void setUltimoNumero(int ultimoNumero) { this.ultimoNumero = ultimoNumero; }
}
