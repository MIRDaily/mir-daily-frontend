'use client'

/* ════════════════════════════════════════════════════════════════════════
   La entrada al estudio de un mazo: lo que se ve entre «Estudiar» y la
   primera pregunta. Copia de la de la app (entrada_mazo.dart), hermana de la
   entrada al examen, con la baraja del mazo (lib/animaciones/barajaMazo.ts):

     · Sale siempre, en cuanto se abre la sesión, mientras se pide la primera
       pregunta. La baraja se mezcla en bucle.
     · Termina cuando la pregunta ha llegado Y la baraja se ha mezclado una
       vez entera (0,98 s), y solo con la baraja cuadrada: no se saca una
       carta a mitad de mezcla.
     · Al terminar, la carta de arriba se levanta, se da la vuelta (por
       delante es la ficha de puntos de la pregunta, aún sin texto) y vuela
       con un muelle hasta la tarjeta de la primera pregunta (`destino`),
       mientras el fondo se va. Allí avisa con `alTerminar(true)`: la página
       enseña la tarjeta de verdad, que mide y se dibuja igual, y le funde el
       texto encima.
     · Si no hay a dónde volar (no había preguntas que repasar), la carta se
       levanta y la entrada se funde: `alTerminar(false)`.
     · Un clic la adelanta en cuanto hay pregunta.
     · Si a los 8 s no ha llegado nada, lo dice y deja volver (`alCancelar`).
     · Con «reducir movimiento» no hay entrada: un fotograma quieto mientras
       carga y se pasa a la pregunta en cuanto llega.
═══════════════════════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ALTO_CARTA,
  ANCHO_CARTA,
  BASE_BARAJA,
  BORDE_CARTA,
  FOTOGRAMA_QUIETO_BARAJA,
  RADIO_CARTA,
  SOMBRA_CARTA,
  VUELTA_BARAJA,
  barajaCuadrada,
  cartaDeArriba,
  pintarBaraja,
  pintarDorsoCarta,
  type PaletaBaraja,
} from '@/lib/animaciones/barajaMazo'
import {
  APAGADO,
  TINTA,
  avance,
  conAlfa,
  curva,
  enCaja,
  lerp,
  lerpRect,
  muelle,
  prepararLienzo,
  rellenarRrect,
  rrect,
  tenido,
  trazarRrect,
  type Ctx,
  type Rect,
} from '@/lib/animaciones/lienzo'
import { prefiereQuieto } from '@/lib/animaciones/preferencia'
import { AvisoDeQueTarda } from './EntradaSimulacro'

/** Lo mínimo que dura la entrada antes de sacar la carta: una mezcla entera. */
const ENTRADA_MINIMA = 0.98
/** Lo que dura la salida: levantar, dar la vuelta y volar (segundos). */
const SALIDA_DUR = 0.9
const AVISO_LENTA_MS = 8000

// Tramos de la salida, en segundos.
const ALZA_HASTA = 0.15
const GIRA_HASTA = 0.4
const VUELA_DUR = 0.5

/** La tarjeta de la pregunta de la web: borde de 2 px, sombra dura de 6 px y la trama de puntos de `trackerPaper`. */
const BORDE_FINAL = 2
const SOMBRA_FINAL = 6
const PUNTO_PASO = 15
const PUNTO_INICIO = 2 + 3 + 7.5

/** Un muelle un poco amortiguado (se pasa un ~3 % y vuelve), quieto al acabar el vuelo. */
const crece = (p: number) => (p >= 1 ? 1 : muelle(210, 0.74, p * VUELA_DUR))

/** Dónde está y cómo es la tarjeta de la primera pregunta. */
export type DestinoCarta = { rect: Rect; radio: number; relleno: number }

type Props = {
  /** La primera pregunta ya ha llegado (o se sabe que no hay ninguna). */
  listo: boolean
  /** Dónde está la tarjeta de la primera pregunta. Se pregunta en cada fotograma del vuelo. Null: no hay. */
  destino: () => DestinoCarta | null
  /** Se llama una sola vez: true si la carta ha volado hasta su sitio (toca fundir el texto), false si no. */
  alTerminar: (volo: boolean) => void
  /** El usuario se cansa de esperar (botón «Volver» del aviso de que tarda). */
  alCancelar?: () => void
  paleta: PaletaBaraja
  titulo: string
  detalle?: string | null
}

