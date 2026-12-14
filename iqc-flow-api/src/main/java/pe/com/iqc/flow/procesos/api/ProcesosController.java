package pe.com.iqc.flow.procesos.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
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
import org.springframework.validation.annotation.Validated;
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
import pe.com.iqc.flow.procesos.application.DtosProcesos.CertificadoVigente;
import pe.com.iqc.flow.procesos.application.DtosProcesos.FormatoCatalogo;
import pe.com.iqc.flow.procesos.application.DtosProcesos.Opciones;
import pe.com.iqc.flow.procesos.application.DtosProcesos.ProcesoDetalle;
import pe.com.iqc.flow.procesos.application.DtosProcesos.ProcesoResumen;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudAvance;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudCatalogo;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudEdicion;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudEspera;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudFormato;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudIaf;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudMotivo;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudPago;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudProceso;
import pe.com.iqc.flow.procesos.application.DtosProcesos.SolicitudRetroceso;
import pe.com.iqc.flow.procesos.application.ServicioCatalogoProcesos;
import pe.com.iqc.flow.procesos.application.ServicioProcesos;
import pe.com.iqc.flow.procesos.application.ServicioProcesos.ArchivoSubido;
import pe.com.iqc.flow.procesos.domain.EstadoFormato;

@RestController
@RequestMapping("/api/v1/procesos")
@Tag(name = "Procesos de certificación")
@Validated
public class ProcesosController {
  private final ServicioProcesos servicio;
  private final ServicioCatalogoProcesos catalogo;

  public ProcesosController(ServicioProcesos servicio, ServicioCatalogoProcesos catalogo) {
    this.servicio = servicio;
    this.catalogo = catalogo;
  }

  @GetMapping
  @Operation(summary = "Todos los procesos abiertos, o los cerrados con `abiertos=false` (procesos:leer)")
  public List<ProcesoResumen> listar(@RequestParam(defaultValue = "true") boolean abiertos) { return servicio.listar(abiertos); }

  @GetMapping("/opciones")
  @Operation(summary = "Acreditadoras, tipos con sus pasos, normas y áreas que se pueden elegir (procesos:leer)")
  public Opciones opciones() { return servicio.opciones(); }

  @GetMapping("/certificados")
  @Operation(summary = "Certificados vigentes de una empresa con una acreditadora y los límites de sus vigilancias (procesos:leer)")
  public List<CertificadoVigente> certificados(@RequestParam UUID clienteId, @RequestParam String esquema) { return servicio.certificados(clienteId, esquema); }

  @GetMapping("/{id}")
  @Operation(summary = "Un proceso con sus pasos, documentos, pagos, plazos e historial (procesos:leer)")
  public ProcesoDetalle obtener(@PathVariable UUID id) { return servicio.obtener(id); }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Abre un proceso; con `paso`, registra uno que ya está en marcha (procesos:gestionar)")
  public ProcesoDetalle crear(@Valid @RequestBody SolicitudProceso s) { return servicio.crear(s); }

  @PutMapping("/{id}")
  @Operation(summary = "Cambia normas, fechas, modalidad, a quién se espera y notas (procesos:gestionar)")
  public ProcesoDetalle editar(@PathVariable UUID id, @Valid @RequestBody SolicitudEdicion s) { return servicio.editar(id, s); }

  @PutMapping("/{id}/espera")
  @Operation(summary = "Cambia a quién se espera en el paso actual (procesos:gestionar)")
  public ProcesoDetalle esperar(@PathVariable UUID id, @Valid @RequestBody SolicitudEspera s) { return servicio.esperar(id, s.esperaA()); }

  @PostMapping("/{id}/avance")
  @Operation(summary = "Completa u omite el paso actual. Si falta algo pide motivo; la decisión exige además decisiones:registrar (procesos:gestionar)")
  public ProcesoDetalle avanzar(@PathVariable UUID id, @Valid @RequestBody SolicitudAvance s) { return servicio.avanzar(id, s); }

  @PostMapping("/{id}/retroceso")
  @Operation(summary = "Vuelve a un paso anterior, con motivo (procesos:gestionar)")
  public ProcesoDetalle retroceder(@PathVariable UUID id, @Valid @RequestBody SolicitudRetroceso s) { return servicio.retroceder(id, s); }

