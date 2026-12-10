/* ════════════════════════════════════════════════════════════════════════
   La baraja de un mazo mezclándose, en bucle: lo que se ve al empezar una
   sesión de estudio de un mazo. Copia del pintor de la app
   (baraja_mazo.dart).

   Ocho cartas con el dorso del color de la portada del mazo. En cada vuelta
   la baraja se parte en dos montones, las cartas caen intercaladas al centro
   (como al hacer un «riffle») y la baraja se cuadra con un golpecito.

   LA VUELTA DURA 1,3 SEGUNDOS:

     0,00 – 0,12 s  baraja cuadrada y quieta
     0,12 – 0,30 s  se parte: la mitad de arriba a la izquierda, la de abajo a
                    la derecha
     0,30 – 0,87 s  caen las ocho, una de cada lado, cada 62,5 ms
     0,87 – 0,98 s  se cuadra (se aplasta un pelo y vuelve)
     0,98 – 1,30 s  quieta otra vez

   Cada carta toma la posición y el giro del PUESTO que ocupa en el montón,
   no de quién es: después de mezclar, la baraja queda igual que al empezar
   y el bucle no salta. El dibujo vive en una caja de 240 × 170.
═══════════════════════════════════════════════════════════════════════════ */
import {
  TINTA,
  avance,
  conAlfa,
  conAlfaColor,
  curva,
  linea,
  luminancia,
  ovalo,
  rellenarRrect,
  rrect,
  tenido,
  trazarRrect,
  type Ctx,
} from './lienzo'

/** Los colores de la portada del mazo (claro, oscuro y medio). */
export type PaletaBaraja = { claro: string; oscuro: string; medio: string }

/** Albaricoque, el de los mazos sin portada elegida. */
export const PALETA_POR_DEFECTO: PaletaBaraja = { claro: '#FFDAB9', oscuro: '#4E2C23', medio: '#E2725B' }

export const BASE_BARAJA = { w: 240, h: 170 }
export const VUELTA_BARAJA = 1.3

/** La baraja está cuadrada y quieta desde aquí hasta el final de la vuelta… */
const CUADRADA_DESDE = 0.98
/** …y desde el principio de la vuelta hasta aquí. */
const CUADRADA_HASTA = 0.12

/** Si la baraja está cuadrada y quieta: es cuando se puede sacar la carta de arriba. */
export function barajaCuadrada(t: number): boolean {
  const v = t % VUELTA_BARAJA
  return v >= CUADRADA_DESDE || v < CUADRADA_HASTA
}

/** Fotograma quieto con «reducir movimiento»: los dos montones con cartas cayendo. */
export const FOTOGRAMA_QUIETO_BARAJA = 0.55

export const ANCHO_CARTA = 60
export const ALTO_CARTA = 84
export const RADIO_CARTA = 7
export const BORDE_CARTA = 1.6
export const SOMBRA_CARTA = { x: 1.8, y: 2.2 }

const CARTAS = 8
const GRUESO = 1.3

