'use client'

/* Piezas pequeñas del Panel con mapa: texto y números que cambian en su sitio, filtros y medidas de la pantalla. */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { anima, mezcla, sinMovimiento } from './motor'

export function Icono({ children }: { children: string }) {
  return (
    <span className="material-symbols-outlined" aria-hidden="true">
      {children}
    </span>
  )
}

/** Un trozo de frase: al cambiar, el nuevo entra desde abajo. La primera vez está ya puesto. */
export function Cambia({ children: texto, quieto = false }: { children: string; quieto?: boolean }) {
  const [visto, setVisto] = useState({ texto, veces: 0 })
  if (visto.texto !== texto) setVisto({ texto, veces: visto.veces + 1 })
  // Una palabra se mueve; una frase larga solo se funde, para que siga partiendo línea como texto normal.
  const clase = visto.veces === 0 || quieto ? undefined : texto.length > 13 ? 'pm-cambia-larga' : 'pm-cambia'
  return (
    <span key={quieto ? 'fijo' : visto.veces} className={clase}>
      {texto}
    </span>
  )
}

/** Un número que rueda hasta su valor nuevo. */
export function Rueda({ valor, formato }: { valor: number; formato: (v: number) => string }) {
  const ref = useRef<HTMLElement>(null)
  const anterior = useRef(valor)
  useLayoutEffect(() => {
    const el = ref.current
    const de = anterior.current
    anterior.current = valor
    if (!el || de === valor || sinMovimiento()) return
    let q = 0
    const pon = () => {
      el.textContent = formato(mezcla(de, valor, 1 - (1 - q) ** 3))
    }
    pon()
    const para = anima((dt) => {
      q = Math.min(1, q + dt / 0.55)
      pon()
      return q < 1
    })
    return () => {
      para()
      el.textContent = formato(valor)
    }
  }, [valor, formato])
  return <b ref={ref}>{formato(valor)}</b>
}

type Opcion<T> = { valor: T; texto: string }

/** Las flechas mueven la elección, como en cualquier grupo de opciones. */
export function flechas<T>(e: KeyboardEvent<HTMLElement>, valores: readonly T[], actual: T, pon: (v: T) => void) {
  const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  if (!paso) return
  e.preventDefault()
  const i = (valores.indexOf(actual) + paso + valores.length) % valores.length
  pon(valores[i])
  e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[i]?.focus()
}

export function Segmentado<T extends string | number>({ nombre, opciones, valor, alCambiar }: { nombre: string; opciones: readonly Opcion<T>[]; valor: T; alCambiar: (v: T) => void }) {
  const caja = useRef<HTMLDivElement>(null)
  const pildora = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = caja.current
    if (!el) return
    const coloca = () => {
      const b = el.querySelector<HTMLElement>('[aria-checked="true"]')
      if (!b || !pildora.current) return
      pildora.current.style.width = `${b.offsetWidth}px`
      pildora.current.style.transform = `translateX(${b.offsetLeft}px)`
    }
    coloca()
    // La fuente o la escala de portátil pueden cambiar el ancho de los botones.
    const ob = new ResizeObserver(coloca)
    ob.observe(el)
    return () => ob.disconnect()
  }, [valor])
  return (
    <div ref={caja} className="pm-seg" role="radiogroup" aria-label={nombre} onKeyDown={(e) => flechas(e, opciones.map((o) => o.valor), valor, alCambiar)}>
      <span ref={pildora} className="pm-pildora" />
      {opciones.map((o) => (
        <button key={o.valor} type="button" role="radio" aria-checked={o.valor === valor} tabIndex={o.valor === valor ? 0 : -1} onClick={() => alCambiar(o.valor)}>
          {o.texto}
        </button>
      ))}
    </div>
  )
}

/** true en cuanto el bloque asoma, y ya para siempre: las gráficas de abajo entran cuando se ven. */
export function useVisto(ref: RefObject<HTMLElement | null>): boolean {
  const [visto, setVisto] = useState(false)
  useEffect(() => {
    if (!ref.current || visto) return
    const ob = new IntersectionObserver(([e]) => e.isIntersecting && setVisto(true), { rootMargin: '0px 0px -12% 0px' })
    ob.observe(ref.current)
    return () => ob.disconnect()
  }, [ref, visto])
  return visto
}

/** Cambia cada vez que el elemento cambia de ancho: para volver a dibujar un lienzo. */
export function useAncho(ref: RefObject<HTMLElement | null>): number {
  const [ancho, setAncho] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const ob = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)))
    ob.observe(ref.current)
    return () => ob.disconnect()
  }, [ref])
  return ancho
}

/** El filtro se queda pegado justo debajo de la cabecera, que en móvil lleva otra fila con las pestañas. */
export function useAltoCabecera(raiz: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    let cabecera: HTMLElement | null = null
    const pon = () => {
      if (cabecera?.isConnected) raiz.current?.style.setProperty('--pm-cabecera', `${cabecera.offsetHeight}px`)
    }
    const ob = new ResizeObserver(pon)
    const busca = () => {
      const n = document.querySelector<HTMLElement>('[data-cabecera]')
      if (!n || n === cabecera) return
      ob.disconnect()
      cabecera = n
      ob.observe(n)
      pon()
    }
    busca()
    // Al cargar, la cabecera de siempre puede dejar paso a la variante: es otro elemento.
    const cambio = new MutationObserver(busca)
    cambio.observe(document.body, { childList: true })
    return () => {
      ob.disconnect()
      cambio.disconnect()
    }
  }, [raiz])
}

/** La letra de la web, como la entiende un lienzo (next/font le pone un nombre propio). */
export const letraDe = (el: HTMLElement) => getComputedStyle(el).fontFamily
