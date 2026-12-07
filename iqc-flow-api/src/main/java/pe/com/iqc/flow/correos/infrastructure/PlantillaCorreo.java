package pe.com.iqc.flow.correos.infrastructure;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

/**
 *el diseño de los correos que salen: el mensaje que escribió la persona y, al pie, la firma de la empresa con su logo
 *(resources/correos/plantilla.html, con tablas y estilos en línea porque es lo que entienden Outlook y Gmail). Lo escrito es siempre
 *texto: se escapa entero y solo se convierten los párrafos, los saltos de línea y los enlaces http(s)
 */
@Component
public class PlantillaCorreo {
  /**identificador del logo dentro del mensaje: viaja con el correo, así se ve sin descargar imágenes de fuera*/
  static final String CID_LOGO = "logo-iqc@iqcperu.net";
  private static final Pattern ENLACE = Pattern.compile("https?://[^\\s<>\"']+");
  private static final String COLA_DE_ENLACE = ".,;:!?)]}»";
  private static final String ESTILO_ENLACE = "color:#0019d2;text-decoration:underline;";

  private final PropiedadesFirmaCorreo firma;
  private final String plantilla;
  private final byte[] logo;

  public PlantillaCorreo(PropiedadesFirmaCorreo firma) {
    this.firma = firma;
    this.plantilla = new String(leer("correos/plantilla.html"), StandardCharsets.UTF_8);
    this.logo = leer("correos/logo-firma.png");
  }

  byte[] logo() { return logo.clone(); }

  /**el HTML que se envía: el logo apunta a la imagen que va dentro del mismo mensaje*/
  String paraEnviar(String texto, String remitente) { return armar(texto, remitente, "cid:" + CID_LOGO); }

  /**el mismo HTML con el logo incrustado, para verlo en el panel antes de enviar*/
  public String paraVer(String texto, String remitente) {
    return armar(texto, remitente, "data:image/png;base64," + Base64.getEncoder().encodeToString(logo));
  }

  private String armar(String texto, String remitente, String srcLogo) {
    // El mensaje se pone al final: si alguien escribe «{{logo}}», se queda como texto
    return plantilla.replace("{{logo}}", srcLogo).replace("{{empresa}}", escapar(firma.empresa())).replace("{{contacto}}", contacto(remitente))
        .replace("{{mensaje}}", mensaje(texto));
  }

  private String contacto(String remitente) {
    List<String> lineas = new ArrayList<>();
    List<String> directo = new ArrayList<>();
    if (hay(remitente)) directo.add("<a href=\"mailto:" + escapar(remitente) + "\" style=\"" + ESTILO_ENLACE + "\">" + escapar(remitente) + "</a>");
    if (hay(firma.telefono())) directo.add(escapar(firma.telefono()));
    if (!directo.isEmpty()) lineas.add(String.join(" &middot; ", directo));
    if (hay(firma.direccion())) lineas.add(escapar(firma.direccion()));
    if (hay(firma.sitioWeb())) lineas.add(enlace(firma.sitioWeb(), firma.sitioWeb().replaceFirst("^https?://", "")));
    return String.join("<br>\n", lineas);
  }

  static String mensaje(String texto) {
    StringBuilder html = new StringBuilder();
    for (String parrafo : texto.strip().replace("\r\n", "\n").split("\n[ \\t]*\n\\s*")) {
      html.append("<p style=\"margin:0 0 16px;\">").append(conEnlaces(parrafo).replace("\n", "<br>\n")).append("</p>\n");
    }
    return html.toString();
  }

  private static String conEnlaces(String texto) {
    StringBuilder html = new StringBuilder();
    Matcher m = ENLACE.matcher(texto);
    int desde = 0;
    while (m.find()) {
      int fin = m.end();
      // El punto o el paréntesis que cierra la frase no es parte de la dirección
      while (fin > m.start() && COLA_DE_ENLACE.indexOf(texto.charAt(fin - 1)) >= 0) fin--;
      String url = texto.substring(m.start(), fin);
      html.append(escapar(texto.substring(desde, m.start()))).append(enlace(url, url));
      desde = fin;
    }
    return html.append(escapar(texto.substring(desde))).toString();
  }

  private static String enlace(String url, String visible) { return "<a href=\"" + escapar(url) + "\" style=\"" + ESTILO_ENLACE + "\">" + escapar(visible) + "</a>"; }

  private static String escapar(String s) { return HtmlUtils.htmlEscape(s, "UTF-8"); }

  private static boolean hay(String s) { return s != null && !s.isBlank(); }

  private static byte[] leer(String ruta) {
    try (var entrada = new ClassPathResource(ruta).getInputStream()) {
      return entrada.readAllBytes();
    } catch (IOException e) {
      throw new UncheckedIOException("No se pudo leer " + ruta, e);
    }
  }
}
