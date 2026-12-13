import { supabase } from '@/lib/supabaseBrowser'
import { docNodeCount, newGraphDoc, type StoredDoc } from '@/lib/mapas/graph'
import { summarizeDoc, type Thumb } from '@/lib/mapas/summary'
import { leerResumen } from '@/lib/mapas/resumen'
import { ErrorMapa, esperarGuardados, type AlmacenMapa, type MapaEnLaBase, type MarcaMapa } from '@/lib/mapas/guardado'
import type { Carpeta } from '@/lib/carpetas/sugerir'

// Acceso a `public.mind_maps` (sql/2026-09-mapas-mentales.sql). Directo con el
// cliente de Supabase: RLS deja a cada usuario solo lo suyo.
//
// `doc` se devuelve SIN interpretar: puede ser un grafo (versión 2, lo que guarda
// el editor) o un árbol (versión 1, lo que se importa o generará la IA). El
// editor lo normaliza al abrirlo con `toGraphDoc`.
//
// La lista NO pide `doc`: usa `summary` (recuentos y miniatura) y, solo si se busca, `search_text`.
// Los calcula un disparador de la base de datos cada vez que cambia el documento, lo escriba quien lo
// escriba (sql/2026-12-mapas-robustos.sql del servidor), y también ahí están los topes por usuario.

export type MapSummary = {
  id: string
  title: string
  subject: string | null
  updated_at: string
  nodeCount: number
  /** Nodos tabla del mapa. */
  tableCount: number
  /** Mapa de ejemplo temporal repartido a todos (sql/2026-10-mapa-ejemplo-para-todos.sql): se marca con una asignatura reservada. */
  example: boolean
  /** Fijado arriba en la lista. */
  pinned: boolean
  /** Su carpeta (asignatura y tema), o null si la base todavía no tiene carpetas (sql/2026-10-carpetas.sql). */
  folder: Carpeta | null
  /** Dibujo en miniatura del mapa (null si está vacío o no se pudo leer). */
  thumb: Thumb | null
}

export type MapRecord = {
  id: string
  title: string
  subject: string | null
  updated_at: string
  doc: unknown
}

/** El error de Supabase, con un mensaje que se pueda enseñar y si tiene sentido reintentarlo. */
function errorDeMapa(e: { message: string; code?: string; details?: string | null }): ErrorMapa {
  // Los topes ya vienen escritos para el usuario (300 mapas, espacio, papelera).
  if (e.code === 'P0001' && e.details?.startsWith('mapas_')) return new ErrorMapa(e.message, true)
  if (e.code === '23514' && e.message.includes('mind_maps_doc_size')) {
    return new ErrorMapa('Este mapa es demasiado grande para guardarse. Pasa alguna rama a otro mapa.', true)
  }
  if (/failed to fetch|networkerror|load failed/i.test(e.message)) return new ErrorMapa('No hay conexión con el servidor.')
  return new ErrorMapa(e.message)
}

const COLUMNAS_LISTA = 'id,title,subject,updated_at,pinned,folder_subject_id,folder_topic_id'

/**
 * Los mapas del usuario con lo necesario para la lista. `pinSupported` es false mientras no se
 * haya aplicado el SQL de «fijados» (la columna `pinned`): la lista funciona igual, sin fijar.
 */
