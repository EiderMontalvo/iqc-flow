package pe.com.iqc.flow.correos.application;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import pe.com.iqc.flow.correos.AsistenteCorreos;
import pe.com.iqc.flow.correos.AsistenteCorreos.ParaClasificar;
import pe.com.iqc.flow.correos.AsistenteCorreos.TipoPropuesto;
import pe.com.iqc.flow.correos.TipoCorreo;
import pe.com.iqc.flow.correos.domain.ClasificadorCorreo;
import pe.com.iqc.flow.correos.domain.ClasificadorCorreo.Clasificacion;
import pe.com.iqc.flow.correos.domain.OrigenTipo;
import pe.com.iqc.flow.organizaciones.ParametroOrganizacion;
import pe.com.iqc.flow.organizaciones.ParametrosOrganizacion;

/**
 *decide el tipo de un correo que llega o que se vuelve a clasificar (ADR-051). Primero las reglas, que son gratis: un REBOTE se queda
 *así, porque es seguro. Todo lo demás lo decide la IA si la organización la encendió, mirando el contenido y el contexto (buzón,
 *remitente, cliente, envío masivo, adjuntos), con lo que dijeron las reglas como pista. Si la IA está apagada o no responde, quedan
 *las reglas. Nunca se llama si el parámetro IA_HABILITADA está apagado: entonces el correo no sale del servidor
 */
@Component
class DecisorTipoCorreo {
  private final ParametrosOrganizacion parametros;
  private final ObjectProvider<AsistenteCorreos> asistente;

  DecisorTipoCorreo(ParametrosOrganizacion parametros, ObjectProvider<AsistenteCorreos> asistente) {
    this.parametros = parametros;
    this.asistente = asistente;
  }

  record Decision(TipoCorreo tipo, OrigenTipo origen, String motivo) {
  }

  /**el correo a clasificar; cuenta: el buzón que lo recibió*/
  record Correo(String cuenta, String remitente, boolean remitenteEsCliente, boolean masivo, List<String> adjuntos, String asunto, String texto) {
  }

  /**la IA está encendida para la organización y hay proveedor con clave*/
  boolean conIa(UUID organizacion) {
    return parametros.activo(organizacion, ParametroOrganizacion.IA_HABILITADA) && asistente.getIfAvailable(() -> AsistenteCorreos.NINGUNO).disponible();
  }

  Decision decidir(UUID organizacion, Correo c) {
    Clasificacion reglas = ClasificadorCorreo.clasificar(new ClasificadorCorreo.Entrada(c.asunto(), c.texto(), c.adjuntos(), c.remitenteEsCliente(), c.masivo(),
        c.remitente(), c.cuenta()));
    Decision porReglas = new Decision(reglas.tipo(), OrigenTipo.REGLA, reglas.motivo());
    if (reglas.tipo() == TipoCorreo.REBOTE || !conIa(organizacion)) return porReglas;
    Optional<TipoPropuesto> ia = asistente.getIfAvailable(() -> AsistenteCorreos.NINGUNO).clasificar(new ParaClasificar(c.cuenta(), c.remitente(),
        c.remitenteEsCliente(), c.masivo(), c.adjuntos(), c.asunto(), c.texto(), reglas.tipo(), reglas.motivo()));
    return ia.map(p -> new Decision(p.tipo(), OrigenTipo.IA, p.motivo())).orElse(porReglas);
  }
}
