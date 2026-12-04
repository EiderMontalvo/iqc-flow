package pe.com.iqc.flow.seguimientos;

import java.time.LocalDate;
import java.util.Collection;
import java.util.UUID;

/**API pública de seguimientos para que otros módulos y automatizaciones creen tareas*/
public interface ProgramadorTareas {
  /**
   *crea una tarea con origen AUTOMATIZACION. Si ya existe una tarea abierta con la misma clave de
   *deduplicación, no crea otra y devuelve la existente. Una fecha límite pasada se ajusta a hoy. Si el tipo tiene un rol
   *responsable y la persona indicada no lo tiene, se asigna a quien tenga ese rol y menos tareas abiertas
   */
  UUID crearTareaAutomatica(NuevaTareaAutomatica tarea);

  /**
   *completa la tarea abierta con esa clave, si existe, porque ya pasó lo que pedía (p. ej. se programó la auditoría). Queda
   *como REALIZADA, hecha por el sistema, con la nota de qué la cerró
   */
  boolean completarTareaAutomatica(UUID organizacionId, String claveDeduplicacion, String nota);

  /**cancela la tarea abierta con esa clave de deduplicación, si existe (p. ej. al restaurar una suspensión)*/
  boolean cancelarTareaAutomatica(UUID organizacionId, String claveDeduplicacion, String motivo);

  /**cancela todas las tareas abiertas de esos sujetos (p. ej. un expediente que se eliminó y sus auditorías); devuelve cuántas*/
  int cancelarTareasDeSujetos(UUID organizacionId, Collection<UUID> sujetoIds, String motivo);

  record NuevaTareaAutomatica(
      UUID organizacionId,
      String titulo,
      String descripcion,
      String tipoCodigo,
      String sujetoTipo,
      UUID sujetoId,
      UUID clienteId,
      UUID responsableId,
      LocalDate fechaLimite,
      String claveDeduplicacion) {
  }
}
