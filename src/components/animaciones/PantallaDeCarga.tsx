'use client'

/* ════════════════════════════════════════════════════════════════════════
   Pantalla de carga con una animación, un título y una línea de detalle,
   tapando lo que haya debajo mientras llegan los datos. Copia de la de la
   app (pantalla_de_carga.dart), con sus dos reglas para que no moleste:

   · No sale si la carga tarda menos de 250 ms: aparecer y desaparecer en un
     parpadeo es peor que no enseñar nada.
   · Si sale, se queda hasta 1 s desde que empezó la carga, para que se vea
     entera y no como un destello. Luego se funde en 240 ms.

   La carga empieza cuando se monta. Con `listo` se avisa de que ha acabado;
   cuando la pantalla ya no hace falta llama a `alTerminar` y quien la monta
   la quita.
═══════════════════════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Lo que tiene que tardar una carga para que se enseñe la pantalla. */
export const RETRASO_CARGA_MS = 250
/** Lo mínimo que dura una carga que sí se ha enseñado, desde que empezó. */
export const CARGA_MINIMA_MS = 1000
const FUNDIDO_SALIDA_MS = 240

type Props = {
  listo: boolean
  alTerminar: () => void
  animacion: ReactNode
  titulo: string
  detalle?: string | null
  /** Dónde se coloca. Por defecto tapa toda la ventana. */
  className?: string
}

export default function PantallaDeCarga({
  listo,
  alTerminar,
  animacion,
  titulo,
  detalle,
  className = 'fixed inset-0 z-[60]',
}: Props) {
  const inicio = useRef<number | null>(null)
  const [visible, setVisible] = useState(false)
  const [saliendo, setSaliendo] = useState(false)
  const alTerminarRef = useRef(alTerminar)
  useEffect(() => {
    alTerminarRef.current = alTerminar
  })

  useEffect(() => {
    inicio.current = performance.now()
    const id = window.setTimeout(() => setVisible(true), RETRASO_CARGA_MS)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    if (!listo) return
    const pasado = performance.now() - (inicio.current ?? performance.now())
    // Tan rápida que no llegó a salir: fuera sin enseñarse.
    if (pasado < RETRASO_CARGA_MS) {
      const id = window.setTimeout(() => alTerminarRef.current(), 0)
      return () => window.clearTimeout(id)
    }
    const espera = Math.max(0, CARGA_MINIMA_MS - pasado)
    const fuera = window.setTimeout(() => setSaliendo(true), espera)
    const fin = window.setTimeout(() => alTerminarRef.current(), espera + FUNDIDO_SALIDA_MS)
    return () => {
      window.clearTimeout(fuera)
      window.clearTimeout(fin)
    }
  }, [listo])

  const opacidad = saliendo ? 0 : visible ? 1 : 0

  return (
    // Mientras carga no se toca lo de debajo, tampoco en el rato en que la
    // pantalla aún es transparente.
    <div
      className={`${className} flex items-center justify-center overflow-y-auto bg-[#FAF7F4] px-8 py-6`}
      style={{
        opacity: opacidad,
        transition: `opacity ${saliendo ? FUNDIDO_SALIDA_MS : 220}ms ease-out`,
        pointerEvents: saliendo ? 'none' : 'auto',
      }}
      aria-busy={!listo}
    >
      <div className="flex w-full max-w-[340px] flex-col items-center text-center" aria-live="polite">
        {animacion}
        <p className="mt-[22px] text-[19px] font-black tracking-[-0.2px] text-[#2C3E50]">{titulo}</p>
        {detalle ? <p className="mt-1.5 text-sm leading-[1.35] text-[#7D8A96]">{detalle}</p> : null}
      </div>
    </div>
  )
}
