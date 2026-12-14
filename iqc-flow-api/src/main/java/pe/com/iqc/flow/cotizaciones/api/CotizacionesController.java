package pe.com.iqc.flow.cotizaciones.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import pe.com.iqc.flow.compartido.api.RespuestaPaginada;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.CotizacionDetalle;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.CotizacionResumen;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.EvidenciasCotizacion;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.ResumenCotizaciones;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.SolicitudAnulacion;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.SolicitudCorreccion;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.SolicitudCotizacion;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.SolicitudEliminacion;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.SolicitudEnvio;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.SolicitudRespuesta;
import pe.com.iqc.flow.cotizaciones.application.DtosCotizaciones.SolicitudRetiro;
import pe.com.iqc.flow.cotizaciones.application.ServicioAnalisisSolicitud.AnalisisSolicitud;
import pe.com.iqc.flow.cotizaciones.application.ServicioAnalisisSolicitud;
import pe.com.iqc.flow.cotizaciones.application.ServicioCotizaciones;
import pe.com.iqc.flow.cotizaciones.application.ServicioEvidencias.Archivo;
import pe.com.iqc.flow.cotizaciones.application.ServicioEvidencias;
import pe.com.iqc.flow.cotizaciones.domain.EstadoCotizacion;
import pe.com.iqc.flow.cotizaciones.domain.TipoEvidencia;

@RestController
@RequestMapping("/api/v1/cotizaciones")
@Tag(name = "Cotizaciones")
public class CotizacionesController {
  private final ServicioCotizaciones servicio;
  private final ServicioAnalisisSolicitud analisis;
  private final ServicioEvidencias evidencias;

  public CotizacionesController(ServicioCotizaciones servicio, ServicioAnalisisSolicitud analisis, ServicioEvidencias evidencias) {
    this.servicio = servicio;
    this.analisis = analisis;
    this.evidencias = evidencias;
  }

  @PostMapping(value = "/analisis-solicitud", consumes = "multipart/form-data")
  @Operation(summary = "Analiza la solicitud de un cliente (PDF, Word o texto) y propone los datos de la cotización; no guarda nada")
  public AnalisisSolicitud analizarSolicitud(@RequestParam(required = false) MultipartFile archivo,
      @RequestParam(required = false) String texto) throws IOException {
    if ((archivo == null || archivo.isEmpty()) && (texto == null || texto.isBlank())) {
      throw new pe.com.iqc.flow.compartido.domain.ReglaNegocioException("SOLICITUD_VACIA", "Sube el archivo de la solicitud o pega su texto.");
    }
    if (archivo != null && archivo.getSize() > 15L * 1024 * 1024) {
      throw new pe.com.iqc.flow.compartido.domain.ReglaNegocioException("SOLICITUD_GRANDE", "El archivo supera los 15 MB.");
    }
    return analisis.analizar(archivo == null ? null : archivo.getBytes(), texto);
  }

  @GetMapping
  @Operation(summary = "Cotizaciones; filtros por estado, sin respuesta, cliente o texto (número, razón social o RUC)")
  public RespuestaPaginada<CotizacionResumen> listar(@RequestParam(required = false) EstadoCotizacion estado,
      @RequestParam(defaultValue = "false") boolean sinRespuesta, @RequestParam(required = false) String texto,
      @RequestParam(required = false) UUID clienteId, @RequestParam(defaultValue = "0") @Min(0) int pagina,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int tamano) {
    return RespuestaPaginada.de(servicio.listar(estado, sinRespuesta, texto, clienteId, pagina, tamano));
  }

  @GetMapping("/resumen")
  @Operation(summary = "Cifras de la cabecera: borradores, enviadas, sin respuesta, aceptadas del mes y conversión")
  public ResumenCotizaciones resumen() { return servicio.resumen(); }

  @GetMapping("/{id}")
  public CotizacionDetalle obtener(@PathVariable UUID id) { return servicio.obtener(id); }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Crea una cotización en borrador con número correlativo COT-AAAA-0001")
  public CotizacionDetalle crear(@Valid @RequestBody SolicitudCotizacion s) { return servicio.crear(s); }

  @PostMapping(consumes = "multipart/form-data")
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Crea la cotización (`datos`, en JSON) y guarda como evidencia la solicitud del cliente: el `archivo` y/o el `texto` pegado")
  public CotizacionDetalle crearConSolicitud(@Valid @RequestPart("datos") SolicitudCotizacion s, @RequestPart(required = false) MultipartFile archivo,
      @RequestParam(required = false) @Size(max = 60_000) String texto) throws IOException {
    List<Archivo> solicitud = new ArrayList<>();
    if (archivo != null && !archivo.isEmpty()) solicitud.add(new Archivo(archivo.getOriginalFilename(), archivo.getBytes()));
    if (texto != null && !texto.isBlank()) solicitud.add(Archivo.deTexto("Solicitud del cliente (texto pegado).txt", texto));
    return servicio.crear(s, solicitud);
  }

