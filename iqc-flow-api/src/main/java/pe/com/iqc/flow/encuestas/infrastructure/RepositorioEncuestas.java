package pe.com.iqc.flow.encuestas.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import pe.com.iqc.flow.encuestas.domain.Pregunta;
import pe.com.iqc.flow.encuestas.domain.ServicioEvaluado;

/**tabla encuestas (V32)*/
@Repository
public class RepositorioEncuestas {
  private static final String PREGUNTAS = Arrays.stream(Pregunta.values()).map(Pregunta::columna).collect(Collectors.joining(", "));
  private static final String SELECT = "SELECT e.* FROM encuestas e ";

  private final JdbcTemplate jdbc;

  public RepositorioEncuestas(JdbcTemplate jdbc) { this.jdbc = jdbc; }

  /**recomendacion nula: aún sin responder*/
  public record FilaEncuesta(UUID id, UUID organizacionId, UUID clienteId, ServicioEvaluado servicio, int anio, List<String> normas, String token, String estado, LocalDate venceEn, UUID creadaPor,
      Instant creadaEn, Instant enviadaEn, String enviadaA, UUID enviadaPor, String motivoAnulacion, Instant respondidaEn, String respondidaPor, String cargo, Map<Pregunta, Integer> calificaciones,
      Integer recomendacion, String comentario) {
    public boolean respondida() { return respondidaEn != null; }

    public boolean requiereAtencion() { return respondida() && (recomendacion <= 6 || calificaciones.values().stream().anyMatch(c -> c <= 2)); }
  }

  /**situacion: PENDIENTE, VENCIDA, RESPONDIDA, ANULADA o ATENCION; nulo, todas. Los nulos no filtran*/
  public record Filtro(Integer anio, ServicioEvaluado servicio, String norma, String situacion, Collection<UUID> clientes) {
  }

  /**normas con certificado vigente del cliente*/
  public List<String> normasDe(UUID org, UUID clienteId) {
    return jdbc.queryForList("SELECT DISTINCT norma_codigo FROM certificados WHERE organizacion_id = ? AND cliente_id = ? AND estado IN ('EMITIDO', 'SUSPENDIDO') ORDER BY 1", String.class, org, clienteId);
  }

