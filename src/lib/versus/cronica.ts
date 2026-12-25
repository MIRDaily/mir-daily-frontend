/* Lo que ha pasado en la partida, guardado en la pestaña. El servidor no repite las rondas al acabar, así que
   sin esto recargar a mitad dejaría el repaso, la barra y el marcador en blanco. */
import type { Marca, Ronda } from './reglas'

export type Cronica = { rondas: Ronda[]; marca: Record<string, Marca> | null }

const clave = (sala: string) => `mirdaily.versus.${sala}`

export function leeCronica(sala: string): Cronica {
  try {
    const c = JSON.parse(window.sessionStorage.getItem(clave(sala)) ?? 'null') as Cronica | null
    if (c && Array.isArray(c.rondas)) return { rondas: c.rondas, marca: c.marca ?? null }
  } catch {
    // Sin almacenamiento (modo privado) o con algo ilegible: se empieza de cero.
  }
  return { rondas: [], marca: null }
}

export function guardaCronica(sala: string, c: Cronica) {
  try {
    // Solo la partida en curso: las anteriores ya no se pueden volver a ver.
    for (const k of Object.keys(window.sessionStorage)) if (k.startsWith('mirdaily.versus.') && k !== clave(sala)) window.sessionStorage.removeItem(k)
    window.sessionStorage.setItem(clave(sala), JSON.stringify(c))
  } catch {
    // Que no quepa no rompe la partida: solo se pierde al recargar.
  }
}
