/* ════════════════════════════════════════════════════════════════════════
   Lo que va impreso en los sobres del Daily y en sus cartas. Se dibuja una
   vez en un canvas y motor.ts lo usa de textura.
═══════════════════════════════════════════════════════════════════════════ */
import { familiaLetra } from '@/lib/animaciones/lienzo'

export type IdSobre = 'semanal' | 'diario' | 'recompensa'
/** En el orden de `hubDecks` de /dashboard. */
export const SOBRES: { id: IdSobre; nombre: string }[] = [
  { id: 'semanal', nombre: 'SEMANAL' },
  { id: 'diario', nombre: 'MIRDaily' },
  { id: 'recompensa', nombre: 'RECOMPENSA' },
]

type Ctx = CanvasRenderingContext2D
/** Un trozo de textura: x, y, ancho y alto, de 0 a 1. */
export type Zona = [number, number, number, number]

export const TINTA = '#2c3e50'
const AI = 900
const AL = 1200
const U = AI / 320
const TAU = Math.PI * 2

export const COLOR: Record<IdSobre, { plano: string; cierre: string; disco: string; sombra: [number, number, number] }> = {
  semanal: { plano: '#9AAFC6', cierre: '#5F7894', disco: '#E8EEF5', sombra: [0.76, 0.8, 0.86] },
  diario: { plano: '#F5917A', cierre: '#D4604D', disco: '#FFE3D8', sombra: [0.88, 0.72, 0.74] },
  recompensa: { plano: '#4FD3A0', cierre: '#1FA374', disco: '#DDF8EC', sombra: [0.72, 0.84, 0.85] },
}

function lienzo(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (!g) throw new Error('Sin canvas 2D')
  return [c, g]
}

const letra = (peso: number, tam: number) => `${peso} ${tam}px ${familiaLetra()}`

/** Espera a la letra de la web: el canvas no la pide solo. */
export const cargaLetra = () => Promise.all([document.fonts.load(letra(700, 40), 'MIRDaily'), document.fonts.load(letra(600, 12), 'A')])

function pinta(g: Ctx, relleno: string | null, grosor: number) {
  g.lineJoin = g.lineCap = 'round'
  if (relleno) { g.fillStyle = relleno; g.fill() }
  if (grosor) { g.lineWidth = grosor; g.strokeStyle = TINTA; g.stroke() }
}

function circulo(g: Ctx, x: number, y: number, r: number) {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
}

function estrella(g: Ctx, r: number, k = 0.52) {
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const q = i % 2 ? r * k : r
    g.lineTo(Math.cos(a) * q, Math.sin(a) * q)
  }
  g.closePath()
}

/** Pincelada que nace gorda y acaba en punta. */
function trazo(g: Ctx, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w: number) {
  const n = 14
  const ida: [number, number][] = []
  const vuelta: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1
    const y = u * u * y0 + 2 * u * t * cy + t * t * y1
    const dx = u * (cx - x0) + t * (x1 - cx)
    const dy = u * (cy - y0) + t * (y1 - cy)
    const l = Math.hypot(dx, dy) || 1
    const r = (w / 2) * Math.pow(1 - t, 0.8)
    ida.push([x - (dy / l) * r, y + (dx / l) * r])
    vuelta.unshift([x + (dy / l) * r, y - (dx / l) * r])
  }
  g.beginPath()
  for (const [x, y] of [...ida, ...vuelta]) g.lineTo(x, y)
  g.closePath()
  g.fillStyle = TINTA
  g.fill()
  circulo(g, x0, y0, w / 2)
  g.fill()
}

