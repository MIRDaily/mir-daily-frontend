'use client'

/* ════════════════════════════════════════════════════════════════════════
   Un dibujo animado en bucle sobre <canvas>: ocupa el ancho que le den y
   guarda la proporción del dibujo. Con «reducir movimiento» se queda en un
   fotograma que se entiende solo.

   Cada fotograma se pinta directamente en el lienzo, sin pasar por React:
   así el bucle no provoca renders.
═══════════════════════════════════════════════════════════════════════════ */
import { useEffect, useRef } from 'react'
import { enCaja, prepararLienzo, type Ctx } from '@/lib/animaciones/lienzo'
import { prefiereQuieto } from '@/lib/animaciones/preferencia'

type Props = {
  /** Pinta el segundo `t` del bucle en unidades del dibujo. */
  pintar: (c: Ctx, t: number) => void
  /** Medidas del dibujo, en sus unidades. */
  base: { w: number; h: number }
  /** Segundos de una vuelta. */
  vuelta: number
  /** Segundo que se enseña quieto con «reducir movimiento». */
  quieto: number
  /** Lo que se ve, para lectores de pantalla. */
  etiqueta: string
  className?: string
}

export default function LienzoBucle({ pintar, base, vuelta, quieto, etiqueta, className = '' }: Props) {
  const lienzoRef = useRef<HTMLCanvasElement>(null)
  const pintarRef = useRef(pintar)
  useEffect(() => {
    pintarRef.current = pintar
  })

  useEffect(() => {
    const lienzo = lienzoRef.current
    if (!lienzo) return
    const sinMovimiento = prefiereQuieto()
    let raf = 0
    let inicio: number | null = null

    const dibujar = (t: number) => {
      const r = prepararLienzo(lienzo)
      if (r) enCaja(r.c, r.w, r.h, base.w, base.h, (c) => pintarRef.current(c, t))
    }

    if (sinMovimiento) {
      dibujar(quieto)
      const ro = new ResizeObserver(() => dibujar(quieto))
      ro.observe(lienzo)
      return () => ro.disconnect()
    }

    const fotograma = (ahora: number) => {
      if (inicio == null) inicio = ahora
      dibujar(((ahora - inicio) / 1000) % vuelta)
      raf = requestAnimationFrame(fotograma)
    }
    raf = requestAnimationFrame(fotograma)
    return () => cancelAnimationFrame(raf)
  }, [base.w, base.h, vuelta, quieto])

  return (
    <canvas
      ref={lienzoRef}
      role="img"
      aria-label={etiqueta}
      className={`block w-full ${className}`}
      style={{ aspectRatio: `${base.w} / ${base.h}` }}
    />
  )
}
