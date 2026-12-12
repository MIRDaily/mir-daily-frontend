import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from '@/lib/supabaseBrowser'
import { IAError } from '@/lib/mapas/ia/types'
import type { Generacion } from '@/lib/ia/creditosTexto'
import {
  sanearBorradorEntero,
  sanearBorradorServidor,
  sanearTrabajo,
  type BorradorServidor,
  type BorradorServidorEntero,
  type Trabajo,
} from '@/lib/ia/trabajosDatos'

// IA en segundo plano: lo que el servidor tiene en marcha y los borradores sin revisar de la cuenta
// (GET /api/ia/trabajos). Un solo almacén para toda la web: mientras hay algo en marcha se pregunta cada
// pocos segundos; si no, solo al entrar y al volver a la pestaña. Es un extra: si falla, no molesta.

const CADA_MS = 4000

async function pedir(ruta: string, init: RequestInit = {}) {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  const token = session?.access_token
  if (!token) throw new IAError('Inicia sesión para usar la IA', 401)
  let res: Response
  try {
    res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/ia/trabajos${ruta}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    })
  } catch {
    throw new IAError('No se pudo conectar con el servidor')
  }
  const cuerpo = await res.json().catch(() => null)
  if (!res.ok) {
    throw new IAError(typeof cuerpo?.error === 'string' ? cuerpo.error : 'No se pudo completar la operación', res.status, typeof cuerpo?.codigo === 'string' ? cuerpo.codigo : '', cuerpo)
  }
  return cuerpo
}

export const nuevoId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
    })

// --- Almacén ------------------------------------------------------------------------------------------

export type EstadoTrabajos = { cargado: boolean; trabajos: Trabajo[]; borradores: BorradorServidor[] }
const VACIO: EstadoTrabajos = { cargado: false, trabajos: [], borradores: [] }
let estado = VACIO
let enCurso: Promise<void> | null = null
let reloj: ReturnType<typeof setTimeout> | null = null
const oyentes = new Set<() => void>()

const poner = (e: EstadoTrabajos) => {
  estado = e
  oyentes.forEach((f) => f())
}

function programar() {
  if (reloj) clearTimeout(reloj)
  reloj = null
  if (!oyentes.size || !estado.trabajos.some((t) => t.estado === 'en_curso')) return
  reloj = setTimeout(() => void refrescarTrabajos(), CADA_MS)
}

/** Vuelve a preguntar qué hay en marcha y qué borradores quedan. Nunca lanza. */
export function refrescarTrabajos(): Promise<void> {
  enCurso ??= (async () => {
    try {
      const r = await pedir('')
      const sanear = <T>(v: unknown, f: (x: unknown) => T | null) => (Array.isArray(v) ? v : []).flatMap((x) => f(x) ?? [])
      poner({ cargado: true, trabajos: sanear(r?.trabajos, sanearTrabajo), borradores: sanear(r?.borradores, sanearBorradorServidor) })
    } catch {
      // Sin sesión, sin red o un servidor anterior: lo último que se supo.
      poner({ ...estado, cargado: true })
    } finally {
      enCurso = null
      programar()
    }
  })()
  return enCurso
}

/** Los borradores de la cuenta, recién preguntados. Nunca lanza. */
export async function borradoresDeCuenta(): Promise<BorradorServidor[]> {
  await refrescarTrabajos()
  return estado.borradores
}

const suscribir = (f: () => void) => {
  oyentes.add(f)
  return () => {
    oyentes.delete(f)
  }
}

