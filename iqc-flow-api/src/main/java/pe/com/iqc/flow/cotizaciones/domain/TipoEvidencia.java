package pe.com.iqc.flow.cotizaciones.domain;

import java.util.List;

/**qué prueba un archivo guardado en una cotización, en el orden del proceso, y desde qué estado se echa en falta*/
public enum TipoEvidencia {
  SOLICITUD("Solicitud del cliente"),
  CALCULO_DIAS("Cálculo de días auditor"),
  PROPUESTA("Propuesta enviada"),
  RESPUESTA("Respuesta del cliente"),
  CONTRATO("Contrato"),
  OTRO("Otro");

  private final String nombre;

  TipoEvidencia(String nombre) { this.nombre = nombre; }

  public String nombre() { return nombre; }

  /**lo que ya debería estar guardado; solo se avisa, nunca bloquea un paso. Una cotización anulada no pide nada*/
  public static List<TipoEvidencia> esperadasEn(EstadoCotizacion estado) {
    return switch (estado) {
      case BORRADOR -> List.of(SOLICITUD);
      case ENVIADA -> List.of(SOLICITUD, CALCULO_DIAS, PROPUESTA);
      case RECHAZADA -> List.of(SOLICITUD, CALCULO_DIAS, PROPUESTA, RESPUESTA);
      case ACEPTADA -> List.of(SOLICITUD, CALCULO_DIAS, PROPUESTA, RESPUESTA, CONTRATO);
      case ANULADA -> List.of();
    };
  }
}
