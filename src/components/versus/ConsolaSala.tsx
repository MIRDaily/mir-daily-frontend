'use client'

/* La consola: lo que se va a jugar, en una fila debajo de la pista. La ve todo el mundo; solo la toca quien
   manda. Es la misma para los dos, para que cada cambio del anfitrión se vea moverse en su sitio, con su cara
   encima de lo elegido. */

import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Subject } from '@/lib/simulacro/types'
import { cifra, cuantoAguantas, fichaDe, MODOS, minutosDePartida, paraQueDa, type ModoJugable } from '@/lib/versus/reglas'
import type { VersusPlayer } from '@/lib/versus/types'
import { Cara, Corazon, Ms, orden } from './piezas'

export const CUANTAS = [5, 10, 15, 20] as const
const VIDAS = [1, 2, 3, 4, 5] as const
/** Lo que se dice debajo del modo. En Guardia van las vidas. */
const EN_CORTO: Record<ModoJugable, string> = {
  classic: 'Cuanto antes aciertes, más puntos',
  mir_rank: 'Acertar suma 1 y fallar resta un tercio',
  survival: '',
}

export type Elegido = {
  modo: ModoJugable
  vidas: number
  cuenta: number
  /** Null: el servidor no deja elegirlo. */
  segundos: number | null
  asignaturas: string
  /** Lo que se dice debajo de las asignaturas. */
  fondo: string
  /** Cuántas hay en el banco, si se sabe. */
  hay: number | null
}

/** Lo que hace quien manda. Null: solo se mira. */
export type Mandos = {
  modo: (m: ModoJugable) => void
  vidas: (v: number) => void
  cuenta: (v: number) => void
  segundos: (v: number) => void
  asignaturas: (() => void) | null
  abiertas: boolean
}

export default function ConsolaSala({ e, mandos, tiempos, anfitrion, children }: { e: Elegido; mandos: Mandos | null; tiempos: readonly number[]; anfitrion: VersusPlayer | undefined; children: ReactNode }) {
  const guardia = e.modo === 'survival'
  const cara = mandos || !anfitrion ? null : anfitrion.avatarId
  const juegan = e.hay === null ? e.cuenta : Math.min(e.cuenta, e.hay)
  return (
    <div className={`vs-st vs-consola${e.segundos === null ? ' vs-sin-tiempo' : ''}`} data-e style={orden(2)}>
      <div className="vs-co vs-co-modo">
        <span className="vs-co-t">Modo</span>
        <Segmento nombre="Modo" className="vs-seg-modo" valores={MODOS.map((m) => m.id)} valor={e.modo} alElegir={mandos?.modo} cara={cara}>
          {(id) => (
            <>
              <Ms>{fichaDe(id).icono}</Ms>
              {fichaDe(id).corto}
            </>
          )}
        </Segmento>
        <div className="vs-co-caras">
          <p className={`vs-co-p${guardia ? ' vs-oculta' : ''}`}>{EN_CORTO[e.modo]}</p>
          <div className={`vs-vidas${guardia ? '' : ' vs-oculta'}`} aria-hidden={!guardia}>
            {mandos ? (
              <Radios nombre="Vidas" valores={VIDAS} valor={e.vidas} alElegir={mandos.vidas} etiqueta={(v) => `${v} ${v === 1 ? 'vida' : 'vidas'}`} desactivado={!guardia}>
                {(v) => <Corazon className={v <= e.vidas ? '' : 'vs-no'} />}
              </Radios>
            ) : (
              <div aria-label={`${e.vidas} ${e.vidas === 1 ? 'vida' : 'vidas'}`} role="img">
                {VIDAS.map((v) => (
                  <span key={v} className="vs-o">
                    <Corazon className={v <= e.vidas ? '' : 'vs-no'} />
                  </span>
                ))}
              </div>
            )}
            <span>{cuantoAguantas(e.vidas)}</span>
          </div>
        </div>
      </div>

      <div className="vs-co vs-co-asig">
        <span className="vs-co-t">Asignaturas</span>
        {mandos ? (
          <button type="button" className="vs-co-as" onClick={mandos.asignaturas ?? undefined} disabled={!mandos.asignaturas} aria-haspopup="dialog" aria-expanded={mandos.abiertas}>
            <span>{e.asignaturas}</span>
            <Ms>expand_less</Ms>
          </button>
        ) : (
          <div className="vs-co-as">
            {/* Al cambiar, es otro: así vuelve a destellar. */}
            <span key={e.asignaturas} className="vs-nuevo">
              {e.asignaturas}
            </span>
          </div>
        )}
        <p className="vs-co-p">{e.fondo}</p>
      </div>

      <div className="vs-co vs-co-cuenta">
        <span className="vs-co-t">Preguntas</span>
        <Segmento nombre="Preguntas" valores={CUANTAS} valor={e.cuenta} alElegir={mandos?.cuenta} cara={cara}>
          {(v) => v}
        </Segmento>
        <p className="vs-co-p">{juegan < e.cuenta ? `Solo hay ${cifra(juegan)}` : `Unos ${minutosDePartida(juegan, e.segundos ?? 30)} min`}</p>
      </div>

      {e.segundos !== null ? (
        <div className="vs-co vs-co-tiempo">
          <span className="vs-co-t">Segundos</span>
          <Segmento nombre="Segundos por pregunta" valores={tiempos} valor={e.segundos} alElegir={mandos?.segundos} cara={cara}>
            {(v) => v}
          </Segmento>
          <p className="vs-co-p">{paraQueDa(e.segundos)}</p>
        </div>
      ) : null}

      <div className="vs-co vs-co-ya">{children}</div>
    </div>
  )
}

