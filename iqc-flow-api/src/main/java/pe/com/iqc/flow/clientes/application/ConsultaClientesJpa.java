package pe.com.iqc.flow.clientes.application;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.com.iqc.flow.clientes.ClienteReferencia;
import pe.com.iqc.flow.clientes.ConsultaClientes;
import pe.com.iqc.flow.clientes.domain.Cliente;
import pe.com.iqc.flow.clientes.domain.EstadoCliente;
import pe.com.iqc.flow.clientes.domain.NormalizadorTexto;
import pe.com.iqc.flow.clientes.infrastructure.ClienteRepository;
import pe.com.iqc.flow.clientes.infrastructure.ContactoClienteRepository;
import pe.com.iqc.flow.clientes.infrastructure.DireccionClienteRepository;

@Service
class ConsultaClientesJpa implements ConsultaClientes {
  private static final Set<EstadoCliente> VIGENTES = Set.of(EstadoCliente.PROSPECTO, EstadoCliente.ACTIVO);

  private final ClienteRepository clientes;
  private final ContactoClienteRepository contactos;
  private final DireccionClienteRepository direcciones;

  ConsultaClientesJpa(ClienteRepository clientes, ContactoClienteRepository contactos,
      DireccionClienteRepository direcciones) {
    this.clientes = clientes;
    this.contactos = contactos;
    this.direcciones = direcciones;
  }

  @Override
  @Transactional(readOnly = true)
  public Map<UUID, DireccionReferencia> direccionesDeCliente(UUID clienteId) {
    return direcciones.findByClienteIdOrderByTipoAscNombreAsc(clienteId).stream()
        .map(d -> new DireccionReferencia(d.getId(), d.getTipo().name(), d.getNombre(), d.getDireccion(),
            d.getCodigoPais()))
        .collect(Collectors.toMap(DireccionReferencia::id, Function.identity()));
  }

  @Override
  @Transactional(readOnly = true)
  public Optional<ClienteReferencia> buscar(UUID organizacionId, UUID clienteId) {
    return clientes.findByIdAndOrganizacionId(clienteId, organizacionId).map(ConsultaClientesJpa::referencia);
  }

  @Override
  @Transactional(readOnly = true)
  public Map<UUID, ClienteReferencia> buscarPorIds(UUID organizacionId, Collection<UUID> ids) {
    if (ids.isEmpty()) return Map.of();
    return clientes.findAllById(ids).stream()
        .filter(cliente -> cliente.getOrganizacionId().equals(organizacionId))
        .map(ConsultaClientesJpa::referencia)
        .collect(Collectors.toMap(ClienteReferencia::id, Function.identity()));
  }

  @Override
  @Transactional(readOnly = true)
  public Optional<UUID> clientePorCorreoDeContacto(UUID organizacionId, String correo) {
    if (correo == null || correo.isBlank()) return Optional.empty();
    List<UUID> ids = clientes.findAllById(contactos.clientesPorCorreo(correo.strip().toLowerCase(Locale.ROOT))).stream()
        .filter(c -> c.getOrganizacionId().equals(organizacionId) && !c.estaArchivado()).map(Cliente::getId).toList();
    return ids.size() == 1 ? Optional.of(ids.get(0)) : Optional.empty();
  }

  @Override
  @Transactional(readOnly = true)
  public List<ContactoCorreo> contactosConCorreo(UUID clienteId) {
    return contactos.findByClienteIdOrderByEsPrincipalDescNombreCompletoAsc(clienteId).stream()
        .filter(c -> c.isActivo() && c.getCorreo() != null && !c.getCorreo().isBlank())
        .map(c -> new ContactoCorreo(c.getNombreCompleto(), c.getCargo(), c.getCorreo(), c.isEsPrincipal())).toList();
  }

  @Override
  @Transactional(readOnly = true)
  public Set<UUID> idsDeResponsable(UUID organizacionId, UUID responsableId) {
    return Set.copyOf(clientes.idsDeResponsable(organizacionId, responsableId));
  }

  @Override
  @Transactional(readOnly = true)
  public List<ClienteReferencia> listarVigentes(UUID organizacionId, UUID responsableIdOpcional) {
    return clientes.listarVigentes(organizacionId, VIGENTES).stream()
        .filter(cliente -> responsableIdOpcional == null || responsableIdOpcional.equals(cliente.getResponsableUsuarioId()))
        .map(ConsultaClientesJpa::referencia)
        .toList();
  }

  @Override
  @Transactional(readOnly = true)
  public boolean contactoPerteneceACliente(UUID clienteId, UUID contactoId) {
    return contactos.findByIdAndClienteId(contactoId, clienteId).isPresent();
  }

  @Override
  @Transactional(readOnly = true)
  public Set<UUID> idsPorTexto(UUID organizacionId, String texto) {
    String normalizado = NormalizadorTexto.normalizar(texto);
    if (normalizado.isEmpty()) return Set.of();
    // Cada palabra puede estar en cualquier parte: "pesquera pacifico" encuentra "Pesquera del Pacífico S.A."
    Set<UUID> resultado = null;
    for (String palabra : normalizado.split(" ")) {
      Set<UUID> conPalabra = new java.util.HashSet<>(clientes.idsPorTexto(organizacionId, palabra));
      if (resultado == null) resultado = conPalabra;
      else resultado.retainAll(conPalabra);
      if (resultado.isEmpty()) break;
    }
    return Set.copyOf(resultado);
  }

  @Override
  @Transactional(readOnly = true)
  public Set<UUID> idsPorPais(UUID organizacionId, String codigoPais) {
    return Set.copyOf(clientes.idsPorPais(organizacionId, codigoPais));
  }

  private static ClienteReferencia referencia(Cliente cliente) {
    return new ClienteReferencia(cliente.getId(), cliente.getCodigo(), cliente.getRazonSocial(),
        cliente.getResponsableUsuarioId(), cliente.estaArchivado(), cliente.getCreadoEn(), cliente.getCodigoPais(),
        cliente.getTipoDocumento() == null ? null : cliente.getTipoDocumento().name(), cliente.getNumeroDocumento());
  }
}