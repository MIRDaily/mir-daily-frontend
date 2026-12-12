// Lo que devuelve la IA de resúmenes activos, saneado. Puro (`npm test`): lo usan la respuesta del servidor
// (ia.ts) y los borradores de la cuenta, que guardan esa misma respuesta (borradorCuenta.ts).

import type { TrabajoHecho } from '@/lib/ia/trabajosDatos'
import { sanearFuente, sanearParrafo, type FuenteFirmada, type ParrafoBorrador } from '@/lib/resumenes/borrador'

/**
 * Lo generado. `fuentes`: de qué documento (o tema del libro) sale cada párrafo, firmado por el
 * servidor; cada párrafo lleva en `doc` el hash de la suya (lo necesita el guardado: tope de «texto
 * original» por documento).
 */
export type ResumenesGenerados =
  | { titulo: string; parrafos: ParrafoBorrador[]; fuentes: FuenteFirmada[]; trabajo?: TrabajoHecho | null }
  | { titulo: string; temas: { i: number; titulo: string; parrafos: ParrafoBorrador[] }[]; fallidos: { i: number; titulo: string; motivo: string }[]; fuentes: FuenteFirmada[]; trabajo?: TrabajoHecho | null }

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
export const parrafos = (raw: unknown, prefijo: string, fuente: FuenteFirmada | null): ParrafoBorrador[] =>
  (Array.isArray(raw) ? raw : []).flatMap((x, k) => {
    const p = sanearParrafo(
      x && typeof x === 'object' ? { ...(x as object), incluir: true, key: undefined, doc: undefined, incluirParecido: undefined, nuevo: undefined } : x,
      `${prefijo}${k}`,
    )
    return p ? [fuente ? { ...p, doc: fuente.hash } : p] : []
  })

/** Lo generado, saneado: la respuesta del servidor o el resultado guardado en un borrador de la cuenta. */
export function leerResumenes(datos: Record<string, unknown>, tituloDefecto: string): ResumenesGenerados {
  const titulo = texto(datos.titulo, 200) || tituloDefecto
  if (Array.isArray(datos.temas)) {
    const fuentes: FuenteFirmada[] = []
    const temas = datos.temas.flatMap((t) => {
      const x = t && typeof t === 'object' ? (t as Record<string, unknown>) : null
      if (!x || typeof x.i !== 'number') return []
      const nombre = texto(x.titulo, 200) || `Tema ${x.i + 1}`
      const fuente = sanearFuente(x.fuente)
      if (fuente && !fuentes.some((f) => f.hash === fuente.hash)) fuentes.push(fuente)
      return [{ i: x.i, titulo: nombre, parrafos: parrafos(x.parrafos, `t${x.i}-`, fuente).map((p) => ({ ...p, grupo: nombre })) }]
    })
    return {
      titulo,
      temas,
      fallidos: (Array.isArray(datos.fallidos) ? datos.fallidos : []).flatMap((f) => {
        const x = f && typeof f === 'object' ? (f as Record<string, unknown>) : null
        return x && typeof x.i === 'number' ? [{ i: x.i, titulo: texto(x.titulo, 200), motivo: texto(x.motivo, 300) }] : []
      }),
      fuentes,
    }
  }
  const fuente = sanearFuente(datos.fuente)
  return { titulo, parrafos: parrafos(datos.parrafos, 'p', fuente), fuentes: fuente ? [fuente] : [] }
}
