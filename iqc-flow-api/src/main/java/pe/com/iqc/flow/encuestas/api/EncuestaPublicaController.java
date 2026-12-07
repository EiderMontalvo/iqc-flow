package pe.com.iqc.flow.encuestas.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.EncuestaPublica;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.SolicitudRespuesta;
import pe.com.iqc.flow.encuestas.application.RespuestasPublicas;

/**sin sesión: la abre el cliente desde el portal con el enlace que recibió*/
@RestController
@RequestMapping("/api/v1/publico/encuestas/{token}")
@Tag(name = "Encuesta pública")
public class EncuestaPublicaController {
  private final RespuestasPublicas respuestas;

  public EncuestaPublicaController(RespuestasPublicas respuestas) { this.respuestas = respuestas; }

  @GetMapping
  @Operation(summary = "La encuesta del enlace y si todavía se puede responder")
  public ResponseEntity<EncuestaPublica> ver(@PathVariable String token) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(respuestas.ver(token)); }

  @PostMapping("/respuesta")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Responde la encuesta. Solo se acepta la primera respuesta")
  public void responder(@PathVariable String token, @Valid @RequestBody SolicitudRespuesta s) { respuestas.responder(token, s); }
}
