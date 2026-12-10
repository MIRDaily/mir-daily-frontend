'use client'

/* ════════════════════════════════════════════════════════════════════════
   Morph de la hoja del simulacro a la pantalla de la primera pregunta. Copia
   del de la app (morph_hoja.dart).

   La entrada (`EntradaSimulacro`) deja la hoja alzada y quieta en un
   rectángulo. Aquí ese rectángulo es una ventana que crece con un muelle
   hasta ocupar toda la pantalla. Dentro, la pregunta ya está maquetada a
   tamaño completo y se ve en miniatura, escalada a la ventana:

     0,00 – 0,30  la cara de la hoja (cabecera, burbujas) se funde
     0,10 – 0,65  la pregunta pasa de desenfocada a nítida
     0,12 – 0,55  y aparece
     0,30 – 0,90  el papel blanco toma el color del fondo
     0,50 – 0,95  se van el borde de tinta y la sombra dura

   La ventana crece todo el rato con un muelle que se pasa un pelo y vuelve,
   así que aterriza en vez de pararse en seco.

   En la web, la «ventana» es la propia página: se escala con `transform` y
   se recorta con `clip-path`; la sombra y el papel (debajo) y la cara de la hoja con
   el borde (encima) se pintan en dos lienzos fijos. Sin `desde`, no hace
   nada: el envoltorio está SIEMPRE montado y con la misma forma, para no
   volver a montar la página a mitad de transición.
═══════════════════════════════════════════════════════════════════════════ */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { ACENTO_SIMULACRO, ANCHO_HOJA, BORDE_HOJA, RADIO_HOJA, SOMBRA_HOJA, pintarCaraHoja } from '@/lib/animaciones/hojaSimulacro'
import {
  TINTA,
  clamp01,
  conAlfaColor,
  curva,
  lerpRect,
  mezcla,
  muelle,
  prepararLienzo,
  rellenarRrect,
  rrect,
  trazarRrect,
} from '@/lib/animaciones/lienzo'
import type { SalidaHoja } from './EntradaSimulacro'

/** Lo que dura el morph, en segundos. */
const DURACION = 0.62

const tramo = (p: number, desde: number, hasta: number) => clamp01((p - desde) / (hasta - desde))

/** Un rectángulo redondeado como camino SVG, para `clip-path: path()`. */
function caminoRrect(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  const n = (v: number) => Math.round(v * 100) / 100
  return [
    `M${n(x + rr)} ${n(y)}`,
    `H${n(x + w - rr)}`,
    `A${n(rr)} ${n(rr)} 0 0 1 ${n(x + w)} ${n(y + rr)}`,
    `V${n(y + h - rr)}`,
    `A${n(rr)} ${n(rr)} 0 0 1 ${n(x + w - rr)} ${n(y + h)}`,
    `H${n(x + rr)}`,
    `A${n(rr)} ${n(rr)} 0 0 1 ${n(x)} ${n(y + h - rr)}`,
    `V${n(y + rr)}`,
    `A${n(rr)} ${n(rr)} 0 0 1 ${n(x + rr)} ${n(y)}`,
    'Z',
  ].join(' ')
}

type Props = {
  /** Dónde quedó la hoja alzada. Null: sin morph. */
  desde: SalidaHoja | null
  /** Color del fondo de la página: el papel acaba en él. */
  fondo: string
  /** El morph ha terminado: quien lo monta debe poner `desde` a null. */
  alAcabar: () => void
  acento?: string
  children: ReactNode
}

