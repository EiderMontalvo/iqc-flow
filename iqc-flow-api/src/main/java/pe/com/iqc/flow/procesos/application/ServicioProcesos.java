package pe.com.iqc.flow.procesos.application;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.com.iqc.flow.catalogos.ServicioCatalogos;
import pe.com.iqc.flow.clientes.ClienteReferencia;
import pe.com.iqc.flow.clientes.ConsultaClientes;
import pe.com.iqc.flow.compartido.bitacora.Bitacora;
import pe.com.iqc.flow.compartido.bitacora.EntradaBitacora;
import pe.com.iqc.flow.compartido.domain.ConflictoException;
import pe.com.iqc.flow.compartido.domain.OperacionNoPermitidaException;
import pe.com.iqc.flow.compartido.domain.RecursoNoEncontradoException;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import pe.com.iqc.flow.compartido.seguridad.ActorActual;
import pe.com.iqc.flow.cotizaciones.ConsultaCotizaciones;
import pe.com.iqc.flow.cotizaciones.ConsultaCotizaciones.CotizacionAceptada;
import pe.com.iqc.flow.documentos.CategoriaDocumento;
import pe.com.iqc.flow.documentos.ServicioDocumentos;
import pe.com.iqc.flow.documentos.ServicioDocumentos.DocumentoReferencia;
import pe.com.iqc.flow.procesos.application.DtosProcesos.CertificadoVigente;
import pe.com.iqc.flow.procesos.application.DtosProcesos.EsquemaDisponible;
import pe.com.iqc.flow.procesos.application.DtosProcesos.NormaDisponible;
import pe.com.iqc.flow.procesos.application.DtosProcesos.NormaSolicitada;
import pe.com.iqc.flow.procesos.application.DtosProcesos.Opcion;
import pe.com.iqc.flow.procesos.application.DtosProcesos.Opciones;
import pe.com.iqc.flow.procesos.application.DtosProcesos.ProcesoDetalle;
import pe.com.iqc.flow.procesos.application.DtosProcesos.ProcesoResumen;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudAvance;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudEdicion;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudFormato;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudIaf;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudPago;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudProceso;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudRetroceso;
import pe.com.iqc.flow.procesos.application.DtosProcesos.TipoDisponible;
import pe.com.iqc.flow.procesos.domain.Area;
import pe.com.iqc.flow.procesos.domain.Condicion;
import pe.com.iqc.flow.procesos.domain.EstadoFormato;
import pe.com.iqc.flow.procesos.domain.EstadoPaso;
import pe.com.iqc.flow.procesos.domain.EstadoProceso;
import pe.com.iqc.flow.procesos.domain.Paso;
import pe.com.iqc.flow.procesos.domain.Recorrido;
import pe.com.iqc.flow.procesos.domain.TipoProceso;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioCatalogoProcesos;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioCatalogoProcesos.FilaCatalogo;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaArchivo;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaFormato;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaNorma;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaPago;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaPaso;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaProceso;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.ProcesoCompleto;

/**
 *el tablero: abre procesos, los mueve de paso y guarda sus documentos, pagos y publicaciones. Lo que falta avisa y pide un motivo, pero
 *no impide seguir; solo bloquean los pagos (para entregar) y la decisión, que exige decisiones:registrar
 */
@Service
public class ServicioProcesos {
  static final String ENTIDAD = "PROCESO";
  private static final String DECIDIR = "decisiones:registrar";
  private static final int MAXIMOS_ARCHIVOS = 200;

  private final RepositorioProcesos procesos;
  private final RepositorioCatalogoProcesos catalogo;
  private final VistaProcesos vista;
  private final ConsultaClientes clientes;
  private final ServicioCatalogos catalogos;
  private final ServicioDocumentos documentos;
  private final ConsultaCotizaciones cotizaciones;
  private final EvidenciasDeCotizacion evidencias;
  private final ActorActual actorActual;
  private final Bitacora bitacora;
  private final Clock reloj;

  ServicioProcesos(RepositorioProcesos procesos, RepositorioCatalogoProcesos catalogo, VistaProcesos vista, ConsultaClientes clientes, ServicioCatalogos catalogos, ServicioDocumentos documentos,
      ConsultaCotizaciones cotizaciones, EvidenciasDeCotizacion evidencias, ActorActual actorActual, Bitacora bitacora, Clock reloj) {
    this.procesos = procesos;
    this.catalogo = catalogo;
    this.vista = vista;
    this.clientes = clientes;
    this.catalogos = catalogos;
    this.documentos = documentos;
    this.cotizaciones = cotizaciones;
    this.evidencias = evidencias;
    this.actorActual = actorActual;
    this.bitacora = bitacora;
    this.reloj = reloj;
  }

