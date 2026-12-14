package pe.com.iqc.flow.procesos.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import pe.com.iqc.flow.procesos.domain.Area;
import pe.com.iqc.flow.procesos.domain.Condicion;
import pe.com.iqc.flow.procesos.domain.EstadoFormato;
import pe.com.iqc.flow.procesos.domain.EstadoPaso;
import pe.com.iqc.flow.procesos.domain.EstadoProceso;
import pe.com.iqc.flow.procesos.domain.Paso;
import pe.com.iqc.flow.procesos.domain.TipoProceso;

/**tablas de procesos (V33 y V34)*/
@Repository
public class RepositorioProcesos {
  private final JdbcTemplate jdbc;

  public RepositorioProcesos(JdbcTemplate jdbc) { this.jdbc = jdbc; }

  public record FilaProceso(UUID id, UUID organizacionId, UUID clienteId, String esquema, TipoProceso tipo, EstadoProceso estado, Area esperaA, boolean remota, LocalDate iniciadoEn, LocalDate fase1En,
      LocalDate fase2En, LocalDate fase2Fin, LocalDate limiteEn, String notas, Instant decididoEn, UUID decididoPor, Instant cerradoEn, UUID cerradoPor, String motivoCierre, UUID creadoPor, Instant creadoEn, UUID cotizacionId) {
    public boolean abierto() { return estado == EstadoProceso.ABIERTO; }
  }

  /**iqcCoreEn: cuándo se publicó el certificado de esta norma emitido en este proceso; nulo si aún no*/
  public record FilaNorma(UUID procesoId, String norma, String edicion, LocalDate iafEn, String iafEnlace, UUID iafPor, Instant iqcCoreEn, String certificado) {
  }

  public record FilaPaso(UUID procesoId, Paso paso, int orden, EstadoPaso estado, Instant desde, Instant hasta, UUID hechoPor) {
  }

  public record FilaFormato(UUID procesoId, UUID id, UUID catalogoId, Paso paso, int orden, String codigo, String nombre, String version, boolean firmaCliente, Condicion condicion, EstadoFormato estado,
      boolean automatico, String nota, UUID actualizadoPor, Instant actualizadoEn) {
    public boolean falta() { return !estado.resuelto() && condicion != Condicion.OPCIONAL; }
  }

  /**evidenciaTipo: si llegó de la cotización, qué evidencia es (SOLICITUD, PROPUESTA…); nulo si se subió aquí*/
  public record FilaArchivo(UUID procesoId, UUID id, UUID formatoId, UUID documentoId, UUID subidoPor, Instant subidoEn, UUID retiradoPor, Instant retiradoEn, String motivoRetiro, String evidenciaTipo) {
    public boolean vigente() { return retiradoEn == null; }

    public boolean deCotizacion() { return evidenciaTipo != null; }
  }

  public record FilaPago(UUID procesoId, int numero, String concepto, LocalDate venceEn, LocalDate pagadoEn, UUID pagadoPor) {
  }

  public record FilaHistorial(Instant en, UUID por, String hecho, String motivo) {
  }

  /**un proceso con todo lo que cuelga de él, salvo archivos e historial*/
  public record ProcesoCompleto(FilaProceso proceso, List<FilaNorma> normas, List<FilaPaso> pasos, List<FilaFormato> formatos, List<FilaPago> pagos) {
    public boolean integrada() { return normas.size() > 1; }

    /**el paso en que está; si terminó, el último*/
    public FilaPaso actual() { return pasos.stream().filter(p -> p.estado() == EstadoPaso.ACTUAL).findFirst().orElse(pasos.getLast()); }

    public Optional<FilaPaso> paso(Paso paso) { return pasos.stream().filter(p -> p.paso() == paso).findFirst(); }
  }

  public record Certificado(String codigo, String norma, String edicion, LocalDate emision, LocalDate expiracion) {
  }

  public List<ProcesoCompleto> listar(UUID org, boolean abiertos) {
    return completar(jdbc.query("SELECT * FROM procesos WHERE organizacion_id = ? AND (estado = 'ABIERTO') = ? ORDER BY creado_en", PROCESO, org, abiertos));
  }

  public Optional<ProcesoCompleto> buscar(UUID org, UUID id) { return completar(jdbc.query("SELECT * FROM procesos WHERE organizacion_id = ? AND id = ?", PROCESO, org, id)).stream().findFirst(); }