export default function MorphHoja({ desde, fondo, alAcabar, acento = ACENTO_SIMULACRO, children }: Props) {
  const capaRef = useRef<HTMLDivElement>(null)
  const contenidoRef = useRef<HTMLDivElement>(null)
  const sombraRef = useRef<HTMLCanvasElement>(null)
  const encimaRef = useRef<HTMLCanvasElement>(null)
  const alAcabarRef = useRef(alAcabar)
  useEffect(() => {
    alAcabarRef.current = alAcabar
  })

  // useLayoutEffect: el primer fotograma tiene que estar puesto antes de que
  // el navegador pinte, o se vería un instante la página entera.
  useLayoutEffect(() => {
    if (!desde) return
    const capa = capaRef.current
    const contenido = contenidoRef.current
    const sombra = sombraRef.current
    const encima = encimaRef.current
    if (!capa || !contenido || !sombra || !encima) {
      alAcabarRef.current()
      return
    }

    const limpiar = () => {
      capa.style.transform = ''
      capa.style.transformOrigin = ''
      capa.style.clipPath = ''
      capa.style.backgroundColor = ''
      capa.style.pointerEvents = ''
      contenido.style.opacity = ''
      contenido.style.filter = ''
    }

    limpiar()
    // Dónde está la página sin transformar, y la pantalla entera a la que crece.
    const c0 = capa.getBoundingClientRect()
    const lleno = { left: 0, top: 0, width: document.documentElement.clientWidth, height: window.innerHeight }
    const d = desde.rect
    // Píxeles por unidad de hoja al empezar: con eso, el borde y la sombra
    // miden lo mismo que en el dibujo de la entrada.
    const s0 = d.width / ANCHO_HOJA

    const pintar = (p: number) => {
      const crece = p >= 1 ? 1 : muelle(140, 0.8, p * DURACION)
      const rect = lerpRect(d, lleno, crece)
      const radio = RADIO_HOJA * s0 * clamp01(1 - crece)
      const escala = rect.width / lleno.width

      const aparece = curva.easeOut(tramo(p, 0.12, 0.55))
      const desenfoque = 7 * (1 - curva.easeOut(tramo(p, 0.1, 0.65)))
      const cara = 1 - curva.easeIn(tramo(p, 0, 0.3))
      const marco = 1 - tramo(p, 0.5, 0.95)

      // La página, en miniatura dentro de la ventana: la pantalla entera
      // (lleno) se lleva al rectángulo de la ventana.
      const tx = rect.left + (c0.left - lleno.left) * escala - c0.left
      const ty = rect.top + (c0.top - lleno.top) * escala - c0.top
      capa.style.transformOrigin = '0 0'
      capa.style.transform = `translate(${tx}px, ${ty}px) scale(${escala})`
      capa.style.pointerEvents = 'none'
      // El recorte va en coordenadas de la página sin escalar: la pantalla
      // empieza en (-c0.left, -c0.top) y la ventana mide su ancho.
      capa.style.clipPath = `path('${caminoRrect(
        lleno.left - c0.left,
        lleno.top - c0.top,
        lleno.width,
        rect.height / escala,
        radio / escala,
      )}')`
      contenido.style.opacity = String(aparece)
      contenido.style.filter = desenfoque > 0.05 ? `blur(${desenfoque}px)` : ''

      // Debajo: la sombra dura y el papel. El papel va aquí y no de fondo de
      // la página porque la página puede ser más corta que la ventana: por
      // debajo asomaría la sombra.
      const rs = prepararLienzo(sombra)
      if (rs) {
        if (marco > 0) {
          rellenarRrect(
            rs.c,
            rect.left + SOMBRA_HOJA.x * s0,
            rect.top + SOMBRA_HOJA.y * s0,
            rect.width,
            rect.height,
            radio,
            conAlfaColor(TINTA, marco),
          )
        }
        // El papel blanco toma el color del fondo y, al final, deja ver el
        // de la página (con sus manchas de color).
        const papelAlfa = 1 - tramo(p, 0.9, 1)
        if (papelAlfa > 0) {
          // Sin alfa mientras la sombra está debajo: si no, se transparentaría.
          rs.c.save()
          rs.c.beginPath()
          rrect(rs.c, rect.left, rect.top, rect.width, rect.height, radio)
          rs.c.clip()
          rs.c.clearRect(rect.left, rect.top, rect.width, rect.height)
          rs.c.restore()
          rellenarRrect(rs.c, rect.left, rect.top, rect.width, rect.height, radio, mezcla('#ffffff', fondo, tramo(p, 0.3, 0.9), papelAlfa))
        }
      }

      // Encima: la cara de la hoja, crecida con la ventana, y el borde de tinta.
      const re = prepararLienzo(encima)
      if (re) {
        const c = re.c
        if (cara > 0) {
          c.save()
          c.beginPath()
          rrect(c, rect.left, rect.top, rect.width, rect.height, radio)
          c.clip()
          c.globalAlpha = cara
          c.translate(rect.left, rect.top)
          pintarCaraHoja(c, desde.t, rect.width / ANCHO_HOJA, acento)
          c.restore()
        }
        if (marco > 0) {
          trazarRrect(c, rect.left, rect.top, rect.width, rect.height, radio, conAlfaColor(TINTA, marco), BORDE_HOJA * s0)
        }
      }
    }

    pintar(0)
    let raf = 0
    let inicio: number | null = null
    const fotograma = (ahora: number) => {
      if (inicio == null) inicio = ahora
      const p = clamp01((ahora - inicio) / (DURACION * 1000))
      if (p < 1) {
        pintar(p)
        raf = requestAnimationFrame(fotograma)
        return
      }
      limpiar()
      alAcabarRef.current()
    }
    raf = requestAnimationFrame(fotograma)
    return () => {
      cancelAnimationFrame(raf)
      limpiar()
    }
  }, [desde, fondo, acento])

  const activo = desde != null

  return (
    <>
      {activo ? (
        <canvas ref={sombraRef} aria-hidden className="pointer-events-none fixed inset-0 z-[5] h-full w-full" />
      ) : null}
      <div ref={capaRef} className="relative z-10">
        <div ref={contenidoRef}>{children}</div>
      </div>
      {activo ? (
        <canvas ref={encimaRef} aria-hidden className="pointer-events-none fixed inset-0 z-20 h-full w-full" />
      ) : null}
    </>
  )
}
