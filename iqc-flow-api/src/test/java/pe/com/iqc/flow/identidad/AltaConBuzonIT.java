package pe.com.iqc.flow.identidad;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import pe.com.iqc.flow.PruebaIntegracion;
import pe.com.iqc.flow.buzones.BuzonesCorporativos;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import pe.com.iqc.flow.identidad.domain.CodigosRol;

/**alta de una persona con su buzón @iqcperu.net: el servidor de correo se simula, el usuario y la bitácora son reales*/
class AltaConBuzonIT extends PruebaIntegracion {
  @MockitoBean private BuzonesCorporativos buzones;

  private MockHttpSession master;
  private MockHttpSession administrador;

  @BeforeEach
  void preparar() throws Exception {
    when(buzones.disponible()).thenReturn(true);
    when(buzones.dominio()).thenReturn("iqcperu.net");
    crearUsuario("gerencia@iqcperu.com", false, CodigosRol.MASTER);
    crearUsuario("admin@iqcperu.com", false, CodigosRol.ADMINISTRADOR);
    master = iniciarSesion("gerencia@iqcperu.com");
    administrador = iniciarSesion("admin@iqcperu.com");
  }

  private String alta(String parteLocal) {
    return """
        {"parteLocal": "%s", "nombre": "Ana Ríos", "contrasenaInicial": "Inicio-Seguro-2026", "roles": ["COMERCIAL"]}""".formatted(parteLocal);
  }

  @Test
  void creaElBuzonYElUsuarioConEseCorreoYDevuelveLaClaveUnaVez() throws Exception {
    mvc.perform(get("/api/v1/usuarios/buzones/estado").session(master)).andExpect(jsonPath("$.disponible").value(true))
        .andExpect(jsonPath("$.dominio").value("iqcperu.net"));

    String r = mvc.perform(post("/api/v1/usuarios/con-buzon").session(master).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(alta(" Ana.Rios ")))
        .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
    assertThat((String) JsonPath.read(r, "$.correo")).isEqualTo("ana.rios@iqcperu.net");
    assertThat((String) JsonPath.read(r, "$.usuario.correo")).isEqualTo("ana.rios@iqcperu.net");
    String clave = JsonPath.read(r, "$.contrasenaBuzon");
    assertThat(clave).hasSize(18);
    verify(buzones).crear(eq("ana.rios"), eq(clave));
    assertThat(jdbc.queryForObject("SELECT count(*) FROM bitacora WHERE accion = 'BUZON_CREADO'", Integer.class)).isEqualTo(1);
  }

  @Test
  void soloMasterPuedeCrearBuzones() throws Exception {
    mvc.perform(get("/api/v1/usuarios/buzones/estado").session(administrador)).andExpect(status().isForbidden());
    mvc.perform(post("/api/v1/usuarios/con-buzon").session(administrador).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(alta("ana.rios")))
        .andExpect(status().isForbidden());
    verify(buzones, never()).crear(anyString(), anyString());
  }

  @Test
  void siElServidorDeCorreoLoRechazaNoSeCreaElUsuario() throws Exception {
    doThrow(new ReglaNegocioException("BUZONES_RECHAZADO", "No se pudo crear el correo: already exists")).when(buzones).crear(anyString(), any());
    mvc.perform(post("/api/v1/usuarios/con-buzon").session(master).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(alta("ana.rios")))
        .andExpect(status().isUnprocessableContent());
    assertThat(jdbc.queryForObject("SELECT count(*) FROM usuarios WHERE correo = 'ana.rios@iqcperu.net'", Integer.class)).isZero();
  }

  @Test
  void siElUsuarioNoSePuedeCrearSeBorraElBuzonRecienCreado() throws Exception {
    // un rol inexistente hace fallar el alta del usuario después de crear el buzón
    String conRolMalo = """
        {"parteLocal": "luis.paz", "nombre": "Luis Paz", "contrasenaInicial": "Inicio-Seguro-2026", "roles": ["NO_EXISTE"]}""";
    mvc.perform(post("/api/v1/usuarios/con-buzon").session(master).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(conRolMalo))
        .andExpect(status().is4xxClientError());
    verify(buzones).eliminar("luis.paz");
  }

  @Test
  void rechazaUnaParteLocalInvalidaSinLlamarAlServidor() throws Exception {
    mvc.perform(post("/api/v1/usuarios/con-buzon").session(master).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(alta("ana rios!")))
        .andExpect(status().isUnprocessableContent());
    verify(buzones, never()).crear(anyString(), anyString());
  }
}
