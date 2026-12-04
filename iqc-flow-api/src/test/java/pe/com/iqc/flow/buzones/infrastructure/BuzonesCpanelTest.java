package pe.com.iqc.flow.buzones.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import pe.com.iqc.flow.buzones.BuzonesCorporativos;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import tools.jackson.databind.json.JsonMapper;

/**llamadas a la API UAPI de cPanel contra un servidor HTTP falso (sin red ni cuenta real)*/
class BuzonesCpanelTest {
  private HttpServer servidor;
  private final AtomicReference<String> ruta = new AtomicReference<>(), autorizacion = new AtomicReference<>(), cuerpo = new AtomicReference<>();

  private BuzonesCpanel cpanel(String respuesta, int estado) throws Exception {
    servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    servidor.createContext("/", ex -> {
      ruta.set(ex.getRequestURI().toString());
      autorizacion.set(ex.getRequestHeaders().getFirst("Authorization"));
      cuerpo.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
      byte[] r = respuesta.getBytes(StandardCharsets.UTF_8);
      ex.sendResponseHeaders(estado, r.length);
      ex.getResponseBody().write(r);
      ex.close();
    });
    servidor.start();
    String url = "http://127.0.0.1:" + servidor.getAddress().getPort() + "/";
    return new BuzonesCpanel(new PropiedadesBuzones(url, "iqcnet", "TOKEN123", "iqcperu.net", 512, Duration.ofSeconds(5), null), JsonMapper.builder().build());
  }

  @AfterEach
  void apagar() { if (servidor != null) servidor.stop(0); }

  @Test
  void creaElBuzonConTokenYLaClaveEnElCuerpo() throws Exception {
    cpanel("{\"status\":1,\"errors\":null,\"data\":\"ana.rios+iqcperu.net\"}", 200).crear("ana.rios", "Clave#Segura2026");
    assertThat(ruta.get()).isEqualTo("/execute/Email/add_pop");
    assertThat(autorizacion.get()).isEqualTo("cpanel iqcnet:TOKEN123");
    assertThat(cuerpo.get()).contains("email=ana.rios", "domain=iqcperu.net", "quota=512", "password=Clave%23Segura2026");
  }

  @Test
  void elRechazoDelCpanelLlegaConSuMotivo() throws Exception {
    BuzonesCpanel c = cpanel("{\"status\":0,\"errors\":[\"The account ana.rios@iqcperu.net already exists!\"]}", 200);
    assertThatThrownBy(() -> c.crear("ana.rios", "Clave#Segura2026")).isInstanceOf(ReglaNegocioException.class)
        .hasMessageContaining("already exists");
  }

  @Test
  void unTokenInvalidoSeExplicaSinMostrarlo() throws Exception {
    BuzonesCpanel c = cpanel("Access denied", 401);
    assertThatThrownBy(() -> c.eliminar("ana.rios")).isInstanceOf(ReglaNegocioException.class)
        .hasMessageContaining("rechazó las credenciales").hasMessageNotContaining("TOKEN123");
  }

  @Test
  void sinCredencialesNoSeOfreceNiLlama() {
    BuzonesCpanel c = new BuzonesCpanel(new PropiedadesBuzones(null, null, null, "iqcperu.net", 1024, Duration.ofSeconds(5), null), JsonMapper.builder().build());
    assertThat(c.disponible()).isFalse();
    assertThatThrownBy(() -> c.crear("ana", "x")).isInstanceOf(ReglaNegocioException.class);
  }

  @Test
  void laContrasenaGeneradaEsFuerteYLaParteLocalSeValida() {
    String clave = BuzonesCorporativos.contrasenaSegura();
    assertThat(clave).hasSize(18).containsPattern("[A-Z]").containsPattern("[a-z]").containsPattern("[0-9]").containsPattern("[#$%&*+=?@-]");
    assertThat(BuzonesCorporativos.PARTE_LOCAL.matcher("ana.rios").matches()).isTrue();
    assertThat(BuzonesCorporativos.PARTE_LOCAL.matcher(".ana").matches()).isFalse();
    assertThat(BuzonesCorporativos.PARTE_LOCAL.matcher("ana rios").matches()).isFalse();
  }

  @Test
  void sinTokenUsaLaContrasenaDeLaCuentaCpanel() {
    var conClave = new PropiedadesBuzones("https://cpanel.ejemplo:2083", "iqcnet", null, "iqcperu.net", 512, Duration.ofSeconds(5), "secreta");
    org.assertj.core.api.Assertions.assertThat(conClave.configurado()).isTrue();
    org.assertj.core.api.Assertions.assertThat(conClave.autorizacion()).isEqualTo("Basic " + java.util.Base64.getEncoder().encodeToString("iqcnet:secreta".getBytes()));
    org.assertj.core.api.Assertions.assertThat(conClave.toString()).doesNotContain("secreta");
    var conToken = new PropiedadesBuzones("https://cpanel.ejemplo:2083", "iqcnet", "TOKEN123", "iqcperu.net", 512, Duration.ofSeconds(5), "secreta");
    org.assertj.core.api.Assertions.assertThat(conToken.autorizacion()).isEqualTo("cpanel iqcnet:TOKEN123");
  }
}
