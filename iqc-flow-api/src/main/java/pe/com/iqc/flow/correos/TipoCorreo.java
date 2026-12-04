package pe.com.iqc.flow.correos;

import java.util.Set;

/**
 *de qué trata un correo que llega: lo decide el clasificador por reglas, la IA si se enciende, o una persona. RECLAMO es una queja
 *sobre el servicio y APELACION pide revisar una decisión de certificación (ISO/IEC 17021-1 las trata por separado). PUBLICIDAD,
 *REBOTE (aviso de correo no entregado) y SOSPECHOSO (phishing: suplanta al hosting o a la propia empresa) son correo no deseado:
 *no ensucian la bandeja ni sus contadores y se ven aparte
 */
public enum TipoCorreo {
  COTIZACION, PAGO, AUDITORIA, CERTIFICADO, RECLAMO, APELACION, PUBLICIDAD, REBOTE, SOSPECHOSO, OTRO;

  public static final Set<TipoCorreo> NO_DESEADOS = Set.of(PUBLICIDAD, REBOTE, SOSPECHOSO);

  /**lista SQL de los no deseados, para las consultas: ('PUBLICIDAD', 'REBOTE', 'SOSPECHOSO')*/
  public static final String NO_DESEADOS_SQL = "('PUBLICIDAD', 'REBOTE', 'SOSPECHOSO')";

  public boolean noDeseado() { return NO_DESEADOS.contains(this); }
}