type Sacada = {
  /** Dónde estaba en la baraja (centro, en la ventana). */
  cx: number
  cy: number
  w: number
  h: number
  giro: number
  /** Píxeles por unidad del dibujo de la baraja. */
  k: number
  /** Dónde queda tras darse la vuelta, antes de volar. */
  alzada: Rect
  /** La tarjeta de la primera pregunta. Se pone al día en cada fotograma. */
  destino: DestinoCarta | null
}

export default function EntradaMazo({ listo, destino, alTerminar, alCancelar, paleta, titulo, detalle }: Props) {
  const fondoRef = useRef<HTMLDivElement>(null)
  const barajaRef = useRef<HTMLCanvasElement>(null)
  const textoRef = useRef<HTMLDivElement>(null)
  const sacadaRef = useRef<HTMLCanvasElement>(null)
  const listoRef = useRef(listo)
  const destinoRef = useRef(destino)
  const alTerminarRef = useRef(alTerminar)
  const paletaRef = useRef(paleta)
  const saltarRef = useRef(false)
  const avisadoRef = useRef(false)
  const [lenta, setLenta] = useState(false)

  useEffect(() => {
    listoRef.current = listo
    destinoRef.current = destino
    alTerminarRef.current = alTerminar
    paletaRef.current = paleta
  })

  const avisar = (volo: boolean) => {
    if (avisadoRef.current) return
    avisadoRef.current = true
    alTerminarRef.current(volo)
  }

  useEffect(() => {
    const id = window.setTimeout(() => setLenta(true), AVISO_LENTA_MS)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    if (!listo || !prefiereQuieto()) return
    const id = window.setTimeout(() => avisar(false), 0)
    return () => window.clearTimeout(id)
  }, [listo])

  useEffect(() => {
    const lienzo = barajaRef.current
    const lienzoSacada = sacadaRef.current
    if (!lienzo || !lienzoSacada) return

    const dibujarBaraja = (t: number, sinCartaDeArriba: boolean, opacidad: number) => {
      const r = prepararLienzo(lienzo)
      if (r) {
        enCaja(r.c, r.w, r.h, BASE_BARAJA.w, BASE_BARAJA.h, (c) =>
          pintarBaraja(c, t, { paleta: paletaRef.current, sinCartaDeArriba, opacidad }),
        )
      }
    }

    if (prefiereQuieto()) {
      dibujarBaraja(FOTOGRAMA_QUIETO_BARAJA, false, 1)
      const ro = new ResizeObserver(() => dibujarBaraja(FOTOGRAMA_QUIETO_BARAJA, false, 1))
      ro.observe(lienzo)
      return () => ro.disconnect()
    }

    let raf = 0
    let inicio: number | null = null
    let parada: number | null = null
    let salidaDesde = 0
    let sacada: Sacada | null = null

    const empezarSalida = (t: number, ahora: number) => {
      parada = t
      salidaDesde = ahora
      const caja = lienzo.getBoundingClientRect()
      const k = caja.width / BASE_BARAJA.w
      const arriba = cartaDeArriba()
      const w = ANCHO_CARTA * k
      const h = ALTO_CARTA * k
      const ancho = document.documentElement.clientWidth
      sacada = {
        cx: caja.left + arriba.x * k,
        cy: caja.top + arriba.y * k,
        w,
        h,
        giro: arriba.giro,
        k,
        alzada: {
          left: ancho / 2 - (w * 1.5) / 2,
          top: caja.top + caja.height * 0.4 - (h * 1.5) / 2,
          width: w * 1.5,
          height: h * 1.5,
        },
        destino: destinoRef.current(),
      }
    }

    const fotograma = (ahora: number) => {
      if (inicio == null) inicio = ahora
      const segundos = (ahora - inicio) / 1000

      // Saca la carta si ya se puede: hay pregunta, se ha mezclado una vez
      // (o se ha hecho clic para adelantar) y la baraja está cuadrada.
      if (parada == null && listoRef.current && (saltarRef.current || segundos >= ENTRADA_MINIMA)) {
        const t = segundos % VUELTA_BARAJA
        if (barajaCuadrada(t)) empezarSalida(t, ahora)
      }

      if (parada == null || !sacada) {
        dibujarBaraja(segundos % VUELTA_BARAJA, false, 1)
        raf = requestAnimationFrame(fotograma)
        return
      }

      const e = Math.min(SALIDA_DUR, (ahora - salidaDesde) / 1000)
      // El destino se pone al día en cada fotograma, por si se mueve.
      const d = destinoRef.current()
      if (d) sacada.destino = d
      // Si al acabar de darse la vuelta sigue sin haber a dónde ir, se
      // termina sin vuelo.
      if (!sacada.destino && e >= GIRA_HASTA) {
        avisar(false)
        return
      }

      dibujarBaraja(parada, true, 1 - avance(e, 0.12, 0.25))
      if (textoRef.current) textoRef.current.style.opacity = String(1 - avance(e, 0, 0.22))
      if (fondoRef.current) {
        const alfa = sacada.destino
          ? 1 - curva.easeOut(avance(e, GIRA_HASTA, 0.3))
          : 1 - avance(e, 0.12, 0.28)
        fondoRef.current.style.opacity = String(alfa)
      }
      const rs = prepararLienzo(lienzoSacada)
      if (rs) pintarSacada(rs.c, e, sacada, paletaRef.current)

      if (e >= SALIDA_DUR) {
        avisar(sacada.destino != null)
        return
      }
      raf = requestAnimationFrame(fotograma)
    }
    raf = requestAnimationFrame(fotograma)
    return () => cancelAnimationFrame(raf)
  }, [])

  const verAviso = lenta && !listo

  return (
    <motion.div
      className="fixed inset-0 z-[60]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      onClick={() => {
        saltarRef.current = true
      }}
    >
      <div ref={fondoRef} className="absolute inset-0 flex items-center justify-center bg-[#FAF7F4] px-8">
        <div className="flex w-full max-w-[340px] flex-col items-center text-center">
          <canvas
            ref={barajaRef}
            role="img"
            aria-label="Se baraja el mazo"
            className="block w-full"
            style={{ aspectRatio: `${BASE_BARAJA.w} / ${BASE_BARAJA.h}` }}
          />
          <div ref={textoRef} className="mt-[22px]" aria-live="polite">
            <p className="text-[19px] font-black tracking-[-0.2px] text-[#2C3E50]">{titulo}</p>
            {detalle ? <p className="mt-1.5 text-sm leading-[1.35] text-[#7D8A96]">{detalle}</p> : null}
            <AvisoDeQueTarda ver={verAviso} etiqueta="Volver" alPulsar={alCancelar} />
          </div>
        </div>
      </div>
      <canvas ref={sacadaRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
    </motion.div>
  )
}

