package pe.com.iqc.flow.procesos.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import pe.com.iqc.flow.procesos.domain.Condicion;
import pe.com.iqc.flow.procesos.domain.Paso;
import pe.com.iqc.flow.procesos.domain.TipoProceso;

/**tabla procesos_catalogo (V33): los formatos que pide cada paso*/
@Repository
public class RepositorioCatalogoProcesos {
  private final JdbcTemplate jdbc;

  public RepositorioCatalogoProcesos(JdbcTemplate jdbc) { this.jdbc = jdbc; }

  public record FilaCatalogo(UUID id, String esquema, Paso paso, List<TipoProceso> tipos, int orden, String codigo, String nombre, String version, boolean firmaCliente, Condicion condicion, boolean activo) {
  }

  public List<FilaCatalogo> listar() { return jdbc.query("SELECT * FROM procesos_catalogo ORDER BY esquema_codigo DESC, paso, orden", RepositorioCatalogoProcesos::fila); }

  public Optional<FilaCatalogo> buscar(UUID id) { return jdbc.query("SELECT * FROM procesos_catalogo WHERE id = ?", RepositorioCatalogoProcesos::fila, id).stream().findFirst(); }

  public List<FilaCatalogo> activos(String esquema, TipoProceso tipo) {
    return jdbc.query("SELECT * FROM procesos_catalogo WHERE activo AND esquema_codigo = ? AND ? = ANY (tipos) ORDER BY orden", RepositorioCatalogoProcesos::fila, esquema, tipo.name());
  }

  public void editar(UUID id, String codigo, String nombre, String version, boolean activo) {
    jdbc.update("UPDATE procesos_catalogo SET codigo = ?, nombre = ?, version = ?, activo = ? WHERE id = ?", codigo, nombre, version, activo, id);
  }

  /**lo que aún no se usó en los procesos abiertos pasa a la versión nueva; lo enviado o recibido conserva la suya. Devuelve cuántos*/
  public int actualizarPendientes(UUID id) {
    return jdbc.update("""
        UPDATE procesos_documentos d SET codigo = c.codigo, nombre = c.nombre, version = c.version FROM procesos_catalogo c, procesos p
        WHERE c.id = ? AND d.catalogo_id = c.id AND p.id = d.proceso_id AND p.estado = 'ABIERTO' AND d.estado = 'PENDIENTE'
          AND NOT EXISTS (SELECT 1 FROM procesos_archivos a WHERE a.formato_id = d.id AND a.retirado_en IS NULL)""", id);
  }

  private static FilaCatalogo fila(ResultSet rs, int i) throws SQLException {
    String condicion = rs.getString("condicion");
    return new FilaCatalogo(rs.getObject("id", UUID.class), rs.getString("esquema_codigo"), Paso.valueOf(rs.getString("paso")),
        Arrays.stream((String[]) rs.getArray("tipos").getArray()).map(TipoProceso::valueOf).toList(), rs.getInt("orden"), rs.getString("codigo"), rs.getString("nombre"), rs.getString("version"),
        rs.getBoolean("firma_cliente"), condicion == null ? null : Condicion.valueOf(condicion), rs.getBoolean("activo"));
  }
}
