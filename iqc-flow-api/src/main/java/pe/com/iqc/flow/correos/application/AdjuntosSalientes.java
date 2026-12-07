package pe.com.iqc.flow.correos.application;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import pe.com.iqc.flow.correos.EnvioCorreo.Adjunto;

/**
 *lo que una persona adjunta a un correo, revisado ANTES de enviarlo: cantidad, tamaño total (codificado crece un tercio y muchos buzones
 *cortan en 25 MB) y tipos que los servidores de correo rechazan. El tipo sale de la extensión, no de lo que declare el navegador
 */
final class AdjuntosSalientes {
  static final int MAXIMOS = 10;
  static final long TOTAL_MAXIMO = 15L * 1024 * 1024;
  private static final int NOMBRE_MAXIMO = 150;
  private static final Pattern NO_SEGURO = Pattern.compile("[\\p{Cntrl}\"<>:|?*]");
  private static final Set<String> RECHAZADOS = Set.of("exe", "bat", "cmd", "com", "scr", "pif", "msi", "jar", "js", "jse", "vbs", "vbe", "wsf", "wsh", "ps1", "hta", "cpl", "dll", "lnk", "reg", "apk", "iso");

  private AdjuntosSalientes() {
  }

  static List<Adjunto> revisar(List<Adjunto> recibidos) {
    if (recibidos.size() > MAXIMOS) throw new ReglaNegocioException("DEMASIADOS_ADJUNTOS", "Un correo lleva como máximo " + MAXIMOS + " adjuntos.");
    if (recibidos.stream().mapToLong(a -> a.contenido().length).sum() > TOTAL_MAXIMO) {
      throw new ReglaNegocioException("ADJUNTOS_DEMASIADO_GRANDES", "Los adjuntos suman más de " + TOTAL_MAXIMO / 1024 / 1024 + " MB.");
    }
    List<Adjunto> salida = new ArrayList<>();
    for (Adjunto a : recibidos) {
      String nombre = nombreSeguro(a.nombre(), salida.size());
      if (a.contenido().length == 0) throw new ReglaNegocioException("ADJUNTO_VACIO", "El archivo «" + nombre + "» está vacío.");
      if (RECHAZADOS.contains(nombre.substring(nombre.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT))) {
        throw new ReglaNegocioException("ADJUNTO_NO_PERMITIDO", "«" + nombre + "» es un programa: los servidores de correo lo rechazan.");
      }
      salida.add(new Adjunto(nombre, MediaTypeFactory.getMediaType(nombre).orElse(MediaType.APPLICATION_OCTET_STREAM).toString(), a.contenido()));
    }
    return salida;
  }

  private static String nombreSeguro(String crudo, int indice) {
    String n = crudo.substring(Math.max(crudo.lastIndexOf('/'), crudo.lastIndexOf('\\')) + 1);
    n = NO_SEGURO.matcher(n).replaceAll("").strip().replaceAll("[. ]+$", "");
    if (n.length() > NOMBRE_MAXIMO) n = n.substring(n.length() - NOMBRE_MAXIMO); // se conserva el final: ahí está la extensión
    return n.isEmpty() ? "adjunto-" + (indice + 1) : n;
  }
}
