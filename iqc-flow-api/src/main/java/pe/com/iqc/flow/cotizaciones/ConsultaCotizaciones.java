package pe.com.iqc.flow.cotizaciones;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**API pública de cotizaciones para otros módulos. No aplica permisos: los aplica quien la usa*/
public interface ConsultaCotizaciones {
  /**la cotización aceptada con sus evidencias vigentes, o un error de negocio si no existe o el cliente no la aceptó*/
  CotizacionAceptada exigirAceptada(UUID organizacionId, UUID cotizacionId);

  Optional<String> numero(UUID organizacionId, UUID cotizacionId);

  /**normas: códigos de las normas cotizadas; una línea sin norma no cuenta*/
  record CotizacionAceptada(UUID id, String numero, UUID clienteId, Set<String> normas, List<EvidenciaVigente> evidencias) {
  }

  /**tipo: SOLICITUD, CALCULO_DIAS, PROPUESTA, RESPUESTA, CONTRATO u OTRO*/
  record EvidenciaVigente(UUID id, String tipo, UUID documentoId, UUID subidaPor, Instant subidaEn) {
  }
}