  /**un archivo tal como lo subió la persona*/
  public record ArchivoSubido(String nombre, byte[] contenido) {
  }

  public record Descarga(String nombre, String tipo, byte[] contenido) {
  }

  // ---------- Consulta ----------

  /**todos, sin páginas: son pocas decenas y el panel los agrupa por empresa*/
  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('procesos:leer')")
  public List<ProcesoResumen> listar(boolean abiertos) { return vista.resumenes(org(), procesos.listar(org(), abiertos)); }

  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('procesos:leer')")
  public ProcesoDetalle obtener(UUID id) { return detalle(id); }

  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('procesos:leer')")
  public Opciones opciones() {
    Map<String, String> nombres = vista.normas();
    List<EsquemaDisponible> esquemas = List.of(Recorrido.SAE, Recorrido.INDIA).stream().flatMap(e -> catalogos.esquema(e).stream()).map(e -> new EsquemaDisponible(e.codigo(), VistaProcesos.nombreCorto(e.codigo()),
        java.util.Arrays.stream(TipoProceso.values()).filter(t -> !Recorrido.pasos(e.codigo(), t).isEmpty())
            .map(t -> new TipoDisponible(t, t.nombre(), Recorrido.pasos(e.codigo(), t).stream().map(p -> new Opcion(p.name(), p.nombre())).toList())).toList(),
        catalogos.normas().stream().map(n -> new NormaDisponible(n.codigo(), nombres.get(n.codigo()), n.ediciones().stream()
            .filter(x -> x.vigente() && (e.normasPermitidas().isEmpty() || e.normasPermitidas().contains(new ServicioCatalogos.NormaPermitida(n.codigo(), x.edicion()))))
            .map(ServicioCatalogos.EdicionCatalogo::edicion).sorted(java.util.Comparator.reverseOrder()).toList())).filter(n -> !n.ediciones().isEmpty()).toList())).toList();
    return new Opciones(esquemas, java.util.Arrays.stream(Area.values()).map(a -> new Opcion(a.name(), a.nombre())).toList());
  }

  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('procesos:leer')")
  public List<CertificadoVigente> certificados(UUID clienteId, String esquema) {
    Map<String, String> nombres = vista.normas();
    return procesos.certificados(org(), clienteId, esquema).stream().map(c -> new CertificadoVigente(c.codigo(), c.norma(), c.edicion(), nombres.getOrDefault(VistaProcesos.clave(c.norma(), c.edicion()), c.norma()),
        c.expiracion(), c.expiracion() == null ? null : c.expiracion().minusYears(2), c.expiracion() == null ? null : c.expiracion().minusYears(1))).toList();
  }

