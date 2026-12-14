package pe.com.iqc.flow.procesos.domain;

/**a quién se espera para que el proceso siga*/
public enum Area {
  COMERCIAL("Comercial"), OPERACIONES("Operaciones"), JEFATURA_TECNICA("Jefatura técnica"), CERTIFICADOS("Certificados"), ADMINISTRACION("Administración"), CLIENTE("Cliente"), INDIA("India");

  private final String nombre;

  Area(String nombre) { this.nombre = nombre; }

  public String nombre() { return nombre; }
}
