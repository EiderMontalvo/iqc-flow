package pe.com.iqc.flow.auditorias;

import java.util.UUID;

/**
 *se eliminó un certificado empresarial desde el panel. Se publica dentro de la transacción que lo borra: quien publica la
 *consulta pública lo retira de las bases públicas
 */
public record CertificadoEliminado(UUID organizacionId, UUID certificadoId, String codigo) {
}