  // ---------- Abrir, editar y mover ----------

  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle crear(SolicitudProceso s) {
    UUID org = org(), yo = yo();
    ClienteReferencia cliente = clientes.buscar(org, s.clienteId()).filter(c -> !c.archivado()).orElseThrow(() -> new RecursoNoEncontradoException("Cliente", s.clienteId()));
    List<Paso> recorrido = Recorrido.pasos(s.esquema(), s.tipo());
    if (recorrido.isEmpty()) {
      throw new ReglaNegocioException("RECORRIDO_POR_CONFIRMAR", Recorrido.INDIA.equals(s.esquema()) ? "El recorrido de las vigilancias con India está por confirmar: todavía no se pueden registrar."
          : "Con esa acreditadora no se abren procesos nuevos.");
    }
    Map<String, String> normas = exigirNormas(s.esquema(), s.normas());
    CotizacionAceptada cotizacion = s.cotizacionId() == null ? null : exigirCotizacion(s.cotizacionId(), cliente, normas.keySet());
    LocalDate inicio = s.iniciadoEn() == null ? hoy() : s.iniciadoEn(), desde = s.pasoDesde() == null ? hoy() : s.pasoDesde();
    if (inicio.isAfter(hoy()) || desde.isAfter(hoy())) throw new ReglaNegocioException("FECHA_FUTURA", "El inicio del proceso y del paso no pueden ser fechas futuras.");
    exigirFechas(s.fase1En(), s.fase2En(), s.fase2Fin());
    Paso actual = s.paso() == null ? recorrido.getFirst() : s.paso();
    if (!recorrido.contains(actual)) throw new ReglaNegocioException("PASO_AJENO", "Ese paso no es de este recorrido.");
    Instant ahora = reloj.instant();
    FilaProceso p = new FilaProceso(UUID.randomUUID(), org, cliente.id(), s.esquema(), s.tipo(), EstadoProceso.ABIERTO, actual.espera(), si(s.remota()), inicio.isAfter(desde) ? desde : inicio, s.fase1En(), s.fase2En(), s.fase2Fin(),
        s.limiteEn(), texto(s.notas()), null, null, null, null, null, yo, ahora, s.cotizacionId());
    procesos.insertar(p);
    insertarNormas(p, normas, cliente.razonSocial());
    Instant desdePaso = desde.equals(hoy()) ? ahora : desde.atStartOfDay(reloj.getZone()).toInstant();
    int indice = recorrido.indexOf(actual);
    for (int i = 0; i < recorrido.size(); i++) {
      EstadoPaso estado = i < indice ? EstadoPaso.HECHO : i == indice ? EstadoPaso.ACTUAL : EstadoPaso.PENDIENTE;
      procesos.insertarPaso(new FilaPaso(p.id(), recorrido.get(i), i + 1, estado, i == indice ? desdePaso : null, null, null));
    }
    for (FilaCatalogo f : catalogo.activos(s.esquema(), s.tipo())) {
      boolean aplica = f.condicion() == null || f.condicion().aplica(si(s.remota()), normas.size() > 1);
      procesos.insertarFormato(new FilaFormato(p.id(), UUID.randomUUID(), f.id(), f.paso(), f.orden(), f.codigo(), f.nombre(), f.version(), f.firmaCliente(), f.condicion(),
          aplica ? EstadoFormato.PENDIENTE : EstadoFormato.NO_APLICA, !aplica, aplica ? null : noAplica(f.condicion()), null, null));
    }
    Recorrido.pagos(s.tipo()).forEach((n, concepto) -> procesos.insertarPago(p.id(), n, concepto));
    String hecho = s.paso() == null || indice == 0 ? "Proceso abierto" : "Proceso registrado en marcha, en «" + actual.nombre() + "»";
    if (cotizacion != null) {
      long recibidas = cotizacion.evidencias().stream().filter(e -> evidencias.recibir(p.id(), e)).count();
      hecho = "Proceso abierto desde la cotización " + cotizacion.numero() + ", en «" + actual.nombre() + "»" + (recibidas == 0 ? "" : recibidas == 1 ? ", con 1 archivo" : ", con " + recibidas + " archivos");
    }
    anotar(p.id(), "PROCESO_ABIERTO", hecho, null,
        Map.of("cotizacionId", String.valueOf(s.cotizacionId()), "clienteId", cliente.id().toString(), "esquema", s.esquema(), "tipo", s.tipo().name(), "normas", List.copyOf(normas.keySet()), "paso", actual.name()));
    return detalle(p.id());
  }

  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle editar(UUID id, SolicitudEdicion s) {
    ProcesoCompleto c = abierto(id);
    FilaProceso p = c.proceso();
    Map<String, String> normas = exigirNormas(p.esquema(), s.normas());
    if (s.iniciadoEn().isAfter(hoy())) throw new ReglaNegocioException("FECHA_FUTURA", "El inicio del proceso no puede ser una fecha futura.");
    exigirFechas(s.fase1En(), s.fase2En(), s.fase2Fin());
    boolean cambiaLimite = p.limiteEn() != null && !p.limiteEn().equals(s.limiteEn());
    if (cambiaLimite && vacio(s.motivoLimite())) throw new ReglaNegocioException("FALTA_MOTIVO", "Escribe por qué cambia la fecha límite (p. ej. la prórroga aprobada).");
    procesos.editar(id, s.esperaA(), si(s.remota()), s.iniciadoEn(), s.fase1En(), s.fase2En(), s.fase2Fin(), s.limiteEn(), texto(s.notas()));
    Map<String, FilaNorma> antes = c.normas().stream().collect(Collectors.toMap(FilaNorma::norma, n -> n));
    antes.keySet().stream().filter(n -> !normas.containsKey(n)).forEach(n -> procesos.quitarNorma(id, n));
    Map<String, String> nuevas = new java.util.LinkedHashMap<>(normas);
    nuevas.keySet().removeAll(antes.keySet());
    insertarNormas(p, nuevas, "La empresa");
    normas.forEach((n, edicion) -> { if (antes.containsKey(n) && !antes.get(n).edicion().equals(edicion)) procesos.cambiarEdicion(id, n, edicion); });
    ajustarCondicionales(c, si(s.remota()), normas.size() > 1);
    Map<String, String> nombres = vista.normas();
    String cambios = normas.equals(antes.values().stream().collect(Collectors.toMap(FilaNorma::norma, FilaNorma::edicion))) ? ""
        : ". Normas: " + normas.entrySet().stream().map(n -> nombres.get(VistaProcesos.clave(n.getKey(), n.getValue()))).collect(Collectors.joining(", "));
    if (cambiaLimite) cambios += ". Fecha límite: " + (s.limiteEn() == null ? "sin fecha" : FECHA.format(s.limiteEn())) + " (antes " + FECHA.format(p.limiteEn()) + ")";
    anotar(id, "PROCESO_EDITADO", "Datos actualizados" + cambios, cambiaLimite ? s.motivoLimite().strip() : null, Map.of("normas", List.copyOf(normas.keySet()), "limiteEn", String.valueOf(s.limiteEn())));
    return detalle(id);
  }

  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle esperar(UUID id, Area area) {
    FilaProceso p = abierto(id).proceso();
    if (p.esperaA() != area) {
      procesos.esperar(id, area);
      anotar(id, "PROCESO_ESPERA", "Ahora se espera a: " + area.nombre(), null, Map.of("esperaA", area.name()));
    }
    return detalle(id);
  }

  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle avanzar(UUID id, SolicitudAvance s) {
    ProcesoCompleto c = abierto(id);
    FilaPaso actual = c.actual();
    if (actual.paso() != s.paso()) throw new ConflictoException("PASO_CAMBIADO", "Otra persona ya movió este proceso: ahora está en «" + actual.paso().nombre() + "». Actualiza y revisa.");
    String motivo = texto(s.motivo());
    Instant ahora = reloj.instant();
    if (actual.paso() == Paso.DECISION) {
      exigirDecidir();
      if (s.favorable() == null) throw new ReglaNegocioException("FALTA_RESULTADO", "Indica si la decisión es favorable o no.");
      if (!s.favorable() && motivo == null) throw new ReglaNegocioException("FALTA_MOTIVO", "Escribe el motivo de la decisión desfavorable.");
      procesos.decidir(id, ahora, yo());
      if (!s.favorable()) {
        procesos.cerrar(id, EstadoProceso.RECHAZADO, ahora, yo(), motivo);
        anotar(id, "PROCESO_RECHAZADO", "Decisión desfavorable: proceso cerrado", motivo, Map.of("paso", actual.paso().name()));
        return detalle(id);
      }
    }
    if (si(s.omitir())) {
      if (!Recorrido.omitible(actual.paso(), c.proceso().tipo())) throw new ReglaNegocioException("PASO_OBLIGATORIO", "El paso «" + actual.paso().nombre() + "» no se puede omitir.");
      if (actual.paso() == Paso.FASE1 && motivo == null) throw new ReglaNegocioException("FALTA_MOTIVO", "Escribe por qué la renovación no necesita fase 1.");
      c.formatos().stream().filter(f -> f.paso() == actual.paso() && f.estado() == EstadoFormato.PENDIENTE)
          .forEach(f -> procesos.cambiarFormato(f.id(), EstadoFormato.NO_APLICA, true, "El paso no hizo falta", null, null));
    } else {
      String bloqueo = vista.bloqueo(c);
      if (bloqueo != null) throw new ReglaNegocioException("PAGOS_PENDIENTES", bloqueo);
      List<String> faltan = vista.faltan(c);
      if (!faltan.isEmpty() && motivo == null) throw new ReglaNegocioException("FALTAN_DOCUMENTOS", "Falta: " + String.join(", ", faltan) + ". Para continuar igualmente, escribe el motivo.");
    }
    procesos.terminarPaso(id, actual.paso(), si(s.omitir()) ? EstadoPaso.OMITIDO : EstadoPaso.HECHO, ahora, yo());
    String hecho = si(s.omitir()) ? "No hizo falta «" + actual.paso().nombre() + "»" : actual.paso() == Paso.DECISION ? "Decisión favorable" : "Se completó «" + actual.paso().nombre() + "»";
    int siguiente = c.pasos().indexOf(actual) + 1;
    if (siguiente < c.pasos().size()) {
      Paso paso = c.pasos().get(siguiente).paso();
      procesos.empezarPaso(id, paso, ahora);
      procesos.esperar(id, paso.espera());
      anotar(id, "PROCESO_AVANZADO", hecho + ". Pasa a «" + paso.nombre() + "»", motivo, Map.of("desde", actual.paso().name(), "a", paso.name()));
    } else {
      procesos.cerrar(id, EstadoProceso.TERMINADO, ahora, yo(), null);
      anotar(id, "PROCESO_TERMINADO", hecho + ". Proceso terminado", motivo, Map.of("desde", actual.paso().name()));
    }
    return detalle(id);
  }

  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle retroceder(UUID id, SolicitudRetroceso s) {
    ProcesoCompleto c = abierto(id);
    FilaPaso actual = c.actual(), destino = c.paso(s.paso()).filter(p -> p.orden() < actual.orden()).orElseThrow(() -> new ReglaNegocioException("PASO_INVALIDO", "Elige un paso anterior al actual."));
    boolean deshaceDecision = c.paso(Paso.DECISION).filter(d -> d.estado() == EstadoPaso.HECHO && d.orden() >= destino.orden()).isPresent();
    if (deshaceDecision) exigirDecidir();
    Instant ahora = reloj.instant();
    procesos.vaciarPasosDesde(id, destino.orden());
    procesos.empezarPaso(id, destino.paso(), ahora);
    procesos.esperar(id, destino.paso().espera());
    if (deshaceDecision) procesos.decidir(id, null, null);
    // Lo que dejó de aplicar por omitir un paso vuelve a estar pendiente; lo de auditoría remota o integrada se recalcula
    Set<Paso> vueltos = c.pasos().stream().filter(p -> p.orden() >= destino.orden()).map(FilaPaso::paso).collect(Collectors.toSet());
    c.formatos().stream().filter(f -> vueltos.contains(f.paso()) && f.automatico() && aplica(f.condicion(), c.proceso().remota(), c.integrada()))
        .forEach(f -> procesos.cambiarFormato(f.id(), EstadoFormato.PENDIENTE, false, null, null, null));
    anotar(id, "PROCESO_RETROCEDIDO", "Vuelve de «" + actual.paso().nombre() + "» a «" + destino.paso().nombre() + "»", s.motivo().strip(), Map.of("desde", actual.paso().name(), "a", destino.paso().name()));
    return detalle(id);
  }

  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle cancelar(UUID id, String motivo) {
    abierto(id);
    procesos.cerrar(id, EstadoProceso.CANCELADO, reloj.instant(), yo(), motivo.strip());
    anotar(id, "PROCESO_CANCELADO", "Proceso cancelado", motivo.strip(), Map.of());
    return detalle(id);
  }