  /**hasta el final de la transacción nadie más cambia este proceso*/
  public Optional<ProcesoCompleto> bloquear(UUID org, UUID id) { return completar(jdbc.query("SELECT * FROM procesos WHERE organizacion_id = ? AND id = ? FOR UPDATE", PROCESO, org, id)).stream().findFirst(); }

  private List<ProcesoCompleto> completar(List<FilaProceso> procesos) {
    if (procesos.isEmpty()) return List.of();
    List<UUID> ids = procesos.stream().map(FilaProceso::id).toList();
    // El certificado es de este proceso si es de la misma norma y acreditadora y se emitió desde que empezó; el de la ronda anterior no cuenta
    Map<UUID, List<FilaNorma>> normas = porProceso("""
        SELECT n.*, c.codigo AS certificado, c.publicado_en FROM procesos_normas n JOIN procesos p ON p.id = n.proceso_id
        LEFT JOIN LATERAL (SELECT c.codigo, pub.publicado_en FROM certificados c JOIN publicaciones_certificados pub ON pub.certificado_id = c.id
          WHERE c.organizacion_id = p.organizacion_id AND c.cliente_id = p.cliente_id AND c.esquema_codigo = p.esquema_codigo AND c.norma_codigo = n.norma_codigo
            AND c.estado = 'EMITIDO' AND c.fecha_emision >= p.iniciado_en AND pub.pais_publicado IS NOT NULL
          ORDER BY c.fecha_emision DESC LIMIT 1) c ON NOT (p.tipo LIKE 'VIGILANCIA%')
        WHERE n.proceso_id = ANY (?) ORDER BY n.norma_codigo""", ids, (rs, i) -> new FilaNorma(uuid(rs, "proceso_id"), rs.getString("norma_codigo"), rs.getString("edicion"), fecha(rs, "iaf_en"),
        rs.getString("iaf_enlace"), uuid(rs, "iaf_por"), instante(rs, "publicado_en"), rs.getString("certificado")), FilaNorma::procesoId);
    Map<UUID, List<FilaPaso>> pasos = porProceso("SELECT * FROM procesos_pasos WHERE proceso_id = ANY (?) ORDER BY orden", ids, (rs, i) -> new FilaPaso(uuid(rs, "proceso_id"),
        Paso.valueOf(rs.getString("paso")), rs.getInt("orden"), EstadoPaso.valueOf(rs.getString("estado")), instante(rs, "desde"), instante(rs, "hasta"), uuid(rs, "hecho_por")), FilaPaso::procesoId);
    Map<UUID, List<FilaFormato>> formatos = porProceso("SELECT * FROM procesos_documentos WHERE proceso_id = ANY (?) ORDER BY orden, nombre", ids, FORMATO, FilaFormato::procesoId);
    Map<UUID, List<FilaPago>> pagos = porProceso("SELECT * FROM procesos_pagos WHERE proceso_id = ANY (?) ORDER BY numero", ids, (rs, i) -> new FilaPago(uuid(rs, "proceso_id"), rs.getInt("numero"),
        rs.getString("concepto"), fecha(rs, "vence_en"), fecha(rs, "pagado_en"), uuid(rs, "pagado_por")), FilaPago::procesoId);
    return procesos.stream().map(p -> new ProcesoCompleto(p, normas.getOrDefault(p.id(), List.of()), pasos.getOrDefault(p.id(), List.of()), formatos.getOrDefault(p.id(), List.of()),
        pagos.getOrDefault(p.id(), List.of()))).toList();
  }

  private <T> Map<UUID, List<T>> porProceso(String sql, List<UUID> ids, RowMapper<T> fila, Function<T, UUID> proceso) {
    return jdbc.query(sql, fila, (Object) ids.toArray(UUID[]::new)).stream().collect(Collectors.groupingBy(proceso));
  }

  public List<FilaArchivo> archivos(UUID procesoId) {
    return jdbc.query(ARCHIVOS + "WHERE a.proceso_id = ? ORDER BY a.subido_en", ARCHIVO, procesoId);
  }

  /**los archivos vigentes que llegaron de esa evidencia de la cotización*/
  public List<FilaArchivo> archivosDeEvidencia(UUID evidenciaId) { return jdbc.query(ARCHIVOS + "WHERE a.evidencia_id = ? AND a.retirado_en IS NULL ORDER BY a.proceso_id", ARCHIVO, evidenciaId); }