export async function listMaps(): Promise<{ maps: MapSummary[]; pinSupported: boolean }> {
  // Al volver del editor, su último guardado puede estar llegando todavía.
  await esperarGuardados()
  const query = (cols: string) =>
    supabase.from('mind_maps').select(cols).is('deleted_at', null).order('updated_at', { ascending: false })
  let pinSupported = true
  let res = await query(`${COLUMNAS_LISTA},summary`)
  // Sin `summary` (SQL sin aplicar o deshecho), como antes: con los documentos enteros. Y sin las columnas
  // de carpeta o la de fijados, sin ellas. La lista funciona igual.
  if (res.error && /summary/i.test(res.error.message)) res = await query(`${COLUMNAS_LISTA},doc`)
  if (res.error && /folder_/i.test(res.error.message)) res = await query('id,title,subject,updated_at,doc,pinned')
  if (res.error && /pinned/i.test(res.error.message)) {
    pinSupported = false
    res = await query('id,title,subject,updated_at,doc')
  }
  if (res.error) throw errorDeMapa(res.error)
  const rows = (res.data ?? []) as unknown as Record<string, unknown>[]
  const resumenes = new Map(rows.map((row) => [row.id as string, leerResumen(row.summary)]))
  // Uno sin resumen (no debería haberlos) se mira entero: solo ese.
  const sinResumen = rows.filter((row) => !('doc' in row) && !resumenes.get(row.id as string)).slice(0, 100)
  if (sinResumen.length) {
    const { data } = await supabase.from('mind_maps').select('id,doc').in('id', sinResumen.map((row) => row.id as string))
    for (const d of data ?? []) sinResumen.find((row) => row.id === d.id)!.doc = d.doc
  }
  const maps = rows.map((row) => {
    const sum = resumenes.get(row.id as string) ?? resumirDoc(row.doc)
    return {
      id: row.id as string,
      title: row.title as string,
      subject: row.subject === EXAMPLE_SUBJECT ? null : ((row.subject as string | null) ?? null),
      updated_at: row.updated_at as string,
      nodeCount: sum.nodeCount,
      tableCount: sum.tableCount,
      example: row.subject === EXAMPLE_SUBJECT,
      pinned: row.pinned === true,
      folder: 'folder_subject_id' in row
        ? { subjectId: (row.folder_subject_id as number | null) ?? null, topicId: row.folder_subject_id == null ? null : ((row.folder_topic_id as number | null) ?? null) }
        : null,
      thumb: sum.thumb,
    }
  })
  return { maps, pinSupported }
}

function resumirDoc(doc: unknown) {
  const s = summarizeDoc(doc)
  return { nodeCount: docNodeCount(doc), tableCount: s.tables, thumb: s.thumb }
}

/**
 * El texto de todos los nodos de cada mapa, en minúsculas y sin tildes, para buscar dentro. Se pide
 * aparte, cuando se va a buscar: pesa más que el resto de la lista junta.
 */
export async function textosDeMapas(): Promise<Map<string, string>> {
  const { data, error } = await supabase.from('mind_maps').select('id,search_text').is('deleted_at', null)
  if (!error) return new Map((data ?? []).map((r) => [r.id as string, (r.search_text as string | null) ?? '']))
  if (!/search_text/i.test(error.message)) throw errorDeMapa(error)
  const viejo = await supabase.from('mind_maps').select('id,doc').is('deleted_at', null)
  if (viejo.error) throw errorDeMapa(viejo.error)
  return new Map((viejo.data ?? []).map((r) => [r.id as string, summarizeDoc(r.doc).text]))
}

/** Marca (en `subject`) del mapa de ejemplo temporal: la limpieza previa al lanzamiento lo localiza por ella. */
export const EXAMPLE_SUBJECT = 'ejemplo-temporal'

export async function renameMap(id: string, title: string) {
  const { error } = await supabase.from('mind_maps').update({ title: title.slice(0, 200) }).eq('id', id)
  if (error) throw errorDeMapa(error)
}

// `subject` (texto libre) ya no se edita: la carpeta es la única clasificación de un mapa (lib/mapas/carpetaMapa.ts).
// La columna se conserva: la usa la marca del mapa de ejemplo (EXAMPLE_SUBJECT).

export async function setMapPinned(id: string, pinned: boolean) {
  const { error } = await supabase.from('mind_maps').update({ pinned }).eq('id', id)
  if (error) throw errorDeMapa(error)
}

/** Copia un mapa (mismo contenido y asignatura) con «(copia)» en el título. Devuelve el id nuevo. */
export async function duplicateMap(id: string): Promise<string> {
  const { data, error } = await supabase.from('mind_maps').select('title,subject,doc').eq('id', id).single()
  if (error) throw errorDeMapa(error)
  const title = `${String(data.title).slice(0, 190)} (copia)`
  const ins = await supabase.from('mind_maps').insert({ title, subject: data.subject === EXAMPLE_SUBJECT ? null : data.subject, doc: data.doc }).select('id').single()
  if (ins.error) throw errorDeMapa(ins.error)
  return ins.data.id as string
}

