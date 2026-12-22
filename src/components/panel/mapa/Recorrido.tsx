'use client'

/* Tu recorrido: reproduce, semana a semana, cómo has llegado hasta hoy. El tiempo se cuenta en `corte` (días hace). */
import { memo, useEffect, useMemo, useRef } from 'react'
import { fecha } from './calculo'
import { anima, limita, sinMovimiento } from './motor'
import { Icono } from './piezas'

/** Con menos semanas no hay recorrido que enseñar. */
export const MIN_SEMANAS = 6
export const semanasDe = (inicio: number) => Math.floor(inicio / 7)

export const Recorrido = memo(function Recorrido({ hoy, inicio, corte, corriendo, enLista, alCorte, alCorrer }: {
  hoy: string
  inicio: number
  corte: number | null
  corriendo: boolean
  enLista: boolean
  alCorte: (corte: number | null) => void
  alCorrer: (corriendo: boolean) => void
}) {
  const semanas = semanasDe(inicio)
  const ultimo = useRef({ corte, alCorte, alCorrer })
  useEffect(() => {
    ultimo.current = { corte, alCorte, alCorrer }
  })

  useEffect(() => {
    if (!corriendo) return
    const { corte: c } = ultimo.current
    const desde = c !== null && c > 7 ? semanas - c / 7 : 3
    // Unos siete segundos, se lleve estudiando dos meses o dos años.
    const paso = sinMovimiento() ? 0.4 : limita(7 / semanas, 0.06, 0.2)
    let t = 0
    let antes = -1
    return anima((dt) => {
      t += dt
      const i = Math.floor(desde + t / paso)
      if (i === antes) return true
      antes = i
      if (i >= semanas) {
        ultimo.current.alCorrer(false)
        ultimo.current.alCorte(null)
        return false
      }
      ultimo.current.alCorte(Math.round((semanas - i) * 7))
      return true
    })
  }, [corriendo, semanas])

  const meses = useMemo(() => {
    const total = semanas * 7
    const todos: { hace: number; mes: string }[] = []
    let previo = ''
    for (let d = total; d >= 0; d--) {
      const mes = fecha(hoy, d, { month: 'short' })
      if (mes !== previo) todos.push({ hace: d, mes })
      previo = mes
    }
    const cada = Math.ceil(todos.length / (typeof window !== 'undefined' && window.innerWidth < 560 ? 4 : 12))
    return todos.filter((m, i) => i % cada === 0 && m.hace > total * 0.03).map((m) => ({ ...m, izquierda: 100 - (m.hace / total) * 100 }))
  }, [hoy, semanas])

  const valor = semanas - (corte ?? 0) / 7
  return (
    <div className="pm-tiempo">
      <button type="button" className="pm-play" aria-label={corriendo ? 'Parar' : 'Ver tu recorrido'} onClick={() => alCorrer(!corriendo)}>
        <Icono>{corriendo ? 'pause' : 'play_arrow'}</Icono>
      </button>
      <div className="pm-linea">
        <input
          type="range"
          min={0}
          max={semanas}
          value={Math.round(valor)}
          aria-label="Tu recorrido en el tiempo"
          aria-valuetext={corte === null ? 'Hoy' : `Hasta el ${fecha(hoy, corte, { day: 'numeric', month: 'long' })}`}
          style={{ '--p': `${(valor / semanas) * 100}%` } as React.CSSProperties}
          onChange={(e) => {
            alCorrer(false)
            const c = (semanas - Number(e.target.value)) * 7
            alCorte(c <= 0 ? null : c)
          }}
        />
        <div className="pm-meses" aria-hidden="true">
          {meses.map((m) => <span key={m.hace} style={{ left: `${m.izquierda}%` }}>{m.mes}</span>)}
        </div>
      </div>
      <p className={`pm-clave ${enLista ? 'pm-clave-oculta' : ''}`}>
        <span><i className="pm-k-talla" />Más grande, más preguntas hechas</span>
        <span><i className="pm-k-estela" />La estela, de dónde vienes</span>
        <span className="pm-k-arrastra"><Icono>drag_pan</Icono>Arrastra una hacia arriba: ¿y si…?</span>
      </p>
    </div>
  )
})
