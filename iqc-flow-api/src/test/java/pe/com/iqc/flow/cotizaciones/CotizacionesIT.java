package pe.com.iqc.flow.cotizaciones;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.zip.ZipInputStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import pe.com.iqc.flow.PruebaIntegracion;
import pe.com.iqc.flow.cotizaciones.infrastructure.DetectorCotizacionesSinRespuesta;
import pe.com.iqc.flow.identidad.domain.CodigosRol;

/**cotización: borrador con número correlativo e IGV, envío, alerta sin respuesta, respuesta del cliente y permisos*/
class CotizacionesIT extends PruebaIntegracion {
  @Autowired private DetectorCotizacionesSinRespuesta detector;
  private MockHttpSession comercial;
  private MockHttpSession operaciones;
  private String clienteId;

  @BeforeEach
  void preparar() throws Exception {
    crearUsuario("comercial@iqcperu.com", false, CodigosRol.COMERCIAL);
    crearUsuario("operaciones@iqcperu.com", false, CodigosRol.COORDINADOR_AUDITORIAS);
    comercial = iniciarSesion("comercial@iqcperu.com");
    operaciones = iniciarSesion("operaciones@iqcperu.com");
    clienteId = JsonPath.read(enviar(post("/api/v1/clientes"), comercial,
        "{\"razonSocial\": \"Constructora Andina SAC\", \"tipoDocumento\": \"RUC\", \"numeroDocumento\": \"20131312955\"}", 201), "$.id");
  }

  private String cuerpo(String monto1, Long version) {
    return """
        {"clienteId": "%s", "tipoServicio": "CERTIFICACION_INICIAL", "alcance": "Diseño y construcción de obras civiles",
         "numeroSedes": 2, "tarifaDia": 1200, "validezDias": 30, "condicionesPago": "50 %% al firmar, 50 %% antes de la etapa 2",
         "items": [
           {"normaCodigo": "ISO_9001", "edicion": "2015", "descripcion": "Certificación ISO 9001:2015", "diasAuditor": 4.5, "monto": %s},
           {"normaCodigo": "ISO_14001", "edicion": "2015", "descripcion": "Certificación ISO 14001:2015", "diasAuditor": 3, "monto": 3600}
         ]%s}""".formatted(clienteId, monto1, version == null ? "" : ", \"version\": " + version);
  }

