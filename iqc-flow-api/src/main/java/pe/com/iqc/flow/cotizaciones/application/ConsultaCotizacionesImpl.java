package pe.com.iqc.flow.cotizaciones.application;

import java.util.LinkedHashSet;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.com.iqc.flow.compartido.domain.RecursoNoEncontradoException;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import pe.com.iqc.flow.cotizaciones.ConsultaCotizaciones;
import pe.com.iqc.flow.cotizaciones.domain.Cotizacion;
import pe.com.iqc.flow.cotizaciones.domain.EstadoCotizacion;
import pe.com.iqc.flow.cotizaciones.domain.ItemCotizacion;
import pe.com.iqc.flow.cotizaciones.infrastructure.CotizacionRepository;
import pe.com.iqc.flow.cotizaciones.infrastructure.RepositorioEvidencias;
import pe.com.iqc.flow.cotizaciones.infrastructure.RepositorioEvidencias.FilaEvidencia;

@Service
class ConsultaCotizacionesImpl implements ConsultaCotizaciones {
  private final CotizacionRepository cotizaciones;
  private final RepositorioEvidencias evidencias;

  ConsultaCotizacionesImpl(CotizacionRepository cotizaciones, RepositorioEvidencias evidencias) {
    this.cotizaciones = cotizaciones;
    this.evidencias = evidencias;
  }

  @Override
  @Transactional(readOnly = true)
  public CotizacionAceptada exigirAceptada(UUID org, UUID id) {
    Cotizacion c = cotizaciones.findByIdAndOrganizacionId(id, org).orElseThrow(() -> new RecursoNoEncontradoException("Cotización", id));
    if (c.getEstado() != EstadoCotizacion.ACEPTADA) throw new ReglaNegocioException("COTIZACION_NO_ACEPTADA", "El proceso se abre cuando el cliente acepta la cotización.");
    return new CotizacionAceptada(c.getId(), c.getNumero(), c.getClienteId(),
        c.getItems().stream().map(ItemCotizacion::getNormaCodigo).filter(Objects::nonNull).collect(Collectors.toCollection(LinkedHashSet::new)),
        evidencias.listar(org, id).stream().filter(FilaEvidencia::vigente).map(ConsultaCotizacionesImpl::vigente).toList());
  }

  @Override
  @Transactional(readOnly = true)
  public Optional<String> numero(UUID org, UUID id) { return cotizaciones.findByIdAndOrganizacionId(id, org).map(Cotizacion::getNumero); }

  static EvidenciaVigente vigente(FilaEvidencia e) { return new EvidenciaVigente(e.id(), e.tipo().name(), e.documentoId(), e.subidaPor(), e.subidaEn()); }
}
