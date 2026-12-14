import type { SimulacroAMediasResumen } from './types'

/**
 * Error que ha contestado el servidor. `code` dice qué pasa:
 *   stale_turn        se continuó en otro sitio: aquí ya no se guarda nada
 *   closed, not_found ese simulacro ya no está en marcha
 *   active_exists     hay otro a medias (viene en `active`)
 *   foreign_question  la pregunta no es de ese simulacro
 *   exam_size         no hay preguntas para un examen
 * Cualquier otro error (un fallo de red, un 500) se puede reintentar.
 */
export class SimulacroApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly active?: SimulacroAMediasResumen

  constructor(mensaje: string, status: number, code?: string, active?: SimulacroAMediasResumen) {
    super(mensaje)
    this.name = 'SimulacroApiError'
    this.status = status
    this.code = code
    this.active = active
  }
}

/** El código del error, si lo dio el servidor. */
export function codigoDe(error: unknown): string | undefined {
  return error instanceof SimulacroApiError ? error.code : undefined
}
