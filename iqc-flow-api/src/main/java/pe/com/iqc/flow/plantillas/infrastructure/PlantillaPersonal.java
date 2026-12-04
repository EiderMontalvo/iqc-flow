package pe.com.iqc.flow.plantillas.infrastructure;

import static pe.com.iqc.flow.plantillas.infrastructure.Lienzo.Alineacion.CENTRO;
import static pe.com.iqc.flow.plantillas.infrastructure.Lienzo.Alineacion.IZQUIERDA;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import pe.com.iqc.flow.plantillas.GeneradorPdfCertificado.CertificadoPersonal;
import pe.com.iqc.flow.plantillas.infrastructure.Lienzo.Trozo;

/**
 *certificado de curso o capacitación (A4 horizontal, 842 x 675 pt). Medidas tomadas del original de IQC: puntos desde
 *el borde superior izquierdo, con la línea base de cada texto
 */
final class PlantillaPersonal {
  /**encabezado de la franja en todos los certificados de capacitación de IQC (como el original)*/
  static final String ENCABEZADO = "CURSO DE AUDITOR LÍDER EN BASE A LA 17024:2012";
  private static final Pattern TRANSICION = Pattern.compile("transici[oó]n", Pattern.CASE_INSENSITIVE);

  private static final float CENTRO_PAGINA = 421f;
  private static final float ANCHO_TEXTO = 640f, ANCHO_TEMA = 420f, ANCHO_DETALLE = 480f;

  // Franja azul oscuro
  private static final float LOGO_X = 43f, LOGO_Y = 4.5f, LOGO_ANCHO = 156f, LOGO_ALTO_MAXIMO = 78.5f;
  private static final float X_TITULO = 285f, Y_TITULO = 48f, X_SUBTITULO = 287f, Y_SUBTITULO = 76f;

  // Cuerpo: líneas base medidas en el original del sistema anterior (01/12/2026)
  private static final float Y_PRESENTE = 152f, Y_NOMBRE = 195.2f, Y_DOCUMENTO = 219.7f, Y_INTRO = 242.8f, Y_NORMA = 275.5f;
  // la raya azul bajo el nombre está en el fondo (fondos/personal.pdf), a 210 pt como en el original: no se dibuja aquí
  private static final float Y_SISTEMA = 297f, Y_TEMA = 322f, INTERLINEA_TEMA = 15f, Y_DETALLE = 344.5f, INTERLINEA_DETALLE = 14.1f;
  // línea opcional «En relación con …» (subtítulo): bajo la norma, y empuja lo de abajo
  private static final float Y_RELACION = 293f, SALTO_RELACION = 16f;

  // Caja gris de datos del curso
  private static final float[] X_COLUMNAS = {90f, 279f, 480f};
  private static final float Y_ROTULOS = 403f, Y_VALORES = 427f;

  // Datos al pie y firma
  private static final float X_DATOS = 66f, Y_ENTRENADOR = 467f, Y_EMISION = 485f, Y_CODIGO = 503f;
  private static final float CENTRO_FIRMA = 654f, FIRMA_X = 602f, FIRMA_BASE_Y = 499f, FIRMA_ANCHO = 104f;
  private static final float Y_FIRMANTE = 517f, Y_CARGO = 531f;

  // Texto legal
  private static final float X_LEGAL = 66f, ANCHO_LEGAL = 712.5f, Y_LEGAL = 561f, INTERLINEA_LEGAL = 12f;
  private static final String SITIO_IQC = "www.iqcperu.com", SITIO_IQC_GLOBAL = "www.iqcglobal.com";

  private final ContextoPdf c;
  private final Lienzo l;

  private final Estilo franjaTitulo, franjaSubtitulo, presente, nombre, documento, norma, relacion, sistema, tema,
      detalle, rotulo, valor, dato, firmante, firmaCargo, legal, legalNegrita, enlace;

  PlantillaPersonal(ContextoPdf contexto) {
    this.c = contexto;
    this.l = contexto.lienzo();
    var f = contexto.fuentes();
    franjaTitulo = new Estilo(f.helveticaNegrita(), 32f, Paleta.BLANCO);
    franjaSubtitulo = new Estilo(f.helvetica(), 10f, Paleta.BLANCO);
    presente = new Estilo(f.helvetica(), 12f, Paleta.PERSONAL_TEXTO);
    // Tamaños del original: nombre 31, norma 27, sistema de gestión 17, tema 12 y detalle 10 (Arial = Helvetica en métricas)
    nombre = new Estilo(f.helveticaNegrita(), 31f, Paleta.PERSONAL_TITULO);
    documento = new Estilo(f.helvetica(), 9f, Paleta.PERSONAL_DOCUMENTO);
    norma = new Estilo(f.helveticaNegrita(), 27f, Paleta.PERSONAL_TITULO);
    relacion = new Estilo(f.helveticaNegrita(), 10f, Paleta.PERSONAL_ACENTO);
    sistema = new Estilo(f.helveticaNegrita(), 17f, Paleta.PERSONAL_TEXTO);
    tema = new Estilo(f.helvetica(), 12f, Paleta.PERSONAL_TEXTO);
    detalle = new Estilo(f.helvetica(), 10f, Paleta.PERSONAL_TEXTO);
    rotulo = new Estilo(f.helveticaNegrita(), 9f, Paleta.PERSONAL_ACENTO);
    valor = new Estilo(f.helveticaNegrita(), 13f, Paleta.PERSONAL_TEXTO);
    dato = new Estilo(f.helvetica(), 10f, Paleta.PERSONAL_TEXTO);
    firmante = new Estilo(f.helveticaNegrita(), 10f, Paleta.PERSONAL_TEXTO);
    firmaCargo = dato;
    legal = new Estilo(f.helvetica(), 9f, Paleta.PERSONAL_TEXTO);
    legalNegrita = new Estilo(f.helveticaNegrita(), 9f, Paleta.PERSONAL_TEXTO);
    enlace = legal.conColor(Paleta.PERSONAL_ACENTO);
  }

