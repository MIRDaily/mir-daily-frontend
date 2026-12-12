// Lo que devuelve la IA de flashcards, saneado. Puro (`npm test`): lo usan la respuesta del servidor
// (api.ts) y los borradores de la cuenta, que guardan esa misma respuesta (borradorCuenta.ts).

import type { TrabajoHecho } from '@/lib/ia/trabajosDatos'
import { sanitizeTarjetas, type TarjetaIA } from './tarjetas'

export type StatsIA = { tarjetas: number; porNivel?: Record<string, number>; temas?: number; dudosas?: number }

/** `trabajo`: ya está en la cuenta como borrador (segundo plano). */
export type FlashcardsGeneradas = { titulo: string; tarjetas: TarjetaIA[]; stats: StatsIA; trabajo?: TrabajoHecho | null }

export type LibroFlashcards = {
  titulo: string
  temas: { i: number; titulo: string; tarjetas: TarjetaIA[]; stats: StatsIA }[]
  fallidos: { i: number; titulo: string; motivo: string }[]
  stats: StatsIA
  trabajo?: TrabajoHecho | null
}

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const statsDe = (raw: unknown): StatsIA => {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    tarjetas: typeof r.tarjetas === 'number' ? r.tarjetas : 0,
    ...(typeof r.dudosas === 'number' ? { dudosas: r.dudosas } : {}),
    ...(typeof r.temas === 'number' ? { temas: r.temas } : {}),
  }
}

/** Lo generado, saneado: la respuesta del servidor o el resultado guardado en un borrador de la cuenta. */
export function leerFlashcards(datos: Record<string, unknown>, tituloDefecto: string): FlashcardsGeneradas | LibroFlashcards {
  const titulo = texto(datos.titulo, 200) || tituloDefecto
  if (Array.isArray(datos.temas)) {
    return {
      titulo,
      temas: datos.temas.flatMap((t) => {
        const x = t && typeof t === 'object' ? (t as Record<string, unknown>) : null
        if (!x || typeof x.i !== 'number') return []
        return [{ i: x.i, titulo: texto(x.titulo, 200) || `Tema ${x.i + 1}`, tarjetas: sanitizeTarjetas(x.tarjetas), stats: statsDe(x.stats) }]
      }),
      fallidos: (Array.isArray(datos.fallidos) ? datos.fallidos : []).flatMap((f) => {
        const x = f && typeof f === 'object' ? (f as Record<string, unknown>) : null
        return x && typeof x.i === 'number' ? [{ i: x.i, titulo: texto(x.titulo, 200), motivo: texto(x.motivo, 300) }] : []
      }),
      stats: statsDe(datos.stats),
    }
  }
  return { titulo, tarjetas: sanitizeTarjetas(datos.tarjetas), stats: statsDe(datos.stats) }
}
