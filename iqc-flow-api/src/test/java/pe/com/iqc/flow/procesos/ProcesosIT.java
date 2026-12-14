package pe.com.iqc.flow.procesos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import pe.com.iqc.flow.PruebaIntegracion;
import pe.com.iqc.flow.identidad.domain.CodigosRol;

class ProcesosIT extends PruebaIntegracion {
  private static final LocalDate HOY = LocalDate.now(ZoneId.of("America/Lima"));
  private static final String RUTA = "/api/v1/procesos";
  private static final String N37 = "{\"codigo\": \"ISO_37001\", \"edicion\": \"2025\"}";
  private static final String N14 = "{\"codigo\": \"ISO_14001\", \"edicion\": \"2015\"}";

  private MockHttpSession operaciones;
  private MockHttpSession jefatura;
  private String cliente;

  @BeforeEach
  void preparar() throws Exception {
    crearUsuario("operaciones@iqcperu.com", false, CodigosRol.COORDINADOR_AUDITORIAS);
    crearUsuario("jefatura@iqcperu.com", false, CodigosRol.RESPONSABLE_CERTIFICACIONES);
    crearUsuario("comercial@iqcperu.com", false, CodigosRol.COMERCIAL);
    operaciones = iniciarSesion("operaciones@iqcperu.com");
    jefatura = iniciarSesion("jefatura@iqcperu.com");
    cliente = JsonPath.read(enviar(post("/api/v1/clientes"), iniciarSesion("comercial@iqcperu.com"),
        "{\"razonSocial\": \"Minera Uno S.A.C.\", \"tipoDocumento\": \"RUC\", \"numeroDocumento\": \"20100047218\"}", 201), "$.id");
  }

  /**el catálogo no se vacía entre pruebas*/
  @AfterEach
  void restaurarCatalogo() { jdbc.update("UPDATE procesos_catalogo SET version = '12', activo = TRUE WHERE codigo = 'GCO-FRM-008'"); }

