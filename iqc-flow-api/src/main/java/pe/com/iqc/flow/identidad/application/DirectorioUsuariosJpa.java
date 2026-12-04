package pe.com.iqc.flow.identidad.application;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.com.iqc.flow.identidad.DirectorioUsuarios;
import pe.com.iqc.flow.identidad.UsuarioResumen;
import pe.com.iqc.flow.identidad.domain.EstadoUsuario;
import pe.com.iqc.flow.identidad.domain.Usuario;
import pe.com.iqc.flow.identidad.infrastructure.UsuarioRepository;

@Service
class DirectorioUsuariosJpa implements DirectorioUsuarios {
  private final UsuarioRepository usuarios;

  DirectorioUsuariosJpa(UsuarioRepository usuarios) { this.usuarios = usuarios; }

  @Override
  @Transactional(readOnly = true)
  public Optional<UsuarioResumen> buscarActivo(UUID organizacionId, UUID usuarioId) {
    return usuarios.findConPermisosById(usuarioId)
        .filter(usuario -> usuario.getOrganizacionId().equals(organizacionId) && usuario.estaActivo())
        .map(DirectorioUsuariosJpa::resumir);
  }

  @Override
  @Transactional(readOnly = true)
  public Map<UUID, UsuarioResumen> buscarPorIds(UUID organizacionId, Collection<UUID> ids) {
    if (ids.isEmpty()) return Map.of();
    return usuarios.findAllById(ids).stream()
        .filter(usuario -> usuario.getOrganizacionId().equals(organizacionId))
        .map(DirectorioUsuariosJpa::resumir)
        .collect(Collectors.toMap(UsuarioResumen::id, Function.identity()));
  }

  @Override
  @Transactional(readOnly = true)
  public Optional<UsuarioResumen> buscarActivoPorCorreo(UUID organizacionId, String correo) {
    if (correo == null) return Optional.empty();
    return usuarios.findByCorreo(correo.trim().toLowerCase(java.util.Locale.ROOT))
        .filter(usuario -> usuario.getOrganizacionId().equals(organizacionId) && usuario.estaActivo())
        .map(DirectorioUsuariosJpa::resumir);
  }

  @Override
  @Transactional(readOnly = true)
  public List<UsuarioResumen> activosConPermiso(UUID organizacionId, String permiso) {
    return usuarios.activosConPermiso(organizacionId, permiso, EstadoUsuario.ACTIVO).stream()
        .map(DirectorioUsuariosJpa::resumir).toList();
  }

  @Override
  @Transactional(readOnly = true)
  public List<UsuarioResumen> activosConRol(UUID organizacionId, String rol) {
    return usuarios.activosConRol(organizacionId, rol, EstadoUsuario.ACTIVO).stream().map(DirectorioUsuariosJpa::resumir).toList();
  }

  @Override
  @Transactional(readOnly = true)
  public java.util.Set<String> roles(UUID usuarioId) {
    return usuarios.findConPermisosById(usuarioId).map(Usuario::codigosRoles).orElse(java.util.Set.of());
  }

  private static UsuarioResumen resumir(Usuario usuario) {
    return new UsuarioResumen(usuario.getId(), usuario.getNombre(), usuario.getCorreo(), usuario.estaActivo(),
        usuario.permisos());
  }
}