/** El icono de cada medallón, en una caja de 100 × 100 con el centro en el origen. `G`: grosor de la tinta. */
const ICONO: Record<IdSobre, (g: Ctx, G: number) => void> = {
  // Unos pulmones
  diario(g, G) {
    const lobulo = (s: number) => {
      g.beginPath()
      g.moveTo(s * 10, -12)
      g.bezierCurveTo(s * 12, -30, s * 21, -37, s * 30, -29)
      g.bezierCurveTo(s * 42, -17, s * 49, 12, s * 47, 31)
      g.bezierCurveTo(s * 46, 42, s * 37, 41, s * 27, 36)
      g.bezierCurveTo(s * 19, 32, s * 12, 32, s * 10, 25)
      g.bezierCurveTo(s * 8, 18, s * 13, 14, s * 11, 6)
      g.closePath()
    }
    for (const s of [-1, 1]) {
      lobulo(s)
      g.save()
      pinta(g, '#EE6F5B', 0)
      g.clip()
      g.fillStyle = '#D95746'
      g.beginPath()
      g.ellipse(s * 28 + 8, 38, 27, 19, -0.2, 0, TAU)
      g.fill()
      g.restore()
      lobulo(s)
      pinta(g, null, G)
    }
    g.lineCap = g.lineJoin = 'round'
    for (const [w, c] of [[9 + G * 2, TINTA], [9, '#FFF6EF']] as const) {
      g.beginPath()
      g.moveTo(0, -44)
      g.lineTo(0, -15)
      g.moveTo(0, -17)
      g.quadraticCurveTo(-3, -7, -20, 0)
      g.moveTo(0, -17)
      g.quadraticCurveTo(3, -7, 20, 0)
      g.lineWidth = w
      g.strokeStyle = c
      g.stroke()
    }
    g.lineWidth = G * 0.6
    g.strokeStyle = TINTA
    for (const y of [-39, -31.5, -24]) {
      g.beginPath()
      g.moveTo(-1.6, y)
      g.lineTo(2.4, y)
      g.stroke()
    }
    g.lineWidth = 4.4
    g.strokeStyle = '#FFD3C7'
    for (const x of [-36, 27]) {
      g.beginPath()
      g.moveTo(x + 6, -18)
      g.quadraticCurveTo(x, -10, x - 1.5, -1)
      g.stroke()
    }
  },
  // Un candado
  semanal(g, G) {
    for (const [w, c] of [[10 + G * 2, TINTA], [10, '#CBD5E1']] as const) {
      g.beginPath()
      g.moveTo(-17, 0)
      g.lineTo(-17, -16)
      g.arc(0, -16, 17, Math.PI, 0)
      g.lineTo(17, 0)
      g.lineWidth = w
      g.lineCap = 'butt'
      g.strokeStyle = c
      g.stroke()
    }
    const cuerpo = () => { g.beginPath(); g.roundRect(-31, -5, 62, 47, 11) }
    cuerpo()
    g.save()
    pinta(g, '#F6D87A', 0)
    g.clip()
    g.fillStyle = '#E5BE55'
    g.fillRect(-31, 29, 62, 20)
    g.restore()
    cuerpo()
    pinta(g, null, G)
    circulo(g, 0, 13, 6.5)
    g.fillStyle = TINTA
    g.fill()
    g.beginPath()
    g.moveTo(0, 14)
    g.lineTo(0, 26)
    g.lineWidth = 6
    g.strokeStyle = TINTA
    g.stroke()
    g.beginPath()
    g.moveTo(-22, 6)
    g.lineTo(-22, 15)
    g.lineWidth = 4.6
    g.strokeStyle = '#FFF3C9'
    g.stroke()
  },
  // Una medalla
  recompensa(g, G) {
    for (const s of [-1, 1]) {
      g.beginPath()
      g.moveTo(s * 4, -4)
      g.lineTo(s * 13, -44)
      g.lineTo(s * 33, -44)
      g.lineTo(s * 17, 2)
      g.closePath()
      pinta(g, s < 0 ? '#EE6F5B' : '#F5917A', G)
    }
    circulo(g, 0, 17, 26)
    g.save()
    pinta(g, '#F6D87A', 0)
    g.clip()
    g.fillStyle = '#E5BE55'
    circulo(g, 9, 40, 26)
    g.fill()
    g.restore()
    circulo(g, 0, 17, 26)
    pinta(g, null, G)
    g.save()
    g.translate(0, 18)
    estrella(g, 14, 0.5)
    pinta(g, '#FFF8E1', G * 0.72)
    g.restore()
  },
}

// Arrugas a pincel, naciendo de los cierres y de los lados: x0, y0, control, x1, y1 (de 0 a 1) y grosor
const ARRUGAS = [
  [0.085, 0.062, 0.115, 0.1, 0.165, 0.125, 5.4], [0.16, 0.058, 0.175, 0.082, 0.21, 0.098, 4.2],
  [0.915, 0.062, 0.885, 0.1, 0.845, 0.118, 5.4], [0.845, 0.058, 0.835, 0.075, 0.81, 0.088, 3.8],
  [0.09, 0.94, 0.12, 0.905, 0.175, 0.885, 5.4], [0.17, 0.944, 0.185, 0.925, 0.215, 0.912, 4],
  [0.91, 0.94, 0.875, 0.9, 0.82, 0.884, 5.4], [0.4, 0.946, 0.405, 0.93, 0.42, 0.915, 3.8],
  [0.5, 0.946, 0.498, 0.935, 0.5, 0.925, 3.2], [0.925, 0.6, 0.895, 0.6, 0.865, 0.585, 4.6],
  [0.93, 0.64, 0.91, 0.642, 0.89, 0.636, 3.4],
]

