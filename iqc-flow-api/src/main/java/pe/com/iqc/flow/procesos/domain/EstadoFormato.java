package pe.com.iqc.flow.procesos.domain;

/**LISTO: recibido firmado, si lo firma el cliente; si no, terminado*/
public enum EstadoFormato {
  PENDIENTE, ENVIADO, LISTO, NO_APLICA;

  public boolean resuelto() { return this == LISTO || this == NO_APLICA; }
}
