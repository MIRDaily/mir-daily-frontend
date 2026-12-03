'use client'

import { Children, useEffect, useRef, type ReactNode } from 'react'

/** Alto de cada fila implícita de la rejilla (px): 1 px para que el hueco sea exacto */
const ROW = 1
/** Separación vertical entre tarjetas (px); igual que el gap horizontal (gap-x-4) */
const GAP = 16
/** Duración y curva de la recolocación (las mismas para todas las tarjetas, para que se muevan como un bloque) */
const DURATION = 520
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'

type GuideMasonryProps = {
  children: ReactNode
}

// Rejilla de 1 columna (móvil) o 2 (lg) sin huecos entre tarjetas de distinta altura: cada tarjeta
// ocupa tantas filas de 1 px como mide, y la rejilla coloca la siguiente en la columna que queda más
// arriba, respetando el orden. Un ResizeObserver recalcula al abrir una respuesta o cambiar el ancho.
// Hasta medir (y sin JS) se ve como una rejilla normal alineada arriba.
//
// Transición (FLIP): el ResizeObserver se ejecuta tras el layout y antes de pintar, así que se puede
// guardar dónde se ve cada tarjeta (incluida una animación a medias), recolocar, medir el destino y
// animar con transform desde la posición vieja: nunca se ve el salto, ni siquiera al cambiar de
// columna. La tarjeta que crece no anima su altura (eso rompe el scroll suave): se descubre con un
// clip-path que acompaña al desplazamiento del resto.
export default function GuideMasonry({ children }: GuideMasonryProps) {
  const gridRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const grid = gridRef.current
    if (!grid) return
    const cells = Array.from(grid.children) as HTMLElement[]
    const sizes = new WeakMap<HTMLElement, { width: number; height: number }>()
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let measured = false

    // Lecturas y escrituras van en bloques separados (02/12/2026): antes se medía una tarjeta y se
    // escribía su `gridRowEnd`, y la medida de la siguiente obligaba a recalcular el diseño de la página
    // entera; con ~30 preguntas eran ~60 ms de diseño forzado al abrir la guía. Mismo resultado.
    const layout = () => {
      const animate = measured && !reduceMotion.matches
      // First: dónde se ve cada tarjeta ahora mismo (con su transform, si estaba animándose)
      const before = animate ? cells.map((cell) => cell.getBoundingClientRect()) : []
      const grown: Array<{ card: HTMLElement; delta: number; radius: string }> = []
      let widthChanged = false

      // Lecturas: el tamaño de cada tarjeta (y el radio de las que crecen, para su recorte).
      const medidas = cells.map((cell) => {
        const card = cell.firstElementChild as HTMLElement | null
        return card ? { cell, card, rect: card.getBoundingClientRect() } : null
      })
      for (const medida of medidas) {
        if (!medida) continue
        const { card, rect } = medida
        const prev = sizes.get(card)
        if (prev) {
          if (Math.abs(prev.width - rect.width) > 0.5) widthChanged = true
          else if (rect.height > prev.height + 0.5) grown.push({ card, delta: rect.height - prev.height, radius: getComputedStyle(card).borderTopLeftRadius })
        }
        sizes.set(card, { width: rect.width, height: rect.height })
      }
      // Escrituras: cuántas filas de 1 px ocupa cada una.
      for (const medida of medidas) {
        if (medida) medida.cell.style.gridRowEnd = `span ${Math.ceil((medida.rect.height + GAP) / ROW)}`
      }
      grid.dataset.masonry = 'on'
      measured = true
      // Al cambiar el ancho (girar el móvil, redimensionar) se recoloca sin animación
      if (!animate || widthChanged) {
        for (const cell of cells) cell.getAnimations().forEach((animation) => animation.cancel())
        return
      }

      // Last: destino real, ya sin transform. Primero se quitan todas las animaciones y luego se mide
      // todo de una vez (antes, cada cancelación obligaba a recalcular en la medida siguiente).
      for (const cell of cells) cell.getAnimations().forEach((animation) => animation.cancel())
      const afters = cells.map((cell) => cell.getBoundingClientRect())
      cells.forEach((cell, index) => {
        const after = afters[index]
        const dx = before[index].left - after.left
        const dy = before[index].top - after.top
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return
        // Las que cambian de columna pasan por encima de las demás
        if (Math.abs(dx) >= 0.5) cell.style.zIndex = '1'
        const move = cell.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
          { duration: DURATION, easing: EASING },
        )
        move.onfinish = move.oncancel = () => {
          cell.style.zIndex = ''
        }
      })

      for (const { card, delta, radius } of grown) {
        card.getAnimations().filter((animation) => animation.id === 'guia-grow').forEach((animation) => animation.cancel())
        const reveal = card.animate(
          [{ clipPath: `inset(0 0 ${delta}px 0 round ${radius})` }, { clipPath: `inset(0 0 0 0 round ${radius})` }],
          { duration: DURATION, easing: EASING },
        )
        reveal.id = 'guia-grow'
      }
    }

    const observer = new ResizeObserver(layout)
    for (const cell of cells) if (cell.firstElementChild) observer.observe(cell.firstElementChild)
    layout()
    return () => {
      observer.disconnect()
      for (const cell of cells) cell.getAnimations().forEach((animation) => animation.cancel())
    }
  }, [children])

  return (
    <div
      ref={gridRef}
      className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 data-[masonry=on]:auto-rows-[1px] data-[masonry=on]:gap-y-0"
    >
      {Children.map(children, (child) => (
        <div className="min-w-0">{child}</div>
      ))}
    </div>
  )
}
