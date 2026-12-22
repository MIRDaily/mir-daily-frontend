'use client'

/* El mapa y su lista. La escena (escena.ts) mueve las burbujas; aquí están los datos, los textos y lo accesible. */
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import {
  EN_PERIODO, cuantas, decimal, entero, fecha, frecuencia, loQueCae, ordena, porGanar, porcentaje, recorta,
  type ItemMapa, type Orden, type Periodo, type QueSi,
} from './calculo'
import { EscenaMapa, type AvisosEscena } from './escena'
import { colorDe, rgba } from './motor'
import { Icono, Segmentado, letraDe } from './piezas'
import { textoGana } from './Resumen'

export type Vista = 'mapa' | 'lista'
const VISTAS = [{ valor: 'mapa', texto: 'Mapa' }, { valor: 'lista', texto: 'Lista' }] as const
const ORDENES: { valor: Orden; texto: string }[] = [
  { valor: 'ganar', texto: 'Más por ganar' },
  { valor: 'aciertos', texto: 'Más aciertos' },
  { valor: 'cae', texto: 'Las que más caen' },
  { valor: 'hechas', texto: 'Más practicadas' },
]

type Medidas = { w: number; h: number; rem: number; estrecho: boolean }

/** Cuántas filas caben, en una o dos columnas, y dónde aterriza la burbuja de cada una. */
function sitiosDeLista(items: ItemMapa[], { w, h, rem, estrecho }: Medidas, todas: boolean) {
  const columnas = w >= 700 ? 2 : 1
  const arriba = w < 700 ? 106 : 69
  const minimo = rem * 2.5
  const caben = Math.max(4, Math.floor((h - arriba - (todas ? 0 : 34)) / minimo))
  const n = todas ? items.length : Math.min(items.length, caben * columnas)
  const filas = Math.ceil(n / columnas)
  const alto = Math.min(Math.max((h - arriba - 26) / filas, minimo), minimo * 1.24)
  const lado = estrecho ? 0.75 * rem : 1.25 * rem
  const hueco = w >= 700 ? (window.innerWidth <= 1180 ? rem : 2.25 * rem) : 0
  const ancho = (w - lado * 2 - hueco * (columnas - 1)) / columnas
  const sitios = new Map(items.slice(0, n).map((it, i) => [it.clave, { x: lado + Math.floor(i / filas) * (ancho + hueco) + 20, y: arriba + (i % filas) * alto + alto / 2 }]))
  return { columnas, filas, alto, arriba, n, sitios, altoEntera: arriba + Math.ceil(items.length / columnas) * minimo + 10 }
}

type Props = {
  items: ItemMapa[]
  /** Asignatura abierta, o null. */
  grupo: number | null
  nombre: string
  tema: number | null
  periodo: Periodo
  hoy: string
  vista: Vista
  corte: number | null
  /** Preguntas de la burbuja más grande al final del recorrido. */
  maximo: number
  quesi: QueSi | null
  foco: string | null
  /** Para señalar una burbuja desde fuera (los 200 puntos del examen). */
  mandoRef: RefObject<((clave: string | null) => void) | null>
  alFoco: (clave: string | null) => void
  alElegir: (clave: string) => void
  alQueSi: (q: QueSi | null) => void
  alVolver: () => void
  alVista: (v: Vista) => void
}

