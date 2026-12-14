package pe.com.iqc.flow.procesos.application;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.com.iqc.flow.compartido.bitacora.Bitacora;
import pe.com.iqc.flow.compartido.bitacora.EntradaBitacora;
import pe.com.iqc.flow.compartido.domain.RecursoNoEncontradoException;
import pe.com.iqc.flow.procesos.application.DtosProcesos.FormatoCatalogo;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudCatalogo;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioCatalogoProcesos;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioCatalogoProcesos.FilaCatalogo;

/**los formatos que pide cada paso y su versión vigente. Cambian cuando IQC aprueba una versión nueva*/
@Service
public class ServicioCatalogoProcesos {
  private final RepositorioCatalogoProcesos catalogo;
  private final Bitacora bitacora;

  ServicioCatalogoProcesos(RepositorioCatalogoProcesos catalogo, Bitacora bitacora) {
    this.catalogo = catalogo;
    this.bitacora = bitacora;
  }

  @Transactional(readOnly = true)
  @PreAuthorize("hasAuthority('procesos:leer')")
  public List<FormatoCatalogo> listar() {
    return catalogo.listar().stream().sorted(java.util.Comparator.comparing(FilaCatalogo::esquema).reversed().thenComparing(FilaCatalogo::paso).thenComparing(FilaCatalogo::orden))
        .map(f -> new FormatoCatalogo(f.id(), f.esquema(), VistaProcesos.nombreCorto(f.esquema()), f.paso(), f.paso().nombre(), f.tipos(), f.codigo(), f.nombre(), f.version(), f.firmaCliente(), f.condicion(), f.activo())).toList();
  }

  /**un formato desactivado ya no se pide en los procesos nuevos; los abiertos no cambian*/
  @Transactional
  @PreAuthorize("hasAuthority('organizacion:configurar')")
  public List<FormatoCatalogo> editar(UUID id, SolicitudCatalogo s) {
    FilaCatalogo antes = catalogo.buscar(id).orElseThrow(() -> new RecursoNoEncontradoException("Formato", id));
    catalogo.editar(id, vacioANulo(s.codigo()), s.nombre().strip(), vacioANulo(s.version()), s.activo());
    int actualizados = catalogo.actualizarPendientes(id);
    bitacora.registrar(EntradaBitacora.accion("PROCESO_CATALOGO_EDITADO").entidad("PROCESO_CATALOGO", id)
        .estadoAnterior(Map.of("codigo", String.valueOf(antes.codigo()), "nombre", antes.nombre(), "version", String.valueOf(antes.version()), "activo", antes.activo()))
        .estadoNuevo(Map.of("codigo", String.valueOf(s.codigo()), "nombre", s.nombre().strip(), "version", String.valueOf(s.version()), "activo", s.activo(), "pendientesActualizados", actualizados)));
    return listar();
  }

  private static String vacioANulo(String s) { return s == null || s.isBlank() ? null : s.strip(); }
}
