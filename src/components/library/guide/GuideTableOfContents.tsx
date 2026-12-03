'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

export type GuideTocChild = { id: string; label: string; color?: string }
export type GuideTocItem = { id: string; label: string; icon: string; children?: GuideTocChild[] }

type GuideTableOfContentsProps = {
  items: GuideTocItem[]
  /** sidebar: índice lateral (xl+); bar: barra flotante (por debajo de xl) */
  variant: 'sidebar' | 'bar'
}

// Rendimiento (02/12/2026): antes, cada evento de scroll medía todos los apartados en el DOM, guardaba un
// estado nuevo (React volvía a pintar el índice entero) y el efecto de layout releía el diseño después de
// escribir: ~7 ms por evento y un 15 % de fotogramas perdidos al desplazarse. Ahora:
//  - Lo que solo cambia a saltos (apartado y subapartado en curso, alto de la cabecera) va en el estado de
//    React y solo se guarda si cambia.
//  - Lo continuo (avance dentro del apartado, porcentaje leído) se escribe directamente en el DOM.
//  - Dónde está cada apartado se mide una vez y se reutiliza; se vuelve a medir solo cuando cambia el
//    diseño (ResizeObserver, abrir un tema, redimensionar, y al acabar cada desplazamiento por si acaso).
//  - Una sola cuenta por fotograma (requestAnimationFrame), y en el efecto de layout primero todas las
//    lecturas y luego todas las escrituras.

type SpyState = {
  /** Secciones activas (más de una si están lado a lado en la misma fila) */
  active: string[]
  activeChild: string | null
  headerHeight: number
}

type Avance = {
  /** Cuánto se ha recorrido (0-1) del último apartado activo hasta el siguiente */
  fraction: number
  progress: number
}

/** Dónde está cada apartado en la PÁGINA (no en pantalla): no cambia al desplazarse, solo con el diseño. */
type Medidas = {
  cajas: Map<string, { top: number; height: number }>
  headerHeight: number
  /** Alto del documento (scrollHeight). */
  alto: number
}

const mismoSpy = (a: SpyState, b: SpyState) =>
  a.activeChild === b.activeChild &&
  Math.abs(a.headerHeight - b.headerHeight) < 0.5 &&
  a.active.length === b.active.length &&
  a.active.every((id, i) => id === b.active[i])

type Fade = { top: boolean; bottom: boolean }

// Máscara que difumina el borde superior y/o inferior del índice cuando hay contenido oculto.
function fadeMask({ top, bottom }: Fade) {
  if (!top && !bottom) return undefined
  const start = top ? 'transparent 0, #000 28px' : '#000 0'
  const end = bottom ? '#000 calc(100% - 40px), transparent 100%' : '#000 100%'
  return `linear-gradient(to bottom, ${start}, ${end})`
}

// Separación entre el borde del índice y el inicio de la línea vertical (top-1 / bottom-1).
const LINE_INSET = 4

// Línea de lectura: un bloque cuenta como "en curso" cuando su borde superior pasa este punto
// de la zona visible (0 = justo bajo la cabecera, 1 = borde inferior de la pantalla).
const READING_LINE = 0.35

// Salto en curso desde el índice o el banner. Mientras dura, el índice marca directamente el
// destino en vez de ir recorriendo (y desplegando) cada apartado por el que pasa el scroll.
let jumpLock: { id: string; until: number } | null = null
const JUMP_EVENT = 'guia-toc-jump'
const JUMP_MAX_MS = 1500

/** Mide dónde está cada apartado (y subapartado) en la página, el alto de la cabecera y el del documento. */
function medir(items: GuideTocItem[]): Medidas {
  // La cabecera global es un nav sticky top-0 (GlobalHeader/AppHeader).
  const header = document.querySelector('.sticky.top-0')
  const headerHeight = header ? header.getBoundingClientRect().height : 0
  const y = window.scrollY
  const cajas = new Map<string, { top: number; height: number }>()
  const guardar = (id: string) => {
    const element = document.getElementById(id)
    if (!element) return
    const rect = element.getBoundingClientRect()
    cajas.set(id, { top: rect.top + y, height: rect.height })
  }
  for (const item of items) {
    guardar(item.id)
    for (const child of item.children ?? []) guardar(child.id)
  }
  return { cajas, headerHeight, alto: document.documentElement.scrollHeight }
}

