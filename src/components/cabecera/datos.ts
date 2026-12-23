import type { HeaderBackAction } from '@/providers/HeaderUIProvider'
import type { ProgressResponse } from '@/services/progressService'

/* Cuentas de la cabecera, sin React ni red. */

/** Los cortes y colores de la llama, los mismos que StreakFlame.tsx. */
const LLAMA: ReadonlyArray<readonly [number, string, string]> = [
  [0, '#C9C3BE', '#EAE4E2'],
  [1, '#EDB53F', '#FBE2A0'],
  [7, '#EA8600', '#FFCE7A'],
  [15, '#DE6A2B', '#FFB067'],
  [30, '#C4655A', '#F3A183'],
]
export function colorLlama(racha: number): { cuerpo: string; corazon: string } {
  let c = LLAMA[0]
  for (const l of LLAMA) if (racha >= l[0]) c = l
  return { cuerpo: c[1], corazon: c[2] }
}
/** Días que faltan para que la llama cambie de color, o 0 si ya está en el último. */
export function siguienteLlama(racha: number): number {
  const s = LLAMA.find(([m]) => m > racha)
  return s ? s[0] - racha : 0
}

/** El día de hoy en Madrid, que es el que usa el servidor (AAAA-MM-DD). */
export const hoyEnMadrid = (ahora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(ahora)
const suma = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

/** ¿Está hecho el Daily de hoy? Lo dice su desafío; si no viniera, el último día activo. */
export function dailyHecho(d: ProgressResponse): boolean {
  const reto = d.daily.find((c) => c.metric === 'daily_complete')
  return reto ? reto.completed : d.progress.lastActiveDay === hoyEnMadrid()
}

/**
 * Los siete días de esta semana. Un día cuenta si el historial tiene su Daily o si lo cubre la racha
 * (un protector mantiene la racha sin Daily).
 */
export function diasDeLaSemana(racha: number, ultimo: string | null, conDaily: string[], hecho: boolean, hoy = hoyEnMadrid()) {
  const lunes = suma(hoy, -((new Date(`${hoy}T12:00:00Z`).getUTCDay() + 6) % 7))
  const desde = ultimo && racha > 0 ? suma(ultimo, 1 - racha) : null
  return [...'LMXJVSD'].map((letra, i) => {
    const dia = suma(lunes, i)
    const enRacha = !!desde && !!ultimo && dia >= desde && dia <= ultimo
    return { letra, hoy: dia === hoy, si: dia === hoy ? hecho : dia < hoy && (enRacha || conDaily.includes(dia)) }
  })
}

/** Nombre de las páginas que ponen la flecha de volver sin decir dónde estás. */
const TITULOS: Record<string, string> = {
  '/decks': 'Mis mazos',
  '/mapas': 'Mis mapas',
  '/studio/electros': 'Electros',
  '/studio/electros/academia': 'Academia',
  '/studio/electros/explorador': 'Explorador',
  '/studio/minijuegos': 'Minijuegos',
}

/** La ruta de una página interior: por dónde se vuelve y dónde estás (null si la página no lo dice). */
export function pasosDe(volver: HeaderBackAction, ruta: string): { pasos: Array<{ label: string; href: string }>; aqui: string | null } {
  // Las páginas dicen «Estudio» y la pestaña, «Studio»: aquí, el mismo nombre que la pestaña.
  const raiz = { label: volver.href === '/studio' ? 'Studio' : volver.label, href: volver.href }
  return { pasos: [raiz, ...(volver.trail ?? [])], aqui: volver.current ?? TITULOS[ruta] ?? null }
}
