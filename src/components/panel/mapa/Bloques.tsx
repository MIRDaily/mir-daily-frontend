'use client'

/* Los tres bloques de debajo del mapa: el Daily día a día, los temas que se escapan y de dónde salen las preguntas. */
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import type { DatosPanel } from '@/services/panelService'
import {
  EN_PERIODO, acierto, cuantas, decimal, duracion, entero, fecha, frecuencia, minimoPorTema, porcentaje, recorta, temasQueEscapan, tramos,
  type Cubo, type Modo, type OrdenTemas, type Periodo,
} from './calculo'
import { Figuras, type Figura } from './figuras'
import { FALLO, GRIS, TINTA, VERDE, limita, type Color } from './motor'
import { Cambia, Icono, Rueda, Segmentado, flechas, letraDe, useAncho, useVisto } from './piezas'
import { nombreDe } from './Resumen'

/** Un lienzo de `Figuras` que vive lo que el componente. */
function useFiguras() {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const figuras = useRef<Figuras | null>(null)
  useEffect(() => {
    if (!lienzo.current) return
    const f = new Figuras(lienzo.current)
    figuras.current = f
    return () => {
      f.destruye()
      figuras.current = null
    }
  }, [])
  return { lienzo, figuras, ancho: useAncho(lienzo) }
}

/* ── Tu Daily, día a día ──────────────────────────────────────────────── */

type Medida = 'correct' | 'score' | 'avgTime'
const MEDIDAS: { medida: Medida; texto: string; formato: (v: number) => string }[] = [
  { medida: 'correct', texto: 'aciertos de media, sobre 5', formato: (v) => decimal(v) },
  { medida: 'score', texto: 'puntos de media, sobre 1.300', formato: entero },
  { medida: 'avgTime', texto: 'segundos por pregunta', formato: entero },
]
/** 210 preguntas en 4 h 30. */
const SEGUNDOS_MIR = 77
const APAGADO: Color = [226, 219, 212]