export async function getMap(id: string): Promise<MapRecord | null> {
  await esperarGuardados(id)
  const { data, error } = await supabase
    .from('mind_maps')
    .select('id,title,subject,updated_at,doc')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw errorDeMapa(error)
  if (!data) return null
  return {
    id: data.id as string,
    title: data.title as string,
    subject: (data.subject as string | null) ?? null,
    updated_at: data.updated_at as string,
    doc: data.doc as unknown,
  }
}

export async function createMap(title = 'Mapa sin título', doc?: StoredDoc): Promise<string> {
  const { data, error } = await supabase
    .from('mind_maps')
    .insert({ title, doc: doc ?? newGraphDoc(title === 'Mapa sin título' ? 'Tema principal' : title) })
    .select('id')
    .single()
  if (error) throw errorDeMapa(error)
  return data.id as string
}

/** Cómo habla con la base el guardado del editor (lib/mapas/guardado.ts). */
export function almacenDeMapa(id: string): AlmacenMapa {
  const tabla = () => supabase.from('mind_maps')
  return {
    // «Sin pisar»: solo si la fecha sigue siendo la que se leyó. Va tal cual la dio la base, sin pasar por
    // Date: lleva microsegundos y un Date los perdería.
    async guardar({ title, doc }, desde) {
      const { data, error } = await tabla().update({ title, doc }).eq('id', id).eq('updated_at', desde).select('updated_at,deleted_at')
      if (error) throw errorDeMapa(error)
      return (data?.[0] as MarcaMapa | undefined) ?? null
    },
    async leer() {
      const { data, error } = await tabla().select('title,doc,updated_at,deleted_at').eq('id', id).maybeSingle()
      if (error) throw errorDeMapa(error)
      return data as MapaEnLaBase | null
    },
    async marca() {
      const { data, error } = await tabla().select('updated_at,deleted_at').eq('id', id).maybeSingle()
      if (error) throw errorDeMapa(error)
      return data as MarcaMapa | null
    },
    copiar: ({ title, doc }) => createMap(title, doc),
  }
}

// ── Papelera ─────────────────────────────────────────────────────────────────
// Borrar es lógico (`deleted_at`). Un mapa borrado se puede recuperar durante 24 horas; pasado ese
// plazo lo elimina del todo el servidor, cada noche (src/cron/purgaPapeleras.js).

export const TRASH_HOURS = 24
const TRASH_MS = TRASH_HOURS * 60 * 60 * 1000

export type TrashedMap = {
  id: string
  title: string
  deleted_at: string
  /** Cuándo se pierde para siempre. */
  purge_at: string
  nodeCount: number
}

export async function deleteMap(id: string) {
  const { error } = await supabase
    .from('mind_maps')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw errorDeMapa(error)
}

/** Deshace un borrado (o recupera desde la papelera). */
export async function restoreMap(id: string) {
  const { error } = await supabase.from('mind_maps').update({ deleted_at: null }).eq('id', id)
  if (error) throw errorDeMapa(error)
}

export async function listTrashedMaps(): Promise<TrashedMap[]> {
  const cutoff = new Date(Date.now() - TRASH_MS).toISOString()
  const query = (cols: string) =>
    supabase.from('mind_maps').select(cols).not('deleted_at', 'is', null).gte('deleted_at', cutoff).order('deleted_at', { ascending: false })
  let res = await query('id,title,deleted_at,nodos:summary->n')
  if (res.error && /summary/i.test(res.error.message)) res = await query('id,title,deleted_at,doc')
  if (res.error) throw errorDeMapa(res.error)
  return ((res.data ?? []) as unknown as Record<string, unknown>[]).map((row) => {
    const deleted = row.deleted_at as string
    return {
      id: row.id as string,
      title: row.title as string,
      deleted_at: deleted,
      purge_at: new Date(Date.parse(deleted) + TRASH_MS).toISOString(),
      nodeCount: 'doc' in row ? docNodeCount(row.doc) : Number(row.nodos) || 0,
    }
  })
}
