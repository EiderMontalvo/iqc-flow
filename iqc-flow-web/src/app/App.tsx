import { useEffect, useState, type ComponentType } from 'react';
import {
  Bell, Globe2, House, LayoutDashboard,
  SlidersHorizontal, Users as UsersIcon, X, type LucideProps,
} from 'lucide-react';
import { api, type CurrentUser, type TaskView } from '../lib/api';
import { errorText } from '../lib/format';
import { Cabecera, type Apariencia } from './cabecera/Cabecera';
import { FondoTematico } from './tematica/FondoTematico';
import { ContextoTematica } from './tematica/contexto';
import { TEMATICAS, tematicaActiva } from './tematica/tematicas';
import { BrandMark } from '../components/BrandMark';
import { Icono } from '../lib/iconos';
import { SimboloIqc } from '../components/SimboloIqc';
import type { VistaIndicadores } from '../features/indicators/Indicators';
import { Login } from '../features/auth/Login';
import { PasswordChange } from '../features/auth/PasswordChange';
import { Overview } from '../features/overview/Overview';
import { CertificatesHome, type CertificatesTarget } from '../features/certificates/CertificatesHome';
import { Certificates } from '../features/certificates/Certificates';
import { PersonalCertificates } from '../features/personal/PersonalCertificates';
import { Clients } from '../features/clients/Clients';
import { Tasks } from '../features/tasks/Tasks';
import { Brands } from '../features/brands/Brands';
import { Users } from '../features/users/Users';
import { Notices } from '../features/notices/Notices';
import { Settings } from '../features/settings/Settings';
import { Procesos } from '../features/procesos/Procesos';
import { Satisfaccion } from '../features/satisfaccion/Satisfaccion';
import { Cotizaciones } from '../features/quotes/Cotizaciones';
import { Cartas } from '../features/letters/Cartas';
import { BotonIcono } from '../components/ui/Boton';
import { Correos } from '../features/correos/Correos';
import { useContadoresCorreo } from '../features/correos/hooks';

type Screen = 'overview' | 'cert-home' | 'business' | 'personal' | 'clients' | 'quotes' | 'processes' | 'satisfaction' | 'letters' | 'tasks' | 'correos' | 'brands' | 'users' | 'notices' | 'settings';
type ThemePreference = Apariencia;
type Params = { country?: string; validity?: string; view?: string; id?: string };

interface ScreenDef { label: string; icon: ComponentType<LucideProps>; permission?: string }
const SCREENS: Record<Screen, ScreenDef> = {
  overview: { label: 'Hoy', icon: House },
  'cert-home': { label: 'Resumen', icon: LayoutDashboard, permission: 'certificados:leer' },
  business: { label: 'Empresariales', icon: Icono.certificadoEmpresarial, permission: 'certificados:leer' },
  personal: { label: 'Personales', icon: Icono.certificadoPersonal, permission: 'certificados:leer' },
  clients: { label: 'Clientes', icon: Icono.cliente, permission: 'clientes:leer' },
  quotes: { label: 'Cotizaciones', icon: Icono.cotizacion, permission: 'cotizaciones:leer' },
  processes: { label: 'Procesos', icon: Icono.proceso, permission: 'procesos:leer' },
  satisfaction: { label: 'Satisfacción', icon: Icono.satisfaccion, permission: 'encuestas:leer' },
  letters: { label: 'Cartas', icon: Icono.carta, permission: 'cartas:leer' },
  tasks: { label: 'Seguimientos', icon: Icono.seguimiento, permission: 'seguimientos:leer' },
  correos: { label: 'Correos', icon: Icono.bandeja, permission: 'correos:leer' },
  notices: { label: 'Notificaciones', icon: Bell },
  brands: { label: 'Marcas y portal', icon: Globe2, permission: 'certificados:leer' },
  users: { label: 'Usuarios', icon: UsersIcon, permission: 'usuarios:leer' },
  settings: { label: 'Configuración', icon: SlidersHorizontal, permission: 'organizacion:configurar' },
};

