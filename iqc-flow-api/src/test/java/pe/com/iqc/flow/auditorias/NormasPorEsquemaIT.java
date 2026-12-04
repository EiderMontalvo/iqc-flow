package pe.com.iqc.flow.auditorias;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import pe.com.iqc.flow.PruebaIntegracion;
import pe.com.iqc.flow.identidad.domain.CodigosRol;

/**cada esquema emite solo sus normas (V24): con SAE, ISO 14001:2015, ISO 37001:2016 e ISO 37001:2025*/
class NormasPorEsquemaIT extends PruebaIntegracion {
  private MockHttpSession master;
  private String cliente;

  @BeforeEach
  void preparar() throws Exception {
    crearUsuario("gerencia@iqcperu.com", false, CodigosRol.MASTER);
    master = iniciarSesion("gerencia@iqcperu.com");
    cliente = JsonPath.read(mvc.perform(post("/api/v1/clientes").session(master).with(csrf()).contentType(MediaType.APPLICATION_JSON)
        .content("{\"razonSocial\": \"Constructora Andina SAC\", \"tipoDocumento\": \"RUC\", \"numeroDocumento\": \"20131312955\"}"))
        .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
  }

  private int registrar(String esquema, String norma, String edicion, String codigo) throws Exception {
    LocalDate hoy = LocalDate.now();
    return mvc.perform(post("/api/v1/certificados/registro-directo").session(master).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
        {"clienteId": "%s", "esquema": "%s", "alcance": "Diseño y construcción de obras civiles",
         "fechaOtorgamiento": "%s", "fechaEmision": "%s", "fechaExpiracion": "%s", "motivo": "Prueba",
         "certificados": [{"norma": "%s", "edicion": "%s", "codigo": "%s"}]}""".formatted(cliente, esquema, hoy, hoy, hoy.plusYears(3).minusDays(1), norma, edicion, codigo)))
        .andReturn().getResponse().getStatus();
  }

  @Test
  void conSaeSoloSeEmitenSusNormasYElCatalogoLasMuestra() throws Exception {
    mvc.perform(get("/api/v1/catalogos/esquemas-acreditacion").session(master))
        .andExpect(jsonPath("$[?(@.codigo == 'SAE')].normasPermitidas.length()").value(3))
        .andExpect(jsonPath("$[?(@.codigo == 'INACAL')].normasPermitidas.length()").value(0));

    assertThat(registrar("SAE", "ISO_9001", "2015", "PE-SAE-09920260111")).isEqualTo(422);
    assertThat(registrar("SAE", "ISO_37001", "2025", "PE-SAE-09920260112A")).isEqualTo(201);
    // un esquema sin lista emite cualquier norma del catálogo
    assertThat(registrar("INACAL", "ISO_9001", "2015", "PE-INA-09920260113")).isEqualTo(201);
  }
}
