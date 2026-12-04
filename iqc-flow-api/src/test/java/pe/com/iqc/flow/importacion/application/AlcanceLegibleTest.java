package pe.com.iqc.flow.importacion.application;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/**alcances copiados de PDF: la ligadura «fi»/«fl» que quedó como el carácter de control 0x1F*/
class AlcanceLegibleTest {
  @Test
  void reponeLasLigadurasYQuitaOtrosControles() {
    char roto = 0x1F;
    assertThat(AnalizadorLegado.alcanceLegible("obras de edi" + roto + "caciones y electri" + roto + "cación"))
        .isEqualTo("obras de edificaciones y electrificación");
    assertThat(AnalizadorLegado.alcanceLegible("embalaje " + roto + "exible")).isEqualTo("embalaje flexible");
    assertThat(AnalizadorLegado.alcanceLegible("línea uno\nlínea" + (char) 0x07 + " dos")).isEqualTo("línea uno\nlínea dos");
    assertThat(AnalizadorLegado.alcanceLegible(null)).isNull();
  }
}