  /**vuelve al paso en que se cerró; si había terminado, al último*/
  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle reabrir(UUID id, String motivo) {
    ProcesoCompleto c = bloquear(id);
    if (c.proceso().abierto()) throw new ReglaNegocioException("PROCESO_ABIERTO", "El proceso ya está abierto.");
    if (c.proceso().estado() == EstadoProceso.RECHAZADO) {
      exigirDecidir();
      procesos.decidir(id, null, null);
    }
    try {
      procesos.reabrir(id);
    } catch (DuplicateKeyException e) {
      throw new ReglaNegocioException("PROCESO_REPETIDO", "La empresa ya tiene otro proceso abierto de la misma norma con esta acreditadora.");
    }
    if (c.proceso().estado() == EstadoProceso.TERMINADO) {
      procesos.empezarPaso(id, c.actual().paso(), reloj.instant());
      procesos.esperar(id, c.actual().paso().espera());
    }
    anotar(id, "PROCESO_REABIERTO", "Proceso reabierto en «" + c.actual().paso().nombre() + "»", motivo.strip(), Map.of());
    return detalle(id);
  }

  // ---------- Documentos ----------

  /**cambia el estado de un formato y, en la misma acción, guarda sus archivos*/
  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle registrarFormato(UUID id, UUID formatoId, EstadoFormato estado, String nota, List<ArchivoSubido> archivos) {
    ProcesoCompleto c = abierto(id);
    FilaFormato f = formato(c, formatoId);
    if (estado == EstadoFormato.NO_APLICA && vacio(nota)) throw new ReglaNegocioException("FALTA_MOTIVO", "Escribe por qué no aplica.");
    List<FilaArchivo> previos = archivos.isEmpty() ? List.of() : procesos.archivos(id);
    if (previos.size() + archivos.size() > MAXIMOS_ARCHIVOS) throw new ReglaNegocioException("DEMASIADOS_ARCHIVOS", "Un proceso guarda como máximo " + MAXIMOS_ARCHIVOS + " archivos.");
    Set<String> huellas = new HashSet<>();
    previos.stream().filter(a -> a.vigente() && a.formatoId().equals(formatoId)).forEach(a -> huellas.add(vista.documento(org(), a).sha256()));
    for (ArchivoSubido a : archivos) {
      DocumentoReferencia d = documentos.guardarGenerado(CategoriaDocumento.EVIDENCIA_PROCESO, a.nombre(), a.contenido());
      if (!huellas.add(d.sha256())) throw new ReglaNegocioException("ARCHIVO_REPETIDO", "El archivo «" + d.nombreOriginal() + "» ya está guardado en este documento.");
      procesos.insertarArchivo(id, formatoId, d.id(), yo(), reloj.instant(), null);
    }
    procesos.cambiarFormato(formatoId, estado, false, texto(nota), yo(), reloj.instant());
    String hecho = f.nombre() + ": " + nombre(estado, f.firmaCliente()) + (archivos.isEmpty() ? "" : archivos.size() == 1 ? ", con 1 archivo" : ", con " + archivos.size() + " archivos");
    anotar(id, "PROCESO_DOCUMENTO", hecho, texto(nota), Map.of("documento", formatoId.toString(), "antes", f.estado().name(), "ahora", estado.name(), "archivos", archivos.stream().map(ArchivoSubido::nombre).toList()));
    return detalle(id);
  }

