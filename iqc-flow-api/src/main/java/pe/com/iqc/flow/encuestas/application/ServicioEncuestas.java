package pe.com.iqc.flow.encuestas.application;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.com.iqc.flow.catalogos.ServicioCatalogos;
import pe.com.iqc.flow.certificaciones.MarcasPais;
import pe.com.iqc.flow.clientes.ClienteReferencia;
import pe.com.iqc.flow.clientes.ConsultaClientes;
import pe.com.iqc.flow.compartido.api.RespuestaPaginada;
import pe.com.iqc.flow.compartido.bitacora.Bitacora;
import pe.com.iqc.flow.compartido.bitacora.EntradaBitacora;
import pe.com.iqc.flow.compartido.domain.RecursoNoEncontradoException;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import pe.com.iqc.flow.compartido.seguridad.ActorActual;
import pe.com.iqc.flow.compartido.seguridad.UsuarioAutenticado;
import pe.com.iqc.flow.correos.EnvioCorreo;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.CuentaCorreo;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Encuesta;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.EstadoVisible;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Grupo;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.PromedioPregunta;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.PropuestaEnvio;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Referencia;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Referenciado;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Respuesta;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Resultados;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.SolicitudEncuesta;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.SolicitudEnvioEncuesta;
import pe.com.iqc.flow.encuestas.domain.Pregunta;
import pe.com.iqc.flow.encuestas.domain.ServicioEvaluado;
import pe.com.iqc.flow.encuestas.infrastructure.PropiedadesEncuestas;
import pe.com.iqc.flow.encuestas.infrastructure.RepositorioEncuestas;
import pe.com.iqc.flow.encuestas.infrastructure.RepositorioEncuestas.FilaEncuesta;
import pe.com.iqc.flow.encuestas.infrastructure.RepositorioEncuestas.Filtro;
import pe.com.iqc.flow.identidad.DirectorioUsuarios;
import pe.com.iqc.flow.identidad.UsuarioResumen;

/**
 *encuestas de satisfacción: crear una por empresa, servicio y año, enviarla con su enlace, y ver los resultados. Son opcionales: no
 *condicionan la entrega del certificado. La respuesta del cliente entra por {@link RespuestasPublicas} y no se puede cambiar
 */
@Service
public class ServicioEncuestas {
  static final String ENTIDAD = "ENCUESTA";
  private static final String CUENTA_PREFERIDA = "comercial";
  private static final int MAXIMO_EXPORTADO = 10_000;
  private static final DateTimeFormatter FECHA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

  private final RepositorioEncuestas encuestas;
  private final ConsultaClientes clientes;
  private final ServicioCatalogos catalogos;
  private final MarcasPais marcas;
  private final DirectorioUsuarios usuarios;
  private final EnvioCorreo correo;
  private final ActorActual actorActual;
  private final Bitacora bitacora;
  private final PropiedadesEncuestas propiedades;
  private final Clock reloj;
  private final SecureRandom azar = new SecureRandom();

  public ServicioEncuestas(RepositorioEncuestas encuestas, ConsultaClientes clientes, ServicioCatalogos catalogos, MarcasPais marcas, DirectorioUsuarios usuarios, EnvioCorreo correo,
      ActorActual actorActual, Bitacora bitacora, PropiedadesEncuestas propiedades, Clock reloj) {
    this.encuestas = encuestas;
    this.clientes = clientes;
    this.catalogos = catalogos;
    this.marcas = marcas;
    this.usuarios = usuarios;
    this.correo = correo;
    this.actorActual = actorActual;
    this.bitacora = bitacora;
    this.propiedades = propiedades;
    this.reloj = reloj;
  }

  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('encuestas:leer')")
  public RespuestaPaginada<Encuesta> listar(Integer anio, ServicioEvaluado servicio, String norma, String situacion, String texto, int pagina, int tamano) {
    UUID org = org();
    Filtro f = filtro(org, anio, servicio, norma, situacion, texto);
    long total = encuestas.contar(org, f, hoy());
    return new RespuestaPaginada<>(visibles(org, encuestas.listar(org, f, hoy(), pagina, tamano)), pagina, tamano, total, (int) ((total + tamano - 1) / tamano));
  }

  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('encuestas:leer')")
  public Encuesta obtener(UUID id) { return visible(cargar(id)); }

