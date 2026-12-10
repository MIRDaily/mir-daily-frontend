/* ════════════════════════════════════════════════════════════════════════
   La hoja de respuestas del MIR rellenándose, en bucle: la entrada del
   simulacro. Copia del pintor de la app (hoja_simulacro.dart).

   Una pila de hojas de examen y un lápiz que marca una burbuja por fila. Al
   acabar la quinta, la hoja sale volando como si se entregara y la pila sube
   un puesto: arriba queda otra hoja en blanco, igual que la del principio, y
   por eso el bucle no salta.

   EL BUCLE DURA 4 SEGUNDOS:

     0,10 – 3,20 s  cinco filas: el lápiz viaja 0,28 s y raya 0,34 s en cada una
     3,20 – 3,95 s  el lápiz se levanta y vuelve a la primera fila
     3,30 – 3,80 s  la hoja rellena sale volando hacia la derecha
     3,40 – 3,90 s  la pila sube un puesto y asoma una hoja nueva por debajo

   LA SALIDA (`salida`, de 0 a 1) prepara el paso a la primera pregunta: con
   el bucle parado, el lápiz se va volando, la pila y el círculo se apagan y
   la hoja de arriba se endereza y se alza un poco, centrada
   ([rectHojaAlzada]). Ahí la recoge `MorphHoja`.

   El dibujo vive en una caja de 240 × 170.
═══════════════════════════════════════════════════════════════════════════ */
import {
  APAGADO,
  TINTA,
  avance,
  clamp01,
  conAlfa,
  conAlfaColor,
  curva,
  linea,
  ovalo,
  rellenarRrect,
  rrect,
  tenido,
  texto,
  trazarRrect,
  type Ctx,
  type Rect,
} from './lienzo'

export const BASE_HOJA = { w: 240, h: 170 }

/** Duración de una vuelta del bucle, en segundos. */
export const VUELTA_HOJA = 4

/** Fotograma quieto con «reducir movimiento»: tres filas marcadas y el lápiz en la cuarta. */
export const FOTOGRAMA_QUIETO_HOJA = 2.42

/** La salida solo puede empezar con el bucle antes de este segundo. */
export const HOJA_SALIDA_HASTA = 3.25

/** Verde salvia de «Exámenes», el del titular del creador de simulacros. */
export const ACENTO_SIMULACRO = '#6E8E6B'

// ---- El guion -------------------------------------------------------------------------------------

const FILAS = 5
/** Columna marcada en cada fila (0 = A … 3 = D). */
const MARCADAS = [1, 3, 0, 2, 1]

const INICIO = 0.1
const VIAJE = 0.28
const RAYA = 0.34
const PASO = VIAJE + RAYA
const VUELVE_DESDE = INICIO + FILAS * PASO
const VUELVE_DUR = 0.75
const VUELA_DESDE = 3.3
const VUELA_DUR = 0.5
const SUBE_DESDE = 3.4
const SUBE_DUR = 0.5
const ALTURA_ESPERA = 6

// ---- La hoja --------------------------------------------------------------------------------------

export const ANCHO_HOJA = 104
export const ALTO_HOJA = 136
export const RADIO_HOJA = 5
export const BORDE_HOJA = 2
export const SOMBRA_HOJA = { x: 2.5, y: 3 }
const CABECERA = 21
const RX = 5.5
const RY = 4

const yFila = (i: number) => 57 + i * 17
const xColumna = (j: number) => 44 + j * 16

type Pose = { x: number; y: number; giro: number; escala: number }

const pose = (x: number, y: number, giro: number, escala = 1): Pose => ({ x, y, giro, escala })

function lerpPose(a: Pose, b: Pose, f: number): Pose {
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    giro: a.giro + (b.giro - a.giro) * f,
    escala: a.escala + (b.escala - a.escala) * f,
  }
}

/** Un punto de la hoja (en sus coordenadas) en el lienzo. */
function aLienzo(p: Pose, lx: number, ly: number): [number, number] {
  const dx = (lx - ANCHO_HOJA / 2) * p.escala
  const dy = (ly - ALTO_HOJA / 2) * p.escala
  const co = Math.cos(p.giro)
  const si = Math.sin(p.giro)
  return [p.x + dx * co - dy * si, p.y + dx * si + dy * co]
}

