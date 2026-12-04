package pe.com.iqc.flow.seguimientos.infrastructure;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pe.com.iqc.flow.seguimientos.application.ServicioTareas;

/**
 *asigna por rol las tareas automáticas que quedaron con alguien que no atiende ese tipo (ADR-052): al arrancar y cada 6 horas,
 *por si cambian los roles de las personas. Nunca toca una tarea que una persona reasignó a mano
 */
@Component
class AsignadorSeguimientos {
  private static final Logger log = LoggerFactory.getLogger(AsignadorSeguimientos.class);
  private final ServicioTareas tareas;

  AsignadorSeguimientos(ServicioTareas tareas) { this.tareas = tareas; }

  @Scheduled(fixedDelayString = "${iqc.seguimientos.asignacion-por-rol:PT6H}", initialDelayString = "PT2M")
  void ejecutarProgramado() {
    int cambiadas = tareas.asignarAutomaticasPorRol();
    if (cambiadas > 0) log.info("Seguimientos automáticos asignados por rol: {}", cambiadas);
  }
}
