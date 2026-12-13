import { supabase } from '@/lib/supabaseBrowser'
import type { Carpeta } from '@/lib/carpetas/sugerir'
import type { TipoElemento } from '@/lib/carpetas/biblioteca'
import { deleteMap, restoreMap } from '@/lib/mapas/api'
import { borrarGrupo, restaurarGrupo } from '@/lib/resumenes/api'
import { restoreDeck, softDeleteDeck } from '@/lib/studio/trash'

// Todo el material del usuario junto (tanda 11): «Hoy» en Studio, la lista única de la Biblioteca, su buscador y la
// papelera. Se lee de una vez (GET /api/material); borrar y recuperar van a la ruta de siempre de cada tipo.

/** Los mazos de preguntas entran en la lista, el buscador y la papelera, pero no en las carpetas de temas. */
export type TipoMaterial = TipoElemento | 'mazo'

export type Material = {
  tipo: TipoMaterial
  id: string
  titulo: string
  actualizado: string | null
  carpeta: Carpeta
  /** Tarjetas, párrafos o preguntas; null en un mapa. */
  elementos: number | null
  /** Lo que toca repasar hoy; null en un mapa (su modo estudio no registra nada). */
  hoy?: number | null
  /** El mazo automático de falladas: no se puede borrar. */
  fijo?: boolean
}
export type MaterialBorrado = Material & { borrado: string }

export type GrupoDeHoy = { id: string; titulo: string; hoy: number; carpeta: Carpeta }
export type HoyDe = { total: number; grupos: GrupoDeHoy[] }
export type HoyMaterial = { flashcards: HoyDe; resumenes: HoyDe; mazos: HoyDe }

/** Dónde aparece por dentro lo que se busca: en cuántas piezas y un trozo de la primera. */
export type Hallado = { id: string; n: number; muestra: string }

async function pedir(ruta: string, signal?: AbortSignal) {
  const token = (await supabase.auth.getSession()).data.session?.access_token
  if (!token) throw new Error('Inicia sesión')
  let res: Response
  try {
    res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/material${ruta}`, { headers: { Authorization: `Bearer ${token}` }, signal })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new Error('No se pudo conectar con el servidor')
  }
  const r = await res.json().catch(() => null)
  if (!res.ok) throw new Error(typeof r?.error === 'string' ? r.error : 'No se pudo completar la operación')
  return r
}

const lista = <T>(v: unknown) => (Array.isArray(v) ? (v as T[]) : [])
const hoyDe = (v: unknown): HoyDe => {
  const x = (v ?? {}) as Partial<HoyDe>
  return { total: typeof x.total === 'number' ? x.total : 0, grupos: lista<GrupoDeHoy>(x.grupos) }
}

export async function cargarHoy(): Promise<HoyMaterial> {
  const r = await pedir('/hoy')
  return { flashcards: hoyDe(r?.flashcards), resumenes: hoyDe(r?.resumenes), mazos: hoyDe(r?.mazos) }
}

/** Mapas, flashcards, resúmenes y mazos, lo último tocado primero; y cuántas cosas hay en la papelera. */
export async function cargarMaterial(): Promise<{ elementos: Material[]; papelera: number }> {
  const r = await pedir('')
  return { elementos: lista<Material>(r?.elementos), papelera: typeof r?.papelera === 'number' ? r.papelera : 0 }
}

export const cargarPapelera = async () => lista<MaterialBorrado>((await pedir('/papelera'))?.elementos)

/** Dónde aparece un texto dentro de tus mapas, tarjetas, párrafos y mazos (sin mirar tildes). */
export const buscarDentro = async (q: string, signal?: AbortSignal) => lista<Hallado>((await pedir(`/buscar?q=${encodeURIComponent(q)}`, signal))?.hallados)

type Que = Pick<Material, 'tipo' | 'id'>

/** A la papelera, 24 horas. Cada tipo, por su ruta de siempre. */
export function aLaPapelera({ tipo, id }: Que): Promise<void> {
  if (tipo === 'mapa') return deleteMap(id)
  if (tipo === 'resumenes') return borrarGrupo(id)
  // Un grupo de flashcards y un mazo se borran por la misma ruta.
  return softDeleteDeck(id)
}

/** Fuera de la papelera. Si otro tenía ya su nombre, el servidor lo devuelve como «X (restaurado)». */
export function recuperar({ tipo, id }: Que): Promise<void> {
  if (tipo === 'mapa') return restoreMap(id)
  if (tipo === 'resumenes') return restaurarGrupo(id)
  return restoreDeck(id)
}
