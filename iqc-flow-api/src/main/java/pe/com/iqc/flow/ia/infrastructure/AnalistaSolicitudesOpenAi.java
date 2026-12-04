package pe.com.iqc.flow.ia.infrastructure;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import pe.com.iqc.flow.cotizaciones.AnalistaIaSolicitudes;

/**
 *análisis de solicitudes de clientes con OpenAI, con las mismas instrucciones que el de Claude. Lee el PDF original (texto e imagen
 *de cada página, así entiende tablas y escaneos) con gpt-6-luna por defecto, el modelo más eficiente; si los escaneos se leen mal, se
 *cambia a gpt-6.1-terra en la configuración, sin tocar código. Si falla, el análisis sigue con las
 *reglas locales
 */
@Component
@ConditionalOnProperty(name = "iqc.ia.proveedor", havingValue = "openai", matchIfMissing = true)
class AnalistaSolicitudesOpenAi implements AnalistaIaSolicitudes {
  private final ClienteOpenAi openai;
  private final String modelo;
  private final String detallePdf;

  AnalistaSolicitudesOpenAi(ClienteOpenAi openai, @Value("${iqc.ia.openai.modelo-solicitudes:gpt-6-luna}") String modelo,
      @Value("${iqc.ia.openai.detalle-pdf:low}") String detallePdf) {
    this.openai = openai;
    this.modelo = modelo;
    this.detallePdf = detallePdf;
  }

  @Override
  public boolean disponible() { return openai.disponible(); }

  @Override
  public Optional<PropuestaIa> analizar(String texto, byte[] pdfOriginal) {
    List<Map<String, Object>> partes = new ArrayList<>();
    if (pdfOriginal != null) partes.add(ClienteOpenAi.pdf("solicitud.pdf", pdfOriginal, detallePdf));
    if (texto != null && !texto.isBlank()) partes.add(ClienteOpenAi.texto("<solicitud>\n" + texto + "\n</solicitud>"));
    partes.add(ClienteOpenAi.texto("Extrae los datos de esta solicitud para preparar la cotización."));
    try {
      return openai.pedir(modelo, "low", PromptsSolicitud.SISTEMA, partes, 8_000, PromptsSolicitud.Respuesta.class).map(r -> {
        var x = r.valor();
        return new PropuestaIa(x.resumen(), x.puntosClave(), x.informacionFaltante(), x.ruc(), x.razonSocial(), x.contactoNombre(), x.contactoCargo(),
            x.contactoCorreo(), x.contactoTelefono(), x.tipoServicio(), x.normas(), x.alcance(), x.numeroSedes(), x.sedesDetalle(),
            x.numeroTrabajadores(), x.plazo());
      });
    } catch (ClienteOpenAi.LimiteProveedor limite) {
      return Optional.empty(); // el análisis sigue con las reglas locales
    }
  }
}
