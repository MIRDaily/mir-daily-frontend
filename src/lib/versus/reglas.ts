/* ════════════════════════════════════════════════════════════════════════
   Lo que el Versus cuenta y cómo lo dice: los modos, las cifras, la carrera y
   quién queda dónde. Aquí no se decide nada del juego (eso es del servidor): se
   traduce lo que manda. Sin React ni navegador, para poder probarlo suelto.

   Es lo mismo que `reglas_versus.dart` en la app: si se cambia una frase o una
   cuenta, que cambie en los dos sitios.
═══════════════════════════════════════════════════════════════════════════ */
import type {
  VersusConfig,
  VersusLobbyDraft,
  VersusMode,
  VersusPlayer,
  VersusRevealEvent,
  VersusRoundContent,
  VersusScore,
} from './types'

// ---- Los modos ---------------------------------------------------------------------------------

export type ModoJugable = 'classic' | 'mir_rank' | 'survival'

export type FichaModo = {
  id: ModoJugable
  icono: string
  nombre: string
  /** El nombre donde hay poco sitio. */
  corto: string
  que: string
  /** En una línea, bajo la voz de la salida. */
  regla: string
}

export const MODOS: readonly FichaModo[] = [
  {
    id: 'classic',
    icono: 'bolt',
    nombre: 'Clásico',
    corto: 'Clásico',
    que: 'Acertar y ser rápido. Cada segundo que tardas, la pregunta vale menos.',
    regla: 'Acertar rápido da más puntos',
  },
  {
    id: 'mir_rank',
    icono: 'trending_up',
    nombre: 'Número de orden',
    corto: 'N.º de orden',
    que: 'Cuenta las netas, como el MIR: acertar suma 1 y fallar resta un tercio. La velocidad no da nada.',
    regla: 'Acertar suma 1 y fallar resta un tercio',
  },
  {
    id: 'survival',
    icono: 'favorite',
    nombre: 'Guardia',
    corto: 'Guardia',
    que: 'Quien falla pierde una vida. Gana el último en pie.',
    regla: 'Quien falla pierde una vida',
  },
]

export const fichaDe = (modo: string | null | undefined): FichaModo => MODOS.find((m) => m.id === modo) ?? MODOS[0]

/**
 * A qué se juega en esta sala. El modo se fija en /start y no viaja con las fases, así que
 * `room.mode` puede llegar desfasado: si alguien tiene vidas, es Guardia.
 */
export const modoDeSala = (modo: VersusMode, jugadores: readonly VersusPlayer[]): ModoJugable =>
  jugadores.some((j) => j.lives != null) ? 'survival' : fichaDe(modo).id

/** Al fallo número N, fuera: con 3 vidas se aguantan dos. */
export const cuantoAguantas = (vidas: number): string =>
  vidas <= 1
    ? 'Muerte súbita: al primer fallo, fuera'
    : `Al ${['segundo', 'tercer', 'cuarto', 'quinto'][Math.min(vidas, 5) - 2]} fallo, fuera`

/**
 * Para qué da el tiempo elegido. Medido sobre el banco (24/12/2026), a unos 1.000 caracteres por
 * minuto: en 30 s se lee entera la mitad de las preguntas; en 60, el 94 %; en 90, el 99 %.
 */
export const paraQueDa = (segundos: number): string =>
  segundos < 45 ? 'Solo para las cortas' : segundos < 75 ? 'Da para casi todas' : 'Con calma'

/**
 * Más o menos cuánto dura la partida: responder, ver la solución y la cuenta atrás. La pregunta se
 * cierra en cuanto han respondido todos, así que doblar el tiempo no dobla la partida.
 */
export const minutosDePartida = (preguntas: number, segundos: number): number =>
  Math.max(1, Math.round((preguntas * (22 + segundos * 0.6)) / 60))

// ---- Cifras ------------------------------------------------------------------------------------