  @GetMapping("/{id}/evidencias")
  @Operation(summary = "Evidencias de la cotización (también las retiradas) y las que faltan según su estado (cotizaciones:leer)")
  public EvidenciasCotizacion evidencias(@PathVariable UUID id) { return evidencias.listar(id); }

  @PostMapping(value = "/{id}/evidencias", consumes = "multipart/form-data")
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Agrega una evidencia, en cualquier estado: PDF, imagen, Office, correo o texto de hasta 15 MB (cotizaciones:gestionar)")
  public EvidenciasCotizacion agregarEvidencia(@PathVariable UUID id, @RequestParam TipoEvidencia tipo, @RequestParam(required = false) @Size(max = 500) String descripcion,
      @RequestPart MultipartFile archivo) throws IOException {
    return evidencias.agregar(id, tipo, descripcion, new Archivo(archivo.getOriginalFilename(), archivo.getBytes()));
  }

  @PostMapping("/{id}/evidencias/{evidenciaId}/retiro")
  @Operation(summary = "Retira una evidencia con motivo; el archivo se conserva (cotizaciones:gestionar)")
  public EvidenciasCotizacion retirarEvidencia(@PathVariable UUID id, @PathVariable UUID evidenciaId, @Valid @RequestBody SolicitudRetiro s) { return evidencias.retirar(id, evidenciaId, s.motivo()); }

  @GetMapping("/{id}/evidencias/{evidenciaId}/contenido")
  @Operation(summary = "Descarga una evidencia (cotizaciones:leer)")
  public ResponseEntity<byte[]> descargarEvidencia(@PathVariable UUID id, @PathVariable UUID evidenciaId) {
    ServicioEvidencias.Descarga d = evidencias.descargar(id, evidenciaId);
    return ResponseEntity.ok().contentType(MediaType.parseMediaType(d.tipo())).header(HttpHeaders.CONTENT_DISPOSITION, adjunto(d.nombre())).header("X-Content-Type-Options", "nosniff").body(d.contenido());
  }

  @GetMapping("/{id}/evidencias/zip")
  @Operation(summary = "Todas las evidencias vigentes en un ZIP, con un índice en Excel (cotizaciones:leer)")
  public void descargarEvidencias(@PathVariable UUID id, HttpServletResponse respuesta) throws IOException {
    String nombre = evidencias.nombreZip(id); // antes de escribir: si no existe o no hay permiso, responde con su error
    respuesta.setContentType("application/zip");
    respuesta.setHeader(HttpHeaders.CONTENT_DISPOSITION, adjunto(nombre));
    evidencias.escribirZip(id, respuesta.getOutputStream());
  }

  private static String adjunto(String nombre) { return ContentDisposition.attachment().filename(nombre, StandardCharsets.UTF_8).build().toString(); }

  @PutMapping("/{id}")
  @Operation(summary = "Edita una cotización en borrador")
  public CotizacionDetalle editar(@PathVariable UUID id, @Valid @RequestBody SolicitudCotizacion s) { return servicio.editar(id, s); }

  @PostMapping("/{id}/envio")
  @Operation(summary = "Marca la cotización como enviada (fecha y destinatarios)")
  public CotizacionDetalle enviar(@PathVariable UUID id, @Valid @RequestBody SolicitudEnvio s) { return servicio.enviar(id, s); }

  @PostMapping("/{id}/respuesta")
  @Operation(summary = "Registra la respuesta del cliente: aceptada o rechazada (con motivo)")
  public CotizacionDetalle responder(@PathVariable UUID id, @Valid @RequestBody SolicitudRespuesta s) { return servicio.responder(id, s); }

  @PostMapping("/{id}/anulacion")
  public CotizacionDetalle anular(@PathVariable UUID id, @Valid @RequestBody SolicitudAnulacion s) { return servicio.anular(id, s); }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Elimina un borrador (nunca enviado). Una enviada se anula")
  public void eliminar(@PathVariable UUID id, @RequestParam long version) { servicio.eliminar(id, new SolicitudEliminacion(version)); }

  @PostMapping("/{id}/duplicado")
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Cotizar de nuevo: borrador con número nuevo a partir de una aceptada, rechazada o anulada")
  public CotizacionDetalle duplicar(@PathVariable UUID id) { return servicio.duplicar(id); }

  @PostMapping("/{id}/correccion")
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Corregir una enviada: borrador con número nuevo y la original anulada como reemplazada")
  public CotizacionDetalle corregir(@PathVariable UUID id, @Valid @RequestBody SolicitudCorreccion s) { return servicio.corregir(id, s); }
}
