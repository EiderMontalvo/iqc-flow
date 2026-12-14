package pe.com.iqc.flow.procesos.domain;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**plazos que fijan los formatos y procedimientos de IQC. Solo avisan*/
public final class Plazos {
  private Plazos() {
  }

  public record Plazo(String texto, LocalDate fecha) {
  }

  public record Fechas(LocalDate contratoFirmado, LocalDate fase1, LocalDate fase2, LocalDate fase2Fin, LocalDate limite) {
  }

  /**cotización GCO-FRM-003: 7 días desde la firma; el segundo, 5 días antes de la fase 2; el de vigilancia, una semana antes de la auditoría. Nulo si aún no hay de dónde contar*/
  public static LocalDate venceElPago(int numero, TipoProceso tipo, Fechas f) {
    if (tipo.esVigilancia()) return f.fase2() == null ? null : f.fase2().minusDays(7);
    if (numero == 1) return f.contratoFirmado() == null ? null : f.contratoFirmado().plusDays(7);
    return f.fase2() == null ? null : f.fase2().minusDays(5);
  }

  /**los del paso en que está, del más urgente al menos*/
  public static List<Plazo> vigentes(Paso actual, LocalDate pasoDesde, TipoProceso tipo, Fechas f) {
    List<Plazo> plazos = new ArrayList<>();
    if (f.limite() != null) plazos.add(new Plazo(tipo == TipoProceso.INICIAL ? "Fecha límite del proceso" : tipo.esVigilancia() ? "Límite de la vigilancia" : "Vence el certificado actual", f.limite()));
    switch (actual) {
      case FASE1, FASE2 -> {
        if (f.fase1() != null) plazos.add(new Plazo("Máximo 90 días entre fase 1 y fase 2", f.fase1().plusDays(90)));
        if (actual == Paso.FASE2) informe(plazos, f);
      }
      case AUDITORIA -> informe(plazos, f);
      case NO_CONFORMIDADES -> {
        if (pasoDesde != null) {
          plazos.add(new Plazo("Plan de acción del cliente (15 días)", pasoDesde.plusDays(15)));
          plazos.add(new Plazo("Evidencias del cliente (15 días más)", pasoDesde.plusDays(30)));
        }
      }
      default -> { }
    }
    return plazos.stream().sorted(Comparator.comparing(Plazo::fecha)).toList();
  }

  private static void informe(List<Plazo> plazos, Fechas f) {
    LocalDate fin = f.fase2Fin() == null ? f.fase2() : f.fase2Fin();
    if (fin != null) plazos.add(new Plazo("Entregar el informe (5 días útiles)", sumarDiasUtiles(fin, 5)));
  }

  /**de lunes a viernes; no conoce los feriados*/
  static LocalDate sumarDiasUtiles(LocalDate desde, int dias) {
    LocalDate d = desde;
    for (int n = 0; n < dias; ) {
      d = d.plusDays(1);
      if (d.getDayOfWeek() != DayOfWeek.SATURDAY && d.getDayOfWeek() != DayOfWeek.SUNDAY) n++;
    }
    return d;
  }
}
