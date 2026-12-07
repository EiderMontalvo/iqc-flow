package pe.com.iqc.flow.encuestas;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import pe.com.iqc.flow.PruebaIntegracion;
import pe.com.iqc.flow.correos.EnvioCorreo;
import pe.com.iqc.flow.identidad.domain.CodigosRol;

class EncuestasIT extends PruebaIntegracion {
  private static final int ANIO = LocalDate.now(ZoneId.of("America/Lima")).getYear();
  private static final String BUENA = """
      {"calificaciones": {"ATENCION": 5, "EQUIPO_AUDITOR": 4, "SATISFACCION": 5}, "recomendacion": 10, "comentario": "=1+1 Muy buen trato", "nombre": "Ana Ríos", "cargo": "Gerente"}""";
  private static final String MALA = """
      {"calificaciones": {"PLAZOS": 1, "SATISFACCION": 2}, "recomendacion": 3, "nombre": "Luis Paz"}""";

  @MockitoBean private EnvioCorreo correo;
  private MockHttpSession comercial;
  private MockHttpSession auditorias;

  @BeforeEach
  void preparar() throws Exception {
    when(correo.estados()).thenReturn(List.of(new EnvioCorreo.Estado("comercial", true, "comercial@iqcperu.net", "mail:587")));
    when(correo.enviar(any(), any())).thenReturn("<id@iqcperu.net>");
    crearUsuario("comercial@iqcperu.com", false, CodigosRol.COMERCIAL);
    crearUsuario("auditorias@iqcperu.com", false, CodigosRol.COORDINADOR_AUDITORIAS);
    comercial = iniciarSesion("comercial@iqcperu.com");
    auditorias = iniciarSesion("auditorias@iqcperu.com");
  }

  private String cliente(String nombre, String ruc) throws Exception {
    return JsonPath.read(enviar(post("/api/v1/clientes"), "{\"razonSocial\": \"%s\", \"tipoDocumento\": \"RUC\", \"numeroDocumento\": \"%s\"}".formatted(nombre, ruc), 201), "$.id");
  }

  private String crear(String cliente, String servicio, int esperado) throws Exception {
    return enviar(post("/api/v1/encuestas"), "{\"clienteId\": \"%s\", \"servicio\": \"%s\", \"anio\": %d}".formatted(cliente, servicio, ANIO), esperado);
  }

  private static String token(String encuesta) {
    String enlace = JsonPath.read(encuesta, "$.enlace");
    return enlace.substring(enlace.lastIndexOf('/') + 1);
  }

  /**como el portal: sin sesión ni token CSRF*/
  private int responder(String token, String cuerpo) throws Exception {
    return mvc.perform(post("/api/v1/publico/encuestas/{t}/respuesta", token).contentType(MediaType.APPLICATION_JSON).content(cuerpo)).andReturn().getResponse().getStatus();
  }

  @Test
  void cadaEmpresaRespondeUnaSolaVezPorServicioYAnio() throws Exception {
    String andina = cliente("Constructora Andina SAC", "20131312955");
    String encuesta = crear(andina, "VIGILANCIA", 201), token = token(encuesta), id = JsonPath.read(encuesta, "$.id");
    assertThat((String) JsonPath.read(encuesta, "$.enlace")).startsWith("https://consultas.iqcperu.com/encuesta/");
    crear(andina, "VIGILANCIA", 422);
    crear(andina, "RECERTIFICACION", 201);

    mvc.perform(get("/api/v1/publico/encuestas/{t}", token)).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("PENDIENTE"))
        .andExpect(jsonPath("$.empresa").value("Constructora Andina SAC")).andExpect(jsonPath("$.preguntas.length()").value(6));
    mvc.perform(get("/api/v1/publico/encuestas/{t}", "inventado")).andExpect(status().isNotFound());
    assertThat(responder(token, "{\"calificaciones\": {\"PLAZOS\": 5}, \"recomendacion\": 9, \"nombre\": \"Ana\"}")).as("falta la general").isEqualTo(422);
    assertThat(responder(token, BUENA.replace("\"ATENCION\": 5", "\"ATENCION\": 6"))).isEqualTo(400);

    // Dos personas a la vez: entra una sola
    try (var hilos = Executors.newFixedThreadPool(4)) {
      Callable<Integer> intento = () -> responder(token, BUENA);
      List<Integer> estados = hilos.invokeAll(List.of(intento, intento, intento, intento)).stream().map(f -> {
        try { return f.get(); } catch (Exception e) { throw new IllegalStateException(e); }
      }).toList();
      assertThat(estados).containsExactlyInAnyOrder(204, 422, 422, 422);
    }
    assertThat(responder(token, MALA)).isEqualTo(422);
    mvc.perform(get("/api/v1/publico/encuestas/{t}", token)).andExpect(jsonPath("$.estado").value("RESPONDIDA")).andExpect(jsonPath("$.respuesta").doesNotExist());

