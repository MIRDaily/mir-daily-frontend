'use client'

/* La columna de la izquierda: lo que dicen los datos de lo que se está mirando (todo, una asignatura o un tema). */
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import {
  EN_PERIODO, acierto, comparacion, decimal, entero, evolucion, fecha, gana, loQueCae, porcentaje, recorta, tramos, trozos,
  type Cubo, type Examen as DatosExamen, type Modo, type Periodo, type PuntoEvolucion, type QueSi, type Suma,
} from './calculo'
import { anima, limita, mezcla, sinMovimiento } from './motor'
import { Cambia, Icono, Rueda, useAncho } from './piezas'

const CUANDO: Record<Periodo, string> = { '7d': 'Esta semana', '30d': 'Este mes', all: 'Desde que empezaste' }
const SOLO = ['solo en el Daily', 'solo en simulacros', 'solo en mazos'] as const
const FLECHA = { sube: 'arrow_upward', baja: 'arrow_downward', igual: 'drag_handle' } as const

type Mirada = { cubo: Cubo; periodo: Periodo; modo: Modo; asig: number | null; tema: number | null; corte: number | null }

export const nombreDe = ({ cubo, asig, tema }: Pick<Mirada, 'cubo' | 'asig' | 'tema'>) =>
  tema !== null ? (cubo.temas.get(tema)?.nombre ?? '') : asig !== null ? (cubo.asignaturas.get(asig)?.corto ?? '') : ''

export const Titular = memo(function Titular(p: Mirada) {
  const { cubo, periodo, modo, asig, tema, corte } = p
  const { ahora, antes } = tramos(periodo, corte)
  const s = cubo.total(ahora, { modo, asig, tema })
  const c = comparacion(s, cubo.total(antes, { modo, asig, tema }), periodo)
  const v = acierto(s)
  const nombre = nombreDe(p)

  if (cubo.datos.filas.length === 0) {
    return (
      <div className="pm-dice">
        <h1 className="pm-titular">
          <span className="pm-de">Todavía no hay respuestas</span>
          <span className="pm-cuanto">Así se reparte el MIR</span>
        </h1>
      </div>
    )
  }

  const cuando = corte !== null ? `Hasta el ${fecha(cubo.datos.hoy, corte, { day: 'numeric', month: 'long' })}` : CUANDO[periodo]
  const de = [cuando, nombre && `en ${recorta(nombre, 52)}`, modo !== 'all' && SOLO[modo], v !== null && 'aciertas'].filter(Boolean).join(', ')
  return (
    <div className="pm-dice">
      <h1 className="pm-titular">
        <span className="pm-de"><Cambia quieto={corte !== null}>{de}</Cambia></span>{' '}
        <span className="pm-cuanto">
          {v === null ? <Cambia>Sin datos</Cambia> : <><Cambia>{String(Math.round(v / 10))}</Cambia>&nbsp;de cada 10</>}
        </span>
      </h1>
      <p className={`pm-delta ${corte === null && c.tipo === 'sube' ? 'pm-sube' : corte === null && c.tipo === 'baja' ? 'pm-baja' : ''}`}>
        {corte !== null && v !== null ? (
          <span><b>{porcentaje(v)}</b> de aciertos</span>
        ) : (
          <>
            {(c.tipo === 'sube' || c.tipo === 'baja' || c.tipo === 'igual') && <Icono>{FLECHA[c.tipo]}</Icono>}
            <span>{c.exacto && <><b>{c.exacto}</b>{c.tipo === 'sin-comparar' ? '. ' : ', '}</>}{c.texto}</span>
          </>
        )}
      </p>
      <Reparto suma={s} />
    </div>
  )
})

function Reparto({ suma: { ok, mal, bl, n } }: { suma: Suma }) {
  return (
    <>
      <div className="pm-reparto" aria-hidden="true">
        <i className="pm-ok" style={{ flexGrow: n ? ok / n : 0 }} hidden={ok === 0} />
        <i className="pm-mal" style={{ flexGrow: n ? mal / n : 0 }} hidden={mal === 0} />
        <i className="pm-bl" style={{ flexGrow: n ? bl / n : 1 }} hidden={bl === 0 && n > 0} />
      </div>
      <ul className="pm-cuentas">
        <li><Rueda valor={ok} formato={entero} /> {ok === 1 ? 'acierto' : 'aciertos'}</li>
        <li><Rueda valor={mal} formato={entero} /> {mal === 1 ? 'fallo' : 'fallos'}</li>
        {bl > 0 && <li><Rueda valor={bl} formato={entero} /> en blanco</li>}
      </ul>
    </>
  )
}

