package pe.com.iqc.flow.documentos.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class FormatoArchivoTest {
  private static String tipo(String nombre, String contenido) {
    return FormatoArchivo.evidencia(nombre, contenido.getBytes(StandardCharsets.ISO_8859_1)).map(FormatoArchivo::extension).orElse(null);
  }

  @Test
  void admiteLoQueMandanLosClientes() {
    assertThat(tipo("a.PDF", "%PDF-1.7")).isEqualTo("pdf");
    assertThat(tipo("foto.webp", "RIFF1234WEBPxx")).isEqualTo("webp");
    assertThat(tipo("IMG_1.HEIC", "\0\0\0\30ftypheicxx")).isEqualTo("heic");
    assertThat(tipo("Cálculo.XLSX", "PK\3\4xx")).isEqualTo("xlsx");
    assertThat(tipo("viejo.doc", "ÐÏ\u0011àxx")).isEqualTo("doc");
    assertThat(tipo("correo.eml", "From: a@b.pe")).isEqualTo("eml");
    assertThat(tipo("unicode.txt", "ÿþH\0o\0")).isEqualTo("txt");
  }

  @Test
  void rechazaLoQueNoCorrespondeASuExtension() {
    assertThat(tipo("programa.docx", "MZ\0\1")).isNull();
    assertThat(tipo("macro.docm", "PK\3\4xx")).isNull();
    assertThat(tipo("pagina.html", "<script>")).isNull();
    assertThat(tipo("falso.xlsx", "hola")).isNull();
    assertThat(tipo(null, "hola")).isNull();
    assertThat(tipo("vacio.pdf", "")).isNull();
  }
}
