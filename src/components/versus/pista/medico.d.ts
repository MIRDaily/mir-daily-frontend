/** Los colores de un jugador: el uniforme sale de su calle; la piel, el pelo y la coleta, de su id. */
export type Aspecto = {
  equipo: string
  equipoSombra: string
  piel: string
  pielSombra: string
  pelo: string
  coleta: boolean
  /** Los bots: la bata, el largo y las piezas de su traje. */
  traje?: { firma: string }
}

/** Color de cada calle y su sombra. Los mismos en la app. */
export const EQUIPOS: [string, string][]
/** Qué personaje es un bot, por su nombre. Undefined si es una persona. */
export function botDe(j: { bot?: boolean; nombre: string }): string | undefined
export function aspectoDe(id: string, orden: number, bot?: string): Aspecto
export function lim(x: number, a?: number, b?: number): number
export function suave(x: number): number
/** Azar que siempre sale igual para la misma semilla, de 0 a 1. */
export function ruido(semilla: number): number
