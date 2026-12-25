import { VersusError } from './types'

/** Lo que se espera antes de cada nuevo intento. En total, algo más de lo que tarda el servidor en cambiarse por otro. */
export const ESPERAS_MS = [400, 1200, 2500]

/** Si ha fallado el camino, y no lo que se pedía: sin red (fetch lanza lo suyo) o con el servidor a medio arrancar. */
export const fueLaRed = (err: unknown) => !(err instanceof VersusError) || (err.estado ?? 0) >= 500

/** Repite lo que falle por la red. Solo para lo que el servidor sabe recibir dos veces: responder y votar. */
export async function conReintento<T>(hacer: () => Promise<T>, esperas: readonly number[] = ESPERAS_MS): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await hacer()
    } catch (err) {
      if (i >= esperas.length || !fueLaRed(err)) throw err
      await new Promise((ok) => setTimeout(ok, esperas[i]))
    }
  }
}