function aplicar(c: Ctx, p: Pose) {
  c.translate(p.x, p.y)
  c.rotate(p.giro)
  c.scale(p.escala, p.escala)
  c.translate(-ANCHO_HOJA / 2, -ALTO_HOJA / 2)
}

/** Los puestos de la pila, de arriba abajo. El cuarto solo asoma cuando la pila sube. */
const PILA: Pose[] = [pose(106, 86, -0.06), pose(111, 89, 0), pose(116, 92, 0.055), pose(120, 95, 0.1)]
/** Adónde va la hoja entregada: fuera del dibujo por la derecha. */
const ENTREGADA = pose(350, 58, 0.5)
/** Dónde acaba la hoja de arriba en la salida: derecha, centrada y un poco más grande. */
const ALZADA = pose(120, 86, 0, 1.06)

/** Dónde queda la hoja alzada dentro de una caja de w × h en la que se pinta el dibujo entero. */
export function rectHojaAlzada(w: number, h: number): Rect {
  const k = Math.min(w / BASE_HOJA.w, h / BASE_HOJA.h)
  const ox = (w - BASE_HOJA.w * k) / 2
  const oy = (h - BASE_HOJA.h * k) / 2
  const ancho = ANCHO_HOJA * ALZADA.escala
  const alto = ALTO_HOJA * ALZADA.escala
  return {
    left: ox + (ALZADA.x - ancho / 2) * k,
    top: oy + (ALZADA.y - alto / 2) * k,
    width: ancho * k,
    height: alto * k,
  }
}

/** La punta del lápiz dentro de la burbuja con la raya al `s` (de 0 a 1): zigzag mientras baja. */
function puntaRaya(s: number): [number, number] {
  const pasadas = 3.5
  const f = (s * pasadas) % 1
  const tri = 1 - 4 * Math.abs(f - 0.5)
  return [4.2 * tri, -3 + 6 * s]
}

// ---- Colores --------------------------------------------------------------------------------------

const GRAFITO = '#3B4252'
const MADERA = '#F6D7A7'
const AMARILLO = '#F7C548'
const AMARILLO_SOMBRA = '#E2A632'
const METAL = '#C9D1D8'
const GOMA = '#F2A0AE'

// ---- El pintor ------------------------------------------------------------------------------------

export type OpcionesHoja = { fondo?: boolean; acento?: string; salida?: number }

/** Pinta el fotograma del segundo `t` del bucle, en unidades del dibujo (240 × 170). */
export function pintarHoja(c: Ctx, t: number, { fondo = true, acento = ACENTO_SIMULACRO, salida = 0 }: OpcionesHoja = {}) {
  // En la salida, el fondo y la pila se apagan enseguida: solo queda la hoja.
  const queda = salida === 0 ? 1 : 1 - curva.easeOut(clamp01(salida * 1.8))
  if (fondo) conAlfa(c, queda, (cc) => pintarFondo(cc, acento))

  // La pila, de abajo arriba. Al subir, cada hoja pasa al puesto de encima y
  // por debajo asoma una nueva.
  const sube = curva.easeInOut(avance(t, SUBE_DESDE, SUBE_DUR))
  conAlfa(c, queda, (cc) => {
    for (let k = PILA.length - 1; k >= 1; k--) {
      if (k === PILA.length - 1 && sube === 0) continue
      const p = lerpPose(PILA[k], PILA[k - 1], sube)
      if (k === PILA.length - 1) conAlfa(cc, sube, (c3) => hoja(c3, p, null, acento))
      else hoja(cc, p, null, acento)
    }
  })

  // La hoja de arriba: se rellena y, al acabar, se entrega. En la salida, se
  // endereza y se alza.
  if (t < VUELA_DESDE) {
    const alza = curva.easeOutCubic(salida)
    hoja(c, lerpPose(PILA[0], ALZADA, alza), marcasArriba(t), acento)
  } else {
    const f = curva.easeInCubic(avance(t, VUELA_DESDE, VUELA_DUR))
    if (f < 1) {
      const p = lerpPose(PILA[0], ENTREGADA, f)
      estela(c, p, f)
      hoja(c, p, [1, 1, 1, 1, 1], acento)
    }
  }

  // En la salida, el lápiz se va volando hacia arriba a la derecha.
  const l = lapiz(t)
  const huye = curva.easeIn(clamp01(salida / 0.8))
  pintarLapiz(c, l.x + 170 * huye, l.y - 150 * huye, l.alto + 24 * huye, l.inclina - 0.35 * huye)
}