/* ── Evolución ──
   Por dentro son siempre 48 puntos, para que la línea de un periodo se convierta en la del siguiente. */
const PUNTOS = 48
const TITULO_EVO: Record<Periodo, string> = { '7d': 'Día a día', '30d': 'De cinco en cinco días', all: 'Mes a mes' }
const ALTO = 98

function curva(puntos: PuntoEvolucion[], x: (u: number) => number, y: (v: number) => number) {
  const valorEn = (u: number) => {
    for (let i = 1; i < puntos.length; i++) {
      const a = puntos[i - 1]
      const b = puntos[i]
      if (b.u < u) continue
      const q = limita((u - a.u) / (b.u - a.u), 0, 1)
      return mezcla(a.valor, b.valor, q * q * (3 - 2 * q))
    }
    return puntos[puntos.length - 1].valor
  }
  const [u0, u1] = [puntos[0].u, puntos[puntos.length - 1].u]
  return Array.from({ length: PUNTOS }, (_, i): [number, number] => {
    const u = mezcla(u0, u1, i / (PUNTOS - 1))
    return [x(u), y(valorEn(u))]
  })
}

export const Evolucion = memo(function Evolucion({ cubo, periodo, modo, asig, tema, corte }: Mirada) {
  const puntos = useMemo(() => evolucion(cubo, periodo, { modo, asig, tema }), [cubo, periodo, modo, asig, tema])
  const [mirado, setMirado] = useState<number | null>(null)
  const linea = useRef<SVGPathElement>(null)
  const area = useRef<SVGPathElement>(null)
  const anterior = useRef<[number, number][] | null>(null)
  const caja = useRef<HTMLElement>(null)
  const ancho = useAncho(caja) || 328

  const { hoy, inicio } = cubo.datos
  const valores = puntos.map((p) => p.valor)
  const min = Math.max(0, Math.min(...valores) - 6)
  const max = Math.min(100, Math.max(...valores) + 6)
  const x = (u: number) => 6 + u * (ancho - 12)
  const y = (v: number) => 20 + ((max - v) / (max - min || 1)) * (ALTO - 46)

  useEffect(() => {
    if (puntos.length < 2 || !linea.current || !area.current) {
      anterior.current = null
      return
    }
    const meta = curva(puntos, x, y)
    const de = anterior.current ?? meta.map(([a]): [number, number] => [a, ALTO - 26])
    anterior.current = meta
    const pon = (q: number) => {
      const d = 'M' + meta.map(([a, b], i) => `${a.toFixed(1)} ${mezcla(de[i][1], b, q).toFixed(1)}`).join('L')
      linea.current?.setAttribute('d', d)
      area.current?.setAttribute('d', `${d}L${meta[PUNTOS - 1][0]} ${ALTO - 20}L${meta[0][0]} ${ALTO - 20}Z`)
    }
    if (sinMovimiento()) return pon(1)
    let q = 0
    pon(0)
    return anima((dt) => {
      q = Math.min(1, q + dt / 0.6)
      pon(1 - (1 - q) ** 3)
      return q < 1
    })
    // x e y salen de `puntos` y del ancho.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puntos, ancho])

  const rotulo = (p: PuntoEvolucion) =>
    fecha(hoy, p.desde, periodo === '7d' ? { weekday: 'short' } : periodo === '30d' ? { day: 'numeric', month: 'short' } : { month: 'short' })

  if (puntos.length < 2) {
    return (
      <figure ref={caja} className="pm-evo">
        <figcaption>{TITULO_EVO[periodo]}</figcaption>
        <p>Hacen falta más preguntas para ver la evolución.</p>
      </figure>
    )
  }
  // En el recorrido, la línea solo llega hasta donde se va.
  const visibles = corte === null ? puntos : puntos.filter((p) => p.hasta >= corte - 2)
  const ultimo = visibles[visibles.length - 1] ?? puntos[0]
  const nota = mirado !== null ? (puntos[mirado] ?? ultimo) : ultimo
  const fin = puntos[puntos.length - 1]
  // Cada punto resume su trozo, así que la línea llega a él cuando el trozo se acaba.
  const n = trozos(periodo, inicio).length
  const hasta = corte === null ? ancho : limita(x(((1 - corte / (inicio || 1)) * n - 1) / (n - 1)) + 2, 0, ancho)
  return (
    <figure ref={caja} className="pm-evo">
      <figcaption>{TITULO_EVO[periodo]}</figcaption>
      <svg
        viewBox={`0 0 ${ancho} ${ALTO}`}
        role="img"
        aria-label={`Porcentaje de aciertos. ${puntos.map((p) => `${rotulo(p)}: ${porcentaje(p.valor)}`).join('; ')}`}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          const u = ((e.clientX - b.left) / b.width) * ancho
          let m = 0
          puntos.forEach((p, i) => { if (Math.abs(x(p.u) - u) < Math.abs(x(puntos[m].u) - u)) m = i })
          setMirado(m)
        }}
        onPointerLeave={() => setMirado(null)}
      >
        <defs>
          <linearGradient id="pm-evo-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2c3e50" stopOpacity=".14" />
            <stop offset="1" stopColor="#2c3e50" stopOpacity="0" />
          </linearGradient>
          <clipPath id="pm-evo-hasta"><rect width={hasta} height={ALTO} /></clipPath>
        </defs>
        <g clipPath="url(#pm-evo-hasta)">
          <path ref={area} fill="url(#pm-evo-area)" />
          <path ref={linea} fill="none" stroke="#2c3e50" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
        </g>
        {puntos.map((p) => (
          <circle key={p.desde} cx={x(p.u)} cy={y(p.valor)} r={p === ultimo ? 5 : 3} fill={p === ultimo ? '#2c3e50' : '#FAF7F4'} stroke="#2c3e50" strokeWidth="2" opacity={visibles.includes(p) ? 1 : 0} />
        ))}
        <text x="2" y={ALTO - 4}>{rotulo(puntos[0])}</text>
        <text x={ancho - 2} y={ALTO - 4} textAnchor="end">{fin.hasta === 0 ? 'hoy' : rotulo(fin)}</text>
        <text className="pm-evo-nota" textAnchor="middle" x={limita(x(nota.u), mirado !== null ? 46 : 16, ancho - (mirado !== null ? 48 : 18))} y={Math.max(11, y(nota.valor) - 11)}>
          {mirado !== null ? `${rotulo(nota)}: ` : ''}{porcentaje(nota.valor)}
        </text>
      </svg>
    </figure>
  )
})

