package pe.com.iqc.flow.correos.infrastructure;

import java.util.Base64;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.safety.Cleaner;
import org.jsoup.safety.Safelist;
import pe.com.iqc.flow.correos.infrastructure.AnalizadorMime.CuerpoHtml;
import pe.com.iqc.flow.correos.infrastructure.AnalizadorMime.Incrustada;

/**
 *el HTML de un correo recibido, limpio para mostrarlo: solo pasan etiquetas, atributos y estilos de una lista permitida (nada de scripts,
 *formularios, marcos, hojas de estilo ni fondos remotos). Las imágenes que vienen dentro del correo («cid:», los logos de las firmas) se
 *incrustan; las de fuera quedan solo por https, sin los píxeles de seguimiento. El panel lo muestra además en un marco aislado sin scripts
 */
public final class HtmlRecibido {
  private static final int HTML_MAXIMO = 2_000_000;
  /**si el HTML dice mucho menos que el texto plano, es un pie o un aviso suelto y el mensaje está en el texto*/
  private static final double PARTE_MINIMA_DEL_TEXTO = 0.4;
  private static final Pattern ENLACE_EN_TEXTO = Pattern.compile("<?https?://\\S+");
  private static final Pattern IMAGEN_EN_LINEA = Pattern.compile("(?i)^data:image/(png|jpe?g|gif|webp|bmp);base64,[a-z0-9+/=\\s]+$");
  private static final Pattern DIMINUTA = Pattern.compile("^\\s*[01](px)?\\s*$");
  private static final Pattern ESTILO_DIMINUTO = Pattern.compile("(?i)(^|;)\\s*(width|height|max-width|max-height)\\s*:\\s*[01](px)?\\s*(!important)?\\s*(;|$)|(^|;)\\s*display\\s*:\\s*none");
  private static final Pattern PROPIEDAD = Pattern.compile("color|background|background-color|font|font-(family|size|style|weight|variant)|text-(align|decoration|decoration-line|decoration-color|transform|indent)"
      + "|line-height|letter-spacing|white-space|vertical-align|word-break|word-wrap|overflow-wrap|direction|(min-|max-)?(width|height)|padding(-(top|right|bottom|left))?|margin(-(top|right|bottom|left))?"
      + "|border(-(top|right|bottom|left))?(-(color|style|width))?|border-(collapse|spacing|radius)|display|float|clear|list-style-type|table-layout");
  private static final Pattern VALOR = Pattern.compile("[\\p{L}\\p{N}\\s#%.,'\"!()/+_-]{1,300}");
  private static final Pattern FUNCION = Pattern.compile("(?i)\\b(rgba?|hsla?)\\([^()]*\\)");
  private static final Pattern NEGATIVO = Pattern.compile("(^|\\s)-[\\d.]");
  private static final Pattern RELATIVO_AL_MARCO = Pattern.compile("(?i)%|v[hwib]|vmin|vmax");
  private static final Cleaner LIMPIADOR = new Cleaner(permitido());

  private HtmlRecibido() {
  }

  /**html nulo: el correo no trae formato (o no se puede mostrar) y se usa su texto. `incrustados`: los adjuntos que ya se ven dentro del mensaje*/
  public record Limpio(String html, int imagenesExternas, List<Integer> incrustados) {
    static final Limpio SIN_FORMATO = new Limpio(null, 0, List.of());
  }

  public static Limpio limpiar(byte[] eml) {
    CuerpoHtml cuerpo = AnalizadorMime.cuerpoHtml(eml);
    return cuerpo.html().isBlank() || cuerpo.html().length() > HTML_MAXIMO ? Limpio.SIN_FORMATO : limpiar(cuerpo);
  }

  static Limpio limpiar(CuerpoHtml cuerpo) {
    Document sucio = Jsoup.parse(cuerpo.html());
    sucio.select("script, style, title, noscript, template, svg, math, object, iframe").remove();
    if (esSoloUnPie(sucio, cuerpo.plano())) return Limpio.SIN_FORMATO;
    Set<Integer> incrustados = new LinkedHashSet<>();
    for (Element img : sucio.select("img")) prepararImagen(img, cuerpo.imagenes(), incrustados);
    plegarCitas(sucio);
    envolver(sucio);
    for (Element e : sucio.select("[style]")) {
      String estilo = estiloPermitido(e.attr("style"));
      if (estilo.isEmpty()) e.removeAttr("style"); else e.attr("style", estilo);
    }

    Document limpio = LIMPIADOR.clean(sucio);
    limpio.outputSettings().prettyPrint(false);
    limpio.select("img:not([src])").remove();
    // Al pasar el cursor se ve a dónde lleva de verdad el enlace, diga lo que diga su texto
    for (Element a : limpio.select("a[href]")) a.attr("title", a.attr("href"));
    if (!limpio.body().hasText() && limpio.select("img").isEmpty()) return Limpio.SIN_FORMATO;
    return new Limpio(limpio.body().html(), limpio.select("img[src^=https:]").size(), List.copyOf(incrustados));
  }

