'use client'

// Acceso a datos del simulacro a través del BACKEND (no directo a Supabase).
// El backend exige autenticación y nunca envía la respuesta correcta en
// /questions; la corrección se valida en el servidor vía /check.

import { supabase } from '@/lib/supabaseBrowser'
import { SimulacroApiError } from './errores'
import type {
  ExamenSinTiempo,
  SimulacroAMediasResumen,
  SimulacroCalendarDay,
  SimulacroCierre,
  SimulacroConfig,
  SimulacroHistoryDetail,
  SimulacroHistoryScope,
  SimulacroHistorySession,
  SimulacroLote,
  SimulacroMode,
  SimulacroResult,
  SimulacroTirada,
  SimulacroTiradaContinuada,
  SmartSimulacroPlan,
  Subject,
  TiempoExamen,
  Topic,
} from './types'

const API_URL = process.env.NEXT_PUBLIC_API_URL

if (!API_URL) {
  throw new Error('NEXT_PUBLIC_API_URL no definida: revisa variables de entorno')
}

// El último token usado: al cerrar la pestaña no da tiempo a pedir la sesión (es asíncrono).
let ultimoToken: string | null = null

async function getToken(): Promise<string> {
  const { data, error } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (error || !token) throw new Error('No hay sesión activa.')
  ultimoToken = token
  return token
}

/** Una respuesta que no llega en este tiempo cuenta como fallo de red (y se reintenta). */
const ESPERA_MS = 20_000

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getToken()
  const response = await fetch(`${API_URL}/api/simulacro${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  })

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { error?: string; code?: string; active?: SimulacroAMediasResumen }
      | null
    throw new SimulacroApiError(payload?.error || `Error de red (${response.status})`, response.status, payload?.code, payload?.active)
  }

  return (await response.json()) as T
}

export async function fetchSubjects(): Promise<Subject[]> {
  const { subjects } = await apiFetch<{ subjects: Subject[] }>('/subjects')
  return subjects ?? []
}

export async function fetchTopics(subjectIds: number[]): Promise<Topic[]> {
  if (subjectIds.length === 0) return []
  const { topics } = await apiFetch<{ topics: Topic[] }>(
    `/topics?subjects=${subjectIds.join(',')}`,
  )
  return topics ?? []
}

/** Qué empezar: lo elegido en el creador, la tirada que ya preparó «a tu medida» (`prepared`) o un examen. */
export type InicioSimulacro = {
  /** Descarta el simulacro que hubiera a medias. Sin esto, si lo hay, falla con code `active_exists`. */
  replace?: boolean
} & (
  | { exam: true }
  | ({ mode: SimulacroMode; showSubject?: boolean; showOrigin?: boolean } & (
      | { prepared: string }
      | Pick<SimulacroConfig, 'subjectIds' | 'topicIds' | 'count' | 'weights'>
    ))
)

// Empieza un simulacro: el servidor sortea, guarda la tirada y devuelve las preguntas sin la correcta. El
// reparto «MIR» (`weights`) también lo hace él. null = no hay preguntas con esa selección.
export async function startSimulacro(inicio: InicioSimulacro): Promise<SimulacroTirada | null> {
  const tirada = await apiFetch<SimulacroTirada>('/start', { method: 'POST', body: JSON.stringify(inicio) })
  return tirada.questions?.length ? tirada : null
}

/** El que está a medias y, si un examen se quedó sin tiempo hace poco, cuál. */
export async function fetchSimulacroAMedias(): Promise<{
  active: SimulacroAMediasResumen | null
  timedOut: ExamenSinTiempo | null
}> {
  const r = await apiFetch<{ active?: SimulacroAMediasResumen | null; timedOut?: ExamenSinTiempo | null }>('/active')
  return { active: r.active ?? null, timedOut: r.timedOut ?? null }
}

/** Lo continúa en este dispositivo (los demás dejan de poder guardar). */
export async function resumeSimulacro(sessionId: string): Promise<SimulacroTiradaContinuada> {
  return apiFetch<SimulacroTiradaContinuada>('/resume', { method: 'POST', body: JSON.stringify({ sessionId }) })
}

/** Guarda un lote del borrador. No corrige. En un examen contesta cuánto queda. */
export async function saveSimulacro(lote: SimulacroLote): Promise<TiempoExamen> {
  return apiFetch<TiempoExamen>('/answers', { method: 'POST', body: JSON.stringify(lote), signal: AbortSignal.timeout(ESPERA_MS) })
}

/** Lo mismo con la pestaña cerrándose: sale en el acto y nadie espera la respuesta. */
export function saveSimulacroOnLeave(lote: SimulacroLote): void {
  if (!ultimoToken) return
  try {
    void fetch(`${API_URL}/api/simulacro/answers`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ultimoToken}` },
      body: JSON.stringify(lote),
    }).catch(() => {})
  } catch {
    /* cuerpo demasiado grande para keepalive: queda apuntado en el dispositivo */
  }
}

