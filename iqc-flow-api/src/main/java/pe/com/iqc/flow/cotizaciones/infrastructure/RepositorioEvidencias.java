package pe.com.iqc.flow.cotizaciones.infrastructure;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import pe.com.iqc.flow.cotizaciones.domain.TipoEvidencia;

/**las evidencias de cada cotización. No hay borrado: una evidencia se retira con motivo y su fila y su archivo se conservan*/
@Repository
public class RepositorioEvidencias {
  private final JdbcClient jdbc;

  public RepositorioEvidencias(JdbcClient jdbc) { this.jdbc = jdbc; }

  public record FilaEvidencia(UUID id, UUID documentoId, TipoEvidencia tipo, String descripcion, UUID subidaPor, Instant subidaEn, UUID retiradaPor, Instant retiradaEn, String motivoRetiro) {
    public boolean vigente() { return retiradaEn == null; }
  }

  public UUID guardar(UUID org, UUID cotizacionId, UUID documentoId, TipoEvidencia tipo, String descripcion, UUID subidaPor, Instant subidaEn) {
    UUID id = UUID.randomUUID();
    jdbc.sql("""
        INSERT INTO cotizaciones_evidencias (id, organizacion_id, cotizacion_id, documento_id, tipo, descripcion, subida_por, subida_en)
        VALUES (:id, :org, :cotizacion, :documento, :tipo, :descripcion, :por, :en)""").param("id", id).param("org", org).param("cotizacion", cotizacionId)
        .param("documento", documentoId).param("tipo", tipo.name()).param("descripcion", descripcion).param("por", subidaPor).param("en", Timestamp.from(subidaEn)).update();
    return id;
  }

  /**en el orden del proceso y, dentro de cada tipo, por fecha; incluye las retiradas*/
  public List<FilaEvidencia> listar(UUID org, UUID cotizacionId) {
    return jdbc.sql("SELECT * FROM cotizaciones_evidencias WHERE organizacion_id = :org AND cotizacion_id = :id ORDER BY subida_en, id").param("org", org).param("id", cotizacionId)
        .query((rs, i) -> new FilaEvidencia(rs.getObject("id", UUID.class), rs.getObject("documento_id", UUID.class), TipoEvidencia.valueOf(rs.getString("tipo")), rs.getString("descripcion"),
            rs.getObject("subida_por", UUID.class), rs.getTimestamp("subida_en").toInstant(), rs.getObject("retirada_por", UUID.class),
            Optional.ofNullable(rs.getTimestamp("retirada_en")).map(Timestamp::toInstant).orElse(null), rs.getString("motivo_retiro")))
        .list().stream().sorted(java.util.Comparator.comparing(FilaEvidencia::tipo)).toList();
  }

  /**solo para eliminar un borrador (ServicioCotizaciones.eliminar): las evidencias de una cotización viva no se borran, se retiran*/
  public int quitarTodas(UUID org, UUID cotizacionId) {
    return jdbc.sql("DELETE FROM cotizaciones_evidencias WHERE organizacion_id = :org AND cotizacion_id = :id").param("org", org).param("id", cotizacionId).update();
  }

  /**verdadero si estaba vigente: dos retiros a la vez no se pisan*/
  public boolean retirar(UUID org, UUID cotizacionId, UUID evidenciaId, UUID por, Instant en, String motivo) {
    return jdbc.sql("""
        UPDATE cotizaciones_evidencias SET retirada_por = :por, retirada_en = :en, motivo_retiro = :motivo
        WHERE id = :id AND cotizacion_id = :cotizacion AND organizacion_id = :org AND retirada_en IS NULL""").param("por", por).param("en", Timestamp.from(en)).param("motivo", motivo)
        .param("id", evidenciaId).param("cotizacion", cotizacionId).param("org", org).update() == 1;
  }

  /**los tipos con alguna evidencia vigente, por cotización; la que no tiene ninguna no sale*/
  public Map<UUID, Set<TipoEvidencia>> tiposVigentes(UUID org, Collection<UUID> cotizaciones) {
    Map<UUID, Set<TipoEvidencia>> salida = new HashMap<>();
    if (cotizaciones.isEmpty()) return salida;
    jdbc.sql("SELECT DISTINCT cotizacion_id, tipo FROM cotizaciones_evidencias WHERE organizacion_id = :org AND cotizacion_id IN (:ids) AND retirada_en IS NULL")
        .param("org", org).param("ids", cotizaciones).query((rs, i) -> salida.computeIfAbsent(rs.getObject("cotizacion_id", UUID.class), k -> EnumSet.noneOf(TipoEvidencia.class))
            .add(TipoEvidencia.valueOf(rs.getString("tipo")))).list();
    return salida;
  }
}
