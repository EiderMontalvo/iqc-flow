package pe.com.iqc.flow.correos.infrastructure;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**iqc.correo-firma: los datos de la empresa al pie de los correos que salen de IQC Core; un dato vacío no se muestra*/
@ConfigurationProperties("iqc.correo-firma")
public record PropiedadesFirmaCorreo(@DefaultValue("IQC Perú") String empresa, @DefaultValue("+51 980 923 270") String telefono,
    @DefaultValue("https://iqcperu.com") String sitioWeb,
    @DefaultValue("Av. Jean Jacques Rousseau 326, Urb. San Borja Norte, San Borja, Lima") String direccion) {
}
