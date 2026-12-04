package pe.com.iqc.flow.consultas.application;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import pe.com.iqc.flow.compartido.domain.RecursoNoEncontradoException;
import pe.com.iqc.flow.compartido.domain.ReglaNegocioException;
import pe.com.iqc.flow.consultas.infrastructure.BasesPortal;

/**
 *consulta pública: lo que abre un QR y la verificación por documento y código. Solo lee las bases públicas. Solo se
 *muestra lo publicado; los datos internos (expedientes, contactos, auditorías) nunca llegan a estas bases
 */
@Service
public class ServicioConsultaPublica {
  private final BasesPortal bases;
  private final Clock reloj;
  /**
   *ofrecer el PDF de los personales importados desde la plataforma anterior (consultas.iqcperu.com/personal-pdf/…). Se
   *apaga en el cambio de dominio: si consultas.iqcperu.com ya es este portal, se redirigiría a sí mismo. Antes hay que
   *copiar esos PDF a IQC Flow
   */
  private final boolean pdfPersonalLegado;

  public ServicioConsultaPublica(BasesPortal bases, Clock reloj,
      @Value("${iqc.consultas.pdf-personal-legado:true}") boolean pdfPersonalLegado) {
    this.bases = bases;
    this.reloj = reloj;
    this.pdfPersonalLegado = pdfPersonalLegado;
  }

  public record Empresarial(UUID id, String codigo, String titular, String documento, String norma, String esquema,
      String organismoAcreditador, String alcance, String estado, String situacion, LocalDate fechaOtorgamiento,
      LocalDate fechaEmision, LocalDate fechaExpiracion, String marca, String marcaPais, boolean tienePdf) {
  }

  public record Personal(UUID id, String codigo, String nombres, String tipoDocumento, String documento, String curso,
      String norma, String subtitulo, String descripcion, BigDecimal duracionHoras, String modalidad, LocalDate fechaInicio,
      LocalDate fechaFin, LocalDate fechaEmision, String entrenador, String estado, String marca, String marcaPais,
      UUID tokenPdf, boolean tienePdf) {
  }

  /**tipo EMPRESA o PERSONA; redireccion: dirección del portal que corresponde a un QR antiguo de otra marca*/
  public record Resultado(String tipo, Empresarial empresarial, Personal personal, String redireccion) {
  }

  public record Pdf(byte[] contenido, String tipoContenido, String nombre, String urlExterna) {
  }

  /**todos los certificados de un titular: tipo EMPRESA (sus certificados de sistema de gestión) o PERSONA (sus cursos)*/
  public record Titular(String tipo, String nombre, String documento, List<Empresarial> empresariales, List<Personal> personales) {
  }

  /**límite de certificados por titular en una respuesta (un titular real tiene pocos; frena respuestas enormes)*/
  static final int MAXIMO_POR_TITULAR = 100;

  /**
   *búsqueda solo por documento (sin código); sin tipo busca en ambos registros. Con tipo EMPRESA, los certificados de sistema de gestión de ese RUC o NIT; con
   *PERSONA, los certificados personales de ese DNI, cédula u otro. Vigentes primero y luego los más recientes. Solo lo publicado
   */
  public Titular porTitular(String portal, String tipo, String documento) {
    String doc = documento == null ? "" : documento.replaceAll("\\s+", "").toUpperCase(Locale.ROOT);
    if (doc.length() < 5 || doc.length() > 20 || !doc.matches("[0-9A-Z-]+")) {
      throw new ReglaNegocioException("DATOS_INVALIDOS", "Ingresa el número de documento tal como figura en el certificado.");
    }
    boolean ambos = tipo == null || tipo.isBlank();
    if (!ambos && !"EMPRESA".equals(tipo) && !"PERSONA".equals(tipo)) {
      throw new ReglaNegocioException("TIPO_INVALIDO", "Elige si buscas una empresa o una persona.");
    }
    JdbcTemplate jdbc = base(portal);
    List<Empresarial> e = new java.util.ArrayList<>();
    if (ambos || "EMPRESA".equals(tipo)) {
      e.addAll(empresariales(jdbc,
          "upper(c.titular_numero_documento) = ? ORDER BY c.fecha_emision DESC NULLS LAST LIMIT " + MAXIMO_POR_TITULAR, doc));
      // vigentes primero; dentro de cada grupo se conserva el orden de emisión (el ordenamiento es estable)
      e.sort(java.util.Comparator.comparing(x -> !"VIGENTE".equals(x.situacion())));
    }
    List<Personal> p = ambos || "PERSONA".equals(tipo) ? jdbc.query("""
        SELECT * FROM personales_publicos WHERE upper(titular_numero_documento) = ?
        ORDER BY (estado = 'EMITIDO') DESC, fecha_emision DESC NULLS LAST LIMIT ?""", (rs, i) -> personal(rs), doc, MAXIMO_POR_TITULAR)
        : List.of();
    if (e.isEmpty() && p.isEmpty()) throw new RecursoNoEncontradoException("Certificados del documento", doc);
    // un mismo número no suele ser RUC y DNI a la vez; si lo fuera, se devuelven ambos y manda la empresa
    return e.isEmpty() ? new Titular("PERSONA", p.get(0).nombres(), doc, List.of(), p)
        : new Titular("EMPRESA", e.get(0).titular(), doc, e, p);
  }