/** La cara de un sobre. */
export function impreso({ id, nombre }: (typeof SOBRES)[number]): HTMLCanvasElement {
  const [c, g] = lienzo(AI, AL)
  const k = COLOR[id]
  const G = 4.8 * U
  g.fillStyle = k.plano
  g.fillRect(0, 0, AI, AL)

  // La hoja de respuestas del MIR, tono sobre tono
  const paso = 17.5 * U
  const marcada = [1, 3, 0, 2, 2, 0, 3, 1, 0, 1, 3, 2]
  g.lineWidth = 1.7 * U
  g.strokeStyle = g.fillStyle = 'rgba(255,255,255,.145)'
  for (let f = 0, y = 0.075 * AL; y < 0.94 * AL; f++, y += paso)
    for (let q = 0; q < 5; q++)
      for (let o = 0; o < 4; o++) {
        circulo(g, (q * 5 + o) * 13.1 * U + 9 * U, y, 4.7 * U)
        if (marcada[(f * 5 + q * 7) % 12] === o) g.fill()
        else g.stroke()
      }
  for (const [x0, y0, cx, cy, x1, y1, w] of ARRUGAS) trazo(g, x0 * AI, y0 * AL, cx * AI, cy * AL, x1 * AI, y1 * AL, w * U)

  // Medallón: la barriga del sobre lo ensancha, así que se dibuja estrecho para que se vea redondo
  const cx = AI / 2
  const cy = 0.555 * AL
  const R = 76 * U
  const Ri = R - 9 * U
  g.save()
  g.translate(cx, 0)
  g.scale(0.92, 1)
  g.translate(-cx, 0)
  circulo(g, cx, cy, R)
  g.fillStyle = k.cierre
  g.fill()
  circulo(g, cx, cy, Ri)
  g.save()
  pinta(g, k.disco, 0)
  g.clip()
  g.fillStyle = 'rgba(44,62,80,.10)'
  circulo(g, cx - 9 * U, cy - 10 * U, Ri)
  g.rect(cx + R, cy - R, -2 * R, 2 * R)
  g.fill('evenodd')
  g.restore()
  circulo(g, cx, cy, Ri)
  pinta(g, null, G * 0.7)
  circulo(g, cx, cy, R)
  pinta(g, null, G)
  g.save()
  g.translate(cx, cy + U)
  g.scale(U * 1.12, U * 1.12)
  ICONO[id](g, 4.1)
  g.restore()
  g.restore()

  for (const [x, y, r, giro] of [[0.135, 0.335, 15, -0.2], [0.875, 0.4, 13.5, 0.22], [0.855, 0.765, 14, -0.25]]) {
    g.save()
    g.translate(x * AI, y * AL)
    g.rotate(giro)
    estrella(g, r * U)
    pinta(g, '#F9DE84', G * 0.8)
    g.restore()
  }

  // Parche cosido del logo
  const pw = 244 * U
  const ph = 56 * U
  const pildora = (d: number) => { g.beginPath(); g.roundRect(-pw / 2 + d, -ph / 2 + d, pw - 2 * d, ph - 2 * d, ph / 2 - d) }
  g.save()
  g.translate(cx, 0.19 * AL)
  g.rotate(-0.03)
  g.save()
  g.translate(3.5 * U, 5 * U)
  pildora(0)
  pinta(g, TINTA, G)
  g.restore()
  pildora(0)
  pinta(g, '#FFFDFA', G)
  g.setLineDash([7.5 * U, 6.5 * U])
  pildora(6.6 * U)
  g.lineWidth = 2.5 * U
  g.strokeStyle = '#8d9a97'
  g.stroke()
  g.setLineDash([])
  let tam = 29
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  g.font = letra(700, tam * U)
  while (tam > 8 && g.measureText(nombre).width > pw - 50 * U) g.font = letra(700, --tam * U)
  const x0 = -g.measureText(nombre).width / 2
  if (id === 'diario') {
    const mir = g.measureText('MIR').width
    g.fillStyle = '#F5917A'
    g.fillText('MIR', x0, 1.6 * U)
    g.fillStyle = '#D4604D'
    g.fillText('Daily', x0 + mir, 1.6 * U)
  } else {
    g.fillStyle = TINTA
    g.fillText(nombre, x0, 1.6 * U)
  }
  g.restore()
  return c
}

// Una carta de 135 × 180 con su margen, a 2,5 píxeles por punto
const CA = 344
const CL = 456
export const CARTA = { ancho: CA / 2.5, alto: CL / 2.5 }