  /**para lo que el catálogo no prevé (p. ej. un documento que pidió India)*/
  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle agregarFormato(UUID id, SolicitudFormato s) {
    ProcesoCompleto c = abierto(id);
    if (c.paso(s.paso()).isEmpty()) throw new ReglaNegocioException("PASO_AJENO", "Ese paso no es de este recorrido.");
    String nombre = s.nombre().strip();
    if (c.formatos().stream().anyMatch(f -> f.paso() == s.paso() && f.nombre().equalsIgnoreCase(nombre))) throw new ReglaNegocioException("DOCUMENTO_REPETIDO", "Ese paso ya tiene un documento con ese nombre.");
    if (c.formatos().size() >= 100) throw new ReglaNegocioException("DEMASIADOS_DOCUMENTOS", "El proceso ya tiene demasiados documentos.");
    procesos.insertarFormato(new FilaFormato(id, UUID.randomUUID(), null, s.paso(), 900, texto(s.codigo()), nombre, texto(s.version()), si(s.firmaCliente()), null, EstadoFormato.PENDIENTE, false, null, null, null));
    anotar(id, "PROCESO_DOCUMENTO_AGREGADO", "Documento agregado en «" + s.paso().nombre() + "»: " + nombre, null, Map.of("paso", s.paso().name(), "nombre", nombre));
    return detalle(id);
  }

  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle retirarArchivo(UUID id, UUID archivoId, String motivo) {
    abierto(id);
    FilaArchivo a = archivo(id, archivoId);
    if (!procesos.retirarArchivo(id, archivoId, yo(), reloj.instant(), motivo.strip())) throw new ReglaNegocioException("ARCHIVO_RETIRADO", "El archivo ya estaba retirado.");
    String nombre = vista.documento(org(), a).nombreOriginal();
    anotar(id, "PROCESO_ARCHIVO_RETIRADO", "Archivo retirado: " + nombre, motivo.strip(), Map.of("archivo", archivoId.toString()));
    return detalle(id);
  }