function ruido(semilla: number): number {
  const x = Math.sin(semilla * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

/** Puesto `nivel` de la baraja cuadrada (0 = la de abajo). */
const enMedio = (nivel: number): [number, number] => [120 + (ruido(nivel * 3 + 1) - 0.5) * 2.4, 98 - nivel * GRUESO]
const giroMedio = (nivel: number) => (ruido(nivel * 5 + 2) - 0.5) * 0.07

/** Puesto `nivel` de uno de los dos montones al partir. */
const enMonton = (izquierda: boolean, nivel: number): [number, number] => [
  (izquierda ? 82 : 158) + (ruido(nivel * 7 + (izquierda ? 3 : 4)) - 0.5) * 1.6,
  102 - nivel * GRUESO,
]
const giroMonton = (izquierda: boolean) => (izquierda ? -0.17 : 0.17)

/** En qué orden caen al centro: una de la derecha, una de la izquierda, y así. */
const ORDEN_CAIDA = [0, 4, 1, 5, 2, 6, 3, 7]

const SEPARA_DESDE = 0.12
const SEPARA_DUR = 0.18
const CAEN_DESDE = 0.3
const CADA_CAIDA = 0.0625
const CAIDA_DUR = 0.13
const CUADRA_DESDE = 0.87
const CUADRA_DUR = 0.11

/** La carta de arriba de la baraja cuadrada, en unidades del dibujo. Es la que se saca. */
export function cartaDeArriba(): { x: number; y: number; giro: number } {
  const [x, y] = enMedio(CARTAS - 1)
  return { x, y, giro: giroMedio(CARTAS - 1) }
}

/**
 * El dorso de una carta, recto, en el rectángulo (x, y, w, h). Todo va en
 * proporción a la carta, así que sirve igual en la baraja que en la carta que
 * se saca y crece.
 */
export function pintarDorsoCarta(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  p: PaletaBaraja,
  borde: number,
  radio: number,
) {
  rellenarRrect(c, x, y, w, h, radio, p.claro)
  c.save()
  c.beginPath()
  rrect(c, x, y, w, h, radio)
  c.clip()
  // Las dos bandas curvas de la portada, en pequeño.
  ovalo(c, x + w * 0.95, y + h * 0.98, w * 1.7, h * 1.05)
  c.fillStyle = p.medio
  c.fill()
  ovalo(c, x + w * 1.08, y + h * 1.12, w * 1.0, h * 0.62)
  c.fillStyle = p.oscuro
  c.fill()
  c.restore()

  // Marco interior y emblema: un círculo blanco con una cruz.
  const m = w * 0.085
  trazarRrect(c, x + m, y + m, w - 2 * m, h - 2 * m, w * 0.06, 'rgba(255,255,255,0.85)', w * 0.022)
  const cx = x + w * 0.5
  const cy = y + h * 0.42
  const radioEmblema = w * 0.14
  c.beginPath()
  c.arc(cx, cy, radioEmblema, 0, Math.PI * 2)
  c.fillStyle = '#ffffff'
  c.fill()
  c.strokeStyle = TINTA
  c.lineWidth = w * 0.025
  c.stroke()
  const cruz = luminancia(p.medio) > 0.45 ? p.oscuro : p.medio
  const brazo = radioEmblema * 0.5
  linea(c, cx - brazo, cy, cx + brazo, cy, cruz, w * 0.055)
  linea(c, cx, cy - brazo, cx, cy + brazo, cruz, w * 0.055)

  trazarRrect(c, x + borde / 2, y + borde / 2, w - borde, h - borde, radio - borde / 2, TINTA, borde)
}

type Carta = { x: number; y: number; giro: number; orden: number; enMedio: boolean }

function cartasEn(t: number): Carta[] {
  const lista: Carta[] = []
  const mitad = CARTAS / 2
  for (let k = 0; k < CARTAS; k++) {
    const izquierda = k >= mitad
    const enSuMonton = izquierda ? k - mitad : k

    if (t < SEPARA_DESDE) {
      const [x, y] = enMedio(k)
      lista.push({ x, y, giro: giroMedio(k), orden: k, enMedio: true })
      continue
    }

    const caida = ORDEN_CAIDA.indexOf(k)
    if (t >= CAEN_DESDE) {
      const empieza = CAEN_DESDE + caida * CADA_CAIDA
      if (t >= empieza + CAIDA_DUR) {
        // Ya en la baraja del centro, en su puesto nuevo.
        const [x, y] = enMedio(caida)
        lista.push({ x, y, giro: giroMedio(caida), orden: 100 + caida, enMedio: true })
      } else if (t >= empieza) {
        // Cayendo: un arco corto del montón al centro.
        const f = curva.easeInOut(avance(t, empieza, CAIDA_DUR))
        const [dx, dy] = enMonton(izquierda, 0)
        const [hx, hy] = enMedio(caida)
        lista.push({
          x: dx + (hx - dx) * f,
          y: dy + (hy - dy) * f - 7 * Math.sin(Math.PI * f),
          giro: giroMonton(izquierda) + (giroMedio(caida) - giroMonton(izquierda)) * f,
          orden: 200 + caida,
          enMedio: false,
        })
      } else {
        // Aún en su montón: baja un puesto por cada una de debajo que ya cayó.
        let caidasDelMonton = 0
        for (let j = 0; j < caida; j++) {
          const otra = ORDEN_CAIDA[j]
          if (otra >= mitad === izquierda && t >= CAEN_DESDE + j * CADA_CAIDA) caidasDelMonton++
        }
        const nivel = enSuMonton - caidasDelMonton
        const [x, y] = enMonton(izquierda, nivel)
        lista.push({ x, y, giro: giroMonton(izquierda), orden: (izquierda ? 50 : 0) + nivel, enMedio: false })
      }
      continue
    }

    // Partiendo: cada mitad va a su montón; la de arriba se levanta un poco.
    const f = curva.easeInOut(avance(t, SEPARA_DESDE, SEPARA_DUR))
    const [ax, ay] = enMedio(k)
    const [bx, by] = enMonton(izquierda, enSuMonton)
    lista.push({
      x: ax + (bx - ax) * f,
      y: ay + (by - ay) * f - (izquierda ? 6 : 2) * Math.sin(Math.PI * f),
      giro: giroMedio(k) + (giroMonton(izquierda) - giroMedio(k)) * f,
      orden: (izquierda ? 50 : 0) + enSuMonton,
      enMedio: false,
    })
  }
  return lista.sort((a, b) => a.orden - b.orden)
}

export type OpcionesBaraja = {
  paleta?: PaletaBaraja
  fondo?: boolean
  /** Sin la carta de arriba: se ha sacado y la pinta otro. */
  sinCartaDeArriba?: boolean
  /** Opacidad de la baraja (no del fondo). */
  opacidad?: number
}

/** Pinta el fotograma del segundo `t` del bucle, en unidades del dibujo (240 × 170). */
export function pintarBaraja(
  c: Ctx,
  tBucle: number,
  { paleta = PALETA_POR_DEFECTO, fondo = true, sinCartaDeArriba = false, opacidad = 1 }: OpcionesBaraja = {},
) {
  const t = tBucle % VUELTA_BARAJA
  if (fondo) pintarFondo(c, paleta)
  conAlfa(c, opacidad, (cc) => baraja(cc, t, paleta, sinCartaDeArriba))
}

function pintarFondo(c: Ctx, p: PaletaBaraja) {
  c.beginPath()
  c.arc(120, 88, 72, 0, Math.PI * 2)
  c.fillStyle = tenido(p.medio, 0.2)
  c.fill()
  const cruz = tenido(p.medio, 0.55)
  for (const [x, y, r] of [
    [34, 30, 5],
    [210, 40, 4],
    [206, 140, 3],
  ]) {
    linea(c, x - r, y, x + r, y, cruz, 3)
    linea(c, x, y - r, x, y + r, cruz, 3)
  }
}

function baraja(c: Ctx, t: number, paleta: PaletaBaraja, sinCartaDeArriba: boolean) {
  const cartas = cartasEn(t)
  if (sinCartaDeArriba && cartas.length > 0) cartas.pop()

  // Al cuadrarla, la baraja del centro se aplasta un pelo contra la mesa.
  const cuadra = avance(t, CUADRA_DESDE, CUADRA_DUR)
  const aplasta = 1 - 0.06 * Math.sin(Math.PI * cuadra)
  const suelo = 98 + ALTO_CARTA / 2

  for (const carta of cartas) {
    c.save()
    if (carta.enMedio && aplasta < 1) {
      c.translate(0, suelo)
      c.scale(1, aplasta)
      c.translate(0, -suelo)
    }
    c.translate(carta.x, carta.y)
    c.rotate(carta.giro)
    const x = -ANCHO_CARTA / 2
    const y = -ALTO_CARTA / 2
    rellenarRrect(c, x + SOMBRA_CARTA.x, y + SOMBRA_CARTA.y, ANCHO_CARTA, ALTO_CARTA, RADIO_CARTA, TINTA)
    pintarDorsoCarta(c, x, y, ANCHO_CARTA, ALTO_CARTA, paleta, BORDE_CARTA, RADIO_CARTA)
    c.restore()
  }

  // Dos rayitas a los lados del golpe al cuadrar.
  const golpe = Math.sin(Math.PI * cuadra)
  if (golpe > 0.05) {
    const color = conAlfaColor(TINTA, 0.7 * golpe)
    for (const lado of [-1, 1]) {
      const x = 120 + lado * (ANCHO_CARTA / 2 + 7)
      linea(c, x, 86, x + lado * 6, 82, color, 2)
      linea(c, x + lado * 1, 96, x + lado * 8, 96, color, 2)
    }
  }
}