// ---- Grupos de opciones ------------------------------------------------------------------------

type DeOpciones<T> = {
  nombre: string
  valores: readonly T[]
  valor: T
  alElegir: (v: T) => void
  children: (v: T) => ReactNode
  etiqueta?: (v: T) => string
  className?: string
  desactivado?: boolean
}

/** Un grupo de opciones con sus flechas, como cualquier control nativo. */
function Radios<T extends string | number>({ nombre, valores, valor, alElegir, children, etiqueta, className, desactivado, antes }: DeOpciones<T> & { antes?: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null)
  return (
    <div
      ref={caja}
      className={className}
      role="radiogroup"
      aria-label={nombre}
      onKeyDown={(e) => {
        if (!/^Arrow/.test(e.key)) return
        e.preventDefault()
        const j = (valores.indexOf(valor) + (/Right|Down/.test(e.key) ? 1 : valores.length - 1)) % valores.length
        alElegir(valores[j])
        caja.current?.querySelectorAll('button')[j]?.focus()
      }}
    >
      {antes}
      {valores.map((v) => (
        <button key={v} type="button" role="radio" aria-checked={v === valor} aria-label={etiqueta?.(v)} tabIndex={v === valor && !desactivado ? 0 : -1} className={v === valor ? 'vs-si' : ''} onClick={() => alElegir(v)}>
          {children(v)}
        </button>
      ))}
    </div>
  )
}

/** Opciones en una barra, con una ficha que se desliza hasta la elegida. Sin `alElegir`, solo se mira. */
function Segmento<T extends string | number>({ alElegir, cara, className = '', ...o }: Omit<DeOpciones<T>, 'alElegir'> & { alElegir?: (v: T) => void; cara: number | null }) {
  const ficha = useRef<HTMLElement>(null)
  const estaba = useRef<number | null>(null)
  // Se estira hacia donde va porque un lado sale antes que el otro (ver .vs-tope).
  const coloca = useCallback((deGolpe: boolean) => {
    const t = ficha.current
    const caja = t?.parentElement
    const on = caja?.querySelector<HTMLElement>('.vs-si')
    if (!t || !caja || !on) return
    const x = on.offsetLeft
    t.classList.toggle('vs-ya', deGolpe)
    t.classList.toggle('vs-der', x > (estaba.current ?? x))
    t.style.left = `${x}px`
    t.style.right = `${caja.clientWidth - x - on.offsetWidth}px`
    estaba.current = x
  }, [])
  useLayoutEffect(() => coloca(estaba.current === null), [coloca, o.valor, o.valores.length])
  useEffect(() => {
    const caja = ficha.current?.parentElement
    if (!caja) return
    const ro = new ResizeObserver(() => coloca(true))
    ro.observe(caja)
    return () => ro.disconnect()
  }, [coloca])
  const tope = (
    <i ref={ficha} className="vs-tope vs-ya">
      {cara === null ? null : <Cara avatar={cara} />}
    </i>
  )
  if (alElegir) return <Radios {...o} className={`vs-seg ${className}`} alElegir={alElegir} antes={tope} />
  return (
    <div className={`vs-seg ${className}`} role="group" aria-label={o.nombre}>
      {tope}
      {o.valores.map((v) => (
        <span key={v} className={`vs-o${v === o.valor ? ' vs-si' : ''}`} aria-current={v === o.valor || undefined}>
          {o.children(v)}
        </span>
      ))}
    </div>
  )
}