  @Transactional
  @PreAuthorize("hasAuthority('encuestas:gestionar')")
  public Encuesta crear(SolicitudEncuesta s) {
    UsuarioAutenticado actor = actorActual.requerido();
    UUID org = actor.organizacionId();
    ClienteReferencia cliente = clientes.buscar(org, s.clienteId()).filter(c -> !c.archivado()).orElseThrow(() -> new RecursoNoEncontradoException("Cliente", s.clienteId()));
    int actual = hoy().getYear();
    if (s.anio() > actual || s.anio() < actual - 2) throw new ReglaNegocioException("ANIO_INVALIDO", "Elige un año entre " + (actual - 2) + " y " + actual + ".");
    byte[] aleatorio = new byte[24];
    azar.nextBytes(aleatorio);
    UUID id = UUID.randomUUID();
    try {
      encuestas.insertar(new FilaEncuesta(id, org, cliente.id(), s.servicio(), s.anio(), encuestas.normasDe(org, cliente.id()), Base64.getUrlEncoder().withoutPadding().encodeToString(aleatorio),
          "PENDIENTE", vencimiento(), actor.id(), reloj.instant(), null, null, null, null, null, null, null, Map.of(), null, null));
    } catch (DuplicateKeyException e) {
      throw new ReglaNegocioException("ENCUESTA_REPETIDA", cliente.razonSocial() + " ya tiene la encuesta de «" + s.servicio().nombre() + "» de " + s.anio() + ". Cada empresa responde una sola vez por servicio y año.");
    }
    bitacora.registrar(EntradaBitacora.accion("ENCUESTA_CREADA").entidad(ENTIDAD, id)
        .estadoNuevo(Map.of("clienteId", cliente.id().toString(), "servicio", s.servicio().name(), "anio", s.anio())));
    return obtener(id);
  }

  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('encuestas:gestionar')")
  public PropuestaEnvio propuesta(UUID id) {
    FilaEncuesta e = pendiente(id);
    ClienteReferencia cliente = clientes.buscar(e.organizacionId(), e.clienteId()).orElseThrow();
    List<CuentaCorreo> cuentas = cuentas();
    String sugerida = cuentas.stream().map(CuentaCorreo::cuenta).filter(CUENTA_PREFERIDA::equals).findFirst().orElse(cuentas.isEmpty() ? null : cuentas.getFirst().cuenta());
    String marca = marcas.marca(e.organizacionId(), cliente.codigoPais()).nombre();
    String texto = "Estimados señores de " + cliente.razonSocial() + ":\n\n"
        + "Gracias por confiar en " + marca + ". Nos gustaría conocer su opinión sobre el servicio que recibieron en " + e.anio() + " (" + minuscula(e.servicio().nombre()) + ").\n\n"
        + "Responder la encuesta, de unos 2 minutos:\n" + enlace(e, cliente) + "\n\n"
        + "El enlace es de su empresa y se puede responder una sola vez, hasta el " + FECHA.format(vencimiento()) + ". La respuesta es voluntaria y nos ayuda a mejorar.\n\n"
        + "Atentamente,\n" + marca;
    return new PropuestaEnvio(cuentas, sugerida, clientes.contactosConCorreo(cliente.id()), "Su opinión sobre nuestro servicio", texto);
  }

  /**envía el enlace y renueva el plazo; sirve también para recordar. Quien escribe puede cambiar el texto, pero no quitar el enlace*/
  @Transactional
  @PreAuthorize("hasAuthority('encuestas:gestionar')")
  public Encuesta enviar(UUID id, SolicitudEnvioEncuesta s) {
    UsuarioAutenticado actor = actorActual.requerido();
    FilaEncuesta e = pendiente(id);
    String cuenta = s.cuenta().strip().toLowerCase(Locale.ROOT);
    if (cuentas().stream().noneMatch(c -> c.cuenta().equals(cuenta))) throw new ReglaNegocioException("CORREO_NO_CONFIGURADO", "La cuenta «" + cuenta + "» no puede enviar correos: falta configurarla en el servidor.");
    List<String> destinos = Arrays.stream(s.para().split("[,;\\s]+")).filter(d -> !d.isEmpty()).distinct().toList();
    if (destinos.isEmpty() || destinos.size() > 10) throw new ReglaNegocioException("CORREO_INVALIDO", "Escribe entre 1 y 10 correos de destino.");
    if (!s.texto().contains(enlace(e, clientes.buscar(e.organizacionId(), e.clienteId()).orElseThrow()))) {
      throw new ReglaNegocioException("SIN_ENLACE", "El mensaje debe llevar el enlace de la encuesta: sin él, el cliente no puede responder.");
    }
    String para = String.join(", ", destinos);
    // Primero la fila: si alguien respondió hace un instante, no se le vuelve a pedir
    if (!encuestas.registrarEnvio(id, para, actor.id(), reloj.instant(), vencimiento())) throw yaNoPendiente();
    correo.enviar(cuenta, new EnvioCorreo.Mensaje(para, s.asunto().strip(), s.texto()));
    bitacora.registrar(EntradaBitacora.accion("ENCUESTA_ENVIADA").entidad(ENTIDAD, id).estadoNuevo(Map.of("cuenta", cuenta, "destinos", destinos.size())));
    return obtener(id);
  }