/** «1.651», «−0,33», «2,67». Con el signo menos de verdad y sin decimales que no hagan falta. */
export const cifra = (n: number): string =>
  (n < -0.004 ? '−' : '') + Math.abs(n).toLocaleString('es-ES', { useGrouping: 'always', maximumFractionDigits: 2 })

export const conSigno = (n: number): string => (n > 0.004 ? '+' : '') + cifra(n)

/** «4,2 s», sin que la «s» pueda irse sola a la línea siguiente. */
export const enSegundos = (ms: number): string =>
  `${(ms / 1000).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0s`

/**
 * Los puntos, como se enseñan. El servidor guarda Número de orden en enteros (+3 y −1); aquí se
 * enseña en netas, que es lo mismo entre tres: una pregunta vale como mucho 1 y la clasificación no
 * cambia. Así puntúa también el simulacro.
 */
export const puntosDe = (modo: ModoJugable, crudos: number): number => (modo === 'mir_rank' ? crudos / 3 : crudos)

/** «3 netas», «1 punto». */
export function unidad(modo: ModoJugable, n: number): string {
  const una = Math.abs(Math.abs(n) - 1) < 0.004
  return modo === 'mir_rank' ? `${cifra(n)} ${una ? 'neta' : 'netas'}` : `${cifra(n)} ${una ? 'punto' : 'puntos'}`
}

