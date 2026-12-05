package pe.edu.doramayer.domain.model.reclamaciones;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.MonthDay;
import java.time.ZoneId;
import java.util.Set;

public final class PlazoReclamacion {

    public static final ZoneId LIMA = ZoneId.of("America/Lima");

    // Feriados nacionales del calendario oficial peruano. Los días compensables
    // del sector público no forman parte del calendario de esta institución privada.
    private static final Set<MonthDay> FERIADOS_FIJOS = Set.of(
            MonthDay.of(1, 1), MonthDay.of(5, 1),
            MonthDay.of(6, 7), MonthDay.of(6, 29),
            MonthDay.of(7, 23), MonthDay.of(7, 28), MonthDay.of(7, 29),
            MonthDay.of(8, 6), MonthDay.of(8, 30),
            MonthDay.of(10, 8), MonthDay.of(11, 1),
            MonthDay.of(12, 8), MonthDay.of(12, 9), MonthDay.of(12, 25));

    private PlazoReclamacion() {}

    public static LocalDate fechaLimite(LocalDate fechaRegistro) {
        return fechaLimite(fechaRegistro, 15);
    }

    public static LocalDate fechaLimite(LocalDate fechaRegistro, int diasHabiles) {
        LocalDate dia = fechaRegistro;
        for (int habiles = 0; habiles < diasHabiles;) {
            dia = dia.plusDays(1);
            if (esHabil(dia)) {
                habiles++;
            }
        }
        return dia;
    }

    private static boolean esHabil(LocalDate dia) {
        if (dia.getDayOfWeek() == DayOfWeek.SATURDAY || dia.getDayOfWeek() == DayOfWeek.SUNDAY
                || FERIADOS_FIJOS.contains(MonthDay.from(dia))) {
            return false;
        }
        LocalDate pascua = domingoPascua(dia.getYear());
        return !dia.equals(pascua.minusDays(3)) && !dia.equals(pascua.minusDays(2));
    }

    private static LocalDate domingoPascua(int anio) {
        // Cómputo gregoriano de Meeus/Jones/Butcher.
        int cicloLunar = anio % 19;
        int siglo = anio / 100;
        int anioDelSiglo = anio % 100;
        int correccionLunar = (siglo - (siglo + 8) / 25 + 1) / 3;
        int epacta = (19 * cicloLunar + siglo - siglo / 4 - correccionLunar + 15) % 30;
        int ajusteDomingo = (32 + 2 * (siglo % 4) + 2 * (anioDelSiglo / 4)
                - epacta - anioDelSiglo % 4) % 7;
        int excepcion = (cicloLunar + 11 * epacta + 22 * ajusteDomingo) / 451;
        int fecha = epacta + ajusteDomingo - 7 * excepcion + 114;
        return LocalDate.of(anio, fecha / 31, fecha % 31 + 1);
    }
}