/** Lo que antes se leía del DOM en cada scroll, calculado con las medidas guardadas: sin tocar el diseño. */
function calcular(items: GuideTocItem[], m: Medidas, scrollY: number, innerHeight: number): { spy: SpyState; avance: Avance } {
  const { cajas, headerHeight } = m
  const scrollable = m.alto - innerHeight
  const progress = scrollable > 0 ? Math.min(1, Math.max(0, scrollY / scrollable)) : 0
  /** Borde superior en pantalla, como el getBoundingClientRect().top de antes; null si no existe. */
  const topDe = (id: string) => {
    const caja = cajas.get(id)
    return caja ? caja.top - scrollY : null
  }

  if (jumpLock && performance.now() < jumpLock.until) {
    const target = jumpLock.id
    const parent = items.find((item) => item.id === target || item.children?.some((child) => child.id === target))
    if (parent) {
      return { spy: { active: [parent.id], activeChild: parent.id === target ? null : target, headerHeight }, avance: { fraction: 0, progress } }
    }
  }
  const line = headerHeight + (innerHeight - headerHeight) * READING_LINE
  const atBottom = scrollY + innerHeight >= m.alto - 4

  let bestTop = -Infinity
  let active: string[] = []
  for (const item of items) {
    const top = topDe(item.id)
    if (top === null) continue
    if (top > line) continue
    if (top > bestTop + 4) {
      bestTop = top
      active = [item.id]
    } else if (Math.abs(top - bestTop) <= 4) {
      active.push(item.id)
    }
  }
  if (active.length === 0 && items[0]) active = [items[0].id]
  // Al tocar fondo el último apartado ya no puede llegar a la línea de lectura: se marca igualmente.
  const lastItem = items.at(-1)
  if (atBottom && lastItem && cajas.has(lastItem.id)) active = [lastItem.id]

  let activeChild: string | null = null
  for (const item of items) {
    if (!active.includes(item.id) || !item.children) continue
    for (const child of item.children) {
      const top = topDe(child.id)
      if (top !== null && top <= line) activeChild = child.id
    }
  }

  // Avance dentro del apartado en curso: de su borde superior al del siguiente (o al final de la página).
  const lastIndex = items.findLastIndex((item) => active.includes(item.id))
  let fraction = 0
  const current = lastIndex >= 0 ? cajas.get(items[lastIndex].id) : undefined
  if (current) {
    const top = current.top - scrollY
    const nextItem = items[lastIndex + 1]
    const next = nextItem ? cajas.get(nextItem.id) : undefined
    const end = next ? next.top - scrollY : top + current.height
    fraction = end > top ? Math.min(1, Math.max(0, (line - top) / (end - top))) : 0
    if (!next && progress >= 0.999) fraction = 1
  }

  return { spy: { active, activeChild, headerHeight }, avance: { fraction, progress } }
}

export function goTo(id: string) {
  const element = document.getElementById(id)
  if (!element) return
  if (element instanceof HTMLDetailsElement) element.open = true

  const lock = { id, until: performance.now() + JUMP_MAX_MS }
  jumpLock = lock
  let released = false
  const release = () => {
    if (released) return
    released = true
    // Si ya hay otro salto en marcha (dos clics seguidos), ese lleva su propio bloqueo.
    if (jumpLock === lock) jumpLock = null
    window.removeEventListener('scrollend', release)
    window.dispatchEvent(new Event(JUMP_EVENT))
  }
  // scrollend no existe en todos los navegadores, ni salta si no hay que desplazarse: plazo de reserva.
  window.addEventListener('scrollend', release)
  window.setTimeout(release, JUMP_MAX_MS)
  window.dispatchEvent(new Event(JUMP_EVENT))

  element.scrollIntoView({ behavior: 'smooth', block: 'start' })
  history.replaceState(null, '', `#${id}`)
}

