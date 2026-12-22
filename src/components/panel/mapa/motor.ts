/* Movimiento del Panel con mapa: un solo requestAnimationFrame para todo, y solo mientras algo se mueve. */
import { zonaDe, type Zona } from './calculo'

export type Color = readonly [number, number, number]

export const TINTA: Color = [44, 62, 80]
export const VERDE: Color = [31, 122, 87]
/** Fallo en las piezas pequeñas y repetidas (tira, examen): más claro, para que se lean primero los aciertos. */
export const FALLO: Color = [236, 173, 158]
export const GRIS: Color = [185, 191, 197]
const DE_ZONA: Record<Zona, Color> = { baja: [224, 133, 115], media: VERDE, galactica: [126, 72, 184] }
/** El violeta galáctico, aclarado para verse sobre el cielo de noche. */
export const GALACTICO_CLARO: Color = [190, 157, 246]
export const colorDe = (acierto: number): Color => DE_ZONA[zonaDe(acierto)]

export const limita = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const mezcla = (a: number, b: number, t: number) => a + (b - a) * t
export const mezclaColor = (a: Color, b: Color, t: number): Color => [mezcla(a[0], b[0], t), mezcla(a[1], b[1], t), mezcla(a[2], b[2], t)]
export const rgba = (c: Color, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`

/** Recibe los segundos desde el fotograma anterior; devuelve false cuando ha terminado. */
export type Paso = (dt: number) => boolean

const activos = new Set<Paso>()
let marco = 0
let antes = 0

function fotograma(t: number) {
  // Si la pestaña ha estado parada, no se salta de golpe: se sigue por donde iba.
  const dt = antes ? Math.min(0.034, (t - antes) / 1000) : 0.016
  antes = t
  for (const paso of [...activos]) if (!paso(dt)) activos.delete(paso)
  marco = activos.size > 0 ? requestAnimationFrame(fotograma) : 0
}

/** Añade algo que se mueve. Devuelve cómo pararlo. */
export function anima(paso: Paso): () => void {
  activos.add(paso)
  if (!marco) {
    antes = 0
    marco = requestAnimationFrame(fotograma)
  }
  return () => activos.delete(paso)
}

/** «Reducir movimiento»: se mira cada vez, porque se puede cambiar con la página abierta. */
export const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const densidad = () => Math.min(2, window.devicePixelRatio || 1)
