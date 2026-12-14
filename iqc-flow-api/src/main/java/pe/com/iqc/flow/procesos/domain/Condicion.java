package pe.com.iqc.flow.procesos.domain;

/**cuándo se pide un formato: solo en auditorías remotas, solo en integradas (varias normas), o nunca como faltante*/
public enum Condicion {
  REMOTA, INTEGRADA, OPCIONAL;

  public boolean aplica(boolean remota, boolean integrada) { return this == OPCIONAL || (this == REMOTA ? remota : integrada); }
}
