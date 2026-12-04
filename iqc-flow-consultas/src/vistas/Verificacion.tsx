import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ErrorConsulta, porTitular, verificar } from '../api/consultas';
import type { Resultado, Titular } from '../api/tipos';
import { Toast, type MensajeToast } from '../componentes/avisos/Toast';
import { HojaCargando } from '../componentes/certificado/Hoja';
import { ListaCertificados } from '../componentes/certificado/ListaCertificados';
import { HojaEmpresarial, HojaPersonal } from '../componentes/certificado/Resultados';
import { Banda } from '../componentes/estructura/Banda';
import { FormularioVerificacion } from '../componentes/FormularioVerificacion';
import { MARCA } from '../config/portal';

const aMensaje = (e: unknown): MensajeToast => e instanceof ErrorConsulta
  ? { titulo: e.titulo, detalle: e.detalle }
  : { titulo: 'No pudimos consultar el registro', detalle: 'Intenta de nuevo en unos minutos.' };

/** Un certificado verificado con su código, como titular con un solo certificado (así se abre su hoja) */
function deResultado(r: Resultado): Titular {
  const e = r.empresarial, p = r.personal;
  return { tipo: e ? 'EMPRESA' : 'PERSONA', nombre: e?.titular ?? p?.nombres ?? '', documento: e?.documento ?? p?.documento ?? '',
    empresariales: e ? [e] : [], personales: p ? [p] : [] };
}

/**
 * Portada (`/`): documento del titular y, opcional, código del certificado. Flujo:
 * - mientras consulta, la portada no cambia (el botón dice «Buscando…»);
 * - con código se abre ese certificado (como antes); solo con el documento,
 * - si el titular tiene certificados, la cabecera se compacta y aparece la lista (vigentes primero); con uno solo, su hoja;
 * - al elegir uno de la lista se ve su hoja oficial, con «Volver a los certificados»;
 * - si falla, vuelve o se queda en la portada y aparece el toast con el motivo.
 */
export function Verificacion() {
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState<MensajeToast | null>(null);
  const [titular, setTitular] = useState<{ t: Titular; en: Date } | null>(null);
  const [elegido, setElegido] = useState<string | null>(null);
  const [compacta, setCompacta] = useState(false);
  const zona = useRef<HTMLElement>(null);

  // En el celular el resultado queda bajo el formulario: se lleva a la vista (también al abrir o cerrar una hoja)
  useEffect(() => {
    const el = zona.current;
    if (titular && el && Math.abs(el.getBoundingClientRect().top) > window.innerHeight * 0.55) {
      el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
  }, [titular, elegido]);

  const cerrarAviso = useCallback(() => setAviso(null), []);

  async function buscar(documento: string, codigo: string) {
    setCargando(true); setAviso(null); setElegido(null);
    try {
      const t = codigo ? deResultado(await verificar(documento, codigo)) : await porTitular(documento);
      setTitular({ t, en: new Date() });
      const todos = [...t.empresariales, ...t.personales];
      if (todos.length === 1) setElegido(todos[0].id);
      setCompacta(true);
    } catch (e) {
      setTitular(null); setCompacta(false); setAviso(aMensaje(e));
    } finally {
      setCargando(false);
    }
  }

  const t = titular?.t;
  const empresarial = t?.empresariales.find(c => c.id === elegido), personal = t?.personales.find(c => c.id === elegido);
  const varios = !!t && t.empresariales.length + t.personales.length > 1;

  return <>
    <Banda modo={compacta ? 'compacta' : 'inicio'} titulo="Validación de certificados"
      texto={`Comprueba si los certificados de sistema de gestión o personales emitidos por ${MARCA.nombre} son auténticos y están vigentes.`}>
      <FormularioVerificacion cargando={cargando} alEnviar={buscar} />
    </Banda>
    <Toast mensaje={aviso} cerrar={cerrarAviso} />
    {compacta && (cargando || t) && <main className="contenido" aria-live="polite" ref={zona}>
      {cargando ? <HojaCargando />
        : t && (empresarial || personal) ? <>
          {varios && <button type="button" className="volver" onClick={() => setElegido(null)}>
            <ArrowLeft size={18} aria-hidden /> Volver a los certificados de {t.nombre}</button>}
          {empresarial ? <HojaEmpresarial c={empresarial} consultadoEn={titular!.en} /> : <HojaPersonal c={personal!} consultadoEn={titular!.en} />}
        </>
        : t && <ListaCertificados titular={t} alElegir={setElegido} />}
    </main>}
  </>;
}
