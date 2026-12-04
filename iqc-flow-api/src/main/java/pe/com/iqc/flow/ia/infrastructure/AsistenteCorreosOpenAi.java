package pe.com.iqc.flow.ia.infrastructure;

import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import pe.com.iqc.flow.correos.AsistenteCorreos;
import pe.com.iqc.flow.correos.TipoCorreo;
import pe.com.iqc.flow.ia.infrastructure.ClienteOpenAi.Resultado;
import pe.com.iqc.flow.ia.infrastructure.RespuestasCorreo.RespuestaBorrador;
import pe.com.iqc.flow.ia.infrastructure.RespuestasCorreo.RespuestaConsulta;
import pe.com.iqc.flow.ia.infrastructure.RespuestasCorreo.RespuestaResumen;
import pe.com.iqc.flow.ia.infrastructure.RespuestasCorreo.RespuestaTipo;

/**
 *el asistente de la bandeja con OpenAI, con los mismos prompts que el de Claude. Por defecto un solo modelo eficiente (gpt-6-luna)
 *para todo: clasificar y resumir sin razonamiento (lo más barato y rápido) y redactar o contestar preguntas con razonamiento bajo. El
 *modelo de redacción se puede cambiar por uno mayor en la configuración sin tocar código
 */
@Component
@ConditionalOnProperty(name = "iqc.ia.proveedor", havingValue = "openai", matchIfMissing = true)
class AsistenteCorreosOpenAi implements AsistenteCorreos {
  private final ClienteOpenAi openai;
  private final String modeloLigero;
  private final String modeloRedaccion;

  AsistenteCorreosOpenAi(ClienteOpenAi openai, @Value("${iqc.ia.openai.modelo-correos-ligero:gpt-6-luna}") String modeloLigero,
      @Value("${iqc.ia.openai.modelo-correos:gpt-6-luna}") String modeloRedaccion) {
    this.openai = openai;
    this.modeloLigero = modeloLigero;
    this.modeloRedaccion = modeloRedaccion;
  }

  @Override
  public boolean disponible() { return openai.disponible(); }

  @Override
  public Optional<TipoPropuesto> clasificar(ParaClasificar correo) {
    try {
      return openai.pedir(modeloLigero, "none", PromptsCorreo.CLASIFICAR, List.of(ClienteOpenAi.texto(PromptsCorreo.clasificar(correo))), 150,
          RespuestaTipo.class).flatMap(r -> AsistenteCorreosClaude.propuesto(r.valor()));
    } catch (ClienteOpenAi.LimiteProveedor limite) {
      return Optional.empty(); // al recibir correos no se detiene nada por el límite del proveedor: queda por reglas
    }
  }

  @Override
  public Optional<Resumen> resumir(String asunto, String texto) {
    return pedir(modeloLigero, "none", PromptsCorreo.RESUMIR, PromptsCorreo.resumir(asunto, texto), 1_000, RespuestaResumen.class)
        .map(r -> new Resumen(r.valor().resumen(), r.valor().puntosClave(), r.valor().accionSugerida(), AsistenteCorreosClaude.tipo(r.valor().tipoSugerido()),
            consumo(modeloLigero, r)));
  }

  @Override
  public Optional<Borrador> redactarRespuesta(CorreoContexto correo, String instrucciones, Tono tono) {
    return pedir(modeloRedaccion, "low", PromptsCorreo.redactar(tono), PromptsCorreo.redactar(correo, instrucciones), 4_000, RespuestaBorrador.class)
        .map(r -> new Borrador(r.valor().asunto(), r.valor().cuerpo(), consumo(modeloRedaccion, r)));
  }

  @Override
  public Optional<Consulta> consultar(String pregunta, List<CorreoContexto> correos) {
    return pedir(modeloRedaccion, "low", PromptsCorreo.CONSULTAR, PromptsCorreo.consultar(pregunta, correos), 4_000, RespuestaConsulta.class)
        .map(r -> new Consulta(r.valor().respuesta(), r.valor().idsUsados(), consumo(modeloRedaccion, r)));
  }

  /**lo que pide una persona desde el panel: si el proveedor limita, se le avisa (IA_LIMITE)*/
  private <T> Optional<Resultado<T>> pedir(String modelo, String esfuerzo, String sistema, String usuario, long maxTokens, Class<T> clase) {
    try {
      return openai.pedir(modelo, esfuerzo, sistema, List.of(ClienteOpenAi.texto(usuario)), maxTokens, clase);
    } catch (ClienteOpenAi.LimiteProveedor limite) {
      throw new ReglaNegocioException("IA_LIMITE", "El proveedor de IA está limitando el uso. Inténtalo en unos minutos.");
    }
  }

  private static Consumo consumo(String modelo, Resultado<?> r) { return new Consumo(modelo, r.uso().entrada(), r.uso().salida()); }
}
