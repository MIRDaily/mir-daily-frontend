/* ════════════════════════════════════════════════════════════════════════
   Herramientas comunes de las animaciones dibujadas en <canvas>.

   Las animaciones vienen de la app (Flutter, `lib/shared/animaciones/`),
   donde son CustomPainter. Aquí se pintan con el Canvas 2D del navegador,
   que tiene casi las mismas órdenes, así que el dibujo se ha copiado tal
   cual: mismas medidas, mismos tiempos y mismas curvas. Lo que en Flutter
   da el framework (curvas, muelles, `saveLayer`, `tinted`) está aquí.
═══════════════════════════════════════════════════════════════════════════ */

export type Ctx = CanvasRenderingContext2D

/** Colores del kit sticker (los mismos que en la app). */
export const TINTA = '#2C3E50'
export const APAGADO = '#7D8A96'
export const CORAL = '#E8A598'
export const FONDO_PAPEL = '#FAF7F4'

// ---- Tiempo y curvas ---------------------------------------------------------------------------

/** Cuánto lleva un tramo que empieza en `retardo` y dura `dur`, de 0 a 1. */
export function avance(t: number, retardo: number, dur: number): number {
  return clamp01((t - retardo) / dur)
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

export function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * f
}

/** Una curva cúbica de Bézier como las `Cubic` de Flutter. */
function cubica(a: number, b: number, c: number, d: number): (t: number) => number {
  const eje = (p1: number, p2: number, m: number) =>
    3 * p1 * (1 - m) * (1 - m) * m + 3 * p2 * (1 - m) * m * m + m * m * m
  return (t: number) => {
    if (t <= 0) return 0
    if (t >= 1) return 1
    let lo = 0
    let hi = 1
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2
      const x = eje(a, c, m)
      if (Math.abs(t - x) < 1e-5) return eje(b, d, m)
      if (x < t) lo = m
      else hi = m
    }
    return eje(b, d, (lo + hi) / 2)
  }
}

/** Las curvas de Flutter que usan los pintores. */
export const curva = {
  easeIn: cubica(0.42, 0, 1, 1),
  easeOut: cubica(0, 0, 0.58, 1),
  easeInOut: cubica(0.42, 0, 0.58, 1),
  easeOutCubic: cubica(0.215, 0.61, 0.355, 1),
  easeInCubic: cubica(0.55, 0.055, 0.675, 0.19),
  easeOutBack: cubica(0.175, 0.885, 0.32, 1.275),
}

/**
 * Un muelle amortiguado de 0 a 1 que sale quieto (masa 1), como
 * `SpringSimulation(SpringDescription.withDampingRatio(...), 0, 1, 0)`.
 * Devuelve dónde está a los `segundos`.
 */
export function muelle(rigidez: number, amortiguacion: number, segundos: number): number {
  const c = amortiguacion * 2 * Math.sqrt(rigidez)
  const r = -c / 2
  const w = Math.sqrt(4 * rigidez - c * c) / 2
  const c1 = -1
  const c2 = -r * c1 / w
  return 1 + Math.exp(r * segundos) * (c1 * Math.cos(w * segundos) + c2 * Math.sin(w * segundos))
}

// ---- Colores -----------------------------------------------------------------------------------

type Rgb = [number, number, number]

function rgb(hex: string): Rgb {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)]
}

function css([r, g, b]: Rgb, alfa = 1): string {
  return alfa >= 1
    ? `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`
    : `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${alfa})`
}

/** `tinted` del kit sticker: el color con esa opacidad sobre blanco. */
export function tenido(hex: string, cantidad: number): string {
  const [r, g, b] = rgb(hex)
  return css([255 + (r - 255) * cantidad, 255 + (g - 255) * cantidad, 255 + (b - 255) * cantidad])
}

export function conAlfaColor(hex: string, alfa: number): string {
  return css(rgb(hex), alfa)
}

/** Mezcla de dos colores (`Color.lerp`), con alfa opcional. */
export function mezcla(a: string, b: string, f: number, alfa = 1): string {
  const ca = rgb(a)
  const cb = rgb(b)
  return css([lerp(ca[0], cb[0], f), lerp(ca[1], cb[1], f), lerp(ca[2], cb[2], f)], alfa)
}

/** Luminancia relativa, como `Color.computeLuminance`. */
export function luminancia(hex: string): number {
  const lin = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  const [r, g, b] = rgb(hex)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

// ---- Formas ------------------------------------------------------------------------------------

/** Añade al camino un rectángulo redondeado (sin abrirlo ni cerrarlo fuera). */
export function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  c.moveTo(x + rr, y)
  c.lineTo(x + w - rr, y)
  c.arcTo(x + w, y, x + w, y + rr, rr)
  c.lineTo(x + w, y + h - rr)
  c.arcTo(x + w, y + h, x + w - rr, y + h, rr)
  c.lineTo(x + rr, y + h)
  c.arcTo(x, y + h, x, y + h - rr, rr)
  c.lineTo(x, y + rr)
  c.arcTo(x, y, x + rr, y, rr)
  c.closePath()
}

