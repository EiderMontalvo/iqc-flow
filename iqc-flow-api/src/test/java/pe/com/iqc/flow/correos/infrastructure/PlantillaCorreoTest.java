package pe.com.iqc.flow.correos.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PlantillaCorreoTest {
  private static PlantillaCorreo plantilla(String telefono) {
    return new PlantillaCorreo(new PropiedadesFirmaCorreo("IQC & Perú", telefono, "https://iqcperu.com", "Lima"));
  }

  @Test
  void loEscritoNuncaSeInterpretaComoHtml() {
    String html = plantilla("").paraVer("<script>alert(1)</script> \"x\" {{logo}}", "a@iqcperu.net");
    assertThat(html).doesNotContain("<script>").contains("&lt;script&gt;", "{{logo}}", "IQC &amp; Perú");
  }

  @Test
  void conservaParrafosYSaltosDeLinea() {
    assertThat(PlantillaCorreo.mensaje("Hola:\r\n\r\nUno\r\ndos\n"))
        .isEqualTo("<p style=\"margin:0 0 16px;\">Hola:</p>\n<p style=\"margin:0 0 16px;\">Uno<br>\ndos</p>\n");
  }

  @Test
  void losEnlacesSePulsanSinTragarseElPuntoFinalNiAdmitirOtrosEsquemas() {
    String html = PlantillaCorreo.mensaje("Mira https://consultas.iqcperu.com/?a=1&b=2. Y javascript:alert(1)");
    assertThat(html).contains("href=\"https://consultas.iqcperu.com/?a=1&amp;b=2\"", "</a>. Y javascript:alert(1)").doesNotContain("href=\"javascript");
  }

  @Test
  void unDatoVacioDeLaFirmaNoDejaHueco() {
    assertThat(plantilla("").paraVer("x", "a@iqcperu.net")).doesNotContain("&middot;");
    assertThat(plantilla("+51 1").paraVer("x", "a@iqcperu.net")).contains("&middot; +51 1");
  }
}
