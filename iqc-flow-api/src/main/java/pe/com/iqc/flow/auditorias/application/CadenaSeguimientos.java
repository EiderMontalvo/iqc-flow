package pe.com.iqc.flow.auditorias.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.EnumSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import pe.com.iqc.flow.auditorias.domain.Auditoria;
import pe.com.iqc.flow.auditorias.domain.EstadoAuditoria;
import pe.com.iqc.flow.auditorias.domain.Expediente;
import pe.com.iqc.flow.auditorias.domain.TipoAuditoria;
import pe.com.iqc.flow.auditorias.domain.TipoDecision;
import pe.com.iqc.flow.auditorias.infrastructure.AuditoriaRepository;
import pe.com.iqc.flow.auditorias.infrastructure.ExpedienteRepository;
import pe.com.iqc.flow.auditorias.infrastructure.PropiedadesExpedientes;
import pe.com.iqc.flow.seguimientos.ProgramadorTareas;
import pe.com.iqc.flow.seguimientos.ProgramadorTareas.NuevaTareaAutomatica;

/**
 *los seguimientos del ciclo de certificación avanzan solos (ADR-052): cuando pasa lo que una tarea pedía, se completa, y se crea el
 *paso siguiente. Programar la auditoría → «Ejecutar»; ejecutada → «Programar la Etapa 2» (tras la Etapa 1) o «Tomar la decisión»
 *(si decide IQC Perú; en IQC Global decide India); decisión que emite certificados → «Entregar los certificados»; entrega → cierra.
 *Las claves de deduplicación hacen que repetir un evento no duplique nada. Además, cada 6 horas se concilia lo que ya pasó (p. ej.
 *auditorías programadas antes de esta regla): solo cierra, nunca crea
 */
@Component
class CadenaSeguimientos {
  private static final Logger log = LoggerFactory.getLogger(CadenaSeguimientos.class);
  private static final DateTimeFormatter FECHA = DateTimeFormatter.ofPattern("d 'de' MMMM 'de' yyyy", Locale.forLanguageTag("es-PE"));
  /**decisiones que emiten o reemiten certificados: después hay que entregarlos*/
  private static final Set<TipoDecision> EMITEN = EnumSet.of(TipoDecision.OTORGAMIENTO, TipoDecision.RENOVACION, TipoDecision.AMPLIACION,
      TipoDecision.TRANSFERENCIA, TipoDecision.REDUCCION);

  private final ProgramadorTareas programador;
  private final PresentadorExpedientes presentador;
  private final PropiedadesExpedientes propiedades;
  private final AuditoriaRepository auditorias;
  private final ExpedienteRepository expedientes;
  private final Clock reloj;

  CadenaSeguimientos(ProgramadorTareas programador, PresentadorExpedientes presentador, PropiedadesExpedientes propiedades,
      AuditoriaRepository auditorias, ExpedienteRepository expedientes, Clock reloj) {
    this.programador = programador;
    this.presentador = presentador;
    this.propiedades = propiedades;
    this.auditorias = auditorias;
    this.expedientes = expedientes;
    this.reloj = reloj;
  }

  /**la auditoría ya tiene fecha de inicio: se cierra «Programar…» y se crea «Ejecutar…» para esa fecha*/
  void auditoriaPlanificada(Expediente e, Auditoria a) {
    if (a.getEstado() != EstadoAuditoria.PROGRAMADA) return;
    String nombre = nombre(a.getTipo());
    String clave = claveProgramar(e, a.getTipo());
    if (clave != null) programador.completarTareaAutomatica(e.getOrganizacionId(), clave, "Se programó la " + nombre + " para el " + fecha(a.getFechaInicioPlan()) + ".");
    String hasta = a.getFechaFinPlan() != null && !a.getFechaFinPlan().equals(a.getFechaInicioPlan()) ? " al " + fecha(a.getFechaFinPlan()) : "";
    programador.crearTareaAutomatica(new NuevaTareaAutomatica(e.getOrganizacionId(), "Ejecutar la " + nombre + " de " + e.getCodigo(),
        "Programada del " + fecha(a.getFechaInicioPlan()) + hasta + ". Al terminar, regístrala como ejecutada en el expediente.",
        "EJECUTAR_AUDITORIA", ServicioExpedientes.ENTIDAD, e.getId(), e.getClienteId(), e.getResponsableUsuarioId(), a.getFechaInicioPlan(),
        claveEjecutar(a)));
  }