  public Resultado porQr(String portal, String token) {
    JdbcTemplate jdbc = base(portal);
    String t = token == null ? "" : token.strip();
    if (t.isEmpty() || t.length() > 80) throw noEncontrado(t);
    Optional<Empresarial> e = empresariales(jdbc, "c.id = (SELECT certificado_id FROM qr_publicos WHERE token = ?)", t).stream().findFirst();
    if (e.isPresent()) return new Resultado("EMPRESA", e.get(), null, null);
    List<String> destino = jdbc.queryForList("SELECT url_destino FROM qr_redirecciones WHERE token = ?", String.class, t);
    if (!destino.isEmpty()) return new Resultado(null, null, null, destino.get(0));
    throw noEncontrado(t);
  }

  public Resultado verificar(String portal, String documento, String codigo) {
    String doc = documento == null ? "" : documento.strip().toUpperCase(Locale.ROOT);
    String cod = codigo == null ? "" : codigo.strip().toUpperCase(Locale.ROOT);
    if (doc.length() < 5 || doc.length() > 20 || cod.length() < 4 || cod.length() > 64) {
      throw new ReglaNegocioException("DATOS_INVALIDOS", "Ingresa el documento (RUC, DNI u otro) y el código del certificado.");
    }
    JdbcTemplate jdbc = base(portal);
    List<Empresarial> e = empresariales(jdbc,
        "upper(translate(c.codigo, '–', '-')) = translate(?, '–', '-') AND upper(c.titular_numero_documento) = ?", cod, doc);
    if (!e.isEmpty()) return new Resultado("EMPRESA", e.get(0), null, null);
    List<Personal> p = jdbc.query("""
        SELECT * FROM personales_publicos WHERE upper(codigo) = ? AND upper(titular_numero_documento) = ?""",
        (rs, i) -> personal(rs), cod, doc);
    if (!p.isEmpty()) return new Resultado("PERSONA", null, p.get(0), null);
    throw new RecursoNoEncontradoException("Certificado", cod);
  }

  public Pdf pdfEmpresarial(String portal, UUID id) {
    JdbcTemplate jdbc = base(portal);
    List<Pdf> propio = jdbc.query("SELECT contenido, tipo_contenido, nombre FROM documentos_publicos WHERE certificado_id = ?",
        (rs, i) -> new Pdf(rs.getBytes(1), rs.getString(2), rs.getString(3), null), id);
    if (!propio.isEmpty()) return propio.get(0);
    // Certificados importados: su PDF sigue en el almacén anterior (ADR-005)
    List<String> legado = jdbc.queryForList("SELECT url_documento_legado FROM certificados_publicos WHERE id = ?", String.class, id);
    if (!legado.isEmpty() && legado.get(0) != null && legado.get(0).startsWith("https://storage.googleapis.com/")) {
      return new Pdf(null, null, null, legado.get(0));
    }
    throw new RecursoNoEncontradoException("PDF del certificado", id);
  }

  public Pdf pdfPersonal(String portal, UUID token) {
    JdbcTemplate jdbc = base(portal);
    List<Pdf> pdf = jdbc.query("""
        SELECT d.contenido, d.tipo_contenido FROM documentos_personales_publicos d
        JOIN personales_publicos p ON p.id = d.certificado_id
        WHERE p.token_pdf = ? AND p.estado = 'EMITIDO'""",
        (rs, i) -> new Pdf(rs.getBytes(1), rs.getString(2), "certificado-personal.pdf", null), token);
    if (pdf.isEmpty() && pdfPersonalLegado) {
      List<String> legado = jdbc.queryForList(
          "SELECT url_documento_legado FROM personales_publicos WHERE token_pdf = ? AND estado = 'EMITIDO'", String.class, token);
      String destino = legado.isEmpty() ? null : archivoLegado(legado.get(0));
      if (destino != null) return new Pdf(null, null, null, destino);
    }
    if (pdf.isEmpty()) throw new RecursoNoEncontradoException("PDF del certificado", token);
    return pdf.get(0);
  }

