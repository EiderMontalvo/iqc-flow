package pe.com.iqc.flow.cotizaciones.application;

import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.com.iqc.flow.compartido.bitacora.Bitacora;
import pe.com.iqc.flow.compartido.bitacora.EntradaBitacora;
import pe.com.iqc.flow.compartido.domain.RecursoNoEncontradoException;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import pe.com.iqc.flow.compartido.seguridad.ActorActual;
import pe.com.iqc.flow.compartido.seguridad.UsuarioAutenticado;
import pe.com.iqc.flow.cotizaciones.ConsultaCotizaciones.EvidenciaVigente;
import pe.com.iqc.flow.cotizaciones.SeguimientoEnProcesos;
import pe.com.iqc.flow.cotizaciones.SeguimientoEnProcesos.ProcesoDeCotizacion;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.Evidencia;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.EvidenciasCotizacion;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.Referencia;
import pe.com.iqc.flow.cotizaciones.domain.Cotizacion;
import pe.com.iqc.flow.cotizaciones.domain.EstadoCotizacion;
import pe.com.iqc.flow.cotizaciones.domain.TipoEvidencia;
import pe.com.iqc.flow.cotizaciones.infrastructure.CotizacionRepository;
import pe.com.iqc.flow.cotizaciones.infrastructure.RepositorioEvidencias;
import pe.com.iqc.flow.cotizaciones.infrastructure.RepositorioEvidencias.FilaEvidencia;
import pe.com.iqc.flow.documentos.CategoriaDocumento;
import pe.com.iqc.flow.documentos.ServicioDocumentos;
import pe.com.iqc.flow.documentos.ServicioDocumentos.DocumentoReferencia;
import pe.com.iqc.flow.identidad.DirectorioUsuarios;
import pe.com.iqc.flow.identidad.UsuarioResumen;

/**
 *las pruebas de lo que pasó con una cotización (solicitud, cálculo de días, propuesta, respuesta, contrato), para las auditorías que
 *recibe IQC. Se agregan en cualquier estado, también con la cotización ya cerrada; nada se borra: se retira con motivo y queda a la vista
 */
@Service
public class ServicioEvidencias {
  private static final int MAXIMAS = 100;
  private static final DateTimeFormatter FECHA = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

  private final CotizacionRepository cotizaciones;
  private final RepositorioEvidencias evidencias;
  private final ServicioDocumentos documentos;
  private final DirectorioUsuarios usuarios;
  private final SeguimientoEnProcesos procesos;
  private final ActorActual actorActual;
  private final Bitacora bitacora;
  private final Clock reloj;

  public ServicioEvidencias(CotizacionRepository cotizaciones, RepositorioEvidencias evidencias, ServicioDocumentos documentos, DirectorioUsuarios usuarios, SeguimientoEnProcesos procesos, ActorActual actorActual,
      Bitacora bitacora, Clock reloj) {
    this.cotizaciones = cotizaciones;
    this.evidencias = evidencias;
    this.documentos = documentos;
    this.usuarios = usuarios;
    this.procesos = procesos;
    this.actorActual = actorActual;
    this.bitacora = bitacora;
    this.reloj = reloj;
  }

  /**un archivo tal como lo subió la persona*/
  public record Archivo(String nombre, byte[] contenido) {
    /**el texto que se pegó en vez de subir un archivo*/
    public static Archivo deTexto(String nombre, String texto) { return new Archivo(nombre, texto.getBytes(StandardCharsets.UTF_8)); }
  }

  public record Descarga(String nombre, String tipo, byte[] contenido) {
  }

  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('cotizaciones:leer')")
  public EvidenciasCotizacion listar(UUID cotizacionId) { return respuesta(cargar(cotizacionId)); }

  @Transactional
  @PreAuthorize("hasAuthority('cotizaciones:gestionar')")
  public EvidenciasCotizacion agregar(UUID cotizacionId, TipoEvidencia tipo, String descripcion, Archivo archivo) {
    Cotizacion c = cargar(cotizacionId);
    guardar(c, tipo, descripcion, archivo);
    return respuesta(c);
  }