// ---- Asignaturas -------------------------------------------------------------------------------

/** Se abre encima de la consola, saliendo de su botón; en el móvil, desde abajo. */
export function HojaAsignaturas({ lista, fondo, marcadas, todas, validas, hay, alCambiar, alCerrar }: { lista: Subject[]; fondo: Record<string, number> | null; marcadas: ReadonlySet<number>; todas: boolean; validas: Subject[]; hay: number | null; alCambiar: (m: ReadonlySet<number>) => void; alCerrar: () => void }) {
  const hoja = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const coloca = () => {
      const h = hoja.current
      const boton = document.querySelector('.vs-co-as')?.getBoundingClientRect()
      const consola = document.querySelector('.vs-consola')?.getBoundingClientRect()
      if (!h || !boton || !consola) return
      const centro = boton.left + boton.width / 2
      const x = Math.max(16, Math.min(centro - h.offsetWidth / 2, window.innerWidth - h.offsetWidth - 16))
      h.style.left = `${x}px`
      h.style.top = `${Math.max(12, consola.top - h.offsetHeight - 12)}px`
      h.style.setProperty('--ox', `${centro - x}px`)
    }
    coloca()
    window.addEventListener('resize', coloca)
    return () => window.removeEventListener('resize', coloca)
  }, [])
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    hoja.current?.querySelector<HTMLElement>('[role=checkbox]:not(:disabled)')?.focus({ preventScroll: true })
    return () => antes?.focus?.({ preventScroll: true })
  }, [])
  return (
    <div
      className="vs-hoja-velo"
      onClick={(e) => {
        if (e.target === e.currentTarget) alCerrar()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          alCerrar()
        }
        if (e.key !== 'Tab') return
        // El foco no sale de la hoja.
        const l = [...(hoja.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])]
        const j = l.indexOf(document.activeElement as HTMLElement) + (e.shiftKey ? -1 : 1)
        if (j >= 0 && j < l.length) return
        e.preventDefault()
        l.at(j < 0 ? -1 : 0)?.focus()
      }}
    >
      <div ref={hoja} className="vs-st vs-hoja" role="dialog" aria-modal="true" aria-labelledby="vs-hoja-titulo">
        <header>
          <h2 id="vs-hoja-titulo">Asignaturas</h2>
          <button type="button" className="vs-enlace" onClick={() => alCambiar(todas ? new Set() : new Set(validas.map((s) => s.id)))}>
            {todas ? 'Quitar todas' : 'Marcar todas'}
          </button>
        </header>
        <div className="vs-chips" role="group" aria-labelledby="vs-hoja-titulo">
          {lista.map((s) => {
            const cuantas = fondo ? (fondo[String(s.id)] ?? 0) : null
            return (
              <button
                key={s.id}
                type="button"
                role="checkbox"
                aria-checked={marcadas.has(s.id)}
                disabled={cuantas === 0}
                title={cuantas === 0 ? 'Todavía no hay preguntas de esta asignatura' : undefined}
                onClick={() => {
                  const m = new Set(marcadas)
                  if (!m.delete(s.id)) m.add(s.id)
                  alCambiar(m)
                }}
              >
                {s.name}
                {cuantas === null ? null : <small>{cuantas}</small>}
              </button>
            )
          })}
        </div>
        <button type="button" className="vs-bt" onClick={alCerrar} disabled={marcadas.size === 0}>
          {marcadas.size === 0 ? 'Elige al menos una' : hay === null ? 'Listo' : `Listo · ${cifra(hay)} preguntas`}
        </button>
      </div>
    </div>
  )
}