/* ── Un MIR de 200: cada punto es una pregunta del examen, siempre en el mismo sitio ── */
export const Examen = memo(function Examen({ examen, cupos, cubo, periodo, asig, tema, foco, vivo, alSenalar, alAbrir, children }: {
  examen: DatosExamen
  cupos: { id: number; n: number }[]
  cubo: Cubo
  periodo: Periodo
  asig: number | null
  tema: number | null
  /** Asignatura señalada en el mapa. */
  foco: number | null
  /** Mientras se arrastra, sin cascada: el cambio tiene que seguir a la mano. */
  vivo: boolean
  alSenalar: (asig: number | null) => void
  alAbrir: (asig: number) => void
  children?: React.ReactNode
}) {
  const duenos = useMemo(() => cupos.flatMap((c) => Array.from({ length: c.n }, () => c.id)), [cupos])
  const resaltada = foco ?? asig
  const suya = asig !== null ? examen.porAsignatura.get(asig) : undefined
  const nueva = cubo.datos.filas.length === 0
  const asigDe = (e: React.SyntheticEvent) => Number((e.target as HTMLElement).dataset.a) || null

  let titulo = 'Un MIR de 200 con tus aciertos'
  if (nueva) titulo = `200 preguntas, ${cubo.datos.asignaturas.length} asignaturas`
  else if (asig !== null && suya) titulo = `${cubo.asignaturas.get(asig)?.corto} trae ${suya.n} de las 200`

  return (
    <div className="pm-examen">
      <h2>{titulo}</h2>
      <div
        className={`pm-200 ${resaltada !== null ? 'pm-foco' : ''} ${vivo ? 'pm-vivo' : ''}`}
        aria-hidden="true"
        onPointerOver={(e) => { if (e.pointerType === 'mouse' && asig === null) alSenalar(asigDe(e)) }}
        onPointerLeave={() => { if (asig === null) alSenalar(null) }}
        onClick={(e) => { const a = asigDe(e); if (a) alAbrir(a) }}
      >
        {duenos.map((d, i) => (
          <i key={i} data-a={d} className={`pm-c-${examen.casillas[i]} ${d === resaltada ? 'pm-f' : ''}`} style={{ '--n': i } as React.CSSProperties} />
        ))}
      </div>
      <p className="pm-examen-dice">
        {nueva ? (
          'Cada círculo es una pregunta de un MIR normal. Se irán coloreando con lo que respondas.'
        ) : asig !== null && suya ? (
          tema !== null ? `${loQueCae({ peso: cubo.temas.get(tema)?.peso ?? 0, esTema: true })}.`
            : suya.hay ? <>Con tus aciertos, <b>{suya.bien} bien</b> y {suya.n - suya.bien} sin acertar.</>
              : `Sin preguntas ${EN_PERIODO[periodo]}.`
        ) : (
          <>
            <b>{entero(examen.bien)} bien</b>, {entero(examen.mal)} mal{examen.blanco >= 0.5 && ` y ${entero(examen.blanco)} en blanco`}: <b>{entero(examen.netas)} netas</b>.{' '}
            {examen.sinDatos > 0 ? `Falta${examen.sinDatos === 1 ? ' una asignatura' : `n ${examen.sinDatos} asignaturas`} sin preguntas.` : 'No es un pronóstico, es tu porcentaje llevado a un examen.'}
          </>
        )}
      </p>
      {children}
    </div>
  )
})