  public void insertar(FilaEncuesta e) {
    jdbc.update("INSERT INTO encuestas (id, organizacion_id, cliente_id, servicio, anio, normas, token, vence_en, creada_por, creada_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        e.id(), e.organizacionId(), e.clienteId(), e.servicio().name(), e.anio(), e.normas().toArray(String[]::new), e.token(), e.venceEn(), e.creadaPor(), Timestamp.from(e.creadaEn()));
  }

  public Optional<FilaEncuesta> buscar(UUID org, UUID id) { return jdbc.query(SELECT + "WHERE e.organizacion_id = ? AND e.id = ?", this::fila, org, id).stream().findFirst(); }

  public Optional<FilaEncuesta> porToken(String token) { return jdbc.query(SELECT + "WHERE e.token = ? AND e.estado <> 'ANULADA'", this::fila, token).stream().findFirst(); }

  public List<FilaEncuesta> listar(UUID org, Filtro f, LocalDate hoy, int pagina, int tamano) {
    List<Object> args = new ArrayList<>();
    String donde = donde(org, f, hoy, args);
    args.add(tamano);
    args.add((long) pagina * tamano);
    return jdbc.query(SELECT + donde + " ORDER BY COALESCE(e.respondida_en, e.creada_en) DESC, e.id LIMIT ? OFFSET ?", this::fila, args.toArray());
  }

  public long contar(UUID org, Filtro f, LocalDate hoy) {
    List<Object> args = new ArrayList<>();
    String donde = donde(org, f, hoy, args);
    return jdbc.queryForObject("SELECT count(*) FROM encuestas e " + donde, Long.class, args.toArray());
  }

  public List<Integer> anios(UUID org) { return jdbc.queryForList("SELECT DISTINCT anio FROM encuestas WHERE organizacion_id = ? AND estado <> 'ANULADA' ORDER BY 1 DESC", Integer.class, org); }

  public List<String> normasUsadas(UUID org) {
    return jdbc.queryForList("SELECT DISTINCT n FROM encuestas, unnest(normas) n WHERE organizacion_id = ? AND estado <> 'ANULADA' ORDER BY 1", String.class, org);
  }

  public boolean registrarEnvio(UUID id, String para, UUID actor, Instant ahora, LocalDate venceEn) {
    return jdbc.update("UPDATE encuestas SET enviada_en = ?, enviada_a = ?, enviada_por = ?, vence_en = ? WHERE id = ? AND estado = 'PENDIENTE'", Timestamp.from(ahora), para, actor, venceEn, id) == 1;
  }

  public boolean anular(UUID id, UUID actor, Instant ahora, String motivo) {
    return jdbc.update("UPDATE encuestas SET estado = 'ANULADA', anulada_en = ?, anulada_por = ?, motivo_anulacion = ? WHERE id = ? AND estado = 'PENDIENTE'", Timestamp.from(ahora), actor, motivo, id) == 1;
  }

  /**false si ya estaba respondida, anulada o vencida: aunque dos personas pulsen «Enviar» a la vez, solo entra la primera*/
  public boolean responder(String token, Map<Pregunta, Integer> calificaciones, int recomendacion, String comentario, String nombre, String cargo, Instant ahora, LocalDate hoy) {
    List<Object> args = new ArrayList<>();
    args.add(Timestamp.from(ahora));
    args.add(nombre);
    args.add(cargo);
    args.add(Pregunta.VERSION);
    for (Pregunta p : Pregunta.values()) args.add(calificaciones.get(p));
    args.add(recomendacion);
    args.add(comentario);
    args.add(token);
    args.add(hoy);
    String asignaciones = Arrays.stream(Pregunta.values()).map(p -> p.columna() + " = ?::smallint").collect(Collectors.joining(", "));
    return jdbc.update("UPDATE encuestas SET estado = 'RESPONDIDA', respondida_en = ?, respondida_por = ?, cargo = ?, version_preguntas = ?, " + asignaciones
        + ", recomendacion = ?, comentario = ? WHERE token = ? AND estado = 'PENDIENTE' AND vence_en >= ?", args.toArray()) == 1;
  }

  private static String donde(UUID org, Filtro f, LocalDate hoy, List<Object> args) {
    StringBuilder sql = new StringBuilder("WHERE e.organizacion_id = ?");
    args.add(org);
    if (f.anio() != null) { sql.append(" AND e.anio = ?"); args.add(f.anio()); }
    if (f.servicio() != null) { sql.append(" AND e.servicio = ?"); args.add(f.servicio().name()); }
    if (f.norma() != null) { sql.append(" AND ? = ANY (e.normas)"); args.add(f.norma()); }
    if (f.clientes() != null) { sql.append(" AND e.cliente_id = ANY (?)"); args.add(f.clientes().toArray(UUID[]::new)); }
    switch (f.situacion() == null ? "" : f.situacion()) {
      case "PENDIENTE" -> { sql.append(" AND e.estado = 'PENDIENTE' AND e.vence_en >= ?"); args.add(hoy); }
      case "VENCIDA" -> { sql.append(" AND e.estado = 'PENDIENTE' AND e.vence_en < ?"); args.add(hoy); }
      case "RESPONDIDA" -> sql.append(" AND e.estado = 'RESPONDIDA'");
      case "ANULADA" -> sql.append(" AND e.estado = 'ANULADA'");
      case "ATENCION" -> sql.append(" AND e.estado = 'RESPONDIDA' AND (e.recomendacion <= 6 OR LEAST(" + PREGUNTAS + ") <= 2)");
      default -> sql.append(" AND e.estado <> 'ANULADA'");
    }
    return sql.toString();
  }

  private FilaEncuesta fila(ResultSet rs, int i) throws SQLException {
    Map<Pregunta, Integer> calificaciones = new EnumMap<>(Pregunta.class);
    for (Pregunta p : Pregunta.values()) {
      int v = rs.getInt(p.columna());
      if (!rs.wasNull()) calificaciones.put(p, v);
    }
    return new FilaEncuesta(rs.getObject("id", UUID.class), rs.getObject("organizacion_id", UUID.class), rs.getObject("cliente_id", UUID.class), ServicioEvaluado.valueOf(rs.getString("servicio")),
        rs.getInt("anio"), List.of((String[]) rs.getArray("normas").getArray()), rs.getString("token"), rs.getString("estado"), rs.getObject("vence_en", LocalDate.class),
        rs.getObject("creada_por", UUID.class), instante(rs, "creada_en"), instante(rs, "enviada_en"), rs.getString("enviada_a"), rs.getObject("enviada_por", UUID.class),
        rs.getString("motivo_anulacion"), instante(rs, "respondida_en"), rs.getString("respondida_por"), rs.getString("cargo"), calificaciones,
        rs.getObject("recomendacion") == null ? null : rs.getInt("recomendacion"), rs.getString("comentario"));
  }

  private static Instant instante(ResultSet rs, String columna) throws SQLException {
    Timestamp t = rs.getTimestamp(columna);
    return t == null ? null : t.toInstant();
  }
}