  /**ejecutada: se cierran «Programar…» y «Ejecutar…», y se crea el paso siguiente*/
  void auditoriaEjecutada(Expediente e, Auditoria a) {
    String nombre = nombre(a.getTipo());
    String nota = "La " + nombre + " se ejecutó el " + fecha(a.getFechaRealInicio()) + ".";
    String clave = claveProgramar(e, a.getTipo());
    if (clave != null) programador.completarTareaAutomatica(e.getOrganizacionId(), clave, nota);
    programador.completarTareaAutomatica(e.getOrganizacionId(), claveEjecutar(a), nota);
    LocalDate fin = a.getFechaRealFin() != null ? a.getFechaRealFin() : a.getFechaRealInicio();
    if (a.getTipo() == TipoAuditoria.ETAPA_1) {
      programador.crearTareaAutomatica(new NuevaTareaAutomatica(e.getOrganizacionId(), "Programar la Etapa 2 de " + e.getCodigo(),
          "La Etapa 1 terminó el " + fecha(fin) + ". Coordina con el cliente las fechas de la Etapa 2 y regístralas en el expediente.",
          "PROGRAMAR_AUDITORIA", ServicioExpedientes.ENTIDAD, e.getId(), e.getClienteId(), e.getResponsableUsuarioId(),
          fin.plusDays(propiedades.diasParaEtapa2()), claveProgramar(e, TipoAuditoria.ETAPA_2)));
    } else if (!presentador.decideIndia(e.getEsquemaCodigo())) {
      programador.crearTareaAutomatica(new NuevaTareaAutomatica(e.getOrganizacionId(), "Tomar la decisión de certificación de " + e.getCodigo(),
          "La " + nombre + " terminó el " + fecha(fin) + ". Revisa el informe y registra la decisión en el expediente.",
          "DECISION_CERTIFICACION", ServicioExpedientes.ENTIDAD, e.getId(), e.getClienteId(), e.getResponsableUsuarioId(),
          fin.plusDays(propiedades.diasParaDecision()), claveDecision(e)));
    }
  }

  /**cancelada: sus seguimientos ya no tienen sentido*/
  void auditoriaCancelada(Expediente e, Auditoria a) {
    String motivo = "Se canceló la " + nombre(a.getTipo()) + ".";
    String clave = claveProgramar(e, a.getTipo());
    if (clave != null) programador.cancelarTareaAutomatica(e.getOrganizacionId(), clave, motivo);
    programador.cancelarTareaAutomatica(e.getOrganizacionId(), claveEjecutar(a), motivo);
  }

  /**decisión registrada: se cierra «Tomar la decisión» y, si emite certificados, se crea «Entregar…»*/
  void decisionRegistrada(Expediente e, TipoDecision tipo, LocalDate fechaDecision) {
    String legible = tipo.name().toLowerCase(Locale.ROOT).replace('_', ' ');
    programador.completarTareaAutomatica(e.getOrganizacionId(), claveDecision(e), "Se registró la decisión de " + legible + ".");
    if (!EMITEN.contains(tipo)) return;
    LocalDate desde = fechaDecision != null ? fechaDecision : LocalDate.now(reloj);
    programador.crearTareaAutomatica(new NuevaTareaAutomatica(e.getOrganizacionId(), "Entregar los certificados de " + e.getCodigo() + " al cliente",
        "Decisión de " + legible + " del " + fecha(desde) + ". Cuando los certificados estén firmados, con los pagos conformes y la encuesta aplicada, registra la entrega.",
        "ENTREGA_CERTIFICADOS", ServicioExpedientes.ENTIDAD, e.getId(), e.getClienteId(), e.getResponsableUsuarioId(),
        desde.plusDays(propiedades.diasParaEntrega()), claveEntrega(e)));
  }

