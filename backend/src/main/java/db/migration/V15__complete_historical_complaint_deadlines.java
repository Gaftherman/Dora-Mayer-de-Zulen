package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import pe.edu.doramayer.domain.model.reclamaciones.PlazoReclamacion;

import java.sql.SQLException;
import java.time.LocalDate;

public class V15__complete_historical_complaint_deadlines extends BaseJavaMigration {

    @Override
    public void migrate(Context context) throws SQLException {
        try (var select = context.getConnection().prepareStatement(
                    "select id, date(created_at) as fecha_registro from reclamos where fecha_limite_respuesta is null");
             var update = context.getConnection().prepareStatement(
                    "update reclamos set fecha_limite_respuesta = ? where id = ? and fecha_limite_respuesta is null");
             var rows = select.executeQuery()) {
            while (rows.next()) {
                LocalDate registrationDate = rows.getDate("fecha_registro").toLocalDate();
                update.setObject(1, PlazoReclamacion.fechaLimite(registrationDate));
                update.setLong(2, rows.getLong("id"));
                update.executeUpdate();
            }
        }
    }
}