/**
 * La cara de la hoja de arriba en el segundo `t` (cabecera, filas y marcas),
 * sin papel, borde ni sombra, con `escala` píxeles por unidad de hoja y el
 * origen en su esquina de arriba a la izquierda. Es lo que `MorphHoja` funde
 * con la pregunta.
 */
export function pintarCaraHoja(c: Ctx, t: number, escala: number, acento = ACENTO_SIMULACRO) {
  c.save()
  c.scale(escala, escala)
  cara(c, marcasArriba(t), acento)
  c.restore()
}

function pintarFondo(c: Ctx, acento: string) {
  c.beginPath()
  c.arc(120, 88, 74, 0, Math.PI * 2)
  c.fillStyle = tenido(acento, 0.22)
  c.fill()
  const cruz = tenido(acento, 0.6)
  for (const [x, y, r] of [
    [30, 34, 5],
    [212, 132, 4],
    [40, 140, 3],
  ]) {
    linea(c, x - r, y, x + r, y, cruz, 3)
    linea(c, x, y - r, x, y + r, cruz, 3)
  }
}

/** Cuánto lleva rayada la burbuja de la fila `i`, de 0 a 1. */
const rayado = (t: number, i: number) => avance(t, INICIO + i * PASO + VIAJE, RAYA)

function marcasArriba(t: number): number[] {
  const m: number[] = []
  for (let i = 0; i < FILAS; i++) m.push(rayado(t, i))
  return m
}

/** Una hoja en `p`. `marcas` dice cuánto está rayada cada fila; null, en blanco. */
function hoja(c: Ctx, p: Pose, marcas: number[] | null, acento: string) {
  c.save()
  aplicar(c, p)
  rellenarRrect(c, SOMBRA_HOJA.x, SOMBRA_HOJA.y, ANCHO_HOJA, ALTO_HOJA, RADIO_HOJA, TINTA)
  rellenarRrect(c, 0, 0, ANCHO_HOJA, ALTO_HOJA, RADIO_HOJA, '#ffffff')
  cara(c, marcas, acento)
  trazarRrect(c, 0, 0, ANCHO_HOJA, ALTO_HOJA, RADIO_HOJA, TINTA, BORDE_HOJA)
  c.restore()
}

function cara(c: Ctx, marcas: number[] | null, acento: string) {
  // Cabecera de color con «MIR» y un código de barras.
  c.save()
  c.beginPath()
  rrect(c, 0, 0, ANCHO_HOJA, ALTO_HOJA, RADIO_HOJA)
  c.clip()
  c.fillStyle = tenido(acento, 0.55)
  c.fillRect(0, 0, ANCHO_HOJA, CABECERA)
  c.restore()
  linea(c, 0, CABECERA, ANCHO_HOJA, CABECERA, TINTA, 1.6)
  texto(c, 'MIR', 23, CABECERA / 2 + 0.5, 11.5, TINTA)
  c.fillStyle = TINTA
  let x = 56
  for (let i = 0; x < 95; i++) {
    const ancho = (i * 7 + 3) % 5 < 2 ? 1.8 : 0.9
    c.fillRect(x, 6, ancho, 9.5)
    x += ancho + ((i * 5 + 1) % 3 === 0 ? 1.8 : 1.2)
  }

  // Recuadro del nombre.
  rellenarRrect(c, 8, 27, 88, 8, 2.5, tenido(APAGADO, 0.16))

  // Letras de las columnas.
  for (let j = 0; j < 4; j++) texto(c, 'ABCD'[j], xColumna(j), 43, 6.5, APAGADO)

  // Filas: marca de lectura óptica al margen, número y cuatro burbujas.
  for (let i = 0; i < FILAS; i++) {
    const y = yFila(i)
    c.fillStyle = TINTA
    c.fillRect(4.5, y - 1.8, 5.5, 3.6)
    texto(c, String(i + 1), 24, y, 7.5, TINTA)
    c.strokeStyle = APAGADO
    c.lineWidth = 1.2
    for (let j = 0; j < 4; j++) {
      ovalo(c, xColumna(j), y, RX * 2, RY * 2)
      c.stroke()
    }
    const m = marcas?.[i] ?? 0
    if (m > 0) marca(c, xColumna(MARCADAS[i]), y, m)
  }
}

