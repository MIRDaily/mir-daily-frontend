/* ════════════════════════════════════════════════════════════════════════
   Los tiempos y los sitios de la apertura del sobre. Solo cuentas: ni WebGL
   ni React, para poder probarlas (test/sobresDaily.test.ts).

   Todo va en píxeles CSS, con el origen en el centro de la sección y la «y»
   hacia arriba.
═══════════════════════════════════════════════════════════════════════════ */
export const lim = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mez = (a: number, b: number, t: number) => a + (b - a) * t
/** De 0 a 1 entre `a` y `b`, sin esquinas. */
export function sua(a: number, b: number, x: number) {
  const t = lim((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Distancia del ojo al plano de la página: la perspectiva de toda la escena. */
export const LEJOS = 1500
/** El sobre del Daily, en SOBRES y en `hubDecks`. */
export const DIARIO = 1
/** Lo que tarda en volver al centro el sobre del Daily si se abre con otro delante (ms). */
export const ESPERA_CENTRAR = 550

/** El orden [izquierda, centro, derecha] que deja `centro` en medio. */
export const ordenCon = (centro: number) => [(centro + 2) % 3, centro, (centro + 1) % 3]

/* ───── matrices, columna a columna ───── */
export type Matriz = Float32Array

/** T · Rz · Ry · Rx · E, con estirón a lo ancho (kx) y a lo alto (ky). */
export function sitio(x: number, y: number, z: number, rx: number, ry: number, rz: number, e: number, kx = 1, ky = 1): Matriz {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz)
  const a = e * kx, b = e * ky
  return new Float32Array([
    cz * cy * a, sz * cy * a, -sy * a, 0,
    (cz * sy * sx - sz * cx) * b, (sz * sy * sx + cz * cx) * b, cy * sx * b, 0,
    (cz * sy * cx + sz * sx) * e, (sz * sy * cx - cz * sx) * e, cy * cx * e, 0,
    x, y, z, 1,
  ])
}

/** Dónde cae un punto del sobre una vez colocado. */
export const lleva = (m: Matriz, x: number, y: number, z: number): [number, number, number] => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
]

/* ───── la apertura del envoltorio ───── */
// Los cuadros de mallas.bin no van a pasos iguales: en qué paso de la simulación se tomó cada uno
const PASOS = [0, 16, 30, 42, 54, 68, 84, 102, 124, 152, 188, 229]
function cuadroDe(paso: number) {
  for (let i = 1; i < PASOS.length; i++) if (paso <= PASOS[i]) return i - 1 + (paso - PASOS[i - 1]) / (PASOS[i] - PASOS[i - 1])
  return PASOS.length - 1
}
/** Qué cuadro toca en el segundo `t`: el cierre cede de golpe y luego el sobre se va aflojando. */
export function cuadroEn(t: number) {
  if (t < 0.17) return 0
  if (t < 0.25) return cuadroDe(((t - 0.17) / 0.08) * 24)
  if (t < 0.45) return cuadroDe(24 + ((t - 0.25) / 0.2) * 78)
  if (t < 0.95) return cuadroDe(102 + ((t - 0.45) / 0.5) * 50)
  return cuadroDe(152 + sua(0.95, 1.9, t) * 77)
}

/**
 * Cuánto avanza la apertura en una imagen que ha tardado `real` segundos, si ya
 * lleva `atraso` de retraso. Un parón (al abrir, la página monta varios
 * desenfoques a la vez y se atasca) no se salta nada: la animación espera y
 * después corre un cuarto más hasta alcanzar al reloj de la página, que no para.
 */
export function avance(real: number, atraso: number) {
  const paso = Math.min(0.05, real)
  return paso + Math.min(Math.max(0, atraso + real - paso), paso * 0.25)
}

/* ───── las cartas ───── */
/** El sitio final de cada carta: el mismo abanico de dos filas que con los sobres de siempre. */
export function sitioCarta(i: number, n: number) {
  const arriba = Math.ceil(n / 2)
  const enArriba = i < arriba
  const k = enArriba ? i : i - arriba
  const fila = enArriba ? arriba : n - arriba
  const medio = (fila - 1) / 2
  const abre = Math.min(440, 80 * fila) / 2
  const x = fila <= 1 ? 0 : ((k - medio) / medio) * abre
  const arco = fila <= 1 ? 0 : 26 * (1 - (x / abre) ** 2)
  return { x, y: (enArriba ? 210 : 40) + arco, g: (-(k - medio) * 3 * Math.PI) / 180, e: n > 10 ? 0.74 : n > 8 ? 0.8 : n > 6 ? 0.86 : 0.94 }
}

/** Cuándo pasa cada cosa, en segundos desde que se abre. */
export const HORA = { salta: 0.28, sube: 0.36, abanico: 0.6, reparte: 0.92, voltea: 1.36, vuelta: 0.44 }

/** Arranca suave, se pasa un poco y vuelve. */
const elastico = (q: number, a: number, b: number) => (q <= 0 ? 0 : 1 - Math.exp(-a * q) * (Math.cos(b * q) + (a / b) * Math.sin(b * q)))

export interface Naipe {
  i: number
  x: number
  y: number
  z: number
  rx: number
  ry: number
  rz: number
  e: number
  kx: number
  ky: number
  comba: number
  /** Cuánto se le ve la sombra: en bloque, solo la carta de abajo la tiene. */
  canto: number
  /** De 0 a 1, cuánto se ha ido ya al acabar. */
  sal: number
  /** ¿Se pinta por delante del sobre? Mientras sale, no. */
  delante: boolean
}

export interface Apertura {
  /** Segundos desde que empieza; negativo mientras el sobre vuelve al centro. */
  t: number
  /** Cuántas cartas. */
  n: number
  /** ¿Se voltean para enseñar la asignatura? */
  mostrar: boolean
  /** Segundos que dura. */
  total: number
}

/** A qué altura se abre el abanico, por encima del labio del sobre. `A`: ancho del sobre. */
export const cima = (A: number) => ((2.12 * A) / 3 + 85) * 0.92 - 8

/**
 * Dónde está cada carta: el mazo salta entero, se abre en abanico en el aire,
 * se reparte de golpe y las cartas se voltean en ola. `m` es la matriz del sobre.
 */
export function reparto(ap: Apertura, m: Matriz, A: number): Naipe[] {
  const { n } = ap
  const sitios = Array.from({ length: n }, (_, i) => sitioCarta(i, n))
  // En el abanico van de izquierda a derecha según dónde vayan a caer: así no se cruzan
  const lugar: number[] = []
  sitios.map((_, i) => i).sort((a, b) => sitios[a].x - sitios[b].x || a - b).forEach((i, k) => { lugar[i] = k })
  const Z = 96
  const pe = (LEJOS - Z) / LEJOS
  const dentro = lleva(m, 0, -0.3, 0)
  const yA = cima(A)
  const R = 165
  const paso = Math.min(0.29, 1.2 / Math.max(1, n - 1))
  const inclinado = Math.atan2(m[6], m[10])

  const en = (i: number, t: number) => {
    const f = sitios[i]
    const k = lugar[i] - (n - 1) / 2
    const sube = 1 - Math.pow(1 - lim((t - HORA.salta) / HORA.sube), 2.3)
    const abre = elastico(t - HORA.abanico - Math.abs(k) * 0.012, 10, 13) * (1 - 0.24 * Math.sin(lim((t - HORA.reparte + 0.11) / 0.13) * Math.PI))
    const w = elastico(t - HORA.reparte - lugar[i] * 0.03, 9, 12.5)
    const cuelga = 12 * Math.sin(lim((t - HORA.abanico + 0.02) / 0.36) * Math.PI)
    const an = k * paso * abre
    const grueso = k * (1 - lim(abre)) // en bloque se ve el canto del mazo
    const x = mez(Math.sin(an) * R - grueso * 3.8, f.x, w) * pe
    const y = mez(yA + cuelga + (Math.cos(an) - 1) * R + grueso * 4.8, f.y, w) * pe
    return {
      x: mez(dentro[0] - grueso * 3.8, x, sube),
      y: mez(dentro[1] + grueso * 4.8, y, sube),
      z: mez(dentro[2], Z, sube),
      rz: mez(-an, f.g, w),
      sube,
      w,
      canto: lugar[i] ? lim(abre * 1.4 - 0.2) : 1,
    }
  }

  const lista = sitios.map((f, i) => {
    const a = en(i, ap.t)
    const b = en(i, ap.t - 0.02)
    const vx = (a.x - b.x) / 0.02
    const vy = (a.y - b.y) / 0.02
    const empieza = HORA.voltea + i * 0.1
    const p = lim((ap.t - empieza) / HORA.vuelta)
    const salta = Math.sin(p * Math.PI)
    const q = ap.t - empieza - HORA.vuelta
    const posa = p >= 1 ? Math.exp(-8 * q) * Math.sin(20 * q) : 0
    const sv = Math.min(0.26, Math.abs(vy) / 5200)
    const sh = Math.min(0.2, Math.abs(vx) / 5200)
    return {
      i,
      x: a.x,
      y: a.y + salta * (ap.mostrar ? 26 : 9),
      z: a.z,
      rx: inclinado * (1 - a.sube),
      ry: ap.mostrar ? Math.PI * sua(0, 1, p) : 0,
      rz: a.rz + salta * (i % 2 ? 0.05 : -0.05),
      e: f.e * mez(Math.min(1, (A / 320) * 1.08), pe, a.sube) * (1 + salta * (ap.mostrar ? 0.1 : 0.03)),
      kx: 1 + sh - sv * 0.6 + posa * 0.09,
      ky: 1 + sv - sh * 0.7 - posa * 0.09,
      comba: lim(vy / 9000, -0.1, 0.14) * (1 - lim(a.w)),
      canto: a.canto,
      sal: sua(ap.total - 0.02 + i * 0.03, ap.total + 0.32 + i * 0.03, ap.t),
      delante: false,
      w: a.w,
    }
  })
  // El mazo pasa delante del sobre cuando todas las cartas han librado el labio
  const labio = lleva(m, 0, 1.8, 0.7)[1]
  const libre = lista.every((c) => c.y - 90 * c.e * c.ky > labio) || ap.t > HORA.salta + HORA.sube
  const enSitio = lista.every((c) => c.w > 0.55)
  for (const c of lista) c.delante = libre
  return lista.sort((a, b) => (enSitio ? a.i - b.i : lugar[a.i] - lugar[b.i]))
}

/** Con «reducir movimiento»: las cartas aparecen ya en su sitio, una detrás de otra. */
export function repartoQuieto(ap: Apertura): Naipe[] {
  return Array.from({ length: ap.n }, (_, i) => {
    const f = sitioCarta(i, ap.n)
    const z = 96 + i * 3
    const pe = (LEJOS - z) / LEJOS
    return { i, x: f.x * pe, y: f.y * pe, z, rx: 0, ry: ap.mostrar ? Math.PI : 0, rz: f.g, e: f.e * pe, kx: 1, ky: 1, comba: 0, canto: 1, sal: 0, delante: true }
  }).filter((c) => ap.t > 0.2 + c.i * 0.05)
}
