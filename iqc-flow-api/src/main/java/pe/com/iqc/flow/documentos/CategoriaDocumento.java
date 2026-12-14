package pe.com.iqc.flow.documentos;

/**para qué se adjunta el documento; cada módulo exige la categoría que corresponde a su uso*/
public enum CategoriaDocumento {
  /**acta del Comité de Imparcialidad cuando el decisor tiene conflicto (DDC-PRO-003)*/
  ACTA_COMITE_IMPARCIALIDAD,
  /**declaración de conflicto de interés firmada por un auditor externo*/
  DECLARACION_CONFLICTO,
  /**Anexo 1 de DDC-PRO-003, obligatorio antes de suspender o retirar*/
  CHECKLIST_SUSPENSION,
  /**traducción al español del certificado emitido por India (IQC Global)*/
  TRADUCCION_CERTIFICADO,
  /**PDF del certificado emitido (el que se publica en la consulta pública)*/
  CERTIFICADO_PDF,
  /**logo de una marca (IQC Perú, IQC Ecuador...) para el QR, la consulta y los documentos; PNG o JPEG*/
  LOGO_MARCA,
  /**PDF de una carta emitida a un cliente (módulo cartas)*/
  CARTA_PDF,
  /**imagen de la firma de una persona; solo la lee el sistema al generar documentos, nunca se descarga*/
  FIRMA_USUARIO,
  /**prueba guardada en una cotización; se sube y se descarga solo desde ella, con los permisos de cotizaciones*/
  EVIDENCIA_COTIZACION,
  /**archivo de un proceso de certificación (solicitud, contrato, informes); se sube y se descarga solo desde él, con los permisos de procesos*/
  EVIDENCIA_PROCESO,
  OTRO;

  /**prueba que pertenece a una cotización o a un proceso: admite más formatos (Office, correos) y nunca se ve por /documentos*/
  public boolean esEvidencia() { return this == EVIDENCIA_COTIZACION || this == EVIDENCIA_PROCESO; }
}