  /**solo sin responder: una respuesta, buena o mala, se conserva*/
  @Transactional
  @PreAuthorize("hasAuthority('encuestas:gestionar')")
  public Encuesta anular(UUID id, String motivo) {
    pendiente(id);
    if (!encuestas.anular(id, actorActual.requerido().id(), reloj.instant(), motivo.strip())) throw yaNoPendiente();
    bitacora.registrar(EntradaBitacora.accion("ENCUESTA_ANULADA").entidad(ENTIDAD, id).motivo(motivo.strip()));
    return obtener(id);
  }

  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('encuestas:leer')")
  public Resultados resultados(Integer anio, ServicioEvaluado servicio, String norma) {
    UUID org = org();
    return calcular(org, encuestas.listar(org, filtro(org, anio, servicio, norma, null, null), hoy(), 0, MAXIMO_EXPORTADO));
  }

  @Transactional
  @PreAuthorize("hasAuthority('encuestas:leer')")
  public byte[] exportar(Integer anio, ServicioEvaluado servicio, String norma) {
    UUID org = org();
    List<FilaEncuesta> filas = encuestas.listar(org, filtro(org, anio, servicio, norma, null, null), hoy(), 0, MAXIMO_EXPORTADO);
    bitacora.registrar(EntradaBitacora.accion("ENCUESTAS_EXPORTADAS").entidad(ENTIDAD, null).estadoNuevo(Map.of("encuestas", filas.size())));
    String alcance = (anio == null ? "Todos los años" : "Año " + anio) + " · " + (servicio == null ? "Todos los servicios" : servicio.nombre()) + " · "
        + (norma == null ? "Todas las normas" : nombresNormas().getOrDefault(norma, norma));
    return ExcelEncuestas.escribir(alcance, calcular(org, filas), visibles(org, filas), reloj);
  }

  private Resultados calcular(UUID org, List<FilaEncuesta> filas) {
    List<FilaEncuesta> respondidas = filas.stream().filter(FilaEncuesta::respondida).toList();
    int n = respondidas.size();
    List<PromedioPregunta> preguntas = Arrays.stream(Pregunta.values()).map(p -> {
      var s = respondidas.stream().map(e -> e.calificaciones().get(p)).filter(java.util.Objects::nonNull).mapToInt(Integer::intValue).summaryStatistics();
      return new PromedioPregunta(p, p.titulo(), s.getCount() == 0 ? null : Math.round(s.getAverage() * 10) / 10.0, (int) s.getCount());
    }).toList();
    List<Integer> distribucion = new ArrayList<>();
    for (int nota = 1; nota <= 5; nota++) {
      int buscada = nota;
      distribucion.add(contar(respondidas, e -> e.calificaciones().get(Pregunta.SATISFACCION) == buscada));
    }
    int promotores = contar(respondidas, e -> e.recomendacion() >= 9), detractores = contar(respondidas, e -> e.recomendacion() <= 6);
    Map<String, String> nombres = nombresNormas();
    List<Grupo> porServicio = Arrays.stream(ServicioEvaluado.values()).map(s -> grupo(s.name(), s.nombre(), respondidas, e -> e.servicio() == s)).filter(g -> g.respuestas() > 0).toList();
    List<Grupo> porNorma = respondidas.stream().flatMap(e -> e.normas().stream()).distinct().sorted().map(c -> grupo(c, nombres.getOrDefault(c, c), respondidas, e -> e.normas().contains(c))).toList();
    return new Resultados(filas.size(), n, contar(respondidas, FilaEncuesta::requiereAtencion), n == 0 ? null : satisfechos(respondidas),
        n == 0 ? null : (int) Math.round((promotores - detractores) * 100.0 / n), preguntas, distribucion, porServicio, porNorma, encuestas.anios(org),
        encuestas.normasUsadas(org).stream().map(c -> new Referenciado(c, nombres.getOrDefault(c, c))).toList());
  }

  private static Grupo grupo(String clave, String nombre, List<FilaEncuesta> todas, Predicate<FilaEncuesta> es) {
    List<FilaEncuesta> suyas = todas.stream().filter(es).toList();
    return new Grupo(clave, nombre, suyas.size(), suyas.isEmpty() ? 0 : satisfechos(suyas));
  }