/** El grafito de una burbuja, rayada hasta `m` (de 0 a 1). */
function marca(c: Ctx, cx: number, cy: number, m: number) {
  c.save()
  ovalo(c, cx, cy, RX * 2 + 1.2, RY * 2 + 1.2)
  c.clip()
  // Al final de la raya la burbuja se cierra en un relleno liso.
  const liso = clamp01((m - 0.6) / 0.4)
  if (liso > 0) {
    ovalo(c, cx, cy, RX * 2 + 1.2, RY * 2 + 1.2)
    c.fillStyle = conAlfaColor(GRAFITO, 0.92 * liso)
    c.fill()
  }
  const pasos = 48
  const [x0, y0] = puntaRaya(0)
  c.beginPath()
  c.moveTo(cx + x0, cy + y0)
  for (let k = 1; k <= pasos; k++) {
    const s = Math.min(k / pasos, m)
    const [px, py] = puntaRaya(s)
    c.lineTo(cx + px, cy + py)
    if (s >= m) break
  }
  c.strokeStyle = GRAFITO
  c.lineWidth = 3
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke()
  c.restore()
}

/** Tres rayas de velocidad detrás de la hoja que se entrega. */
function estela(c: Ctx, p: Pose, f: number) {
  const fuerza = Math.sin(Math.PI * clamp01(f))
  if (fuerza <= 0.05) return
  const color = conAlfaColor(TINTA, 0.55 * fuerza)
  for (const [dy, largo] of [
    [-30, 22],
    [0, 30],
    [28, 18],
  ]) {
    const ax = p.x - ANCHO_HOJA / 2 - 10
    const ay = p.y + dy
    linea(c, ax, ay, ax - largo * fuerza, ay, color, 2.2)
  }
}

// ---- El lápiz -------------------------------------------------------------------------------------

/**
 * Dónde está la punta del lápiz (sobre el papel), a qué altura va y cuánto se
 * inclina de más. Al rayar, el lápiz gira un poco en contra de la punta.
 */
function lapiz(t: number): { x: number; y: number; alto: number; inclina: number } {
  const arriba = PILA[0]
  const enBurbuja = (i: number, s: number) => {
    const [dx, dy] = puntaRaya(s)
    return aLienzo(arriba, xColumna(MARCADAS[i]) + dx, yFila(i) + dy)
  }
  const inclinaEn = (s: number) => -0.012 * puntaRaya(s)[0]
  const espera = enBurbuja(0, 0)

  if (t < INICIO) return { x: espera[0], y: espera[1], alto: ALTURA_ESPERA, inclina: 0 }
  for (let i = 0; i < FILAS; i++) {
    const v0 = INICIO + i * PASO
    const r0 = v0 + VIAJE
    const r1 = r0 + RAYA
    if (t < r0) {
      const f = curva.easeInOut(avance(t, v0, VIAJE))
      const desde = i === 0 ? espera : enBurbuja(i - 1, 1)
      const hasta = enBurbuja(i, 0)
      const alto = i === 0 ? ALTURA_ESPERA * (1 - f) : 9 * Math.sin(Math.PI * f)
      const inclinaDesde = i === 0 ? 0 : inclinaEn(1)
      return {
        x: desde[0] + (hasta[0] - desde[0]) * f,
        y: desde[1] + (hasta[1] - desde[1]) * f,
        alto,
        inclina: inclinaDesde + (inclinaEn(0) - inclinaDesde) * f,
      }
    }
    if (t < r1) {
      const s = avance(t, r0, RAYA)
      const p = enBurbuja(i, s)
      return { x: p[0], y: p[1], alto: 0, inclina: inclinaEn(s) }
    }
  }

  // Se levanta y vuelve a esperar sobre la primera fila de la hoja nueva.
  const f = curva.easeInOut(avance(t, VUELVE_DESDE, VUELVE_DUR))
  const desde = enBurbuja(FILAS - 1, 1)
  return {
    x: desde[0] + (espera[0] - desde[0]) * f,
    y: desde[1] + (espera[1] - desde[1]) * f,
    alto: ALTURA_ESPERA * f + 16 * Math.sin(Math.PI * f),
    inclina: inclinaEn(1) * (1 - f),
  }
}

/** Ángulo del lápiz: la punta abajo a la izquierda y la goma arriba a la derecha. */
const GIRO_LAPIZ = -0.85
/** El lápiz se dibuja algo más grande que la hoja: es el que actúa. */
const ESCALA_LAPIZ = 1.15