/** Lo que vale mejorar algo, en una frase. */
export function textoGana(peso: number, suma: Suma, nuevo: number) {
  const { aciertos, netas } = gana(peso, suma, nuevo)
  if (Math.abs(aciertos) < 0.05) return 'Igual que ahora'
  return `${decimal(Math.abs(aciertos))} aciertos ${aciertos > 0 ? 'más' : 'menos'} por MIR: ${decimal(Math.abs(netas))} netas`
}

const VUELVE_MS = 2600

/** ¿Y si…? sin ratón: lo mismo que arrastrar la burbuja, con teclado o con el dedo. Al soltar vuelve solo. */
export function QueSiDeslizador({ clave, peso, suma, quesi, alCambiar }: { clave: string; peso: number; suma: Suma; quesi: QueSi | null; alCambiar: (q: QueSi | null) => void }) {
  const real = acierto(suma) ?? 0
  const valor = quesi?.clave === clave ? quesi.valor : real
  const vuelta = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(vuelta.current), [])
  const suelta = () => {
    window.clearTimeout(vuelta.current)
    vuelta.current = window.setTimeout(() => alCambiar(null), VUELVE_MS)
  }
  return (
    <div className="pm-quesi">
      <label htmlFor="pm-quesi">¿Y si acertaras el <b>{porcentaje(valor)}</b>?</label>
      <input
        id="pm-quesi"
        type="range"
        min={0}
        max={100}
        step={1}
        value={Math.round(valor)}
        aria-valuetext={`${porcentaje(valor)}. ${textoGana(peso, suma, valor)}`}
        style={{ '--p': `${valor}%` } as React.CSSProperties}
        onChange={(e) => { window.clearTimeout(vuelta.current); alCambiar({ clave, valor: Number(e.target.value) }) }}
        onPointerUp={suelta}
        onKeyUp={suelta}
        onBlur={suelta}
      />
      <p>{Math.round(valor) !== Math.round(real) ? <b>{textoGana(peso, suma, valor)}</b> : `Ahora aciertas el ${porcentaje(real)}. Mueve el punto.`}</p>
    </div>
  )
}
