package pe.com.iqc.flow.encuestas.application;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import pe.com.iqc.flow.clientes.ConsultaClientes.ContactoCorreo;
import pe.com.iqc.flow.encuestas.domain.Pregunta;
import pe.com.iqc.flow.encuestas.domain.ServicioEvaluado;

public final class DtosEncuestas {
  private DtosEncuestas() {
  }

  /**VENCIDA no se guarda: es una pendiente que pasó su fecha (al reenviarla se amplía el plazo)*/
  public enum EstadoVisible { PENDIENTE, VENCIDA, RESPONDIDA, ANULADA }

  public record SolicitudEncuesta(@NotNull UUID clienteId, @NotNull ServicioEvaluado servicio, @NotNull Integer anio) {
  }

  public record SolicitudEnvioEncuesta(@NotBlank @Size(max = 40) String cuenta, @NotBlank @Size(max = 1000) String para, @NotBlank @Size(max = 300) String asunto,
      @NotBlank @Size(max = 20_000) String texto) {
  }

  public record SolicitudAnulacion(@NotBlank @Size(max = 500) String motivo) {
  }

  /**calificaciones: de 1 a 5 por pregunta; las que no aplican se omiten*/
  public record SolicitudRespuesta(@NotNull @Size(max = 10) Map<Pregunta, @NotNull @Min(1) @Max(5) Integer> calificaciones, @NotNull @Min(0) @Max(10) Integer recomendacion,
      @Size(max = 4000) String comentario, @NotBlank @Size(max = 200) String nombre, @Size(max = 150) String cargo) {
  }

  public record Referencia(UUID id, String nombre) {
  }

  /**requiereAtencion: alguna calificación de 1 o 2, o recomendación de 6 o menos*/
  public record Respuesta(Instant en, String nombre, String cargo, Map<Pregunta, Integer> calificaciones, int recomendacion, String comentario, boolean requiereAtencion) {
  }

  /**enlace: solo mientras se puede responder*/
  public record Encuesta(UUID id, Referencia cliente, String documentoCliente, ServicioEvaluado servicio, String servicioNombre, int anio, List<String> normas, EstadoVisible estado, String enlace,
      LocalDate venceEn, String creadaPor, Instant creadaEn, Instant enviadaEn, String enviadaA, String motivoAnulacion, Respuesta respuesta) {
  }

  public record CuentaCorreo(String cuenta, String remitente) {
  }

  public record PropuestaEnvio(List<CuentaCorreo> cuentas, String cuentaSugerida, List<ContactoCorreo> contactos, String asunto, String texto) {
  }

  /**promedio nulo si nadie la calificó*/
  public record PromedioPregunta(Pregunta pregunta, String titulo, Double promedio, int respuestas) {
  }

  /**satisfechos: porcentaje con satisfacción general de 4 o 5*/
  public record Grupo(String clave, String nombre, int respuestas, int satisfechos) {
  }

  /**
   *satisfechos y recomendacionNeta (NPS: % de 9 y 10 menos % de 0 a 6) son nulos sin respuestas. distribucion: cuántos dieron 1, 2, 3, 4 y 5
   *en satisfacción general. anios y normas: para los filtros
   */
  public record Resultados(int encuestas, int respondidas, int requierenAtencion, Integer satisfechos, Integer recomendacionNeta, List<PromedioPregunta> preguntas, List<Integer> distribucion,
      List<Grupo> porServicio, List<Grupo> porNorma, List<Integer> anios, List<Referenciado> normas) {
  }

  public record Referenciado(String codigo, String nombre) {
  }

  public record PreguntaPublica(Pregunta codigo, String titulo, String ayuda, boolean obligatoria) {
  }

  /**lo que ve quien abre el enlace; nunca las respuestas ya dadas*/
  public record EncuestaPublica(EstadoVisible estado, String empresa, String servicio, int anio, LocalDate venceEn, List<PreguntaPublica> preguntas, String recomendacion, String comentario) {
  }
}
