package pe.com.iqc.flow.auditorias.infrastructure;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import pe.com.iqc.flow.auditorias.domain.QrLegado;

public interface QrLegadoRepository extends JpaRepository<QrLegado, String> {
  List<QrLegado> findByCertificadoId(UUID certificadoId);

  List<QrLegado> findByCertificadoIdInAndActivoTrue(java.util.Collection<UUID> certificadosIds);

  List<QrLegado> findByCertificadoIdInAndActivoFalse(java.util.Collection<UUID> certificadosIds);
}
