'use client'

/* ════════════════════════════════════════════════════════════════════════
   Panel con mapa: la variante de /panel que se enciende en Ajustes ›
   «Pantallas en prueba». El de siempre está en ../PanelDeSiempre.tsx.

   Todo llega en una respuesta (GET /api/panel) y las cuentas se hacen aquí
   (calculo.ts), así que filtrar, comparar o reproducir el recorrido no
   espera al servidor. Un solo filtro manda en toda la página.

   Como en el Panel de siempre, aquí solo hay estadísticas: ni avisos ni
   llamadas a estudiar, que van en Studio.
═══════════════════════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { MotionConfig } from 'framer-motion'
import { useCargaRecordada, useEstadoRecordado, useScrollRecordado } from '@/hooks/useMemoriaDePestana'
import { fetchPanel, type DatosPanel } from '@/services/panelService'
import { TemasEscapan, TiraDaily, OrigenPreguntas } from './Bloques'
import { crearCubo, cuposDe200, examenDe200, fecha, itemsDelMapa, tramos, type Modo, type Periodo, type QueSi } from './calculo'
import { MapaAsignaturas, type Vista } from './MapaAsignaturas'
import { sinMovimiento } from './motor'
import { Icono, Segmentado, useAltoCabecera } from './piezas'
import { MIN_SEMANAS, Recorrido, semanasDe } from './Recorrido'
import { Evolucion, Examen, QueSiDeslizador, Titular, nombreDe } from './Resumen'
import './panelMapa.css'

const PERIODOS = [{ valor: '7d', texto: 'Semana' }, { valor: '30d', texto: 'Mes' }, { valor: 'all', texto: 'Global' }] as const
const MODOS: { valor: Modo; texto: string }[] = [{ valor: 'all', texto: 'Todo' }, { valor: 0, texto: 'Daily' }, { valor: 1, texto: 'Simulacros' }, { valor: 2, texto: 'Mazos' }]

export default function PanelMapa() {
  const { datos, error, recargar } = useCargaRecordada('panel:datos', fetchPanel)
  const raiz = useScrollRecordado('panel', !!datos)
  if (datos) return <Panel datos={datos} raiz={raiz} />
  if (error) return <Fallo error={error} reintentar={recargar} />
  return <Cargando raiz={raiz} />
}

function Cargando({ raiz }: { raiz: RefObject<HTMLElement | null> }) {
  return (
    <div className="pm" aria-busy="true">
      <div className="pm-filtros"><div className="pm-filtros-in" style={{ height: '2.6rem' }} /></div>
      <main ref={raiz} className="pm-main">
        <p className="sr-only" role="status">Cargando tus estadísticas…</p>
        <div className="pm-uno">
          <div className="pm-hueco" />
          <div className="pm-mapa pm-mapa-hueco"><div className="pm-noche" style={{ height: '100%' }} /></div>
        </div>
      </main>
    </div>
  )
}

function Fallo({ error, reintentar }: { error: unknown; reintentar: () => void }) {
  // Mientras se reintenta sigue el mismo error: cuando llegue otro (o los datos), el botón vuelve.
  const [pedido, setPedido] = useState<unknown>(null)
  const esperando = pedido === error
  return (
    <div className="pm">
      <main className="pm-fallo" role="alert">
        <Icono>cloud_off</Icono>
        <h1>No se han podido cargar tus datos</h1>
        <p>Tus respuestas están guardadas. Prueba otra vez en un momento.</p>
        <button type="button" disabled={esperando} onClick={() => { setPedido(error); reintentar() }}>{esperando ? 'Reintentando…' : 'Reintentar'}</button>
      </main>
    </div>
  )
}

function Panel({ datos, raiz }: { datos: DatosPanel; raiz: RefObject<HTMLElement | null> }) {
  const cubo = useMemo(() => crearCubo(datos), [datos])
  const cupos = useMemo(() => cuposDe200(datos.asignaturas), [datos])

  const [periodoElegido, setPeriodo] = useEstadoRecordado<Periodo>('panel:periodo', '30d')
  const [modo, setModo] = useEstadoRecordado<Modo>('panel:modo', 'all')
  const [asigGuardada, setAsig] = useEstadoRecordado<number | null>('panel:asig', null)
  const [temaGuardado, setTema] = useEstadoRecordado<number | null>('panel:tema', null)
  const [vista, setVista] = useEstadoRecordado<Vista>('panel:vista', 'mapa')
  // Lo guardado puede ser de un catálogo que ha cambiado.
  const asig = asigGuardada !== null && cubo.asignaturas.has(asigGuardada) ? asigGuardada : null
  const tema = temaGuardado !== null && cubo.temas.get(temaGuardado)?.asig === asig ? temaGuardado : null

  /** El recorrido: hasta qué día se mira (días hace), o null si no se está reproduciendo. */
  const [corte, setCorte] = useState<number | null>(null)
  const [corriendo, setCorriendo] = useState(false)
  const [quesi, setQuesi] = useState<QueSi | null>(null)
  const [foco, setFoco] = useState<string | null>(null)
  const senala = useRef<((clave: string | null) => void) | null>(null)
  const periodo: Periodo = corte !== null ? 'all' : periodoElegido

  const caja = useRef<HTMLDivElement>(null)
  useAltoCabecera(caja)
  const [pegado, setPegado] = useState(false)
  const [listo, setListo] = useState(false)
  useEffect(() => {
    const mira = () => setPegado(window.scrollY > 6)
    window.addEventListener('scroll', mira, { passive: true })
    // Las transiciones de los filtros, solo a partir del primer pintado: que nada entre volando.
    const id = window.setTimeout(() => setListo(true), 120)
    return () => {
      window.removeEventListener('scroll', mira)
      window.clearTimeout(id)
    }
  }, [])

  const paraRecorrido = useCallback(() => {
    setCorriendo(false)
    setCorte(null)
  }, [])
  const abre = useCallback((a: number, t: number | null = null) => {
    paraRecorrido()
    setQuesi(null)
    setAsig(a)
    setTema(t)
  }, [paraRecorrido, setAsig, setTema])
  const cierra = useCallback(() => {
    setQuesi(null)
    setAsig(null)
    setTema(null)
  }, [setAsig, setTema])
  const elige = useCallback((clave: string) => {
    const id = Number(clave.slice(1))
    if (clave[0] === 'a') return abre(id)
    paraRecorrido()
    setQuesi(null)
    setTema((t) => (t === id ? null : id))
  }, [abre, paraRecorrido, setTema])
  const alCorte = useCallback((c: number | null) => {
    setCorte(c)
    setQuesi(null)
    // Al llegar a hoy se queda en «Global», que es lo que se estaba viendo crecer.
    setPeriodo('all')
  }, [setPeriodo])
  const cambiaModo = useCallback((m: Modo) => {
    setQuesi(null)
    setModo(m)
  }, [setModo])
  const abreTema = useCallback((a: number, t: number) => {
    setVista('mapa')
    abre(a, t)
    window.scrollTo({ top: 0, behavior: sinMovimiento() ? 'auto' : 'smooth' })
  }, [abre, setVista])
  const senalaAsignatura = useCallback((a: number | null) => senala.current?.(a === null ? null : `a${a}`), [])

  useEffect(() => {
    if (asig === null) return
    const suelta = (e: KeyboardEvent) => {
      // Con un menú de la cabecera abierto, Escape es suyo.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[data-cabecera] [aria-expanded="true"]')) return
      if (tema !== null) {
        setQuesi(null)
        setTema(null)
      } else cierra()
    }
    document.addEventListener('keydown', suelta)
    return () => document.removeEventListener('keydown', suelta)
  }, [asig, tema, cierra, setTema])

  const items = useMemo(() => itemsDelMapa(cubo, { periodo, modo, asig, corte }), [cubo, periodo, modo, asig, corte])
  const maximo = useMemo(
    () => Math.max(1, ...itemsDelMapa(cubo, { periodo: 'all', modo, asig, corte: null }).map((i) => i.suma.n)),
    [cubo, modo, asig],
  )
  const examen = useMemo(() => examenDe200(cubo, cupos, { periodo, modo, corte, quesi }), [cubo, cupos, periodo, modo, corte, quesi])

  const mirada = { cubo, periodo, modo, asig, tema, corte }
  const nombre = nombreDe(mirada)
  const nueva = datos.filas.length === 0
  const elegido = tema !== null ? { clave: `t${tema}`, peso: cubo.temas.get(tema)!.peso } : asig !== null ? { clave: `a${asig}`, peso: cubo.asignaturas.get(asig)!.peso } : null
  const suma = elegido ? cubo.total(tramos(periodo).ahora, { modo, asig, tema }) : null
  const corta: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  const desde = periodo === 'all' ? datos.inicio : tramos(periodo).ahora.desde
  const fechas = `Del ${fecha(datos.hoy, desde, periodo === 'all' ? { ...corta, year: 'numeric' } : corta)} al ${fecha(datos.hoy, corte ?? 0, corta)}`

  return (
    <MotionConfig reducedMotion="user">
      <div ref={caja} className={`pm ${listo ? 'pm-listo' : ''} ${nueva ? 'pm-nueva' : ''}`}>
        <div className={`pm-filtros ${pegado ? 'pm-pegado' : ''}`}>
          <div className="pm-filtros-in">
            <Segmentado nombre="Periodo" opciones={PERIODOS} valor={periodo} alCambiar={(p: Periodo) => { paraRecorrido(); setQuesi(null); setPeriodo(p) }} />
            <Segmentado nombre="De dónde salen las preguntas" opciones={MODOS} valor={modo} alCambiar={cambiaModo} />
            {nombre && (
              <button type="button" className="pm-chip" aria-label={`Quitar ${nombre}`} onClick={cierra}><span>{nombre}</span><Icono>close</Icono></button>
            )}
            <span className="pm-fechas">{fechas}</span>
          </div>
        </div>

        <main ref={raiz} className="pm-main">
          <div className="pm-uno">
            <Titular {...mirada} />
            <MapaAsignaturas
              items={items}
              grupo={asig}
              nombre={asig !== null ? cubo.asignaturas.get(asig)!.corto : ''}
              tema={tema}
              periodo={periodo}
              hoy={datos.hoy}
              vista={vista}
              corte={corte}
              maximo={maximo}
              quesi={quesi}
              foco={foco}
              mandoRef={senala}
              alFoco={setFoco}
              alElegir={elige}
              alQueSi={setQuesi}
              alVolver={cierra}
              alVista={setVista}
            />
            {semanasDe(datos.inicio) >= MIN_SEMANAS && (
              <Recorrido hoy={datos.hoy} inicio={datos.inicio} corte={corte} corriendo={corriendo} enLista={vista === 'lista'} alCorte={alCorte} alCorrer={setCorriendo} />
            )}
            <div className="pm-mas">
              {!nueva && <Evolucion {...mirada} />}
              <Examen
                examen={examen}
                cupos={cupos}
                cubo={cubo}
                periodo={periodo}
                asig={asig}
                tema={tema}
                foco={foco?.[0] === 'a' ? Number(foco.slice(1)) : null}
                vivo={quesi !== null || corte !== null}
                alSenalar={senalaAsignatura}
                alAbrir={abre}
              >
                {elegido && suma && suma.n > 0 && corte === null && (
                  <QueSiDeslizador key={elegido.clave} clave={elegido.clave} peso={elegido.peso} suma={suma} quesi={quesi} alCambiar={setQuesi} />
                )}
              </Examen>
            </div>
          </div>
          <TiraDaily datos={datos} periodo={periodo} />
          {!nueva && <TemasEscapan cubo={cubo} periodo={periodo} modo={modo} asig={asig} alAbrir={abreTema} />}
          {!nueva && <OrigenPreguntas cubo={cubo} periodo={periodo} modo={modo} asig={asig} tema={tema} alModo={cambiaModo} />}
        </main>
      </div>
    </MotionConfig>
  )
}
