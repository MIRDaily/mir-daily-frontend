import { supabase } from '@/lib/supabaseBrowser'
import { debugFetch } from '@/lib/debugRSC'

const API_URL = process.env.NEXT_PUBLIC_API_URL

/** Una asignatura del catálogo; `peso`: cuántas de cada 200 preguntas del MIR suelen ser suyas. */
export type AsignaturaPanel = { id: number; nombre: string; corto: string; peso: number }
export type TemaPanel = { id: number; asig: number; nombre: string; peso: number }

/** [días hace, tema, modo (0 Daily, 1 simulacros, 2 mazos), aciertos, fallos, en blanco, segundos] */
export type FilaPanel = [number, number, number, number, number, number, number]

export type DailyPanel = { hace: number; correct: number; score: number; avgTime: number }

/** GET /api/panel: todo lo que enseña el Panel con mapa (backend, src/utils/panelMapa.js). */
export type DatosPanel = {
  /** Hoy en Madrid, YYYY-MM-DD: el «hace 0» de todo lo demás. */
  hoy: string
  /** Hace cuántos días fue la primera respuesta (0 si no hay ninguna). */
  inicio: number
  asignaturas: AsignaturaPanel[]
  temas: TemaPanel[]
  filas: FilaPanel[]
  totalDailys: number
  /** Los últimos 30, del más antiguo al más reciente. */
  dailys: DailyPanel[]
  /** Días hace de cada entrada a la web en los últimos 30 días. */
  accesos: number[]
  racha: { actual: number; mejor: number }
}

export async function fetchPanel(): Promise<DatosPanel> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const res = await debugFetch('panelService/api/panel', () =>
    fetch(`${API_URL}/api/panel`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }),
  )
  if (!res.ok) throw new Error(`Panel (${res.status})`)
  return (await res.json()) as DatosPanel
}
