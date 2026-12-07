package pe.com.iqc.flow.correos.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import jakarta.mail.Message;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import java.util.Map;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import pe.com.iqc.flow.correos.EnvioCorreo.Mensaje;

class EnvioCorreoSmtpTest {
  private static final Session SESION = Session.getInstance(new Properties());
  private static final PlantillaCorreo PLANTILLA = new PlantillaCorreo(new PropiedadesFirmaCorreo("IQC Perú", "+51 1 000", "https://iqcperu.com", "Lima"));

  @Test
  void armaElMensajeConRemitenteDestinoYAcentos() throws Exception {
    MimeMessage m = EnvioCorreoSmtp.construir(SESION, new Mensaje("cliente@ejemplo.pe", "Cotización COT-2026-0001", "Estimado cliente: ñandú"),
        "administracion@iqcperu.net", "IQC Core", PLANTILLA);
    assertThat(m.getFrom()[0].toString()).contains("administracion@iqcperu.net");
    assertThat(m.getRecipients(Message.RecipientType.TO)[0].toString()).isEqualTo("cliente@ejemplo.pe");
    assertThat(m.getSubject()).isEqualTo("Cotización COT-2026-0001");
    m.saveChanges();
    // Texto plano primero y el diseño después, con el logo dentro del mismo mensaje
    var versiones = (MimeMultipart) m.getContent();
    assertThat(versiones.getContentType()).startsWith("multipart/alternative");
    assertThat(versiones.getBodyPart(0).getContent()).isEqualTo("Estimado cliente: ñandú");
    var diseno = (MimeMultipart) versiones.getBodyPart(1).getContent();
    assertThat(diseno.getContentType()).startsWith("multipart/related");
    assertThat(diseno.getBodyPart(0).isMimeType("text/html")).isTrue();
    assertThat((String) diseno.getBodyPart(0).getContent()).contains("Estimado cliente: ñandú", "administracion@iqcperu.net", "cid:" + PlantillaCorreo.CID_LOGO);
    assertThat(diseno.getBodyPart(1).getHeader("Content-ID")).containsExactly("<" + PlantillaCorreo.CID_LOGO + ">");
    assertThat(diseno.getBodyPart(1).isMimeType("image/png")).isTrue();
  }

  @Test
  void adjuntaArchivosYAceptaVariosDestinatarios() throws Exception {
    byte[] pdf = "%PDF-1.4 carta".getBytes();
    MimeMessage m = EnvioCorreoSmtp.construir(SESION, new Mensaje("gerencia@cliente.pe, calidad@cliente.pe", "Carta CAR-2026-0001",
        "Adjuntamos la carta.", java.util.List.of(new pe.com.iqc.flow.correos.EnvioCorreo.Adjunto("CAR-2026-0001 constancia.pdf", "application/pdf", pdf))),
        "administracion@iqcperu.net", "IQC Core", PLANTILLA);
    m.saveChanges();
    assertThat(m.getRecipients(Message.RecipientType.TO)).hasSize(2);
    var partes = (jakarta.mail.internet.MimeMultipart) m.getContent();
    assertThat(partes.getCount()).isEqualTo(2);
    assertThat(((MimeMultipart) partes.getBodyPart(0).getContent()).getBodyPart(0).getContent()).isEqualTo("Adjuntamos la carta.");
    assertThat(jakarta.mail.internet.MimeUtility.decodeText(partes.getBodyPart(1).getFileName())).isEqualTo("CAR-2026-0001 constancia.pdf");
    assertThat(partes.getBodyPart(1).getInputStream().readAllBytes()).isEqualTo(pdf);
  }

  @Test
  void rechazaUnAsuntoConSaltosDeLineaQuePodriaInyectarCabeceras() {
    assertThatThrownBy(() -> EnvioCorreoSmtp.construir(SESION, new Mensaje("a@b.pe", "Hola\r\nBcc: otro@x.pe", "x"), "yo@iqcperu.net", "IQC", PLANTILLA))
        .isInstanceOf(ReglaNegocioException.class).hasFieldOrPropertyWithValue("codigo", "CORREO_INVALIDO");
  }

  @Test
  void rechazaUnDestinoInvalidoInyectadoOConDemasiadosDestinatarios() {
    String once = String.join(", ", java.util.Collections.nCopies(11, "a@b.pe"));
    for (String malo : new String[] {"sin-arroba", "a@b.pe, sin-arroba", "a@b.pe\nBcc: c@d.pe", once}) {
      assertThatThrownBy(() -> EnvioCorreoSmtp.construir(SESION, new Mensaje(malo, "Asunto", "x"), "yo@iqcperu.net", "IQC", PLANTILLA))
          .as(malo).isInstanceOf(ReglaNegocioException.class).hasFieldOrPropertyWithValue("codigo", "CORREO_INVALIDO");
    }
  }

