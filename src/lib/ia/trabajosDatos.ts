// IA en segundo plano: lo puro (tipos, saneado de lo que manda /api/ia/trabajos y textos). Se prueba con
// `npm test`; las peticiones y el almacén están en lib/ia/trabajos.ts.
//
// Una generación de mapa, flashcards o resumen activo es un TRABAJO del servidor: termina aunque se cierre
// la pestaña. Los mapas se guardan solos; las flashcards y los resúmenes quedan como BORRADOR en la cuenta
// 30 días, con el mismo id que su trabajo.

import type { Carpeta } from '@/lib/carpetas/sugerir'

export type TipoTrabajo = 'mapa' | 'flashcards' | 'resumenes'
export type EstadoTrabajo = 'en_curso' | 'listo' | 'error' | 'cancelado' | 'interrumpido'

export type MapaHecho = { id: string; titulo: string; nodos: number; i?: number }

export type Trabajo = {
  id: string
  tipo: TipoTrabajo
  estado: EstadoTrabajo
  titulo: string
  mapas: MapaHecho[]
  fallidos: { titulo: string; motivo: string }[]
  error: string | null
  creado: number
}

/** De qué sale un borrador y adónde iba (lo que se mandó al generar). */
export type ContextoBorrador = {
  documento?: { nombre: string; hash?: string; unidad?: 'página' | 'diapositiva' }
  mapa?: { mapId: string; nodeId?: string }
  carpeta?: { valor: Carpeta; origen: 'usuario' | 'sugerencia' }
  niveles?: number[]
}

/** Un borrador en la lista, sin su contenido. */
export type BorradorServidor = {
  id: string
  tipo: 'flashcards' | 'resumenes'
  titulo: string
  contexto: ContextoBorrador
  elementos: number
  creado: number
  actualizado: number
  caduca: number
}
export type BorradorServidorEntero = BorradorServidor & { resultado: Record<string, unknown>; edicion: Record<string, unknown> | null }

/** Lo que viaja en `trabajo` al generar (services/ia/trabajos.js lo vuelve a sanear). */
export type PedidoTrabajo = {
  id: string
  documento?: { nombre: string; hash?: string; unidad?: 'página' | 'diapositiva' }
  guardarComo?: 'temas' | 'uno'
  carpeta?: Carpeta & { origen: 'usuario' | 'sugerencia' }
  carpetas?: ({ i: number } & Carpeta & { origen: 'usuario' | 'sugerencia' })[]
  mapa?: { mapId: string; nodeId?: string }
}

/** Lo que devuelve una generación que el servidor ya ha guardado. */
export type TrabajoHecho = { id: string; mapas?: MapaHecho[]; borrador?: true }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HEX64 = /^[0-9a-f]{64}$/
export const esUUID = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

const objeto = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const lista = (v: unknown) => (Array.isArray(v) ? v : [])
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const entero = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
const fecha = (v: unknown) => {
  const t = typeof v === 'string' ? Date.parse(v) : NaN
  return Number.isFinite(t) ? t : 0
}
const idCatalogo = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null)

const TIPOS: TipoTrabajo[] = ['mapa', 'flashcards', 'resumenes']
const ESTADOS: EstadoTrabajo[] = ['en_curso', 'listo', 'error', 'cancelado', 'interrumpido']

const sanearMapas = (raw: unknown): MapaHecho[] =>
  lista(raw).flatMap((x) => {
    const m = objeto(x)
    if (!m || !esUUID(m.id)) return []
    return [{ id: m.id, titulo: texto(m.titulo, 200) || 'Mapa sin título', nodos: entero(m.nodos), ...(typeof m.i === 'number' ? { i: entero(m.i) } : {}) }]
  })

export function sanearTrabajo(raw: unknown): Trabajo | null {
  const r = objeto(raw)
  if (!r || !esUUID(r.id) || !TIPOS.includes(r.tipo as TipoTrabajo) || !ESTADOS.includes(r.estado as EstadoTrabajo)) return null
  const res = objeto(r.resultado)
  return {
    id: r.id,
    tipo: r.tipo as TipoTrabajo,
    estado: r.estado as EstadoTrabajo,
    titulo: texto(r.titulo, 200) || 'Sin título',
    mapas: sanearMapas(res?.mapas),
    fallidos: lista(res?.fallidos).flatMap((x) => {
      const f = objeto(x)
      return f ? [{ titulo: texto(f.titulo, 200), motivo: texto(f.motivo, 300) }] : []
    }),
    error: texto(r.error, 300) || null,
    creado: fecha(r.creado),
  }
}