export function useTrabajosIA(): EstadoTrabajos {
  const e = useSyncExternalStore(suscribir, () => estado, () => VACIO)
  useEffect(() => {
    void refrescarTrabajos()
    const alVolver = () => {
      if (document.visibilityState === 'visible') void refrescarTrabajos()
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [])
  return e
}

// --- Acciones -----------------------------------------------------------------------------------------

/** El aviso ya se ha visto: no vuelve a salir (en ningún dispositivo). */
export function marcarVisto(id: string) {
  poner({ ...estado, trabajos: estado.trabajos.filter((t) => t.id !== id) })
  void pedir(`/${id}/visto`, { method: 'POST', body: '{}' }).catch(() => {})
}

export type RespuestaCancelar = { prevision: 'sin_texto' | 'gratis' | 'parcial'; creditos: number; cancelacionesGratisRestantes: number }

/** «Cancelar». null si ya había terminado (entonces lo generado está en la cuenta). */
export async function cancelarTrabajo(id: string): Promise<Partial<RespuestaCancelar> | null> {
  try {
    return (await pedir(`/${id}/cancelar`, { method: 'POST', body: '{}' })) as Partial<RespuestaCancelar>
  } catch (e) {
    if (e instanceof IAError && (e.status === 409 || e.status === 404)) return null
    throw e
  } finally {
    void refrescarTrabajos()
  }
}

const trabajo = async (id: string) => sanearTrabajo(await pedir(`/${id}`))

/** El borrador entero, o null si ya no está (guardado o descartado en otro sitio, o caducado). */
export async function leerBorradorServidor(id: string): Promise<BorradorServidorEntero | null> {
  try {
    return sanearBorradorEntero(await pedir(`/borradores/${id}`))
  } catch (e) {
    if (e instanceof IAError && e.status === 404) return null
    throw e
  }
}

/** Descartado, o ya guardado en su grupo. Nunca lanza. */
export async function borrarBorradorServidor(id: string): Promise<void> {
  olvidarEdicion(id)
  poner({ ...estado, borradores: estado.borradores.filter((b) => b.id !== id), trabajos: estado.trabajos.filter((t) => t.id !== id) })
  await pedir(`/borradores/${id}`, { method: 'DELETE' }).catch(() => {})
}

// La revisión a medias sube al servidor como mucho cada poco: cada cambio ya queda al momento en este
// navegador (IndexedDB), y al retomar manda la copia más reciente.
const RETARDO_MS = 2000
const pendientes = new Map<string, { t: ReturnType<typeof setTimeout>; subir: () => void }>()

const olvidarEdicion = (id: string) => {
  const p = pendientes.get(id)
  if (p) clearTimeout(p.t)
  pendientes.delete(id)
}

export function guardarEdicion(id: string, edicion: object, elementos: number) {
  olvidarEdicion(id)
  const subir = () => {
    pendientes.delete(id)
    void pedir(`/borradores/${id}`, { method: 'PUT', body: JSON.stringify({ edicion, elementos }) }).catch(() => {})
  }
  pendientes.set(id, { t: setTimeout(subir, RETARDO_MS), subir })
}

/** Al cerrar la revisión: sube ya lo que esperaba. */
export function subirEdicion(id: string) {
  const p = pendientes.get(id)
  if (!p) return
  clearTimeout(p.t)
  p.subir()
}

// --- Generar sin perder el hilo -----------------------------------------------------------------------

const esperar = (ms: number, signal: AbortSignal) =>
  new Promise<void>((ok, mal) => {
    const t = setTimeout(ok, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(t)
      mal(new DOMException('Cancelado', 'AbortError'))
    }, { once: true })
  })

/** ¿Se perdió la conexión (y no es un error del servidor ni una cancelación)? */
const esCorte = (e: unknown) => e instanceof IAError && e.status === 0

/**
 * Pide una generación. Si la conexión se corta a mitad (el móvil bloquea la pantalla, un cambio de red)
 * pero el servidor ya tenía el trabajo en marcha, no es un fallo: espera a que termine preguntando por él
 * y devuelve lo que guardó (`recuperar`).
 */
export async function generarEnServidor<T>(gen: Generacion, signal: AbortSignal, pedirla: () => Promise<T>, recuperar: (t: Trabajo) => Promise<T>): Promise<T> {
  try {
    return await pedirla()
  } catch (e) {
    if (!esCorte(e) || !gen.trabajoId || !gen.enServidor) throw e
  }
  const limite = Date.now() + 15 * 60_000
  while (Date.now() < limite) {
    const t = await trabajo(gen.trabajoId).catch((e) => {
      if (e instanceof IAError && e.status === 404) throw e
      return null // sigue sin haber red: se vuelve a intentar
    })
    if (signal.aborted) throw new DOMException('Cancelado', 'AbortError')
    if (t && t.estado !== 'en_curso') {
      marcarVisto(t.id)
      if (t.estado === 'listo') return recuperar(t)
      throw new IAError(t.error ?? 'Generación cancelada', 502, t.estado)
    }
    await esperar(CADA_MS, signal)
  }
  throw new IAError('Sigue en marcha en el servidor. Te avisaremos en Studio cuando termine.')
}
