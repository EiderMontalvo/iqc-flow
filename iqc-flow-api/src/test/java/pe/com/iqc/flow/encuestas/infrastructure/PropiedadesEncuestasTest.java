package pe.com.iqc.flow.encuestas.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;

class PropiedadesEncuestasTest {

  @Test
  void elPaisConPortalPropioLoUsaYLosDemasCaenEnElDeSuMarca() {
    PropiedadesEncuestas p = new PropiedadesEncuestas(45, "", Map.of("PE", " https://satisfaccion.iqcperu.com ", "EC", ""));
    assertThat(p.portalDe("PE")).isEqualTo("https://satisfaccion.iqcperu.com");
    assertThat(p.portalDe("EC")).isEmpty();
    assertThat(p.portalDe("CO")).isEmpty();
    assertThat(p.portalDe(null)).isEmpty();
  }

  @Test
  void elPortalUnicoDePruebaMandaSobreLosDeCadaPais() {
    PropiedadesEncuestas p = new PropiedadesEncuestas(45, "http://localhost:5174", Map.of("PE", "https://satisfaccion.iqcperu.com"));
    assertThat(p.portalDe("PE")).isEqualTo("http://localhost:5174");
  }

  @Test
  void sinPortalesConfiguradosNoFalla() {
    assertThat(new PropiedadesEncuestas(45, "", null).portalDe("PE")).isEmpty();
  }
}
