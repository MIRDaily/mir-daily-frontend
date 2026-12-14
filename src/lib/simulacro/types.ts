// Sistema de simulacros (placeholder). Toda la lógica vive bajo `simulacro/`
// para poder eliminarla o reemplazarla sin tocar el resto de la app.

export type SimulacroMode = 'immediate' | 'deferred'

export type SimulacroPhase = 'builder' | 'running' | 'results'

export interface Subject {
  id: number
  name: string
}

export interface Topic {
  id: number
  name: string
  subject_id: number
}

export interface SimulacroConfig {
  subjectIds: number[]
  topicIds: number[]
  count: number
  mode: SimulacroMode
  /** Mostrar la asignatura en cada pregunta (apagado por defecto). */
  showSubject?: boolean
  /** Mostrar el año y el nº de pregunta en el MIR original (apagado por defecto). */
  showOrigin?: boolean
  /**
   * Cuota de preguntas por asignatura (botón "MIR"). Si viene, manda sobre
   * `count` y `topicIds`: el simulacro se compone pidiendo cada asignatura por
   * separado para respetar su peso en el examen real.
   */
  weights?: { subjectId: number; count: number }[]
  /** Modo examen: las preguntas, la corrección y el tiempo los pone el servidor. Lo demás no cuenta. */
  exam?: boolean
}

/** Solo en modo examen: cuánto queda según el servidor, en el momento de contestar. */
export interface TiempoExamen {
  exam?: boolean
  remainingSeconds?: number
}

export type SimulacroKind = 'normal' | 'smart' | 'exam'

/** Netas (aciertos − fallos/3) y nota sobre 10, calculadas y guardadas por el servidor. */
export interface SimulacroNota {
  netas: number | null
  /** null si no hay ninguna pregunta que puntúe. */
  nota: number | null
  kind: SimulacroKind
  /** Simulacro completo (50 preguntas o más). Los demás se guardan solo para repasar. */
  full: boolean
  /** El examen se cerró al acabarse el tiempo. */
  timeUp?: boolean
}

/** Lo que contesta el servidor al terminar (POST /finish). */
export interface SimulacroCierre {
  /** true = es un simulacro completo: historial y bono. */
  saved: boolean
  netas: number | null
  nota: number | null
  kind?: SimulacroKind
  timeUp?: boolean
  results: SimulacroResult[]
}

/** Un examen que se quedó sin tiempo sin estar el usuario delante (GET /active, durante 48 h). */
export interface ExamenSinTiempo {
  sessionId: string
  answered: number
  netas: number
  nota: number | null
}

/** Respuesta de `POST /api/simulacro/smart`. */
export interface SmartSimulacroPlan {
  /** La tirada, ya preparada en el servidor: se empieza con `startSimulacro({ prepared })`. */
  sessionId: string | null
  questions: SimulacroQuestion[]
  /** Desglose por asignatura de la tanda que se va a jugar (mayor primero). */
  composition: { subjectName: string; count: number }[]
  /**
   * `topics`: las 30 salieron de temas flojos · `mixed`: hubo que completar con
   * asignaturas flojas · `insufficient`: no hay señal suficiente de fallos.
   */
  coverage: 'topics' | 'mixed' | 'insufficient'
}

// La pregunta tal y como la entrega el backend: SIN la respuesta correcta ni la
// explicación. Esos datos solo se revelan tras corregir en el servidor (/check).
export interface SimulacroQuestion {
  id: number
  /** Convocatoria del MIR de la que sale la pregunta y su número en ese examen. */
  year?: number | null
  question_number?: number | null
  statement: string
  subject: string | null
  topic: string | null
  options: string[]
  has_image?: boolean
  image_url?: string | null
}

/** Resultado ternario de una pregunta: en el MIR el blanco no penaliza. */
export type SimulacroOutcome = 'correct' | 'wrong' | 'blank'

