package pe.com.iqc.flow.procesos.application;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import pe.com.iqc.flow.procesos.domain.Area;
import pe.com.iqc.flow.procesos.domain.Condicion;
import pe.com.iqc.flow.procesos.domain.EstadoFormato;
import pe.com.iqc.flow.procesos.domain.EstadoPaso;
import pe.com.iqc.flow.procesos.domain.EstadoProceso;
import pe.com.iqc.flow.procesos.domain.Paso;
import pe.com.iqc.flow.procesos.domain.Plazos.Plazo;
import pe.com.iqc.flow.procesos.domain.TipoProceso;

public final class DtosProcesos {
  private DtosProcesos() {
  }

  public record NormaSolicitada(@NotBlank @Size(max = 20) String codigo, @NotBlank @Size(max = 20) String edicion) {
  }

  /**
   *paso y pasoDesde: para registrar uno que ya está en marcha; los pasos anteriores quedan hechos. Nulos: empieza hoy en la solicitud.
   *cotizacionId: la cotización aceptada de la que nace; trae sus archivos y solo admite sus normas
   */
  public record SolicitudProceso(@NotNull UUID clienteId, @NotBlank @Size(max = 20) String esquema, @NotNull TipoProceso tipo, @NotEmpty @Size(max = 5) List<@Valid @NotNull NormaSolicitada> normas, Boolean remota,
      LocalDate iniciadoEn, Paso paso, LocalDate pasoDesde, LocalDate fase1En, LocalDate fase2En, LocalDate fase2Fin, LocalDate limiteEn, @Size(max = 4000) String notas, UUID cotizacionId) {
  }

  /**motivoLimite: obligatorio si cambia la fecha límite que ya había (p. ej. la prórroga aprobada)*/
  public record SolicitudEdicion(@NotNull Area esperaA, @NotEmpty @Size(max = 5) List<@Valid @NotNull NormaSolicitada> normas, Boolean remota, @NotNull LocalDate iniciadoEn, LocalDate fase1En, LocalDate fase2En,
      LocalDate fase2Fin, LocalDate limiteEn, @Size(max = 500) String motivoLimite, @Size(max = 4000) String notas) {
  }

  public record SolicitudEspera(@NotNull Area esperaA) {
  }

  /**paso: el que la persona está viendo; si otra ya lo avanzó, no se avanza dos veces. omitir: no hizo falta. favorable: solo en la decisión*/
  public record SolicitudAvance(@NotNull Paso paso, Boolean omitir, Boolean favorable, @Size(max = 500) String motivo) {
  }

  public record SolicitudRetroceso(@NotNull Paso paso, @NotBlank @Size(max = 500) String motivo) {
  }

  public record SolicitudMotivo(@NotBlank @Size(max = 500) String motivo) {
  }

  public record SolicitudPago(LocalDate venceEn, LocalDate pagadoEn) {
  }

  /**en nula: quita la marca*/
  public record SolicitudIaf(LocalDate en, @Size(max = 500) @Pattern(regexp = "|https?://\\S+", message = "El enlace debe empezar por https://") String enlace) {
  }

  public record SolicitudFormato(@NotNull Paso paso, @NotBlank @Size(max = 200) String nombre, @Size(max = 30) String codigo, @Size(max = 10) String version, Boolean firmaCliente) {
  }

  public record SolicitudCatalogo(@Size(max = 30) String codigo, @NotBlank @Size(max = 200) String nombre, @Size(max = 10) String version, @NotNull Boolean activo) {
  }

  public record ClienteProceso(UUID id, String nombre, String documento, String codigoPais) {
  }

  /**iqcCoreEn: cuándo se publicó el certificado de este proceso. iafEn: cuándo se subió al IAF*/
  public record Norma(String codigo, String nombre, String edicion, String designacion, Instant iqcCoreEn, String certificado, LocalDate iafEn, String iafEnlace) {
  }

  /**venceEn: la fijada a mano o la que sale de la regla (calculado). atrasado: venció sin estar pagado*/
  public record Pago(int numero, String concepto, LocalDate venceEn, boolean calculado, LocalDate pagadoEn, boolean atrasado) {
  }

  /**posicion y total: en qué paso va, contando desde 1. dias: cuántos lleva en ese paso. plazo: el más urgente, incluidos los pagos*/
  public record ProcesoResumen(UUID id, ClienteProceso cliente, String esquema, String esquemaNombre, TipoProceso tipo, String tipoNombre, EstadoProceso estado, List<Norma> normas, Paso paso, String pasoNombre,
      int posicion, int total, Instant pasoDesde, long dias, Area esperaA, String esperaNombre, int faltantes, int pagosPendientes, boolean pagoAtrasado, Plazo plazo, boolean atrasado, LocalDate iniciadoEn, Instant cerradoEn,
      String motivoCierre) {
  }

  /**deCotizacion: llegó de la cotización. reservado: lleva precios y quien lo mira no puede ver cotizaciones, así que no lo descarga*/
  public record Archivo(UUID id, String nombre, long tamano, String subidoPor, Instant subidoEn, String retiradoPor, Instant retiradoEn, String motivoRetiro, boolean deCotizacion, boolean reservado) {
  }

  public record Formato(UUID id, String codigo, String nombre, String version, boolean firmaCliente, Condicion condicion, EstadoFormato estado, boolean falta, String nota, String actualizadoPor,
      Instant actualizadoEn, List<Archivo> archivos) {
  }

  public record PasoProceso(Paso paso, String nombre, EstadoPaso estado, Instant desde, Instant hasta, String hechoPor, boolean omitible, List<Formato> formatos) {
  }

  public record CotizacionOrigen(UUID id, String numero) {
  }

  public record Hecho(Instant en, String por, String hecho, String motivo) {
  }

  /**faltan: lo que falta para completar el paso actual. bloqueo: por qué no se puede completar todavía; nulo si se puede*/
  public record ProcesoDetalle(ProcesoResumen resumen, List<PasoProceso> pasos, List<Pago> pagos, List<Plazo> plazos, List<String> faltan, String bloqueo, boolean remota, LocalDate fase1En, LocalDate fase2En,
      LocalDate fase2Fin, LocalDate limiteEn, String notas, String decididoPor, Instant decididoEn, String creadoPor, Instant creadoEn, CotizacionOrigen cotizacion, List<Hecho> historial) {
  }

  public record Opcion(String codigo, String nombre) {
  }

  public record TipoDisponible(TipoProceso codigo, String nombre, List<Opcion> pasos) {
  }

  public record NormaDisponible(String codigo, String nombre, List<String> ediciones) {
  }

  public record EsquemaDisponible(String codigo, String nombre, List<TipoDisponible> tipos, List<NormaDisponible> normas) {
  }

  /**lo que el panel necesita para abrir un proceso y cambiar a quién se espera*/
  public record Opciones(List<EsquemaDisponible> esquemas, List<Opcion> areas) {
  }

  /**certificado vigente del cliente; los límites salen de su vencimiento (ciclo de tres años)*/
  public record CertificadoVigente(String codigo, String norma, String edicion, String designacion, LocalDate expiracion, LocalDate primeraVigilancia, LocalDate segundaVigilancia) {
  }

  public record FormatoCatalogo(UUID id, String esquema, String esquemaNombre, Paso paso, String pasoNombre, List<TipoProceso> tipos, String codigo, String nombre, String version, boolean firmaCliente,
      Condicion condicion, boolean activo) {
  }
}
