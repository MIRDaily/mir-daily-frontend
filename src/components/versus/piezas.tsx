'use client'

/* Las piezas pequeñas que se repiten en Versus, y los dos relojes. */

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { urlCara } from '@/lib/versus/caras'
import type { VersusPlayer } from '@/lib/versus/types'
import { alCambiarSonido, haySonido, ponSonido } from './pista/sonido'

export const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F'] as const

/** Un icono de Material. Va envuelto: no hay que darle `flex` (ver globals.css). */
export function Ms({ children, className = '' }: { children: string; className?: string }) {
  return (
    <span className={`material-symbols-outlined vs-ms ${className}`} aria-hidden="true">
      {children}
    </span>
  )
}

export function Corazon({ className = '' }: { className?: string }) {
  return (
    <svg className={`vs-cz ${className}`} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 21C7 17.2 2 13.3 2 8.6 2 5.5 4.3 3.5 7 3.5c2 0 3.8 1.1 5 3 1.2-1.9 3-3 5-3 2.7 0 5 2 5 5.1 0 4.7-5 8.6-10 12.4Z" />
    </svg>
  )
}

/** La cara de un jugador. La misma dirección que usa el lienzo de la pista, para no bajarla dos veces. */
export function Cara({ avatar, alt = '', ...resto }: { avatar: number; alt?: string; className?: string; style?: CSSProperties; title?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={urlCara(avatar)} alt={alt} draggable={false} {...resto} />
}

export const orden = (n: number): CSSProperties => ({ '--o': n }) as CSSProperties
export const variables = (v: Record<string, string | number>): CSSProperties => v as CSSProperties

/** «Tú», o su nombre. */
export const nombreDe = (j: VersusPlayer | undefined, yo: string | null): string => (!j ? 'Jugador' : j.id === yo ? 'Tú' : j.nickname)

// ---- El sonido ----------------------------------------------------------------------------------

export const useSonido = () => useSyncExternalStore(alCambiarSonido, haySonido, () => true)

/** El mismo botón en la sala, en la barra, en la caída y en el final. */
export function BotonSonido({ className }: { className: string }) {
  const si = useSonido()
  const dice = si ? 'Silenciar' : 'Activar el sonido'
  return (
    <button
      type="button"
      className={`${className}${si ? '' : ' vs-mudo'}`}
      aria-label={dice}
      title={dice}
      onClick={(e) => {
        // En la caída, un clic la cierra.
        e.stopPropagation()
        ponSonido(!si)
      }}
    >
      <Ms>{si ? 'volume_up' : 'volume_off'}</Ms>
    </button>
  )
}

// ---- Relojes -----------------------------------------------------------------------------------

/** Llama a `pinta` en cada fotograma con la hora del servidor. Para lo que corre: escribe en el DOM, no en el estado. */
export function useEnHora(pinta: (ahora: number) => void, desfase: number) {
  const fn = useRef(pinta)
  useEffect(() => {
    fn.current = pinta
  })
  useEffect(() => {
    let id = 0
    const paso = () => {
      fn.current(Date.now() + desfase)
      id = requestAnimationFrame(paso)
    }
    paso()
    return () => cancelAnimationFrame(id)
  }, [desfase])
}

/** ¿Ha llegado ya la hora `cuando` (del servidor)? Cambia sola al llegar. */
export function useHaLlegado(cuando: number, desfase: number): boolean {
  const [llego, setLlego] = useState(() => (Date.now() + desfase >= cuando ? cuando : Number.NEGATIVE_INFINITY))
  useEffect(() => {
    const id = window.setTimeout(() => setLlego(cuando), Math.max(0, cuando - Date.now() - desfase))
    return () => window.clearTimeout(id)
  }, [cuando, desfase])
  return llego >= cuando
}

/** Tareas con retraso que se anulan solas al cambiar de ronda o al irse de la pantalla. */
export function useTareas() {
  const [t] = useState(() => {
    const ids = new Set<number>()
    return {
      en(ms: number, fn: () => void) {
        const id = window.setTimeout(() => {
          ids.delete(id)
          fn()
        }, ms)
        ids.add(id)
      },
      limpia() {
        for (const id of ids) window.clearTimeout(id)
        ids.clear()
      },
    }
  })
  useEffect(() => () => t.limpia(), [t])
  return t
}

// ---- Diálogo -----------------------------------------------------------------------------------

/** No usa <dialog>: se pintaría por encima del cursor de la marca, que es un elemento de la página. */
export function Dialogo({ titulo, si, no, alSi, alNo, children }: { titulo: string; si: string; no: string; alSi: () => void; alNo: () => void; children: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caja.current?.querySelector('button')?.focus()
    return () => antes?.focus?.()
  }, [])
  return (
    <div
      className="vs-velo"
      onClick={(e) => {
        if (e.target === e.currentTarget) alNo()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') alNo()
        // El foco no sale del diálogo: solo hay dos botones.
        if (e.key === 'Tab') {
          e.preventDefault()
          const [a, b] = [...(caja.current?.querySelectorAll('button') ?? [])]
          ;(document.activeElement === a ? b : a)?.focus()
        }
      }}
    >
      <div ref={caja} className="vs-st vs-dialogo" role="dialog" aria-modal="true" aria-labelledby="vs-dialogo-titulo">
        <h2 id="vs-dialogo-titulo">{titulo}</h2>
        <p>{children}</p>
        <div className="vs-di-bts">
          <button type="button" className="vs-gh" onClick={alNo}>
            {no}
          </button>
          <button type="button" className="vs-bt" onClick={alSi}>
            {si}
          </button>
        </div>
      </div>
    </div>
  )
}

// ---- Avisos a pantalla completa ----------------------------------------------------------------

export function Aviso({ icono, titulo, children, botones }: { icono: string; titulo: string; children: ReactNode; botones: ReactNode }) {
  return (
    <main className="vs-app vs-vista">
      <div className="vs-st vs-aviso" data-e>
        <span className="vs-av-ico">
          <Ms>{icono}</Ms>
        </span>
        <h1>{titulo}</h1>
        <p>{children}</p>
        <div className="vs-av-bts">{botones}</div>
      </div>
    </main>
  )
}