  private static final java.net.http.HttpClient HTTP = java.net.http.HttpClient.newBuilder()
      .followRedirects(java.net.http.HttpClient.Redirect.NEVER).connectTimeout(java.time.Duration.ofSeconds(5)).build();

  /**
   *el portal anterior responde /personal-pdf/{token} con un salto a una URL firmada de Google Storage, pero prohíbe que se
   *muestre dentro de otra página (X-Frame-Options), así que el visor quedaba bloqueado. Se sigue el salto aquí y se lleva
   *directo al archivo. Solo se aceptan destinos de Google Storage
   */
  static String archivoLegado(String url) {
    if (url == null || !url.startsWith("https://")) return null;
    if (url.startsWith("https://storage.googleapis.com/")) return url;
    try {
      var r = HTTP.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(url)).timeout(java.time.Duration.ofSeconds(8))
          .GET().build(), java.net.http.HttpResponse.BodyHandlers.discarding());
      // el portal anterior la envía con espacios y comillas sin codificar (response-content-disposition)
      String destino = r.headers().firstValue("location").map(l -> l.replace(" ", "%20").replace("\"", "%22")).orElse(null);
      return destino != null && destino.startsWith("https://storage.googleapis.com/") ? destino : null;
    } catch (java.io.IOException | IllegalArgumentException e) {
      return null;
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return null;
    }
  }

  private List<Empresarial> empresariales(JdbcTemplate jdbc, String condicion, Object... args) {
    LocalDate hoy = LocalDate.now(reloj);
    return jdbc.query("SELECT * FROM certificados_publicos c WHERE " + condicion, (rs, i) -> {
      LocalDate exp = fecha(rs, "fecha_expiracion");
      String estado = rs.getString("estado");
      String situacion = !"EMITIDO".equals(estado) ? estado : exp == null ? "SIN_FECHA" : exp.isBefore(hoy) ? "VENCIDO" : "VIGENTE";
      return new Empresarial((UUID) rs.getObject("id"), rs.getString("codigo"), rs.getString("titular_razon_social"),
          rs.getString("titular_numero_documento"), rs.getString("norma_designacion"), rs.getString("esquema"),
          rs.getString("organismo_acreditador"), rs.getString("alcance"), estado, situacion, fecha(rs, "fecha_otorgamiento"),
          fecha(rs, "fecha_emision"), exp, rs.getString("marca_nombre"), rs.getString("marca_pais"),
          rs.getBoolean("tiene_pdf") || rs.getString("url_documento_legado") != null);
    }, args);
  }

  private Personal personal(ResultSet rs) throws SQLException {
    String norma = rs.getString("norma_referencia");
    String anio = rs.getString("norma_anio");
    return new Personal((UUID) rs.getObject("id"), rs.getString("codigo"), rs.getString("titular_nombres"),
        rs.getString("titular_tipo_documento"), rs.getString("titular_numero_documento"), rs.getString("curso"),
        norma == null ? null : anio == null ? norma : norma + ":" + anio, rs.getString("subtitulo"), rs.getString("descripcion"),
        rs.getBigDecimal("duracion_horas"), rs.getString("modalidad"), fecha(rs, "fecha_inicio"), fecha(rs, "fecha_fin"),
        fecha(rs, "fecha_emision"), rs.getString("entrenador"), rs.getString("estado"), rs.getString("marca_nombre"),
        rs.getString("marca_pais"), (UUID) rs.getObject("token_pdf"),
        rs.getBoolean("tiene_pdf") || pdfPersonalLegado && rs.getString("url_documento_legado") != null);
  }

  private static LocalDate fecha(ResultSet rs, String columna) throws SQLException {
    java.sql.Date d = rs.getDate(columna);
    return d == null ? null : d.toLocalDate();
  }

  private JdbcTemplate base(String portal) {
    return bases.de(portal).orElseThrow(() -> new RecursoNoEncontradoException("Portal de consulta", portal));
  }

  private static RecursoNoEncontradoException noEncontrado(String token) { return new RecursoNoEncontradoException("Código QR", token); }
}