  /**también los retirados: se conservan justamente para poder verlos*/
  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('procesos:leer')")
  public Descarga descargar(UUID id, UUID archivoId) {
    cargar(id);
    FilaArchivo a = archivo(id, archivoId);
    if (vista.reservado(a)) throw new OperacionNoPermitidaException("ARCHIVO_RESERVADO", "Este archivo lleva precios: lo descarga quien puede ver cotizaciones.");
    DocumentoReferencia d = vista.documento(org(), a);
    return new Descarga(d.nombreOriginal(), d.tipoContenido(), documentos.leerContenido(org(), a.documentoId()));
  }

  // ---------- Pagos e IAF ----------

  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle registrarPago(UUID id, int numero, SolicitudPago s) {
    ProcesoCompleto c = abierto(id);
    FilaPago p = c.pagos().stream().filter(x -> x.numero() == numero).findFirst().orElseThrow(() -> new RecursoNoEncontradoException("Pago", numero));
    if (s.pagadoEn() != null && s.pagadoEn().isAfter(hoy())) throw new ReglaNegocioException("FECHA_FUTURA", "La fecha del pago no puede ser futura.");
    procesos.cambiarPago(id, numero, s.venceEn(), s.pagadoEn(), yo());
    String hecho = Objects.equals(p.pagadoEn(), s.pagadoEn()) ? "vencimiento " + (s.venceEn() == null ? "según la regla" : FECHA.format(s.venceEn()))
        : s.pagadoEn() == null ? "vuelve a estar pendiente" : "conforme el " + FECHA.format(s.pagadoEn());
    anotar(id, "PROCESO_PAGO", p.concepto() + ": " + hecho, null, Map.of("pago", numero, "pagadoEn", String.valueOf(s.pagadoEn()), "venceEn", String.valueOf(s.venceEn())));
    return detalle(id);
  }

