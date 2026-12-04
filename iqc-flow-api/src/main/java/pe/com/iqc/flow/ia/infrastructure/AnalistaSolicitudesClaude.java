package pe.com.iqc.flow.ia.infrastructure;

import com.anthropic.errors.AnthropicException;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.models.beta.messages.BetaBase64PdfSource;
import com.anthropic.models.beta.messages.BetaContentBlockParam;
import com.anthropic.models.beta.messages.BetaStopReason;
import com.anthropic.models.beta.messages.MessageCreateParams;
import com.anthropic.models.beta.messages.StructuredMessage;
import com.anthropic.models.beta.messages.StructuredMessageCreateParams;
import com.anthropic.models.beta.messages.StructuredTextBlock;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import pe.com.iqc.flow.cotizaciones.AnalistaIaSolicitudes;

/**
 *análisis de solicitudes de clientes con Claude (API de Anthropic, SDK oficial). Salida estructurada: el modelo
 *devuelve exactamente los campos del registro. Sin clave (ver ClienteClaude), disponible() es false y no se llama a nadie. Con «fallbacks» en modo default, si el modelo se niega por un
 *clasificador de seguridad, la API reintenta con otro modelo; si aun así se niega, se devuelve vacío
 */
@Component
@ConditionalOnProperty(name = "iqc.ia.proveedor", havingValue = "claude")
class AnalistaSolicitudesClaude implements AnalistaIaSolicitudes {
  private static final Logger log = LoggerFactory.getLogger(AnalistaSolicitudesClaude.class);

  private final ClienteClaude claude;
  private final String modelo;

  AnalistaSolicitudesClaude(ClienteClaude claude, @Value("${iqc.ia.modelo:claude-opus-5-5}") String modelo) {
    this.claude = claude;
    this.modelo = modelo;
  }

  @Override
  public boolean disponible() { return claude.disponible(); }

  @Override
  public Optional<PropuestaIa> analizar(String texto, byte[] pdfOriginal) {
    if (!disponible()) return Optional.empty();
    List<BetaContentBlockParam> bloques = new ArrayList<>();
    if (pdfOriginal != null) {
      bloques.add(BetaContentBlockParam.ofDocument(BetaBase64PdfSource.builder().data(Base64.getEncoder().encodeToString(pdfOriginal)).build()));
    }
    if (texto != null && !texto.isBlank()) bloques.add(BetaContentBlockParam.ofText("<solicitud>\n" + texto + "\n</solicitud>"));
    bloques.add(BetaContentBlockParam.ofText("Extrae los datos de esta solicitud para preparar la cotización."));
    StructuredMessageCreateParams<PromptsSolicitud.Respuesta> params = MessageCreateParams.builder()
        .model(modelo)
        .maxTokens(16000L)
        .outputConfig(PromptsSolicitud.Respuesta.class)
        // Si un clasificador de seguridad rechaza la solicitud, la API reintenta con el modelo que corresponda
        .addBeta("server-side-fallback-2026-07-01")
        .fallbacksDefault()
        .system(PromptsSolicitud.SISTEMA)
        .addUserMessageOfContentBlockParams(bloques)
        .build();
    try {
      StructuredMessage<PromptsSolicitud.Respuesta> r = claude.cliente().beta().messages().create(params);
      if (r.stopReason().map(BetaStopReason.REFUSAL::equals).orElse(false)) {
        log.warn("El modelo no analizó la solicitud (refusal)");
        return Optional.empty();
      }
      return r.content().stream().flatMap(b -> b.text().stream()).map(StructuredTextBlock::text).findFirst()
          .map(x -> new PropuestaIa(x.resumen(), x.puntosClave(), x.informacionFaltante(), x.ruc(), x.razonSocial(), x.contactoNombre(),
              x.contactoCargo(), x.contactoCorreo(), x.contactoTelefono(), x.tipoServicio(), x.normas(), x.alcance(), x.numeroSedes(),
              x.sedesDetalle(), x.numeroTrabajadores(), x.plazo()));
    } catch (AnthropicServiceException e) {
      // Error de la API (clave inválida, límite de uso, sobrecarga…): el análisis sigue con las reglas locales
      log.warn("La API de Claude respondió {} al analizar una solicitud: {}", e.statusCode(), e.getMessage());
      return Optional.empty();
    } catch (AnthropicException e) {
      log.warn("No se pudo contactar con la API de Claude: {}", e.getMessage());
      return Optional.empty();
    }
  }
}