    // Ni anulándola ni creándola de nuevo se puede volver a responder, y la base tampoco deja cambiarla
    enviar(post("/api/v1/encuestas/" + id + "/anulacion"), "{\"motivo\": \"No me gustó\"}", 422);
    crear(andina, "VIGILANCIA", 422);
    assertThatThrownBy(() -> jdbc.update("UPDATE encuestas SET satisfaccion = 1 WHERE estado = 'RESPONDIDA'")).hasMessageContaining("ya fue respondida");
    assertThatThrownBy(() -> jdbc.update("DELETE FROM encuestas WHERE estado = 'RESPONDIDA'")).hasMessageContaining("ya fue respondida");
    assertThat(contarBitacora("ENCUESTA_RESPONDIDA", "EXITO")).isEqualTo(1);
    assertThat(jdbc.queryForObject("SELECT count(*) FROM tareas_seguimiento", Long.class)).as("una buena respuesta no crea tareas").isZero();
  }

  @Test
  void seEnviaConSuEnlaceVenceSeReenviaYSePuedeAnularSinResponder() throws Exception {
    String encuesta = crear(cliente("Constructora Andina SAC", "20131312955"), "CERTIFICACION", 201), token = token(encuesta), ruta = "/api/v1/encuestas/" + JsonPath.read(encuesta, "$.id");
    String propuesta = enviar(get(ruta + "/envio"), "", 200), enlace = JsonPath.read(encuesta, "$.enlace");
    assertThat((String) JsonPath.read(propuesta, "$.texto")).contains("Constructora Andina SAC", enlace, "una sola vez");
    enviar(post(ruta + "/envios"), "{\"cuenta\": \"comercial\", \"para\": \"ana@andina.pe\", \"asunto\": \"Su opinión\", \"texto\": \"Sin enlace\"}", 422);
    String envio = "{\"cuenta\": \"comercial\", \"para\": \"ana@andina.pe; luis@andina.pe\", \"asunto\": \"Su opinión\", \"texto\": \"Hola\\n%s\"}".formatted(enlace);
    enviar(post(ruta + "/envios"), envio, 200);
    var mensaje = ArgumentCaptor.forClass(EnvioCorreo.Mensaje.class);
    Mockito.verify(correo).enviar(Mockito.eq("comercial"), mensaje.capture());
    assertThat(mensaje.getValue().para()).isEqualTo("ana@andina.pe, luis@andina.pe");

    jdbc.update("UPDATE encuestas SET vence_en = CURRENT_DATE - 3");
    mvc.perform(get("/api/v1/publico/encuestas/{t}", token)).andExpect(jsonPath("$.estado").value("VENCIDA"));
    assertThat(responder(token, BUENA)).isEqualTo(422);
    enviar(post(ruta + "/envios"), envio, 200);
    mvc.perform(get("/api/v1/publico/encuestas/{t}", token)).andExpect(jsonPath("$.estado").value("PENDIENTE"));

    enviar(post(ruta + "/anulacion"), "{\"motivo\": \"Era otro servicio\"}", 200);
    mvc.perform(get("/api/v1/publico/encuestas/{t}", token)).andExpect(status().isNotFound());
    assertThat(responder(token, BUENA)).isEqualTo(404);
  }

  @Test
  void losResultadosSalenDeLasRespuestasYUnaBajaCreaLaTarea() throws Exception {
    String mala = crear(cliente("Textil del Sur SAC", "20100070970"), "VIGILANCIA", 201);
    responder(token(crear(cliente("Constructora Andina SAC", "20131312955"), "VIGILANCIA", 201)), BUENA);
    assertThat(responder(token(mala), MALA)).isEqualTo(204);
    crear(cliente("Minera Norte SAC", "20100047218"), "CERTIFICACION", 201);

    assertThat(jdbc.queryForObject("SELECT titulo FROM tareas_seguimiento", String.class)).isEqualTo("Atender la encuesta de Textil del Sur SAC");
    mvc.perform(get("/api/v1/encuestas/resultados").param("anio", "" + ANIO).session(comercial)).andExpect(status().isOk())
        .andExpect(jsonPath("$.encuestas").value(3)).andExpect(jsonPath("$.respondidas").value(2)).andExpect(jsonPath("$.satisfechos").value(50))
        .andExpect(jsonPath("$.recomendacionNeta").value(0)).andExpect(jsonPath("$.requierenAtencion").value(1))
        .andExpect(jsonPath("$.preguntas[5].promedio").value(3.5)).andExpect(jsonPath("$.preguntas[3].promedio").doesNotExist())
        .andExpect(jsonPath("$.distribucion[1]").value(1)).andExpect(jsonPath("$.porServicio.length()").value(1));
    mvc.perform(get("/api/v1/encuestas").param("situacion", "ATENCION").session(comercial)).andExpect(jsonPath("$.totalElementos").value(1))
        .andExpect(jsonPath("$.contenido[0].cliente.nombre").value("Textil del Sur SAC"));
    mvc.perform(get("/api/v1/encuestas").param("texto", "minera").session(comercial)).andExpect(jsonPath("$.totalElementos").value(1));
    // El equipo de auditorías no ve lo que el cliente opina de él
    mvc.perform(get("/api/v1/encuestas").session(auditorias)).andExpect(status().isForbidden());

    byte[] excel = mvc.perform(get("/api/v1/encuestas/excel").session(comercial)).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
    try (XSSFWorkbook libro = new XSSFWorkbook(new ByteArrayInputStream(excel))) {
      var hoja = libro.getSheet("Encuestas");
      assertThat(hoja.getLastRowNum()).isEqualTo(3);
      for (int i = 1; i <= 3; i++) {
        var comentario = hoja.getRow(i).getCell(17);
        if (comentario.getCellType() != CellType.BLANK) assertThat(comentario.getCellType()).isEqualTo(CellType.STRING);
      }
    }
  }

  private String enviar(MockHttpServletRequestBuilder solicitud, String cuerpo, int esperado) throws Exception {
    return mvc.perform(solicitud.session(comercial).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(cuerpo))
        .andExpect(status().is(esperado)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
  }
}
