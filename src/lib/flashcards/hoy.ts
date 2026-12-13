// Lo que toca hoy en todas las flashcards: el aviso de Studio (etapa D3). Lo cuenta el servidor
// (GET /api/studio/flashcards/hoy) con las mismas piezas que la cola de estudio, así que cada grupo dice lo que
// saca su «Lo de hoy». Aquí solo se valida y se redacta. Puro: se prueba con `npm test`.

export type GrupoHoy = { id: string; name: string; color: string | null; icon: string | null; total: number; repasos: number; nuevas: number }
export type Hoy = {
  /** Repasos más las nuevas que caben en el día. */
  total: number
  repasos: number
  nuevas: number
  /** Solo los que tienen algo, el que más repasos tiene primero. */
  grupos: GrupoHoy[]
}

const entero = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
const texto = (v: unknown) => (typeof v === 'string' && v ? v : null)

/** Respuesta del servidor → Hoy, o null si no tiene esa forma (p. ej. un servidor que aún no lo sabe). */
export function sanearHoy(raw: unknown): Hoy | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
  if (!r || !Array.isArray(r.grupos)) return null
  const grupos: GrupoHoy[] = []
  for (const g of r.grupos) {
    const x = g && typeof g === 'object' ? (g as Record<string, unknown>) : null
    const id = texto(x?.id)
    if (!x || !id) continue
    grupos.push({ id, name: texto(x.name) ?? 'Sin nombre', color: texto(x.color), icon: texto(x.icon), total: entero(x.total), repasos: entero(x.repasos), nuevas: entero(x.nuevas) })
  }
  return { total: entero(r.total), repasos: entero(r.repasos), nuevas: entero(r.nuevas), grupos }
}

const repasos = (n: number) => `${n} ${n === 1 ? 'repaso' : 'repasos'}`
const nuevas = (n: number) => `${n} ${n === 1 ? 'nueva' : 'nuevas'}`
const juntar = (partes: string[]) => partes.join(' y ')

/** El cupo de nuevas es de todos los grupos juntos: si no caben las de todos, los grupos suman más que el total. */
export const cupoCompartido = (h: Hoy) => h.grupos.reduce((n, g) => n + g.nuevas, 0) > h.nuevas

/** Título y detalle del aviso, o null si no hay nada que hacer hoy. */
export function textoHoy(h: Hoy): { titulo: string; detalle: string } | null {
  if (h.total <= 0 || h.grupos.length === 0) return null
  const partes = [...(h.repasos ? [repasos(h.repasos)] : []), ...(h.nuevas ? [nuevas(h.nuevas)] : [])]
  return {
    titulo: h.total === 1 ? 'Hoy te toca 1 flashcard' : `Hoy te tocan ${h.total} flashcards`,
    detalle: `${juntar(partes)}${h.grupos.length > 1 ? `, en ${h.grupos.length} grupos` : ''}${cupoCompartido(h) ? ' (las nuevas se reparten entre todos)' : ''}`,
  }
}

/** «12 repasos y 5 nuevas»; con el cupo compartido, «12 repasos y hasta 20 nuevas». */
export function textoGrupoHoy(g: GrupoHoy, compartido: boolean): string {
  return juntar([...(g.repasos ? [repasos(g.repasos)] : []), ...(g.nuevas ? [`${compartido ? 'hasta ' : ''}${nuevas(g.nuevas)}`] : [])])
}

/** Abre «Lo de hoy» de un grupo, ya empezado. */
export const rutaLoDeHoy = (id: string) => `/flashcards/${id}?hoy=1`