/** La silueta del lápiz (punta, cuerpo, virola y goma) con la punta en el origen. */
function silueta(c: Ctx) {
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(13.5, -4.436)
  c.lineTo(13.5, -4.6)
  c.lineTo(57, -4.6)
  c.lineTo(57, -4.9)
  c.lineTo(64, -4.9)
  c.lineTo(64, -4.6)
  c.lineTo(68, -4.6)
  c.arcTo(71, -4.6, 71, -1.6, 3)
  c.lineTo(71, 1.6)
  c.arcTo(71, 4.6, 68, 4.6, 3)
  c.lineTo(64, 4.6)
  c.lineTo(64, 4.9)
  c.lineTo(57, 4.9)
  c.lineTo(57, 4.6)
  c.lineTo(13.5, 4.6)
  c.lineTo(13.5, 4.436)
  c.closePath()
}

/** El cuerpo pintado, con el borde ondulado donde empieza la madera. */
function cuerpo(c: Ctx) {
  c.beginPath()
  c.moveTo(57, -4.6)
  c.lineTo(14, -4.6)
  c.quadraticCurveTo(10.5, -3.07, 14, -1.53)
  c.quadraticCurveTo(10.5, 0, 14, 1.53)
  c.quadraticCurveTo(10.5, 3.07, 14, 4.6)
  c.lineTo(57, 4.6)
  c.closePath()
}

function pintarLapiz(c: Ctx, px: number, py: number, alto: number, inclina: number) {
  // La sombra se queda en el papel; el lápiz sube hacia arriba y un poco a la
  // derecha. Lo que se separan es lo que dice que está en el aire.
  c.save()
  c.translate(px + 2 + 0.35 * alto, py + 2.5 + 0.15 * alto)
  c.rotate(GIRO_LAPIZ + inclina)
  c.scale(ESCALA_LAPIZ, ESCALA_LAPIZ)
  silueta(c)
  c.fillStyle = conAlfaColor(TINTA, 0.16 * Math.min(1, Math.max(0.3, 1 - alto / 40)))
  c.fill()
  c.restore()

  c.save()
  c.translate(px + 0.3 * alto, py - 0.9 * alto)
  c.rotate(GIRO_LAPIZ + inclina)
  c.scale(ESCALA_LAPIZ, ESCALA_LAPIZ)

  // Madera afilada y mina.
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(14, -4.6)
  c.lineTo(14, 4.6)
  c.closePath()
  c.fillStyle = MADERA
  c.fill()
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(5, -1.65)
  c.lineTo(5, 1.65)
  c.closePath()
  c.fillStyle = GRAFITO
  c.fill()

  // Cuerpo amarillo con una cara en sombra y un brillo.
  cuerpo(c)
  c.fillStyle = AMARILLO
  c.fill()
  c.save()
  cuerpo(c)
  c.clip()
  c.fillStyle = AMARILLO_SOMBRA
  c.fillRect(8, 1.5, 49, 3.5)
  c.restore()
  linea(c, 18, -2.7, 54, -2.7, 'rgba(255,255,255,0.6)', 1.2)

  // Virola y goma.
  c.fillStyle = METAL
  c.fillRect(57, -4.9, 7, 9.8)
  c.beginPath()
  c.moveTo(64, -4.6)
  c.lineTo(68, -4.6)
  c.arcTo(71, -4.6, 71, -1.6, 3)
  c.lineTo(71, 1.6)
  c.arcTo(71, 4.6, 68, 4.6, 3)
  c.lineTo(64, 4.6)
  c.closePath()
  c.fillStyle = GOMA
  c.fill()

  // Tinta: la silueta y las líneas de dentro.
  c.strokeStyle = TINTA
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.lineWidth = 1.1
  c.beginPath()
  c.moveTo(14, -4.6)
  c.quadraticCurveTo(10.5, -3.07, 14, -1.53)
  c.quadraticCurveTo(10.5, 0, 14, 1.53)
  c.quadraticCurveTo(10.5, 3.07, 14, 4.6)
  for (const x of [57, 59.4, 61.7, 64]) {
    c.moveTo(x, -4.9)
    c.lineTo(x, 4.9)
  }
  c.stroke()
  silueta(c)
  c.lineWidth = 1.7
  c.stroke()
  c.restore()
}