  @Transactional
  @PreAuthorize("hasAuthority('procesos:gestionar')")
  public ProcesoDetalle marcarIaf(UUID id, String norma, SolicitudIaf s) {
    ProcesoCompleto c = abierto(id);
    FilaNorma n = c.normas().stream().filter(x -> x.norma().equals(norma)).findFirst().orElseThrow(() -> new RecursoNoEncontradoException("Norma", norma));
    if (c.proceso().tipo().esVigilancia()) throw new ReglaNegocioException("SIN_PUBLICACION", "Una vigilancia no emite certificado: no hay nada que subir al IAF.");
    if (s.en() != null && s.en().isAfter(hoy())) throw new ReglaNegocioException("FECHA_FUTURA", "La fecha del IAF no puede ser futura.");
    procesos.marcarIaf(id, norma, s.en(), texto(s.enlace()), yo());
    String nombre = vista.normas().get(VistaProcesos.clave(n.norma(), n.edicion()));
    anotar(id, "PROCESO_IAF", nombre + (s.en() == null ? ": se quita la marca del IAF" : ": subido al IAF el " + FECHA.format(s.en())), null, Map.of("norma", norma, "en", String.valueOf(s.en())));
    return detalle(id);
  }

  // ---------- Interno ----------

  private static final java.time.format.DateTimeFormatter FECHA = java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy");

  /**una cotización abre un proceso por acreditadora, y cada norma cotizada va en uno solo*/
  private CotizacionAceptada exigirCotizacion(UUID id, ClienteReferencia cliente, Set<String> normas) {
    if (!actorActual.tienePermiso("cotizaciones:leer")) throw new OperacionNoPermitidaException("COTIZACION_RESERVADA", "Lo abre quien puede ver cotizaciones.");
    CotizacionAceptada c = cotizaciones.exigirAceptada(org(), id);
    if (!c.clienteId().equals(cliente.id())) throw new ReglaNegocioException("COTIZACION_AJENA", "La cotización " + c.numero() + " es de otra empresa.");
    Map<String, String> nombres = vista.normas();
    if (!c.normas().containsAll(normas)) {
      throw new ReglaNegocioException("NORMA_NO_COTIZADA", "La cotización " + c.numero() + " no incluye " + normas.stream().filter(n -> !c.normas().contains(n)).map(nombres::get).collect(Collectors.joining(", ")) + ".");
    }
    String repetidas = procesos.deCotizaciones(org(), List.of(id)).stream().flatMap(p -> p.normas().stream()).map(FilaNorma::norma).filter(normas::contains).distinct().map(nombres::get).collect(Collectors.joining(", "));
    if (!repetidas.isEmpty()) throw new ReglaNegocioException("PROCESO_REPETIDO", "La cotización " + c.numero() + " ya tiene un proceso de " + repetidas + ".");
    return c;
  }

  private Map<String, String> exigirNormas(String esquema, List<NormaSolicitada> pedidas) {
    Map<String, String> normas = new java.util.LinkedHashMap<>();
    for (NormaSolicitada n : pedidas) {
      if (catalogos.buscarEdicion(n.codigo(), n.edicion()).isEmpty()) throw new ReglaNegocioException("NORMA_DESCONOCIDA", "La norma " + n.codigo() + ":" + n.edicion() + " no está en el catálogo.");
      catalogos.exigirNormaDelEsquema(esquema, n.codigo(), n.edicion());
      if (normas.put(n.codigo(), n.edicion()) != null) throw new ReglaNegocioException("NORMA_REPETIDA", "La misma norma está dos veces.");
    }
    return normas;
  }

  private void insertarNormas(FilaProceso p, Map<String, String> normas, String empresa) {
    if (normas.isEmpty()) return;
    Map<String, String> nombres = vista.normas();
    List<String> ocupadas = procesos.normasAbiertas(p.clienteId(), p.esquema(), normas.keySet());
    if (!ocupadas.isEmpty()) throw repetido(empresa, ocupadas.stream().map(nombres::get).collect(Collectors.joining(", ")), p.esquema());
    try {
      normas.forEach((n, edicion) -> procesos.insertarNorma(p, n, edicion));
    } catch (DuplicateKeyException e) {
      throw repetido(empresa, "esa norma", p.esquema());
    }
  }

  private static ReglaNegocioException repetido(String empresa, String normas, String esquema) {
    return new ReglaNegocioException("PROCESO_REPETIDO", empresa + " ya tiene un proceso abierto de " + normas + " con " + VistaProcesos.nombreCorto(esquema) + ".");
  }

