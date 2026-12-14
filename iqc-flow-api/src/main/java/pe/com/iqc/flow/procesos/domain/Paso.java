package pe.com.iqc.flow.procesos.domain;

/**pasos de todos los recorridos; cuáles lleva cada proceso y en qué orden lo dice {@link Recorrido}*/
public enum Paso {
  SOLICITUD("Solicitud", Area.COMERCIAL),
  // SAE
  CONTRATO("Cotización y contrato", Area.COMERCIAL),
  EQUIPO("Programa y equipo auditor", Area.OPERACIONES),
  FASE1("Auditoría de fase 1", Area.OPERACIONES),
  FASE2("Auditoría de fase 2", Area.OPERACIONES),
  AUDITORIA("Auditoría de vigilancia", Area.OPERACIONES),
  NO_CONFORMIDADES("No conformidades", Area.CLIENTE),
  DECISION("Decisión", Area.JEFATURA_TECNICA),
  EMISION("Emisión del certificado", Area.JEFATURA_TECNICA),
  ENTREGA("Entrega", Area.ADMINISTRACION),
  CONTINUIDAD("Carta de continuidad", Area.ADMINISTRACION),
  // India
  APPLICATION("Application", Area.OPERACIONES),
  PROPOSAL("Proposal", Area.INDIA),
  PAQUETE("Paquete o borradores", Area.OPERACIONES),
  OBSERVACIONES("Observaciones de India", Area.OPERACIONES),
  CERTIFICADO_INDIA("Certificado de India", Area.INDIA),
  TRADUCCION("Traducción y entrega", Area.CERTIFICADOS),
  // Ambas
  PUBLICACION("Publicación", Area.CERTIFICADOS);

  private final String nombre;
  private final Area espera;

  Paso(String nombre, Area espera) {
    this.nombre = nombre;
    this.espera = espera;
  }

  public String nombre() { return nombre; }

  /**a quién se espera al llegar; después se puede cambiar (p. ej. mientras el cliente firma el contrato)*/
  public Area espera() { return espera; }

  /**se entrega el certificado o la carta: antes deben estar los pagos conformes (DDC-PRO-003)*/
  public boolean exigePagos() { return this == ENTREGA || this == TRADUCCION || this == CONTINUIDAD; }
}
