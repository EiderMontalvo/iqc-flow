package pe.com.iqc.flow.buzones;

import java.security.SecureRandom;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 *API pública: crear (y, para deshacer, borrar) el buzón de correo de una persona en el dominio de la empresa. Sin
 *credenciales configuradas, {@link #disponible()} es false y la función no se ofrece
 */
public interface BuzonesCorporativos {
  /**parte local admitida: letras minúsculas, números y . _ - (sin empezar ni terminar con punto), de 2 a 40 caracteres*/
  Pattern PARTE_LOCAL = Pattern.compile("^[a-z0-9](?:[a-z0-9._-]{0,38}[a-z0-9])?$");

  boolean disponible();

  /**dominio de los buzones, por ejemplo «iqcperu.net»*/
  String dominio();

  /**crea el buzón con esa contraseña; lanza ReglaNegocioException si el proveedor lo rechaza (ya existe, clave débil…)*/
  void crear(String parteLocal, String contrasena);

  /**borra el buzón; solo para deshacer una creación que no pudo completarse*/
  void eliminar(String parteLocal);

  static String normalizarParteLocal(String texto) {
    return texto == null ? "" : texto.strip().toLowerCase(Locale.ROOT);
  }

  /**contraseña fuerte para el buzón: 18 caracteres con mayúsculas, minúsculas, números y signos, sin los que se confunden*/
  static String contrasenaSegura() {
    String mayus = "ABCDEFGHJKLMNPQRSTUVWXYZ", minus = "abcdefghijkmnopqrstuvwxyz", nums = "23456789", signos = "#$%&*+-=?@";
    String todos = mayus + minus + nums + signos;
    SecureRandom azar = new SecureRandom();
    char[] c = new char[18];
    c[0] = mayus.charAt(azar.nextInt(mayus.length()));
    c[1] = minus.charAt(azar.nextInt(minus.length()));
    c[2] = nums.charAt(azar.nextInt(nums.length()));
    c[3] = signos.charAt(azar.nextInt(signos.length()));
    for (int i = 4; i < c.length; i++) c[i] = todos.charAt(azar.nextInt(todos.length()));
    for (int i = c.length - 1; i > 0; i--) { int j = azar.nextInt(i + 1); char t = c[i]; c[i] = c[j]; c[j] = t; }
    return new String(c);
  }
}