  @Test
  void flujoCompletoDeUnaCotizacion() throws Exception {
    // Borrador numerado, con el IGV de Perú (18 %) y los días auditor sumados
    String creada = enviar(post("/api/v1/cotizaciones"), comercial, cuerpo("5400", null), 201);
    String id = JsonPath.read(creada, "$.id");
    int anio = LocalDate.now().getYear();
    assertThat((String) JsonPath.read(creada, "$.numero")).isEqualTo("COT-" + anio + "-0001");
    assertThat(JsonPath.<Double>read(creada, "$.subtotal")).isEqualTo(9000.0);
    assertThat(JsonPath.<Double>read(creada, "$.impuesto")).isEqualTo(1620.0);
    assertThat(JsonPath.<Double>read(creada, "$.total")).isEqualTo(10620.0);
    assertThat(JsonPath.<Double>read(creada, "$.diasAuditorTotal")).isEqualTo(7.5);
    assertThat((String) JsonPath.read(creada, "$.moneda")).isEqualTo("PEN");

    // La segunda lleva el número siguiente
    String otra = enviar(post("/api/v1/cotizaciones"), comercial, cuerpo("1000", null), 201);
    assertThat((String) JsonPath.read(otra, "$.numero")).isEqualTo("COT-" + anio + "-0002");

    // Se edita en borrador; Operaciones no puede crear ni editar
    String editada = enviar(put("/api/v1/cotizaciones/" + id), comercial, cuerpo("6000", 0L), 200);
    assertThat(JsonPath.<Double>read(editada, "$.total")).isEqualTo(11328.0);
    enviar(post("/api/v1/cotizaciones"), operaciones, cuerpo("1", null), 403);

    // Enviada hace 10 días: no se edita y el detector crea una sola tarea de seguimiento
    String hace10 = LocalDate.now().minusDays(10).toString();
    enviar(post("/api/v1/cotizaciones/" + id + "/envio"), comercial,
        "{\"fecha\": \"" + hace10 + "\", \"destinatarios\": \"gerencia@andina.pe\", \"version\": 1}", 200);
    enviar(put("/api/v1/cotizaciones/" + id), comercial, cuerpo("7000", 2L), 422);
    assertThat(detector.revisar()).isEqualTo(1);
    assertThat(detector.revisar()).isZero();
    assertThat(jdbc.queryForObject("SELECT count(*) FROM tareas_seguimiento WHERE sujeto_tipo = 'COTIZACION' AND estado = 'PENDIENTE'", Long.class)).isEqualTo(1);
    mvc.perform(get("/api/v1/cotizaciones/resumen").session(comercial))
        .andExpect(jsonPath("$.enviadas").value(1)).andExpect(jsonPath("$.enviadasSinRespuesta").value(1)).andExpect(jsonPath("$.borradores").value(1));

    // Rechazo sin motivo: no; aceptación: cierra la tarea automática y cuenta en la conversión
    enviar(post("/api/v1/cotizaciones/" + id + "/respuesta"), comercial,
        "{\"aceptada\": false, \"fecha\": \"" + LocalDate.now() + "\", \"version\": 3}", 422);
    enviar(post("/api/v1/cotizaciones/" + id + "/respuesta"), comercial,
        "{\"aceptada\": true, \"fecha\": \"" + LocalDate.now() + "\", \"version\": 3}", 200);
    // El recordatorio cumplió su objetivo: se completa solo (ADR-052), no se cancela
    assertThat(jdbc.queryForObject("SELECT count(*) FROM tareas_seguimiento WHERE sujeto_tipo = 'COTIZACION' AND estado = 'COMPLETADA'", Long.class)).isEqualTo(1);
    mvc.perform(get("/api/v1/cotizaciones/resumen").session(operaciones)).andExpect(status().isForbidden());
    mvc.perform(get("/api/v1/cotizaciones/resumen").session(comercial))
        .andExpect(jsonPath("$.aceptadasMes").value(1)).andExpect(jsonPath("$.conversion12Meses").value(100));
    // Búsqueda por razón social y por número
    mvc.perform(get("/api/v1/cotizaciones").param("texto", "andina").session(comercial)).andExpect(jsonPath("$.totalElementos").value(2));
    mvc.perform(get("/api/v1/cotizaciones").param("texto", "0002").session(comercial)).andExpect(jsonPath("$.totalElementos").value(1));
    assertThat(contarBitacora("COTIZACION_ACEPTADA", "EXITO")).isEqualTo(1);
  }

  private static final byte[] PDF = "%PDF-1.4 solicitud".getBytes(StandardCharsets.ISO_8859_1);

