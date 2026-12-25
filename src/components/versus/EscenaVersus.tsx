'use client'

/* Lo que comparten todas las pantallas de Versus: el fondo y el escenario (la pista que viaja y los
   corazones). Va en el layout para que, al pasar de la portada a la sala o de una partida a su
   revancha, la pista no se quite y se vuelva a poner: cambia de sitio. */

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { prefiereQuieto } from '@/lib/animaciones/preferencia'
import { Escenario } from './pista/escenario'
import './versus.css'

/** Null hasta que el lienzo está montado (y siempre en el servidor). */
const ContextoEscena = createContext<Escenario | null>(null)

export const useEscenario = () => useContext(ContextoEscena)

export default function EscenaVersus({ children }: { children: ReactNode }) {
  const raiz = useRef<HTMLDivElement>(null)
  const caja = useRef<HTMLDivElement>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const trozos = useRef<HTMLCanvasElement>(null)
  const [escenario, setEscenario] = useState<Escenario | null>(null)

  useEffect(() => {
    if (!raiz.current || !caja.current || !lienzo.current || !trozos.current) return
    const e = new Escenario({ raiz: raiz.current, caja: caja.current, lienzo: lienzo.current, trozos: trozos.current }, prefiereQuieto())
    const id = window.setTimeout(() => setEscenario(e), 0)
    return () => {
      window.clearTimeout(id)
      e.destruye()
      setEscenario(null)
    }
  }, [])

  return (
    <div ref={raiz} className="vs-raiz">
      <div className="vs-ambiente" aria-hidden="true">
        <i />
        <i />
      </div>
      <ContextoEscena.Provider value={escenario}>{children}</ContextoEscena.Provider>
      {/* La sala cuelga aquí su marcador (MarcadorSala.tsx): lo que no se lee es el dibujo, no la caja. */}
      <div ref={caja} className="vs-estadio">
        <canvas ref={lienzo} aria-hidden="true" />
      </div>
      <canvas ref={trozos} className="vs-trozos" aria-hidden="true" hidden />
    </div>
  )
}