  private static void exigirFechas(LocalDate fase1, LocalDate fase2, LocalDate fin) {
    if (fin != null && fase2 == null) throw new ReglaNegocioException("FECHAS_AUDITORIA", "Indica el primer día de la auditoría, no solo el último.");
    if (fin != null && fin.isBefore(fase2)) throw new ReglaNegocioException("FECHAS_AUDITORIA", "El último día de la auditoría no puede ser anterior al primero.");
    if (fase1 != null && fase2 != null && fase2.isBefore(fase1)) throw new ReglaNegocioException("FECHAS_AUDITORIA", "La fase 2 no puede ser anterior a la fase 1.");
  }

  /**al cambiar a remota o agregar una norma, los formatos que dependen de eso dejan de aplicar o vuelven a pedirse*/
  private void ajustarCondicionales(ProcesoCompleto c, boolean remota, boolean integrada) {
    for (FilaFormato f : c.formatos()) {
      if (f.condicion() != Condicion.REMOTA && f.condicion() != Condicion.INTEGRADA) continue;
      boolean aplica = aplica(f.condicion(), remota, integrada);
      boolean omitido = c.paso(f.paso()).filter(p -> p.estado() == EstadoPaso.OMITIDO).isPresent();
      if (aplica && f.automatico() && !omitido) procesos.cambiarFormato(f.id(), EstadoFormato.PENDIENTE, false, null, null, null);
      if (!aplica && f.estado() == EstadoFormato.PENDIENTE) procesos.cambiarFormato(f.id(), EstadoFormato.NO_APLICA, true, noAplica(f.condicion()), null, null);
    }
  }

  private static boolean aplica(Condicion condicion, boolean remota, boolean integrada) { return condicion == null || condicion.aplica(remota, integrada); }

  private static String noAplica(Condicion condicion) { return condicion == Condicion.REMOTA ? "La auditoría no es remota" : "Es una sola norma"; }

  static String nombre(EstadoFormato estado, boolean firmaCliente) {
    return switch (estado) {
      case PENDIENTE -> "pendiente";
      case ENVIADO -> "enviado";
      case LISTO -> firmaCliente ? "recibido firmado" : "listo";
      case NO_APLICA -> "no aplica";
    };
  }

  private void exigirDecidir() {
    if (!actorActual.tienePermiso(DECIDIR)) throw new OperacionNoPermitidaException("DECISION_RESERVADA", "La decisión la registra Jefatura técnica.");
  }

  private void anotar(UUID id, String accion, String hecho, String motivo, Map<String, ?> datos) {
    procesos.anotar(id, reloj.instant(), yo(), hecho, motivo);
    bitacora.registrar(EntradaBitacora.accion(accion).entidad(ENTIDAD, id).motivo(motivo).estadoNuevo(datos));
  }

  private static FilaFormato formato(ProcesoCompleto c, UUID id) { return c.formatos().stream().filter(f -> f.id().equals(id)).findFirst().orElseThrow(() -> new RecursoNoEncontradoException("Documento", id)); }

  private FilaArchivo archivo(UUID id, UUID archivoId) { return procesos.archivos(id).stream().filter(a -> a.id().equals(archivoId)).findFirst().orElseThrow(() -> new RecursoNoEncontradoException("Archivo", archivoId)); }

  private ProcesoCompleto abierto(UUID id) {
    ProcesoCompleto c = bloquear(id);
    if (!c.proceso().abierto()) throw new ReglaNegocioException("PROCESO_CERRADO", "El proceso está cerrado. Reábrelo para cambiarlo.");
    return c;
  }

  private ProcesoCompleto bloquear(UUID id) { return procesos.bloquear(org(), id).orElseThrow(() -> new RecursoNoEncontradoException("Proceso", id)); }

  private ProcesoCompleto cargar(UUID id) { return procesos.buscar(org(), id).orElseThrow(() -> new RecursoNoEncontradoException("Proceso", id)); }

  private ProcesoDetalle detalle(UUID id) { return vista.detalle(org(), cargar(id)); }

  /**en la solicitud, omitir el dato es decir que no*/
  private static boolean si(Boolean b) { return Boolean.TRUE.equals(b); }

  private static boolean vacio(String s) { return s == null || s.isBlank(); }

  private static String texto(String s) { return vacio(s) ? null : s.strip(); }

  private LocalDate hoy() { return LocalDate.now(reloj); }

  private UUID org() { return actorActual.requerido().organizacionId(); }

  private UUID yo() { return actorActual.requerido().id(); }
}
