package pe.com.iqc.flow.cotizaciones;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import pe.com.iqc.flow.cotizaciones.ConsultaCotizaciones.EvidenciaVigente;

/**
 *puerto hacia el tablero de procesos, que sigue la certificación después de aceptada la cotización. Lo implementa el módulo procesos,
 *que ya depende de este: al revés habría un ciclo
 */
public interface SeguimientoEnProcesos {
  /**los procesos que abrió cada cotización, sin los cancelados; la que no tiene ninguno no sale*/
  Map<UUID, List<ProcesoDeCotizacion>> procesos(UUID organizacionId, Collection<UUID> cotizaciones);

  /**la evidencia que llega con el proceso ya abierto pasa también a él, en la misma transacción*/
  void evidenciaAgregada(UUID organizacionId, UUID cotizacionId, EvidenciaVigente evidencia);

  void evidenciaRetirada(UUID organizacionId, UUID evidenciaId, UUID por, Instant en, String motivo);

  /**paso: nombre del paso en que está. llevaContrato: el contrato se sigue allí, así que la cotización deja de pedirlo*/
  record ProcesoDeCotizacion(UUID id, String esquema, String acreditadora, String estado, String paso, List<String> normas, boolean llevaContrato) {
  }
}
