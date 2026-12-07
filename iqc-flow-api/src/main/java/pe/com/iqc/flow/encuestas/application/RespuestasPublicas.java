package pe.com.iqc.flow.encuestas.application;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pe.com.iqc.flow.clientes.ClienteReferencia;
import pe.com.iqc.flow.clientes.ConsultaClientes;
import pe.com.iqc.flow.compartido.bitacora.Bitacora;
import pe.com.iqc.flow.compartido.bitacora.EntradaBitacora;
import pe.com.iqc.flow.compartido.bitacora.OrigenOperacion;
import pe.com.iqc.flow.compartido.bitacora.TipoActor;
import pe.com.iqc.flow.compartido.domain.RecursoNoEncontradoException;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.EncuestaPublica;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.EstadoVisible;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.PreguntaPublica;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.SolicitudRespuesta;
import pe.com.iqc.flow.encuestas.domain.Pregunta;
import pe.com.iqc.flow.encuestas.infrastructure.RepositorioEncuestas;
import pe.com.iqc.flow.encuestas.infrastructure.RepositorioEncuestas.FilaEncuesta;
import pe.com.iqc.flow.seguimientos.ProgramadorTareas;
import pe.com.iqc.flow.seguimientos.ProgramadorTareas.NuevaTareaAutomatica;

/**lo que hace el cliente con su enlace, sin sesión: ver la encuesta y responderla una sola vez. El token (192 bits al azar) es la llave*/
@Service
public class RespuestasPublicas {
  private static final Logger LOG = LoggerFactory.getLogger(RespuestasPublicas.class);

  private final RepositorioEncuestas encuestas;
  private final ConsultaClientes clientes;
  private final ProgramadorTareas tareas;
  private final Bitacora bitacora;
  private final TransactionTemplate transaccion;
  private final Clock reloj;

  public RespuestasPublicas(RepositorioEncuestas encuestas, ConsultaClientes clientes, ProgramadorTareas tareas, Bitacora bitacora, TransactionTemplate transaccion, Clock reloj) {
    this.encuestas = encuestas;
    this.clientes = clientes;
    this.tareas = tareas;
    this.bitacora = bitacora;
    this.transaccion = transaccion;
    this.reloj = reloj;
  }

  public EncuestaPublica ver(String token) {
    FilaEncuesta e = buscar(token);
    return new EncuestaPublica(ServicioEncuestas.estado(e, LocalDate.now(reloj)), cliente(e).razonSocial(), e.servicio().nombre(), e.anio(), e.venceEn(),
        Arrays.stream(Pregunta.values()).map(p -> new PreguntaPublica(p, p.titulo(), p.ayuda(), p.obligatoria())).toList(), Pregunta.RECOMENDACION, Pregunta.COMENTARIO);
  }

  public void responder(String token, SolicitudRespuesta s) {
    for (Pregunta p : Pregunta.values()) {
      if (p.obligatoria() && !s.calificaciones().containsKey(p)) throw new ReglaNegocioException("RESPUESTA_INCOMPLETA", "Falta calificar «" + p.titulo() + "».");
    }
    transaccion.executeWithoutResult(t -> guardar(token, s));
    // Aparte: si la tarea no se puede crear, la respuesta del cliente no se pierde
    try {
      FilaEncuesta e = buscar(token);
      if (e.requiereAtencion()) avisar(e);
    } catch (RuntimeException ex) {
      LOG.error("La encuesta se guardó, pero no se pudo crear la tarea para atenderla", ex);
    }
  }

  private void guardar(String token, SolicitudRespuesta s) {
    Instant ahora = reloj.instant();
    LocalDate hoy = LocalDate.now(reloj);
    if (!encuestas.responder(token, s.calificaciones(), s.recomendacion(), texto(s.comentario()), s.nombre().strip(), texto(s.cargo()), ahora, hoy)) {
      throw ServicioEncuestas.estado(buscar(token), hoy) == EstadoVisible.VENCIDA
          ? new ReglaNegocioException("ENCUESTA_VENCIDA", "El plazo para responder esta encuesta terminó.")
          : new ReglaNegocioException("ENCUESTA_RESPONDIDA", "Esta encuesta ya fue respondida. Se responde una sola vez por empresa.");
    }
    FilaEncuesta e = buscar(token);
    bitacora.registrar(EntradaBitacora.accion("ENCUESTA_RESPONDIDA").entidad(ServicioEncuestas.ENTIDAD, e.id()).organizacion(e.organizacionId()).actor(null, TipoActor.SISTEMA).origen(OrigenOperacion.WEB)
        .estadoNuevo(Map.of("satisfaccion", e.calificaciones().get(Pregunta.SATISFACCION), "recomendacion", e.recomendacion())));
  }

  private void avisar(FilaEncuesta e) {
    ClienteReferencia c = cliente(e);
    String descripcion = "Respondió la encuesta de " + e.servicio().nombre().toLowerCase(java.util.Locale.ROOT) + " " + e.anio() + " con satisfacción " + e.calificaciones().get(Pregunta.SATISFACCION)
        + " de 5 y recomendación " + e.recomendacion() + " de 10. Léela en Satisfacción y llama al cliente. Si es una queja, regístrala en su proceso formal.";
    tareas.crearTareaAutomatica(new NuevaTareaAutomatica(e.organizacionId(), recortar("Atender la encuesta de " + c.razonSocial()), descripcion, "LLAMADA", ServicioEncuestas.ENTIDAD, e.id(), c.id(),
        e.enviadaPor() != null ? e.enviadaPor() : e.creadaPor(), LocalDate.now(reloj).plusDays(2), "encuesta:" + e.id() + ":atender"));
  }

  private FilaEncuesta buscar(String token) { return encuestas.porToken(token).orElseThrow(() -> new RecursoNoEncontradoException("Encuesta", "del enlace")); }

  private ClienteReferencia cliente(FilaEncuesta e) { return clientes.buscar(e.organizacionId(), e.clienteId()).orElseThrow(); }

  private static String recortar(String s) { return s.length() <= 200 ? s : s.substring(0, 199) + "…"; }

  private static String texto(String s) { return s == null || s.isBlank() ? null : s.strip(); }
}