/** Corrección de una pregunta, devuelta por el backend tras responder. */
export interface SimulacroResult {
  questionId: number
  /** Índice 0-based de la opción correcta dentro de `options`. */
  correctIndex: number
  explanation: string | null
  isCorrect: boolean
  result: SimulacroOutcome
  /** Lo que consta en el servidor que respondió (null = en blanco). Manda sobre lo de la pantalla. */
  selectedIndex?: number | null
  timeSpent?: number
  /** Pregunta anulada en el MIR: no puntúa (ni acierto, ni fallo, ni blanco). */
  anulada?: boolean
}

/** Respuesta del usuario por posición de pregunta. */
export interface SimulacroAnswer {
  selectedIndex: number | null
  /** true = el usuario dejó la pregunta en blanco a propósito. */
  blank?: boolean
  /** Segundos dedicados a la pregunta (para analítica). */
  timeSpent?: number
}

/** Un simulacro en marcha, tal y como lo da el servidor (POST /start). */
export interface SimulacroTirada extends TiempoExamen {
  sessionId: string
  /** Sube cada vez que se continúa en algún sitio; con uno viejo el servidor no guarda nada. */
  turn: number
  source: 'builder' | 'smart'
  mode: SimulacroMode
  showSubject: boolean
  showOrigin: boolean
  expiresAt: string
  questions: SimulacroQuestion[]
}

/** Lo mismo con lo que llevaba hecho (POST /resume). */
export interface SimulacroTiradaContinuada extends SimulacroTirada {
  answers: ({ questionId: number } & SimulacroAnswer)[]
  position: number
  elapsedSeconds: number
  flaggedQuestionIds: number[]
  highlights: SimulacroSavedHighlights
  results: SimulacroResult[]
}

/** El simulacro a medias del usuario (GET /active). */
export interface SimulacroAMediasResumen extends TiempoExamen {
  sessionId: string
  source: 'builder' | 'smart'
  mode: SimulacroMode
  turn: number
  total: number
  answered: number
  elapsedSeconds: number
  updatedAt: string
  expiresAt: string
}

/** Un envío del borrador (POST /answers) o el cierre (POST /finish). Lo que no va, se queda como estaba. */
export interface SimulacroLote {
  sessionId: string
  turn: number
  answers: ({ questionId: number } & SimulacroAnswer)[]
  position?: number
  elapsedSeconds?: number
  flaggedQuestionIds?: number[]
  highlights?: SimulacroSavedHighlights
}

/** Qué parte del historial: los completos (50 o más), los exámenes o los guardados solo para repasar. */
export type SimulacroHistoryScope = 'full' | 'exam' | 'short'

// Historial: todos los simulacros terminados (ver POST /api/simulacro/finish). Una fila resumen por cada uno.
export interface SimulacroHistorySession {
  kind: SimulacroKind
  is_full: boolean
  netas: number | null
  nota: number | null
  id: string
  mode: SimulacroMode | null
  total_questions: number
  correct_count: number
  wrong_count: number
  blank_count: number
  time_spent_seconds: number
  started_at: string | null
  finished_at: string
  subjects: string[]
}

/**
 * Subrayado guardado con un simulacro del historial, por id de pregunta:
 * `w` = nº de palabras del enunciado al subrayar (si ya no cuadra, se
 * descarta) y `r` = tramos de índices de palabra, inclusivos.
 */
export type SimulacroSavedHighlights = Record<string, { w: number; r: [number, number][] }>

/** Repaso completo de un simulacro guardado: misma forma que consume SimulacroResultsGrid. */
export interface SimulacroHistoryDetail {
  summary?: { kind: SimulacroKind; is_full: boolean; netas: number | null; nota: number | null }
  questions: SimulacroQuestion[]
  answers: SimulacroAnswer[]
  results: SimulacroResult[]
  /** Solo si se subrayó algo (y la migración del subrayado está aplicada). */
  highlights?: SimulacroSavedHighlights
}

/** Un día agregado del heatmap-calendario (puede mezclar varias sesiones del mismo día). */
export interface SimulacroCalendarDay {
  day: string
  session_count: number
  total_questions: number
  correct_count: number
  accuracy: number
  session_ids: string[]
}
