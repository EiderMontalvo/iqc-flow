package pe.com.iqc.flow.documentos.domain;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 *formato con el que se guarda un archivo. Lo normal es {@link #estricto} (PDF, PNG o JPEG); una evidencia admite además fotos del móvil,
 *Office, correos y texto, que es como llega lo que mandan los clientes. El contenido siempre tiene que corresponder a la extensión
 */
public record FormatoArchivo(String tipoContenido, String extension) {
  private static final String OFFICE = "application/vnd.openxmlformats-officedocument.";
  private static final Map<String, String> ZIP = Map.of("docx", OFFICE + "wordprocessingml.document", "xlsx", OFFICE + "spreadsheetml.sheet", "pptx", OFFICE + "presentationml.presentation");
  private static final Map<String, String> OLE = Map.of("doc", "application/msword", "xls", "application/vnd.ms-excel", "msg", "application/vnd.ms-outlook");
  private static final Map<String, String> TEXTO = Map.of("eml", "message/rfc822", "txt", "text/plain", "csv", "text/csv");
  private static final Set<String> MARCAS_HEIC = Set.of("heic", "heix", "hevc", "mif1", "msf1");
  private static final int MUESTRA_TEXTO = 8192;

  public static Optional<FormatoArchivo> estricto(byte[] contenido) {
    return TipoArchivo.detectar(contenido).map(t -> new FormatoArchivo(t.tipoContenido(), t.extension()));
  }

  public static Optional<FormatoArchivo> evidencia(String nombre, byte[] contenido) {
    Optional<FormatoArchivo> conocido = estricto(contenido);
    if (conocido.isPresent()) return conocido;
    String inicio = new String(contenido, 0, Math.min(contenido.length, 12), StandardCharsets.ISO_8859_1);
    if (inicio.startsWith("RIFF") && inicio.endsWith("WEBP")) return Optional.of(new FormatoArchivo("image/webp", "webp"));
    if (inicio.length() == 12 && inicio.startsWith("ftyp", 4) && MARCAS_HEIC.contains(inicio.substring(8))) return Optional.of(new FormatoArchivo("image/heic", "heic"));
    String extension = nombre == null ? "" : nombre.substring(nombre.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
    Map<String, String> admitidos = inicio.startsWith("PK\u0003\u0004") ? ZIP : inicio.startsWith("ÐÏ\u0011à") ? OLE : esTexto(contenido) ? TEXTO : Map.of();
    return Optional.ofNullable(admitidos.get(extension)).map(tipo -> new FormatoArchivo(tipo, extension));
  }

  private static boolean esTexto(byte[] contenido) {
    // El «Unicode» del Bloc de notas (UTF-16) lleva ceros, pero empieza con su marca
    if (contenido.length > 1 && (contenido[0] == (byte) 0xFF && contenido[1] == (byte) 0xFE || contenido[0] == (byte) 0xFE && contenido[1] == (byte) 0xFF)) return true;
    for (int i = 0; i < Math.min(contenido.length, MUESTRA_TEXTO); i++) if (contenido[i] == 0) return false;
    return true;
  }
}