  /**los abiertos desde esas cotizaciones, sin los cancelados*/
  public List<ProcesoCompleto> deCotizaciones(UUID org, Collection<UUID> cotizaciones) {
    return completar(jdbc.query("SELECT * FROM procesos WHERE organizacion_id = ? AND cotizacion_id = ANY (?) AND estado <> 'CANCELADO' ORDER BY creado_en", PROCESO, org, cotizaciones.toArray(UUID[]::new)));
  }

  /**los documentos del proceso que esperan esa evidencia de la cotización*/
  public List<FilaFormato> formatosPara(UUID procesoId, String evidencia) {
    return jdbc.query("SELECT d.* FROM procesos_documentos d JOIN procesos_catalogo c ON c.id = d.catalogo_id WHERE d.proceso_id = ? AND ? = ANY (c.evidencias) ORDER BY d.orden", FORMATO, procesoId, evidencia);
  }

  public List<FilaHistorial> historial(UUID procesoId) {
    return jdbc.query("SELECT * FROM procesos_historial WHERE proceso_id = ? ORDER BY en DESC, id", (rs, i) -> new FilaHistorial(instante(rs, "en"), uuid(rs, "por"), rs.getString("hecho"), rs.getString("motivo")), procesoId);
  }

  /**certificados vigentes del cliente con esa acreditadora, para proponer normas y límites de una vigilancia o renovación*/
  public List<Certificado> certificados(UUID org, UUID clienteId, String esquema) {
    return jdbc.query("""
        SELECT codigo, norma_codigo, edicion, fecha_emision, fecha_expiracion FROM certificados
        WHERE organizacion_id = ? AND cliente_id = ? AND esquema_codigo = ? AND estado IN ('EMITIDO', 'SUSPENDIDO') ORDER BY norma_codigo, fecha_expiracion DESC""",
        (rs, i) -> new Certificado(rs.getString(1), rs.getString(2), rs.getString(3), rs.getObject(4, LocalDate.class), rs.getObject(5, LocalDate.class)), org, clienteId, esquema);
  }

  // ---------- Escritura ----------

  public void insertar(FilaProceso p) {
    jdbc.update("""
        INSERT INTO procesos (id, organizacion_id, cliente_id, esquema_codigo, tipo, espera_a, remota, iniciado_en, fase1_en, fase2_en, fase2_fin, limite_en, notas, creado_por, creado_en, cotizacion_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""", p.id(), p.organizacionId(), p.clienteId(), p.esquema(), p.tipo().name(), p.esperaA().name(), p.remota(), p.iniciadoEn(), p.fase1En(),
        p.fase2En(), p.fase2Fin(), p.limiteEn(), p.notas(), p.creadoPor(), Timestamp.from(p.creadoEn()), p.cotizacionId());
  }

  public void editar(UUID id, Area esperaA, boolean remota, LocalDate iniciadoEn, LocalDate fase1, LocalDate fase2, LocalDate fase2Fin, LocalDate limite, String notas) {
    jdbc.update("UPDATE procesos SET espera_a = ?, remota = ?, iniciado_en = ?, fase1_en = ?, fase2_en = ?, fase2_fin = ?, limite_en = ?, notas = ? WHERE id = ?", esperaA.name(), remota, iniciadoEn, fase1,
        fase2, fase2Fin, limite, notas, id);
  }

  public void esperar(UUID id, Area area) { jdbc.update("UPDATE procesos SET espera_a = ? WHERE id = ?", area.name(), id); }

  public void decidir(UUID id, Instant en, UUID por) { jdbc.update("UPDATE procesos SET decidido_en = ?, decidido_por = ? WHERE id = ?", momento(en), por, id); }

  public void cerrar(UUID id, EstadoProceso estado, Instant en, UUID por, String motivo) {
    jdbc.update("UPDATE procesos SET estado = ?, cerrado_en = ?, cerrado_por = ?, motivo_cierre = ? WHERE id = ?", estado.name(), Timestamp.from(en), por, motivo, id);
    jdbc.update("UPDATE procesos_normas SET abierto = FALSE WHERE proceso_id = ?", id);
  }

  /**falla con DuplicateKeyException si mientras tanto se abrió otro de la misma norma*/
  public void reabrir(UUID id) {
    jdbc.update("UPDATE procesos SET estado = 'ABIERTO', cerrado_en = NULL, cerrado_por = NULL, motivo_cierre = NULL WHERE id = ?", id);
    jdbc.update("UPDATE procesos_normas SET abierto = TRUE WHERE proceso_id = ?", id);
  }

