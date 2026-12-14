package pe.com.iqc.flow.procesos.domain;

public enum TipoProceso {
  INICIAL("Certificación inicial"), VIGILANCIA_1("Primera vigilancia"), VIGILANCIA_2("Segunda vigilancia"), RENOVACION("Renovación");

  private final String nombre;

  TipoProceso(String nombre) { this.nombre = nombre; }

  public String nombre() { return nombre; }

  /**no emite certificado nuevo: termina con la carta de continuidad*/
  public boolean esVigilancia() { return this == VIGILANCIA_1 || this == VIGILANCIA_2; }
}