export function rellenarRrect(c: Ctx, x: number, y: number, w: number, h: number, r: number, color: string) {
  c.beginPath()
  rrect(c, x, y, w, h, r)
  c.fillStyle = color
  c.fill()
}

export function trazarRrect(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string,
  grosor: number,
) {
  c.beginPath()
  rrect(c, x, y, w, h, r)
  c.strokeStyle = color
  c.lineWidth = grosor
  c.lineJoin = 'round'
  c.stroke()
}

export function linea(
  c: Ctx,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  grosor: number,
) {
  c.beginPath()
  c.moveTo(x1, y1)
  c.lineTo(x2, y2)
  c.strokeStyle = color
  c.lineWidth = grosor
  c.lineCap = 'round'
  c.stroke()
}

export function ovalo(c: Ctx, cx: number, cy: number, w: number, h: number) {
  c.beginPath()
  c.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2)
}

// ---- Texto -------------------------------------------------------------------------------------

let familia: string | null = null

/** La familia de letra de la web (Lexend), la misma que usa la app. */
export function familiaLetra(): string {
  if (familia) return familia
  if (typeof document === 'undefined') return 'sans-serif'
  familia = getComputedStyle(document.body).fontFamily || 'sans-serif'
  return familia
}

/** Un texto corto centrado en (x, y). */
export function texto(c: Ctx, s: string, x: number, y: number, tam: number, color: string, peso = 700) {
  c.font = `${peso} ${tam}px ${familiaLetra()}`
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(s, x, y)
}

// ---- Capas con opacidad (`saveLayer`) ----------------------------------------------------------

/* Pintar varias formas que se solapan con un `globalAlpha` deja ver unas a
   través de otras. `saveLayer` de Flutter las pinta juntas y luego les baja
   la opacidad al grupo: aquí se hace con un lienzo aparte por nivel. */
const capas: HTMLCanvasElement[] = []
let profundidad = 0

export function conAlfa(c: Ctx, alfa: number, pintar: (c: Ctx) => void) {
  if (alfa <= 0) return
  if (alfa >= 1) {
    pintar(c)
    return
  }
  const lienzo = c.canvas as HTMLCanvasElement
  let capa = capas[profundidad]
  if (!capa) {
    capa = document.createElement('canvas')
    capas[profundidad] = capa
  }
  if (capa.width !== lienzo.width || capa.height !== lienzo.height) {
    capa.width = lienzo.width
    capa.height = lienzo.height
  }
  const cc = capa.getContext('2d')
  if (!cc) {
    pintar(c)
    return
  }
  cc.setTransform(1, 0, 0, 1, 0, 0)
  cc.clearRect(0, 0, capa.width, capa.height)
  cc.setTransform(c.getTransform())
  profundidad++
  try {
    pintar(cc)
  } finally {
    profundidad--
  }
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha *= alfa
  c.drawImage(capa, 0, 0)
  c.restore()
}

// ---- Lienzo ------------------------------------------------------------------------------------

/**
 * Ajusta el lienzo a su tamaño en pantalla (con la densidad de píxeles), lo
 * limpia y deja las coordenadas en píxeles CSS. Null si no se puede pintar.
 */
export function prepararLienzo(lienzo: HTMLCanvasElement): { c: Ctx; w: number; h: number } | null {
  const c = lienzo.getContext('2d')
  if (!c) return null
  const dpr = window.devicePixelRatio || 1
  const w = lienzo.clientWidth
  const h = lienzo.clientHeight
  const W = Math.max(1, Math.round(w * dpr))
  const H = Math.max(1, Math.round(h * dpr))
  if (lienzo.width !== W || lienzo.height !== H) {
    lienzo.width = W
    lienzo.height = H
  }
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, W, H)
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  return { c, w, h }
}

/** Pinta un dibujo de `base` (en sus unidades) escalado y centrado en w × h. */
export function enCaja(
  c: Ctx,
  w: number,
  h: number,
  baseW: number,
  baseH: number,
  pintar: (c: Ctx) => void,
) {
  const k = Math.min(w / baseW, h / baseH)
  c.save()
  c.translate((w - baseW * k) / 2, (h - baseH * k) / 2)
  c.scale(k, k)
  pintar(c)
  c.restore()
}

export type Rect = { left: number; top: number; width: number; height: number }

export function lerpRect(a: Rect, b: Rect, f: number): Rect {
  return {
    left: lerp(a.left, b.left, f),
    top: lerp(a.top, b.top, f),
    width: lerp(a.width, b.width, f),
    height: lerp(a.height, b.height, f),
  }
}