/** Parte un nombre en líneas que quepan en la carta, y lo encoge si una palabra sola no cabe. */
function enLineas(g: Ctx, nombre: string, ancho: number) {
  const palabras = nombre.split(' ')
  let tam = 17
  g.font = letra(700, tam)
  while (tam > 6 && Math.max(...palabras.map((p) => g.measureText(p).width)) > ancho) g.font = letra(700, --tam)
  const lineas = ['']
  for (const p of palabras) {
    const ultima = lineas[lineas.length - 1]
    const junta = ultima ? `${ultima} ${p}` : p
    if (ultima && g.measureText(junta).width > ancho) lineas.push(p)
    else lineas[lineas.length - 1] = junta
  }
  return { lineas, tam }
}

/** Las cartas: la primera zona es el dorso; las demás, una por asignatura. */
export function atlas(asignaturas: string[]): { c: HTMLCanvasElement; z: Zona[] } {
  const n = asignaturas.length + 1
  const [c, g] = lienzo(3 * CA, Math.ceil(n / 3) * CL)
  const z: Zona[] = []
  for (let i = 0; i < n; i++) {
    const X = (i % 3) * CA
    const Y = Math.floor(i / 3) * CL
    z.push([X / c.width, Y / c.height, CA / c.width, CL / c.height])
    g.save()
    g.translate(X + 3, Y + 3)
    g.scale(2.5, 2.5)
    g.beginPath()
    g.roundRect(2.5, 2.5, 130, 175, 20)
    pinta(g, i ? '#FFFDFA' : '#F5917A', 4.8)
    if (!i) {
      g.beginPath()
      g.roundRect(12, 12, 111, 156, 12)
      pinta(g, '#FFE3D8', 3.2)
      g.translate(67.5, 92) // un sobre abierto con su hoja
      g.beginPath()
      for (const [x, y] of [[-31, -6], [0, -31], [31, -6], [31, 28], [-31, 28]]) g.lineTo(x, y)
      g.closePath()
      pinta(g, '#D4604D', 4)
      g.beginPath()
      g.roundRect(-21, -20, 42, 36, 4)
      pinta(g, '#FFFDFA', 3.4)
      g.beginPath()
      g.moveTo(-11, -9)
      g.lineTo(11, -9)
      g.moveTo(-11, -1)
      g.lineTo(5, -1)
      g.lineWidth = 3
      g.strokeStyle = '#F5917A'
      g.stroke()
      g.beginPath()
      for (const [x, y] of [[-31, -5], [0, 15], [31, -5], [31, 28], [-31, 28]]) g.lineTo(x, y)
      g.closePath()
      pinta(g, '#F9DE84', 4)
    } else {
      const { lineas, tam } = enLineas(g, asignaturas[i - 1], 104)
      const y = 90 - (lineas.length * tam * 1.25 + 20) / 2
      g.textBaseline = 'alphabetic'
      g.fillStyle = TINTA
      lineas.forEach((l, k) => g.fillText(l, 16, y + 24 + tam * (0.9 + k * 1.25)))
      g.fillStyle = '#7D8A96'
      g.font = letra(600, 10.5)
      g.letterSpacing = '1.5px'
      g.fillText('ASIGNATURA', 16, y + 10)
    }
    g.restore()
  }
  return { c, z }
}

/** El estallido, la raya de velocidad y la estrella que saltan al abrir. */
export function efectos(): { c: HTMLCanvasElement; z: Record<'pum' | 'raya' | 'estrella', Zona> } {
  const [c, g] = lienzo(1024, 512)
  const r = (i: number) => (i % 2 ? 148 : 226) * [1, 0.96, 1.04, 0.94, 1.03, 0.98, 1.05, 0.95][i % 8]
  g.save()
  g.translate(256, 256)
  for (const [k, col, w] of [[1, '#F9DE84', 10], [0.68, '#FFFDFA', 0]] as const) {
    g.beginPath()
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU
      g.lineTo(Math.cos(a) * r(i) * k, Math.sin(a) * r(i) * k)
    }
    g.closePath()
    pinta(g, col, w)
  }
  g.restore()
  g.beginPath()
  g.moveTo(560, 128)
  g.quadraticCurveTo(640, 104, 752, 108)
  g.arc(752, 128, 20, -Math.PI / 2, Math.PI / 2)
  g.quadraticCurveTo(640, 152, 560, 128)
  g.fillStyle = TINTA
  g.fill()
  g.translate(640, 384)
  estrella(g, 98)
  pinta(g, '#F9DE84', 24)
  return { c, z: { pum: [0, 0, 0.5, 1], raya: [0.5, 0, 0.25, 0.5], estrella: [0.5, 0.5, 0.25, 0.5] } }
}
