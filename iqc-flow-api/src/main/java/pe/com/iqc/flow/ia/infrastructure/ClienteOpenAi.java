package pe.com.iqc.flow.ia.infrastructure;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;
import java.io.IOException;
import java.lang.reflect.ParameterizedType;
import java.lang.reflect.RecordComponent;
import java.lang.reflect.Type;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 *cliente de la API de OpenAI (Responses, POST /v1/responses) que comparten los adaptadores del módulo, con HTTP directo: no hace falta
 *otra librería. La clave va solo en el entorno del servicio (OPENAI_API_KEY), nunca en el código ni en un registro; sin ella,
 *disponible() es false y nadie llama a nadie. Salida estructurada estricta: el esquema JSON se arma desde el registro que se espera, y
 *los registros de este cliente nunca llevan el contenido enviado ni la clave
 */
@Component
@ConditionalOnProperty(name = "iqc.ia.proveedor", havingValue = "openai", matchIfMissing = true)
class ClienteOpenAi {
  private static final Logger log = LoggerFactory.getLogger(ClienteOpenAi.class);

  /**cuánto se gastó: tokens de entrada y de salida (la salida incluye el razonamiento)*/
  record Uso(long entrada, long salida) {
  }

  record Resultado<T>(T valor, Uso uso) {
  }

  /**el proveedor limitó el uso (429): cada adaptador decide si lo convierte en un aviso o lo ignora*/
  static final class LimiteProveedor extends RuntimeException {
    LimiteProveedor() { super("límite del proveedor de IA"); }
  }

  private final String clave;
  private final URI url;
  private final JsonMapper json;
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();

  ClienteOpenAi(@Value("${OPENAI_API_KEY:}") String clave, @Value("${iqc.ia.openai.url:https://api.openai.com/v1}") String url, JsonMapper json) {
    this.clave = clave == null ? "" : clave.trim();
    this.url = URI.create(url.replaceAll("/+$", "") + "/responses");
    this.json = json;
  }

  boolean disponible() { return !clave.isEmpty(); }

  /**una parte de texto del mensaje del usuario*/
  static Map<String, Object> texto(String t) { return Map.of("type", "input_text", "text", t); }

  /**un PDF en línea (base64 con su prefijo data:); detail low gasta menos en las imágenes de las páginas*/
  static Map<String, Object> pdf(String nombre, byte[] contenido, String detalle) {
    return Map.of("type", "input_file", "filename", nombre, "detail", detalle,
        "file_data", "data:application/pdf;base64," + java.util.Base64.getEncoder().encodeToString(contenido));
  }

  /**
   *pide una respuesta estructurada como `clase` (un record de textos y listas de textos). esfuerzo: none, low, medium… (reasoning.effort).
   *Vacío si el proveedor falló, se negó o cortó la respuesta; LimiteProveedor si respondió 429
   */
  <T> Optional<Resultado<T>> pedir(String modelo, String esfuerzo, String sistema, List<Map<String, Object>> partes, long maxTokens, Class<T> clase) {
    if (!disponible()) return Optional.empty();
    Map<String, Object> cuerpo = new LinkedHashMap<>();
    cuerpo.put("model", modelo);
    cuerpo.put("input", List.of(Map.of("role", "system", "content", sistema), Map.of("role", "user", "content", partes)));
    cuerpo.put("reasoning", Map.of("effort", esfuerzo));
    cuerpo.put("max_output_tokens", maxTokens);
    cuerpo.put("store", false); // que OpenAI no guarde la conversación: son correos y solicitudes de terceros
    cuerpo.put("text", Map.of("format", Map.of("type", "json_schema", "name", clase.getSimpleName(), "strict", true, "schema", esquema(clase))));
    HttpResponse<String> r;
    try {
      HttpRequest pedido = HttpRequest.newBuilder(url).timeout(Duration.ofSeconds(120)).header("Authorization", "Bearer " + clave)
          .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(cuerpo))).build();
      r = enviar(pedido);
    } catch (IOException e) {
      log.warn("No se pudo contactar con la API de OpenAI ({})", e.getClass().getSimpleName());
      return Optional.empty();
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return Optional.empty();
    }
    if (r.statusCode() == 429) throw new LimiteProveedor();
    if (r.statusCode() / 100 != 2) {
      log.warn("La API de OpenAI respondió {} con el modelo {}", r.statusCode(), modelo);
      return Optional.empty();
    }
    JsonNode raiz = json.readTree(r.body());
    if (!"completed".equals(raiz.path("status").asString(""))) {
      log.warn("El modelo {} no terminó la respuesta ({})", modelo, raiz.path("incomplete_details").path("reason").asString("sin motivo"));
      return Optional.empty();
    }
    Uso uso = new Uso(raiz.path("usage").path("input_tokens").asLong(0), raiz.path("usage").path("output_tokens").asLong(0));
    for (JsonNode item : raiz.path("output")) {
      if (!"message".equals(item.path("type").asString(""))) continue;
      for (JsonNode parte : item.path("content")) {
        String tipo = parte.path("type").asString("");
        if ("refusal".equals(tipo)) {
          log.warn("El modelo {} no atendió la consulta (refusal)", modelo);
          return Optional.empty();
        }
        if ("output_text".equals(tipo)) return Optional.of(new Resultado<>(json.readValue(parte.path("text").asString(""), clase), uso));
      }
    }
    return Optional.empty();
  }

  /**un reintento ante 500, 502, 503 o 504 (sobrecarga pasajera del proveedor)*/
  private HttpResponse<String> enviar(HttpRequest pedido) throws IOException, InterruptedException {
    HttpResponse<String> r = http.send(pedido, HttpResponse.BodyHandlers.ofString());
    if (r.statusCode() >= 500) {
      Thread.sleep(1_500);
      r = http.send(pedido, HttpResponse.BodyHandlers.ofString());
    }
    return r;
  }

  /**
   *esquema JSON estricto de un record cuyos componentes son String o List&lt;String&gt;: todos obligatorios y sin propiedades extra (lo
   *que exige el modo strict). Las descripciones salen de @JsonPropertyDescription
   */
  static Map<String, Object> esquema(Class<?> clase) {
    if (!clase.isRecord()) throw new IllegalArgumentException(clase + " no es un record");
    Map<String, Object> propiedades = new LinkedHashMap<>();
    List<String> obligatorias = new ArrayList<>();
    for (RecordComponent c : clase.getRecordComponents()) {
      Map<String, Object> p = new LinkedHashMap<>();
      if (c.getType() == String.class) {
        p.put("type", "string");
      } else if (c.getType() == List.class && c.getGenericType() instanceof ParameterizedType t && esTexto(t.getActualTypeArguments()[0])) {
        p.put("type", "array");
        p.put("items", Map.of("type", "string"));
      } else {
        throw new IllegalArgumentException("Tipo no admitido en " + clase.getSimpleName() + "." + c.getName());
      }
      JsonPropertyDescription d = c.getAccessor().getAnnotation(JsonPropertyDescription.class);
      if (d == null) {
        try { d = clase.getDeclaredField(c.getName()).getAnnotation(JsonPropertyDescription.class); } catch (NoSuchFieldException ignorado) { /* sin campo */ }
      }
      if (d != null) p.put("description", d.value());
      propiedades.put(c.getName(), p);
      obligatorias.add(c.getName());
    }
    return Map.of("type", "object", "properties", propiedades, "required", obligatorias, "additionalProperties", false);
  }

  private static boolean esTexto(Type t) { return t == String.class; }
}