  @PostMapping("/{id}/cancelacion")
  @Operation(summary = "Cancela el proceso, con motivo (procesos:gestionar)")
  public ProcesoDetalle cancelar(@PathVariable UUID id, @Valid @RequestBody SolicitudMotivo s) { return servicio.cancelar(id, s.motivo()); }

  @PostMapping("/{id}/reapertura")
  @Operation(summary = "Reabre un proceso cerrado, con motivo (procesos:gestionar)")
  public ProcesoDetalle reabrir(@PathVariable UUID id, @Valid @RequestBody SolicitudMotivo s) { return servicio.reabrir(id, s.motivo()); }

  @PostMapping("/{id}/documentos")
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Agrega a un paso un documento que el catálogo no prevé (procesos:gestionar)")
  public ProcesoDetalle agregarFormato(@PathVariable UUID id, @Valid @RequestBody SolicitudFormato s) { return servicio.agregarFormato(id, s); }

  @PostMapping(value = "/{id}/documentos/{formatoId}", consumes = "multipart/form-data")
  @Operation(summary = "Cambia el estado de un documento y guarda sus archivos: PDF, imagen, Office, correo o texto (procesos:gestionar)")
  public ProcesoDetalle registrarFormato(@PathVariable UUID id, @PathVariable UUID formatoId, @RequestParam EstadoFormato estado, @RequestParam(required = false) @Size(max = 500) String nota,
      @RequestPart(required = false) @Size(max = 10) List<MultipartFile> archivos) throws IOException {
    List<ArchivoSubido> subidos = new ArrayList<>();
    if (archivos != null) for (MultipartFile a : archivos) subidos.add(new ArchivoSubido(a.getOriginalFilename(), a.getBytes()));
    return servicio.registrarFormato(id, formatoId, estado, nota, subidos);
  }

  @PostMapping("/{id}/archivos/{archivoId}/retiro")
  @Operation(summary = "Retira un archivo con motivo; se conserva (procesos:gestionar)")
  public ProcesoDetalle retirarArchivo(@PathVariable UUID id, @PathVariable UUID archivoId, @Valid @RequestBody SolicitudMotivo s) { return servicio.retirarArchivo(id, archivoId, s.motivo()); }

  @GetMapping("/{id}/archivos/{archivoId}/contenido")
  @Operation(summary = "Descarga un archivo del proceso (procesos:leer)")
  public ResponseEntity<byte[]> descargar(@PathVariable UUID id, @PathVariable UUID archivoId) {
    ServicioProcesos.Descarga d = servicio.descargar(id, archivoId);
    return ResponseEntity.ok().contentType(MediaType.parseMediaType(d.tipo())).header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(d.nombre(), StandardCharsets.UTF_8).build().toString())
        .header("X-Content-Type-Options", "nosniff").body(d.contenido());
  }

  @PutMapping("/{id}/pagos/{numero}")
  @Operation(summary = "Marca un pago como conforme, lo desmarca o cambia su vencimiento (procesos:gestionar)")
  public ProcesoDetalle registrarPago(@PathVariable UUID id, @PathVariable int numero, @Valid @RequestBody SolicitudPago s) { return servicio.registrarPago(id, numero, s); }

  @PutMapping("/{id}/normas/{norma}/iaf")
  @Operation(summary = "Marca que el certificado de esa norma ya está en el IAF, con fecha y enlace (procesos:gestionar)")
  public ProcesoDetalle marcarIaf(@PathVariable UUID id, @PathVariable String norma, @Valid @RequestBody SolicitudIaf s) { return servicio.marcarIaf(id, norma, s); }

  @GetMapping("/catalogo")
  @Operation(summary = "Formatos que pide cada paso, con su versión vigente (procesos:leer)")
  public List<FormatoCatalogo> catalogo() { return catalogo.listar(); }

  @PutMapping("/catalogo/{id}")
  @Operation(summary = "Cambia el código, el nombre o la versión de un formato, o deja de pedirlo (organizacion:configurar)")
  public List<FormatoCatalogo> editarCatalogo(@PathVariable UUID id, @Valid @RequestBody SolicitudCatalogo s) { return catalogo.editar(id, s); }
}
