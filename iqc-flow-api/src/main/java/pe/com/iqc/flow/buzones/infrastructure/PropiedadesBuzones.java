package pe.com.iqc.flow.buzones.infrastructure;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 *iqc.buzones: dónde y cómo se crean los buzones. url: el cPanel que aloja el dominio, p. ej. https://servidor.banahosting.com:2083;
 *usuario: el de esa cuenta cPanel; y para entrar, un token de su API (cPanel → Seguridad → Administrar tokens de API) o, si el
 *hosting no ofrece tokens (BanaHosting), la contraseña de la cuenta cPanel (`clave`). Si hay token, se usa el token. Todo solo
 *viene de variables de entorno (IQC_BUZONES_URL, _USUARIO, _TOKEN, _CLAVE), nunca del código ni del repositorio. cuotaMb: espacio de cada buzón
 */
@ConfigurationProperties("iqc.buzones")
public record PropiedadesBuzones(String url, String usuario, String token, @DefaultValue("iqcperu.net") String dominio,
    @DefaultValue("1024") int cuotaMb, @DefaultValue("20s") Duration tiempoMaximo, String clave) {

  public boolean configurado() {
    return url != null && !url.isBlank() && usuario != null && !usuario.isBlank() && (conToken() || (clave != null && !clave.isBlank()));
  }

  public boolean conToken() { return token != null && !token.isBlank(); }

  /**la cabecera de acceso a la API de cPanel: «cpanel usuario:token» o, sin token, Basic con la contraseña de la cuenta*/
  public String autorizacion() {
    return conToken() ? "cpanel " + usuario + ":" + token
        : "Basic " + java.util.Base64.getEncoder().encodeToString((usuario + ":" + clave).getBytes(java.nio.charset.StandardCharsets.UTF_8));
  }

  /**nunca imprime el token ni la contraseña*/
  @Override
  public String toString() { return "PropiedadesBuzones[url=" + url + ", usuario=" + usuario + ", dominio=" + dominio + ", acceso=" + (conToken() ? "token" : "clave") + "]"; }
}
