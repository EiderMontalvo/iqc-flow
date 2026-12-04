package pe.com.iqc.flow.buzones.infrastructure;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import pe.com.iqc.flow.buzones.BuzonesCorporativos;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 *buzones en el cPanel que aloja el dominio (BanaHosting), con su API UAPI: Email/add_pop y Email/delete_pop. Autenticación
 *con token («Authorization: cpanel usuario:token»); la contraseña viaja en el cuerpo (POST), nunca en la URL
 */
@Component
class BuzonesCpanel implements BuzonesCorporativos {
  private static final Logger log = LoggerFactory.getLogger(BuzonesCpanel.class);
  private final PropiedadesBuzones propiedades;
  private final JsonMapper json;
  private final HttpClient http;

  BuzonesCpanel(PropiedadesBuzones propiedades, JsonMapper json) {
    this.propiedades = propiedades;
    this.json = json;
    this.http = HttpClient.newBuilder().connectTimeout(propiedades.tiempoMaximo()).build();
  }
  
  @Override
  public boolean disponible() { return propiedades.configurado(); }

  @Override
  public String dominio() { return propiedades.dominio(); }

  @Override
  public void crear(String parteLocal, String contrasena) {
    Map<String, String> datos = new LinkedHashMap<>();
    datos.put("email", parteLocal);
    datos.put("domain", propiedades.dominio());
    datos.put("password", contrasena);
    datos.put("quota", String.valueOf(propiedades.cuotaMb()));
    llamar("Email/add_pop", datos, "No se pudo crear el correo " + parteLocal + "@" + propiedades.dominio());
  }

  @Override
  public void eliminar(String parteLocal) {
    llamar("Email/delete_pop", Map.of("email", parteLocal, "domain", propiedades.dominio()),
        "No se pudo borrar el correo " + parteLocal + "@" + propiedades.dominio());
  }

  private void llamar(String funcion, Map<String, String> datos, String contexto) {
    if (!disponible()) throw new ReglaNegocioException("BUZONES_NO_CONFIGURADOS", "La creación de correos no está configurada en el servidor.");
    String cuerpo = datos.entrySet().stream()
        .map(e -> URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8) + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8))
        .collect(Collectors.joining("&"));
    HttpRequest pedido = HttpRequest.newBuilder(URI.create(propiedades.url().replaceAll("/+$", "") + "/execute/" + funcion))
        .timeout(propiedades.tiempoMaximo())
        .header("Authorization", propiedades.autorizacion())
        .header("Content-Type", "application/x-www-form-urlencoded")
        .POST(HttpRequest.BodyPublishers.ofString(cuerpo)).build();
    HttpResponse<String> respuesta;
    try {
      respuesta = http.send(pedido, HttpResponse.BodyHandlers.ofString());
    } catch (IOException e) {
      log.warn("{}: sin respuesta del cPanel ({})", contexto, e.getMessage());
      throw new ReglaNegocioException("BUZONES_SIN_CONEXION", contexto + ": el servidor de correo no respondió. Intenta de nuevo.");
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new ReglaNegocioException("BUZONES_INTERRUMPIDO", contexto + ".");
    }
    if (respuesta.statusCode() == 401 || respuesta.statusCode() == 403) {
      log.warn("{}: el cPanel rechazó el token (HTTP {})", contexto, respuesta.statusCode());
      throw new ReglaNegocioException("BUZONES_SIN_PERMISO", contexto + ": el servidor de correo rechazó las credenciales configuradas.");
    }
    JsonNode r;
    try {
      r = json.readTree(respuesta.body());
    } catch (RuntimeException e) {
      log.warn("{}: respuesta no reconocida del cPanel (HTTP {})", contexto, respuesta.statusCode());
      throw new ReglaNegocioException("BUZONES_RESPUESTA", contexto + ": respuesta inesperada del servidor de correo.");
    }
    if (r.path("status").asInt(0) != 1) {
      String errores = r.path("errors").isArray() && !r.path("errors").isEmpty()
          ? r.path("errors").valueStream().map(JsonNode::asString).collect(Collectors.joining(" ")) : "error desconocido";
      throw new ReglaNegocioException("BUZONES_RECHAZADO", contexto + ": " + errores);
    }
  }
}
