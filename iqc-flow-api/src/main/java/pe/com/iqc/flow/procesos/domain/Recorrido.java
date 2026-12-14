package pe.com.iqc.flow.procesos.domain;

import static pe.com.iqc.flow.procesos.domain.Paso.APPLICATION;
import static pe.com.iqc.flow.procesos.domain.Paso.AUDITORIA;
import static pe.com.iqc.flow.procesos.domain.Paso.CERTIFICADO_INDIA;
import static pe.com.iqc.flow.procesos.domain.Paso.CONTINUIDAD;
import static pe.com.iqc.flow.procesos.domain.Paso.CONTRATO;
import static pe.com.iqc.flow.procesos.domain.Paso.DECISION;
import static pe.com.iqc.flow.procesos.domain.Paso.EMISION;
import static pe.com.iqc.flow.procesos.domain.Paso.ENTREGA;
import static pe.com.iqc.flow.procesos.domain.Paso.EQUIPO;
import static pe.com.iqc.flow.procesos.domain.Paso.FASE1;
import static pe.com.iqc.flow.procesos.domain.Paso.FASE2;
import static pe.com.iqc.flow.procesos.domain.Paso.NO_CONFORMIDADES;
import static pe.com.iqc.flow.procesos.domain.Paso.OBSERVACIONES;
import static pe.com.iqc.flow.procesos.domain.Paso.PAQUETE;
import static pe.com.iqc.flow.procesos.domain.Paso.PROPOSAL;
import static pe.com.iqc.flow.procesos.domain.Paso.PUBLICACION;
import static pe.com.iqc.flow.procesos.domain.Paso.SOLICITUD;
import static pe.com.iqc.flow.procesos.domain.Paso.TRADUCCION;

import java.util.List;
import java.util.Map;

/**los pasos de cada acreditadora y tipo de proceso. Vacío: todavía no se ofrece (la vigilancia con India está por confirmar)*/
public final class Recorrido {
  public static final String SAE = "SAE";
  public static final String INDIA = "IQC_GLOBAL";

  private static final List<Paso> CERTIFICACION_SAE = List.of(SOLICITUD, CONTRATO, EQUIPO, FASE1, FASE2, NO_CONFORMIDADES, DECISION, EMISION, ENTREGA, PUBLICACION);
  private static final List<Paso> VIGILANCIA_SAE = List.of(SOLICITUD, CONTRATO, EQUIPO, AUDITORIA, NO_CONFORMIDADES, DECISION, CONTINUIDAD);
  private static final List<Paso> CERTIFICACION_INDIA = List.of(SOLICITUD, APPLICATION, PROPOSAL, PAQUETE, OBSERVACIONES, CERTIFICADO_INDIA, TRADUCCION, PUBLICACION);

  private Recorrido() {
  }

  public static List<Paso> pasos(String esquema, TipoProceso tipo) {
    if (SAE.equals(esquema)) return tipo.esVigilancia() ? VIGILANCIA_SAE : CERTIFICACION_SAE;
    return INDIA.equals(esquema) && !tipo.esVigilancia() ? CERTIFICACION_INDIA : List.of();
  }

  /**pasos que pueden no hacer falta. La fase 1 solo se salta al renovar, y hay que decir por qué*/
  public static boolean omitible(Paso paso, TipoProceso tipo) { return paso == NO_CONFORMIDADES || paso == OBSERVACIONES || (paso == FASE1 && tipo == TipoProceso.RENOVACION); }

  /**número de pago → concepto, según la cotización GCO-FRM-003*/
  public static Map<Integer, String> pagos(TipoProceso tipo) {
    return tipo.esVigilancia() ? Map.of(1, "Pago de la vigilancia") : Map.of(1, "Primer pago (50 %)", 2, "Segundo pago (50 %)");
  }
}
