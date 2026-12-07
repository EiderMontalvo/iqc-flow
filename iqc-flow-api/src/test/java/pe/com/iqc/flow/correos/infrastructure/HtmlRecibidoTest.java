package pe.com.iqc.flow.correos.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pe.com.iqc.flow.correos.infrastructure.AnalizadorMime.CuerpoHtml;
import pe.com.iqc.flow.correos.infrastructure.HtmlRecibido.Limpio;

class HtmlRecibidoTest {
  private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0, 0, 0, 0};

  private static Limpio limpiar(String html) { return HtmlRecibido.limpiar(new CuerpoHtml(html, "", Map.of())); }

  private static byte[] conLogo(String html, byte[] logo) {
    return ("From: ana@cliente.pe\r\nSubject: x\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=M\r\n\r\n"
        + "--M\r\nContent-Type: application/pdf; name=a.pdf\r\nContent-Disposition: attachment; filename=a.pdf\r\n\r\n%PDF\r\n"
        + "--M\r\nContent-Type: multipart/related; boundary=R\r\n\r\n--R\r\nContent-Type: text/html; charset=utf-8\r\n\r\n" + html + "\r\n"
        + "--R\r\nContent-Type: image/png; name=image001.png\r\nContent-ID: <image001.png@01DC>\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        + Base64.getEncoder().encodeToString(logo) + "\r\n--R--\r\n--M--\r\n").getBytes(StandardCharsets.UTF_8);
  }

  @Test
  void conservaNegritasColoresTablasYEnlaces() {
    String html = limpiar("<p class=MsoNormal><b>Ana Pérez</b><br><span style='font-size:10pt;color:#1F497D;mso-fareast-language:ES'>Gerente</span> "
        + "<a href='https://cliente.pe/x'>cliente.pe</a> <a href='mailto:ana@cliente.pe'>ana@cliente.pe</a></p><table border=1><tr><td bgcolor=yellow>1</td></tr></table>").html();
    assertThat(html).contains("<b>Ana Pérez</b>", "font-size:10pt;color:#1F497D;", "class=\"MsoNormal\"", "href=\"https://cliente.pe/x\"", "href=\"mailto:ana@cliente.pe\"", "bgcolor=\"yellow\"")
        .contains("target=\"_blank\"", "rel=\"noopener noreferrer nofollow\"", "title=\"https://cliente.pe/x\"").doesNotContain("mso-");
  }

  @Test
  void quitaTodoLoQueEjecutaOPideDatos() {
    String html = limpiar("<style>body{background:url(https://x.pe/a)}</style><p onclick='robar()'>Hola</p><script>robar()</script><iframe src='https://x.pe'></iframe><svg onload='robar()'></svg>"
        + "<form action='https://x.pe'><input name=clave><button>Entrar</button></form><a href='javascript:robar()'>a</a><a href='data:text/html,robar()'>b</a><img src=x onerror='robar()'>"
        + "<meta http-equiv=refresh content='0;url=https://x.pe'><base href='https://x.pe'><link rel=stylesheet href='https://x.pe'>").html();
    assertThat(html).contains("Hola").doesNotContain("robar", "x.pe", "<form", "<input", "<iframe", "<svg", "<style", "<img", "javascript", "onclick");
  }

  @Test
  void losEstilosNoPidenNadaAFueraNiSeSalenDeSuSitio() {
    assertThat(HtmlRecibido.estiloPermitido("background:url(https://x.pe/a.png);position:fixed;color:rgb(1, 2, 3);width:expression(alert(1));margin:-50px;margin-left:36pt;height:100%;height:20px;color:r\\65 d"))
        .isEqualTo("color:rgb(1, 2, 3);margin-left:36pt;height:20px;");
  }

  @Test
  void incrustaElLogoDeLaFirmaYDiceQueAdjuntoEs() {
    Limpio l = HtmlRecibido.limpiar(conLogo("<p>Saludos</p><img width=120 src=\"cid:image001.png%4001DC\">", PNG));
    assertThat(l.html()).contains("src=\"data:image/png;base64," + Base64.getEncoder().encodeToString(PNG) + "\"", "width=\"120\"");
    assertThat(l.incrustados()).containsExactly(1);
    assertThat(l.imagenesExternas()).isZero();
  }

  @Test
  void loQueDiceSerImagenYNoLoEsNoSeIncrusta() {
    Limpio l = HtmlRecibido.limpiar(conLogo("<p>Saludos</p><img src='cid:image001.png@01DC'>", "<svg onload=robar()>".getBytes(StandardCharsets.UTF_8)));
    assertThat(l.html()).doesNotContain("<img");
    assertThat(l.incrustados()).isEmpty();
  }

  @Test
  void lasImagenesDeFueraVanPorHttpsYSinPixelesDeSeguimiento() {
    Limpio l = limpiar("<p>Hola</p><img src='http://cliente.pe/logo.png' width=200><img src='https://r.pe/p.gif' width=1 height=1><img src='https://r.pe/q.gif' style='width:1px'><img src='https://r.pe/z.gif' style='display:none'>");
    assertThat(l.html()).contains("src=\"https://cliente.pe/logo.png\"").doesNotContain("r.pe");
    assertThat(l.imagenesExternas()).isEqualTo(1);
  }

  @Test
  void pliegaLoCitadoYConservaElFondoDelCuerpo() {
    String html = limpiar("<body bgcolor='#000000' text='#ffffff'><p>Conforme</p><blockquote class=gmail_quote>antes <blockquote type=cite>más antes</blockquote></blockquote></body>").html();
    assertThat(html).contains("background-color:#000000;color:#ffffff;", "<details><summary>Mostrar el texto citado</summary><blockquote").containsOnlyOnce("<details>");
  }

  @Test
  void sinHtmlOConSoloUnPieEnHtmlSeUsaElTexto() {
    assertThat(HtmlRecibido.limpiar("From: a@b.pe\r\nContent-Type: text/plain\r\n\r\nHola".getBytes(StandardCharsets.US_ASCII)).html()).isNull();
    assertThat(HtmlRecibido.limpiar(new CuerpoHtml("<p>Sin virus.</p>", "Estimados, adjunto la solicitud de cotización para nuestra empresa.", Map.of())).html()).isNull();
    assertThat(limpiar("<div><br></div>").html()).isNull();
  }
}
