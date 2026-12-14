package pe.com.iqc.flow.procesos.application;

import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import pe.com.iqc.flow.compartido.seguridad.ActorActual;
import pe.com.iqc.flow.cotizaciones.ConsultaCotizaciones.EvidenciaVigente;
import pe.com.iqc.flow.cotizaciones.SeguimientoEnProcesos;
import pe.com.iqc.flow.documentos.CategoriaDocumento;
import pe.com.iqc.flow.documentos.ServicioDocumentos;
import pe.com.iqc.flow.procesos.domain.EstadoFormato;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaArchivo;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.FilaFormato;
import pe.com.iqc.flow.procesos.infrastructure.RepositorioProcesos.ProcesoCompleto;

/**
 *lleva al proceso los archivos de la cotización que lo abrió. Lo que no firma el cliente queda listo; lo que sí, con el archivo puesto pero
 *pendiente: una cotización aceptada por correo no es un formato firmado, y eso lo confirma una persona
 */
@Component
class EvidenciasDeCotizacion implements SeguimientoEnProcesos {
  private final RepositorioProcesos procesos;
  private final ServicioDocumentos documentos;
  private final ActorActual actorActual;
  private final Clock reloj;

  EvidenciasDeCotizacion(RepositorioProcesos procesos, ServicioDocumentos documentos, ActorActual actorActual, Clock reloj) {
    this.procesos = procesos;
    this.documentos = documentos;
    this.actorActual = actorActual;
    this.reloj = reloj;
  }

  /**guarda el archivo en los formatos que lo esperan; falso si este proceso no tiene ninguno*/
  boolean recibir(UUID procesoId, EvidenciaVigente e) {
    List<FilaFormato> destinos = procesos.formatosPara(procesoId, e.tipo());
    for (FilaFormato f : destinos) {
      procesos.insertarArchivo(procesoId, f.id(), e.documentoId(), e.subidaPor(), e.subidaEn(), e.id());
      if (!f.firmaCliente() && f.estado() == EstadoFormato.PENDIENTE) procesos.cambiarFormato(f.id(), EstadoFormato.LISTO, false, f.nota(), yo(), reloj.instant());
    }
    return !destinos.isEmpty();
  }

  @Override
  @Transactional(readOnly = true)
  public Map<UUID, List<ProcesoDeCotizacion>> procesos(UUID org, Collection<UUID> cotizaciones) {
    if (cotizaciones.isEmpty()) return Map.of();
    return procesos.deCotizaciones(org, cotizaciones).stream().collect(Collectors.groupingBy(c -> c.proceso().cotizacionId(), Collectors.mapping(c -> new ProcesoDeCotizacion(c.proceso().id(), c.proceso().esquema(),
        VistaProcesos.nombreCorto(c.proceso().esquema()), c.proceso().estado().name(), c.actual().paso().nombre(), c.normas().stream().map(RepositorioProcesos.FilaNorma::norma).toList(),
        !procesos.formatosPara(c.proceso().id(), "CONTRATO").isEmpty()), Collectors.toList())));
  }

  @Override
  @Transactional
  public void evidenciaAgregada(UUID org, UUID cotizacionId, EvidenciaVigente e) {
    for (ProcesoCompleto c : procesos.deCotizaciones(org, List.of(cotizacionId))) {
      UUID id = c.proceso().id();
      if (!procesos.bloquear(org, id).orElseThrow().proceso().abierto() || !recibir(id, e)) continue;
      procesos.anotar(id, reloj.instant(), yo(), "Llegó de la cotización: " + nombre(org, e.documentoId()), null);
    }
  }

  @Override
  @Transactional
  public void evidenciaRetirada(UUID org, UUID evidenciaId, UUID por, Instant en, String motivo) {
    for (FilaArchivo a : procesos.archivosDeEvidencia(evidenciaId)) {
      ProcesoCompleto c = procesos.bloquear(org, a.procesoId()).orElseThrow();
      if (!c.proceso().abierto() || !procesos.retirarArchivo(a.procesoId(), a.id(), por, en, motivo)) continue;
      boolean quedan = procesos.archivos(a.procesoId()).stream().anyMatch(x -> x.vigente() && x.formatoId().equals(a.formatoId()));
      // Solo se deshace lo que marcó el sistema al recibirlo; lo que firma el cliente lo marcó una persona
      c.formatos().stream().filter(f -> !quedan && f.id().equals(a.formatoId()) && !f.firmaCliente() && f.estado() == EstadoFormato.LISTO)
          .forEach(f -> procesos.cambiarFormato(f.id(), EstadoFormato.PENDIENTE, false, f.nota(), por, en));
      procesos.anotar(a.procesoId(), en, por, "Retirado en la cotización: " + nombre(org, a.documentoId()), motivo);
    }
  }

  private String nombre(UUID org, UUID documentoId) { return documentos.exigir(org, documentoId, CategoriaDocumento.EVIDENCIA_COTIZACION).nombreOriginal(); }

  private UUID yo() { return actorActual.requerido().id(); }
}
