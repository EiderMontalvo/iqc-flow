package pe.com.iqc.flow.encuestas.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pe.com.iqc.flow.compartido.api.RespuestaPaginada;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Encuesta;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.PropuestaEnvio;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Resultados;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.SolicitudAnulacion;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.SolicitudEncuesta;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.SolicitudEnvioEncuesta;
import pe.com.iqc.flow.encuestas.application.ServicioEncuestas;
import pe.com.iqc.flow.encuestas.domain.ServicioEvaluado;

@RestController
@RequestMapping("/api/v1/encuestas")
@Tag(name = "Encuestas de satisfacción")
@Validated
public class EncuestasController {
  private final ServicioEncuestas servicio;

  public EncuestasController(ServicioEncuestas servicio) { this.servicio = servicio; }

  @GetMapping
  @Operation(summary = "Encuestas; situacion: PENDIENTE, VENCIDA, RESPONDIDA, ANULADA o ATENCION (calificación baja). Sin ella, todas menos las anuladas (encuestas:leer)")
  public RespuestaPaginada<Encuesta> listar(@RequestParam(required = false) Integer anio, @RequestParam(required = false) ServicioEvaluado servicio, @RequestParam(required = false) String norma,
      @RequestParam(required = false) @Pattern(regexp = "PENDIENTE|VENCIDA|RESPONDIDA|ANULADA|ATENCION") String situacion, @RequestParam(required = false) String texto,
      @RequestParam(defaultValue = "0") @Min(0) int pagina, @RequestParam(defaultValue = "20") @Min(1) @Max(100) int tamano) {
    return this.servicio.listar(anio, servicio, norma, situacion, texto, pagina, tamano);
  }

  @GetMapping("/resultados")
  @Operation(summary = "Satisfacción, recomendación y promedios por pregunta, servicio y norma (encuestas:leer)")
  public Resultados resultados(@RequestParam(required = false) Integer anio, @RequestParam(required = false) ServicioEvaluado servicio, @RequestParam(required = false) String norma) {
    return this.servicio.resultados(anio, servicio, norma);
  }

  @GetMapping("/excel")
  @Operation(summary = "Resultados y respuestas en Excel, como evidencia (encuestas:leer)")
  public ResponseEntity<byte[]> excel(@RequestParam(required = false) Integer anio, @RequestParam(required = false) ServicioEvaluado servicio, @RequestParam(required = false) String norma) {
    return ResponseEntity.ok().contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
        .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("satisfaccion-clientes" + (anio == null ? "" : "-" + anio) + ".xlsx").build().toString())
        .body(this.servicio.exportar(anio, servicio, norma));
  }

  @GetMapping("/{id}")
  public Encuesta obtener(@PathVariable UUID id) { return servicio.obtener(id); }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Crea la encuesta de una empresa para un servicio y año; solo puede haber una (encuestas:gestionar)")
  public Encuesta crear(@Valid @RequestBody SolicitudEncuesta s) { return servicio.crear(s); }

  @GetMapping("/{id}/envio")
  @Operation(summary = "Cuentas, contactos, asunto y texto propuestos para enviarla (encuestas:gestionar)")
  public PropuestaEnvio propuesta(@PathVariable UUID id) { return servicio.propuesta(id); }

  @PostMapping("/{id}/envios")
  @Operation(summary = "Envía el enlace por correo y renueva el plazo (encuestas:gestionar)")
  public Encuesta enviar(@PathVariable UUID id, @Valid @RequestBody SolicitudEnvioEncuesta s) { return servicio.enviar(id, s); }

  @PostMapping("/{id}/anulacion")
  @Operation(summary = "Anula una encuesta sin responder; su enlace deja de funcionar (encuestas:gestionar)")
  public Encuesta anular(@PathVariable UUID id, @Valid @RequestBody SolicitudAnulacion s) { return servicio.anular(id, s.motivo()); }
}