  /**dentro de la transacción de quien llama: si el archivo no se puede guardar, tampoco queda lo demás*/
  void guardar(Cotizacion c, TipoEvidencia tipo, String descripcion, Archivo archivo) {
    UsuarioAutenticado actor = actorActual.requerido();
    List<FilaEvidencia> previas = evidencias.listar(c.getOrganizacionId(), c.getId());
    if (previas.size() >= MAXIMAS) throw new ReglaNegocioException("DEMASIADAS_EVIDENCIAS", "Una cotización guarda como máximo " + MAXIMAS + " evidencias.");
    DocumentoReferencia d = documentos.guardarGenerado(CategoriaDocumento.EVIDENCIA_COTIZACION, archivo.nombre(), archivo.contenido());
    if (previas.stream().filter(e -> e.vigente() && e.tipo() == tipo).anyMatch(e -> documento(c, e).sha256().equals(d.sha256()))) {
      throw new ReglaNegocioException("EVIDENCIA_REPETIDA", "El archivo «" + d.nombreOriginal() + "» ya está guardado como «" + tipo.nombre() + "».");
    }
    Instant ahora = reloj.instant();
    UUID id = evidencias.guardar(c.getOrganizacionId(), c.getId(), d.id(), tipo, descripcion == null || descripcion.isBlank() ? null : descripcion.strip(), actor.id(), ahora);
    procesos.evidenciaAgregada(c.getOrganizacionId(), c.getId(), new EvidenciaVigente(id, tipo.name(), d.id(), actor.id(), ahora));
    bitacora.registrar(EntradaBitacora.accion("EVIDENCIA_AGREGADA").entidad(ServicioCotizaciones.ENTIDAD, c.getId())
        .estadoNuevo(Map.of("evidencia", id.toString(), "tipo", tipo.name(), "archivo", d.nombreOriginal(), "sha256", d.sha256())));
  }

  /**la copia de una cotización responde a la misma solicitud: se lleva esa evidencia, con quién y cuándo la subió*/
  void copiarSolicitud(Cotizacion origen, Cotizacion copia) {
    for (FilaEvidencia e : evidencias.listar(origen.getOrganizacionId(), origen.getId())) {
      if (e.vigente() && e.tipo() == TipoEvidencia.SOLICITUD) evidencias.guardar(copia.getOrganizacionId(), copia.getId(), e.documentoId(), e.tipo(), e.descripcion(), e.subidaPor(), e.subidaEn());
    }
  }

  /**al eliminar un borrador: quita sus vínculos de evidencia (los archivos quedan: una copia puede compartirlos). Devuelve cuántos*/
  int quitarDeBorrador(Cotizacion borrador) { return evidencias.quitarTodas(borrador.getOrganizacionId(), borrador.getId()); }

  @Transactional
  @PreAuthorize("hasAuthority('cotizaciones:gestionar')")
  public EvidenciasCotizacion retirar(UUID cotizacionId, UUID evidenciaId, String motivo) {
    Cotizacion c = cargar(cotizacionId);
    FilaEvidencia e = evidencia(c, evidenciaId);
    UUID por = actorActual.requerido().id();
    Instant ahora = reloj.instant();
    if (!evidencias.retirar(c.getOrganizacionId(), c.getId(), evidenciaId, por, ahora, motivo.strip())) {
      throw new ReglaNegocioException("EVIDENCIA_RETIRADA", "La evidencia ya estaba retirada.");
    }
    procesos.evidenciaRetirada(c.getOrganizacionId(), evidenciaId, por, ahora, motivo.strip());
    bitacora.registrar(EntradaBitacora.accion("EVIDENCIA_RETIRADA").entidad(ServicioCotizaciones.ENTIDAD, c.getId()).motivo(motivo.strip())
        .estadoAnterior(Map.of("evidencia", evidenciaId.toString(), "tipo", e.tipo().name(), "archivo", documento(c, e).nombreOriginal())));
    return respuesta(c);
  }