function sanearContexto(raw: unknown): ContextoBorrador {
  const c = objeto(raw)
  const d = objeto(c?.documento)
  const m = objeto(c?.mapa)
  const k = objeto(c?.carpeta)
  const subjectId = idCatalogo(k?.subjectId)
  const niveles = lista(c?.niveles).filter((n): n is number => [1, 2, 3, 4].includes(n as number))
  return {
    ...(d && texto(d.nombre, 160)
      ? {
          documento: {
            nombre: texto(d.nombre, 160),
            ...(typeof d.hash === 'string' && HEX64.test(d.hash) ? { hash: d.hash } : {}),
            ...(d.unidad === 'página' || d.unidad === 'diapositiva' ? { unidad: d.unidad } : {}),
          },
        }
      : {}),
    ...(m && esUUID(m.mapId) ? { mapa: { mapId: m.mapId, ...(texto(m.nodeId, 64) ? { nodeId: texto(m.nodeId, 64) } : {}) } } : {}),
    ...(subjectId !== null
      ? { carpeta: { valor: { subjectId, topicId: idCatalogo(k?.topicId) }, origen: k?.origen === 'sugerencia' ? 'sugerencia' : 'usuario' } }
      : {}),
    ...(niveles.length ? { niveles } : {}),
  }
}

export function sanearBorradorServidor(raw: unknown): BorradorServidor | null {
  const r = objeto(raw)
  if (!r || !esUUID(r.id) || (r.tipo !== 'flashcards' && r.tipo !== 'resumenes')) return null
  return {
    id: r.id,
    tipo: r.tipo,
    titulo: texto(r.titulo, 200) || 'Sin título',
    contexto: sanearContexto(r.contexto),
    elementos: entero(r.elementos),
    creado: fecha(r.creado),
    actualizado: fecha(r.actualizado),
    caduca: fecha(r.caduca),
  }
}

export function sanearBorradorEntero(raw: unknown): BorradorServidorEntero | null {
  const b = sanearBorradorServidor(raw)
  const r = objeto(raw)
  const resultado = objeto(r?.resultado)
  return b && resultado ? { ...b, resultado, edicion: objeto(r?.edicion) } : null
}

/** El campo `trabajo` de una respuesta: ya está guardado en la cuenta. null si no (lo guarda el navegador). */
export function leerTrabajoHecho(raw: unknown): TrabajoHecho | null {
  const t = objeto(raw)
  if (!t || !esUUID(t.id)) return null
  if (t.borrador === true) return { id: t.id, borrador: true }
  const mapas = sanearMapas(t.mapas)
  return mapas.length ? { id: t.id, mapas } : null
}

// ---------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------

const QUE: Record<TipoTrabajo, string> = { mapa: 'el mapa', flashcards: 'las flashcards', resumenes: 'el resumen activo' }
const cuantos = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-ES')} ${n === 1 ? uno : varios}`

/** «Creando las flashcards de «Vasculitis»…» */
export const textoEnCurso = (t: Pick<Trabajo, 'tipo' | 'titulo'>) => `Creando ${QUE[t.tipo]} de «${t.titulo}»…`

/** «12 tarjetas por revisar» · «1 párrafo por revisar» */
export const textoElementos = (b: Pick<BorradorServidor, 'tipo' | 'elementos'>) =>
  b.tipo === 'flashcards' ? cuantos(b.elementos, 'tarjeta', 'tarjetas') : cuantos(b.elementos, 'párrafo', 'párrafos')

/** Adónde lleva «Revisar». */
export const rutaBorrador = (b: Pick<BorradorServidor, 'tipo' | 'id'>) => `${b.tipo === 'flashcards' ? '/flashcards' : '/resumenes'}?borrador=${b.id}`

/** Tiempo desde que empezó: «8 s», «2 min». */
export function desdeHace(creado: number, ahora = Date.now()): string {
  const s = Math.max(0, Math.round((ahora - creado) / 1000))
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min`
}

/**
 * Lo que se enseña de cada cosa: lo que está en marcha, los mapas terminados sin ver y lo que falló. Las
 * flashcards y los resúmenes terminados no salen aquí: ya están en la lista de borradores.
 */
export function avisosDeTrabajos(trabajos: Trabajo[], tipos?: readonly TipoTrabajo[]): { enCurso: Trabajo[]; mapas: Trabajo[]; fallos: Trabajo[] } {
  const de = tipos ? trabajos.filter((t) => tipos.includes(t.tipo)) : trabajos
  return {
    enCurso: de.filter((t) => t.estado === 'en_curso'),
    mapas: de.filter((t) => t.estado === 'listo' && t.tipo === 'mapa' && t.mapas.length > 0),
    fallos: de.filter((t) => t.estado === 'error' || t.estado === 'interrumpido'),
  }
}