  private String subir(String ruta, MockHttpSession sesion, int esperado, String tipo, String nombre, byte[] contenido) throws Exception {
    return mvc.perform(multipart(ruta).file(new MockMultipartFile("archivo", nombre, "application/x-cualquiera", contenido)).param("tipo", tipo).session(sesion).with(csrf()))
        .andExpect(status().is(esperado)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
  }

  @Test
  void laSolicitudDelClienteQuedaComoEvidenciaAlCrearYSinElArchivoNoSeCrea() throws Exception {
    var datos = new MockMultipartFile("datos", "", "application/json", cuerpo("5400", null).getBytes(StandardCharsets.UTF_8));
    String creada = mvc.perform(multipart("/api/v1/cotizaciones").file(datos).file(new MockMultipartFile("archivo", "Solicitud ñ.pdf", "application/pdf", PDF)).param("texto", "Buen día, deseamos cotizar")
        .session(comercial).with(csrf())).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    String id = JsonPath.read(creada, "$.id"), ruta = "/api/v1/cotizaciones/" + id + "/evidencias";
    String lista = enviar(get(ruta), comercial, "", 200);
    assertThat((List<?>) JsonPath.read(lista, "$.evidencias[*].tipo")).isEqualTo(List.of("SOLICITUD", "SOLICITUD"));
    assertThat((List<?>) JsonPath.read(lista, "$.evidencias[*].tipoContenido")).isEqualTo(List.of("application/pdf", "text/plain"));
    assertThat((List<?>) JsonPath.read(lista, "$.faltantes")).isEmpty();

    // Un borrador no se copia (se edita); la corrección de la enviada responde a la misma solicitud
    enviar(post("/api/v1/cotizaciones/" + id + "/duplicado"), comercial, "", 422);
    enviar(post("/api/v1/cotizaciones/" + id + "/envio"), comercial, "{\"fecha\": \"" + LocalDate.now() + "\", \"version\": 0}", 200);
    String copia = JsonPath.read(enviar(post("/api/v1/cotizaciones/" + id + "/correccion"), comercial, "{\"version\": 1}", 201), "$.id");
    assertThat((List<?>) JsonPath.read(enviar(get("/api/v1/cotizaciones/" + copia + "/evidencias"), comercial, "", 200), "$.evidencias")).hasSize(2);

    mvc.perform(multipart("/api/v1/cotizaciones").file(datos).file(new MockMultipartFile("archivo", "programa.pdf", "application/pdf", new byte[] {'M', 'Z', 0, 1})).session(comercial).with(csrf()))
        .andExpect(status().isUnprocessableContent());
    assertThat(jdbc.queryForObject("SELECT count(*) FROM cotizaciones", Long.class)).isEqualTo(2);
  }

  @Test
  void corregirUnaEnviadaLaReemplazaYCotizarDeNuevoSoloParteDeUnaCerrada() throws Exception {
    int anio = LocalDate.now().getYear();
    String id = JsonPath.read(enviar(post("/api/v1/cotizaciones"), comercial, cuerpo("5400", null), 201), "$.id"), base = "/api/v1/cotizaciones/" + id;
    // Un borrador se edita: ni se corrige ni se copia
    enviar(post(base + "/correccion"), comercial, "{\"version\": 0}", 422);
    // Enviada hace 10 días, con su recordatorio de seguimiento
    enviar(post(base + "/envio"), comercial, "{\"fecha\": \"" + LocalDate.now().minusDays(10) + "\", \"destinatarios\": \"gerencia@andina.pe\", \"version\": 0}", 200);
    assertThat(detector.revisar()).isEqualTo(1);
    enviar(post(base + "/duplicado"), comercial, "", 422);
    // Con una versión vieja no se reemplaza (otra persona la cambió)
    enviar(post(base + "/correccion"), comercial, "{\"version\": 0}", 409);

    // Corregir: borrador con los mismos montos y la original anulada como reemplazada, sin recordatorio ni «sin respuesta»
    String corregida = enviar(post(base + "/correccion"), comercial, "{\"version\": 2}", 201);
    assertThat((String) JsonPath.read(corregida, "$.numero")).isEqualTo("COT-" + anio + "-0002");
    assertThat((String) JsonPath.read(corregida, "$.estado")).isEqualTo("BORRADOR");
    assertThat(JsonPath.<Double>read(corregida, "$.total")).isEqualTo(10620.0);
    String original = enviar(get(base), comercial, "", 200);
    assertThat((String) JsonPath.read(original, "$.estado")).isEqualTo("ANULADA");
    assertThat((String) JsonPath.read(original, "$.motivoRespuesta")).isEqualTo("Reemplazada por COT-" + anio + "-0002");
    assertThat(jdbc.queryForObject("SELECT count(*) FROM tareas_seguimiento WHERE sujeto_tipo = 'COTIZACION' AND estado = 'CANCELADA'", Long.class)).isEqualTo(1);
    mvc.perform(get("/api/v1/cotizaciones/resumen").session(comercial))
        .andExpect(jsonPath("$.enviadasSinRespuesta").value(0)).andExpect(jsonPath("$.borradores").value(1));
    assertThat(contarBitacora("COTIZACION_CORREGIDA", "EXITO")).isEqualTo(1);
    // Ya anulada no se vuelve a corregir; sí se cotiza de nuevo, sin tocarla
    enviar(post(base + "/correccion"), comercial, "{\"version\": 3}", 422);
    String nueva = enviar(post(base + "/duplicado"), comercial, "", 201);
    assertThat((String) JsonPath.read(nueva, "$.numero")).isEqualTo("COT-" + anio + "-0003");
    assertThat((String) JsonPath.read(enviar(get(base), comercial, "", 200), "$.estado")).isEqualTo("ANULADA");
    // Operaciones no corrige
    enviar(post("/api/v1/cotizaciones/" + JsonPath.read(corregida, "$.id") + "/correccion"), operaciones, "{\"version\": 0}", 403);
  }

  @Test
  void lasEvidenciasSeAgreganEnCualquierEstadoAvisanDeLoQueFaltaYNoSeBorran() throws Exception {
    String id = JsonPath.read(enviar(post("/api/v1/cotizaciones"), comercial, cuerpo("5400", null), 201), "$.id"), base = "/api/v1/cotizaciones/" + id, ruta = base + "/evidencias", hoy = LocalDate.now().toString();
    assertThat((List<?>) JsonPath.read(enviar(get(ruta), comercial, "", 200), "$.faltantes")).isEqualTo(List.of("SOLICITUD"));
    mvc.perform(get(ruta + "/zip").session(comercial)).andExpect(status().isUnprocessableContent());
    enviar(post(base + "/envio"), comercial, "{\"fecha\": \"" + hoy + "\", \"version\": 0}", 200);
    enviar(post(base + "/respuesta"), comercial, "{\"aceptada\": true, \"fecha\": \"" + hoy + "\", \"version\": 1}", 200);
    mvc.perform(get("/api/v1/cotizaciones").session(comercial)).andExpect(jsonPath("$.contenido[0].evidenciasFaltantes").value(5));

    subir(ruta, comercial, 201, "SOLICITUD", "solicitud.pdf", PDF);
    subir(ruta, comercial, 422, "SOLICITUD", "la misma.pdf", PDF);
    String conDos = subir(ruta, comercial, 201, "RESPUESTA", "Acepta.eml", "From: ana@andina.pe\r\nSubject: Aceptamos\r\n\r\nConforme".getBytes(StandardCharsets.UTF_8));
    assertThat((List<?>) JsonPath.read(conDos, "$.faltantes")).isEqualTo(List.of("CALCULO_DIAS", "PROPUESTA", "CONTRATO"));
    subir(ruta, comercial, 422, "OTRO", "macro.docm", new byte[] {'P', 'K', 3, 4, 0});
    subir(ruta, operaciones, 403, "OTRO", "x.pdf", PDF);

    // Retirar pide motivo, vuelve a faltar, y el archivo se conserva
    String solicitud = JsonPath.read(conDos, "$.evidencias[0].id");
    enviar(post(ruta + "/" + solicitud + "/retiro"), comercial, "{\"motivo\": \" \"}", 400);
    String retirada = enviar(post(ruta + "/" + solicitud + "/retiro"), comercial, "{\"motivo\": \"Era de otro cliente\"}", 200);
    assertThat((String) JsonPath.read(retirada, "$.evidencias[0].motivoRetiro")).isEqualTo("Era de otro cliente");
    assertThat((String) JsonPath.read(retirada, "$.faltantes[0]")).isEqualTo("SOLICITUD");
    enviar(post(ruta + "/" + solicitud + "/retiro"), comercial, "{\"motivo\": \"otra vez\"}", 422);
    mvc.perform(get(ruta + "/" + solicitud + "/contenido").session(comercial)).andExpect(status().isOk()).andExpect(content().bytes(PDF)).andExpect(header().string("X-Content-Type-Options", "nosniff"));
    mvc.perform(get(ruta + "/" + solicitud + "/contenido").session(operaciones)).andExpect(status().isForbidden());
    // Tampoco por la puerta general de documentos, que ve quien lee expedientes
    UUID documento = jdbc.queryForObject("SELECT documento_id FROM cotizaciones_evidencias WHERE id = ?", UUID.class, UUID.fromString(solicitud));
    mvc.perform(get("/api/v1/documentos/" + documento + "/contenido").session(operaciones)).andExpect(status().isNotFound());

    byte[] zip = mvc.perform(get(ruta + "/zip").session(comercial)).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
    List<String> nombres = new ArrayList<>();
    try (ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(zip), StandardCharsets.UTF_8)) {
      for (var e = z.getNextEntry(); e != null; e = z.getNextEntry()) nombres.add(e.getName());
    }
    assertThat(nombres).containsExactly("4. Respuesta del cliente/01 Acepta.eml", "Índice COT-" + LocalDate.now().getYear() + "-0001.xlsx");
    assertThat(contarBitacora("EVIDENCIA_AGREGADA", "EXITO")).isEqualTo(2);
    assertThat(contarBitacora("EVIDENCIA_RETIRADA", "EXITO")).isEqualTo(1);
  }

