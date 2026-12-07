package pe.com.iqc.flow.encuestas.infrastructure;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**iqc.encuestas: días para responder y, solo en entornos de prueba, el portal de los enlaces (vacío: el de consulta de la marca del país)*/
@ConfigurationProperties("iqc.encuestas")
public record PropiedadesEncuestas(@DefaultValue("45") int diasParaResponder, @DefaultValue("") String urlPortal) {
}