/**
 * Dirección de cada pantalla: «/cotizaciones», con los filtros con que se abrió («/empresariales?pais=PE»). Recargar la página
 * vuelve a la misma pantalla y atrás / adelante del navegador recorren las pantallas. Sin «#» desde el 10/12/2026 (pedido del
 * usuario): Apache devuelve index.html en cualquier ruta que no sea un archivo (public/.htaccess). Las direcciones viejas con
 * «#/…» (marcadores) se pasan a la nueva al abrir.
 */
const RUTAS: Record<Screen, string> = {
  overview: 'hoy',
  'cert-home': 'certificados',
  business: 'empresariales',
  personal: 'personales',
  clients: 'clientes',
  quotes: 'cotizaciones',
  processes: 'procesos',
  satisfaction: 'satisfaccion',
  letters: 'cartas',
  tasks: 'seguimientos',
  correos: 'correos',
  notices: 'notificaciones',
  brands: 'marcas',
  users: 'usuarios',
  settings: 'configuracion',
};
const PARAMETROS: Array<[keyof Params, string]> = [['country', 'pais'], ['validity', 'vigencia'], ['view', 'vista'], ['id', 'abrir']];
/** Un marcador viejo («/#/cotizaciones») pasa a «/cotizaciones» sin recargar */
if (window.location.hash.startsWith('#/')) window.history.replaceState(null, '', window.location.hash.slice(1));
function leerDireccion(): { screen: Screen | null; params: Params } {
  const ruta = window.location.pathname.replace(/^\/+|\/+$/g, ''), consulta = window.location.search.slice(1);
  const screen = (Object.keys(RUTAS) as Screen[]).find(s => RUTAS[s] === ruta) ?? null;
  const q = new URLSearchParams(consulta), params: Params = {};
  for (const [clave, nombre] of PARAMETROS) { const v = q.get(nombre); if (v) params[clave] = v; }
  return { screen, params };
}
function direccionDe(screen: Screen, params: Params) {
  const q = new URLSearchParams();
  for (const [clave, nombre] of PARAMETROS) { const v = params[clave]; if (v) q.set(nombre, v); }
  const consulta = q.toString();
  return `/${RUTAS[screen]}${consulta ? `?${consulta}` : ''}`;
}

/** Cada rol trabaja en su propio espacio: su inicio y solo las secciones de su área */
interface Space { name: string; key: VistaIndicadores; home: Screen; groups: Array<[string, Screen[]]> }
const SPACES: Array<{ roles: string[]; space: Space }> = [
  { roles: ['MASTER', 'ADMINISTRADOR'], space: { name: 'Dirección', key: 'direccion', home: 'overview', groups: [
    ['General', ['overview']], ['Certificados', ['cert-home', 'business', 'personal']],
    ['Gestión', ['clients', 'quotes', 'processes', 'satisfaction', 'letters', 'tasks', 'correos']], ['Configuración', ['settings', 'brands', 'users']]] } },
  { roles: ['CERTIFICADOS'], space: { name: 'Certificados', key: 'certificados', home: 'cert-home', groups: [
    ['Certificados', ['cert-home', 'business', 'personal']], ['Trabajo', ['processes', 'letters']], ['Configuración', ['brands']]] } },
  { roles: ['RESPONSABLE_CERTIFICACIONES'], space: { name: 'Jefatura técnica', key: 'certificados', home: 'cert-home', groups: [
    ['Certificados', ['cert-home', 'business', 'personal']], ['Trabajo', ['processes', 'tasks', 'letters']], ['Configuración', ['brands']]] } },
  { roles: ['COORDINADOR_AUDITORIAS'], space: { name: 'Operaciones', key: 'operaciones', home: 'overview', groups: [
    ['Trabajo', ['overview', 'processes', 'tasks', 'clients']], ['Certificados', ['business']]] } },
  { roles: ['COMERCIAL'], space: { name: 'Comercial', key: 'comercial', home: 'overview', groups: [
    ['Trabajo', ['overview', 'correos', 'clients', 'quotes', 'processes', 'satisfaction', 'tasks']], ['Consulta', ['business', 'letters']]] } },
  { roles: ['ADMINISTRACION_LOGISTICA'], space: { name: 'Administración', key: 'administracion', home: 'overview', groups: [
    ['Trabajo', ['overview', 'correos', 'quotes', 'processes', 'satisfaction', 'letters']], ['Certificados', ['business']]] } },
];
const FALLBACK: Space = { name: 'IQC Core', key: 'direccion', home: 'overview', groups: [['Trabajo', ['overview']]] };
/**
 * Espacio de trabajo según los roles. Quien tiene varios roles (p. ej. una sola persona lleva Comercial y
 * Administración) ve un espacio que une sus secciones, sin repetir ninguna; Dirección ya lo ve todo.
 */