const escalado = (r: Rect, f: number): Rect => ({
  left: r.left + (r.width * (1 - f)) / 2,
  top: r.top + (r.height * (1 - f)) / 2,
  width: r.width * f,
  height: r.height * f,
})

const desplazado = (r: Rect, dy: number): Rect => ({ ...r, top: r.top + dy })

/** La carta que se saca: se levanta, se da la vuelta y vuela a su sitio. `e` en segundos de salida. */
function pintarSacada(c: Ctx, e: number, s: Sacada, paleta: PaletaBaraja) {
  const b = s.destino
  const enBaraja: Rect = { left: s.cx - s.w / 2, top: s.cy - s.h / 2, width: s.w, height: s.h }
  const radio0 = RADIO_CARTA * s.k
  const borde0 = BORDE_CARTA * s.k
  const sombra0 = SOMBRA_CARTA.x * s.k
  const levantada = escalado(desplazado(enBaraja, -16 * s.k), 1.06)

  let rect: Rect
  let giro = 0
  let volteo = 1
  let cara = false
  let esqueleto = 1
  let alfa = 1
  let radio: number
  let borde: number
  let sombra: number

  if (e < ALZA_HASTA) {
    // Se levanta de la baraja.
    const f = curva.easeOut(e / ALZA_HASTA)
    rect = escalado(desplazado(enBaraja, -16 * s.k * f), 1 + 0.06 * f)
    giro = s.giro * (1 - f)
    radio = radio0
    borde = borde0
    sombra = lerp(sombra0, sombra0 * 2.2, f)
  } else if (e < GIRA_HASTA || !b) {
    const f = curva.easeInOut(avance(e, ALZA_HASTA, GIRA_HASTA - ALZA_HASTA))
    if (!b) {
      // Sin a dónde ir: se queda levantada y se funde.
      rect = levantada
      alfa = 1 - f
      radio = radio0
      borde = borde0
      sombra = sombra0 * 2.2
    } else {
      // Se da la vuelta mientras sube al centro.
      rect = lerpRect(levantada, s.alzada, f)
      volteo = Math.abs(Math.cos(Math.PI * f))
      cara = f >= 0.5
      radio = lerp(radio0, radio0 * 1.5, f)
      borde = lerp(borde0, borde0 * 1.5, f)
      sombra = lerp(sombra0 * 2.2, sombra0 * 2, f)
    }
  } else {
    // Vuela con un muelle hasta la tarjeta de la pregunta.
    const p = avance(e, GIRA_HASTA, VUELA_DUR)
    const v = crece(p)
    const f = Math.min(1, Math.max(0, v))
    rect = lerpRect(s.alzada, b.rect, v)
    cara = true
    giro = -0.05 * Math.sin(Math.PI * p)
    radio = lerp(radio0 * 1.5, b.radio, f)
    borde = lerp(borde0 * 1.5, BORDE_FINAL, f)
    sombra = lerp(sombra0 * 2, SOMBRA_FINAL, f)
    esqueleto = 1 - avance(p, 0.6, 0.3)
  }

  c.save()
  c.translate(rect.left + rect.width / 2, rect.top + rect.height / 2)
  c.rotate(giro)
  c.scale(volteo, 1)
  conAlfa(c, alfa, (cc) => {
    const x = -rect.width / 2
    const y = -rect.height / 2
    rellenarRrect(cc, x + sombra, y + sombra, rect.width, rect.height, radio, TINTA)
    if (cara && b) {
      pintarCara(cc, x, y, rect.width, rect.height, radio, rect.width / b.rect.width, esqueleto, borde, b.relleno)
    } else {
      pintarDorsoCarta(cc, x, y, rect.width, rect.height, paleta, borde, radio)
    }
  })
  c.restore()
}