export const TiraDaily = memo(function TiraDaily({ datos, periodo }: { datos: DatosPanel; periodo: Periodo }) {
  const bloque = useRef<HTMLElement>(null)
  const visto = useVisto(bloque)
  const { lienzo, figuras, ancho } = useFiguras()
  const globo = useRef<HTMLDivElement>(null)
  const senalado = useRef(-1)
  const [medida, setMedida] = useState<Medida>('correct')
  const [mirado, setMirado] = useState<number | null>(null)

  const { hoy, dailys, accesos, racha, totalDailys } = datos
  const dias = useMemo(() => {
    const por = new Map(dailys.map((d) => [d.hace, d]))
    const n = periodo === '7d' ? 7 : 30
    // «Global» enseña los últimos 30 Dailys, caigan cuando caigan; los demás, los días del calendario.
    const cuales = periodo === 'all' && dailys.length >= 7 ? dailys.map((d) => d.hace) : Array.from({ length: n }, (_, i) => n - 1 - i)
    return cuales.map((hace) => ({ hace, daily: por.get(hace) }))
  }, [dailys, periodo])
  const hechos = useMemo(() => dias.flatMap((d) => (d.daily ? [d.daily] : [])), [dias])
  const media = (m: Medida) => (hechos.length ? hechos.reduce((s, d) => s + d[m], 0) / hechos.length : 0)
  const suMedia = media(medida)

  useEffect(() => {
    const f = figuras.current
    if (!visto || !f || !lienzo.current || ancho === 0) return
    const letra = letraDe(lienzo.current)
    f.mide()
    const { w, h } = f
    const base = h - 52
    const alto = base - 26
    const paso = w / dias.length
    const columna = Math.min(paso - (paso < 16 ? 3 : 7), 52)
    const tope = medida === 'score' ? 1300 : Math.max(90, ...hechos.map((d) => d.avgTime)) * 1.05
    const centro = (i: number) => i * paso + paso / 2
    const entradas = new Set(accesos)
    const estrenado = f.estrenado
    const figs: [string, Figura][] = []
    dias.forEach(({ hace, daily }, i) => {
      const espera = i * (estrenado ? 0.006 : 0.022)
      const x = centro(i) - columna / 2
      if (!daily) {
        figs.push([`${hace}v`, { x: centro(i) - 3.5, y: base - 9, w: 7, h: 7, r: 4, c: entradas.has(hace) ? GRIS : APAGADO, o: 1, espera }])
        return
      }
      for (let j = 0; j < 5; j++) {
        let fig: Figura
        if (medida === 'correct') {
          const casilla = (alto - 20) / 5
          fig = { x, y: base - (j + 1) * casilla - j * 5, w: columna, h: casilla, r: Math.min(8, columna / 3), c: j < daily.correct ? VERDE : FALLO, o: 1 }
        } else {
          // Las cinco casillas se apilan y forman la barra.
          const barra = limita(daily[medida] / tope, 0, 1) * alto
          fig = { x, y: base - (barra * (j + 1)) / 5 - 0.4, w: columna, h: barra / 5 + 0.8, r: j === 4 ? 4 : 0, tapa: j === 4, c: TINTA, o: 1 }
        }
        figs.push([`${hace}-${j}`, { ...fig, espera: espera + j * 0.02 }])
      }
    })
    f.pon(figs, {
      debajo: (c) => {
        const i = senalado.current
        if (i < 0 || i >= dias.length) return
        c.fillStyle = '#F1EBE5'
        c.beginPath()
        c.roundRect(centro(i) - paso / 2 + 0.5, 4, paso - 1, h - 26, Math.min(12, paso / 2.5))
        c.fill()
      },
      encima: (c) => {
        c.textBaseline = 'middle'
        c.textAlign = 'center'
        const n = dias.length
        const cada = paso < 15 ? 5 : paso < 30 ? (periodo === 'all' ? 3 : 2) : 1
        const s = senalado.current
        dias.forEach(({ hace }, i) => {
          if ((n - 1 - i) % cada !== 0 && i !== s) return
          if (s >= 0 && i !== s && Math.abs(i - s) < cada) return
          c.font = `${hace === 0 ? 700 : 500} 11.5px ${letra}`
          c.fillStyle = hace === 0 || i === s ? '#2c3e50' : '#5b6672'
          const t = hace === 0 ? 'hoy' : fecha(hoy, hace, n === 7 ? { weekday: 'short', day: 'numeric' } : { day: 'numeric' })
          c.fillText(t, Math.min(centro(i), w - c.measureText(t).width / 2 - 1), base + 15)
        })
        // La racha: un hilo que une los días seguidos.
        for (let i = 0; i < n; i++) {
          if (!dias[i].daily) continue
          let j = i
          while (j + 1 < n && dias[j + 1].daily && dias[j + 1].hace === dias[j].hace - 1) j++
          const viva = dias[j].hace <= 1 && racha.actual > 1
          if (j > i || viva) {
            c.fillStyle = viva ? '#EDB53F' : '#E4DBD2'
            c.beginPath()
            c.roundRect(centro(i) - columna / 2, base + 31, centro(j) - centro(i) + columna, 5, 3)
            c.fill()
          }
          i = j
        }
        if (medida === 'correct' || suMedia === 0) return
        const regla = (v: number, texto: string, mia: boolean) => {
          const y = Math.round(base - (v / tope) * alto)
          c.fillStyle = mia ? '#B5533F' : '#5b6672'
          c.fillRect(0, y, w, 1.5)
          c.font = `600 12px ${letra}`
          c.textAlign = 'left'
          const a = c.measureText(texto).width
          const x = mia ? 0 : w - a - 12
          c.fillStyle = '#FAF7F4'
          c.beginPath()
          c.roundRect(x, y - 20, a + 12, 18, 5)
          c.fill()
          c.fillStyle = mia ? '#A9503F' : '#2c3e50'
          c.fillText(texto, x + 6, y - 10.5)
        }
        if (medida === 'avgTime') regla(SEGUNDOS_MIR, `el tiempo que da el MIR: ${SEGUNDOS_MIR} s`, false)
        regla(suMedia, 'tu media', true)
      },
    })
  }, [visto, ancho, dias, hechos, medida, suMedia, periodo, hoy, accesos, racha, figuras, lienzo])

  const senala = (i: number) => {
    if (i === senalado.current) return
    senalado.current = i
    figuras.current?.repinta()
    setMirado(i < 0 ? null : i)
  }
  const mira = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    senala(limita(Math.floor(((e.clientX - b.left) / b.width) * dias.length), 0, dias.length - 1))
  }
  const dia = mirado !== null ? dias[mirado] : undefined
  const largo = (hace: number) => {
    const t = fecha(hoy, hace, { weekday: 'long', day: 'numeric', month: 'long' })
    return t[0].toUpperCase() + t.slice(1)
  }

  const titulo = totalDailys === 0 ? 'Tu Daily, día a día' : racha.actual > 1 ? null : racha.actual === 1 ? 'Un día seguido con el Daily' : 'Hoy empieza otra racha'
  const hace = { '7d': `esta semana lo has hecho ${hechos.length} de 7 días`, '30d': `este mes lo has hecho ${hechos.length} de 30 días`, all: `llevas ${cuantas(totalDailys, 'Daily', 'Dailys')}` }[periodo]
  return (
    <section ref={bloque} className="pm-bloque" aria-labelledby="pm-daily">
      <div className="pm-bloque-dice">
        <h2 id="pm-daily">{titulo ?? <>{racha.actual} días seguidos con el Daily</>}</h2>
        <p>{totalDailys > 0 ? <Cambia>{`Tu mejor racha son ${racha.mejor}, y ${hace}.`}</Cambia> : 'Cada columna será un día y cada casilla, una de las cinco preguntas.'}</p>
        {hechos.length > 0 && (
          <div className="pm-medidas" role="radiogroup" aria-label="Qué ver de cada Daily" onKeyDown={(e) => flechas(e, MEDIDAS.map((m) => m.medida), medida, setMedida)}>
            {MEDIDAS.map((m) => (
              <button key={m.medida} type="button" role="radio" aria-checked={m.medida === medida} tabIndex={m.medida === medida ? 0 : -1} onClick={() => setMedida(m.medida)}>
                <Rueda valor={media(m.medida)} formato={m.formato} />
                <span>{m.texto}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="pm-bloque-ensena">
        <canvas ref={lienzo} className="pm-grafica" aria-hidden="true" onPointerMove={mira} onPointerDown={mira} onPointerLeave={() => senala(-1)} />
        {dia && (
          <div ref={globo} className="pm-globo" aria-hidden="true" style={sobreLaColumna(mirado ?? 0, dias.length, ancho)}>
            <strong>{largo(dia.hace)}</strong>
            {dia.daily ? (
              <>
                <span><b>{dia.daily.correct} de 5</b> aciertos</span>
                <span><b>{entero(dia.daily.score)}</b> puntos, <b>{dia.daily.avgTime} s</b> por pregunta</span>
              </>
            ) : <span>{accesos.includes(dia.hace) ? 'Entraste, sin hacer el Daily' : 'Sin Daily'}</span>}
          </div>
        )}
        <p className="pm-leyenda" aria-hidden="true">
          {medida === 'correct' && <><span><i className="pm-ok" />Acierto</span><span><i className="pm-mal" />Fallo</span></>}
          <span><i className="pm-l-entrada" />Entraste sin hacerlo</span>
          <span><i className="pm-l-racha" />Racha de ahora</span>
          {periodo === 'all' && totalDailys > 30 && <span className="pm-nota">Tus últimos 30 Dailys</span>}
        </p>
        {/* En una caja: una tabla no hace caso del ancho de sr-only y ensanchaba la página en el móvil. */}
        <div className="sr-only"><table>
          <caption>Tus Dailys</caption>
          <thead><tr><th>Día</th><th>Aciertos</th><th>Puntos</th><th>Segundos por pregunta</th></tr></thead>
          <tbody>
            {dias.map((d) => (
              <tr key={d.hace}>
                <td>{largo(d.hace)}</td>
                {d.daily ? <><td>{d.daily.correct} de 5</td><td>{d.daily.score}</td><td>{d.daily.avgTime}</td></> : <td colSpan={3}>Sin Daily</td>}
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </section>
  )
})

/** Encima de su columna y centrado, sin salirse por los lados (el ancho del globo no pasa de 15,5 rem). */
function sobreLaColumna(i: number, n: number, ancho: number): React.CSSProperties {
  const centro = ((i + 0.5) / n) * 100
  return { left: `clamp(0px, calc(${centro}% - 7rem), ${Math.max(0, ancho - 232)}px)`, top: 'auto', bottom: 'calc(100% - .25rem)' }
}

/* ── Lo que más se te escapa ──────────────────────────────────────────── */

const ORDEN_TEMAS = [{ valor: 'caen', texto: 'Los que más caen' }, { valor: 'fallos', texto: 'Más fallos' }] as const

export const TemasEscapan = memo(function TemasEscapan({ cubo, periodo, modo, asig, alAbrir }: { cubo: Cubo; periodo: Periodo; modo: Modo; asig: number | null; alAbrir: (asig: number, tema: number) => void }) {
  const bloque = useRef<HTMLElement>(null)
  const visto = useVisto(bloque)
  const [orden, setOrden] = useState<OrdenTemas>('caen')
  const { temas, parte } = useMemo(() => temasQueEscapan(cubo, { periodo, modo, asig, orden }), [cubo, periodo, modo, asig, orden])
  const nombre = asig !== null ? cubo.asignaturas.get(asig)?.corto : null
  return (
    <section ref={bloque} className="pm-bloque" aria-labelledby="pm-temas">
      <div className="pm-bloque-dice">
        <h2 id="pm-temas">{nombre ? `Lo que más se te escapa en ${nombre}` : 'Lo que más se te escapa'}</h2>
        <p>
          {temas.length === 0 ? 'Todavía no hay temas con suficientes preguntas.' : (
            <>
              {orden === 'caen' ? 'Los temas que fallas y además caen a menudo.' : 'Los temas con más fallos, caigan mucho o poco.'} Juntan <b>{Math.round(parte * 100)} de cada 100</b> fallos tuyos{nombre && ' en la asignatura'}.
            </>
          )}
        </p>
        <Segmentado nombre="Ordenar los temas" opciones={ORDEN_TEMAS} valor={orden} alCambiar={setOrden} />
      </div>
      <ol className="pm-bloque-ensena pm-temas">
        {visto && temas.length === 0 && (
          <li className="pm-vacio">Haz al menos {minimoPorTema(periodo)} preguntas de un tema {periodo !== 'all' && `${EN_PERIODO[periodo]} `}para verlo aquí.</li>
        )}
        {visto && temas.map(({ tema, suma, fallo }, i) => {
          const de10 = limita(Math.round(fallo * 10), 1, 10)
          return (
            <motion.li key={tema.id} layout="position" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: i * 0.035 }}>
              <button type="button" className="pm-tema" onClick={() => alAbrir(tema.asig, tema.id)}>
                <span className="pm-tema-n">
                  <b>{tema.nombre}</b>
                  <span>{asig === null && `${cubo.asignaturas.get(tema.asig)?.corto}, `}{cuantas(suma.n, 'pregunta hecha', 'preguntas hechas')}</span>
                </span>
                <span className="pm-diez" aria-hidden="true">
                  {Array.from({ length: 10 }, (_, j) => <i key={j} className={j < de10 ? 'pm-x' : undefined} style={{ '--n': j } as React.CSSProperties} />)}
                </span>
                <span className="pm-tema-c">Fallas {de10} de 10<small>{porcentaje(fallo * 100)}</small></span>
                <span className="pm-tema-c pm-tema-cae">{frecuencia(tema.peso)}<small>en el MIR</small></span>
                <Icono>chevron_right</Icono>
              </button>
            </motion.li>
          )
        })}
      </ol>
    </section>
  )
})

/* ── De dónde salen tus preguntas ─────────────────────────────────────── */

const MODOS = ['Daily', 'Simulacros', 'Mazos'] as const
const CON_ARTICULO = ['el Daily', 'los simulacros', 'los mazos'] as const
const SUAVE: Record<'ok' | 'mal' | 'bl', Color> = { ok: [196, 224, 209], mal: [247, 208, 198], bl: [222, 219, 214] }
const LETRA_SUAVE = { ok: '#114B35', mal: '#74301F', bl: '#46515C' } as const

export const OrigenPreguntas = memo(function OrigenPreguntas({ cubo, periodo, modo, asig, tema, alModo }: { cubo: Cubo; periodo: Periodo; modo: Modo; asig: number | null; tema: number | null; alModo: (m: Modo) => void }) {
  const bloque = useRef<HTMLElement>(null)
  const visto = useVisto(bloque)
  const { lienzo, figuras, ancho } = useFiguras()
  const zonas = useRef<{ modo: 0 | 1 | 2; x: number; w: number }[]>([])

  const { filas, total, segundos } = useMemo(() => {
    const m = cubo.agrupa(tramos(periodo).ahora, 'modo', { asig, tema })
    const filas = ([0, 1, 2] as const).flatMap((k) => { const s = m.get(k); return s ? [{ modo: k, suma: s }] : [] })
    return { filas, total: filas.reduce((n, f) => n + f.suma.n, 0), segundos: filas.reduce((n, f) => n + f.suma.seg, 0) }
  }, [cubo, periodo, asig, tema])

  useEffect(() => {
    const f = figuras.current
    if (!visto || !f || !lienzo.current || ancho === 0) return
    const letra = letraDe(lienzo.current)
    f.mide()
    const { w, h } = f
    const arriba = 52
    const base = h - 28
    const alto = base - arriba
    const hueco = 12
    // Cada columna, tan ancha como su parte, pero nunca tanto que no quepa su nombre.
    const minimo = w < 560 ? 84 : 118
    const libre = w - hueco * (filas.length - 1)
    const justos = filas.map((x) => Math.max((x.suma.n / total) * libre, minimo))
    const sobra = justos.reduce((a, b) => a + b, 0) - libre
    const elastico = justos.reduce((s, v) => s + (v - minimo), 0)
    const anchos = justos.map((v) => (sobra > 0 && elastico > 0 ? v - (sobra * (v - minimo)) / elastico : v))

    const estrenado = f.estrenado
    const figs: [string, Figura][] = []
    const rotulos: { x: number; y: number; alto: number; tipo: 'ok' | 'mal' | 'bl'; texto: string; o: number }[] = []
    let x = 0
    zonas.current = filas.map(({ modo: k, suma }, i) => {
      const o = modo === 'all' || modo === k ? 1 : 0.32
      let y = base
      ;(['ok', 'mal', 'bl'] as const).forEach((tipo, j) => {
        const n = suma[tipo]
        if (n === 0) return
        const a = (n / suma.n) * alto
        figs.push([k + tipo, { x, y: y - a + (j < 2 ? 1.5 : 0), w: anchos[i], h: Math.max(1.5, a - 3), r: 7, c: SUAVE[tipo], o, espera: estrenado ? 0 : i * 0.09 + j * 0.06 }])
        if (a > 26) rotulos.push({ x: x + 13, y: y - a / 2 + 1, alto: a, tipo, texto: porcentaje((n / suma.n) * 100), o })
        y -= a
      })
      const zona = { modo: k, x, w: anchos[i] }
      x += anchos[i] + hueco
      return zona
    })
    f.pon(figs, {
      encima: (c) => {
        c.textBaseline = 'middle'
        c.textAlign = 'left'
        filas.forEach(({ modo: k, suma }, i) => {
          const z = zonas.current[i]
          if (!z) return
          c.globalAlpha = modo === 'all' || modo === k ? 1 : 0.55
          c.fillStyle = '#2c3e50'
          c.font = `600 15px ${letra}`
          c.fillText(MODOS[k], z.x + 2, 12)
          c.font = `400 13px ${letra}`
          c.fillStyle = '#566371'
          c.fillText(z.w > 150 ? cuantas(suma.n, 'pregunta', 'preguntas') : `${entero(suma.n)} preg.`, z.x + 2, 34)
          const s = Math.round(suma.seg / suma.n)
          if (s > 0) c.fillText(z.w > 190 ? `${s} s por pregunta` : `${s} s`, z.x + 2, h - 11)
        })
        for (const r of rotulos) {
          c.globalAlpha = Math.max(0.55, r.o)
          c.font = r.tipo === 'ok' ? `700 ${r.alto > 60 ? 24 : 13}px ${letra}` : `500 13px ${letra}`
          c.fillStyle = LETRA_SUAVE[r.tipo]
          c.fillText(r.texto, r.x, r.y)
        }
        c.globalAlpha = 1
      },
    })
  }, [visto, ancho, filas, total, modo, figuras, lienzo])

  const mayor = [...filas].sort((a, b) => b.suma.n - a.suma.n)[0]
  const mejor = filas.filter((f) => f.suma.n >= 10).sort((a, b) => (acierto(b.suma) ?? 0) - (acierto(a.suma) ?? 0))[0]
  const donde = nombreDe({ cubo, asig, tema })
  const enZona = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left
    return zonas.current.find((z) => x >= z.x && x <= z.x + z.w)
  }
  return (
    <section ref={bloque} className="pm-bloque" aria-labelledby="pm-origen">
      <div className="pm-bloque-dice">
        <h2 id="pm-origen">
          {mayor ? <Cambia>{`El ${porcentaje((mayor.suma.n / total) * 100)} sale de ${CON_ARTICULO[mayor.modo]}`}</Cambia> : 'De dónde salen tus preguntas'}
        </h2>
        <p>
          {total === 0 ? `Sin preguntas ${EN_PERIODO[periodo]}.` : (
            <>
              {total === 1 ? 'Es' : 'Son'} <b>{cuantas(total, 'pregunta', 'preguntas')}</b> y <b>{duracion(segundos)}</b> respondiendo{donde && ` en ${recorta(donde, 40)}`}.
              {mejor && filas.length > 1 && ` Donde más aciertas es en ${CON_ARTICULO[mejor.modo]}.`}
            </>
          )}
        </p>
      </div>
      <div className="pm-bloque-ensena">
        <canvas
          ref={lienzo}
          className="pm-grafica"
          role="img"
          aria-label={filas.map((f) => `${MODOS[f.modo]}: ${cuantas(f.suma.n, 'pregunta', 'preguntas')}, ${porcentaje(acierto(f.suma) ?? 0)} de aciertos`).join('. ')}
          onMouseMove={(e) => { e.currentTarget.style.cursor = enZona(e) ? 'pointer' : '' }}
          onClick={(e) => { const z = enZona(e); if (z) alModo(modo === z.modo ? 'all' : z.modo) }}
        />
        <p className="pm-leyenda">
          <span><i className="pm-ok" />Aciertos</span><span><i className="pm-mal" />Fallos</span><span><i className="pm-bl" />En blanco</span>
          <span className="pm-nota">El ancho es la parte de tus preguntas. Toca una columna para ver solo ese modo.</span>
        </p>
      </div>
    </section>
  )
})
