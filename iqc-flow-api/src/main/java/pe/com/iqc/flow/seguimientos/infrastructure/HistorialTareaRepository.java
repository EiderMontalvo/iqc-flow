package pe.com.iqc.flow.seguimientos.infrastructure;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import pe.com.iqc.flow.seguimientos.domain.HistorialTarea;

public interface HistorialTareaRepository extends JpaRepository<HistorialTarea, UUID> {
  /**si una persona (no el sistema) ya reasignó la tarea: entonces la asignación por rol no la toca*/
  boolean existsByTareaIdAndEventoAndActorUsuarioIdIsNotNull(UUID tareaId, pe.com.iqc.flow.seguimientos.domain.EventoHistorial evento);

  List<HistorialTarea> findByTareaIdOrderByOcurridoEnAsc(UUID tareaId);
}
