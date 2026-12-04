package pe.com.iqc.flow.ia.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**el pedido que se arma para la API Responses de OpenAI y cómo se lee lo que vuelve, contra un servidor local falso*/
class ClienteOpenAiTest {
  private final JsonMapper json = JsonMapper.builder().build();
  private final AtomicReference<String> recibido = new AtomicReference<>(), autorizacion = new AtomicReference<>();
  private HttpServer servidor;

  private ClienteOpenAi cliente(int estado, String respuesta) throws IOException {
    servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    servidor.createContext("/v1/responses", x -> {
      recibido.set(new String(x.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
      autorizacion.set(x.getRequestHeaders().getFirst("Authorization"));
      byte[] b = respuesta.getBytes(StandardCharsets.UTF_8);
      x.sendResponseHeaders(estado, b.length);
      x.getResponseBody().write(b);
      x.close();
    });
    servidor.start();
    return new ClienteOpenAi("sk-prueba", "http://127.0.0.1:" + servidor.getAddress().getPort() + "/v1/", json);
  }

  @AfterEach
  void apagar() { if (servidor != null) servidor.stop(0); }

  private static String completa(String texto) {
    return """
        {"status":"completed","output":[{"type":"reasoning"},{"type":"message","content":[{"type":"output_text","text":%s}]}],
         "usage":{"input_tokens":120,"output_tokens":15}}""".formatted(JsonMapper.builder().build().writeValueAsString(texto));
  }

  @Test
  void armaElPedidoConEsquemaEstrictoYLeeLaRespuesta() throws IOException {
    var c = cliente(200, completa("{\"tipo\":\"PAGO\"}"));
    var r = c.pedir("gpt-6-luna", "none", "Eres el asistente.", List.of(ClienteOpenAi.texto("Hola")), 100, RespuestasCorreo.RespuestaTipo.class);

    assertThat(r).isPresent();
    assertThat(r.get().valor().tipo()).isEqualTo("PAGO");
    assertThat(r.get().uso()).isEqualTo(new ClienteOpenAi.Uso(120, 15));
    assertThat(autorizacion.get()).isEqualTo("Bearer sk-prueba");
    JsonNode p = json.readTree(recibido.get());
    assertThat(p.path("model").asString()).isEqualTo("gpt-6-luna");
    assertThat(p.path("store").asBoolean(true)).as("OpenAI no guarda la conversación").isFalse();
    assertThat(p.path("reasoning").path("effort").asString()).isEqualTo("none");
    assertThat(p.path("max_output_tokens").asLong()).isEqualTo(100);
    assertThat(p.path("input").get(0).path("role").asString()).isEqualTo("system");
    JsonNode formato = p.path("text").path("format");
    assertThat(formato.path("type").asString()).isEqualTo("json_schema");
    assertThat(formato.path("strict").asBoolean()).isTrue();
    assertThat(formato.path("schema").path("additionalProperties").asBoolean(true)).isFalse();
    assertThat(formato.path("schema").path("required").get(0).asString()).isEqualTo("tipo");
  }

  @Test
  void elEsquemaCubreTextosYListasConSusDescripciones() {
    Map<String, Object> e = ClienteOpenAi.esquema(PromptsSolicitud.Respuesta.class);
    @SuppressWarnings("unchecked") var props = (Map<String, Map<String, Object>>) e.get("properties");
    assertThat(props.get("normas")).containsEntry("type", "array").containsEntry("items", Map.of("type", "string"));
    assertThat(props.get("ruc").get("description").toString()).contains("RUC");
    assertThat((List<?>) e.get("required")).hasSize(props.size());
  }

  @Test
  void unPdfVaEnLineaConSuPrefijo() {
    var parte = ClienteOpenAi.pdf("solicitud.pdf", new byte[] {'%', 'P', 'D', 'F'}, "low");
    assertThat(parte).containsEntry("type", "input_file").containsEntry("detail", "low");
    assertThat(parte.get("file_data").toString()).startsWith("data:application/pdf;base64,JVBERg");
  }

  @Test
  void unaNegativaUnaRespuestaCortadaOUnErrorDevuelvenVacio() throws IOException {
    var c = cliente(200, """
        {"status":"completed","output":[{"type":"message","content":[{"type":"refusal","refusal":"No"}]}],"usage":{}}""");
    assertThat(c.pedir("m", "none", "s", List.of(), 10, RespuestasCorreo.RespuestaTipo.class)).isEmpty();
    apagar();
    c = cliente(200, """
        {"status":"incomplete","incomplete_details":{"reason":"max_output_tokens"},"output":[]}""");
    assertThat(c.pedir("m", "none", "s", List.of(), 10, RespuestasCorreo.RespuestaTipo.class)).isEmpty();
    apagar();
    c = cliente(401, "{\"error\":{\"message\":\"bad key\"}}");
    assertThat(c.pedir("m", "none", "s", List.of(), 10, RespuestasCorreo.RespuestaTipo.class)).isEmpty();
  }

  @Test
  void elLimiteDelProveedorSeAvisa() throws IOException {
    var c = cliente(429, "{}");
    assertThatThrownBy(() -> c.pedir("m", "none", "s", List.of(), 10, RespuestasCorreo.RespuestaTipo.class)).isInstanceOf(ClienteOpenAi.LimiteProveedor.class);
  }

  @Test
  void sinClaveNoLlamaANadie() {
    var c = new ClienteOpenAi(" ", "http://127.0.0.1:9/v1", json);
    assertThat(c.disponible()).isFalse();
    assertThat(c.pedir("m", "none", "s", List.of(), 10, RespuestasCorreo.RespuestaTipo.class)).isEmpty();
  }
}
