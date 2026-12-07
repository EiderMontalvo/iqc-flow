package pe.com.iqc.flow.encuestas.domain;

/**servicio sobre el que opina el cliente*/
public enum ServicioEvaluado {
  CERTIFICACION("Certificación inicial"),
  VIGILANCIA("Auditoría de vigilancia"),
  RECERTIFICACION("Recertificación"),
  OTRO("Otro servicio");

  private final String nombre;

  ServicioEvaluado(String nombre) { this.nombre = nombre; }

  public String nombre() { return nombre; }
}