  private static boolean esSoloUnPie(Document html, String plano) {
    int enTexto = ENLACE_EN_TEXTO.matcher(plano).replaceAll("").replaceAll("\\s+", "").length();
    return enTexto > 0 && html.body().text().replaceAll("\\s+", "").length() < enTexto * PARTE_MINIMA_DEL_TEXTO;
  }

  private static void prepararImagen(Element img, Map<String, Incrustada> imagenes, Set<Integer> incrustados) {
    String src = img.attr("src").strip(), minusculas = src.toLowerCase(Locale.ROOT);
    if (minusculas.startsWith("cid:")) {
      Incrustada i = imagenes.get(AnalizadorMime.claveCid(src.substring(4)));
      if (i == null) { img.remove(); return; }
      img.attr("src", "data:" + i.tipo() + ";base64," + Base64.getEncoder().encodeToString(i.contenido()));
      incrustados.add(i.indice());
    } else if (minusculas.startsWith("https://") || minusculas.startsWith("http://") || minusculas.startsWith("//")) {
      if (DIMINUTA.matcher(img.attr("width")).matches() || DIMINUTA.matcher(img.attr("height")).matches() || ESTILO_DIMINUTO.matcher(img.attr("style")).find()) { img.remove(); return; }
      img.attr("src", "https:" + src.substring(src.indexOf("//")));
    } else if (!IMAGEN_EN_LINEA.matcher(src).matches()) {
      img.remove();
    }
  }

  /**lo citado de mensajes anteriores queda plegado, como en el texto plano. Un reenvío no usa estas marcas y se ve entero*/
  private static void plegarCitas(Document doc) {
    for (Element cita : doc.select("blockquote.gmail_quote, blockquote[type=cite]")) {
      if (cita.parents().stream().anyMatch(p -> p.normalName().equals("details"))) continue;
      Element plegado = new Element("details");
      plegado.appendElement("summary").text("Mostrar el texto citado");
      cita.replaceWith(plegado);
      plegado.appendChild(cita);
    }
  }

  /**el color de fondo y de letra del `body` pasan a un bloque: sin ellos, un correo de letra blanca sobre fondo oscuro no se leería*/
  private static void envolver(Document doc) {
    Element cuerpo = doc.body(), bloque = new Element("div");
    String estilo = cuerpo.attr("style");
    if (cuerpo.hasAttr("text")) estilo = "color:" + cuerpo.attr("text") + ";" + estilo;
    if (cuerpo.hasAttr("bgcolor")) estilo = "background-color:" + cuerpo.attr("bgcolor") + ";" + estilo;
    bloque.attr("style", estilo);
    for (var hijo : List.copyOf(cuerpo.childNodes())) bloque.appendChild(hijo);
    cuerpo.appendChild(bloque);
  }

  static String estiloPermitido(String estilo) {
    StringBuilder salida = new StringBuilder();
    for (String declaracion : estilo.split(";")) {
      int dosPuntos = declaracion.indexOf(':');
      if (dosPuntos < 1) continue;
      String propiedad = declaracion.substring(0, dosPuntos).strip().toLowerCase(Locale.ROOT), valor = declaracion.substring(dosPuntos + 1).strip();
      if (!PROPIEDAD.matcher(propiedad).matches() || !VALOR.matcher(valor).matches() || FUNCION.matcher(valor).replaceAll("").contains("(")) continue;
      if (propiedad.startsWith("margin") && NEGATIVO.matcher(valor).find()) continue;
      // El marco crece con su contenido: un alto relativo al marco no tendría fin
      if (propiedad.endsWith("height") && !propiedad.equals("line-height") && RELATIVO_AL_MARCO.matcher(valor).find()) continue;
      salida.append(propiedad).append(':').append(valor).append(';');
    }
    return salida.toString();
  }

  private static Safelist permitido() {
    return new Safelist()
        .addTags("a", "abbr", "address", "article", "b", "big", "blockquote", "br", "caption", "center", "cite", "code", "col", "colgroup", "dd", "del", "details", "div", "dl", "dt", "em",
            "figcaption", "figure", "font", "footer", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "i", "img", "ins", "li", "main", "mark", "ol", "p", "pre", "q", "s", "section", "small", "span",
            "strike", "strong", "sub", "summary", "sup", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "tt", "u", "ul", "wbr")
        .addAttributes(":all", "style", "class", "dir", "lang", "align", "valign", "bgcolor")
        .addAttributes("a", "href").addAttributes("img", "src", "alt", "width", "height", "border", "hspace", "vspace").addAttributes("font", "color", "face", "size")
        .addAttributes("table", "width", "border", "cellpadding", "cellspacing").addAttributes("td", "width", "height", "colspan", "rowspan", "nowrap")
        .addAttributes("th", "width", "height", "colspan", "rowspan", "nowrap").addAttributes("col", "width", "span").addAttributes("colgroup", "width", "span")
        .addAttributes("hr", "width", "size", "color").addAttributes("ol", "start", "type").addAttributes("ul", "type").addAttributes("li", "value")
        .addProtocols("a", "href", "http", "https", "mailto", "tel").addProtocols("img", "src", "https", "data")
        .addEnforcedAttribute("a", "target", "_blank").addEnforcedAttribute("a", "rel", "noopener noreferrer nofollow");
  }
}