  @Test
  void recorreUnaCertificacionCompletaHastaElIafYSeMarcaSolaEnIqcCore() throws Exception {
    String id = abrir("SAE", "INICIAL", N37, "");
    assertThat(leer(id, "$.resumen.paso")).isEqualTo("SOLICITUD");
    assertThat((List<?>) JsonPath.read(ver(id), "$.faltan")).hasSize(3);

    // Con documentos pendientes pide un motivo; con él, sigue
    assertThat(avanzar(id, operaciones, "{\"paso\": \"SOLICITUD\"}", 422)).contains("FALTAN_DOCUMENTOS");
    avanzar(id, operaciones, "{\"paso\": \"SOLICITUD\", \"motivo\": \"Se completa esta semana\"}", 200);
    // Quien todavía ve el paso anterior no lo avanza dos veces
    assertThat(avanzar(id, operaciones, "{\"paso\": \"SOLICITUD\", \"motivo\": \"x\"}", 409)).contains("PASO_CAMBIADO");
    for (String p : List.of("CONTRATO", "EQUIPO", "FASE1", "FASE2")) avanzar(id, operaciones, "{\"paso\": \"" + p + "\", \"motivo\": \"prueba\"}", 200);
    assertThat(leer(id, "$.resumen.esperaA")).isEqualTo("CLIENTE");
    avanzar(id, operaciones, "{\"paso\": \"NO_CONFORMIDADES\", \"omitir\": true}", 200);

    // La decisión es de Jefatura técnica y revisa los documentos de todos los pasos
    assertThat((List<String>) JsonPath.read(ver(id), "$.faltan")).contains("Decisión de certificación", "Contrato (cotización y contrato)").doesNotContain("Plan de acción correctivo (no conformidades)");
    avanzar(id, operaciones, "{\"paso\": \"DECISION\", \"favorable\": true, \"motivo\": \"x\"}", 403);
    avanzar(id, jefatura, "{\"paso\": \"DECISION\", \"motivo\": \"x\"}", 422);
    avanzar(id, jefatura, "{\"paso\": \"DECISION\", \"favorable\": true, \"motivo\": \"Expediente en regularización\"}", 200);
    avanzar(id, jefatura, "{\"paso\": \"EMISION\", \"motivo\": \"x\"}", 200);

    // Sin los pagos no se entrega, ni escribiendo un motivo
    assertThat(avanzar(id, jefatura, "{\"paso\": \"ENTREGA\", \"motivo\": \"x\"}", 422)).contains("PAGOS_PENDIENTES");
    enviar(put(RUTA + "/{id}/pagos/1", id), operaciones, "{\"pagadoEn\": \"%s\"}".formatted(HOY), 200);
    enviar(put(RUTA + "/{id}/pagos/2", id), operaciones, "{\"pagadoEn\": \"%s\"}".formatted(HOY.plusDays(1)), 422);
    enviar(put(RUTA + "/{id}/pagos/2", id), operaciones, "{\"pagadoEn\": \"%s\"}".formatted(HOY), 200);
    avanzar(id, operaciones, "{\"paso\": \"ENTREGA\", \"motivo\": \"x\"}", 200);

    // IQC Core se marca con el certificado publicado de este proceso, no con el de la ronda anterior
    assertThat((List<String>) JsonPath.read(ver(id), "$.faltan")).containsExactly("Publicar en IQC Core: ISO 37001:2025", "Subir al IAF: ISO 37001:2025");
    certificado("PE-SAE-SGAS-07020230101", "SAE", "ISO_37001", "2025", HOY.minusYears(3), HOY.minusDays(1));
    assertThat((Object) JsonPath.read(ver(id), "$.resumen.normas[0].iqcCoreEn")).isNull();
    certificado("PE-SAE-SGAS-07020260101A", "SAE", "ISO_37001", "2025", HOY, HOY.plusYears(3));
    assertThat(leer(id, "$.resumen.normas[0].certificado")).isEqualTo("PE-SAE-SGAS-07020260101A");
    enviar(put(RUTA + "/{id}/normas/ISO_37001/iaf", id), operaciones, "{\"en\": \"%s\", \"enlace\": \"javascript:alert(1)\"}".formatted(HOY), 400);
    enviar(put(RUTA + "/{id}/normas/ISO_37001/iaf", id), operaciones, "{\"en\": \"%s\", \"enlace\": \"https://www.iafcertsearch.org/x\"}".formatted(HOY), 200);
    avanzar(id, operaciones, "{\"paso\": \"PUBLICACION\"}", 200);
    assertThat(leer(id, "$.resumen.estado")).isEqualTo("TERMINADO");
    assertThat((List<?>) JsonPath.read(listar(true), "$")).isEmpty();
    assertThat((List<?>) JsonPath.read(listar(false), "$")).hasSize(1);
    avanzar(id, operaciones, "{\"paso\": \"PUBLICACION\"}", 422);
    assertThat(contarBitacora("PROCESO_TERMINADO", "EXITO")).isEqualTo(1);
  }

  @Test
  void unaEmpresaNoRepiteNormaConLaMismaAcreditadoraPeroSiConOtra() throws Exception {
    String id = abrir("SAE", "INICIAL", N14, "");
    assertThat(enviar(post(RUTA), operaciones, cuerpo("SAE", "INICIAL", N14 + "," + N37, ""), 422)).contains("PROCESO_REPETIDO", "ISO 14001");
    abrir("IQC_GLOBAL", "INICIAL", N14, "");
    enviar(post(RUTA + "/{id}/cancelacion", id), operaciones, "{\"motivo\": \"Se abrió por error\"}", 200);
    String otro = abrir("SAE", "INICIAL", N14, "");
    enviar(post(RUTA + "/{id}/reapertura", id), operaciones, "{\"motivo\": \"x\"}", 422);
    enviar(post(RUTA + "/{id}/cancelacion", otro), operaciones, "{\"motivo\": \"x\"}", 200);
    enviar(post(RUTA + "/{id}/reapertura", id), operaciones, "{\"motivo\": \"El cliente retomó\"}", 200);
    assertThat(leer(id, "$.resumen.estado")).isEqualTo("ABIERTO");
    assertThat(leer(id, "$.resumen.paso")).isEqualTo("SOLICITUD");
  }

