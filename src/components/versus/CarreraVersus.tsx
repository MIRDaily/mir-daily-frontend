'use client'

/* La carrera: durante la partida, el marcador es la pista. Una calle por jugador, y lo que avanza es su
   cara. En pantallas estrechas se recoge en una sola franja (`mini`) y se abre al destapar cada pregunta. */

import { useEffect, useRef } from 'react'
import { cifra, conSigno, type Marca, type ModoJugable } from '@/lib/versus/reglas'
import type { VersusPlayer } from '@/lib/versus/types'
import { prefiereQuieto } from '@/lib/animaciones/preferencia'
import { Cara, Corazon, nombreDe, variables } from './piezas'

type Props = {
  jugadores: VersusPlayer[]
  marca: Record<string, Marca>
  modo: ModoJugable
  yo: string | null
  /** Guardia: con cuántas se repartió. */
  vidas: number
  mini: boolean
  /** Lo que ha sumado cada uno en la ronda que se acaba de contar. */
  ganados: { ronda: number; de: Record<string, number> } | null
  /** Quienes acaban de perder una vida: su corazón se rompe. */
  heridos: readonly string[]
  /** Guardia: a quien se le ha devuelto la última vida, y si su corazón está aún fuera del hueco. */
  salvados: readonly string[]
  enElAire: readonly string[]
  quedan: string
  children: React.ReactNode
}

export default function CarreraVersus({ jugadores, marca, modo, yo, vidas, mini, ganados, heridos, salvados, enElAire, quedan, children }: Props) {
  const guardia = modo === 'survival'
  return (
    <aside className={`vs-st vs-carrera${mini ? ' vs-mini' : ''}`} data-vs-hueco="carrera" aria-label="Marcador">
      <header>
        <b>{guardia ? 'La guardia' : 'La carrera'}</b>
        <span>{quedan}</span>
      </header>
      <ol className={`vs-pista${jugadores.length > 6 ? ' vs-muchos' : ''}`} style={variables({ '--n': jugadores.length })}>
        {jugadores.map((j, i) => {
          const m = marca[j.id]
          const cayo = m?.caeEn ?? null
          const ganado = ganados?.de[j.id]
          return (
            <li
              key={j.id}
              data-vs-calle={j.id}
              className={[
                'vs-calle',
                j.id === yo ? 'vs-yo' : '',
                cayo !== null ? 'vs-fuera' : '',
                j.left ? 'vs-ido' : !j.connected ? 'vs-off' : '',
              ].join(' ')}
              style={variables({ '--i': i, '--x': (m?.x ?? 0).toFixed(4) })}
            >
              <span key={`puesto-${m?.puesto}`} className={`vs-ca-p${m?.jugado ? ' vs-pop' : ''}`}>
                {guardia || !m?.jugado ? '' : m.puesto}
              </span>
              <span className="vs-ca-nom">{nombreDe(j, yo)}</span>
              <span className="vs-ca-pts">
                {!guardia ? (
                  <Contador valor={m?.puntos ?? 0} decimales={modo === 'mir_rank'} />
                ) : cayo !== null ? (
                  `Cayó en la ${cayo + 1}`
                ) : (
                  <>
                    <span className="sr-only">{`${m?.vidas ?? j.lives ?? vidas} de ${vidas} vidas`}</span>
                    {Array.from({ length: vidas }, (_, v) => {
                      const queda = m?.vidas ?? j.lives ?? vidas
                      if (v === queda - 1 && salvados.includes(j.id)) return <Corazon key={v} className={enElAire.includes(j.id) ? 'vs-no' : 'vs-on vs-encaja'} />
                      return <Corazon key={v} className={v < queda ? 'vs-on' : `vs-no${v === queda && heridos.includes(j.id) ? ' vs-pum' : ''}`} />
                    })}
                  </>
                )}
              </span>
              <Ficha x={m?.x ?? 0} avatar={j.avatarId} />
              {!guardia && ganado ? (
                <span key={`mas-${ganados?.ronda}`} className={`vs-ca-mas${ganado < 0 ? ' vs-menos' : ''}`}>
                  {conSigno(ganado)}
                </span>
              ) : null}
            </li>
          )
        })}
      </ol>
      <footer>{children}</footer>
    </aside>
  )
}

/** La cara en su calle. Al avanzar, trota y deja estela. */
function Ficha({ x, avatar }: { x: number; avatar: number }) {
  const caja = useRef<HTMLSpanElement>(null)
  const antes = useRef(x)
  useEffect(() => {
    const el = caja.current
    const avanza = x > antes.current
    antes.current = x
    if (!el || !avanza || prefiereQuieto()) return
    el.classList.remove('vs-corre')
    void el.offsetWidth
    el.classList.add('vs-corre')
    const id = window.setTimeout(() => el.classList.remove('vs-corre'), 1050)
    return () => window.clearTimeout(id)
  }, [x])
  return (
    <span ref={caja} className="vs-ca-tok">
      <Cara avatar={avatar} />
    </span>
  )
}

/** La cifra que sube hasta la nueva. */
function Contador({ valor, decimales }: { valor: number; decimales: boolean }) {
  const el = useRef<HTMLSpanElement>(null)
  const antes = useRef(valor)
  useEffect(() => {
    const de = antes.current
    antes.current = valor
    const pon = (v: number) => {
      if (el.current) el.current.textContent = cifra(v)
    }
    if (de === valor || prefiereQuieto()) return pon(valor)
    const t0 = performance.now()
    let id = 0
    const paso = () => {
      const p = Math.min(1, (performance.now() - t0) / 950)
      const v = de + (valor - de) * p * p * (3 - 2 * p)
      pon(p >= 1 ? valor : decimales ? v : Math.round(v))
      if (p < 1) id = requestAnimationFrame(paso)
    }
    paso()
    return () => cancelAnimationFrame(id)
  }, [valor, decimales])
  return <span ref={el}>{cifra(valor)}</span>
}
