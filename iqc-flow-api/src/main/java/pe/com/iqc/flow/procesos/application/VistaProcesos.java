package pe.com.iqc.flow.procesos.application;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import pe.com.iqc.flow.catalogos.ServicioCatalogos;
import pe.com.iqc.flow.catalogos.ServicioCatalogos.EsquemaCatalogo;
import pe.com.iqc.flow.clientes.ClienteReferencia;
import pe.com.iqc.flow.clientes.ConsultaClientes;
import pe.com.iqc.flow.compartido.seguridad.ActorActual;
import pe.com.iqc.flow.cotizaciones.ConsultaCotizaciones;
import pe.com.iqc.flow.documentos.CategoriaDocumento;
import pe.com.iqc.flow.documentos.ServicioDocumentos;
import pe.com.iqc.flow.documentos.ServicioDocumentos.DocumentoReferencia;
import pe.com.iqc.flow.identidad.DirectorioUsuarios;
import pe.com.iqc.flow.identidad.UsuarioResumen;
import pe.com.iqc.flow.procesos.application.DtosProcesos.Archivo;
import pe.com.iqc.flow.procesos.application.DtosProcesos.ClienteProceso;
import pe.com.iqc.flow.procesos.application.DtosProcesos.CotizacionOrigen;
import pe.com.iqc.flow.procesos.application.DtosProcesos.Formato;
import pe.com.iqc.flow.procesos.application.DtosProcesos.Hecho;
import pe.com.iqc.flow.procesos.application.DtosProcesos.Norma;
import pe.com.iqc.flow.procesos.application.DtosProcesos.Pago;
import pe.com.iqc.flow.procesos.application.DtosProcesos.PasoProceso;
import pe.com.iqc.flow.procesos.application.DtosProcesos.ProcesoDetalle;
import pe.com.iqc.flow.procesos.application.DtosProcesos.ProcesoResumen;
import pe.com.iqc.flow.procesos.domain.Paso;
import pe.com.iqc.flow.procesos.domain.Plazos;
import pe.com.iqc.flow.procesos.domain.Plazos.Fechas;
import pe.com.iqc.flow.procesos.domain.Plazos.Plazo;
import pe.com.iqc.flow.procesos.domain.Recorrido;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaArchivo;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaFormato;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaHistorial;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaNorma;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaPago;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaPaso;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaProceso;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.ProcesoCompleto;

/**arma lo que ve el panel: nombres, pagos con su fecha, plazos y lo que falta*/
@Component
class VistaProcesos {
  private static final Set<String> SIN_PRECIOS = Set.of("SOLICITUD", "CALCULO_DIAS");

  private final RepositorioProcesos procesos;
  private final ConsultaClientes clientes;
  private final ServicioCatalogos catalogos;
  private final ServicioDocumentos documentos;
  private final DirectorioUsuarios usuarios;
  private final ConsultaCotizaciones cotizaciones;
  private final ActorActual actorActual;
  private final Clock reloj;

  VistaProcesos(RepositorioProcesos procesos, ConsultaClientes clientes, ServicioCatalogos catalogos, ServicioDocumentos documentos, DirectorioUsuarios usuarios, ConsultaCotizaciones cotizaciones,
      ActorActual actorActual, Clock reloj) {
    this.procesos = procesos;
    this.clientes = clientes;
    this.catalogos = catalogos;
    this.documentos = documentos;
    this.usuarios = usuarios;
    this.cotizaciones = cotizaciones;
    this.actorActual = actorActual;
    this.reloj = reloj;
  }

  /**el documento de un archivo: subido al proceso o compartido con la cotización de la que vino*/
  DocumentoReferencia documento(UUID org, FilaArchivo a) { return documentos.exigir(org, a.documentoId(), a.deCotizacion() ? CategoriaDocumento.EVIDENCIA_COTIZACION : CategoriaDocumento.EVIDENCIA_PROCESO); }

  /**propuesta, respuesta y contrato llevan precios: solo para quien ve cotizaciones (ADR-060). La solicitud y los días los necesita Operaciones*/
  boolean reservado(FilaArchivo a) { return a.deCotizacion() && !SIN_PRECIOS.contains(a.evidenciaTipo()) && !actorActual.tienePermiso("cotizaciones:leer"); }

  List<ProcesoResumen> resumenes(UUID org, Collection<ProcesoCompleto> lista) {
    Map<UUID, ClienteReferencia> empresas = clientes.buscarPorIds(org, lista.stream().map(c -> c.proceso().clienteId()).collect(Collectors.toSet()));
    Map<String, String> esquemas = esquemas(), normas = normas();
    return lista.stream().map(c -> resumen(c, empresas.get(c.proceso().clienteId()), esquemas, normas)).toList();
  }