  void dibujar(CertificadoPersonal d) {
    dibujarFranja(d);
    l.texto("Por la presente se certifica que", presente, CENTRO_PAGINA, Y_PRESENTE, CENTRO);
    String nombres = d.nombres().toUpperCase(Locale.ROOT);
    l.texto(nombres, l.queCabe(nombres, nombre, 16f, ANCHO_TEXTO), CENTRO_PAGINA, Y_NOMBRE, CENTRO);
    if (hay(d.numeroDocumento())) {
      l.texto((hay(d.tipoDocumento()) ? d.tipoDocumento() + ": " : "") + d.numeroDocumento(), documento, CENTRO_PAGINA,
          Y_DOCUMENTO, CENTRO);
    }
    l.texto(introduccion(d.descripcion()), presente, CENTRO_PAGINA, Y_INTRO, CENTRO);
    l.texto(tituloNorma(d), norma, CENTRO_PAGINA, Y_NORMA, CENTRO);
    float salto = 0f;
    if (hay(d.subtitulo())) {
      l.texto(d.subtitulo(), relacion, CENTRO_PAGINA, Y_RELACION, CENTRO);
      salto = SALTO_RELACION;
    }
    // el sistema de gestión (campo curso), como en el original; sin norma, el curso ya es el título grande
    if (hay(d.normaReferencia())) l.texto(d.curso(), l.queCabe(d.curso(), sistema, 12f, ANCHO_TEXTO), CENTRO_PAGINA, Y_SISTEMA + salto, CENTRO);
    dibujarDescripcion(d.descripcion(), salto);
    dibujarCaja(d);
    dibujarDatosYFirma(d);
    dibujarLegal(d.urlConsulta());
  }

  /**
   *la descripción, como en el original: la primera línea es el tema («Curso de interpretación y auditor líder», 12 pt) y
   *las siguientes, el detalle en 10 pt (cada salto de línea se respeta; una línea larga se parte)
   */
  private void dibujarDescripcion(String descripcion, float salto) {
    if (!hay(descripcion)) return;
    String[] parrafos = descripcion.strip().split("\\R+");
    List<String> lineasTema = l.ajustar(parrafos[0].strip(), tema, ANCHO_TEMA);
    float y = Y_TEMA + salto;
    for (int i = 0; i < Math.min(lineasTema.size(), 2); i++) l.texto(lineasTema.get(i), tema, CENTRO_PAGINA, y + i * INTERLINEA_TEMA, CENTRO);
    y = Y_DETALLE + salto + (Math.min(lineasTema.size(), 2) - 1) * INTERLINEA_TEMA;
    int dibujadas = 0;
    for (int p = 1; p < parrafos.length && dibujadas < 3; p++) {
      for (String linea : l.ajustar(parrafos[p].strip(), detalle, ANCHO_DETALLE)) {
        if (dibujadas == 3) break;
        l.texto(linea, detalle, CENTRO_PAGINA, y + dibujadas++ * INTERLINEA_DETALLE, CENTRO);
      }
    }
  }

  private void dibujarFranja(CertificadoPersonal d) {
    var logo = d.logo() != null ? c.imagen(d.logo(), "logo-marca") : c.imagen("imagenes/logo-iqc-peru-blanco.png");
    float alto = LOGO_ANCHO * logo.getHeight() / logo.getWidth();
    // un logo de marca más alto que la franja se reduce para no salirse de ella
    float escala = Math.min(1f, LOGO_ALTO_MAXIMO / alto);
    l.imagen(logo, LOGO_X, LOGO_Y, LOGO_ANCHO * escala, alto * escala);
    l.texto("CERTIFICADO", franjaTitulo, X_TITULO, Y_TITULO, IZQUIERDA);
    l.texto(ENCABEZADO, franjaSubtitulo, X_SUBTITULO, Y_SUBTITULO, IZQUIERDA);
  }

