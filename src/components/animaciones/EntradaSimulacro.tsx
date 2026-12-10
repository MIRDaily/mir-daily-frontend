'use client'

/* ════════════════════════════════════════════════════════════════════════
   La entrada al examen: lo que se ve entre «Generar simulacro» y la primera
   pregunta. Copia de la de la app (entrada_simulacro.dart).

   No es una carga que se esconde si va rápida: el creador responde en medio
   segundo y así no se vería nada. Es un momento corto con final propio, la
   hoja del simulacro (ver lib/animaciones/hojaSimulacro.ts):

     · Sale siempre, en cuanto se pulsa «Generar», mientras se piden las
       preguntas.
     · Termina cuando las preguntas están listas Y el lápiz ha marcado la
       primera burbuja (0,75 s). Si las preguntas tardan más, la hoja sigue
       en bucle hasta que lleguen.
     · Al terminar, el lápiz se va volando y la hoja se endereza y se alza.
       Entonces avisa con `alTerminar`, que dice dónde ha quedado la hoja, y
       la página la convierte en la primera pregunta (`MorphHoja`).
     · Un clic se la salta en cuanto hay preguntas.
     · Si a los 8 s aún no han llegado, lo dice y ofrece «Cancelar». El sitio
       de ese aviso está reservado desde el principio: al aparecer no se
       mueve nada.
     · Con «reducir movimiento» no hay entrada: un fotograma quieto mientras
       carga y se pasa a la primera pregunta en cuanto llegan.
═══════════════════════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  BASE_HOJA,
  FOTOGRAMA_QUIETO_HOJA,
  HOJA_SALIDA_HASTA,
  VUELTA_HOJA,
  pintarHoja,
  rectHojaAlzada,
} from '@/lib/animaciones/hojaSimulacro'
import { clamp01, curva, enCaja, prepararLienzo, type Rect } from '@/lib/animaciones/lienzo'
import { prefiereQuieto } from '@/lib/animaciones/preferencia'

/** Lo mínimo que dura la entrada antes de empezar a salir: lo que tarda el lápiz en marcar la primera burbuja. */
const ENTRADA_MINIMA = 0.75
/** Lo que dura la salida (el lápiz se va y la hoja se endereza y se alza). */
const SALIDA_DUR = 0.32
/** Si a estas alturas no han llegado las preguntas, la entrada avisa de que tarda más de lo normal. */
const AVISO_LENTA_MS = 8000

/** Dónde ha quedado la hoja al acabar la entrada, para seguir desde ahí. */
export type SalidaHoja = {
  /** La hoja alzada, en coordenadas de la ventana. */
  rect: Rect
  /** Segundo del bucle en que se paró: dice qué burbujas estaban marcadas. */
  t: number
}

type Props = {
  /** Las preguntas ya están listas: en cuanto se pueda, sale. */
  listo: boolean
  /** Hay que pasar a la primera pregunta. Se llama una sola vez (null con «reducir movimiento»: sin morph). */
  alTerminar: (salida: SalidaHoja | null) => void
  /** El usuario se cansa de esperar. Sin él, el aviso sale sin botón. */
  alCancelar?: () => void
  titulo: string
  detalle?: string | null
}