  private static EnvioCorreoSmtp conCuentas() {
    return new EnvioCorreoSmtp(new PropiedadesCorreo(Map.of(
        "Administracion", new PropiedadesCorreo.Cuenta("mail.iqcperu.net", 587, "administracion@iqcperu.net", "clave-super-secreta", "IQC Core", "mail.iqcperu.net", 993),
        "gmail", new PropiedadesCorreo.Cuenta("smtp.gmail.com", 587, "", "", "IQC Core", "imap.gmail.com", 993)), null, null), PLANTILLA);
  }

  @Test
  void sinCredencialesLaCuentaQuedaApagadaYLoDiceClaro() {
    EnvioCorreoSmtp envio = conCuentas();
    assertThatThrownBy(() -> envio.enviar("gmail", new Mensaje("a@b.pe", "Asunto", "x")))
        .isInstanceOf(ReglaNegocioException.class).hasFieldOrPropertyWithValue("codigo", "CORREO_NO_CONFIGURADO");
  }

  @Test
  void unaCuentaQueNoExisteSeRechazaSinIntentarConectar() {
    assertThatThrownBy(() -> conCuentas().enviar("otra", new Mensaje("a@b.pe", "Asunto", "x")))
        .isInstanceOf(ReglaNegocioException.class).hasFieldOrPropertyWithValue("codigo", "CORREO_CUENTA_DESCONOCIDA");
  }

  @Test
  void listaLasCuentasEnOrdenYSoloMuestraDeCadaUnaSuRemitenteYServidor() {
    var estados = conCuentas().estados();
    assertThat(estados).extracting(e -> e.cuenta()).containsExactly("administracion", "gmail");
    assertThat(estados.get(0).configurado()).isTrue();
    assertThat(estados.get(0).remitente()).isEqualTo("administracion@iqcperu.net");
    assertThat(estados.get(0).servidor()).isEqualTo("mail.iqcperu.net:587");
    assertThat(estados.get(1).configurado()).isFalse();
    assertThat(estados.toString()).doesNotContain("clave-super-secreta");
  }

  @Test
  void laClaveNuncaSaleEnElToString() {
    var cuenta = new PropiedadesCorreo.Cuenta("mail.iqcperu.net", 587, "administracion@iqcperu.net", "clave-super-secreta", "IQC Core", "mail.iqcperu.net", 993);
    assertThat(cuenta.toString()).doesNotContain("clave-super-secreta");
    assertThat(new PropiedadesCorreo(Map.of("administracion", cuenta), null, null).toString()).doesNotContain("clave-super-secreta");
  }

  @Test
  void conservaElHiloConLasCabecerasDeRespuesta() throws Exception {
    MimeMessage m = EnvioCorreoSmtp.construir(SESION, new Mensaje("cliente@ejemplo.pe", "Re: Cotización", "Adjunto la propuesta", "<abc@ejemplo.pe>", "<raiz@ejemplo.pe>"),
        "administracion@iqcperu.net", "IQC Core", PLANTILLA);
    assertThat(m.getHeader("In-Reply-To", null)).isEqualTo("<abc@ejemplo.pe>");
    assertThat(m.getHeader("References", null)).isEqualTo("<raiz@ejemplo.pe> <abc@ejemplo.pe>");
  }

  @Test
  void unCorreoNuevoNoLlevaCabecerasDeRespuesta() throws Exception {
    MimeMessage m = EnvioCorreoSmtp.construir(SESION, new Mensaje("cliente@ejemplo.pe", "Hola", "Texto"), "administracion@iqcperu.net", "IQC Core", PLANTILLA);
    assertThat(m.getHeader("In-Reply-To")).isNull();
    assertThat(m.getHeader("References")).isNull();
  }

  @Test
  void rechazaCabecerasDeRespuestaConSaltosDeLinea() {
    assertThatThrownBy(() -> EnvioCorreoSmtp.construir(SESION, new Mensaje("a@b.pe", "Re: x", "x", "<a@b.pe>\r\nBcc: otro@x.pe", null), "yo@iqcperu.net", "IQC", PLANTILLA))
        .isInstanceOf(ReglaNegocioException.class).hasFieldOrPropertyWithValue("codigo", "CORREO_INVALIDO");
  }
}
