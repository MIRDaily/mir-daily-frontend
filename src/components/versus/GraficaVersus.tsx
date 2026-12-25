'use client'

/* Cómo fue la partida, pregunta a pregunta. Por puntos, una línea por jugador con su cara al final (y los
   mismos datos en tabla); en Guardia, hasta dónde aguantó cada uno. */

import { useEffect, useId, useRef, useState, type PointerEvent } from 'react'
import { prefiereQuieto } from '@/lib/animaciones/preferencia'
import { getAvatarUrl, getSafeAvatarId } from '@/lib/avatar'
import { cifra, puntosDe, type ModoJugable, type Puesto } from '@/lib/versus/reglas'
import type { VersusSeries } from '@/lib/versus/types'
import { EQUIPOS } from './pista/medico'
import { Cara, Corazon, Ms, nombreDe, variables } from './piezas'

type Props = { filas: Puesto[]; series: VersusSeries[]; modo: ModoJugable; yo: string | null }

const colorDe = (p: Puesto) => EQUIPOS[p.orden % EQUIPOS.length][1]

export default function GraficaVersus(p: Props) {
  const [tabla, setTabla] = useState(false)
  const guardia = p.modo === 'survival'
  return (
    <section className="vs-st vs-fi-graf">
      <header className="vs-fi-cab">
        <h2>{guardia ? 'Hasta dónde aguantó cada uno' : 'Así fue la carrera'}</h2>
        {guardia ? null : (
          <button type="button" className="vs-enlace" aria-pressed={tabla} onClick={() => setTabla((v) => !v)}>
            <Ms>{tabla ? 'show_chart' : 'table_rows'}</Ms>
            {tabla ? 'Ver el gráfico' : 'Ver en tabla'}
          </button>
        )}
      </header>
      {guardia ? <Aguante {...p} /> : tabla ? <Tabla {...p} /> : <Lineas {...p} />}
    </section>
  )
}

const serieDe = (series: VersusSeries[], id: string) => series.find((s) => s.playerId === id)?.points ?? []

// ---- Guardia -----------------------------------------------------------------------------------

function Aguante({ filas, series, yo }: Props) {
  return (
    <>
      <div className="vs-aguante">
        {filas.map((p) => {
          const puntos = serieDe(series, p.jugador.id)
          const cayo = p.jugador.eliminatedAtIdx
          return (
            <div key={p.jugador.id} style={variables({ '--col': colorDe(p) })}>
              <span className="vs-ag-q">
                <Cara avatar={p.jugador.avatarId} />
                <span>{nombreDe(p.jugador, yo)}</span>
              </span>
              <span className="vs-ag-r">
                {puntos.map((v, j) => {
                  // Un punto por acierto: si la suma sube, acertó.
                  const acerto = v > (puntos[j - 1] ?? 0)
                  const [clase, que] = cayo !== null && j > cayo ? ['vs-no', 'ya no jugaba'] : cayo === j ? ['vs-cae', 'cayó aquí'] : acerto ? ['', 'acertó'] : ['vs-mal', 'falló']
                  return (
                    <i key={j} className={clase} style={variables({ '--j': j })} title={`Pregunta ${j + 1}: ${que}`}>
                      {clase === 'vs-cae' ? <Ms>close</Ms> : clase === 'vs-mal' ? <Corazon /> : null}
                    </i>
                  )
                })}
              </span>
            </div>
          )
        })}
      </div>
      <p className="vs-ag-ley">
        <span>
          <i style={{ background: 'var(--verde)' }} />
          Acertó
        </span>
        <span>
          <i style={{ background: 'var(--rojo)' }} />
          Perdió una vida
        </span>
        <span>
          <i style={{ background: 'var(--ink)' }} />
          Cayó
        </span>
      </p>
    </>
  )
}

// ---- En tabla ----------------------------------------------------------------------------------