  ProcesoDetalle detalle(UUID org, ProcesoCompleto c) {
    FilaProceso p = c.proceso();
    ProcesoResumen resumen = resumenes(org, List.of(c)).getFirst();
    List<FilaArchivo> archivos = procesos.archivos(p.id());
    List<FilaHistorial> historial = procesos.historial(p.id());
    Function<UUID, String> nombre = nombres(org, c, archivos, historial);
    Map<UUID, List<Archivo>> porFormato = archivos.stream().collect(Collectors.groupingBy(FilaArchivo::formatoId, Collectors.mapping(a -> {
      DocumentoReferencia d = documento(org, a);
      return new Archivo(a.id(), d.nombreOriginal(), d.tamanoBytes(), nombre.apply(a.subidoPor()), a.subidoEn(), nombre.apply(a.retiradoPor()), a.retiradoEn(), a.motivoRetiro(), a.deCotizacion(), reservado(a));
    }, Collectors.toList())));
    List<PasoProceso> pasos = c.pasos().stream().map(x -> new PasoProceso(x.paso(), x.paso().nombre(), x.estado(), x.desde(), x.hasta(), nombre.apply(x.hechoPor()), Recorrido.omitible(x.paso(), p.tipo()),
        c.formatos().stream().filter(f -> f.paso() == x.paso()).map(f -> new Formato(f.id(), f.codigo(), f.nombre(), f.version(), f.firmaCliente(), f.condicion(), f.estado(), f.falta(), f.nota(),
            nombre.apply(f.actualizadoPor()), f.actualizadoEn(), porFormato.getOrDefault(f.id(), List.of()))).toList())).toList();
    return new ProcesoDetalle(resumen, pasos, pagos(c), p.abierto() ? plazos(c) : List.of(), p.abierto() ? faltan(c) : List.of(), p.abierto() ? bloqueo(c) : null, p.remota(), p.fase1En(), p.fase2En(), p.fase2Fin(),
        p.limiteEn(), p.notas(), nombre.apply(p.decididoPor()), p.decididoEn(), nombre.apply(p.creadoPor()), p.creadoEn(),
        p.cotizacionId() == null ? null : cotizaciones.numero(org, p.cotizacionId()).map(n -> new CotizacionOrigen(p.cotizacionId(), n)).orElse(null),
        historial.stream().map(h -> new Hecho(h.en(), nombre.apply(h.por()), h.hecho(), h.motivo())).toList());
  }

  /**lo que falta para dar por completo el paso actual. La decisión revisa el expediente entero (DDC-FRM-008); la publicación, que esté en los dos sitios*/
  List<String> faltan(ProcesoCompleto c) {
    FilaPaso actual = c.actual();
    Map<Paso, Integer> orden = c.pasos().stream().collect(Collectors.toMap(FilaPaso::paso, FilaPaso::orden));
    List<String> faltan = new ArrayList<>(c.formatos().stream()
        .filter(f -> f.falta() && (f.paso() == actual.paso() || (actual.paso() == Paso.DECISION && orden.get(f.paso()) < actual.orden())))
        .sorted(Comparator.comparing((FilaFormato f) -> orden.get(f.paso())).thenComparing(FilaFormato::orden))
        .map(f -> f.paso() == actual.paso() ? f.nombre() : f.nombre() + " (" + f.paso().nombre().toLowerCase(java.util.Locale.ROOT) + ")").toList());
    if (actual.paso() == Paso.PUBLICACION) {
      Map<String, String> normas = normas();
      for (FilaNorma n : c.normas()) {
        if (n.iqcCoreEn() == null) faltan.add("Publicar en IQC Core: " + normas.get(clave(n.norma(), n.edicion())));
        if (n.iafEn() == null) faltan.add("Subir al IAF: " + normas.get(clave(n.norma(), n.edicion())));
      }
    }
    return faltan;
  }

  /**nulo si el paso actual se puede completar*/
  String bloqueo(ProcesoCompleto c) {
    if (!c.actual().paso().exigePagos()) return null;
    List<String> pendientes = c.pagos().stream().filter(p -> p.pagadoEn() == null).map(FilaPago::concepto).toList();
    return pendientes.isEmpty() ? null : "No se puede completar la entrega sin los pagos conformes. Falta: " + String.join(" y ", pendientes) + ".";
  }