export default function EntradaSimulacro({ listo, alTerminar, alCancelar, titulo, detalle }: Props) {
  const lienzoRef = useRef<HTMLCanvasElement>(null)
  const textoRef = useRef<HTMLDivElement>(null)
  const listoRef = useRef(listo)
  const saltarRef = useRef(false)
  const avisadoRef = useRef(false)
  const alTerminarRef = useRef(alTerminar)
  const [lenta, setLenta] = useState(false)

  useEffect(() => {
    listoRef.current = listo
    alTerminarRef.current = alTerminar
  })

  const avisar = (salida: SalidaHoja | null) => {
    if (avisadoRef.current) return
    avisadoRef.current = true
    alTerminarRef.current(salida)
  }

  useEffect(() => {
    const id = window.setTimeout(() => setLenta(true), AVISO_LENTA_MS)
    return () => window.clearTimeout(id)
  }, [])

  // Con «reducir movimiento»: en cuanto hay preguntas, a la primera, sin morph.
  useEffect(() => {
    if (!listo || !prefiereQuieto()) return
    const id = window.setTimeout(() => avisar(null), 0)
    return () => window.clearTimeout(id)
  }, [listo])

  useEffect(() => {
    const lienzo = lienzoRef.current
    if (!lienzo) return

    const dibujar = (t: number, salida: number) => {
      const r = prepararLienzo(lienzo)
      if (r) enCaja(r.c, r.w, r.h, BASE_HOJA.w, BASE_HOJA.h, (c) => pintarHoja(c, t, { salida }))
    }

    if (prefiereQuieto()) {
      dibujar(FOTOGRAMA_QUIETO_HOJA, 0)
      const ro = new ResizeObserver(() => dibujar(FOTOGRAMA_QUIETO_HOJA, 0))
      ro.observe(lienzo)
      return () => ro.disconnect()
    }

    let raf = 0
    let inicio: number | null = null
    let parada: number | null = null
    let salidaDesde = 0

    const fotograma = (ahora: number) => {
      if (inicio == null) inicio = ahora
      const segundos = (ahora - inicio) / 1000

      // Empieza la salida si ya se puede: hay preguntas, ha pasado lo mínimo
      // (o se ha hecho clic para saltar) y la hoja de arriba no se está
      // entregando.
      if (parada == null && listoRef.current && (saltarRef.current || segundos >= ENTRADA_MINIMA)) {
        const t = segundos % VUELTA_HOJA
        if (t < HOJA_SALIDA_HASTA) {
          parada = t
          salidaDesde = ahora
        }
      }

      if (parada == null) {
        dibujar(segundos % VUELTA_HOJA, 0)
        raf = requestAnimationFrame(fotograma)
        return
      }

      const e = clamp01((ahora - salidaDesde) / (SALIDA_DUR * 1000))
      dibujar(parada, e)
      if (textoRef.current) textoRef.current.style.opacity = String(1 - curva.easeOut(clamp01(e * 2.2)))
      if (e < 1) {
        raf = requestAnimationFrame(fotograma)
        return
      }
      const caja = lienzo.getBoundingClientRect()
      const r = rectHojaAlzada(caja.width, caja.height)
      avisar({ rect: { left: caja.left + r.left, top: caja.top + r.top, width: r.width, height: r.height }, t: parada })
    }
    raf = requestAnimationFrame(fotograma)
    return () => cancelAnimationFrame(raf)
  }, [])

  const verAviso = lenta && !listo

  return (
    <motion.div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#FAF7F4] px-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      onClick={() => {
        saltarRef.current = true
      }}
    >
      <div className="flex w-full max-w-[340px] flex-col items-center text-center">
        <canvas
          ref={lienzoRef}
          role="img"
          aria-label="Un lápiz rellena una hoja de respuestas del MIR"
          className="block w-full"
          style={{ aspectRatio: `${BASE_HOJA.w} / ${BASE_HOJA.h}` }}
        />
        <div ref={textoRef} className="mt-[22px]" aria-live="polite">
          <p className="text-[19px] font-black tracking-[-0.2px] text-[#2C3E50]">{titulo}</p>
          {detalle ? <p className="mt-1.5 text-sm leading-[1.35] text-[#7D8A96]">{detalle}</p> : null}
          <AvisoDeQueTarda ver={verAviso} etiqueta="Cancelar" alPulsar={alCancelar} />
        </div>
      </div>
    </motion.div>
  )
}

/** «Está tardando más de lo normal» y un botón. Ocupa su sitio siempre, invisible hasta que hace falta. */
export function AvisoDeQueTarda({
  ver,
  etiqueta,
  alPulsar,
}: {
  ver: boolean
  etiqueta: string
  alPulsar?: () => void
}) {
  return (
    <div
      className="mt-4 flex flex-col items-center"
      style={{ opacity: ver ? 1 : 0, transition: 'opacity 300ms ease-out', pointerEvents: ver ? 'auto' : 'none' }}
      aria-hidden={!ver}
    >
      <p className="text-[13px] text-[#7D8A96]">Está tardando más de lo normal</p>
      <button
        type="button"
        tabIndex={ver ? 0 : -1}
        onClick={(e) => {
          e.stopPropagation()
          alPulsar?.()
        }}
        className="mt-2.5 rounded-xl border-2 border-[#EAE4E2] bg-white px-4 py-1.5 text-sm font-bold text-[#7D8A96] transition-colors hover:border-[#2c3e50] hover:text-[#2C3E50]"
        style={{ visibility: alPulsar ? 'visible' : 'hidden' }}
      >
        {etiqueta}
      </button>
    </div>
  )
}