function Tabla({ filas, series, modo, yo }: Props) {
  const n = Math.max(0, ...series.map((s) => s.points.length))
  return (
    <div className="vs-tabla-caja">
      <table className="vs-tabla">
        <thead>
          <tr>
            <th scope="col">Pregunta</th>
            {filas.map((p) => (
              <th key={p.jugador.id} scope="col">
                {nombreDe(p.jugador, yo)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: n }, (_, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              {filas.map((p) => (
                <td key={p.jugador.id} className={p.jugador.id === yo ? 'vs-yo' : ''}>
                  {cifra(puntosDe(modo, serieDe(series, p.jugador.id)[i] ?? 0))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ---- Las líneas --------------------------------------------------------------------------------

const PASOS = [0.5, 1, 2, 3, 5, 10, 20, 500, 1000, 2000, 2500, 5000, 10000]
const FILA = 25
const [DER, IZQ, ARR, ABA] = [98, 44, 14, 30]

function Lineas({ filas, series, modo, yo }: Props) {
  const caja = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(0)
  const [mira, setMira] = useState<number | null>(null)
  const id = useId()

  useEffect(() => {
    const el = caja.current
    if (!el) return
    const ojo = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)))
    ojo.observe(el)
    return () => ojo.disconnect()
  }, [])

  const datos = filas.map((p) => ({ p, v: serieDe(series, p.jugador.id).map((x) => puntosDe(modo, x)) }))
  const n = Math.max(1, ...datos.map((d) => d.v.length))
  const W = Math.max(270, ancho)
  const H = Math.max(ancho < 520 ? 230 : 270, ARR + ABA + filas.length * FILA)
  const todos = [0, ...datos.flatMap((d) => d.v)]
  const lo = Math.min(...todos)
  const hi = Math.max(1, ...todos)
  const X = (i: number) => IZQ + ((W - IZQ - DER) * i) / n
  const Y = (v: number) => ARR + (H - ARR - ABA) * (1 - (v - lo) / (hi - lo))
  const paso = PASOS.find((q) => (hi - lo) / q <= 4.5) ?? 20000
  const marcas: number[] = []
  for (let v = Math.ceil(lo / paso) * paso; v <= hi; v += paso) marcas.push(v)

  // Los rótulos del final sin pisarse: cada uno conserva su cara, su nombre y su cifra.
  const rotulos = datos.map(({ p, v }) => ({ p, v: v.at(-1) ?? 0, y: Y(v.at(-1) ?? 0) })).sort((a, b) => a.y - b.y)
  for (let i = 1; i < rotulos.length; i++) rotulos[i].y = Math.max(rotulos[i].y, rotulos[i - 1].y + FILA)
  const sobra = rotulos.length ? Math.max(0, rotulos[rotulos.length - 1].y - (H - 12)) : 0
  if (sobra) {
    rotulos[rotulos.length - 1].y -= sobra
    for (let i = rotulos.length - 2; i >= 0; i--) rotulos[i].y = Math.min(rotulos[i].y, rotulos[i + 1].y - FILA)
  }
  const camino = (v: number[]) => [0, ...v].map((y, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(y).toFixed(1)}`).join('')
  // La tuya, encima de todas.
  const enOrden = [...datos].reverse().sort((a, b) => Number(a.p.jugador.id === yo) - Number(b.p.jugador.id === yo))

  const alMover = (e: PointerEvent<SVGRectElement>) => {
    const b = caja.current?.getBoundingClientRect()
    if (b) setMira(Math.min(n, Math.max(1, Math.round(((e.clientX - b.left - IZQ) / (W - IZQ - DER)) * n))))
  }
  const enMira = mira === null ? [] : datos.map((d) => ({ p: d.p, v: d.v[mira - 1] ?? 0 })).sort((a, b) => b.v - a.v)

  return (
    <div className="vs-grafica" ref={caja} style={{ minHeight: H }}>
      {ancho > 0 ? (
        <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label="Puntos acumulados de cada jugador, pregunta a pregunta. Los datos están también en tabla.">
          <defs>
            {rotulos.map((r, i) => (
              <clipPath key={i} id={`${id}${i}`}>
                <circle cx={W - DER + 24} cy={r.y} r="9.5" />
              </clipPath>
            ))}
          </defs>
          {marcas.map((v) => (
            <g key={v}>
              <line x1={IZQ} x2={W - DER} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? '#CFC7C2' : '#EFE9E6'} />
              <text x={IZQ - 8} y={Y(v) + 4} textAnchor="end" fontSize="11" fill="#5b6875">
                {cifra(v)}
              </text>
            </g>
          ))}
          {Array.from({ length: n }, (_, i) =>
            n <= 12 || i % 2 === 0 || i === n - 1 ? (
              <text key={i} x={X(i + 1)} y={H - 8} textAnchor="middle" fontSize="11" fill="#5b6875">
                {i + 1}
              </text>
            ) : null,
          )}
          {mira !== null ? <line x1={X(mira)} x2={X(mira)} y1={ARR} y2={H - ABA} stroke="#2c3e50" strokeDasharray="3 3" opacity="0.6" /> : null}
          {enOrden.map(({ p, v }, i) => {
            const mia = p.jugador.id === yo
            const d = camino(v)
            return (
              <g key={p.jugador.id}>
                <path d={d} fill="none" stroke="#fff" strokeWidth={mia ? 8 : 5.5} strokeLinejoin="round" strokeLinecap="round" opacity=".9" />
                <Trazo d={d} color={colorDe(p)} ancho={mia ? 4 : 2.4} espera={500 + i * 160} />
              </g>
            )
          })}
          {mira !== null ? enMira.map(({ p, v }) => <circle key={p.jugador.id} cx={X(mira)} cy={Y(v)} r="5" fill={colorDe(p)} stroke="#fff" strokeWidth="2" />) : null}
          {rotulos.map((r, i) => {
            const x = W - DER
            const mia = r.p.jugador.id === yo
            const nombre = nombreDe(r.p.jugador, yo)
            return (
              <g key={r.p.jugador.id}>
                <path d={`M${x + 1} ${Y(r.v)}L${x + 12} ${r.y}`} stroke={colorDe(r.p)} strokeWidth="1.2" fill="none" opacity=".6" />
                <image href={getAvatarUrl(getSafeAvatarId(r.p.jugador.avatarId))} x={x + 14.5} y={r.y - 9.5} width="19" height="19" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}${i})`} />
                <circle cx={x + 24} cy={r.y} r="10" fill="none" stroke={colorDe(r.p)} strokeWidth="2" />
                <text x={x + 39} y={r.y - 1} fontSize="11" fontWeight={mia ? 900 : 600} fill="#2c3e50">
                  {nombre.length > 9 ? `${nombre.slice(0, 8)}…` : nombre}
                </text>
                <text x={x + 39} y={r.y + 11} fontSize="10.5" fill="#5b6875">
                  {cifra(r.v)}
                </text>
              </g>
            )
          })}
          <rect x={IZQ} y="0" width={W - IZQ - DER} height={H} fill="transparent" onPointerMove={alMover} onPointerDown={alMover} onPointerLeave={() => setMira(null)} />
        </svg>
      ) : null}
      {mira !== null ? (
        <div className="vs-g-tip" style={X(mira) > W / 2 ? { right: W - X(mira) + 14 } : { left: X(mira) + 14 }}>
          <b>Pregunta {mira}</b>
          {enMira.map(({ p, v }) => (
            <div key={p.jugador.id}>
              <i style={{ background: colorDe(p) }} />
              <span>{nombreDe(p.jugador, yo)}</span>
              <em>{cifra(v)}</em>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** Una línea que se dibuja al aparecer. Solo la primera vez, no al cambiar de tamaño. */
function Trazo({ d, color, ancho, espera }: { d: string; color: string; ancho: number; espera: number }) {
  const el = useRef<SVGPathElement>(null)
  const retraso = useRef(espera)
  useEffect(() => {
    if (prefiereQuieto()) return
    const a = el.current?.animate([{ strokeDashoffset: 1.002 }, { strokeDashoffset: 0 }], { duration: 1500, delay: retraso.current, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'backwards' })
    return () => a?.cancel()
  }, [])
  return <path ref={el} d={d} fill="none" stroke={color} strokeWidth={ancho} strokeLinejoin="round" strokeLinecap="round" pathLength={1} strokeDasharray="1.002" />
}
