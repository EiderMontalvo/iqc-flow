package pe.com.iqc.flow.procesos;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import org.junit.jupiter.api.Test;
import pe.com.iqc.flow.procesos.domain.Paso;
import pe.com.iqc.flow.procesos.domain.Plazos;
import pe.com.iqc.flow.procesos.domain.Plazos.Fechas;
import pe.com.iqc.flow.procesos.domain.Plazos.Plazo;
import pe.com.iqc.flow.procesos.domain.Recorrido;
import pe.com.iqc.flow.procesos.domain.TipoProceso;

class RecorridoTest {
  @Test
  void laVigilanciaTerminaEnLaCartaYNoEmiteCertificado() {
    for (TipoProceso t : List.of(TipoProceso.VIGILANCIA_1, TipoProceso.VIGILANCIA_2)) {
      assertThat(Recorrido.pasos("SAE", t)).endsWith(Paso.DECISION, Paso.CONTINUIDAD).doesNotContain(Paso.FASE1, Paso.EMISION, Paso.PUBLICACION);
    }
    assertThat(Recorrido.pasos("SAE", TipoProceso.INICIAL)).startsWith(Paso.SOLICITUD).endsWith(Paso.PUBLICACION).hasSize(10);
  }

  @Test
  void conIndiaNoSeDecideEnIqcYLaVigilanciaAunNoSeOfrece() {
    assertThat(Recorrido.pasos("IQC_GLOBAL", TipoProceso.INICIAL)).doesNotContain(Paso.DECISION, Paso.FASE1).endsWith(Paso.PUBLICACION);
    assertThat(Recorrido.pasos("IQC_GLOBAL", TipoProceso.VIGILANCIA_1)).isEmpty();
    assertThat(Recorrido.pasos("INACAL", TipoProceso.INICIAL)).isEmpty();
  }

  @Test
  void cadaRecorridoNoRepitePasosYExigeLosPagosUnaVez() {
    for (String e : List.of("SAE", "IQC_GLOBAL")) for (TipoProceso t : TipoProceso.values()) {
      List<Paso> pasos = Recorrido.pasos(e, t);
      assertThat(new HashSet<>(pasos)).hasSameSizeAs(pasos);
      if (!pasos.isEmpty()) assertThat(pasos.stream().filter(Paso::exigePagos)).hasSize(1);
    }
  }

  @Test
  void laFase1SoloSeOmiteAlRenovar() {
    assertThat(Recorrido.omitible(Paso.FASE1, TipoProceso.RENOVACION)).isTrue();
    assertThat(Recorrido.omitible(Paso.FASE1, TipoProceso.INICIAL)).isFalse();
    assertThat(Recorrido.omitible(Paso.NO_CONFORMIDADES, TipoProceso.VIGILANCIA_1)).isTrue();
    assertThat(Recorrido.omitible(Paso.DECISION, TipoProceso.INICIAL)).isFalse();
  }

  @Test
  void losPagosVencenSegunLaCotizacion() {
    Fechas f = new Fechas(LocalDate.of(2026, 3, 2), LocalDate.of(2026, 3, 20), LocalDate.of(2026, 4, 10), null, null);
    assertThat(Plazos.venceElPago(1, TipoProceso.INICIAL, f)).isEqualTo("2026-03-09");
    assertThat(Plazos.venceElPago(2, TipoProceso.INICIAL, f)).isEqualTo("2026-04-05");
    assertThat(Plazos.venceElPago(1, TipoProceso.VIGILANCIA_1, f)).isEqualTo("2026-04-03");
    assertThat(Plazos.venceElPago(2, TipoProceso.INICIAL, new Fechas(null, null, null, null, null))).isNull();
  }

  @Test
  void elInformeCuentaDiasUtilesDesdeElUltimoDiaDeAuditoria() {
    // Del jueves 9 de abril: viernes 10, lunes 13, martes 14, miércoles 15 y jueves 16
    Fechas f = new Fechas(null, LocalDate.of(2026, 3, 20), LocalDate.of(2026, 4, 8), LocalDate.of(2026, 4, 9), null);
    assertThat(Plazos.vigentes(Paso.FASE2, LocalDate.of(2026, 4, 1), TipoProceso.INICIAL, f)).extracting(Plazo::fecha).containsExactly(LocalDate.of(2026, 4, 16), LocalDate.of(2026, 6, 18));
    assertThat(Plazos.vigentes(Paso.NO_CONFORMIDADES, LocalDate.of(2026, 5, 1), TipoProceso.INICIAL, f)).extracting(Plazo::fecha).containsExactly(LocalDate.of(2026, 5, 16), LocalDate.of(2026, 5, 31));
  }
}
