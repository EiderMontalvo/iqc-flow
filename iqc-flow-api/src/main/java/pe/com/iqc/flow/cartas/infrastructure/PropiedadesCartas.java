package pe.com.iqc.flow.cartas.infrastructure;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 *iqc.cartas: comando de LibreOffice, tiempo máximo de cada conversión y datos legales de la empresa que van en las
 *cartas (razón social, RUC, dirección fiscal), la ciudad que se propone en la fecha y el membrete de respaldo para
 *cuando la marca del país aún no tiene cargados su dirección, teléfono o correo (Marcas y portal). Todas las cartas las
 *firma la Gerencia General: su nombre y cargo van aquí y su firma es resources/certificados/imagenes/firma-gerencia.png,
 *la misma de los certificados
 */
@ConfigurationProperties("iqc.cartas")
public record PropiedadesCartas(@DefaultValue("soffice") String soffice, @DefaultValue("60s") Duration tiempoMaximo,
    @DefaultValue("Lima") String ciudad, @DefaultValue Empresa empresa, @DefaultValue Membrete membrete,
    @DefaultValue Firmante firmante) {

  public record Empresa(@DefaultValue("IQC PERÚ S.A.C.") String razonSocial, @DefaultValue("20604476691") String ruc,
      @DefaultValue("Av. Arequipa Nro. 2450 Int. 805, Lince – Lima") String direccionFiscal) {
  }

  public record Membrete(@DefaultValue("AV. JEAN JACQUES ROUSSEAU NRO. 326 URB. SAN BORJA NORTE LIMA - LIMA - SAN BORJA") String direccion,
      @DefaultValue("+51 980 923 270") String telefono, @DefaultValue("administracion@iqcperu.com") String correo) {
  }

  public record Firmante(@DefaultValue("Fiorella Anabel Tenorio Alfaro") String nombre, @DefaultValue("Gerente General") String cargo) {
  }
}