  private void dibujarCaja(CertificadoPersonal d) {
    String[] rotulos = {"DURACIÓN", "MODALIDAD", "FECHAS DEL CURSO"};
    String[] valores = {horas(d.duracionHoras()), d.modalidad(), FormatoFechas.rango(d.fechaInicio(), d.fechaFin())};
    for (int i = 0; i < rotulos.length; i++) {
      if (!hay(valores[i])) continue;
      l.texto(rotulos[i], rotulo, X_COLUMNAS[i], Y_ROTULOS, IZQUIERDA);
      l.texto(valores[i], valor, X_COLUMNAS[i], Y_VALORES, IZQUIERDA);
    }
  }

  private void dibujarDatosYFirma(CertificadoPersonal d) {
    if (hay(d.entrenador())) l.texto("Entrenador: " + d.entrenador(), dato, X_DATOS, Y_ENTRENADOR, IZQUIERDA);
    l.texto("Fecha de emisión: " + FormatoFechas.texto(d.fechaEmision()), dato, X_DATOS, Y_EMISION, IZQUIERDA);
    l.texto("Código de verificación: " + d.codigo(), dato, X_DATOS, Y_CODIGO, IZQUIERDA);
    if (d.firmante().conFirma()) {
      var firma = c.imagen("imagenes/firma-gerencia.png");
      float alto = FIRMA_ANCHO * firma.getHeight() / firma.getWidth();
      l.imagen(firma, FIRMA_X, FIRMA_BASE_Y - alto, FIRMA_ANCHO, alto);
    }
    String nombreFirmante = (hay(d.firmante().titulo()) ? d.firmante().titulo() + " " : "") + d.firmante().nombre();
    l.texto(nombreFirmante, firmante, CENTRO_FIRMA, Y_FIRMANTE, CENTRO);
    l.texto(d.firmante().cargo(), firmaCargo, CENTRO_FIRMA, Y_CARGO, CENTRO);
  }

  /**texto legal fijo de IQC con sus enlaces en azul y sus rótulos en negrita; el segundo párrafo sigue al primero*/
  private void dibujarLegal(String urlConsulta) {
    List<Trozo> general = new ArrayList<>(List.of(
        new Trozo("IQC supervisa anualmente la validez de estos certificados, los cuales se pueden verificar en la web ", legal),
        new Trozo(SITIO_IQC, enlace),
        new Trozo(" como registro para verificar la vigencia y validez. Por favor visitar ", legal),
        new Trozo(urlConsulta, enlace),
        new Trozo(" para verificar la autenticidad y validez de este certificado de conformidad. ", legal),
        new Trozo("Corporate Office:", legalNegrita),
        new Trozo(" Platinum City, G/13/03, Site # 02, Next to CMTI, HMT Road, Yeshwanthpur Post, Bangalore - 560 022, India. "
            + "Tel: +91(80) 41172752, 41277353, 41280347. Email: iqccorporate@iqcglobal.com. Website: ", legal),
        new Trozo(SITIO_IQC_GLOBAL, enlace),
        new Trozo(".", legal)));
    float y = l.parrafo(general, X_LEGAL, ANCHO_LEGAL, Y_LEGAL, INTERLINEA_LEGAL, true, 10) + INTERLINEA_LEGAL;
    l.parrafo(List.of(new Trozo("Peru Representative:", legalNegrita),
        new Trozo(" AV. JEAN JACQUES ROUSSEAU NRO. 326 URB. SAN BORJA NORTE LIMA - LIMA - SAN BORJA. "
            + "Tel: +51- 923980697. E-mail: administracion@iqcperu.com. RUC No: 20604476691.", legal)),
        X_LEGAL, ANCHO_LEGAL, y, INTERLINEA_LEGAL, true, 4);
  }

  /**«ha completado con éxito la capacitación en», o «… la capacitación de transición interna en» si es un curso de transición*/
  static String introduccion(String descripcion) {
    boolean transicion = descripcion != null && TRANSICION.matcher(descripcion).find();
    return "ha completado con éxito la capacitación " + (transicion ? "de transición interna " : "") + "en";
  }

  /**«ISO 27701:2025»; sin norma de referencia, el nombre del curso*/
  private static String tituloNorma(CertificadoPersonal d) {
    if (!hay(d.normaReferencia())) return d.curso();
    return hay(d.normaAnio()) ? d.normaReferencia() + ":" + d.normaAnio() : d.normaReferencia();
  }

  /**«40 horas», «12,5 horas», «1 hora»*/
  private static String horas(BigDecimal horas) {
    if (horas == null) return null;
    BigDecimal limpio = horas.stripTrailingZeros();
    String numero = limpio.scale() < 0 ? limpio.setScale(0).toPlainString() : limpio.toPlainString().replace('.', ',');
    return numero + (limpio.compareTo(BigDecimal.ONE) == 0 ? " hora" : " horas");
  }

  private static boolean hay(String texto) { return texto != null && !texto.isBlank(); }
}