/** Lo cierra sin terminar: lo respondido cuenta para las estadísticas; ni historial ni bono. */
export async function discardSimulacro(sessionId: string): Promise<void> {
  await apiFetch('/finish', { method: 'POST', body: JSON.stringify({ sessionId, abandoned: true }) })
}

// Simulacro a tu medida: el backend elige las 30 preguntas según los puntos
// débiles del usuario y devuelve, además, el desglose por asignatura y si hay
// señal suficiente (coverage). Igual que /questions, nunca trae la respuesta
// correcta: la corrección sigue pasando por /check.
export async function fetchSmartSimulacro(count = 30): Promise<SmartSimulacroPlan> {
  const plan = await apiFetch<SmartSimulacroPlan>('/smart', {
    method: 'POST',
    body: JSON.stringify({ count }),
  })
  return {
    sessionId: plan.sessionId ?? null,
    questions: plan.questions ?? [],
    composition: plan.composition ?? [],
    coverage: plan.coverage ?? 'insufficient',
  }
}

// Corrige en el servidor las respuestas indicadas (corrección inmediata) y devuelve, solo para esas
// preguntas, la opción correcta y la explicación. `selectedIndex: null` = en blanco. Queda guardada: la
// primera corrección de cada pregunta es la que vale, y reintentar devuelve lo mismo.
export async function checkSimulacroAnswers(
  answers: { questionId: number; selectedIndex: number | null; timeSpent?: number }[],
  sessionId: string,
  turn: number,
): Promise<SimulacroResult[]> {
  if (answers.length === 0) return []
  const { results } = await apiFetch<{ results: SimulacroResult[] }>('/check', {
    method: 'POST',
    body: JSON.stringify({ answers, sessionId, turn }),
    signal: AbortSignal.timeout(ESPERA_MS),
  })
  return results ?? []
}

// Termina el simulacro: guarda las últimas respuestas, lo corrige entero y lo deja en el historial, todo o
// nada. Se puede repetir hasta que conteste: devuelve siempre lo mismo.
export async function finishSimulacro(lote: SimulacroLote): Promise<SimulacroCierre> {
  return apiFetch<SimulacroCierre>('/finish', {
    method: 'POST',
    body: JSON.stringify(lote),
    signal: AbortSignal.timeout(ESPERA_MS),
  })
}

export async function fetchSimulacroHistory(
  limit = 20,
  offset = 0,
  scope: SimulacroHistoryScope = 'full',
): Promise<SimulacroHistorySession[]> {
  const { sessions } = await apiFetch<{ sessions: SimulacroHistorySession[] }>(
    `/history?limit=${limit}&offset=${offset}&scope=${scope}`,
  )
  return sessions ?? []
}

export async function fetchSimulacroHistoryDetail(
  sessionId: string,
): Promise<SimulacroHistoryDetail> {
  return apiFetch<SimulacroHistoryDetail>(`/history/${sessionId}`)
}

// from/to en formato YYYY-MM-DD (año natural elegido en el heatmap-calendario).
export async function fetchSimulacroCalendar(
  from: string,
  to: string,
): Promise<SimulacroCalendarDay[]> {
  const { days } = await apiFetch<{ days: SimulacroCalendarDay[] }>(
    `/calendar?from=${from}&to=${to}`,
  )
  return days ?? []
}