  public void insertarNorma(FilaProceso p, String norma, String edicion) {
    jdbc.update("INSERT INTO procesos_normas (proceso_id, cliente_id, esquema_codigo, norma_codigo, edicion) VALUES (?, ?, ?, ?, ?)", p.id(), p.clienteId(), p.esquema(), norma, edicion);
  }

  public void quitarNorma(UUID procesoId, String norma) { jdbc.update("DELETE FROM procesos_normas WHERE proceso_id = ? AND norma_codigo = ?", procesoId, norma); }

  public void cambiarEdicion(UUID procesoId, String norma, String edicion) { jdbc.update("UPDATE procesos_normas SET edicion = ? WHERE proceso_id = ? AND norma_codigo = ?", edicion, procesoId, norma); }

  public boolean marcarIaf(UUID procesoId, String norma, LocalDate en, String enlace, UUID por) {
    return jdbc.update("UPDATE procesos_normas SET iaf_en = ?, iaf_enlace = ?, iaf_por = ? WHERE proceso_id = ? AND norma_codigo = ?", en, en == null ? null : enlace, en == null ? null : por, procesoId, norma) == 1;
  }

  public void insertarPaso(FilaPaso p) {
    jdbc.update("INSERT INTO procesos_pasos (proceso_id, paso, orden, estado, desde, hasta, hecho_por) VALUES (?, ?, ?, ?, ?, ?, ?)", p.procesoId(), p.paso().name(), p.orden(), p.estado().name(),
        momento(p.desde()), momento(p.hasta()), p.hechoPor());
  }

  public void terminarPaso(UUID procesoId, Paso paso, EstadoPaso estado, Instant en, UUID por) {
    jdbc.update("UPDATE procesos_pasos SET estado = ?, hasta = ?, hecho_por = ? WHERE proceso_id = ? AND paso = ?", estado.name(), Timestamp.from(en), por, procesoId, paso.name());
  }

  public void empezarPaso(UUID procesoId, Paso paso, Instant en) {
    jdbc.update("UPDATE procesos_pasos SET estado = 'ACTUAL', desde = ?, hasta = NULL, hecho_por = NULL WHERE proceso_id = ? AND paso = ?", Timestamp.from(en), procesoId, paso.name());
  }

  /**deja sin hacer ese paso y los que le siguen*/
  public void vaciarPasosDesde(UUID procesoId, int orden) {
    jdbc.update("UPDATE procesos_pasos SET estado = 'PENDIENTE', desde = NULL, hasta = NULL, hecho_por = NULL WHERE proceso_id = ? AND orden >= ?", procesoId, orden);
  }

  public void insertarFormato(FilaFormato f) {
    jdbc.update("""
        INSERT INTO procesos_documentos (id, proceso_id, catalogo_id, paso, orden, codigo, nombre, version, firma_cliente, condicion, estado, automatico, nota)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""", f.id(), f.procesoId(), f.catalogoId(), f.paso().name(), f.orden(), f.codigo(), f.nombre(), f.version(), f.firmaCliente(),
        f.condicion() == null ? null : f.condicion().name(), f.estado().name(), f.automatico(), f.nota());
  }

  /**por nulo: lo cambia el sistema*/
  public void cambiarFormato(UUID formatoId, EstadoFormato estado, boolean automatico, String nota, UUID por, Instant en) {
    jdbc.update("UPDATE procesos_documentos SET estado = ?, automatico = ?, nota = ?, actualizado_por = ?, actualizado_en = ? WHERE id = ?", estado.name(), automatico, nota, por, momento(en), formatoId);
  }

  public void insertarArchivo(UUID procesoId, UUID formatoId, UUID documentoId, UUID por, Instant en, UUID evidenciaId) {
    jdbc.update("INSERT INTO procesos_archivos (id, proceso_id, formato_id, documento_id, subido_por, subido_en, evidencia_id) VALUES (?, ?, ?, ?, ?, ?, ?)", UUID.randomUUID(), procesoId, formatoId, documentoId, por,
        Timestamp.from(en), evidenciaId);
  }

  public boolean retirarArchivo(UUID procesoId, UUID archivoId, UUID por, Instant en, String motivo) {
    return jdbc.update("UPDATE procesos_archivos SET retirado_por = ?, retirado_en = ?, motivo_retiro = ? WHERE proceso_id = ? AND id = ? AND retirado_en IS NULL", por, Timestamp.from(en), motivo, procesoId, archivoId) == 1;
  }

