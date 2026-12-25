import type { Estadio } from './estadio'

/** Lo que sabe la escena de la partida. Los tiempos, en segundos desde que se cierran las puertas. */
export type Entrada = {
  /** Con la pista delante: agachados, y salen antes de tiempo. */
  delante: boolean
  /** A este navegador le faltan los muñecos: se queda agachado en la pista. */
  parada: boolean
  /** Cuándo toca «¡Listos!». Null, aún no se sabe. */
  suelta: number | null
  /** Cuándo se supo. */
  sabe: number
  /** Cuándo llegó cada uno. Quien falta no está. Null: todos desde el principio. */
  llegan: Record<string, number> | null
  /** Lo que se dice debajo mientras se espera. */
  msj: string
  /** Desde cuándo se dice que se está esperando. Null, no se ha dicho. */
  espera: number | null
}

export const Puertas: {
  /** Segundos: cuándo queda todo tapado por la bata y cuándo es «¡Listos!», con 3 s de cuenta. */
  readonly FIN: number
  readonly LIS: number
  /** Milisegundos: lo que dura la pista delante, y cuánto antes de las puertas salen corriendo. */
  readonly PREVIA: number
  readonly SALTA: number
  readonly lista: boolean
  prepara(): Promise<unknown>
  esperas(): Promise<unknown>
  /** En la sala de espera: viste a los corredores en los ratos libres y los pinta donde no se ve, para que al empezar no haya tirón. */
  ensaya(estadio: Estadio): void
}

export function pintaPuertas(estadio: Estadio, c: CanvasRenderingContext2D, dt: number): void
