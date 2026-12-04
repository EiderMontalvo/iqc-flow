package pe.com.iqc.flow.ia.infrastructure;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;
import java.util.List;

/**lo que devuelve el modelo en cada tarea de la bandeja, igual para cualquier proveedor; las descripciones van al esquema JSON*/
final class RespuestasCorreo {
  private RespuestasCorreo() {
  }

  record RespuestaTipo(@JsonPropertyDescription("COTIZACION, PAGO, AUDITORIA, CERTIFICADO, RECLAMO, APELACION, PUBLICIDAD, REBOTE, SOSPECHOSO u OTRO") String tipo,
      @JsonPropertyDescription("Por qué es de ese tipo, en una frase corta de hasta 15 palabras") String motivo) {
  }

  record RespuestaResumen(
      @JsonPropertyDescription("Resumen del correo en dos o tres frases") String resumen,
      @JsonPropertyDescription("Hasta cinco puntos clave, una frase cada uno") List<String> puntosClave,
      @JsonPropertyDescription("Qué debería hacer la persona del equipo, en una frase; vacío si no corresponde") String accionSugerida,
      @JsonPropertyDescription("COTIZACION, PAGO, AUDITORIA, CERTIFICADO, RECLAMO, APELACION, PUBLICIDAD, REBOTE, SOSPECHOSO u OTRO") String tipoSugerido) {
  }

  record RespuestaBorrador(
      @JsonPropertyDescription("Asunto de la respuesta, en una línea") String asunto,
      @JsonPropertyDescription("Cuerpo del correo en texto plano") String cuerpo) {
  }

  record RespuestaConsulta(
      @JsonPropertyDescription("La respuesta a la pregunta, apoyada solo en los correos del contexto") String respuesta,
      @JsonPropertyDescription("Los id de los correos del contexto en los que se apoya la respuesta; vacío si ninguno") List<String> idsUsados) {
  }
}