  private ProcesoResumen resumen(ProcesoCompleto c, ClienteReferencia cliente, Map<String, String> esquemas, Map<String, String> normas) {
    FilaProceso p = c.proceso();
    FilaPaso actual = c.actual();
    List<Pago> pagos = pagos(c);
    List<Plazo> plazos = new ArrayList<>(plazos(c));
    pagos.stream().filter(x -> x.pagadoEn() == null && x.venceEn() != null).forEach(x -> plazos.add(new Plazo(x.concepto(), x.venceEn())));
    Plazo urgente = p.abierto() ? plazos.stream().min(Comparator.comparing(Plazo::fecha)).orElse(null) : null;
    Instant desde = actual.desde() == null ? p.creadoEn() : actual.desde();
    return new ProcesoResumen(p.id(), new ClienteProceso(p.clienteId(), cliente == null ? "Cliente no disponible" : cliente.razonSocial(), cliente == null ? null : cliente.numeroDocumento(),
        cliente == null ? null : cliente.codigoPais()), p.esquema(), esquemas.getOrDefault(p.esquema(), p.esquema()), p.tipo(), p.tipo().nombre(), p.estado(),
        c.normas().stream().map(n -> new Norma(n.norma(), normas.getOrDefault(n.norma(), n.norma()), n.edicion(), normas.getOrDefault(clave(n.norma(), n.edicion()), n.norma()), n.iqcCoreEn(), n.certificado(),
            n.iafEn(), n.iafEnlace())).toList(),
        actual.paso(), actual.paso().nombre(), c.pasos().indexOf(actual) + 1, c.pasos().size(), desde, ChronoUnit.DAYS.between(dia(desde), p.abierto() ? hoy() : dia(p.cerradoEn())), p.esperaA(), p.esperaA().nombre(),
        faltan(c).size(), (int) pagos.stream().filter(x -> x.pagadoEn() == null).count(), p.abierto() && pagos.stream().anyMatch(Pago::atrasado), urgente, urgente != null && urgente.fecha().isBefore(hoy()),
        p.iniciadoEn(), p.cerradoEn(), p.motivoCierre());
  }

  private List<Pago> pagos(ProcesoCompleto c) {
    return c.pagos().stream().map(x -> {
      LocalDate vence = x.venceEn() != null ? x.venceEn() : Plazos.venceElPago(x.numero(), c.proceso().tipo(), fechas(c));
      return new Pago(x.numero(), x.concepto(), vence, x.venceEn() == null && vence != null, x.pagadoEn(), x.pagadoEn() == null && vence != null && vence.isBefore(hoy()));
    }).toList();
  }

  private List<Plazo> plazos(ProcesoCompleto c) {
    FilaPaso actual = c.actual();
    return Plazos.vigentes(actual.paso(), actual.desde() == null ? null : dia(actual.desde()), c.proceso().tipo(), fechas(c));
  }

  private Fechas fechas(ProcesoCompleto c) {
    FilaProceso p = c.proceso();
    LocalDate contrato = c.paso(Paso.CONTRATO).map(FilaPaso::hasta).filter(Objects::nonNull).map(this::dia).orElse(null);
    return new Fechas(contrato, p.fase1En(), p.fase2En(), p.fase2Fin(), p.limiteEn());
  }

  private Function<UUID, String> nombres(UUID org, ProcesoCompleto c, List<FilaArchivo> archivos, List<FilaHistorial> historial) {
    Set<UUID> personas = new HashSet<>();
    personas.add(c.proceso().creadoPor());
    personas.add(c.proceso().decididoPor());
    c.pasos().forEach(p -> personas.add(p.hechoPor()));
    c.formatos().forEach(f -> personas.add(f.actualizadoPor()));
    archivos.forEach(a -> { personas.add(a.subidoPor()); personas.add(a.retiradoPor()); });
    historial.forEach(h -> personas.add(h.por()));
    personas.remove(null);
    Map<UUID, UsuarioResumen> encontrados = usuarios.buscarPorIds(org, personas);
    return id -> id == null ? null : encontrados.containsKey(id) ? encontrados.get(id).nombre() : "Usuario no disponible";
  }

  Map<String, String> esquemas() { return catalogos.esquemas().stream().collect(Collectors.toMap(EsquemaCatalogo::codigo, e -> nombreCorto(e.codigo()))); }

  /**como lo dice IQC; el nombre completo («Servicio de Acreditación Ecuatoriano») no cabe en la lista*/
  static String nombreCorto(String esquema) { return Recorrido.INDIA.equals(esquema) ? "India (IQC Global)" : esquema; }

  /**por código («ISO 37001») y por código y edición («ISO 37001:2025»)*/
  Map<String, String> normas() {
    Map<String, String> nombres = new java.util.HashMap<>();
    catalogos.normas().forEach(n -> {
      nombres.put(n.codigo(), n.nombreCorto());
      n.ediciones().forEach(e -> nombres.put(clave(n.codigo(), e.edicion()), e.designacion()));
    });
    return nombres;
  }

  static String clave(String norma, String edicion) { return norma + ":" + edicion; }

  private LocalDate hoy() { return LocalDate.now(reloj); }

  private LocalDate dia(Instant i) { return i.atZone(reloj.getZone()).toLocalDate(); }
}