export const MapaAsignaturas = memo(function MapaAsignaturas({ items, grupo, nombre, tema, periodo, hoy, vista, corte, maximo, quesi, foco, mandoRef, alFoco, alElegir, alQueSi, alVolver, alVista }: Props) {
  const caja = useRef<HTMLDivElement>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const cielo = useRef<HTMLDivElement>(null)
  const globo = useRef<HTMLDivElement>(null)
  const volver = useRef<HTMLButtonElement>(null)
  const escena = useRef<EscenaMapa | null>(null)
  const avisos = useRef<Omit<AvisosEscena, 'situa'>>({ enfoca: alFoco, elige: alElegir, arrastra: () => {} })
  /** Se ha entrado o salido con el teclado: el foco tiene que ir a algún sitio que siga existiendo. */
  const conTeclado = useRef(false)

  const [medidas, setMedidas] = useState<Medidas | null>(null)
  const [orden, setOrden] = useState<Orden>('ganar')
  // «Ver los 46 temas» vale para lo que se está mirando: al cambiar de asignatura o de vista, se pliega.
  const sitio = `${grupo}|${vista}`
  const [desplegado, setDesplegado] = useState<string | null>(null)
  const todas = desplegado === sitio

  const enLista = vista === 'lista'
  const ordenados = useMemo(() => ordena(items, orden), [items, orden])
  const lista = useMemo(() => (enLista && medidas ? sitiosDeLista(ordenados, medidas, todas) : null), [enLista, medidas, ordenados, todas])

  useEffect(() => {
    avisos.current = {
      enfoca: alFoco,
      elige: alElegir,
      arrastra: (clave, valor) => alQueSi(valor === null ? null : { clave, valor }),
    }
  })

  useEffect(() => {
    const el = caja.current
    if (!el || !lienzo.current || !cielo.current) return
    const letra = letraDe(el)
    const e = new EscenaMapa(lienzo.current, cielo.current, letra, {
      enfoca: (k) => avisos.current.enfoca(k),
      elige: (k) => avisos.current.elige(k),
      arrastra: (k, v) => avisos.current.arrastra(k, v),
      situa: (x, y, r) => situaGlobo(globo.current, el, x, y, r),
    })
    escena.current = e
    mandoRef.current = (k) => e.enfoca(k)
    let vivo = true
    const ob = new ResizeObserver(() => {
      setMedidas({ w: el.clientWidth, h: el.clientHeight, rem: parseFloat(getComputedStyle(document.documentElement).fontSize), estrecho: window.innerWidth < 768 })
    })
    // Los nombres se colocan midiendo su ancho: hay que esperar a la letra de verdad, pero no eternamente.
    const letras = Promise.all([400, 500, 600, 700].map((peso) => document.fonts.load(`${peso} 12px ${letra}`)))
    void Promise.race([letras, new Promise((r) => setTimeout(r, 1200))]).catch(() => {}).then(() => { if (vivo) ob.observe(el) })
    // Las estrellas titilan solo mientras se ven.
    const lejos = new IntersectionObserver(([x]) => el.classList.toggle('pm-lejos', !x.isIntersecting))
    lejos.observe(el)
    return () => {
      vivo = false
      ob.disconnect()
      lejos.disconnect()
      e.destruye()
      escena.current = null
      mandoRef.current = null
    }
  }, [mandoRef])

  useEffect(() => {
    const e = escena.current
    if (!e || !medidas) return
    e.mide(medidas.w, medidas.h)
    e.pon({ items, grupo, lista: lista?.sitios ?? null, recorrido: corte !== null ? { maximo } : null, tema: tema !== null ? `t${tema}` : null, quesi })
  }, [medidas, items, grupo, lista, corte, maximo, tema, quesi])

  // El globo se acaba de pintar con otro texto: puede medir distinto.
  useLayoutEffect(() => escena.current?.resitua(), [foco, quesi])

  useEffect(() => {
    if (!conTeclado.current) return
    conTeclado.current = false
    if (grupo !== null) volver.current?.focus()
    else caja.current?.focus({ preventScroll: true })
  }, [grupo])

  const senalado = foco !== null && !enLista ? items.find((it) => it.clave === foco) : undefined
  return (
    <div
      ref={caja}
      tabIndex={-1}
      className={`pm-mapa ${enLista ? 'pm-en-lista' : ''}`}
      style={todas && lista ? { height: lista.altoEntera } : undefined}
    >
      <div ref={cielo} className="pm-cielo" aria-hidden="true">
        <div className="pm-noche"><i className="pm-estrellas pm-estrellas-1" /><i className="pm-estrellas pm-estrellas-2" /></div>
        <div className="pm-dia" />
      </div>
      <div className={`pm-mes ${corte !== null && !enLista ? 'pm-ve' : ''}`} aria-hidden="true">
        {fecha(hoy, corte ?? 0, { month: 'long' })}
      </div>
      <canvas ref={lienzo} className="pm-lienzo" aria-hidden="true" />

      <div className="pm-mapa-cab">
        {grupo !== null && (
          <button ref={volver} type="button" className="pm-volver" onClick={(e) => { conTeclado.current = e.detail === 0; alVolver() }}>
            <Icono>arrow_back</Icono>Todas
          </button>
        )}
        <h2>{nombre || 'Tus asignaturas'}</h2>
        {enLista && (
          <label className="pm-orden">
            <span className="sr-only">Ordenar por</span>
            <select value={orden} onChange={(e) => setOrden(e.target.value as Orden)}>
              {ORDENES.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
            </select>
            <Icono>expand_more</Icono>
          </label>
        )}
        <Segmentado nombre="Cómo verlo" opciones={VISTAS} valor={vista} alCambiar={alVista} />
      </div>
      <span className="pm-eje pm-eje-y" aria-hidden="true"><Icono>arrow_upward</Icono>Aciertas más</span>
      <span className="pm-eje pm-eje-x" aria-hidden="true">Cae más en el MIR<Icono>arrow_forward</Icono></span>

      {lista && (
        <div
          className={`pm-lista ${grupo !== null ? 'pm-de-temas' : ''}`}
          style={{ top: lista.arriba, gridTemplateColumns: `repeat(${lista.columnas},minmax(0,1fr))`, gridTemplateRows: `repeat(${lista.filas},${lista.alto}px)` }}
        >
          {ordenados.slice(0, lista.n).map((it, i) => (
            <button
              key={it.clave}
              type="button"
              className="pm-fila"
              style={{ '--n': i } as React.CSSProperties}
              aria-pressed={it.esTema ? it.id === tema : undefined}
              onClick={(e) => { conTeclado.current = e.detail === 0 && !it.esTema; alElegir(it.clave) }}
            >
              <span />
              <span className="pm-fila-n" title={it.nombre}>{it.corto}</span>
              <span className="pm-fila-b" aria-hidden="true"><i style={{ background: rgba(colorDe(it.acierto ?? 0)), transform: `scaleX(${(it.acierto ?? 0) / 100})` }} /></span>
              <span className="pm-fila-p">{it.acierto === null ? '—' : porcentaje(it.acierto)}</span>
              <span className="pm-fila-d">{datoDeFila(it, orden)}</span>
            </button>
          ))}
          {lista.n < ordenados.length && (
            <button type="button" className="pm-mas-filas" onClick={() => setDesplegado(sitio)}>
              Ver {grupo !== null ? `los ${ordenados.length} temas` : `las ${ordenados.length} asignaturas`}
            </button>
          )}
        </div>
      )}

      {senalado && (
        <div ref={globo} className="pm-globo" aria-hidden="true">
          <Globo it={senalado} periodo={periodo} quesi={quesi?.clave === senalado.clave ? quesi.valor : null} />
        </div>
      )}

      {/* El lienzo no se puede recorrer con el teclado ni leer: cada burbuja tiene aquí su botón. */}
      {!enLista && (
        <div className="sr-only">
          {items.map((it) => (
            <button
              key={it.clave}
              type="button"
              aria-pressed={it.esTema ? it.id === tema : undefined}
              onFocus={() => escena.current?.enfoca(it.clave)}
              onBlur={() => escena.current?.enfoca(null)}
              onClick={() => { conTeclado.current = !it.esTema; alElegir(it.clave) }}
            >
              {it.nombre}: {it.acierto === null ? 'sin preguntas' : `${porcentaje(it.acierto)} de aciertos, ${cuantas(it.suma.n, 'pregunta', 'preguntas')}`}. {loQueCae(it)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
})

function datoDeFila(it: ItemMapa, orden: Orden) {
  if (it.acierto === null) return 'sin hacer'
  if (orden === 'ganar') return `${decimal(porGanar(it))} por ganar`
  if (orden === 'cae') return it.esTema ? frecuencia(it.peso) : `${Math.round(it.peso)} por MIR`
  if (orden === 'hechas') return cuantas(it.suma.n, 'hecha', 'hechas')
  const d = it.antes === null ? 0 : Math.round(it.acierto) - Math.round(it.antes)
  return d === 0 ? 'igual' : `${d > 0 ? '+' : '−'}${Math.abs(d)} ${Math.abs(d) === 1 ? 'punto' : 'puntos'}`
}

function Globo({ it, periodo, quesi }: { it: ItemMapa; periodo: Periodo; quesi: number | null }) {
  if (quesi !== null) {
    return (
      <>
        <strong>¿Y si fuera un {porcentaje(quesi)}?</strong>
        <span><b>{textoGana(it.peso, it.suma, quesi)}</b></span>
      </>
    )
  }
  const d = it.acierto === null || it.antes === null ? 0 : Math.round(it.acierto) - Math.round(it.antes)
  return (
    <>
      <strong>{recorta(it.nombre, 90)}</strong>
      {it.acierto === null ? (
        <span>Sin preguntas {EN_PERIODO[periodo]}</span>
      ) : (
        <>
          <span><b>{porcentaje(it.acierto)}</b> de aciertos{d !== 0 && `, ${Math.abs(d)} ${d > 0 ? 'más' : 'menos'} que antes`}</span>
          <span><b>{entero(it.suma.n)}</b> {it.suma.n === 1 ? 'pregunta hecha' : 'preguntas hechas'}{it.suma.n < 10 && ': pocas, es orientativo'}</span>
        </>
      )}
      <span>{it.esTema ? loQueCae(it) : `Trae ${loQueCae(it)}`}</span>
    </>
  )
}

/** Al lado de la burbuja, sin salirse del mapa ni taparla. */
function situaGlobo(globo: HTMLElement | null, caja: HTMLElement, x: number, y: number, r: number) {
  if (!globo) return
  const [w, h, W, H] = [globo.offsetWidth, globo.offsetHeight, caja.clientWidth, caja.clientHeight]
  const lejos = r + 14
  let gx = x + lejos
  if (gx + w > W - 8) gx = x - lejos - w
  if (gx < 8) gx = Math.min(Math.max(x - w / 2, 8), W - w - 8)
  let gy = Math.min(Math.max(y - h / 2, 58), H - h - 8)
  if (gx + w > x - r && gx < x + r) gy = y - r - h - 12 > 50 ? y - r - h - 12 : y + r + 12
  globo.style.transform = `translate(${Math.round(gx)}px,${Math.round(gy)}px)`
}