/** «Ana, Luis y Eva». */
/** «Marcos e Inés»: ante el sonido «i», la «y» es «e». */
const conj = (s: string) => (/^h?[ií](?![aeou])/i.test(s) ? 'e' : 'y')
export const enLista = (l: readonly string[]): string =>
  l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} ${conj(l[l.length - 1])} ${l[l.length - 1]}`

/** Clásico: lo que vale acertar tras `van` ms, de 1.000 a 500. */
export const valeAhora = (van: number, dura: number): number =>
  Math.round(1000 * (1 - 0.5 * Math.min(1, Math.max(0, van / Math.max(1, dura)))))

// ---- Presencia ---------------------------------------------------------------------------------

export const estaFuera = (j: Pick<VersusPlayer, 'connected' | 'left'>): boolean => j.left || !j.connected
export const haCaido = (j: Pick<VersusPlayer, 'eliminatedAtIdx'>): boolean => j.eliminatedAtIdx != null

// ---- La carrera --------------------------------------------------------------------------------

/** Cómo va uno. */
export type Marca = {
  puntos: number
  /** Hasta dónde ha llegado en la pista, de 0 a 1. */
  x: number
  puesto: number
  vidas: number | null
  /** Guardia: la pregunta en la que cayó (índice). */
  caeEn: number | null
  /** Ya hay alguna ronda contada. */
  jugado: boolean
}

export const marcaInicial = (jugadores: readonly VersusPlayer[]): Record<string, Marca> =>
  Object.fromEntries(
    jugadores.map((j) => [j.id, { puntos: 0, x: 0, puesto: 1, vidas: j.lives, caeEn: j.eliminatedAtIdx, jugado: false }]),
  )

/**
 * Las vidas de uno contada ya esta ronda. La plantilla con las vidas nuevas llega un instante después que la
 * corrección, así que mientras tanto se descuenta aquí a partir de las que tenía (`antes`).
 */
export function vidasTras(f: VersusRevealEvent, j: VersusPlayer, antes: number | null | undefined): number | null {
  if (f.eliminated.includes(j.id)) return 0
  if (j.lives == null || !f.wounded.includes(j.id) || antes == null) return j.lives
  // Herido es quien no ha caído: como poco, le queda una.
  return Math.max(1, Math.min(j.lives, antes - 1))
}

/**
 * Guardia: una ronda no puede dejar la sala vacía. Si todos los que siguen en pie gastan a la vez la última vida, el
 * servidor se la devuelve: llegan como heridos y no cae nadie. Se les reconoce porque ya solo tenían una. Si no se sabe
 * cuántas tenían (se ha recargado con la solución puesta), valen las de la partida.
 */
export function salvados(f: VersusRevealEvent, antes: Readonly<Record<string, Marca | undefined>>, vidas: number): string[] {
  return f.wounded.filter((id) => (antes[id]?.vidas ?? vidas) === 1)
}

/**
 * El marcador tras una ronda. El primero avanza con las preguntas y el resto, en proporción a él; en
 * Guardia avanza quien sigue en pie.
 */
export function carreraTras(
  f: VersusRevealEvent,
  jugadores: readonly VersusPlayer[],
  modo: ModoJugable,
  antes: Record<string, Marca> = {},
): Record<string, Marca> {
  const guardia = modo === 'survival'
  const total = Math.max(1, f.total ?? f.idx + 1)
  const hechas = f.idx + 1
  const puntos = new Map(f.scores.map((s) => [s.playerId, puntosDe(modo, s.score)]))
  const tope = Math.max(1, ...puntos.values())
  return Object.fromEntries(
    jugadores.map((j) => {
      const p = puntos.get(j.id) ?? 0
      // Quién cae viene en la corrección; la plantilla puede llegar un poco después.
      const caeEn = j.eliminatedAtIdx ?? (f.eliminated.includes(j.id) ? f.idx : null)
      const x = guardia ? (caeEn ?? hechas) / total : (Math.max(0, p) / tope) * (hechas / total)
      return [
        j.id,
        {
          puntos: p,
          x: Math.min(1, Math.max(0, x)),
          puesto: 1 + [...puntos.values()].filter((o) => o > p + 0.0001).length,
          vidas: vidasTras(f, j, antes[j.id]?.vidas),
          caeEn,
          jugado: true,
        },
      ]
    }),
  )
}

/** La línea bajo el marcador: a cuánto vas de quién. */
export function comoVas(marca: Record<string, Marca>, jugadores: readonly VersusPlayer[], yo: string | null, modo: ModoJugable): string {
  if (modo === 'survival') {
    // Por el marcador, no por la plantilla: no se adelanta a la caída.
    const v = jugadores.filter((j) => marca[j.id]?.caeEn == null && !j.left).length
    return v === 1 ? 'Queda 1 en pie' : `Quedan ${v} en pie`
  }
  const mia = yo ? marca[yo] : undefined
  if (!mia?.jugado) return ''
  const otros = Object.entries(marca).filter(([id]) => id !== yo).map(([, m]) => m.puntos)
  if (mia.puesto === 1) {
    const segundo = otros.length ? Math.max(...otros) : 0
    if (Math.abs(mia.puntos - segundo) < 0.004) return 'Vais empatados en cabeza'
    return `Vas en cabeza por ${unidad(modo, mia.puntos - segundo)}`
  }
  const lider = jugadores.find((j) => marca[j.id]?.puesto === 1)
  if (!lider) return ''
  return `Vas ${mia.puesto}.º, a ${unidad(modo, marca[lider.id].puntos - mia.puntos)} de ${lider.nickname}`
}

// ---- El final ----------------------------------------------------------------------------------

export type Puesto = {
  puesto: number
  jugador: VersusPlayer
  puntos: number
  aciertos: number
  /** Su sitio en la sala: el color de su calle. */
  orden: number
}

/**
 * Del primero al último, con los empates en el mismo puesto. En Guardia manda hasta dónde aguantó cada
 * uno y, a igualdad, los aciertos. Entre empatados, tú delante.
 */
export function clasificacion(scores: readonly VersusScore[], jugadores: readonly VersusPlayer[], modo: ModoJugable, yo: string | null): Puesto[] {
  const de = new Map(scores.map((s) => [s.playerId, s]))
  const altura = (j: VersusPlayer) => {
    const p = de.get(j.id)?.score ?? 0
    return modo === 'survival' ? (j.eliminatedAtIdx ?? 9999) * 1000 + p : p
  }
  return jugadores
    .map((jugador, orden) => ({ jugador, orden, alto: altura(jugador) }))
    .sort((a, b) => b.alto - a.alto || Number(b.jugador.id === yo) - Number(a.jugador.id === yo) || a.orden - b.orden)
    .map(({ jugador, orden, alto }) => ({
      puesto: 1 + jugadores.filter((o) => altura(o) > alto).length,
      jugador,
      puntos: puntosDe(modo, de.get(jugador.id)?.score ?? 0),
      aciertos: de.get(jugador.id)?.correct ?? 0,
      orden,
    }))
}

/** Los puestos para el ascensor: del último al primero, los empatados juntos y, entre ellos, tú delante. */
export function gruposDelPodio(filas: readonly Puesto[]) {
  const l: { puesto: number; gente: { id: string; orden: number; nombre: string; avatar: number; bot?: boolean }[] }[] = []
  for (const p of [...filas].reverse()) {
    const j = { id: p.jugador.id, orden: p.orden, nombre: p.jugador.nickname, avatar: p.jugador.avatarId, bot: p.jugador.isBot }
    const ultimo = l[l.length - 1]
    if (ultimo?.puesto === p.puesto) ultimo.gente.unshift(j)
    else l.push({ puesto: p.puesto, gente: [j] })
  }
  return l
}

/** Lo que se dice al acabar: el titular y una línea. */
export function desenlace(filas: readonly Puesto[], yo: string | null, modo: ModoJugable): { titulo: string; detalle: string } {
  if (filas.length === 0) return { titulo: 'Se acabó', detalle: '' }
  const uno = filas[0]
  const mio = filas.find((p) => p.jugador.id === yo)
  if (!mio) return { titulo: `Gana ${uno.jugador.nickname}`, detalle: '' }
  const dos = filas[1]
  const primeros = filas.filter((p) => p.puesto === 1).length
  const caeEn = mio.jugador.eliminatedAtIdx

  if (modo === 'survival') {
    const vivos = filas.filter((p) => !haCaido(p.jugador)).length
    if (mio.puesto === 1) {
      if (vivos > 1) {
        return primeros > 1
          ? { titulo: 'Empate en cabeza', detalle: `Acabáis ${vivos} en pie y con los mismos aciertos.` }
          : { titulo: '¡Has ganado!', detalle: `Acabáis ${vivos} en pie y tú eres quien más acierta.` }
      }
      const cayo = dos?.jugador.eliminatedAtIdx
      return { titulo: '¡El último en pie!', detalle: cayo == null ? '' : `${dos.jugador.nickname} aguantó hasta la ${cayo + 1}.` }
    }
    return {
      titulo: `Quedas ${mio.puesto}.º`,
      detalle:
        caeEn == null
          ? `Acabas en pie, pero ${uno.jugador.nickname} acierta más.`
          : `Caes en la ${caeEn + 1}. ${uno.jugador.nickname} aguanta más que nadie.`,
    }
  }
  if (mio.puesto === 1) {
    if (primeros > 1) return { titulo: 'Empate en cabeza', detalle: 'No hay quien os separe. Pide la revancha.' }
    return { titulo: '¡Has ganado!', detalle: dos ? `Le sacas ${unidad(modo, mio.puntos - dos.puntos)} a ${dos.jugador.nickname}.` : '' }
  }
  return { titulo: `Quedas ${mio.puesto}.º`, detalle: `A ${unidad(modo, uno.puntos - mio.puntos)} de ${uno.jugador.nickname}.` }
}

/** El aviso de quién cae. `caen`, por nombre y sin ti; `frase`, la del dibujo, si cae uno solo. */
export function avisoDeCaida({ caigoYo, caen, idx, vivos, frase = '', soloYo = false }: { caigoYo: boolean; caen: readonly string[]; idx: number; vivos: number; frase?: string; soloYo?: boolean }): { titulo: string; detalle: string } {
  const f = frase && caen.length + (caigoYo ? 1 : 0) === 1 ? `${frase} ` : ''
  if (caigoYo) {
    const conmigo = caen.length ? ` Contigo ${caen.length > 1 ? 'caen' : 'cae'} ${enLista(caen)}.` : ''
    return { titulo: 'Se acabó tu guardia', detalle: `${f}Llegas hasta la ${idx + 1}.${conmigo}${vivos > 1 ? ' Ahora miras cómo sigue.' : ''}` }
  }
  return {
    titulo: `${caen.length > 1 ? 'Caen' : 'Cae'} ${enLista(caen)}`,
    detalle: `${f}${vivos === 1 ? (soloYo ? 'Solo quedas tú en pie.' : 'Solo queda uno en pie.') : `Quedan ${vivos}\u00a0en\u00a0pie.`}`,
  }
}

const DE_GOLPE = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho']

/** El mismo aviso cuando caen cuatro o más, que tienen una escena para todos: sin la lista de nombres, que ya salen en ella. */
export function avisoDeCaidaConjunta({ caigoYo, cuantos, idx, vivos, frase, soloYo = false }: { caigoYo: boolean; cuantos: number; idx: number; vivos: number; frase: string; soloYo?: boolean }): { titulo: string; detalle: string } {
  if (caigoYo) return { titulo: 'Se acabó tu guardia', detalle: `${frase} Llegas hasta la ${idx + 1} y contigo caen ${DE_GOLPE[cuantos - 1]} más.` }
  return { titulo: `Caen ${DE_GOLPE[cuantos]} de golpe`, detalle: `${frase} ${vivos === 1 ? (soloYo ? 'Solo quedas tú en pie.' : 'Solo queda uno en pie.') : `Quedan ${vivos}\u00a0en\u00a0pie.`}` }
}

// ---- Lo que ha pasado en la partida ------------------------------------------------------------

/** Una ronda ya corregida, para la barra de progreso y el repaso. El servidor no las repite al acabar. */
export type Ronda = VersusRoundContent & {
  idx: number
  correctIndex: number
  explanation: string | null
  questionId: number | null
  /** Tu respuesta. Null si la dejaste en blanco o ya no jugabas. */
  elegida: number | null
  acertada: boolean
  /** Lo que tardaste, en ms. Null si no respondiste. */
  tardaste: number | null
  /** Los demás también: quién acertó. */
  aciertan: string[]
}

export function rondaDe(f: VersusRevealEvent, yo: string | null): Ronda | null {
  if (!f.options || f.statement === undefined) return null
  const mia = f.results.find((r) => r.playerId === yo)
  return {
    idx: f.idx,
    total: f.total ?? f.idx + 1,
    statement: f.statement,
    subject: f.subject ?? null,
    topic: f.topic ?? null,
    hasImage: Boolean(f.hasImage),
    imageUrl: f.imageUrl ?? null,
    options: f.options,
    correctIndex: f.correctIndex,
    explanation: f.explanation,
    questionId: f.questionId ?? null,
    elegida: mia?.selected ?? null,
    acertada: mia?.isCorrect === true,
    tardaste: mia && mia.selected != null ? mia.msTaken : null,
    aciertan: f.results.filter((r) => r.isCorrect).map((r) => r.playerId),
  }
}

/** Las que contaron para ti: en Guardia, hasta la que caíste. */
export const mientrasJugabas = (rondas: readonly Ronda[], yo: VersusPlayer | undefined): Ronda[] =>
  rondas.filter((r) => yo?.eliminatedAtIdx == null || r.idx <= yo.eliminatedAtIdx)

// ---- El borrador del anfitrión -----------------------------------------------------------------

const entero = (v: unknown, min: number, max: number): number | null => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : null
}

/**
 * Lo que el anfitrión va marcando, tal como llega por el canal. Es decorativo: lo dice otro cliente y
 * cualquiera con el código podría inventárselo, así que se lee con desconfianza y no decide nada (la
 * configuración de verdad va en /start). La app lo manda aplanado, sin `payload`; la web, dentro.
 */
export function leeBorrador(mensaje: unknown): VersusLobbyDraft | null {
  if (!mensaje || typeof mensaje !== 'object') return null
  const m = mensaje as Record<string, unknown>
  const d = (m.payload && typeof m.payload === 'object' ? m.payload : m) as Record<string, unknown>
  const subjects = Array.isArray(d.subjects)
    ? d.subjects.filter((s): s is string => typeof s === 'string').slice(0, 40).map((s) => s.slice(0, 60))
    : []
  return {
    mode: MODOS.some((x) => x.id === d.mode) ? (d.mode as ModoJugable) : null,
    lives: entero(d.lives, 1, 5) ?? 1,
    count: entero(d.count, 1, 50) ?? 10,
    subjects,
    all: d.all === true,
    seconds: d.seconds == null ? null : entero(d.seconds, 5, 120),
  }
}

/** El valor de la lista más cercano a `v`. */
export const masCercano = (lista: readonly number[], v: number): number =>
  lista.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))

/** «Cardiología, Neumología y 2 más». */
export function nombresDe(nombres: readonly string[], todas: boolean): string {
  if (todas) return 'Todas'
  if (nombres.length === 0) return 'Ninguna'
  return nombres.length > 2 ? `${nombres[0]}, ${nombres[1]} y ${nombres.length - 2} más` : enLista(nombres)
}

/** Cuántas calles sobran en la pista de la sala: siempre cuatro a la vista, y una libre mientras quepa gente. */
export const callesLibres = (n: number, maximo = 8): number => (n < 4 ? 4 - n : n < maximo ? 1 : 0)

/** Lo que ha escrito o pegado alguien, en código de sala. Vale el enlace entero. */
export function leeCodigo(bruto: string): string {
  const enlace = bruto.match(/versus\/([a-z0-9]{6})(?![a-z0-9])/i)
  return (enlace ? enlace[1] : bruto)
    .toUpperCase()
    .replace(/[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g, '')
    .slice(0, 6)
}

/** ¿Esta sala es una revancha? Nace con la configuración de la partida anterior. */
export const esRevancha = (config: VersusConfig | undefined): boolean => (config?.selection?.subjectIds?.length ?? 0) > 0

// ---- La salida ---------------------------------------------------------------------------------

/** Lo que se dice mientras se espera a quien está cargando. `yo`: también falto yo, y es lo que me importa. */
export function aQuienSeEspera(nombres: readonly string[], yo: boolean): string {
  if (yo) return 'Cargando lo que te falta…'
  if (nombres.length === 0) return '¡Ya estamos todos!'
  return nombres.length > 2 ? `Esperando a ${nombres.length} personas…` : `Esperando a ${enLista(nombres)}…`
}

// ---- La sala -----------------------------------------------------------------------------------

/** Lo que ha cambiado en la sala, para decirlo en el marcador: lo último que importe. Null si no hay nada que decir. */
export function novedadEnSala(antes: readonly VersusPlayer[], ahora: readonly VersusPlayer[], yo: string | null): { quien: string; que: string; llega?: boolean; sale?: boolean } | null {
  const estaban = new Map(antes.map((j) => [j.id, j]))
  let dice: { quien: string; que: string; llega?: boolean } | null = null
  const entran: VersusPlayer[] = []
  for (const j of ahora) {
    const a = estaban.get(j.id)
    estaban.delete(j.id)
    if (j.id === yo) continue
    if (!a) entran.push(j)
    else if (a.connected && !j.connected) dice = { quien: j.nickname, que: 'se ha desconectado' }
    else if (!a.connected && j.connected) dice = { quien: j.nickname, que: 'ha vuelto' }
  }
  const salen = [...estaban.values()].filter((j) => j.id !== yo)
  const e = entran[entran.length - 1]
  if (e) {
    // Una persona va antes que un bot: si no cabe, el bot le deja su calle.
    const cede = e.isBot ? undefined : salen.find((j) => j.isBot)
    return { quien: e.nickname, que: `entra por la calle ${ahora.indexOf(e) + 1}${cede ? `. ${cede.nickname} le deja el sitio` : ''}`, llega: true }
  }
  return salen.length ? { quien: salen[0].nickname, que: 'ha salido', sale: true } : dice
}