  @Test
  void soloSeAbrenLosRecorridosConfirmadosYLasNormasDeCadaAcreditadora() throws Exception {
    assertThat(enviar(post(RUTA), operaciones, cuerpo("IQC_GLOBAL", "VIGILANCIA_1", N14, ""), 422)).contains("RECORRIDO_POR_CONFIRMAR");
    enviar(post(RUTA), operaciones, cuerpo("INACAL", "INICIAL", N14, ""), 422);
    assertThat(enviar(post(RUTA), operaciones, cuerpo("SAE", "INICIAL", "{\"codigo\": \"ISO_9001\", \"edicion\": \"2015\"}", ""), 422)).contains("NORMA_NO_EMITIDA");
    String opciones = mvc.perform(get(RUTA + "/opciones").session(operaciones)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    assertThat((List<String>) JsonPath.read(opciones, "$.esquemas[*].codigo")).containsExactly("SAE", "IQC_GLOBAL");
    assertThat((List<String>) JsonPath.read(opciones, "$.esquemas[0].normas[*].codigo")).containsExactlyInAnyOrder("ISO_14001", "ISO_37001");
    assertThat((List<String>) JsonPath.read(opciones, "$.esquemas[1].tipos[*].codigo")).containsExactly("INICIAL", "RENOVACION");
  }

  @Test
  void registraUnProcesoEnMarchaConSuPasoYSusDias() throws Exception {
    String id = abrir("SAE", "VIGILANCIA_1", N37, ", \"paso\": \"AUDITORIA\", \"pasoDesde\": \"%s\", \"iniciadoEn\": \"%s\", \"fase2En\": \"%s\", \"limiteEn\": \"%s\""
        .formatted(HOY.minusDays(12), HOY.minusDays(40), HOY.minusDays(30), HOY.plusDays(5)));
    String p = ver(id);
    assertThat((Integer) JsonPath.read(p, "$.resumen.dias")).isEqualTo(12);
    assertThat((List<String>) JsonPath.read(p, "$.pasos[*].estado")).containsExactly("HECHO", "HECHO", "HECHO", "ACTUAL", "PENDIENTE", "PENDIENTE", "PENDIENTE");
    assertThat((Boolean) JsonPath.read(p, "$.resumen.atrasado")).isTrue();
    assertThat((Boolean) JsonPath.read(p, "$.pagos[0].atrasado")).isTrue();
    assertThat((List<?>) JsonPath.read(p, "$.pagos")).hasSize(1);
    enviar(post(RUTA), operaciones, cuerpo("SAE", "VIGILANCIA_1", N14, ", \"paso\": \"EMISION\""), 422);
    enviar(put(RUTA + "/{id}/normas/ISO_37001/iaf", id), operaciones, "{\"en\": \"%s\"}".formatted(HOY), 422);

    // Cambiar la fecha límite (prórroga) pide motivo
    String edicion = "{\"esperaA\": \"CLIENTE\", \"normas\": [%s], \"iniciadoEn\": \"%s\", \"limiteEn\": \"%s\"".formatted(N37, HOY.minusDays(40), HOY.plusDays(90));
    enviar(put(RUTA + "/{id}", id), operaciones, edicion + "}", 422);
    enviar(put(RUTA + "/{id}", id), operaciones, edicion + ", \"motivoLimite\": \"Prórroga aprobada\"}", 200);
    assertThat(leer(id, "$.historial[0].motivo")).isEqualTo("Prórroga aprobada");
  }

  @Test
  void laVigilanciaTerminaConLaCartaYSuPagoSinPublicarNada() throws Exception {
    String id = abrir("SAE", "VIGILANCIA_2", N37, ", \"paso\": \"DECISION\"");
    avanzar(id, jefatura, "{\"paso\": \"DECISION\", \"favorable\": true, \"motivo\": \"x\"}", 200);
    assertThat(avanzar(id, operaciones, "{\"paso\": \"CONTINUIDAD\", \"motivo\": \"x\"}", 422)).contains("PAGOS_PENDIENTES");
    enviar(put(RUTA + "/{id}/pagos/1", id), operaciones, "{\"pagadoEn\": \"%s\"}".formatted(HOY), 200);
    // La encuesta y la evaluación del experto técnico son opcionales: no cuentan como faltantes
    assertThat((List<String>) JsonPath.read(ver(id), "$.faltan")).containsExactly("Carta de continuidad firmada por Gerencia", "Evaluación del equipo auditor");
    avanzar(id, operaciones, "{\"paso\": \"CONTINUIDAD\", \"motivo\": \"x\"}", 200);
    assertThat(leer(id, "$.resumen.estado")).isEqualTo("TERMINADO");
  }

  @Test
  void losDocumentosCondicionalesDependenDeLaModalidadYDeLasNormas() throws Exception {
    String id = abrir("SAE", "INICIAL", N37, "");
    assertThat(estado(id, "PDA-FRM-009")).isEqualTo("NO_APLICA");
    assertThat(estado(id, "EDA-FRM-011")).isEqualTo("NO_APLICA");
    String base = "{\"esperaA\": \"COMERCIAL\", \"iniciadoEn\": \"%s\", ".formatted(HOY);
    enviar(put(RUTA + "/{id}", id), operaciones, base + "\"remota\": true, \"normas\": [" + N37 + "," + N14 + "]}", 200);
    assertThat(estado(id, "PDA-FRM-009")).isEqualTo("PENDIENTE");
    assertThat(estado(id, "EDA-FRM-011")).isEqualTo("PENDIENTE");
    enviar(put(RUTA + "/{id}", id), operaciones, base + "\"normas\": [" + N14 + "]}", 200);
    assertThat(estado(id, "PDA-FRM-009")).isEqualTo("NO_APLICA");
    // La norma que se quitó queda libre para otro proceso
    abrir("SAE", "INICIAL", N37, "");
  }

  @Test
  void guardaLosArchivosDelDocumentoYNoLosBorra() throws Exception {
    String id = abrir("SAE", "INICIAL", N37, ""), solicitud = documento(id, "GCO-FRM-008");
    byte[] pdf = "%PDF-1.4 solicitud".getBytes(StandardCharsets.UTF_8);
    subir(id, solicitud, "NO_APLICA", null, null, 422);
    String p = subir(id, solicitud, "LISTO", "Llegó por correo", pdf, 200);
    assertThat(estado(id, "GCO-FRM-008")).isEqualTo("LISTO");
    assertThat(subir(id, solicitud, "LISTO", null, pdf, 422)).contains("ARCHIVO_REPETIDO");
    List<String> archivos = JsonPath.read(p, "$.pasos[0].formatos[?(@.codigo == 'GCO-FRM-008')].archivos[0].id");
    String archivo = archivos.getFirst();
    enviar(post(RUTA + "/{id}/archivos/{a}/retiro", id, archivo), operaciones, "{\"motivo\": \"Era de otra empresa\"}", 200);
    enviar(post(RUTA + "/{id}/archivos/{a}/retiro", id, archivo), operaciones, "{\"motivo\": \"x\"}", 422);
    byte[] bajado = mvc.perform(get(RUTA + "/{id}/archivos/{a}/contenido", id, archivo).session(operaciones)).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
    assertThat(bajado).isEqualTo(pdf);
    // Ni por la ruta general de documentos, que tiene otros permisos
    String doc = jdbc.queryForObject("SELECT documento_id::text FROM procesos_archivos", String.class);
    mvc.perform(get("/api/v1/documentos/{d}/contenido", doc).session(operaciones)).andExpect(status().isNotFound());
  }

  @Test
  void retrocederDeshaceLaDecisionSoloConJefatura() throws Exception {
    String id = abrir("SAE", "RENOVACION", N37, ", \"paso\": \"FASE1\"");
    avanzar(id, operaciones, "{\"paso\": \"FASE1\", \"omitir\": true}", 422);
    avanzar(id, operaciones, "{\"paso\": \"FASE1\", \"omitir\": true, \"motivo\": \"Sin cambios en el sistema\"}", 200);
    assertThat(estado(id, "PDA-FRM-004")).isEqualTo("NO_APLICA");
    avanzar(id, operaciones, "{\"paso\": \"FASE2\", \"motivo\": \"x\"}", 200);
    avanzar(id, operaciones, "{\"paso\": \"NO_CONFORMIDADES\", \"omitir\": true}", 200);
    avanzar(id, jefatura, "{\"paso\": \"DECISION\", \"favorable\": true, \"motivo\": \"x\"}", 200);
    enviar(post(RUTA + "/{id}/retroceso", id), operaciones, "{\"paso\": \"FASE1\", \"motivo\": \"x\"}", 403);
    enviar(post(RUTA + "/{id}/retroceso", id), jefatura, "{\"paso\": \"PUBLICACION\", \"motivo\": \"x\"}", 422);
    enviar(post(RUTA + "/{id}/retroceso", id), jefatura, "{\"paso\": \"FASE1\", \"motivo\": \"Faltaba revisar\"}", 200);
    assertThat(estado(id, "PDA-FRM-004")).isEqualTo("PENDIENTE");
    assertThat(estado(id, "PDA-FRM-009")).isEqualTo("NO_APLICA");
    assertThat((Object) JsonPath.read(ver(id), "$.decididoEn")).isNull();
  }

  @Test
  void laDecisionDesfavorableCierraElProceso() throws Exception {
    String id = abrir("SAE", "INICIAL", N37, ", \"paso\": \"DECISION\"");
    avanzar(id, jefatura, "{\"paso\": \"DECISION\", \"favorable\": false}", 422);
    avanzar(id, jefatura, "{\"paso\": \"DECISION\", \"favorable\": false, \"motivo\": \"No conformidad mayor sin cerrar\"}", 200);
    assertThat(leer(id, "$.resumen.estado")).isEqualTo("RECHAZADO");
    enviar(post(RUTA + "/{id}/reapertura", id), operaciones, "{\"motivo\": \"x\"}", 403);
  }

  @Test
  void laVersionNuevaLlegaALoPendienteYNoALoYaUsado() throws Exception {
    crearUsuario("master@iqcperu.com", false, CodigosRol.MASTER);
    String pendiente = abrir("SAE", "INICIAL", N37, ""), usado = abrir("SAE", "INICIAL", N14, "");
    subir(usado, documento(usado, "GCO-FRM-008"), "ENVIADO", null, null, 200);
    String formato = jdbc.queryForObject("SELECT id::text FROM procesos_catalogo WHERE codigo = 'GCO-FRM-008'", String.class);
    String cambio = "{\"codigo\": \"GCO-FRM-008\", \"nombre\": \"Solicitud de certificación\", \"version\": \"13\", \"activo\": true}";
    enviar(put(RUTA + "/catalogo/{id}", formato), operaciones, cambio, 403);
    enviar(put(RUTA + "/catalogo/{id}", formato), iniciarSesion("master@iqcperu.com"), cambio, 200);
    assertThat(version(pendiente)).isEqualTo("13");
    assertThat(version(usado)).isEqualTo("12");
  }

  @Test
  void proponeLosLimitesDesdeElCertificadoVigente() throws Exception {
    certificado("PE-SAE-SGAS-07020260102", "SAE", "ISO_37001", "2025", LocalDate.of(2026, 1, 10), LocalDate.of(2029, 1, 9));
    mvc.perform(get(RUTA + "/certificados").param("clienteId", cliente).param("esquema", "SAE").session(operaciones)).andExpect(status().isOk())
        .andExpect(jsonPath("$[0].primeraVigilancia").value("2027-01-09")).andExpect(jsonPath("$[0].segundaVigilancia").value("2028-01-09")).andExpect(jsonPath("$[0].designacion").value(containsString("37001")));
  }

  @Test
  void naceDeUnaCotizacionAceptadaConSusArchivosYUnoPorAcreditadora() throws Exception {
    MockHttpSession comercial = iniciarSesion("comercial@iqcperu.com");
    String cotizacion = JsonPath.read(enviar(post("/api/v1/cotizaciones"), comercial, """
        {"clienteId": "%s", "tipoServicio": "CERTIFICACION_INICIAL", "items": [
          {"normaCodigo": "ISO_37001", "edicion": "2025", "descripcion": "ISO 37001", "diasAuditor": 2, "monto": 3000},
          {"normaCodigo": "ISO_9001", "descripcion": "ISO 9001", "diasAuditor": 2, "monto": 3000}]}""".formatted(cliente), 201), "$.id");
    String ruta = "/api/v1/cotizaciones/" + cotizacion, desde = ", \"paso\": \"CONTRATO\", \"cotizacionId\": \"" + cotizacion + "\"";
    evidencia(ruta, comercial, "SOLICITUD", "solicitud.txt");
    String dias = evidencia(ruta, comercial, "CALCULO_DIAS", "dias.txt");
    evidencia(ruta, comercial, "PROPUESTA", "propuesta.txt");

    // Solo con la cotización aceptada, quien ve cotizaciones, y de las normas cotizadas
    assertThat(enviar(post(RUTA), comercial, cuerpo("SAE", "INICIAL", N37, desde), 422)).contains("COTIZACION_NO_ACEPTADA");
    jdbc.update("UPDATE cotizaciones SET estado = 'ACEPTADA', enviada_en = fecha_emision, respondida_en = fecha_emision WHERE id = ?::uuid", cotizacion);
    enviar(post(RUTA), operaciones, cuerpo("SAE", "INICIAL", N37, desde), 403);
    assertThat(enviar(post(RUTA), comercial, cuerpo("SAE", "INICIAL", N14, desde), 422)).contains("NORMA_NO_COTIZADA", "ISO 14001");
    assertThat(faltantes(ruta, comercial)).containsExactly("RESPUESTA", "CONTRATO");

    String sae = JsonPath.read(enviar(post(RUTA), comercial, cuerpo("SAE", "INICIAL", N37, desde), 201), "$.resumen.id");
    assertThat(leer(sae, "$.cotizacion.numero")).startsWith("COT-");
    assertThat(leer(sae, "$.historial[0].hecho")).contains("desde la cotización COT-", "con 3 archivos");
    // Lo que firma el cliente llega con el archivo, pero lo confirma una persona
    assertThat(estado(sae, "GCO-FRM-015")).isEqualTo("LISTO");
    assertThat(estado(sae, "GCO-FRM-008")).isEqualTo("PENDIENTE");
    assertThat(estado(sae, "GCO-FRM-003")).isEqualTo("PENDIENTE");

    // Operaciones descarga la solicitud; la propuesta lleva precios
    descargar(sae, "GCO-FRM-008", operaciones, 200);
    descargar(sae, "GCO-FRM-003", operaciones, 403);
    descargar(sae, "GCO-FRM-003", comercial, 200);
    assertThat((List<Boolean>) JsonPath.read(ver(sae), "$.pasos[1].formatos[*].archivos[*].reservado")).containsExactly(false, true);

    // La cotización sabe qué abrió y deja de pedir el contrato, que se sigue en el proceso
    String q = enviar(get(ruta), comercial, "", 200);
    assertThat((List<String>) JsonPath.read(q, "$.procesos[*].paso")).containsExactly("Cotización y contrato");
    assertThat((List<String>) JsonPath.read(q, "$.procesos[0].normas")).containsExactly("ISO_37001");
    assertThat(faltantes(ruta, comercial)).containsExactly("RESPUESTA");
    assertThat(enviar(post(RUTA), comercial, cuerpo("SAE", "INICIAL", N37, desde), 422)).contains("PROCESO_REPETIDO");
    String india = JsonPath.read(enviar(post(RUTA), comercial, cuerpo("IQC_GLOBAL", "INICIAL", "{\"codigo\": \"ISO_9001\", \"edicion\": \"2015\"}", desde.replace("CONTRATO", "APPLICATION")), 201), "$.resumen.id");
    assertThat((List<?>) JsonPath.read(ver(india), "$.pasos[0].formatos[0].archivos")).hasSize(1);

    // Lo que llega después a la cotización pasa al proceso que lo lleva; lo retirado allí se retira también aquí
    evidencia(ruta, comercial, "CONTRATO", "contrato.txt");
    descargar(sae, "GCO-FRM-004", comercial, 200);
    assertThat((List<?>) JsonPath.read(ver(india), "$.historial")).hasSize(1);
    enviar(post(ruta + "/evidencias/{e}/retiro", dias), comercial, "{\"motivo\": \"Era de otro cliente\"}", 200);
    assertThat(estado(sae, "GCO-FRM-015")).isEqualTo("PENDIENTE");
    assertThat(leer(sae, "$.historial[0].motivo")).isEqualTo("Era de otro cliente");

    // Cancelado, la norma queda libre para abrirlo otra vez
    enviar(post(RUTA + "/{id}/cancelacion", sae), operaciones, "{\"motivo\": \"x\"}", 200);
    enviar(post(RUTA), comercial, cuerpo("SAE", "INICIAL", N37, desde), 201);
  }

  // ---------- Ayudas ----------

  private String evidencia(String ruta, MockHttpSession quien, String tipo, String nombre) throws Exception {
    mvc.perform(multipart(ruta + "/evidencias").file(new MockMultipartFile("archivo", nombre, "text/plain", ("Contenido de " + nombre).getBytes(StandardCharsets.UTF_8))).param("tipo", tipo).session(quien).with(csrf()))
        .andExpect(status().isCreated());
    return jdbc.queryForObject("SELECT id::text FROM cotizaciones_evidencias ORDER BY subida_en DESC LIMIT 1", String.class);
  }

  private List<String> faltantes(String ruta, MockHttpSession quien) throws Exception { return JsonPath.read(enviar(get(ruta + "/evidencias"), quien, "", 200), "$.faltantes"); }

  private void descargar(String id, String codigo, MockHttpSession quien, int esperado) throws Exception {
    String archivo = jdbc.queryForObject("SELECT id::text FROM procesos_archivos WHERE formato_id = ?::uuid", String.class, documento(id, codigo));
    mvc.perform(get(RUTA + "/{id}/archivos/{a}/contenido", id, archivo).session(quien)).andExpect(status().is(esperado));
  }

  private String cuerpo(String esquema, String tipo, String normas, String extra) {
    return "{\"clienteId\": \"%s\", \"esquema\": \"%s\", \"tipo\": \"%s\", \"normas\": [%s]%s}".formatted(cliente, esquema, tipo, normas, extra);
  }

  private String abrir(String esquema, String tipo, String normas, String extra) throws Exception { return JsonPath.read(enviar(post(RUTA), operaciones, cuerpo(esquema, tipo, normas, extra), 201), "$.resumen.id"); }

  private String avanzar(String id, MockHttpSession quien, String cuerpo, int esperado) throws Exception { return enviar(post(RUTA + "/{id}/avance", id), quien, cuerpo, esperado); }

  private String ver(String id) throws Exception { return mvc.perform(get(RUTA + "/{id}", id).session(operaciones)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8); }

  private String listar(boolean abiertos) throws Exception {
    return mvc.perform(get(RUTA).param("abiertos", String.valueOf(abiertos)).session(operaciones)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
  }

  private String leer(String id, String ruta) throws Exception { return JsonPath.read(ver(id), ruta); }

  private String estado(String id, String codigo) { return jdbc.queryForObject("SELECT estado FROM procesos_documentos WHERE proceso_id = ?::uuid AND codigo = ?", String.class, id, codigo); }

  private String version(String id) { return jdbc.queryForObject("SELECT version FROM procesos_documentos WHERE proceso_id = ?::uuid AND codigo = 'GCO-FRM-008'", String.class, id); }

  private String documento(String id, String codigo) { return jdbc.queryForObject("SELECT id::text FROM procesos_documentos WHERE proceso_id = ?::uuid AND codigo = ?", String.class, id, codigo); }

  private String subir(String id, String formato, String estado, String nota, byte[] archivo, int esperado) throws Exception {
    MockMultipartHttpServletRequestBuilder r = multipart(RUTA + "/{id}/documentos/{f}", id, formato);
    if (archivo != null) r.file(new MockMultipartFile("archivos", "Solicitud firmada.pdf", "application/pdf", archivo));
    r.param("estado", estado);
    if (nota != null) r.param("nota", nota);
    return mvc.perform(r.session(operaciones).with(csrf())).andExpect(status().is(esperado)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
  }

  private String enviar(MockHttpServletRequestBuilder r, MockHttpSession quien, String cuerpo, int esperado) throws Exception {
    return mvc.perform(r.session(quien).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(cuerpo)).andExpect(status().is(esperado)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
  }

  /**emitido y publicado, por SQL: cómo se emite lo prueban los certificados*/
  private void certificado(String codigo, String esquema, String norma, String edicion, LocalDate emision, LocalDate expiracion) {
    jdbc.update("""
        INSERT INTO expedientes (id, organizacion_id, cliente_id, esquema_codigo, tipo_servicio, estado, codigo_externo, responsable_usuario_id)
        SELECT gen_random_uuid(), ?, ?::uuid, ?, 'CERTIFICACION_INICIAL', 'ENTREGADO', ?, id FROM usuarios LIMIT 1""", organizacionId, cliente, esquema, codigo);
    jdbc.update("""
        WITH c AS (INSERT INTO certificados (id, organizacion_id, expediente_id, cliente_id, esquema_codigo, norma_codigo, edicion, codigo, revision_alcance, ciclo, estado, fecha_emision, fecha_expiracion, token_verificacion)
          SELECT gen_random_uuid(), ?, (SELECT id FROM expedientes WHERE codigo_externo = ?), ?::uuid, ?, ?, ?, ?, 1, 1, 'EMITIDO', ?, ?, gen_random_uuid() RETURNING id)
        INSERT INTO publicaciones_certificados (certificado_id, publicado_en, pais_publicado) SELECT id, now(), 'PE' FROM c""",
        organizacionId, codigo, cliente, esquema, norma, edicion, codigo, emision, expiracion);
  }
}