/**
 * La ficha de la pregunta, con la trama de puntos de la tarjeta de verdad y
 * un esbozo de lo que va encima (el rótulo «Pregunta», el botón de reportar
 * y las líneas del enunciado) a su escala. `escala` = 1 cuando ya mide como
 * ella; `relleno` es su padding.
 */
function pintarCara(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  radio: number,
  escala: number,
  esqueleto: number,
  borde: number,
  relleno: number,
) {
  rellenarRrect(c, x, y, w, h, radio, '#ffffff')
  c.save()
  c.beginPath()
  rrect(c, x, y, w, h, radio)
  c.clip()

  // `trackerPaper`: un velo en diagonal y una rejilla de puntos.
  const largo = (w + h) * Math.SQRT1_2
  const cx = x + w / 2
  const cy = y + h / 2
  const g = c.createLinearGradient(cx - largo * 0.5 * Math.SQRT1_2, cy - largo * 0.5 * Math.SQRT1_2, cx + largo * 0.5 * Math.SQRT1_2, cy + largo * 0.5 * Math.SQRT1_2)
  g.addColorStop(0, 'rgba(125,138,150,0.08)')
  g.addColorStop(0.55, 'rgba(125,138,150,0)')
  c.fillStyle = g
  c.fillRect(x, y, w, h)
  c.fillStyle = 'rgba(125,138,150,0.14)'
  c.beginPath()
  const paso = PUNTO_PASO * escala
  const r = 1.5 * escala
  for (let py = y + PUNTO_INICIO * escala; py < y + h; py += paso) {
    for (let px = x + PUNTO_INICIO * escala; px < x + w; px += paso) {
      c.moveTo(px + r, py)
      c.arc(px, py, r, 0, Math.PI * 2)
    }
  }
  c.fill()

  if (esqueleto > 0) {
    c.globalAlpha = esqueleto
    const pad = (BORDE_FINAL + relleno) * escala
    // El rótulo «Pregunta», en el rosa de la tarjeta.
    rellenarRrect(c, x + pad, y + pad + 5 * escala, 74 * escala, 10 * escala, 5 * escala, tenido('#C99A8D', 0.45))
    // El botón de reportar.
    c.beginPath()
    c.arc(x + w - pad - 16 * escala, y + pad + 10 * escala, 10 * escala, 0, Math.PI * 2)
    c.fillStyle = tenido(APAGADO, 0.16)
    c.fill()
    // Las líneas del enunciado.
    const ancho = w - 2 * pad
    let ly = y + pad + (20 + 8 + 8) * escala
    for (const f of [0.95, 0.99, 0.9, 0.97, 0.62]) {
      if (ly + 10 * escala > y + h - pad) break
      rellenarRrect(c, x + pad, ly, ancho * f, 10 * escala, 5 * escala, tenido(APAGADO, 0.22))
      ly += 26 * escala
    }
    c.globalAlpha = 1
  }
  c.restore()

  trazarRrect(c, x + borde / 2, y + borde / 2, w - borde, h - borde, Math.max(0, radio - borde / 2), TINTA, borde)
}