  /**también las retiradas: se conservan justamente para poder verlas*/
  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('cotizaciones:leer')")
  public Descarga descargar(UUID cotizacionId, UUID evidenciaId) {
    Cotizacion c = cargar(cotizacionId);
    FilaEvidencia e = evidencia(c, evidenciaId);
    DocumentoReferencia d = documento(c, e);
    return new Descarga(d.nombreOriginal(), d.tipoContenido(), documentos.leerContenido(c.getOrganizacionId(), e.documentoId()));
  }

  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('cotizaciones:leer')")
  public String nombreZip(UUID cotizacionId) {
    Cotizacion c = cargar(cotizacionId);
    if (evidencias.listar(c.getOrganizacionId(), c.getId()).stream().noneMatch(FilaEvidencia::vigente)) throw new ReglaNegocioException("SIN_EVIDENCIAS", "La cotización aún no tiene evidencias.");
    return c.getNumero() + " evidencias.zip";
  }

  /**las vigentes en una carpeta por tipo, más un índice en Excel con todas (las retiradas, con su motivo). Lee los archivos de uno en uno*/
  @Transactional
  @PreAuthorize("hasAuthority('cotizaciones:leer')")
  public void escribirZip(UUID cotizacionId, OutputStream salida) {
    Cotizacion c = cargar(cotizacionId);
    List<Evidencia> todas = respuesta(c).evidencias();
    bitacora.registrar(EntradaBitacora.accion("EVIDENCIAS_DESCARGADAS").entidad(ServicioCotizaciones.ENTIDAD, c.getId()));
    Map<UUID, UUID> documentoDe = new HashMap<>();
    evidencias.listar(c.getOrganizacionId(), c.getId()).forEach(e -> documentoDe.put(e.id(), e.documentoId()));
    try {
      ZipOutputStream zip = new ZipOutputStream(salida, StandardCharsets.UTF_8);
      Map<UUID, String> rutas = new HashMap<>();
      Map<TipoEvidencia, Integer> numero = new HashMap<>();
      for (Evidencia e : todas) {
        if (e.retiradaEn() != null) continue;
        // El número delante evita que dos archivos con el mismo nombre se pisen
        String ruta = "%d. %s/%02d %s".formatted(e.tipo().ordinal() + 1, e.tipo().nombre(), numero.merge(e.tipo(), 1, Integer::sum), e.nombre());
        rutas.put(e.id(), ruta);
        zip.putNextEntry(new ZipEntry(ruta));
        zip.write(documentos.leerContenido(c.getOrganizacionId(), documentoDe.get(e.id())));
        zip.closeEntry();
      }
      zip.putNextEntry(new ZipEntry("Índice " + c.getNumero() + ".xlsx"));
      escribirIndice(todas, rutas, zip);
      zip.closeEntry();
      zip.finish();
    } catch (IOException e) {
      throw new UncheckedIOException("No se pudo armar el ZIP de evidencias", e);
    }
  }

  private void escribirIndice(List<Evidencia> todas, Map<UUID, String> rutas, OutputStream salida) throws IOException {
    try (XSSFWorkbook libro = new XSSFWorkbook()) {
      Sheet hoja = libro.createSheet("Evidencias");
      Font negrita = libro.createFont();
      negrita.setBold(true);
      CellStyle titulo = libro.createCellStyle();
      titulo.setFont(negrita);
      fila(hoja, 0, titulo, "Tipo", "Archivo", "Descripción", "Subida por", "Fecha (Lima)", "Estado", "Motivo del retiro", "Huella SHA-256");
      int n = 1;
      for (Evidencia e : todas) {
        fila(hoja, n++, null, e.tipo().nombre(), rutas.getOrDefault(e.id(), e.nombre()), e.descripcion(), e.subidaPor().nombre(), fecha(e.subidaEn()),
            e.retiradaEn() == null ? "Vigente" : "Retirada el " + fecha(e.retiradaEn()) + " por " + e.retiradaPor().nombre(), e.motivoRetiro(), e.sha256());
      }
      int[] anchos = {26, 60, 40, 28, 18, 44, 40, 68};
      for (int i = 0; i < anchos.length; i++) hoja.setColumnWidth(i, anchos[i] * 256);
      hoja.createFreezePane(0, 1);
      java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream(); // POI cierra la salida que recibe
      libro.write(bytes);
      bytes.writeTo(salida);
    }
  }

