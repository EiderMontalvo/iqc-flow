package pe.com.iqc.flow.encuestas.infrastructure;

import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * iqc.encuestas: días para responder y dónde se abren los enlaces que recibe el cliente.
 * <ul>
 *   <li>{@code url-portal}: solo en entornos de prueba, un portal único para todos los países.</li>
 *   <li>{@code portales}: portal propio de las encuestas por país (p. ej. {@code PE: https://satisfaccion.iqcperu.com}).
 *       Sirve el mismo portal de consultas con otro nombre; el país que no figura usa el portal de consulta de su marca.
 *       Los enlaces ya enviados no cambian: el portal de consulta sigue abriendo /encuesta/&lt;token&gt;.</li>
 * </ul>
 */
@ConfigurationProperties("iqc.encuestas")
public record PropiedadesEncuestas(@DefaultValue("45") int diasParaResponder, @DefaultValue("") String urlPortal, Map<String, String> portales) {

  public PropiedadesEncuestas {
    portales = portales == null ? Map.of() : Map.copyOf(portales);
  }

  /** El portal donde se abre la encuesta de un cliente del país dado, o vacío si se usa el de consulta de su marca */
  public String portalDe(String codigoPais) {
    if (!urlPortal.isBlank()) return urlPortal;
    String propio = codigoPais == null ? null : portales.get(codigoPais);
    return propio == null ? "" : propio.trim();
  }
}