export default function GuideTableOfContents({ items, variant }: GuideTableOfContentsProps) {
  const [spy, setSpy] = useState<SpyState>({ active: [], activeChild: null, headerHeight: 0 })
  /** «Volver arriba» visible (leído más del 5 %): cambia pocas veces, así que sí va en el estado. */
  const [arriba, setArriba] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  // Se incrementa al terminar de desplegar un subíndice (o al redimensionar) para volver a medir la línea.
  const [layoutTick, setLayoutTick] = useState(0)
  const timelineRef = useRef<HTMLDivElement>(null)
  const fillRef = useRef<HTMLDivElement>(null)
  const highlightRef = useRef<HTMLDivElement>(null)
  /** El porcentaje leído y la barrita de avance: se escriben a mano, sin pintar el índice entero. */
  const porcentajeRef = useRef<HTMLSpanElement>(null)
  const barraAvanceRef = useRef<HTMLSpanElement>(null)
  const avanceRef = useRef<Avance>({ fraction: 0, progress: 0 })
  const medidasRef = useRef<Medidas | null>(null)
  /** Centros de los puntos de la línea (respecto a ella) y su alto: se miden al cambiar el índice, no al desplazarse. */
  const centrosRef = useRef<{ centers: number[]; alto: number } | null>(null)
  /** El último índice activo ya pintado, para escribir la línea sin esperar a React. */
  const ultimoActivoRef = useRef(-1)

  // Lo continuo, directamente en el DOM: el porcentaje, la barrita y lo que avanza la línea.
  const pintarAvance = useCallback(() => {
    const { fraction, progress } = avanceRef.current
    const percent = Math.round(progress * 100)
    if (porcentajeRef.current) porcentajeRef.current.textContent = `${percent}%`
    if (barraAvanceRef.current) barraAvanceRef.current.style.width = `${percent}%`
    const fill = fillRef.current
    const medida = centrosRef.current
    if (!fill || !medida) return
    const ultimo = ultimoActivoRef.current
    if (ultimo < 0 || medida.centers.length === 0) {
      fill.style.height = '0px'
      return
    }
    const from = medida.centers[ultimo]
    const to = medida.centers[ultimo + 1] ?? medida.alto - LINE_INSET * 2
    fill.style.height = `${Math.max(0, from + (to - from) * fraction)}px`
  }, [])
  const barRef = useRef<HTMLDivElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const [fade, setFade] = useState<Fade>({ top: false, bottom: false })

  // Estado de los difuminados: si queda índice oculto por arriba o por abajo.
  useEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const update = () => {
      const top = nav.scrollTop > 2
      const bottom = nav.scrollTop + nav.clientHeight < nav.scrollHeight - 2
      setFade((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }))
    }
    const initial = window.setTimeout(update, 0)
    nav.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(nav)
    Array.from(nav.children).forEach((child) => observer.observe(child))
    return () => {
      window.clearTimeout(initial)
      nav.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [variant])

  useEffect(() => {
    let fotograma = 0
    // Una cuenta por fotograma, con las medidas guardadas (se miden solo si se han invalidado).
    const actualizar = () => {
      fotograma = 0
      medidasRef.current ??= medir(items)
      const { spy: nuevo, avance } = calcular(items, medidasRef.current, window.scrollY, window.innerHeight)
      avanceRef.current = avance
      setSpy((prev) => (mismoSpy(prev, nuevo) ? prev : nuevo))
      setArriba(avance.progress > 0.05)
      pintarAvance()
    }
    const programar = () => {
      if (!fotograma) fotograma = requestAnimationFrame(actualizar)
    }
    // Algo ha cambiado de sitio: se vuelve a medir en el próximo fotograma.
    const invalidar = () => {
      medidasRef.current = null
      programar()
    }
    const alRedimensionar = () => {
      invalidar()
      setLayoutTick((tick) => tick + 1)
    }
    const initial = window.setTimeout(invalidar, 0)
    // Enlace directo a un tema (#tema-…): abrirlo, que el navegador ya ha bajado hasta él.
    const hashTarget = window.location.hash ? document.getElementById(decodeURIComponent(window.location.hash.slice(1))) : null
    if (hashTarget instanceof HTMLDetailsElement) hashTarget.open = true
    window.addEventListener('scroll', programar, { passive: true })
    window.addEventListener('resize', alRedimensionar)
    // Por si algo se movió sin cambiar el alto de la página: al acabar cada desplazamiento se mide otra vez.
    window.addEventListener('scrollend', invalidar)
    // Abrir o cerrar un tema cambia la posición de lo que viene detrás.
    document.addEventListener('toggle', invalidar, true)
    window.addEventListener(JUMP_EVENT, programar)
    // Lo que cambia de alto (una respuesta que se abre, la rejilla que se recoloca, una imagen que carga,
    // la barra de migas de la cabecera) mueve los apartados.
    const observador = new ResizeObserver(invalidar)
    observador.observe(document.body)
    const cabecera = document.querySelector('.sticky.top-0')
    if (cabecera) observador.observe(cabecera)
    return () => {
      window.clearTimeout(initial)
      cancelAnimationFrame(fotograma)
      observador.disconnect()
      window.removeEventListener('scroll', programar)
      window.removeEventListener('resize', alRedimensionar)
      window.removeEventListener('scrollend', invalidar)
      document.removeEventListener('toggle', invalidar, true)
      window.removeEventListener(JUMP_EVENT, programar)
    }
  }, [items, pintarAvance])

  // Todos los enlaces internos de la guía (mapa de calor, prioridades, matriz, plan, chips de
  // preguntas…) usan goTo: bajada suave, abren el tema si es un desplegable y bloquean el índice.
  // Lo hace solo la instancia "bar", que está siempre montada, para no duplicarlo.
  useEffect(() => {
    if (variant !== 'bar') return
    const handleClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
      const link = (event.target as Element | null)?.closest?.('a[href^="#"]')
      const href = link?.getAttribute('href')
      if (!href || href.length < 2) return
      const id = decodeURIComponent(href.slice(1))
      if (!document.getElementById(id)) return
      event.preventDefault()
      goTo(id)
    }
    document.addEventListener('click', handleClick)
    return () => document.removeEventListener('click', handleClick)
  }, [variant])

  // El desplegable del móvil se cierra al tocar fuera o con Escape.
  useEffect(() => {
    if (!mobileOpen) return
    const handlePointer = (event: PointerEvent) => {
      if (!barRef.current?.contains(event.target as Node)) setMobileOpen(false)
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    document.addEventListener('pointerdown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [mobileOpen])

  const current = items.find((item) => spy.active.includes(item.id)) ?? items[0]
  const firstActiveIndex = items.findIndex((item) => spy.active.includes(item.id))
  const lastActiveIndex = items.findLastIndex((item) => spy.active.includes(item.id))

  // Al cambiar de apartado (o el índice de forma): la línea llega al punto del apartado en curso, el
  // recuadro lo abarca y, si hace falta, el índice se desplaza para que se vea. Primero se lee todo y
  // luego se escribe (antes, cada escritura obligaba a recalcular el diseño en la lectura siguiente).
  useLayoutEffect(() => {
    ultimoActivoRef.current = lastActiveIndex
    const timeline = timelineRef.current
    const fill = fillRef.current
    if (!timeline || !fill) {
      pintarAvance()
      return
    }
    // Lecturas.
    const timelineRect = timeline.getBoundingClientRect()
    const base = timelineRect.top + LINE_INSET
    const centers = Array.from(timeline.querySelectorAll<HTMLElement>('[data-toc-dot]')).map((dot) => {
      const rect = dot.getBoundingClientRect()
      return rect.top + rect.height / 2 - base
    })
    const rows = Array.from(timeline.querySelectorAll<HTMLElement>('[data-toc-row]'))
      .filter((row) => spy.active.includes(row.dataset.tocRow ?? ''))
      .map((row) => row.getBoundingClientRect())
    const nav = navRef.current
    const navDesplazable = !!nav && nav.scrollHeight > nav.clientHeight
    const target = navDesplazable
      ? ((spy.activeChild ? timeline.querySelector<HTMLElement>(`a[href="#${CSS.escape(spy.activeChild)}"]`) : null) ??
        timeline.querySelector<HTMLElement>(`[data-toc-row="${CSS.escape(spy.active[0] ?? '')}"]`))
      : null
    const navRect = nav && target ? nav.getBoundingClientRect() : null
    const targetRect = target ? target.getBoundingClientRect() : null
    const navScrollTop = nav ? nav.scrollTop : 0
    const navClientHeight = nav ? nav.clientHeight : 0
    centrosRef.current = { centers, alto: timelineRect.height }

    // Escrituras.
    pintarAvance()
    const highlight = highlightRef.current
    if (!highlight || lastActiveIndex < 0 || centers.length === 0) return
    if (rows.length === 0) {
      highlight.style.opacity = '0'
      return
    }
    const top = Math.min(...rows.map((rect) => rect.top)) - timelineRect.top
    const bottom = Math.max(...rows.map((rect) => rect.bottom)) - timelineRect.top
    highlight.style.top = `${top}px`
    highlight.style.height = `${bottom - top}px`
    highlight.style.opacity = '1'

    // El índice sigue a la lectura: si el tema (o apartado) en curso queda fuera de la parte
    // visible del índice, lo desplaza. Solo mueve el índice (nav.scrollTo), nunca la página.
    if (!nav || !navRect || !targetRect) return
    const margin = 56
    if (targetRect.top < navRect.top + margin || targetRect.bottom > navRect.bottom - margin) {
      const offset = targetRect.top - navRect.top - navClientHeight / 2 + targetRect.height / 2
      nav.scrollTo({ top: navScrollTop + offset, behavior: 'smooth' })
    }
  }, [lastActiveIndex, spy.active, spy.activeChild, layoutTick, pintarAvance])

  const handleClick = (event: React.MouseEvent, id: string) => {
    event.preventDefault()
    setMobileOpen(false)
    goTo(id)
  }

  if (variant === 'sidebar') {
    return (
      <nav
        ref={navRef}
        aria-label="Índice de la guía"
        className="sticky hidden flex-col gap-4 overflow-y-auto pt-1 pr-1 pb-6 pl-2 [scrollbar-width:none] xl:flex [&::-webkit-scrollbar]:hidden"
        style={{
          top: spy.headerHeight + 24,
          // Cabe entero entre la cabecera y el borde inferior de la pantalla.
          maxHeight: `calc(100vh - ${spy.headerHeight + 40}px)`,
          // Sin barra de scroll: los bordes se difuminan cuando hay más índice por ese lado.
          maskImage: fadeMask(fade),
          WebkitMaskImage: fadeMask(fade),
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold tracking-wider text-[#7D8A96] uppercase">Índice</span>
          {/* El número lo escribe pintarAvance (sin pintar el índice entero en cada scroll). */}
          <span ref={porcentajeRef} className="text-[11px] font-semibold text-[#7D8A96] tabular-nums">
            0%
          </span>
        </div>

        <div ref={timelineRef} className="relative pl-5">
          <div className="absolute top-1 bottom-1 left-[5px] w-0.5 overflow-hidden rounded-full bg-[#EAE4E2]" aria-hidden>
            <div ref={fillRef} className="h-0 w-full rounded-full bg-[#E8A598] transition-[height] duration-200 ease-out" />
          </div>
          {/* Un solo recuadro que abarca todos los apartados en curso (pueden ser dos lado a lado) */}
          <div
            ref={highlightRef}
            className="pointer-events-none absolute right-0 left-5 rounded-xl bg-white opacity-0 shadow-sm ring-1 ring-[#EAE4E2] transition-[top,height,opacity] duration-300 ease-out"
            aria-hidden
          />

          <ol className="flex flex-col gap-0.5">
            {items.map((item, index) => {
              const isActive = spy.active.includes(item.id)
              const isPassed = firstActiveIndex >= 0 && index < firstActiveIndex
              const showChildren = isActive && item.children && item.children.length > 0
              return (
                <li key={item.id} className="relative">
                  <span
                    data-toc-dot
                    className={`absolute top-[13px] -left-5 z-10 h-3 w-3 rounded-full border-2 transition-all duration-300 ${
                      isActive
                        ? 'scale-110 border-[#E8A598] bg-[#E8A598] shadow-[0_0_0_4px_rgba(232,165,152,0.2)]'
                        : isPassed
                          ? 'border-[#E8A598] bg-white'
                          : 'border-[#D5CFCB] bg-[#FAF7F4]'
                    }`}
                    aria-hidden
                  />
                  <a
                    href={`#${item.id}`}
                    onClick={(event) => handleClick(event, item.id)}
                    data-toc-row={item.id}
                    aria-current={isActive ? 'location' : undefined}
                    className={`relative flex items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] leading-tight transition-colors ${
                      isActive ? 'font-bold text-[#2C3E50]' : 'text-[#7D8A96] hover:text-[#2C3E50]'
                    }`}
                  >
                    <span className={`material-symbols-outlined relative text-[17px] ${isActive ? 'text-[#E8A598]' : ''}`}>{item.icon}</span>
                    <span className="relative">{item.label}</span>
                  </a>

                  {/* Subíndice con CSS puro (grid 0fr → 1fr). NO usar height: 'auto' de framer-motion:
                      para medirlo llama a window.scrollTo(0, y) y eso cancela el scroll suave de los
                      saltos (el subíndice se abre/cierra justo mientras la página se desplaza). */}
                  {item.children && item.children.length > 0 ? (
                    <div
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                        showChildren ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                      inert={!showChildren}
                      onTransitionEnd={(event) => {
                        if (event.propertyName === 'grid-template-rows') setLayoutTick((tick) => tick + 1)
                      }}
                    >
                      <ol className="ml-4 flex min-h-0 flex-col overflow-hidden border-l border-[#EAE4E2]">
                        {item.children?.map((child) => {
                          const childActive = spy.activeChild === child.id
                          return (
                            <li key={child.id}>
                              <a
                                href={`#${child.id}`}
                                onClick={(event) => handleClick(event, child.id)}
                                aria-current={childActive ? 'location' : undefined}
                                className={`-ml-px flex items-center gap-2 border-l-2 py-[3px] pr-2 pl-3 text-xs transition-colors ${
                                  childActive
                                    ? 'border-[#2C3E50] font-semibold text-[#2C3E50]'
                                    : 'border-transparent text-[#7D8A96] hover:text-[#2C3E50]'
                                }`}
                              >
                                {child.color ? (
                                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: child.color }} />
                                ) : null}
                                <span className="truncate">{child.label}</span>
                              </a>
                            </li>
                          )
                        })}
                      </ol>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ol>
        </div>

        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className={`flex w-fit items-center gap-1 rounded-full border border-[#EAE4E2] bg-white px-3 py-1.5 text-xs font-semibold text-[#2C3E50] transition-all hover:border-[#E8A598] ${
            arriba ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">arrow_upward</span>
          Volver arriba
        </button>
      </nav>
    )
  }

  // Móvil y tablet: barra flotante con la sección actual
  return (
      <div className="sticky z-40 -mx-4 px-4 xl:hidden" style={{ top: spy.headerHeight + 8 }}>
        <div ref={barRef} className="relative">
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            className="relative flex w-full items-center gap-2 overflow-hidden rounded-2xl border border-[#EAE4E2] bg-white/95 px-4 py-2.5 text-left shadow-sm backdrop-blur"
          >
            <span className="material-symbols-outlined text-[18px] text-[#E8A598]">{current?.icon ?? 'toc'}</span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[#2C3E50]">{current?.label}</span>
            {/* Porcentaje y barrita: los escribe pintarAvance (sin pintar la barra en cada scroll). */}
            <span ref={porcentajeRef} className="text-xs font-semibold text-[#7D8A96] tabular-nums">
              0%
            </span>
            <span className={`material-symbols-outlined text-[#7D8A96] transition-transform ${mobileOpen ? 'rotate-180' : ''}`}>expand_more</span>
            <span ref={barraAvanceRef} className="absolute bottom-0 left-0 h-0.5 w-0 bg-[#E8A598] transition-[width] duration-150" />
          </button>

          <AnimatePresence>
            {mobileOpen ? (
              <motion.ol
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="absolute inset-x-0 top-full mt-2 flex max-h-[60vh] flex-col gap-0.5 overflow-y-auto rounded-2xl border border-[#EAE4E2] bg-white p-2 shadow-xl"
              >
                {items.map((item) => {
                  const isActive = spy.active.includes(item.id)
                  return (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        onClick={(event) => handleClick(event, item.id)}
                        className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm ${
                          isActive ? 'bg-[#E8A598]/15 font-bold text-[#2C3E50]' : 'text-[#2C3E50]'
                        }`}
                      >
                        <span className={`material-symbols-outlined text-[18px] ${isActive ? 'text-[#E8A598]' : 'text-[#7D8A96]'}`}>{item.icon}</span>
                        {item.label}
                      </a>
                    </li>
                  )
                })}
              </motion.ol>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
  )
}

// Accesos rápidos del banner: los mismos apartados que el índice, con desplazamiento suave.
export function GuideSectionChips({ items }: { items: GuideTocItem[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <a
          key={item.id}
          href={`#${item.id}`}
          onClick={(event) => {
            event.preventDefault()
            goTo(item.id)
          }}
          className="flex items-center gap-1.5 rounded-full border border-[#EAE4E2] bg-white/80 px-3 py-1.5 text-xs font-semibold text-[#2C3E50] transition-colors hover:border-[#E8A598] hover:text-[#B5655A]"
        >
          <span className="material-symbols-outlined text-[15px] text-[#E8A598]">{item.icon}</span>
          {item.label}
        </a>
      ))}
    </div>
  )
}