  private static int satisfechos(List<FilaEncuesta> respondidas) {
    return (int) Math.round(contar(respondidas, e -> e.calificaciones().get(Pregunta.SATISFACCION) >= 4) * 100.0 / respondidas.size());
  }

  private static int contar(List<FilaEncuesta> lista, Predicate<FilaEncuesta> es) { return (int) lista.stream().filter(es).count(); }

  private Filtro filtro(UUID org, Integer anio, ServicioEvaluado servicio, String norma, String situacion, String texto) {
    return new Filtro(anio, servicio, norma == null || norma.isBlank() ? null : norma, situacion, texto == null || texto.isBlank() ? null : clientes.idsPorTexto(org, texto.strip()));
  }

  private Encuesta visible(FilaEncuesta e) { return visibles(e.organizacionId(), List.of(e)).getFirst(); }

  private List<Encuesta> visibles(UUID org, Collection<FilaEncuesta> filas) {
    Set<UUID> personas = new HashSet<>();
    filas.forEach(e -> personas.add(e.creadaPor()));
    Map<UUID, UsuarioResumen> nombres = usuarios.buscarPorIds(org, personas);
    Map<UUID, ClienteReferencia> porId = clientes.buscarPorIds(org, filas.stream().map(FilaEncuesta::clienteId).collect(Collectors.toSet()));
    Map<String, String> normas = nombresNormas();
    LocalDate hoy = hoy();
    return filas.stream().map(e -> {
      ClienteReferencia c = porId.get(e.clienteId());
      EstadoVisible estado = estado(e, hoy);
      UsuarioResumen autor = nombres.get(e.creadaPor());
      return new Encuesta(e.id(), new Referencia(c.id(), c.razonSocial()), c.numeroDocumento(), e.servicio(), e.servicio().nombre(), e.anio(), e.normas().stream().map(n -> normas.getOrDefault(n, n)).toList(),
          estado, estado == EstadoVisible.PENDIENTE ? enlace(e, c) : null, e.venceEn(), autor == null ? null : autor.nombre(), e.creadaEn(), e.enviadaEn(), e.enviadaA(), e.motivoAnulacion(),
          e.respondida() ? new Respuesta(e.respondidaEn(), e.respondidaPor(), e.cargo(), e.calificaciones(), e.recomendacion(), e.comentario(), e.requiereAtencion()) : null);
    }).toList();
  }

  static EstadoVisible estado(FilaEncuesta e, LocalDate hoy) {
    EstadoVisible guardado = EstadoVisible.valueOf(e.estado());
    return guardado == EstadoVisible.PENDIENTE && e.venceEn().isBefore(hoy) ? EstadoVisible.VENCIDA : guardado;
  }

  private String enlace(FilaEncuesta e, ClienteReferencia c) {
    String propio = propiedades.portalDe(c.codigoPais());
    String portal = propio.isBlank() ? marcas.marca(e.organizacionId(), c.codigoPais()).urlConsulta() : propio;
    return (portal.endsWith("/") ? portal : portal + "/") + "encuesta/" + e.token();
  }

  private Map<String, String> nombresNormas() { return catalogos.normas().stream().collect(Collectors.toMap(ServicioCatalogos.NormaCatalogo::codigo, ServicioCatalogos.NormaCatalogo::nombreCorto, (a, b) -> a)); }

  private List<CuentaCorreo> cuentas() { return correo.estados().stream().filter(EnvioCorreo.Estado::configurado).map(e -> new CuentaCorreo(e.cuenta(), e.remitente())).toList(); }

  private FilaEncuesta pendiente(UUID id) {
    FilaEncuesta e = cargar(id);
    if (!e.estado().equals("PENDIENTE")) throw yaNoPendiente();
    return e;
  }

  private static ReglaNegocioException yaNoPendiente() { return new ReglaNegocioException("ENCUESTA_CERRADA", "La encuesta ya fue respondida o anulada."); }

  private FilaEncuesta cargar(UUID id) { return encuestas.buscar(org(), id).orElseThrow(() -> new RecursoNoEncontradoException("Encuesta", id)); }

  private static String minuscula(String s) { return s.substring(0, 1).toLowerCase(Locale.ROOT) + s.substring(1); }

  private UUID org() { return actorActual.requerido().organizacionId(); }

  private LocalDate hoy() { return LocalDate.now(reloj); }

  private LocalDate vencimiento() { return hoy().plusDays(propiedades.diasParaResponder()); }
}
