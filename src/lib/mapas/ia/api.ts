import { supabase } from '@/lib/supabaseBrowser'
import { IAError, type EstadoIA, type ModoIA, type Seccion } from './types'
import { cuerpoOError, leerRespuesta, type EventoIA } from '@/lib/mapas/ia/stream'
import type { StoredDoc } from '@/lib/mapas/graph'
import { resumenParaIndice, sanitizeTemas, type TemaIndice } from '@/lib/mapas/ia/libro'
import { nuevoCobro, type Cobro } from '@/lib/ia/creditos'
import { estadoIA } from '@/lib/ia/estadoIA'
import { leerTrabajoHecho, type PedidoTrabajo, type TrabajoHecho } from '@/lib/ia/trabajosDatos'

// Llamadas a /api/admin/mapas-ia. El permiso (rol admin, interruptor y cupos)
// lo valida SIEMPRE el backend; aquí solo se pinta lo que devuelva.

async function abrir(path: string, init: RequestInit = {}, accept = 'application/json'): Promise<Response> {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  const token = session?.access_token
  if (!token) throw new IAError('Inicia sesión para usar la IA', 401)

  try {
    return await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/mapas-ia${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', Accept: accept, Authorization: `Bearer ${token}` },
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new IAError('No se pudo conectar con el servidor')
  }
}

async function llamar(path: string, init: RequestInit = {}) {
  return cuerpoOError(await abrir(path, init))
}

/** null si la función no está disponible para este usuario (sin plan, apagada…). Recordado: ver estadoIA. */
export function iaEstado(o?: { fresco?: boolean }): Promise<EstadoIA | null> {
  return estadoIA('mapas', async () => {
    const e = (await llamar('/estado')) as EstadoIA
    return e?.disponible ? e : null
  }, o)
}

export type MapaGenerado = {
  titulo: string
  doc: StoredDoc
  generadoPorIA: true
  stats: { modo: ModoIA; caracteres: number; nodos: number; tablas?: number; dudosos?: number }
  /** Ya está guardado en la cuenta (segundo plano): el navegador no tiene que crearlo. */
  trabajo?: TrabajoHecho | null
}

/** Documento largo tema a tema: un mapa por tema y los temas que no salieron. */
export type LibroGenerado = {
  titulo: string
  temas: { i: number; titulo: string; doc: StoredDoc; stats: { nodos: number; tablas?: number; dudosos?: number } }[]
  fallidos: { i: number; titulo: string; motivo: string }[]
  generadoPorIA: true
  stats: { modo: ModoIA; caracteres: number; nodos: number; tablas?: number; dudosos?: number }
  trabajo?: TrabajoHecho | null
}

/**
 * Índice de un documento largo (una llamada barata en el servidor). Solo viaja el principio de
 * cada sección y su tamaño, no el documento entero.
 */
export async function iaIndice(input: { titulo: string; secciones: Seccion[] }, signal?: AbortSignal): Promise<TemaIndice[]> {
  const r = (await llamar('/indice', {
    method: 'POST',
    // El índice no gasta créditos, pero con ellos encendidos también anuncia su precio (0).
    body: JSON.stringify({ titulo: input.titulo, secciones: resumenParaIndice(input.secciones), ...nuevoCobro(0) }),
    signal,
  })) as { temas?: unknown }
  return sanitizeTemas(r?.temas, input.secciones.length)
}

/**
 * Genera el mapa. Con `onEvento`, en streaming: el diálogo enseña las fases y las ramas según
 * llegan; el resultado es el mismo mapa validado de siempre.
 */
export type PeticionGenerar = Partial<Cobro> & {
  titulo: string
  modo: ModoIA
  secciones: Seccion[]
  paginas: number
  tablas?: true
  unidad?: 'diapositiva'
  /** Añadir a un mapa que ya existe: sus bloques y enfermedades como guía de la estructura. */
  guia?: { bloques: string[]; entidades: string[] }
  /** Documento largo: cada tema como rango [desde, hasta] de `secciones`. */
  temas?: { titulo: string; desde: number; hasta: number }[]
  /** Que el servidor termine y lo guarde aunque se cierre la pestaña. */
  trabajo?: PedidoTrabajo
}

export async function iaGenerar(input: PeticionGenerar & { temas?: undefined }, signal?: AbortSignal, onEvento?: (e: EventoIA) => void): Promise<MapaGenerado>
export async function iaGenerar(input: PeticionGenerar & { temas: NonNullable<PeticionGenerar['temas']> }, signal?: AbortSignal, onEvento?: (e: EventoIA) => void): Promise<LibroGenerado>
export async function iaGenerar(
  input: PeticionGenerar,
  signal?: AbortSignal,
  onEvento?: (e: EventoIA) => void,
): Promise<MapaGenerado | LibroGenerado> {
  const init: RequestInit = { method: 'POST', body: JSON.stringify(input), signal }
  const r = onEvento ? await leerRespuesta(await abrir('', init, 'application/x-ndjson'), onEvento) : ((await llamar('', init)) as Record<string, unknown>)
  return { ...r, trabajo: leerTrabajoHecho(r.trabajo) } as unknown as MapaGenerado | LibroGenerado
}

export type RamaGenerada = {
  doc: StoredDoc
  generadoPorIA: true
  stats: { accion: string; antes: number; nodos: number; dudosos?: number }
}

/**
 * Rehace, amplía o resume una rama. Viajan la rama (texto plano), el camino, las ramas vecinas y
 * solo el FRAGMENTO del documento de donde sale. En streaming, como el mapa entero.
 */
export async function iaRama(
  input: Partial<Cobro> & {
    accion: 'detalle' | 'resumir' | 'rehacer'
    modo: ModoIA
    titulo: string
    ruta: string[]
    rama: { d: number; t: string }[]
    vecinos: string[]
    secciones: Seccion[]
    unidad?: 'diapositiva'
  },
  signal?: AbortSignal,
  onEvento?: (e: EventoIA) => void,
): Promise<RamaGenerada> {
  const init: RequestInit = { method: 'POST', body: JSON.stringify(input), signal }
  if (!onEvento) return (await llamar('/rama', init)) as RamaGenerada
  const res = await abrir('/rama', init, 'application/x-ndjson')
  return (await leerRespuesta(res, onEvento)) as unknown as RamaGenerada
}