  private static void fila(Sheet hoja, int numero, CellStyle estilo, String... valores) {
    Row fila = hoja.createRow(numero);
    for (int i = 0; i < valores.length; i++) {
      var celda = fila.createCell(i);
      celda.setCellValue(valores[i] == null ? "" : valores[i]);
      if (estilo != null) celda.setCellStyle(estilo);
    }
  }

  private String fecha(Instant i) { return FECHA.format(i.atZone(reloj.getZone())); }

  /**cuántas evidencias esperadas faltan en cada cotización, para la lista*/
  Map<UUID, Integer> faltantes(UUID org, Collection<Cotizacion> lista) {
    Map<UUID, Set<TipoEvidencia>> hay = evidencias.tiposVigentes(org, lista.stream().map(Cotizacion::getId).toList());
    Map<UUID, List<ProcesoDeCotizacion>> abiertos = procesos.procesos(org, lista.stream().map(Cotizacion::getId).toList());
    Map<UUID, Integer> salida = new HashMap<>();
    lista.forEach(c -> salida.put(c.getId(), faltan(c.getEstado(), hay.getOrDefault(c.getId(), Set.of()), abiertos.get(c.getId())).size()));
    return salida;
  }

  /**con el proceso abierto, el contrato se sigue allí y aquí ya no se echa en falta*/
  private static List<TipoEvidencia> faltan(EstadoCotizacion estado, Set<TipoEvidencia> hay, List<ProcesoDeCotizacion> procesos) {
    boolean contratoAparte = procesos != null && procesos.stream().anyMatch(ProcesoDeCotizacion::llevaContrato);
    return TipoEvidencia.esperadasEn(estado).stream().filter(t -> !hay.contains(t) && !(contratoAparte && t == TipoEvidencia.CONTRATO)).toList();
  }

  private EvidenciasCotizacion respuesta(Cotizacion c) {
    List<FilaEvidencia> filas = evidencias.listar(c.getOrganizacionId(), c.getId());
    Set<UUID> personas = new HashSet<>();
    Set<TipoEvidencia> hay = new HashSet<>();
    for (FilaEvidencia e : filas) {
      personas.add(e.subidaPor());
      if (e.vigente()) hay.add(e.tipo()); else personas.add(e.retiradaPor());
    }
    Map<UUID, UsuarioResumen> nombres = usuarios.buscarPorIds(c.getOrganizacionId(), personas);
    List<Evidencia> salida = new ArrayList<>();
    for (FilaEvidencia e : filas) {
      DocumentoReferencia d = documento(c, e);
      salida.add(new Evidencia(e.id(), e.tipo(), d.nombreOriginal(), d.tipoContenido(), d.tamanoBytes(), d.sha256(), e.descripcion(), persona(nombres, e.subidaPor()), e.subidaEn(),
          e.vigente() ? null : persona(nombres, e.retiradaPor()), e.retiradaEn(), e.motivoRetiro()));
    }
    return new EvidenciasCotizacion(salida, faltan(c.getEstado(), hay, procesos.procesos(c.getOrganizacionId(), List.of(c.getId())).get(c.getId())));
  }

  private static Referencia persona(Map<UUID, UsuarioResumen> nombres, UUID id) {
    UsuarioResumen u = nombres.get(id);
    return new Referencia(id, u == null ? "Usuario no disponible" : u.nombre());
  }

  private DocumentoReferencia documento(Cotizacion c, FilaEvidencia e) { return documentos.exigir(c.getOrganizacionId(), e.documentoId(), CategoriaDocumento.EVIDENCIA_COTIZACION); }

  private FilaEvidencia evidencia(Cotizacion c, UUID id) {
    return evidencias.listar(c.getOrganizacionId(), c.getId()).stream().filter(e -> e.id().equals(id)).findFirst().orElseThrow(() -> new RecursoNoEncontradoException("Evidencia", id));
  }

  private Cotizacion cargar(UUID id) {
    return cotizaciones.findByIdAndOrganizacionId(id, actorActual.requerido().organizacionId()).orElseThrow(() -> new RecursoNoEncontradoException("Cotización", id));
  }
}
