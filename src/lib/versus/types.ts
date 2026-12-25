export type VersusMode =
  | 'classic'
  | 'mir_rank'
  | 'survival'
  | 'image'
  | 'progressive'

// 'picks' es la fase en la que ya se ve qué ha elegido cada jugador pero
// todavía no cuál era la correcta.
export type VersusStatus =
  | 'lobby'
  | 'question'
  | 'picks'
  | 'reveal'
  | 'scoreboard'
  | 'ended'

// Sin `hostUserId`: el user_id del anfitrión no viaja a los clientes. Para
// saber si mandas está `isHost`, que lo resuelve el servidor, y al anfitrión
// nuevo se le reconoce por el playerId que trae `host_changed`.
export type VersusRoom = {
  id: string
  pin: string
  mode: VersusMode
  status: VersusStatus
  config: VersusConfig
  currentIndex: number
}

export type VersusConfig = {
  secondsPerQuestion: number
  maxPlayers: number
  /** Guardia: vidas con las que se arranca. */
  lives?: number
  /** Qué se jugó, para que la revancha nazca ya configurada igual. */
  selection?: {
    subjectIds?: number[]
    topicIds?: number[]
    count?: number
  }
}

export type VersusPlayer = {
  id: string
  nickname: string
  avatarId: number
  score: number
  isGuest: boolean
  /** Lo ha puesto el anfitrión para no esperar a nadie. Un servidor anterior no lo manda. */
  isBot?: boolean
  /** Se fue con la partida empezada: sigue en el marcador, pero en gris. */
  left: boolean
  /** Late todavía. Se deshace solo si vuelve, a diferencia de `left`. */
  connected: boolean
  /** Guardia: vidas restantes. null en los modos que no eliminan. */
  lives: number | null
  /** Guardia: en qué pregunta cayó. null = sigue en pie. */
  eliminatedAtIdx: number | null
}

// Lo que el anfitrión lleva marcado antes de empezar, para que el resto no espere a ciegas. Lo emite su
// pantalla (evento `app_lobby_config`, el mismo que usa la app), no el servidor: es solo para enseñarlo.
export type VersusLobbyDraft = {
  /** null mientras no haya elegido modo. */
  mode: 'classic' | 'mir_rank' | 'survival' | null
  lives: number
  count: number
  /** Nombres ya resueltos: los demás no tienen por qué haber cargado el catálogo. */
  subjects: string[]
  /** Están marcadas todas. */
  all: boolean
  /** Segundos por pregunta. null si no se puede elegir o si lo manda un cliente que no sabe de esto. */
  seconds: number | null
}

// El enunciado y las opciones de la ronda. Viajan en las TRES fases que tienen
// pregunta detrás y no solo en 'question': quien se reconecta a mitad de ronda
// recibe la fase en la que esté la sala, y sin esto se encontraba la tarjeta
// vacía y las opciones sin pintar. Opcional en 'picks'/'reveal' porque un
// backend anterior no las mandaba.
export type VersusRoundContent = {
  total: number
  statement: string
  subject: string | null
  topic: string | null
  hasImage: boolean
  imageUrl: string | null
  options: string[]
}

// Eventos que emite el servidor por el canal. Durante 'question' no viaja nada
// que revele la respuesta; 'picks' enseña qué eligió cada uno pero todavía no
// cuál era la buena; la corrección llega solo en 'reveal'.
export type VersusQuestionEvent = VersusRoundContent & {
  event: 'question'
  idx: number
  /** Instante (ms epoch del servidor) en que termina la cuenta atrás. */
  startsAt: number
  endsAt: number
  serverNow: number
}

export type VersusPicksEvent = Partial<VersusRoundContent> & {
  event: 'picks'
  idx: number
  serverNow: number
  endsAt: number
  picks: { playerId: string; selected: number | null }[]
}

export type VersusRevealEvent = Partial<VersusRoundContent> & {
  event: 'reveal'
  idx: number
  serverNow: number
  endsAt: number
  /** Guardia: quién ha caído en esta ronda. */
  eliminated: string[]
  /** Guardia: quién ha perdido una vida sin llegar a caer. */
  wounded: string[]
  /** A partir de cuándo cuentan los votos de continuar (ms epoch servidor). */
  skipFrom: number
  /** Quién ha pulsado ya "continuar". */
  continueVotes: string[]
  /** Sobre cuántos hace falta la mayoría (los que siguen jugando). */
  continueTotal: number
  correctIndex: number
  explanation: string | null
  /** Para reportar la pregunta. Solo en el revelado (antes delataría la clave). */
  questionId?: number
  results: {
    playerId: string
    selected: number | null
    isCorrect: boolean | null
    msTaken: number
    points: number
  }[]
  scores: VersusScore[]
}

// Puntuación ACUMULADA de cada jugador ronda a ronda. Una ronda fallada suma 0
// y la línea se queda plana; no son los puntos de cada pregunta.
export type VersusSeries = {
  playerId: string
  points: number[]
}

export type VersusEndedEvent = {
  event: 'ended'
  serverNow: number
  scores: VersusScore[]
  series: VersusSeries[]
  /** Quiénes han votado repetir. */
  votes: string[]
  /** Fin del plazo de votación (ms epoch del servidor). */
  rematchUntil: number | null
  /** Código de la sala de revancha, cuando ya se ha creado. */
  rematchPin: string | null
}

export type VersusScore = {
  playerId: string
  score: number
  correct: number
  answered: number
}

export type VersusPhase =
  | VersusQuestionEvent
  | VersusPicksEvent
  | VersusRevealEvent
  | VersusEndedEvent

// El paso entre Empezar y la cuenta de la primera pregunta: se espera a quien aún está cargando. No es una fase
// de la partida (la sala sigue en 'lobby') y solo lo hay si se pide al empezar con `prepareMs`.
export type VersusPreparing = {
  /** Antes no se sale aunque estén todos; después de `until`, se sale aunque falte alguien (ms del servidor). */
  from: number
  until: number
  /** A quién se espera (ids de jugador). */
  loading: string[]
  total: number
  serverNow: number
}

// Lo que este jugador ya respondió en la ronda en curso. Que exista significa
// que respondió, aunque `selected` sea null (dejó la pregunta en blanco).
export type VersusRestoredAnswer = {
  idx: number
  selected: number | null
}

export type VersusRoomState = {
  room: VersusRoom
  players: VersusPlayer[]
  playerId: string | null
  isHost: boolean
  /** Qué jugador manda. Un servidor anterior no lo dice: se sabe al traspasar el mando. */
  hostPlayerId?: string | null
  phase?: VersusPhase | null
  preparing?: VersusPreparing | null
  answered?: boolean
  mySelection?: number | null
}

export type VersusJoinResult = VersusRoomState & {
  player: VersusPlayer
}

// El backend responde con un `code` cuando el motivo importa para la UI: sin
// username hay que mandar al onboarding, no enseñar un error genérico.
export type VersusErrorCode =
  | 'USERNAME_REQUIRED'
  | 'ALREADY_STARTED'
  | 'ROOM_FULL'
  | 'NOT_ENOUGH_PLAYERS'
  | 'NO_QUESTIONS'

export class VersusError extends Error {
  code?: VersusErrorCode
  /** El de HTTP, si el servidor llegó a contestar. */
  estado?: number

  constructor(message: string, code?: VersusErrorCode, estado?: number) {
    super(message)
    this.name = 'VersusError'
    this.code = code
    this.estado = estado
  }
}