  @Test
  void soloUnBorradorSeEliminaYLaBitacoraExplicaElNumeroQueFalta() throws Exception {
    String borrador = JsonPath.read(enviar(post("/api/v1/cotizaciones"), comercial, cuerpo("5400", null), 201), "$.id"), base = "/api/v1/cotizaciones/" + borrador;
    subir(base + "/evidencias", comercial, 201, "SOLICITUD", "solicitud.pdf", PDF);
    long documentos = jdbc.queryForObject("SELECT count(*) FROM documentos", Long.class);
    String enviada = JsonPath.read(enviar(post("/api/v1/cotizaciones"), comercial, cuerpo("3000", null), 201), "$.id");
    enviar(post("/api/v1/cotizaciones/" + enviada + "/envio"), comercial, "{\"fecha\": \"" + LocalDate.now() + "\", \"version\": 0}", 200);
    mvc.perform(get("/api/v1/cotizaciones/resumen").session(comercial))
        .andExpect(jsonPath("$.porEstado.BORRADOR").value(1)).andExpect(jsonPath("$.porEstado.ENVIADA").value(1)).andExpect(jsonPath("$.porEstado.ACEPTADA").doesNotExist());

    // Una enviada se anula, no se elimina; quien no gestiona no elimina; con una versión vieja tampoco
    enviar(delete("/api/v1/cotizaciones/" + enviada).param("version", "1"), comercial, "", 422);
    enviar(delete(base).param("version", "0"), operaciones, "", 403);
    enviar(delete(base).param("version", "7"), comercial, "", 409);

    enviar(delete(base).param("version", "0"), comercial, "", 204);
    enviar(get(base), comercial, "", 404);
    assertThat(jdbc.queryForObject("SELECT count(*) FROM cotizaciones_evidencias WHERE cotizacion_id = ?::uuid", Long.class, borrador)).isZero();
    assertThat(jdbc.queryForObject("SELECT count(*) FROM cotizaciones_items WHERE cotizacion_id = ?::uuid", Long.class, borrador)).isZero();
    // El archivo se conserva: una copia de la cotización podría compartirlo
    assertThat(jdbc.queryForObject("SELECT count(*) FROM documentos", Long.class)).isEqualTo(documentos);
    assertThat(contarBitacora("COTIZACION_ELIMINADA", "EXITO")).isEqualTo(1);
    assertThat(jdbc.queryForObject("SELECT estado_anterior->>'numero' FROM bitacora WHERE accion = 'COTIZACION_ELIMINADA'", String.class))
        .isEqualTo("COT-" + LocalDate.now().getYear() + "-0001");
    mvc.perform(get("/api/v1/cotizaciones/resumen").session(comercial)).andExpect(jsonPath("$.borradores").value(0));
  }

  private String enviar(MockHttpServletRequestBuilder solicitud, MockHttpSession sesion, String cuerpo, int esperado) throws Exception {
    return mvc.perform(solicitud.session(sesion).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(cuerpo))
        .andExpect(status().is(esperado)).andReturn().getResponse().getContentAsString();
  }
}