  public void insertarPago(UUID procesoId, int numero, String concepto) { jdbc.update("INSERT INTO procesos_pagos (proceso_id, numero, concepto) VALUES (?, ?, ?)", procesoId, numero, concepto); }

  public boolean cambiarPago(UUID procesoId, int numero, LocalDate venceEn, LocalDate pagadoEn, UUID por) {
    return jdbc.update("UPDATE procesos_pagos SET vence_en = ?, pagado_en = ?, pagado_por = ? WHERE proceso_id = ? AND numero = ?", venceEn, pagadoEn, pagadoEn == null ? null : por, procesoId, numero) == 1;
  }

  public void anotar(UUID procesoId, Instant en, UUID por, String hecho, String motivo) {
    jdbc.update("INSERT INTO procesos_historial (id, proceso_id, en, por, hecho, motivo) VALUES (?, ?, ?, ?, ?, ?)", UUID.randomUUID(), procesoId, Timestamp.from(en), por, recortar(hecho), motivo);
  }

  /**normas con proceso abierto; se usa para no repetir norma al abrir otro*/
  public List<String> normasAbiertas(UUID clienteId, String esquema, Collection<String> normas) {
    return jdbc.queryForList("SELECT norma_codigo FROM procesos_normas WHERE abierto AND cliente_id = ? AND esquema_codigo = ? AND norma_codigo = ANY (?)", String.class, clienteId, esquema,
        normas.toArray(String[]::new));
  }

  private static String recortar(String texto) { return texto.length() <= 500 ? texto : texto.substring(0, 497) + "…"; }

  private static final RowMapper<FilaProceso> PROCESO = (rs, i) -> new FilaProceso(uuid(rs, "id"), uuid(rs, "organizacion_id"), uuid(rs, "cliente_id"), rs.getString("esquema_codigo"),
      TipoProceso.valueOf(rs.getString("tipo")), EstadoProceso.valueOf(rs.getString("estado")), Area.valueOf(rs.getString("espera_a")), rs.getBoolean("remota"), fecha(rs, "iniciado_en"), fecha(rs, "fase1_en"),
      fecha(rs, "fase2_en"), fecha(rs, "fase2_fin"), fecha(rs, "limite_en"), rs.getString("notas"), instante(rs, "decidido_en"), uuid(rs, "decidido_por"), instante(rs, "cerrado_en"), uuid(rs, "cerrado_por"),
      rs.getString("motivo_cierre"), uuid(rs, "creado_por"), instante(rs, "creado_en"), uuid(rs, "cotizacion_id"));

  private static final RowMapper<FilaFormato> FORMATO = (rs, i) -> new FilaFormato(uuid(rs, "proceso_id"), uuid(rs, "id"), uuid(rs, "catalogo_id"), Paso.valueOf(rs.getString("paso")), rs.getInt("orden"),
      rs.getString("codigo"), rs.getString("nombre"), rs.getString("version"), rs.getBoolean("firma_cliente"), rs.getString("condicion") == null ? null : Condicion.valueOf(rs.getString("condicion")),
      EstadoFormato.valueOf(rs.getString("estado")), rs.getBoolean("automatico"), rs.getString("nota"), uuid(rs, "actualizado_por"), instante(rs, "actualizado_en"));

  private static final String ARCHIVOS = "SELECT a.*, e.tipo AS evidencia_tipo FROM procesos_archivos a LEFT JOIN cotizaciones_evidencias e ON e.id = a.evidencia_id ";

  private static final RowMapper<FilaArchivo> ARCHIVO = (rs, i) -> new FilaArchivo(uuid(rs, "proceso_id"), uuid(rs, "id"), uuid(rs, "formato_id"), uuid(rs, "documento_id"), uuid(rs, "subido_por"),
      instante(rs, "subido_en"), uuid(rs, "retirado_por"), instante(rs, "retirado_en"), rs.getString("motivo_retiro"), rs.getString("evidencia_tipo"));

  private static UUID uuid(ResultSet rs, String columna) throws SQLException { return rs.getObject(columna, UUID.class); }

  private static LocalDate fecha(ResultSet rs, String columna) throws SQLException { return rs.getObject(columna, LocalDate.class); }

  private static Instant instante(ResultSet rs, String columna) throws SQLException {
    Timestamp t = rs.getTimestamp(columna);
    return t == null ? null : t.toInstant();
  }

  private static Timestamp momento(Instant i) { return i == null ? null : Timestamp.from(i); }
}