  void entregaRegistrada(Expediente e) {
    programador.completarTareaAutomatica(e.getOrganizacionId(), claveEntrega(e), "Se registró la entrega de los certificados.");
  }

  /**cierra lo que ya pasó y nadie cerró (auditorías programadas, ejecutadas o canceladas antes de esta regla). Nunca crea tareas*/
  @Scheduled(fixedDelayString = "${iqc.seguimientos.conciliacion:PT6H}", initialDelayString = "PT3M")
  @Transactional
  public void conciliarProgramado() {
    int cerradas = conciliar();
    if (cerradas > 0) log.info("Seguimientos cerrados al conciliar con las auditorías: {}", cerradas);
  }

  @Transactional
  int conciliar() {
    var lista = auditorias.findByEstadoIn(EnumSet.of(EstadoAuditoria.PROGRAMADA, EstadoAuditoria.EJECUTADA, EstadoAuditoria.CANCELADA));
    Map<UUID, Expediente> porId = expedientes.findAllById(lista.stream().map(Auditoria::getExpedienteId).distinct().toList()).stream()
        .collect(Collectors.toMap(Expediente::getId, Function.identity()));
    int cerradas = 0;
    for (Auditoria a : lista) {
      Expediente e = porId.get(a.getExpedienteId());
      if (e == null) continue;
      String programar = claveProgramar(e, a.getTipo());
      String nombre = nombre(a.getTipo());
      switch (a.getEstado()) {
        case PROGRAMADA -> { if (programar != null && programador.completarTareaAutomatica(e.getOrganizacionId(), programar,
            "La " + nombre + " ya estaba programada para el " + fecha(a.getFechaInicioPlan()) + ".")) cerradas++; }
        case EJECUTADA -> {
          String nota = "La " + nombre + " ya se había ejecutado el " + fecha(a.getFechaRealInicio()) + ".";
          if (programar != null && programador.completarTareaAutomatica(e.getOrganizacionId(), programar, nota)) cerradas++;
          if (programador.completarTareaAutomatica(e.getOrganizacionId(), claveEjecutar(a), nota)) cerradas++;
        }
        case CANCELADA -> {
          if (programar != null && programador.cancelarTareaAutomatica(e.getOrganizacionId(), programar, "La " + nombre + " está cancelada.")) cerradas++;
          if (programador.cancelarTareaAutomatica(e.getOrganizacionId(), claveEjecutar(a), "La " + nombre + " está cancelada.")) cerradas++;
        }
        default -> { }
      }
    }
    return cerradas;
  }

  /**la clave de la tarea «Programar…» de ese tipo de auditoría; las que crea el registro de la certificación (ServicioExpedientes)*/
  static String claveProgramar(Expediente e, TipoAuditoria tipo) {
    return switch (tipo) {
      case VIGILANCIA_1 -> "expediente:" + e.getId() + ":vigilancia:1";
      case VIGILANCIA_2 -> "expediente:" + e.getId() + ":vigilancia:2";
      case RECERTIFICACION -> "expediente:" + e.getId() + ":recertificacion";
      case ETAPA_2 -> "expediente:" + e.getId() + ":etapa2:programar";
      default -> null;
    };
  }

  private static String claveEjecutar(Auditoria a) { return "auditoria:" + a.getId() + ":ejecutar"; }
  private static String claveDecision(Expediente e) { return "expediente:" + e.getId() + ":decision"; }
  private static String claveEntrega(Expediente e) { return "expediente:" + e.getId() + ":entrega"; }

  static String nombre(TipoAuditoria tipo) {
    return switch (tipo) {
      case ETAPA_1 -> "Etapa 1";
      case ETAPA_2 -> "Etapa 2";
      case VIGILANCIA_1 -> "1ª vigilancia";
      case VIGILANCIA_2 -> "2ª vigilancia";
      case RECERTIFICACION -> "auditoría de recertificación";
      case EXTRAORDINARIA -> "auditoría extraordinaria";
    };
  }

  private static String fecha(LocalDate f) { return f == null ? "(sin fecha)" : FECHA.format(f); }
}
