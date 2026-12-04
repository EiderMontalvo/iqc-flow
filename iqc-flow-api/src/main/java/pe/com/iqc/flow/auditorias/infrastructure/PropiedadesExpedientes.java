package pe.com.iqc.flow.auditorias.infrastructure;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 *plazos de las tareas del ciclo (iqc.expedientes.*), en días: con cuánta anticipación se avisa de una vigilancia o recertificación,
 *y cuánto hay para programar la Etapa 2, decidir tras una auditoría y entregar los certificados tras la decisión (ADR-052)
 */
@ConfigurationProperties("iqc.expedientes")
public record PropiedadesExpedientes(
    @DefaultValue("60") int diasAnticipacionVigilancia,
    @DefaultValue("120") int diasAnticipacionRecertificacion,
    @DefaultValue("30") int diasParaEtapa2,
    @DefaultValue("30") int diasParaDecision,
    @DefaultValue("15") int diasParaEntrega) {
}