function spaceFor(roles: string[]): Space {
  const propios = SPACES.filter(s => s.roles.some(r => roles.includes(r))).map(s => s.space);
  if (!propios.length) return FALLBACK;
  if (propios.length === 1 || propios[0].key === 'direccion') return propios[0];
  const groups: Array<[string, Screen[]]> = [], vistas = new Set<Screen>();
  for (const s of propios) for (const [titulo, lista] of s.groups) {
    const nuevas = lista.filter(x => !vistas.has(x));
    nuevas.forEach(x => vistas.add(x));
    if (!nuevas.length) continue;
    const g = groups.find(([t]) => t === titulo);
    if (g) g[1].push(...nuevas); else groups.push([titulo, [...nuevas]]);
  }
  return { ...propios[0], name: propios.map(s => s.name).join(' y '), groups };
}

function preferredTheme(): ThemePreference {
  // Claro por defecto; Oscuro y Sistema solo si la persona los eligió
  try { const saved = localStorage.getItem('iqc-flow-theme'); return saved === 'dark' || saved === 'system' ? saved : 'light'; }
  catch { return 'light'; }
}

export function App() {
  const [user, setUser] = useState<CurrentUser | null>(null), [loading, setLoading] = useState(true);
  const [screen, setScreen] = useState<Screen | null>(() => leerDireccion().screen), [params, setParams] = useState<Params>(() => leerDireccion().params), [visit, setVisit] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false), [theme, setTheme] = useState<ThemePreference>(preferredTheme);
  const [unread, setUnread] = useState(0), [tematica, setTematica] = useState<string | undefined>();
  // Los correos nuevos se cuentan para la insignia del carril, solo si hay permiso y la pestaña se ve (la publicidad no cuenta)
  const { contadores: correosNuevos, recargar: recargarCorreos } = useContadoresCorreo(!!user && !user.debeCambiarContrasena && user.permisos.includes('correos:leer'));
  const [carrilOculto, setCarrilOculto] = useState(() => { try { return localStorage.getItem('iqc-flow-carril') === 'oculto'; } catch { return false; } });
  function alternarCarril() {
    setCarrilOculto(v => { try { if (v) localStorage.removeItem('iqc-flow-carril'); else localStorage.setItem('iqc-flow-carril', 'oculto'); } catch { /* solo esta sesión */ } return !v; });
  }
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { document.documentElement.dataset.theme = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme; };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => { api.me().then(setUser).catch(() => {}).finally(() => setLoading(false)); }, []);
  // Atrás / adelante del navegador: abre la pantalla de la dirección
  useEffect(() => {
    const alCambiar = () => { const d = leerDireccion(); setScreen(d.screen); setParams(d.params); setVisit(n => n + 1); setMenuOpen(false); };
    window.addEventListener('popstate', alCambiar);
    return () => window.removeEventListener('popstate', alCambiar);
  }, []);
  useEffect(() => {
    if (!user || user.debeCambiarContrasena) return;
    let active = true;
    const poll = () => api.unreadNotices().then(r => { if (active) setUnread(r.noLeidas); }).catch(() => {});
    poll();
    const timer = window.setInterval(poll, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user, screen]);
  // Temática de temporada elegida por MASTER (vale para todos). Configuración avisa con un evento al cambiarla
  useEffect(() => {
    if (!user || user.debeCambiarContrasena) return;
    api.parameters().then(ps => setTematica(ps.find(p => p.clave === 'TEMATICA')?.valor)).catch(() => {});
    const alCambiar = (e: Event) => setTematica((e as CustomEvent<string>).detail);
    window.addEventListener('iqc-tematica', alCambiar);
    return () => window.removeEventListener('iqc-tematica', alCambiar);
  }, [user]);
  function changeTheme(value: ThemePreference) {
    setTheme(value);
    try { if (value === 'light') localStorage.removeItem('iqc-flow-theme'); else localStorage.setItem('iqc-flow-theme', value); } catch { /* solo esta sesión */ }
  }
  async function logout() {
    try { await api.logout(); setUser(null); setScreen(null); setParams({}); window.history.replaceState(null, '', '/'); }
    catch (e) { window.alert(errorText(e)); }
  }
  if (loading) return <main className="center-screen" aria-busy="true"><BrandMark alto={64} /></main>;
  // Al entrar se respeta la dirección (p. ej. si la sesión venció en /cotizaciones, se vuelve ahí)
  if (!user) return <Login onLogin={u => { setUser(u); const d = leerDireccion(); setScreen(d.screen); setParams(d.params); }} />;
  if (user.debeCambiarContrasena) return <PasswordChange user={user} onDone={setUser} />;

  const can = (permission?: string) => !permission || user.permisos.includes(permission);
  const space = spaceFor(user.roles);
  const allowed = (s: Screen) => can(SCREENS[s].permission);
  const groups = space.groups.map(([title, list]) => [title, list.filter(allowed)] as [string, Screen[]]).filter(([, list]) => list.length);
  // Notificaciones no está en el carril: se abre desde la campana de la cabecera
  const reachable = new Set<Screen>([...groups.flatMap(([, list]) => list), 'notices']);
  const home = allowed(space.home) ? space.home : groups[0]?.[1][0] ?? 'notices';
  const current: Screen = screen && reachable.has(screen) ? screen : home;
  const navigate = (target: Screen, next: Params = {}) => {
    setScreen(target); setParams(next); setVisit(n => n + 1); setMenuOpen(false);
    const direccion = direccionDe(target, next);
    if (window.location.pathname + window.location.search !== direccion) window.history.pushState(null, '', direccion);
    document.getElementById('contenido')?.scrollTo({ top: 0 });
  };
  const goCertificates = (target: CertificatesTarget | 'brands') => target === 'brands' ? navigate('brands')
    : navigate(target.screen, { country: target.country, validity: target.validity });

  const temporada = tematicaActiva(tematica);
  return <ContextoTematica.Provider value={temporada}><div className={`app-shell ${carrilOculto ? 'carril-oculto' : ''}`} data-tematica={temporada ?? undefined}>
    <aside className={`sidebar ${menuOpen ? 'open' : ''}`} aria-label="Navegación">
      <SimboloIqc />
      <div className="sidebar-head"><button className="sidebar-brand" onClick={() => navigate(home)} aria-label="Ir al inicio"><BrandMark alto={64} /></button>
        <BotonIcono etiqueta="Cerrar menú" icono={X} tamano={18} className="mobile-close" onClick={() => setMenuOpen(false)} /></div>
      <div className="sidebar-scroll">
      <div className="space-name" title="Espacio de trabajo"><strong>{space.name}</strong></div>
      <nav>{groups.map(([title, list]) => <div className="nav-group" key={title}><span className="nav-heading">{title}</span>{list.map(target => {
        const { label, icon: Icon } = SCREENS[target];
        return <button key={target} className={current === target ? 'active' : ''} aria-current={current === target ? 'page' : undefined} onClick={() => navigate(target)}>
          <Icon size={18} aria-hidden /><span>{label}</span>
          {target === 'correos' && !!correosNuevos?.nuevos && <span className="nav-badge">{correosNuevos.nuevos}<span className="sr-only"> correos sin tratar</span></span>}
        </button>;
      })}</div>)}</nav>
      </div>
    </aside>
    <div className="app-main">
      {temporada && <FondoTematico clave={temporada} />}
      <Cabecera temporada={temporada ? TEMATICAS[temporada] : null} user={user} espacio={space.name} titulo={SCREENS[current].label} noLeidas={unread} verNotificaciones
        apariencia={theme} cambiarApariencia={changeTheme} carrilOculto={carrilOculto} alternarCarril={alternarCarril}
        abrirMenu={() => setMenuOpen(true)} irANotificaciones={() => navigate('notices')} cerrarSesion={logout} />
      <main id="contenido" key={`${current}-${visit}`}>
        {current === 'overview' ? <Overview canClients={can('clientes:leer')} canTasks={can('seguimientos:leer')} canCertificates={can('certificados:leer')}
            vista={space.key} go={(s, v) => navigate(s === 'certificates' ? 'business' : s, { view: v })} />
          : current === 'cert-home' ? <CertificatesHome canManage={can('certificados:gestionar')} go={goCertificates} />
          : current === 'business' ? <Certificates canManage={can('certificados:gestionar')} canQuote={can('cotizaciones:gestionar')} initialCountry={params.country} initialValidity={params.validity} />
          : current === 'personal' ? <PersonalCertificates canManage={can('certificados:gestionar')} initialCountry={params.country} />
          : current === 'clients' ? <Clients canWrite={can('clientes:escribir')} canArchive={can('clientes:archivar')} canReadActivities={can('seguimientos:leer')} canWriteActivities={can('seguimientos:escribir')} />
          : current === 'letters' ? <Cartas puedeGenerar={can('cartas:generar')} />
          : current === 'quotes' ? <Cotizaciones puedeGestionar={can('cotizaciones:gestionar')} puedeCrearClientes={can('clientes:escribir')} puedeAbrirProceso={can('procesos:gestionar')} abrirId={params.id}
            verProceso={id => navigate('processes', { id })} />
          : current === 'processes' ? <Procesos puedeGestionar={can('procesos:gestionar')} puedeDecidir={can('decisiones:registrar')} puedeConfigurar={can('organizacion:configurar')} abrirId={params.id}
            verCotizacion={can('cotizaciones:leer') ? id => navigate('quotes', { id }) : undefined} />
          : current === 'satisfaction' ? <Satisfaccion puedeGestionar={can('encuestas:gestionar')} />
          : current === 'correos' ? <Correos contadores={correosNuevos} recargarContadores={recargarCorreos} puedeResponder={can('correos:responder')} puedeCotizar={can('cotizaciones:gestionar')}
            puedeSeguimiento={can('seguimientos:escribir')} puedeCartas={can('cartas:leer')} puedeCrearClientes={can('clientes:escribir')} irAClientes={() => navigate('clients')} />
          : current === 'tasks' ? <Tasks canWrite={can('seguimientos:escribir')} canReadAll={can('seguimientos:leer-todos')} initialView={params.view as TaskView | undefined} />
          : current === 'brands' ? <Brands canConfigure={can('organizacion:configurar')} canPublish={can('certificados:gestionar')} />
          : current === 'settings' ? <Settings />
          : current === 'users' ? <Users canManage={can('usuarios:gestionar')} canAssign={can('roles:asignar')} />
          : <Notices />}
      </main>
    </div>
    {menuOpen && <button className="menu-scrim" aria-label="Cerrar menú" onClick={() => setMenuOpen(false)} />}
  </div></ContextoTematica.Provider>;
}
