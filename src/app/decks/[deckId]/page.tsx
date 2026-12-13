'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import DeckTrashList from '@/components/studio/DeckTrashList'
import DeckItemsList from '@/components/studio/DeckItemsList'
import GooFissionLoader from '@/components/studio/GooFissionLoader'
import UndoDeleteToast from '@/components/studio/UndoDeleteToast'
import EntradaMazo, { type DestinoCarta } from '@/components/animaciones/EntradaMazo'
import { animacionesNuevasActivas } from '@/lib/animaciones/preferencia'
import {
  fetchDeckItemsTrash,
  restoreDeckItem,
  softDeleteDeckItem,
  type DeckTrashItem,
} from '@/lib/studio/trash'
import {
  DECK_DESCRIPTION_MAX_LENGTH,
  isAutoFailedDeck,
  updateDeckDescription,
  updateDeckGradient,
} from '@/lib/studioDecks'
import { supabase } from '@/lib/supabaseBrowser'
import { useHeaderUI } from '@/providers/HeaderUIProvider'
import { useQuestionStopwatch } from '@/lib/useQuestionStopwatch'
import HighlightableStatement, {
  ClearHighlightButton,
  useSessionHighlights,
} from '@/components/simulacro/HighlightableStatement'
import ReportButton from '@/components/report/ReportButton'
import {
  DeckBannerGradient,
  DECK_GRADIENT_IDS,
  DECK_GRADIENTS,
  DEFAULT_DECK_GRADIENT,
  DeckGradientSwatch,
  DeckMasteryBadge,
  GhostButton,
  Hero,
  INK,
  isDeckGradientId,
  PremiumShimmer,
  SectionLabel,
  STATUS_TONE,
  StickerButton,
  StickerCard,
  trackerBackdropStyle,
  trackerPaper,
  type DeckGradientId,
} from '@/components/studio/deckUi'

type Deck = {
  id: string | number
  name?: string | null
  title?: string | null
  deleted_at?: string | null
  auto_type?: string | null
  description?: string | null
  banner_gradient?: string | null
}

type QuestionOption = {
  id?: string | number | null
  option_index?: number | null
  option_text?: string | null
}

type ItemQuestion = {
  id?: number | string | null
  statement?: string | null
  correct_answer?: number | string | null
  explanation?: string | null
  question_options?: QuestionOption[] | null
  subject?: string | null
  year?: number | string | null
}

type ItemProgress = {
  total_reviews?: number | null
  correct_reviews?: number | null
  current_streak?: number | null
  last_is_correct?: boolean | null
  last_studied_at?: string | null
  status?: string | null
}

type DeckSummary = {
  new: number
  failed: number
  learning: number
  mastered: number
}

type Item = {
  id: string | number
  deckItemId?: string | number | null
  deck_item_id?: string | number | null
  /** Pregunta oficial detrás del item (lo trae /next); sirve para reportarla. */
  question_id?: number | string | null
  statement?: string | null
  questions?: ItemQuestion | null
  progress?: ItemProgress | null
}

type UndoDeckItem = {
  key: string
  item: Item
  itemIndex: number
  deckItemId: number
}

type LogDeckItemStudyQuestionPayload = {
  deckItemId: number
  selectedOption?: number
  /** true = dejada en blanco: cuenta como fallo en el repaso, blank en analítica. */
  blank?: boolean
  /** Segundos que tardó en responder (analítica de tiempos). */
  timeSpent?: number
  sessionId: string
}

type LogDeckItemStudyFlashcardPayload = {
  deckItemId: number
  isCorrect: boolean
  sessionId: string
}

type LogDeckItemStudyPayload = LogDeckItemStudyQuestionPayload | LogDeckItemStudyFlashcardPayload

type LogDeckItemStudyResponse = {
  ok: true
  deckId: string | number
  deckItemId: number
  isCorrect?: boolean | null
  selectedOption?: number | null
  result?: 'correct' | 'wrong' | 'blank' | null
  progress?: ItemProgress | null
}

type DeckSummaryResponse = {
  summary?: Partial<Record<keyof DeckSummary, number | null>> | null
}

type DeckSubjectsResponse = {
  subjects?: Array<{
    subject_id?: number | string | null
    subject?: string | null
    count?: number | null
  }> | null
}

type SubjectPerformance = {
  subject: string
  accuracy: number
  total: number
}

type SubjectPerformanceResponse = {
  subjects?: SubjectPerformance[] | null
}

type StudyStatus = 'new' | 'failed' | 'learning' | 'mastered'
type StudyRequestMode = 'normal' | 'smart'

type StudyFilters = {
  subjects: string[]
  status: StudyStatus | null
  mode: StudyRequestMode
}

/** Cómo se nombra cada estado en la línea de detalle de la entrada al estudio. */
const ESTADO_EN_ENTRADA: Record<StudyStatus, string> = {
  new: 'nuevas',
  failed: 'falladas',
  learning: 'en aprendizaje',
  mastered: 'dominadas',
}

/** La línea de detalle de la entrada al estudio: «Hasta 20 preguntas · falladas». */
function detalleEntradaMazo(limit: number, filters: StudyFilters): string {
  const partes = [`Hasta ${limit} ${limit === 1 ? 'pregunta' : 'preguntas'}`]
  if (filters.mode === 'smart') partes.push('repaso inteligente')
  else if (filters.status) partes.push(ESTADO_EN_ENTRADA[filters.status])
  return partes.join(' · ')
}

/* Lo que dura el «revelado» de la primera pregunta tras la entrada nueva:
   el texto se funde sobre la tarjeta y las opciones y la barra entran
   escalonadas (clases `revela-*` de globals.css). */
const REVELADO_MS = 700

type SubjectFilterOption = {
  value: string
  label: string
  count: number
}

type ItemsPagination = {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

type DeckBootstrapResponse = {
  deck: Deck | null
  items: Item[]
  itemsPagination?: ItemsPagination | null
  summary: DeckSummary | null
  summaryError?: string | null
}

type StartStudySessionResponse = {
  sessionId: string
  limit: number
  reused: boolean
}

type EndStudySessionResponse = {
  success?: boolean | null
  metrics?: unknown
  [key: string]: unknown
}

type NextDeckItemResponse =
  | {
      item: Item
      done?: false | null
      limitReached?: false | null
      expired?: false | null
    }
  | {
      done: true
      item?: null
      limitReached?: false | null
      expired?: false | null
    }
  | {
      limitReached: true
      item?: null
      done?: false | null
      expired?: false | null
    }
  | {
      expired: true
      item?: null
      done?: false | null
      limitReached?: false | null
    }

const API_URL = process.env.NEXT_PUBLIC_API_URL
const STUDY_SESSION_STORAGE_KEY_PREFIX = 'studio:deck:study-session:'
// El mazo automático de fallos lleva SIEMPRE el albaricoque: es parte de su
// identidad y no se puede personalizar.
const FAILED_GLOBAL_GRADIENT: DeckGradientId = 'apricot'
const STUDY_STATUS_OPTIONS: Array<{
  value: StudyStatus
  label: string
  dotClass: string
}> = [
  { value: 'new', label: 'Nuevas', dotClass: 'bg-blue-500' },
  { value: 'failed', label: 'Falladas', dotClass: 'bg-rose-500' },
  { value: 'learning', label: 'En aprendizaje', dotClass: 'bg-amber-500' },
  { value: 'mastered', label: 'Dominadas', dotClass: 'bg-emerald-500' },
]
const EMPTY_DECK_SUMMARY: DeckSummary = {
  new: 0,
  failed: 0,
  learning: 0,
  mastered: 0,
}

/** Hace algo una sola vez, al aparecer (StrictMode monta dos veces en desarrollo). */
function AlMontar({ hacer }: { hacer: () => void }) {
  const hecho = useRef(false)
  useEffect(() => {
    if (hecho.current) return
    hecho.current = true
    hacer()
  })
  return null
}

function isAllSubjectValue(value: string): boolean {
  const normalized = value.trim().toLowerCase()
  return normalized === 'all subjects' || normalized === 'all'
}

function isAllStatusValue(value: string): boolean {
  const normalized = value.trim().toLowerCase()
  return normalized === 'all status' || normalized === 'all' || normalized === 'todas' || normalized === 'todos'
}

async function readError(res: Response, fallback: string): Promise<string> {
  const contentType = res.headers.get('content-type') ?? ''

  if (contentType.includes('application/json')) {
    const payload = (await res.json().catch(() => null)) as
      | { message?: string; error?: string }
      | null

    if (payload?.message) return payload.message
    if (payload?.error) return payload.error
  }

  const text = await res.text().catch(() => '')
  return text || fallback
}

async function fetchDeckBootstrap(
  token: string,
  deckId: string,
  itemsPage = 1,
): Promise<DeckBootstrapResponse> {
  if (!deckId) throw new Error('deckId no valido.')

  const res = await fetch(`/api/studio/decks/${deckId}/bootstrap?page=${itemsPage}&pageSize=20`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    throw new Error(await readError(res, `No se pudo cargar el mazo (${res.status})`))
  }

  const payload = (await res.json().catch(() => null)) as DeckBootstrapResponse | null

  if (!payload) {
    throw new Error('No se recibieron datos validos del mazo.')
  }

  return payload
}

function normalizeSummaryCount(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : 0
}

async function getDeckSummary(deckId: string): Promise<DeckSummary> {
  if (!API_URL) throw new Error('NEXT_PUBLIC_API_URL no definida.')
  if (!deckId) throw new Error('deckId no valido.')

  const {
    data: { session },
  } = await supabase.auth.getSession()

  const token = session?.access_token ?? ''

  if (!token) {
    throw new Error('No hay sesion activa.')
  }

  const res = await fetch(`${API_URL}/api/studio/decks/${deckId}/summary`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    throw new Error(await readError(res, `No se pudo cargar el summary (${res.status})`))
  }

  const payload = (await res.json().catch(() => null)) as DeckSummaryResponse | null
  const summary = payload?.summary

  return {
    new: normalizeSummaryCount(summary?.new),
    failed: normalizeSummaryCount(summary?.failed),
    learning: normalizeSummaryCount(summary?.learning),
    mastered: normalizeSummaryCount(summary?.mastered),
  }
}

async function getDeckSubjects(deckId: string): Promise<DeckSubjectsResponse> {
  if (!API_URL) throw new Error('NEXT_PUBLIC_API_URL no definida.')
  if (!deckId) throw new Error('deckId no valido.')

  const {
    data: { session },
  } = await supabase.auth.getSession()

  const token = session?.access_token ?? ''

  if (!token) {
    throw new Error('No hay sesion activa.')
  }

  const res = await fetch(`${API_URL}/api/studio/decks/${deckId}/subjects`, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    throw new Error(await readError(res, `No se pudo cargar asignaturas del mazo (${res.status})`))
  }

  return (await res.json().catch(() => ({}))) as DeckSubjectsResponse
}

async function getSubjectPerformance(deckId: string): Promise<SubjectPerformance[]> {
  if (!API_URL) throw new Error('NEXT_PUBLIC_API_URL no definida.')
  if (!deckId) throw new Error('deckId no valido.')

  const {
    data: { session },
  } = await supabase.auth.getSession()

  const token = session?.access_token ?? ''

  if (!token) {
    throw new Error('No hay sesion activa.')
  }

  const res = await fetch(`${API_URL}/api/studio/decks/${deckId}/subject-performance`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    throw new Error(await readError(res, `No se pudo cargar acierto por asignatura (${res.status})`))
  }

  const payload = (await res.json().catch(() => null)) as SubjectPerformanceResponse | null
  const subjects = Array.isArray(payload?.subjects) ? payload.subjects : []

  return subjects
    .filter((entry) => Boolean(entry?.subject))
    .map((entry) => ({
      subject: entry.subject,
      accuracy:
        typeof entry.accuracy === 'number' && Number.isFinite(entry.accuracy)
          ? Math.max(0, Math.min(100, Math.round(entry.accuracy)))
          : 0,
      total:
        typeof entry.total === 'number' && Number.isFinite(entry.total) && entry.total >= 0
          ? Math.trunc(entry.total)
          : 0,
    }))
}

async function logDeckItemStudy(
  deckId: string,
  payload: LogDeckItemStudyPayload,
): Promise<LogDeckItemStudyResponse> {
  if (!API_URL) throw new Error('NEXT_PUBLIC_API_URL no definida.')
  if (!deckId) throw new Error('deckId no valido.')

  const {
    data: { session },
  } = await supabase.auth.getSession()

  const token = session?.access_token ?? ''

  if (!token) {
    throw new Error('No hay sesion activa.')
  }

  const res = await fetch(`${API_URL}/api/studio/decks/${deckId}/log`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    throw new Error(await readError(res, `No se pudo registrar estudio (${res.status})`))
  }

  return (await res.json()) as LogDeckItemStudyResponse
}

async function startDeckStudySession(
  deckId: string,
  limit: number,
): Promise<StartStudySessionResponse> {
  if (!API_URL) throw new Error('NEXT_PUBLIC_API_URL no definida.')
  if (!deckId) throw new Error('deckId no valido.')

  const {
    data: { session },
  } = await supabase.auth.getSession()

  const token = session?.access_token ?? ''

  if (!token) {
    throw new Error('No hay sesion activa.')
  }

  const res = await fetch(`${API_URL}/api/studio/decks/${deckId}/start-session`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ limit }),
  })

  if (!res.ok) {
    throw new Error(await readError(res, `No se pudo iniciar sesion (${res.status})`))
  }

  return (await res.json()) as StartStudySessionResponse
}

async function getNextDeckItem(
  deckId: string,
  sessionId: string,
  filters?: StudyFilters,
): Promise<NextDeckItemResponse> {
  if (!API_URL) throw new Error('NEXT_PUBLIC_API_URL no definida.')
  if (!deckId) throw new Error('deckId no valido.')
  if (!sessionId) throw new Error('sessionId no valido.')

  const {
    data: { session },
  } = await supabase.auth.getSession()

  const token = session?.access_token ?? ''

  if (!token) {
    throw new Error('No hay sesion activa.')
  }

  const subjects =
    Array.isArray(filters?.subjects)
      ? filters.subjects
          .map((subject) => (typeof subject === 'string' ? subject.trim() : ''))
          .filter((subject) => Boolean(subject) && !isAllSubjectValue(subject))
      : []
  const status =
    typeof filters?.status === 'string' && !isAllStatusValue(filters.status) ? filters.status : null

  const params = new URLSearchParams({ sessionId })
  if (subjects.length > 0) {
    subjects.forEach((subject) => {
      params.append('subject', subject)
    })
  }
  if (status) {
    params.set('status', status)
  }
  // Smart Review se resuelve entero en el backend (una sola llamada). Antes se
  // simulaba aquí encadenando hasta 4 peticiones, una por estado.
  if (filters?.mode === 'smart') {
    params.set('mode', 'smart')
  }

  const url = `${API_URL}/api/studio/decks/${deckId}/next?${params.toString()}`

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    throw new Error(await readError(res, `No se pudo cargar el siguiente item (${res.status})`))
  }

  return (await res.json()) as NextDeckItemResponse
}

async function endStudySession(sessionId: string): Promise<EndStudySessionResponse> {
  if (!API_URL) throw new Error('NEXT_PUBLIC_API_URL no definida.')
  if (!sessionId) throw new Error('sessionId no valido.')

  const {
    data: { session },
  } = await supabase.auth.getSession()

  const token = session?.access_token ?? ''

  if (!token) {
    throw new Error('No hay sesion activa.')
  }

  const res = await fetch(`${API_URL}/api/studio/sessions/${sessionId}/end`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    throw new Error(await readError(res, `No se pudo cerrar la sesion (${res.status})`))
  }

  return (await res.json().catch(() => ({}))) as EndStudySessionResponse
}

function resolveDeckItemId(item: Item): number | null {
  const rawId = item.deckItemId ?? item.deck_item_id ?? item.id
  const parsed = Number(rawId)

  if (!Number.isFinite(parsed) || parsed <= 0) return null
  return Math.trunc(parsed)
}

function patchItemProgressStatus(item: Item, status: string | null | undefined): Item {
  return {
    ...item,
    progress: {
      ...(item.progress ?? {}),
      status: status ?? null,
    },
  }
}

function getSortedQuestionOptions(item: Item): QuestionOption[] {
  const options = item.questions?.question_options
  if (!Array.isArray(options)) return []

  return options
    .map((option, originalIndex) => ({ option, originalIndex }))
    .filter(
      (
        entry,
      ): entry is { option: QuestionOption & { option_text: string }; originalIndex: number } =>
        Boolean(entry.option) &&
        typeof entry.option.option_text === 'string' &&
        entry.option.option_text.trim().length > 0,
    )
    .sort((a, b) => {
      const orderA =
        typeof a.option.option_index === 'number' ? a.option.option_index : Number.MAX_SAFE_INTEGER
      const orderB =
        typeof b.option.option_index === 'number' ? b.option.option_index : Number.MAX_SAFE_INTEGER

      if (orderA !== orderB) return orderA - orderB
      return a.originalIndex - b.originalIndex
    })
    .map(({ option }) => option)
}

function getQuestionCorrectIndex(item: Item): number | null {
  const raw = item.questions?.correct_answer
  const parsed =
    typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : Number.NaN

  if (!Number.isFinite(parsed)) return null
  return Math.trunc(parsed)
}

// Studio option_index viene 1-based desde DB.
// Lo convertimos a 0-based para generar letras correctamente.

function getOptionLetter(option: QuestionOption, fallbackIndex: number): string {
  const index =
    typeof option.option_index === 'number'
      ? option.option_index - 1 // ajuste a 0-based
      : fallbackIndex

  const safeIndex =
    Number.isFinite(index) && index >= 0
      ? Math.floor(index)
      : fallbackIndex

  return String.fromCharCode(65 + safeIndex)
}

export default function StudioDeckDetailPage() {
  console.log('RENDER STUDY PAGE')

  const params = useParams<{ deckId: string }>()
  const router = useRouter()
  const deckId = String(params?.deckId ?? '')
  const { setBackAction, setHidden } = useHeaderUI()

  const [deck, setDeck] = useState<Deck | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [itemsPage, setItemsPage] = useState(1)
  const [itemsPagination, setItemsPagination] = useState<ItemsPagination | null>(null)
  const [itemsPageLoading, setItemsPageLoading] = useState(false)
  const [itemsSearchInput, setItemsSearchInput] = useState('')
  const [itemsSearch, setItemsSearch] = useState('')
  // Preferencias de visualización de la lista de preguntas: si se ve la
  // respuesta correcta marcada, y si las tarjetas van desplegadas con sus
  // opciones o contraídas a solo el enunciado. Persisten en localStorage
  // porque son gustos del usuario, no estado de una sesión concreta.
  const [showCorrectAnswers, setShowCorrectAnswers] = useState(false)
  const [questionsExpanded, setQuestionsExpanded] = useState(false)
  const [showQuestionMeta, setShowQuestionMeta] = useState(true)
  // Cuando se hace click en una pregunta suelta, se guarda aquí su estado
  // individual (anula al de "Contraer/Desplegar todas" solo para esa
  // tarjeta). El botón de bloque limpia este mapa al pulsarse.
  const [itemExpandOverrides, setItemExpandOverrides] = useState<Record<string, boolean>>({})
  // Solo dispara la animación de entrada de la opción correcta al ACTIVAR
  // "Respuestas"; no participa en ninguna lógica de negocio.
  const [answerRevealKey, setAnswerRevealKey] = useState(0)
  const [deckGradient, setDeckGradient] = useState<DeckGradientId>(DEFAULT_DECK_GRADIENT)
  const [isGradientPickerOpen, setIsGradientPickerOpen] = useState(false)
  const [isEditingBio, setIsEditingBio] = useState(false)
  const [bioDraft, setBioDraft] = useState('')
  const [savingBio, setSavingBio] = useState(false)
  const [bioError, setBioError] = useState<string | null>(null)
  const gradientPickerRef = useRef<HTMLDivElement | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [studyMode, setStudyMode] = useState(false)
  const [studySessionId, setStudySessionId] = useState<string | null>(null)
  const [studyItem, setStudyItem] = useState<Item | null>(null)
  // Solo para mostrar "llevas X" en la barra de sesión — puramente visual, no
  // participa en ninguna decisión de negocio (eso lo sigue llevando el motor).
  const [studiedCount, setStudiedCount] = useState(0)
  const [studyLoading, setStudyLoading] = useState(false)
  // Entrada nueva al estudio (ajuste «Animaciones nuevas de Studio»): la
  // baraja que se mezcla y la carta que vuela a la primera pregunta. Mientras
  // está 'activa', lo de debajo se maqueta pero no se ve; al aterrizar la
  // carta pasa a 'revelando' y, al rato, a 'no'.
  const [entradaMazo, setEntradaMazo] = useState<'no' | 'activa' | 'revelando'>('no')
  const [detalleEntrada, setDetalleEntrada] = useState('')
  const tarjetaPreguntaRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (entradaMazo !== 'revelando') return
    const id = window.setTimeout(() => setEntradaMazo('no'), REVELADO_MS)
    return () => window.clearTimeout(id)
  }, [entradaMazo])
  const [studyClosing, setStudyClosing] = useState(false)
  const [deckSummary, setDeckSummary] = useState<DeckSummary>(EMPTY_DECK_SUMMARY)
  const [deckSummaryLoading, setDeckSummaryLoading] = useState(true)
  const [deckSummaryError, setDeckSummaryError] = useState<string | null>(null)
  const [deckSubjects, setDeckSubjects] = useState<{ name: string; percent: number }[]>([])
  const [subjectFilterOptions, setSubjectFilterOptions] = useState<SubjectFilterOption[]>([])
  const [subjectFilter, setSubjectFilter] = useState<string[]>([])
  const [statusFilter, setStatusFilter] = useState<StudyStatus | null>(null)
  const [studyRequestMode, setStudyRequestMode] = useState<StudyRequestMode>('normal')
  // Solo dispara la explosión del icono de Smart Review; se incrementa en
  // cada click y no participa en ninguna lógica de negocio.
  const [smartReviewBurst, setSmartReviewBurst] = useState(0)
  const [studyFilters, setStudyFilters] = useState<StudyFilters>({
    subjects: [],
    status: null,
    mode: 'normal',
  })
  const [subjectPerformance, setSubjectPerformance] = useState<SubjectPerformance[]>([])
  const [activeDeckTab, setActiveDeckTab] = useState<'items' | 'trash'>('items')
  const [trashCount, setTrashCount] = useState(0)
  const [trashCountLoading, setTrashCountLoading] = useState(true)
  const [trashItems, setTrashItems] = useState<DeckTrashItem[]>([])
  const [trashItemsLoading, setTrashItemsLoading] = useState(false)
  const [trashItemsError, setTrashItemsError] = useState<string | null>(null)
  const [restoringTrashItemIds, setRestoringTrashItemIds] = useState<Set<string>>(new Set())
  const [deletingItemIds, setDeletingItemIds] = useState<Set<string>>(new Set())
  const [undoItem, setUndoItem] = useState<UndoDeckItem | null>(null)
  const [undoBusy, setUndoBusy] = useState(false)
  const [undoToast, setUndoToast] = useState<{
    message: string
    tone: 'neutral' | 'success' | 'error'
    showAction: boolean
    isVisible: boolean
  } | null>(null)
  const [deckItemsActionError, setDeckItemsActionError] = useState<string | null>(null)
  const [confirmDeleteEntryId, setConfirmDeleteEntryId] = useState<string | null>(null)
  const [studyActionError, setStudyActionError] = useState<string | null>(null)
  const [selectedOption, setSelectedOption] = useState<number | null>(null)
  const [isAnswered, setIsAnswered] = useState(false)
  const [isLoadingNext, setIsLoadingNext] = useState(false)
  // Subrayado del enunciado en el modo estudio, por ítem: dura mientras la
  // página está abierta (solo en memoria).
  const studyHighlights = useSessionHighlights()
  const [nextQuestionCache, setNextQuestionCache] = useState<Item | null>(null)
  const [nextEndReason, setNextEndReason] = useState<'done' | 'limitReached' | 'expired' | null>(null)
  const [preloadInFlight, setPreloadInFlight] = useState(false)
  const [isContentVisible, setIsContentVisible] = useState(false)
  const [isStudyLimitModalOpen, setIsStudyLimitModalOpen] = useState(false)
  const [isStudyLimitModalVisible, setIsStudyLimitModalVisible] = useState(false)
  const [studyLimitInput, setStudyLimitInput] = useState('20')
  const [studyLimitError, setStudyLimitError] = useState<string | null>(null)
  // ?repasar=N («Hoy» de Studio y la Biblioteca): al cargar, los ajustes se abren solos con Smart Review y N.
  const [repasar, setRepasar] = useState<number | null>(null)
  const studyLimitResolverRef = useRef<((value: number | null) => void) | null>(null)
  const studyLimitCloseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const studyLimitPendingValueRef = useRef<number | null>(null)
  const sessionClosedRef = useRef(false)
  const itemsInitialLoadDoneRef = useRef(false)
  // handleStartStudy se queda esperando en `await requestStudyLimit()` mientras
  // el usuario configura la sesión en el modal. Esa closure capturó los valores
  // que había al abrirlo, así que leerlos después del await devolvía siempre la
  // configuración PREVIA a lo que el usuario acababa de elegir (por eso Smart
  // Review y los filtros del modal no se aplicaban nunca). Estos refs guardan
  // el valor vigente para poder leerlo al resolver.
  const studyRequestModeRef = useRef<StudyRequestMode>('normal')
  const subjectFilterRef = useRef<string[]>([])
  const statusFilterRef = useRef<StudyStatus | null>(null)
  const undoExpireTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const undoToastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const undoToastExitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const undoToastReplaceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const undoToastAnimationFrameRef = useRef<number | null>(null)
  const pendingDeleteRequestsRef = useRef<Map<string, Promise<void>>>(new Map())
  const TOAST_EXIT_ANIMATION_MS = 220

  useEffect(() => {
    const n = Number(new URLSearchParams(window.location.search).get('repasar'))
    if (!Number.isInteger(n) || n <= 0) return
    setRepasar(n)
    // Fuera de la dirección: recargar el mazo más tarde no debe volver a abrirlos.
    window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [deckId])

  // Barra de "volver" del header global (mismo mecanismo que Electros). En
  // modo estudio se apaga: esa pantalla ya tiene su propio botón de salida
  // ("Salir del estudio") que cierra la sesión como toca — un back de header
  // sin avisar la saltaría por encima sin cerrarla bien.
  useEffect(() => {
    if (studyMode) {
      setBackAction(null)
      return () => setBackAction(null)
    }
    setBackAction({
      label: 'Mis mazos',
      href: '/decks',
      current: deck?.name?.trim() || deck?.title?.trim() || undefined,
    })
    return () => setBackAction(null)
  }, [studyMode, deck, setBackAction])

  // Cronómetro de la pregunta en pantalla: arranca al llegar cada una y se lee
  // al responder. La clave es el id del item (estable aunque el progreso se
  // parchee), y solo corre en modo estudio.
  const studyTimerKey =
    studyMode && studyItem ? String(resolveDeckItemId(studyItem) ?? '') : null
  const readStudySeconds = useQuestionStopwatch(studyTimerKey)

  // Respondiendo preguntas la cabecera global sobra, como en el daily.
  useEffect(() => {
    setHidden(studyMode)
    return () => setHidden(false)
  }, [studyMode, setHidden])

  const clearUndoExpireTimeout = () => {
    if (!undoExpireTimeoutRef.current) return
    clearTimeout(undoExpireTimeoutRef.current)
    undoExpireTimeoutRef.current = null
  }

  const clearUndoToastTimeout = () => {
    if (!undoToastTimeoutRef.current) return
    clearTimeout(undoToastTimeoutRef.current)
    undoToastTimeoutRef.current = null
  }

  const clearUndoToastExitTimeout = () => {
    if (!undoToastExitTimeoutRef.current) return
    clearTimeout(undoToastExitTimeoutRef.current)
    undoToastExitTimeoutRef.current = null
  }

  const clearUndoToastReplaceTimeout = () => {
    if (!undoToastReplaceTimeoutRef.current) return
    clearTimeout(undoToastReplaceTimeoutRef.current)
    undoToastReplaceTimeoutRef.current = null
  }

  const clearUndoToastAnimationFrame = () => {
    if (undoToastAnimationFrameRef.current == null) return
    window.cancelAnimationFrame(undoToastAnimationFrameRef.current)
    undoToastAnimationFrameRef.current = null
  }

  const showUndoToast = ({
    message,
    tone,
    showAction,
  }: {
    message: string
    tone: 'neutral' | 'success' | 'error'
    showAction: boolean
  }) => {
    clearUndoToastAnimationFrame()
    clearUndoToastExitTimeout()
    setUndoToast({
      message,
      tone,
      showAction,
      isVisible: false,
    })
    undoToastAnimationFrameRef.current = window.requestAnimationFrame(() => {
      undoToastAnimationFrameRef.current = null
      setUndoToast((prev) => {
        if (!prev || prev.message !== message || prev.tone !== tone || prev.showAction !== showAction) {
          return prev
        }
        return {
          ...prev,
          isVisible: true,
        }
      })
    })
  }

  const hideUndoToast = () => {
    setUndoToast((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        isVisible: false,
      }
    })

    clearUndoToastExitTimeout()
    undoToastExitTimeoutRef.current = setTimeout(() => {
      undoToastExitTimeoutRef.current = null
      setUndoToast(null)
    }, TOAST_EXIT_ANIMATION_MS)
  }

  const showTimedDeckToast = (message: string, tone: 'neutral' | 'success' | 'error') => {
    const mountToastAndAutoHide = () => {
      showUndoToast({ message, tone, showAction: false })
      clearUndoToastTimeout()
      undoToastTimeoutRef.current = setTimeout(() => {
        undoToastTimeoutRef.current = null
        hideUndoToast()
      }, 2500)
    }

    clearUndoToastReplaceTimeout()
    if (undoToast) {
      clearUndoToastExitTimeout()
      setUndoToast((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          isVisible: false,
        }
      })
      undoToastReplaceTimeoutRef.current = setTimeout(() => {
        undoToastReplaceTimeoutRef.current = null
        mountToastAndAutoHide()
      }, TOAST_EXIT_ANIMATION_MS)
      return
    }

    mountToastAndAutoHide()
  }

  const loadDeckTrashItems = async (options?: { silent?: boolean }) => {
    const silent = options?.silent === true
    if (!silent) setTrashItemsLoading(true)
    setTrashItemsError(null)

    try {
      const trash = await fetchDeckItemsTrash(deckId)
      setTrashItems(trash)
      setTrashCount(trash.length)
    } catch (err) {
      setTrashItems([])
      setTrashCount(0)
      setTrashItemsError(
        err instanceof Error ? err.message : 'No se pudo cargar la papelera de preguntas.',
      )
    } finally {
      if (!silent) setTrashItemsLoading(false)
      setTrashCountLoading(false)
    }
  }

  useEffect(() => {
    let mounted = true

    const loadData = async () => {
      setLoading(true)
      setError(null)
      setDeck(null)
      setItems([])
      setItemsPage(1)
      setItemsPagination(null)
      setStudySessionId(null)
      setStudyItem(null)
      setStudiedCount(0)
      setStudyLoading(false)
      setStudyClosing(false)
      setDeckSummary(EMPTY_DECK_SUMMARY)
      setDeckSummaryLoading(true)
      setDeckSummaryError(null)
      setDeckSubjects([])
      setSubjectFilterOptions([])
      setSubjectFilter([])
      setStatusFilter(null)
      setStudyRequestMode('normal')
      setStudyFilters({ subjects: [], status: null, mode: 'normal' })
      setSubjectPerformance([])
      setActiveDeckTab('items')
      setTrashCount(0)
      setTrashCountLoading(true)
      setTrashItems([])
      setTrashItemsLoading(false)
      setTrashItemsError(null)
      setRestoringTrashItemIds(new Set())
      setDeletingItemIds(new Set())
      setUndoItem(null)
      setUndoBusy(false)
      setUndoToast(null)
      setDeckItemsActionError(null)
      setStudyActionError(null)
      setSelectedOption(null)
      setIsAnswered(false)
      setIsLoadingNext(false)
      setNextQuestionCache(null)
      setPreloadInFlight(false)
      sessionClosedRef.current = false
      clearUndoExpireTimeout()
      clearUndoToastTimeout()
      clearUndoToastExitTimeout()
      clearUndoToastReplaceTimeout()
      clearUndoToastAnimationFrame()
      pendingDeleteRequestsRef.current.clear()
      itemsInitialLoadDoneRef.current = false

      try {
        if (!deckId) {
          throw new Error('deckId no valido.')
        }

        const {
          data: { session },
        } = await supabase.auth.getSession()

        const token = session?.access_token ?? ''

        if (!token) {
          throw new Error('No hay sesion activa.')
        }

        // Fetch bootstrap data in one request to avoid client-side waterfalls and reduce
        // total time-to-interactive while keeping the same UI behavior.
        const bootstrap = await fetchDeckBootstrap(token, deckId)

        if (!mounted) return

        setDeck(bootstrap.deck)
        setItems(bootstrap.items)
        setItemsPagination(bootstrap.itemsPagination ?? null)
        if (bootstrap.summary) {
          setDeckSummary(bootstrap.summary)
          setDeckSummaryError(null)
        } else {
          setDeckSummary(EMPTY_DECK_SUMMARY)
          setDeckSummaryError(bootstrap.summaryError ?? 'No se pudo cargar el summary.')
        }
      } catch (err) {
        if (!mounted) return
        setError(err instanceof Error ? err.message : 'No se pudo cargar el mazo.')
      } finally {
        if (mounted) setDeckSummaryLoading(false)
        if (mounted) setLoading(false)
        itemsInitialLoadDoneRef.current = true
      }
    }

    void loadData()

    return () => {
      mounted = false
    }
  }, [deckId])

  // Antes estas tres preferencias se leían y guardaban en localStorage, así
  // que el mazo se abría como lo hubiera dejado la última visita. El usuario
  // pidió que fuera siempre igual al entrar: contraído, respuestas correctas
  // ocultas, etiquetas visibles — que son ya los valores por defecto de los
  // useState de arriba. No queda nada que leer ni que guardar.

  // Gradiente de la portada: el mazo de fallos tiene el suyo fijo; el resto
  // usan el que el usuario eligió para ESE mazo, guardado en BD (decks.banner_gradient)
  // — así viaja entre dispositivos, a diferencia del localStorage de antes.
  useEffect(() => {
    if (!deckId) return

    if (isAutoFailedDeck({ auto_type: deck?.auto_type })) {
      setDeckGradient(FAILED_GLOBAL_GRADIENT)
      return
    }

    const bannerGradient = deck?.banner_gradient
    setDeckGradient(isDeckGradientId(bannerGradient) ? bannerGradient : DEFAULT_DECK_GRADIENT)
  }, [deckId, deck?.auto_type, deck?.banner_gradient])

  // Cerrar el selector de fondo al hacer click fuera o pulsar Escape.
  useEffect(() => {
    if (!isGradientPickerOpen) return

    const handlePointerDown = (event: MouseEvent) => {
      if (!gradientPickerRef.current?.contains(event.target as Node)) {
        setIsGradientPickerOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsGradientPickerOpen(false)
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isGradientPickerOpen])

  // Buscador de preguntas: debounce del texto tecleado antes de disparar la
  // llamada al backend.
  useEffect(() => {
    const handle = setTimeout(() => {
      setItemsSearch(itemsSearchInput.trim())
    }, 350)
    return () => clearTimeout(handle)
  }, [itemsSearchInput])

  // Cada vez que cambia la búsqueda, volvemos a la página 1 (los resultados
  // filtrados pueden tener menos páginas que donde estaba el usuario).
  useEffect(() => {
    setItemsPage(1)
  }, [itemsSearch])

  // Cambiar de página no recarga el mazo entero (deck + summary), solo pide
  // esa página de items al backend, que ya viene paginado (20 por página).
  useEffect(() => {
    if (!itemsInitialLoadDoneRef.current || !deckId) return

    let mounted = true

    const loadItemsPage = async () => {
      setItemsPageLoading(true)
      setDeckItemsActionError(null)

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession()

        const token = session?.access_token ?? ''
        if (!token) throw new Error('No hay sesion activa.')

        const searchParam = itemsSearch ? `&q=${encodeURIComponent(itemsSearch)}` : ''
        const res = await fetch(
          `${API_URL}/api/studio/decks/${deckId}/items?page=${itemsPage}&pageSize=20${searchParam}`,
          { headers: { Authorization: `Bearer ${token}` } },
        )

        if (!res.ok) {
          throw new Error(await readError(res, `No se pudieron cargar las preguntas (${res.status})`))
        }

        const payload = (await res.json().catch(() => null)) as
          | { items?: Item[]; pagination?: ItemsPagination | null }
          | null

        if (!mounted) return

        setItems(Array.isArray(payload?.items) ? payload.items : [])
        setItemsPagination(payload?.pagination ?? null)
      } catch (err) {
        if (!mounted) return
        setDeckItemsActionError(
          err instanceof Error ? err.message : 'No se pudieron cargar las preguntas.',
        )
      } finally {
        if (mounted) setItemsPageLoading(false)
      }
    }

    void loadItemsPage()

    return () => {
      mounted = false
    }
  }, [itemsPage, deckId, itemsSearch])

  useEffect(() => {
    let mounted = true

    if (!deckId) {
      setDeckSubjects([])
      return () => {
        mounted = false
      }
    }

    void getDeckSubjects(deckId)
      .then((data) => {
        if (!mounted) return

        const subjects = Array.isArray(data.subjects) ? data.subjects : []
        const entries = subjects
          .map((entry) => {
            const name =
              typeof entry?.subject === 'string' ? entry.subject.trim() : ''
            const subjectId =
              typeof entry?.subject_id === 'number' || typeof entry?.subject_id === 'string'
                ? String(entry.subject_id).trim()
                : ''
            const count = Number(entry?.count)
            if (!name || !subjectId || !Number.isFinite(count) || count <= 0) return null
            return {
              name,
              subjectId,
              count: Math.trunc(count),
            }
          })
          .filter(
            (entry): entry is { name: string; subjectId: string; count: number } => entry !== null,
          )

        // El valor del filtro es el subject_id (numerico), no el nombre: el
        // backend lo pasa tal cual a get_next_session_item, que espera un
        // bigint. Mandar el nombre rompia la RPC y el filtro por asignatura
        // no filtraba nada.
        const options = entries
          .map((entry) => ({
            value: entry.subjectId,
            label: entry.name,
            count: entry.count,
          }))
          .sort((a, b) => a.label.localeCompare(b.label))

        setSubjectFilterOptions(options)

        const total = entries.reduce((acc, entry) => acc + entry.count, 0)
        if (total <= 0) {
          setDeckSubjects([])
          return
        }

        const topSubjects = entries
          .map((entry) => ({
            name: entry.name,
            percent: Math.round((entry.count / total) * 100),
          }))
          .sort((a, b) => b.percent - a.percent)
          .slice(0, 5)

        setDeckSubjects(topSubjects)
      })
      .catch(() => {
        if (mounted) {
          setDeckSubjects([])
          setSubjectFilterOptions([])
        }
      })

    return () => {
      mounted = false
    }
  }, [deckId, isStudyLimitModalOpen])

  useEffect(() => {
    let mounted = true

    if (!deckId) {
      setSubjectPerformance([])
      return () => {
        mounted = false
      }
    }

    void getSubjectPerformance(deckId)
      .then((subjects) => {
        if (!mounted) return
        setSubjectPerformance(subjects)
      })
      .catch(() => {
        if (mounted) setSubjectPerformance([])
      })

    return () => {
      mounted = false
    }
  }, [deckId])

  // Una sola llamada para el número del badge Y la lista completa: antes se
  // pedía la papelera aquí solo para el conteo, y otra vez entera al abrir
  // la pestaña — dos viajes de red por los mismos datos en cada visita a la
  // pantalla. `silent` evita el spinner de "Cargando papelera" mientras el
  // usuario ni siquiera ha abierto esa pestaña; `trashCountLoading` (para el
  // badge) sí se actualiza igual, silent o no.
  useEffect(() => {
    if (!deckId) {
      setTrashCount(0)
      setTrashCountLoading(false)
      return
    }

    void loadDeckTrashItems({ silent: true })
    // Las acciones que meten o sacan preguntas de la papelera (borrar,
    // deshacer, restaurar, expirar) ya mantienen `trashItems`/`trashCount`
    // al día por su cuenta — abrir la pestaña no necesita volver a pedirla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId])

  useEffect(() => {
    if (loading) {
      setIsContentVisible(false)
      return
    }

    const frame = window.requestAnimationFrame(() => {
      setIsContentVisible(true)
    })

    return () => {
      window.cancelAnimationFrame(frame)
    }
  }, [loading, deckId])

  // Mantener los refs al día con lo último que ha elegido el usuario en el
  // modal de configuración de sesión.
  useEffect(() => {
    studyRequestModeRef.current = studyRequestMode
  }, [studyRequestMode])

  useEffect(() => {
    subjectFilterRef.current = subjectFilter
  }, [subjectFilter])

  useEffect(() => {
    statusFilterRef.current = statusFilter
  }, [statusFilter])

  useEffect(() => {
    return () => {
      if (studyLimitCloseTimeoutRef.current) {
        clearTimeout(studyLimitCloseTimeoutRef.current)
        studyLimitCloseTimeoutRef.current = null
      }
      clearUndoExpireTimeout()
      clearUndoToastTimeout()
      clearUndoToastExitTimeout()
      clearUndoToastReplaceTimeout()
      clearUndoToastAnimationFrame()
      pendingDeleteRequestsRef.current.clear()
      const resolver = studyLimitResolverRef.current
      studyLimitResolverRef.current = null
      studyLimitPendingValueRef.current = null
      resolver?.(null)
    }
  }, [])

  if (loading)
    return (
      <div className="relative flex min-h-[70vh] items-center justify-center overflow-hidden">
        <GooFissionLoader label="Cargando mazo" />
      </div>
    )

  if (error) return <div>Error: {error}</div>

  if (!deck) return <div>Mazo no encontrado</div>

  const studySessionStorageKey = `${STUDY_SESSION_STORAGE_KEY_PREFIX}${deckId}`

  const saveStudySessionId = (sessionId: string | null) => {
    if (typeof window === 'undefined') return

    if (sessionId) {
      window.localStorage.setItem(studySessionStorageKey, sessionId)
      return
    }

    window.localStorage.removeItem(studySessionStorageKey)
  }

  const clearStudySession = () => {
    setStudySessionId(null)
    setStudyItem(null)
    setStudiedCount(0)
    setSelectedOption(null)
    setIsAnswered(false)
    setIsLoadingNext(false)
    setNextQuestionCache(null)
    setNextEndReason(null)
    setPreloadInFlight(false)
    saveStudySessionId(null)
  }

  const closeStudySessionAndNavigate = async (
    sessionId: string,
    filterExhausted = false,
  ): Promise<void> => {
    if (sessionClosedRef.current) return

    sessionClosedRef.current = true
    setStudyClosing(true)
    setStudyActionError(null)

    try {
      const endResponse = await endStudySession(sessionId)
      if (endResponse.success !== true) {
        throw new Error('No se pudo cerrar la sesion.')
      }

      clearStudySession()
      const summaryParams = new URLSearchParams({ deckId })
      if (filterExhausted) {
        summaryParams.set('filterExhausted', '1')
      }
      router.push(`/session/${sessionId}/summary?${summaryParams.toString()}`)
    } catch (err) {
      sessionClosedRef.current = false
      setStudyClosing(false)
      throw err
    }
  }

  // La sesión quedó filtrada por asignatura y/o estado: si termina en "done"
  // (pool agotado) hay que avisar, porque puede haber servido muchas menos
  // tarjetas que las pedidas.
  const isFilteredSession = (filters: StudyFilters): boolean =>
    filters.subjects.length > 0 || filters.status != null

  const requestStudyLimit = (sugerido = 20): Promise<number | null> =>
    new Promise((resolve) => {
      if (studyLimitCloseTimeoutRef.current) {
        clearTimeout(studyLimitCloseTimeoutRef.current)
        studyLimitCloseTimeoutRef.current = null
      }

      studyLimitResolverRef.current = resolve
      setStudyLimitInput(String(sugerido))
      setStudyLimitError(null)
      setIsStudyLimitModalOpen(true)
      setIsStudyLimitModalVisible(false)
      window.requestAnimationFrame(() => {
        setIsStudyLimitModalVisible(true)
      })
    })

  const closeStudyLimitModal = (value: number | null) => {
    studyLimitPendingValueRef.current = value
    setIsStudyLimitModalVisible(false)

    if (studyLimitCloseTimeoutRef.current) {
      clearTimeout(studyLimitCloseTimeoutRef.current)
    }

    studyLimitCloseTimeoutRef.current = setTimeout(() => {
      studyLimitCloseTimeoutRef.current = null
      setIsStudyLimitModalOpen(false)
      setStudyLimitError(null)
      const resolver = studyLimitResolverRef.current
      const resolvedValue = studyLimitPendingValueRef.current
      studyLimitResolverRef.current = null
      studyLimitPendingValueRef.current = null
      resolver?.(resolvedValue)
    }, 260)
  }

  const confirmStudyLimit = () => {
    const parsed = Number(studyLimitInput)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setStudyLimitError('Ingresa un numero valido mayor a 0.')
      return
    }

    closeStudyLimitModal(Math.trunc(parsed))
  }

  // Los dos modos son ya una sola llamada: el backend decide (Smart Review
  // puntúa por urgencia; normal respeta la selección manual del usuario).
  const getNextStudyItemWithMode = async (
    sessionId: string,
    filters: StudyFilters,
  ): Promise<NextDeckItemResponse> => getNextDeckItem(deckId, sessionId, filters)

  const loadNextStudyItem = async (
    sessionIdOverride?: string,
    filtersOverride?: StudyFilters,
  ): Promise<void> => {
    const activeSessionId = sessionIdOverride ?? studySessionId
    const activeFilters = filtersOverride ?? studyFilters

    if (!activeSessionId) {
      setStudyActionError('No hay una sesion de estudio activa.')
      return
    }

    setStudyActionError(null)
    setStudyLoading(true)

    try {
      const response = await getNextStudyItemWithMode(activeSessionId, activeFilters)

      if ('expired' in response && response.expired) {
        await closeStudySessionAndNavigate(activeSessionId)
        return
      }

      if ('limitReached' in response && response.limitReached) {
        await closeStudySessionAndNavigate(activeSessionId)
        return
      }

      if ('done' in response && response.done) {
        await closeStudySessionAndNavigate(activeSessionId, isFilteredSession(activeFilters))
        return
      }

      setStudyItem(response.item)
      setSelectedOption(null)
      setIsAnswered(false)
    } catch (err) {
      setStudyActionError(err instanceof Error ? err.message : 'No se pudo cargar el siguiente item.')
    } finally {
      setStudyLoading(false)
    }
  }

  const preloadNextQuestion = async (
    sessionIdOverride?: string,
    ignoreExistingCache = false,
    filtersOverride?: StudyFilters,
  ): Promise<void> => {
    const activeSessionId = sessionIdOverride ?? studySessionId
    const activeFilters = filtersOverride ?? studyFilters

    if (
      !activeSessionId ||
      preloadInFlight ||
      (!ignoreExistingCache && nextQuestionCache) ||
      sessionClosedRef.current
    ) {
      return
    }

    setPreloadInFlight(true)
    try {
      const response = await getNextStudyItemWithMode(activeSessionId, activeFilters)

      if ('expired' in response && response.expired) {
        setNextQuestionCache(null)
        setNextEndReason('expired')
        return
      }

      if ('limitReached' in response && response.limitReached) {
        setNextQuestionCache(null)
        setNextEndReason('limitReached')
        return
      }

      if ('done' in response && response.done) {
        setNextQuestionCache(null)
        setNextEndReason('done')
        return
      }

      setNextQuestionCache(response.item)
      setNextEndReason(null)
    } catch (err) {
      setStudyActionError(
        err instanceof Error ? err.message : 'No se pudo precargar la siguiente pregunta.',
      )
    } finally {
      setPreloadInFlight(false)
    }
  }

  const openBioEditor = () => {
    setBioDraft(deck?.description ?? '')
    setBioError(null)
    setIsEditingBio(true)
  }

  const cancelBioEditor = () => {
    setIsEditingBio(false)
    setBioError(null)
  }

  const saveBio = async () => {
    if (savingBio) return
    if (bioDraft.length > DECK_DESCRIPTION_MAX_LENGTH) return

    setSavingBio(true)
    setBioError(null)
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const token = session?.access_token ?? ''
      if (!token) throw new Error('No hay sesion activa.')

      const updated = await updateDeckDescription(token, deckId, bioDraft.trim())
      setDeck((prev) => (prev ? { ...prev, description: updated.description ?? null } : prev))
      setIsEditingBio(false)
    } catch (err) {
      setBioError(err instanceof Error ? err.message : 'No se pudo guardar la descripción.')
    } finally {
      setSavingBio(false)
    }
  }

  const handleSelectGradient = async (gradientId: DeckGradientId) => {
    const previousGradient = deckGradient
    // Optimista: se pinta al instante, igual que antes con localStorage.
    // Si el guardado en servidor falla, se revierte al gradiente anterior.
    setDeckGradient(gradientId)
    setIsGradientPickerOpen(false)

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const token = session?.access_token ?? ''
      if (!token) throw new Error('No hay sesion activa.')

      const updated = await updateDeckGradient(token, deckId, gradientId)
      setDeck((prev) => (prev ? { ...prev, banner_gradient: updated.banner_gradient ?? null } : prev))
    } catch {
      setDeckGradient(previousGradient)
    }
  }

  const handleStartStudy = async (sugerido?: number) => {
    if (studyLoading || studyClosing) return

    // Defensa por si el botón se pudo pulsar antes de que llegara el summary,
    // o algo dejó el mazo vacío entre medias: sin esto, el modal de "cuántas
    // preguntas quieres" se abre igual y la sesión falla al arrancar.
    const totalItems = deckSummary.new + deckSummary.failed + deckSummary.learning + deckSummary.mastered
    if (!deckSummaryLoading && totalItems === 0) {
      // Este aviso vive en la pantalla principal (deckSummaryError), no en la
      // de estudio: como este guardia corta ANTES de setStudyMode(true), la
      // pantalla de estudio ni llega a montarse.
      setDeckSummaryError('Este mazo todavía no tiene preguntas. Añade alguna antes de estudiar.')
      return
    }

    const limit = await requestStudyLimit(sugerido)
    if (limit == null) return
    // Desde los refs, no del estado capturado: lo que el usuario acaba de
    // elegir dentro del modal es posterior a esta closure.
    const selectedFilters: StudyFilters = {
      subjects: [...subjectFilterRef.current],
      status: statusFilterRef.current,
      mode: studyRequestModeRef.current,
    }
    setStudyFilters(selectedFilters)

    if (animacionesNuevasActivas()) {
      setEntradaMazo('activa')
      setDetalleEntrada(detalleEntradaMazo(limit, selectedFilters))
    } else {
      setEntradaMazo('no')
    }
    setStudyMode(true)
    setStudyActionError(null)
    setStudyClosing(false)
    setStudyItem(null)
    setSelectedOption(null)
    setIsAnswered(false)
    setIsLoadingNext(false)
    setNextQuestionCache(null)
    setNextEndReason(null)
    setPreloadInFlight(false)
    sessionClosedRef.current = false

    clearStudySession()

    setStudyLoading(true)
    try {
      let session = await startDeckStudySession(deckId, limit)

      if (session.reused) {
        await endStudySession(session.sessionId).catch(() => null)
        clearStudySession()
        sessionClosedRef.current = false
        session = await startDeckStudySession(deckId, limit)
      }

      sessionClosedRef.current = false
      setStudySessionId(session.sessionId)
      saveStudySessionId(session.sessionId)
      await loadNextStudyItem(session.sessionId, selectedFilters)
    } catch (err) {
      setStudyActionError(err instanceof Error ? err.message : 'No se pudo iniciar la sesion.')
      setStudyMode(false)
      setEntradaMazo('no')
    } finally {
      setStudyLoading(false)
    }
  }

  const handleDeleteDeckItem = async (entryId: string) => {
    if (studyLoading || studyClosing) return
    if (undoBusy) return

    const itemIndex = items.findIndex((item) => String(item.id) === entryId)
    if (itemIndex < 0) return
    const item = items[itemIndex]

    const deckItemId = resolveDeckItemId(item)
    if (deckItemId == null) {
      setDeckItemsActionError('No se pudo identificar el item del mazo.')
      return
    }

    const itemKey = String(item.id)
    clearUndoExpireTimeout()
    clearUndoToastTimeout()
    clearUndoToastExitTimeout()
    clearUndoToastReplaceTimeout()
    clearUndoToastAnimationFrame()
    setDeckItemsActionError(null)
    setUndoItem({
      key: itemKey,
      item,
      itemIndex,
      deckItemId,
    })
    showUndoToast({ message: 'Pregunta eliminada del mazo', tone: 'neutral', showAction: true })
    undoExpireTimeoutRef.current = setTimeout(() => {
      undoExpireTimeoutRef.current = null
      setUndoItem(null)
      hideUndoToast()
    }, 6000)
    setDeletingItemIds((prev) => {
      const next = new Set(prev)
      next.add(itemKey)
      return next
    })
    setItems((prev) => prev.filter((entry) => String(entry.id) !== itemKey))
    setTrashCount((prev) => prev + 1)

    const deletePromise = softDeleteDeckItem(deckId, deckItemId)
    pendingDeleteRequestsRef.current.set(itemKey, deletePromise)

    try {
      await deletePromise
      // `trashCount` ya subió arriba (optimista), pero `trashItems` no tiene
      // esta pregunta todavía — no se puede fabricar en el cliente porque
      // sus fechas de borrado/purga las pone el servidor. Un refresco en
      // silencio (sin spinner) la deja lista para cuando se abra la pestaña,
      // sin tener que volver a pedirla en ESE momento.
      void loadDeckTrashItems({ silent: true })
    } catch (err) {
      clearUndoExpireTimeout()
      setItems((prev) => {
        if (prev.some((entry) => String(entry.id) === itemKey)) return prev
        const next = [...prev]
        const insertIndex = Math.max(0, Math.min(itemIndex, next.length))
        next.splice(insertIndex, 0, item)
        return next
      })
      setTrashCount((prev) => Math.max(0, prev - 1))
      setUndoItem((prev) => (prev?.key === itemKey ? null : prev))
      hideUndoToast()
      setDeckItemsActionError(
        err instanceof Error ? err.message : 'No se pudo eliminar la pregunta del mazo.',
      )
    } finally {
      pendingDeleteRequestsRef.current.delete(itemKey)
      setDeletingItemIds((prev) => {
        const next = new Set(prev)
        next.delete(itemKey)
        return next
      })
    }
  }

  const handleUndoDelete = async () => {
    if (!undoItem || undoBusy) return

    const currentUndoItem = undoItem
    clearUndoExpireTimeout()
    setUndoBusy(true)
    setDeckItemsActionError(null)

    try {
      const pendingDelete = pendingDeleteRequestsRef.current.get(currentUndoItem.key)
      if (pendingDelete) {
        await pendingDelete
      }

      await restoreDeckItem(deckId, currentUndoItem.deckItemId)
      setItems((prev) => {
        if (prev.some((entry) => String(entry.id) === currentUndoItem.key)) return prev
        const next = [...prev]
        const insertIndex = Math.max(0, Math.min(currentUndoItem.itemIndex, next.length))
        next.splice(insertIndex, 0, currentUndoItem.item)
        return next
      })
      setTrashCount((prev) => Math.max(0, prev - 1))
      setUndoItem(null)
      showTimedDeckToast('Pregunta restaurada', 'success')
    } catch (err) {
      setUndoItem(null)
      showTimedDeckToast(
        err instanceof Error ? err.message : 'No se pudo restaurar la pregunta.',
        'error',
      )
    } finally {
      clearUndoExpireTimeout()
      setUndoBusy(false)
    }
  }

  const handleRestoreTrashItem = async (itemId: number) => {
    const key = String(itemId)
    if (restoringTrashItemIds.has(key)) return

    setTrashItemsError(null)
    setRestoringTrashItemIds((prev) => {
      const next = new Set(prev)
      next.add(key)
      return next
    })

    try {
      await restoreDeckItem(deckId, itemId)
      setTrashItems((prev) => prev.filter((item) => Number(item.id) !== itemId))
      setTrashCount((prev) => Math.max(0, prev - 1))
      showTimedDeckToast('Pregunta restaurada', 'success')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo restaurar la pregunta.'
      setTrashItemsError(message)
      showTimedDeckToast(message, 'error')
    } finally {
      setRestoringTrashItemIds((prev) => {
        const next = new Set(prev)
        next.delete(key)
        return next
      })
    }
  }

  const handleExpireTrashItem = (itemId: string) => {
    setTrashItems((prev) => prev.filter((item) => String(item.id) !== itemId))
    setTrashCount((prev) => Math.max(0, prev - 1))
  }

  if (studyMode) {
    const currentItem = studyItem
    const studyHighlightKey = currentItem
      ? String(resolveDeckItemId(currentItem) ?? currentItem.questions?.statement ?? currentItem.statement ?? '')
      : ''
    const currentOptions = currentItem ? getSortedQuestionOptions(currentItem) : []
    const currentCorrectIndex = currentItem ? getQuestionCorrectIndex(currentItem) : null
    const rawQuestionId = currentItem?.question_id ?? currentItem?.questions?.id ?? null
    const currentQuestionId =
      rawQuestionId != null && Number.isInteger(Number(rawQuestionId)) && Number(rawQuestionId) > 0
        ? Number(rawQuestionId)
        : null
    const isStudyBusy = studyLoading || studyClosing || isLoadingNext
    const isInitialStudyLoading = !studyClosing && studyLoading && !currentItem
    const handleSelectOption = (option: QuestionOption, optionIndex: number) => {
      if (!currentItem) return
      if (!studySessionId) {
        setStudyActionError('No hay una sesion de estudio activa.')
        return
      }

      const resolvedDeckItemId = resolveDeckItemId(currentItem)

      if (resolvedDeckItemId == null) {
        setStudyActionError('No se pudo identificar el item del mazo.')
        return
      }

      if (isStudyBusy) return

      const selectedOption =
        typeof option.option_index === 'number' ? option.option_index : optionIndex + 1
      const isCorrectSelection =
        currentCorrectIndex != null && selectedOption === currentCorrectIndex
      const optimisticStatus =
        currentCorrectIndex == null
          ? currentItem.progress?.status
          : isCorrectSelection
            ? 'correct'
            : 'incorrect'

      setStudyActionError(null)
      setSelectedOption(selectedOption)
      setIsAnswered(true)
      setStudiedCount((prev) => prev + 1)
      setStudyItem((prev) => (prev ? patchItemProgressStatus(prev, optimisticStatus) : prev))

      void logDeckItemStudy(deckId, {
        deckItemId: resolvedDeckItemId,
        selectedOption,
        timeSpent: readStudySeconds(),
        sessionId: studySessionId,
      })
        .then((result) => {
          setStudyItem((prev) => {
            if (!prev) return prev
            return {
              ...patchItemProgressStatus(prev, result.progress?.status),
              progress: {
                ...(prev.progress ?? {}),
                ...(result.progress ?? {}),
                status: result.progress?.status ?? prev.progress?.status ?? null,
              },
            }
          })
        })
        .catch((err: unknown) => {
          setStudyActionError(
            err instanceof Error ? err.message : 'No se pudo registrar la respuesta.',
          )
        })

      void getDeckSummary(deckId)
        .then((summary) => {
          setDeckSummary(summary)
          setDeckSummaryError(null)
        })
        .catch((summaryErr: unknown) => {
          setDeckSummaryError(
            summaryErr instanceof Error ? summaryErr.message : 'No se pudo cargar el summary.',
          )
        })

      void preloadNextQuestion(studySessionId)
    }

    // Dejar la pregunta en blanco: para el repaso cuenta como fallo (volverá
    // pronto), para la analítica se registra como 'blank'. Se detecta después
    // como isAnswered && selectedOption == null.
    const handleBlankOption = () => {
      if (!currentItem) return
      if (!studySessionId) {
        setStudyActionError('No hay una sesion de estudio activa.')
        return
      }

      const resolvedDeckItemId = resolveDeckItemId(currentItem)

      if (resolvedDeckItemId == null) {
        setStudyActionError('No se pudo identificar el item del mazo.')
        return
      }

      if (isStudyBusy || isAnswered) return

      setStudyActionError(null)
      setSelectedOption(null)
      setIsAnswered(true)
      setStudiedCount((prev) => prev + 1)
      setStudyItem((prev) => (prev ? patchItemProgressStatus(prev, 'incorrect') : prev))

      void logDeckItemStudy(deckId, {
        deckItemId: resolvedDeckItemId,
        blank: true,
        timeSpent: readStudySeconds(),
        sessionId: studySessionId,
      })
        .then((result) => {
          setStudyItem((prev) => {
            if (!prev) return prev
            return {
              ...patchItemProgressStatus(prev, result.progress?.status),
              progress: {
                ...(prev.progress ?? {}),
                ...(result.progress ?? {}),
                status: result.progress?.status ?? prev.progress?.status ?? null,
              },
            }
          })
        })
        .catch((err: unknown) => {
          setStudyActionError(
            err instanceof Error ? err.message : 'No se pudo registrar la respuesta.',
          )
        })

      void getDeckSummary(deckId)
        .then((summary) => {
          setDeckSummary(summary)
          setDeckSummaryError(null)
        })
        .catch((summaryErr: unknown) => {
          setDeckSummaryError(
            summaryErr instanceof Error ? summaryErr.message : 'No se pudo cargar el summary.',
          )
        })

      void preloadNextQuestion(studySessionId)
    }

    const handleNextQuestion = async () => {
      if (!isAnswered || isStudyBusy) return

      if (nextQuestionCache) {
        setIsLoadingNext(true)
        setStudyActionError(null)

        const cachedItem = nextQuestionCache
        setStudyItem(cachedItem)
        setNextQuestionCache(null)
        setNextEndReason(null)
        setSelectedOption(null)
        setIsAnswered(false)
        setIsLoadingNext(false)
        void preloadNextQuestion(undefined, true)
        return
      }

      if (nextEndReason) {
        const activeSessionId = studySessionId
        if (!activeSessionId) {
          setStudyActionError('No hay una sesion de estudio activa.')
          return
        }

        setStudyActionError(null)
        try {
          await closeStudySessionAndNavigate(
            activeSessionId,
            nextEndReason === 'done' && isFilteredSession(studyFilters),
          )
        } catch (err) {
          setStudyActionError(
            err instanceof Error ? err.message : 'No se pudo cerrar la sesion de estudio.',
          )
        }
        return
      }

      void preloadNextQuestion(undefined, true)
    }

    const studyDeckTitle = deck.name || deck.title || `Mazo ${deckId}`
    const studyModeLabel = studyFilters.mode === 'smart' ? 'Smart Review' : 'Modo estudio'

    const handleExitStudy = () => {
      if (!studySessionId || isStudyBusy) return
      void closeStudySessionAndNavigate(studySessionId).catch((err: unknown) => {
        setStudyActionError(
          err instanceof Error ? err.message : 'No se pudo cerrar la sesion de estudio.',
        )
      })
    }

    /* Entrada nueva: la carta vuela hasta la tarjeta de la pregunta. Hasta
       que llega la primera pregunta (o se sabe que no habrá), no hay nada que
       sacar; si se cierra la sesión sin preguntas, no hay a dónde volar. */
    const entradaLista = currentItem != null || studyClosing || (!studyLoading && studyActionError != null)
    const destinoEntrada = (): DestinoCarta | null => {
      const tarjeta = tarjetaPreguntaRef.current
      if (!tarjeta || !currentItem || studyClosing) return null
      const r = tarjeta.getBoundingClientRect()
      const estilo = getComputedStyle(tarjeta)
      return {
        rect: { left: r.left, top: r.top, width: r.width, height: r.height },
        radio: parseFloat(estilo.borderTopLeftRadius) || 24,
        relleno: parseFloat(estilo.paddingLeft) || 24,
      }
    }
    // «Volver» del aviso de que tarda: de vuelta al mazo. La sesión que ya
    // se hubiera abierto se cierra sin más; lo que llegue después se ignora.
    const cancelarEntradaMazo = () => {
      sessionClosedRef.current = true
      if (studySessionId) {
        void endStudySession(studySessionId).catch(() => null)
        clearStudySession()
      }
      setEntradaMazo('no')
      setStudyMode(false)
    }
    const revelando = entradaMazo === 'revelando'
    const revela = (retrasoMs: number): React.CSSProperties | undefined =>
      revelando ? { animation: `revela-sube 380ms cubic-bezier(0.16,1,0.3,1) ${retrasoMs}ms both` } : undefined

    return (
      <div className="relative min-h-screen overflow-x-hidden bg-[#FAF7F4] text-[#7D8A96]">
        <div aria-hidden className="pointer-events-none fixed inset-0 z-0 opacity-70" style={trackerBackdropStyle()} />
        <div className="pointer-events-none fixed top-[-12%] right-[-8%] z-0 h-[26rem] w-[26rem] rounded-full bg-[#E8A598]/12 blur-3xl" />

        <main
          className="relative z-10 mx-auto flex w-full max-w-3xl flex-col px-5 py-8"
          style={entradaMazo === 'activa' ? { visibility: 'hidden' } : undefined}
        >
          {/* Barra de sesión: salir, mazo, modo y cuántas llevas */}
          <div
            className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[#2c3e50] bg-white px-4 py-3"
            style={{ boxShadow: '4px 4px 0 0 #2c3e50', ...revela(120) }}
          >
            <button
              type="button"
              onClick={handleExitStudy}
              disabled={isStudyBusy}
              className="flex items-center justify-center rounded-lg p-1.5 text-[#7D8A96] transition-colors hover:bg-[#F2EFED] hover:text-[#2C3E50] disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Salir del estudio"
              title="Salir del estudio"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: '#E8A598' }}
            >
              <span className="material-symbols-outlined text-lg">style</span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-black leading-tight text-[#2C3E50]">{studyDeckTitle}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#7D8A96]/60">{studyModeLabel}</p>
            </div>
            <span className="rounded-full px-3 py-1.5 text-xs font-black text-white" style={{ backgroundColor: '#E8A598' }}>
              {studiedCount} {studiedCount === 1 ? 'respondida' : 'respondidas'}
            </span>
          </div>

          {studyActionError ? (
            <p className="mb-6 rounded-2xl border-2 border-[#E8A598]/40 bg-[#FFF8F6] px-4 py-3 text-sm font-semibold text-[#C4655A]">
              {studyActionError}
            </p>
          ) : null}

          {studyClosing ? (
            <div
              className="flex min-h-[280px] flex-col items-center justify-center gap-4 rounded-3xl border-2 border-[#2c3e50] bg-white p-10 text-center"
              style={{ boxShadow: '7px 7px 0 0 #2c3e50' }}
            >
              <GooFissionLoader size={120} label="Cerrando sesión" showGlow={false} />
              <p className="text-sm font-bold text-[#2C3E50]">Cerrando sesión…</p>
            </div>
          ) : currentItem ? (
            // `initial` solo cuenta la primera vez que este bloque se monta —
            // justo cuando llega la primera pregunta de la sesión, que antes
            // aparecía de golpe sin transición. `animate` seguimos gobernándolo
            // con isLoadingNext, igual que antes, para las preguntas siguientes.
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: isLoadingNext ? 0 : 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col gap-5"
            >
              <div
                ref={tarjetaPreguntaRef}
                className="rounded-3xl border-2 border-[#2c3e50] p-6"
                style={{ ...trackerPaper('#7D8A96', 0.14), boxShadow: '6px 6px 0 0 #2c3e50' }}
              >
                {/* Con la entrada nueva, la tarjeta ya está (la carta ha
                    aterrizado dibujada igual) y solo se funde lo de dentro. */}
                <div style={revelando ? { animation: 'revela-funde 320ms ease-out both' } : undefined}>
                {/* h-5 fija: el botón compacto (32 px) sobresale sin mover
                    el enunciado cuando aparece. */}
                <div className="flex h-5 items-center justify-between gap-3">
                  <span className="text-[11px] font-black uppercase tracking-[0.16em] text-[#C99A8D]">Pregunta</span>
                  <div className="flex items-center gap-2">
                    <ClearHighlightButton
                      compact
                      visible={studyHighlights.get(studyHighlightKey).size > 0}
                      onClear={() => studyHighlights.set(studyHighlightKey, new Set())}
                    />
                    {currentQuestionId ? (
                      <ReportButton
                        compact
                        target={{ type: 'question', questionId: currentQuestionId }}
                        context={{
                          origin: 'deck',
                          sessionRef: studySessionId,
                          answered: isAnswered,
                          userAnswer: isAnswered ? selectedOption : null,
                          isCorrect:
                            isAnswered && currentCorrectIndex != null && selectedOption != null
                              ? selectedOption === currentCorrectIndex
                              : null,
                        }}
                        optionCount={currentOptions.length || 4}
                      />
                    ) : null}
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-base font-semibold leading-relaxed text-[#2C3E50]">
                  <HighlightableStatement
                    key={studyHighlightKey}
                    text={currentItem.questions?.statement || currentItem.statement || 'Item'}
                    highlighted={studyHighlights.get(studyHighlightKey)}
                    onChange={(next) => studyHighlights.set(studyHighlightKey, next)}
                  />
                </p>
                </div>
              </div>

              {currentOptions.length > 0 ? (
                <div className="flex flex-col gap-2.5">
                  {currentOptions.map((option, optionIndex) => {
                    const optionValue =
                      typeof option.option_index === 'number' ? option.option_index : optionIndex + 1
                    const isCorrect = currentCorrectIndex != null && optionValue === currentCorrectIndex
                    const isSelected = selectedOption === optionValue
                    const showCorrect = isAnswered && isCorrect
                    const showIncorrectSelected = isAnswered && isSelected && !isCorrect

                    const tone = showCorrect
                      ? STATUS_TONE.mastered
                      : showIncorrectSelected
                        ? STATUS_TONE.failed
                        : null

                    return (
                      <button
                        type="button"
                        key={String(option.id ?? `${option.option_index ?? optionIndex}-${optionIndex}`)}
                        onClick={() => {
                          void handleSelectOption(option, optionIndex)
                        }}
                        disabled={isStudyBusy || isAnswered}
                        className="flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-all disabled:cursor-not-allowed enabled:hover:-translate-y-0.5"
                        style={{
                          borderColor: tone ? tone.border : INK,
                          backgroundColor: tone ? tone.bg : '#ffffff',
                          boxShadow: `3px 3px 0 0 ${tone ? tone.border : INK}`,
                          ...revela(80 + optionIndex * 60),
                        }}
                      >
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-black transition-colors duration-200"
                          style={{
                            borderColor: tone ? tone.fg : INK,
                            color: tone ? tone.fg : INK,
                            backgroundColor: '#ffffff',
                          }}
                        >
                          {getOptionLetter(option, optionIndex)}
                        </span>
                        <span
                          className="text-sm font-semibold transition-colors duration-200"
                          style={{ color: tone ? tone.fg : '#2C3E50' }}
                        >
                          {option.option_text}
                        </span>
                        {/* Hueco del icono siempre montado: si solo aparecía al
                            responder, la opción podía envolver texto y la
                            tarjeta "saltaba" justo al contestar. `invisible`
                            oculta sin liberar el espacio. */}
                        <span
                          aria-hidden={!showCorrect && !showIncorrectSelected}
                          className={`material-symbols-outlined ml-auto shrink-0 text-lg transition-opacity duration-200 ${
                            showCorrect || showIncorrectSelected ? 'opacity-100' : 'invisible opacity-0'
                          }`}
                          style={{
                            color: showCorrect
                              ? STATUS_TONE.mastered.fg
                              : showIncorrectSelected
                                ? STATUS_TONE.failed.fg
                                : undefined,
                          }}
                        >
                          {showIncorrectSelected ? 'cancel' : 'check_circle'}
                        </span>
                      </button>
                    )
                  })}

                  {/* Dejar en blanco: cuenta como fallo en el repaso, blank en analítica */}
                  {!isAnswered ? (
                    <button
                      type="button"
                      onClick={handleBlankOption}
                      disabled={isStudyBusy}
                      className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-[#D8CDC7] bg-white/70 px-4 py-3 text-left transition-colors hover:border-[#B9B2AD] hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                      style={revela(80 + currentOptions.length * 60)}
                    >
                      <span className="text-sm font-black text-[#B9B2AD]">—</span>
                      <span className="text-sm font-semibold text-[#7D8A96]">Dejar en blanco</span>
                    </button>
                  ) : selectedOption == null ? (
                    <div className="flex w-full items-center gap-3 rounded-2xl border-2 border-[#EAE4E2] bg-[#F5F1EF] px-4 py-3">
                      <span className="text-sm font-black text-[#7D8A96]">—</span>
                      <span className="text-sm font-semibold text-[#7D8A96]">Dejada en blanco</span>
                      <span className="ml-auto text-xs font-bold text-[#7D8A96]/70">Volverá a aparecer pronto</span>
                    </div>
                  ) : null}

                  {currentItem?.questions?.explanation ? (
                    // El tope anterior (max-h-80, 320px) cortaba cualquier explicación más
                    // larga que ese hueco, sin aviso ni forma de leer el resto. Este es
                    // generoso de sobra para una explicación normal (crece hasta su alto
                    // real, muy por debajo del tope) y, si alguna la superase, gana scroll
                    // propio en vez de perder el texto silenciosamente.
                    // Sin scale: combinar un transform de escala con el crecimiento de
                    // max-height hacía que el texto pareciera "reescalarse" y dar un salto
                    // justo al mostrar la solución, en vez de una aparición limpia.
                    // `key` por pregunta: sin esto, al pasar a la siguiente pregunta React
                    // reutiliza el mismo nodo — el texto ya cambiaba a la explicación nueva
                    // un instante antes de que la transición de colapso terminara, así que
                    // se veía "la respuesta ya extendida" de la pregunta que aún no has
                    // contestado. Con key, cada pregunta monta su propia caja desde cero.
                    // padding fijo (p-4 siempre, nunca en la lista de transition): animarlo
                    // encogía el ancho disponible del texto durante el propio crecimiento,
                    // y las palabras se recolocaban solas mientras la caja se abría.
                    <div
                      key={String(resolveDeckItemId(currentItem) ?? currentItem.id)}
                      className={`overflow-hidden rounded-2xl p-4 transition-[max-height,opacity,margin] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isAnswered
                          ? 'mt-1 max-h-[70vh] border-2 border-[#EAE4E2] opacity-100'
                          : 'mt-0 max-h-0 border-0 opacity-0'
                      }`}
                      style={isAnswered ? trackerPaper('#7D8A96', 0.1) : undefined}
                      aria-hidden={!isAnswered}
                    >
                      <div className={`overflow-y-auto transition-opacity duration-500 ${isAnswered ? 'opacity-100 delay-100' : 'opacity-0 delay-0'}`}>
                        <span className="text-[11px] font-black uppercase tracking-[0.16em] text-[#7FA07B]">Explicación</span>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#2C3E50]">
                          {currentItem.questions.explanation}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {isAnswered ? (
                    <div className={`mt-1 flex justify-end transition-opacity duration-200 ${isLoadingNext ? 'opacity-0' : 'opacity-100'}`}>
                      <StickerButton
                        icon="arrow_forward"
                        onClick={() => {
                          void handleNextQuestion()
                        }}
                        disabled={isStudyBusy || (nextQuestionCache == null && nextEndReason == null)}
                      >
                        Siguiente
                      </StickerButton>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm font-semibold text-[#7D8A96]">Este item no tiene opciones disponibles.</p>
              )}
            </motion.div>
          ) : null}
        </main>

        {entradaMazo === 'activa' ? (
          <EntradaMazo
            listo={entradaLista}
            destino={destinoEntrada}
            alTerminar={(volo) => setEntradaMazo(volo ? 'revelando' : 'no')}
            alCancelar={cancelarEntradaMazo}
            paleta={{
              claro: DECK_GRADIENTS[deckGradient].light,
              oscuro: DECK_GRADIENTS[deckGradient].dark,
              medio: DECK_GRADIENTS[deckGradient].mid,
            }}
            titulo="Barajando tu mazo"
            detalle={detalleEntrada}
          />
        ) : null}

        {/* La carga de siempre, si no está la entrada nueva. */}
        <AnimatePresence>
          {isInitialStudyLoading && entradaMazo === 'no' ? (
            <motion.div
              key="initial-study-loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="fixed inset-0 z-40 flex items-center justify-center bg-[#FAF7F4]/80 backdrop-blur-[2px]"
            >
              <GooFissionLoader label="Cargando pregunta" />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    )
  }

  const deckTitle = deck.name || deck.title || `Mazo ${deckId}`
  // El mazo automático de fallos no deja cambiar el fondo.
  // El mazo automático de fallos no deja tocar ni su fondo ni su bio: las dos
  // cosas son parte fija de su identidad, no algo que el usuario personalice.
  const isAutoManagedDeck = isAutoFailedDeck({ auto_type: deck.auto_type })
  const itemsPageOffset = ((itemsPagination?.page ?? itemsPage) - 1) * (itemsPagination?.pageSize ?? 20)
  const deckItemEntries = items.map((item, indexInPage) => {
    const index = itemsPageOffset + indexInPage
    const itemOptions = getSortedQuestionOptions(item)
    const itemCorrectIndex = getQuestionCorrectIndex(item)

    return {
      id: String(item.id),
      index,
      statement: item.questions?.statement?.trim() || item.statement?.trim() || `Item ${index + 1}`,
      options: itemOptions.map((option, optionIndex) => {
        const optionValue =
          typeof option.option_index === 'number' ? option.option_index : optionIndex + 1
        const isCorrect = itemCorrectIndex != null && optionValue === itemCorrectIndex
        return {
          key: String(option.id ?? `${String(item.id)}-${option.option_index ?? optionIndex}`),
          letter: getOptionLetter(option, optionIndex),
          text: option.option_text?.trim() ?? '',
          isCorrect,
        }
      }),
      deleting: deletingItemIds.has(String(item.id)),
      subject: item.questions?.subject?.trim() || null,
      year: item.questions?.year ?? null,
    }
  })

  const totalTracked = deckSummary.new + deckSummary.failed + deckSummary.learning + deckSummary.mastered
  const masteryPercent =
    deckSummaryLoading || totalTracked === 0 ? null : Math.round((deckSummary.mastered / totalTracked) * 100)
  // Mientras el summary carga no lo damos por vacío: evita que "Estudiar" se
  // deshabilite un instante en cada visita, antes de que lleguen los datos.
  const isDeckEmpty = !deckSummaryLoading && totalTracked === 0

  const STAT_TILES: Array<{ key: keyof typeof STATUS_TONE; label: string; value: number; icon: string }> = [
    { key: 'new', label: 'Nuevas', value: deckSummary.new, icon: 'fiber_new' },
    { key: 'failed', label: 'Falladas', value: deckSummary.failed, icon: 'close' },
    { key: 'learning', label: 'En aprendizaje', value: deckSummary.learning, icon: 'trending_up' },
    { key: 'mastered', label: 'Dominadas', value: deckSummary.mastered, icon: 'verified' },
  ]

  return (
    <div
      className={`relative min-h-screen overflow-x-hidden bg-[#FAF7F4] text-[#7D8A96] transition-opacity duration-500 ease-out ${
        isContentVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 opacity-70" style={trackerBackdropStyle()} />
      <div className="pointer-events-none fixed top-[-12%] right-[-8%] z-0 h-[26rem] w-[26rem] rounded-full bg-[#E8A598]/12 blur-3xl" />

      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-col gap-6 px-5 py-8 sm:px-6">
        <div className="relative">
        <Hero
          title={deckTitle}
          backdrop={<DeckBannerGradient id={deckGradient} />}
          // El mazo automático de fallos no tiene "Dominio": su contenido
          // cambia solo, en cuanto fallas o aciertas algo — un % de largo
          // plazo no significa nada ahí. Mismo criterio que ya se aplicó en
          // la galería general (texto corto en vez de barra de progreso).
          aside={isAutoManagedDeck ? undefined : <DeckMasteryBadge percent={masteryPercent} />}
          actions={
            <StickerButton
              icon="play_arrow"
              onClick={() => void handleStartStudy()}
              disabled={studyLoading || isDeckEmpty}
              title={isDeckEmpty ? 'Añade preguntas a este mazo antes de estudiar' : undefined}
            >
              Estudiar
            </StickerButton>
          }
        >
          {/* Bio corta del mazo: dos líneas como máximo, igual que la del
              carné de perfil. Click para editar in situ, sin modal. El mazo
              de fallos lleva un texto fijo (mismo que en la galería general)
              en vez del editor: su contenido lo decide el sistema, no tiene
              sentido dejar que el usuario lo describa a su manera. */}
          {isAutoManagedDeck ? (
            <p className="relative z-10 mt-3 max-w-xl text-sm font-medium leading-relaxed text-[#2C3E50]/90">
              Tus fallos recientes, listos para repasar.
            </p>
          ) : isEditingBio ? (
            <div className="relative z-10 mt-3 max-w-xl">
              <textarea
                value={bioDraft}
                onChange={(event) => setBioDraft(event.target.value.slice(0, DECK_DESCRIPTION_MAX_LENGTH + 20))}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    cancelBioEditor()
                  }
                }}
                rows={2}
                maxLength={DECK_DESCRIPTION_MAX_LENGTH + 20}
                autoFocus
                placeholder="Describe en pocas palabras qué preguntas guardas aquí..."
                className={`w-full resize-none rounded-2xl border-2 bg-white/90 px-3.5 py-2.5 text-sm font-medium text-[#2C3E50] outline-none backdrop-blur-sm transition-colors focus:border-[#2c3e50] placeholder:text-[#B9B2AD] ${
                  bioDraft.length > DECK_DESCRIPTION_MAX_LENGTH ? 'border-[#E6B0A6]' : 'border-[#EAE4E2]'
                }`}
              />
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GhostButton onClick={cancelBioEditor} className="!px-3 !py-1.5 !text-xs" disabled={savingBio}>
                    Cancelar
                  </GhostButton>
                  <StickerButton
                    onClick={() => void saveBio()}
                    className="!px-3 !py-1.5 !text-xs"
                    disabled={savingBio || bioDraft.length > DECK_DESCRIPTION_MAX_LENGTH}
                  >
                    {savingBio ? 'Guardando…' : 'Guardar'}
                  </StickerButton>
                </div>
                <span
                  className={`text-xs font-black tabular-nums ${
                    bioDraft.length > DECK_DESCRIPTION_MAX_LENGTH ? 'text-[#C4655A]' : 'text-[#7D8A96]'
                  }`}
                >
                  {bioDraft.length}/{DECK_DESCRIPTION_MAX_LENGTH}
                </span>
              </div>
              {bioError ? <p className="mt-1.5 text-xs font-bold text-[#C4655A]">{bioError}</p> : null}
            </div>
          ) : deck.description ? (
            <button
              type="button"
              onClick={openBioEditor}
              className="group relative z-10 mt-3 block max-w-xl text-left"
              title="Editar bio del mazo"
            >
              <p className="line-clamp-2 text-sm font-medium leading-relaxed text-[#2C3E50]/90">
                {deck.description}
              </p>
              <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#7D8A96] opacity-0 transition-opacity group-hover:opacity-100">
                <span className="material-symbols-outlined text-sm">edit</span>
                Editar
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openBioEditor}
              className="group relative z-10 mt-3 flex items-center gap-1.5 text-sm font-bold text-[#B9705F]"
            >
              {/* El subrayado va SOLO en el texto: puesto en el botón entero,
                  la línea pasaba también bajo el icono, que tiene otra
                  altura de línea, y quedaba a dos alturas distintas. */}
              <span className="material-symbols-outlined text-base">add</span>
              <span className="group-hover:underline">Añade una bio</span>
            </button>
          )}

          {deckSubjects.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {deckSubjects.map((subject) => (
                <span
                  key={subject.name}
                  className="rounded-full border-2 border-[#EAE4E2] bg-white px-3 py-1 text-xs font-bold text-[#7D8A96]"
                >
                  {subject.name} · {subject.percent}%
                </span>
              ))}
            </div>
          ) : null}
        </Hero>

          {/* Selector de fondo: vive FUERA del Hero porque este recorta su
              contenido (overflow-hidden) para la malla animada, y el desplegable
              se cortaría por abajo. */}
          {isAutoManagedDeck ? null : (
            <div ref={gradientPickerRef} className="absolute right-4 top-4 z-30">
              <button
                type="button"
                onClick={() => setIsGradientPickerOpen((prev) => !prev)}
                aria-expanded={isGradientPickerOpen}
                aria-label="Personalizar el fondo del mazo"
                title="Personalizar el fondo del mazo"
                className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2c3e50] bg-white/75 text-[#2C3E50] backdrop-blur-sm transition hover:bg-white"
              >
                <span className="material-symbols-outlined text-lg">palette</span>
              </button>

              <AnimatePresence>
                {isGradientPickerOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 top-11 w-52 rounded-2xl border-2 border-[#2c3e50] bg-white p-2"
                    style={{ boxShadow: '5px 5px 0 0 #2c3e50' }}
                  >
                    <p className="px-2 pb-1.5 pt-1 text-[10px] font-black uppercase tracking-[0.14em] text-[#7D8A96]/70">
                      Fondo del mazo
                    </p>
                    <div className="flex flex-col gap-0.5">
                      {DECK_GRADIENT_IDS.map((gradientId) => {
                        const selected = gradientId === deckGradient
                        return (
                          <button
                            key={gradientId}
                            type="button"
                            onClick={() => void handleSelectGradient(gradientId)}
                            className={`flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-xs font-bold transition-colors ${
                              selected ? 'bg-[#2c3e50] text-white' : 'text-[#2C3E50] hover:bg-[#FAF7F4]'
                            }`}
                          >
                            <DeckGradientSwatch id={gradientId} />
                            {DECK_GRADIENTS[gradientId].label}
                            {selected ? (
                              <span className="material-symbols-outlined ml-auto text-sm">check</span>
                            ) : null}
                          </button>
                        )
                      })}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          )}
        </div>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {STAT_TILES.map((stat) => {
            const tone = STATUS_TONE[stat.key]
            return (
              <div
                key={stat.key}
                className="rounded-2xl border-2 p-4 text-center"
                style={{ borderColor: tone.border, backgroundColor: tone.bg, boxShadow: `3px 3px 0 0 ${tone.border}` }}
              >
                <span className="material-symbols-outlined text-xl" style={{ color: tone.fg }}>
                  {stat.icon}
                </span>
                <p className="mt-1 text-2xl font-black tabular-nums" style={{ color: tone.fg }}>
                  {deckSummaryLoading ? '--' : stat.value}
                </p>
                <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: tone.fg }}>
                  {stat.label}
                </p>
              </div>
            )
          })}
        </section>
        {deckSummaryError ? (
          <p className="rounded-2xl border-2 border-[#E8A598]/40 bg-[#FFF8F6] px-4 py-3 text-sm font-semibold text-[#C4655A]">
            {deckSummaryError}
          </p>
        ) : null}

        {subjectPerformance.length > 0 ? (
          <StickerCard as="section" className="p-5" depth={4}>
            <SectionLabel>Acierto por asignatura</SectionLabel>
            <div className="space-y-3">
              {subjectPerformance.map((subject) => (
                <div
                  key={subject.subject}
                  className="grid grid-cols-1 items-center gap-2 text-sm sm:grid-cols-[minmax(0,1fr)_14rem_auto]"
                >
                  <span className="truncate font-semibold text-[#2C3E50]">{subject.subject}</span>
                  <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#EAE4E2] bg-[#F5F1EF]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${subject.accuracy}%`, backgroundColor: '#E8A598' }}
                    />
                  </div>
                  <span className="font-black text-[#2C3E50] sm:w-12 sm:text-right">{subject.accuracy}%</span>
                </div>
              ))}
            </div>
          </StickerCard>
        ) : null}

        <StickerCard as="section" className="p-5" depth={5}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveDeckTab('items')}
                className={`flex items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-xs font-black transition-colors ${
                  activeDeckTab === 'items'
                    ? 'border-[#2c3e50] bg-[#2c3e50] text-white'
                    : 'border-[#EAE4E2] bg-white text-[#7D8A96] hover:border-[#2c3e50] hover:text-[#2C3E50]'
                }`}
              >
                <span className="material-symbols-outlined text-base">quiz</span>
                Preguntas
                <span
                  className="rounded-full px-1.5 py-0.5 text-[10px]"
                  style={{
                    backgroundColor: activeDeckTab === 'items' ? 'rgba(255,255,255,0.2)' : '#F5F1EF',
                  }}
                >
                  {itemsPagination?.total ?? items.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDeckTab('trash')}
                aria-label="Papelera"
                title="Papelera"
                className={`flex items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-xs font-black transition-colors ${
                  activeDeckTab === 'trash'
                    ? 'border-[#2c3e50] bg-[#2c3e50] text-white'
                    : 'border-[#EAE4E2] bg-white text-[#7D8A96] hover:border-[#2c3e50] hover:text-[#2C3E50]'
                }`}
              >
                <span className="material-symbols-outlined text-base">delete</span>
                <span
                  className="rounded-full px-1.5 py-0.5 text-[10px]"
                  style={{
                    backgroundColor: activeDeckTab === 'trash' ? 'rgba(255,255,255,0.2)' : '#F5F1EF',
                  }}
                >
                  {trashCountLoading ? '--' : trashCount}
                </span>
              </button>

              <div aria-hidden className="mx-1 h-6 w-px self-center bg-[#EAE4E2]" />

              <button
                type="button"
                onClick={() => {
                  setShowCorrectAnswers((prev) => {
                    const next = !prev
                    if (next) setAnswerRevealKey((k) => k + 1)
                    return next
                  })
                }}
                aria-pressed={showCorrectAnswers}
                title={showCorrectAnswers ? 'Ocultar respuestas correctas' : 'Mostrar respuestas correctas'}
                className={`flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-black transition-colors ${
                  showCorrectAnswers
                    ? 'border-[#2c3e50] bg-[#2c3e50] text-white'
                    : 'border-[#EAE4E2] bg-white text-[#7D8A96] hover:border-[#2c3e50] hover:text-[#2C3E50]'
                }`}
              >
                <span className="material-symbols-outlined text-base">
                  {showCorrectAnswers ? 'visibility' : 'visibility_off'}
                </span>
                Respuestas
              </button>

              <button
                type="button"
                onClick={() => {
                  setQuestionsExpanded((prev) => !prev)
                  setItemExpandOverrides({})
                }}
                aria-pressed={questionsExpanded}
                title={questionsExpanded ? 'Contraer todas las preguntas' : 'Desplegar todas las preguntas'}
                className={`flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-black transition-colors ${
                  questionsExpanded
                    ? 'border-[#2c3e50] bg-[#2c3e50] text-white'
                    : 'border-[#EAE4E2] bg-white text-[#7D8A96] hover:border-[#2c3e50] hover:text-[#2C3E50]'
                }`}
              >
                <span className="material-symbols-outlined text-base">
                  {questionsExpanded ? 'unfold_less' : 'unfold_more'}
                </span>
                {/* "Desplegar" es más ancho que "Contraer": reservamos su hueco con un
                    span invisible y superponemos el texto real, para que el botón no
                    cambie de tamaño (y no arrastre al resto de badges) al alternar. */}
                <span className="relative inline-block text-left">
                  <span className="invisible">Desplegar</span>
                  <span className="absolute inset-0">{questionsExpanded ? 'Contraer' : 'Desplegar'}</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowQuestionMeta((prev) => !prev)}
                aria-pressed={showQuestionMeta}
                title={showQuestionMeta ? 'Ocultar asignatura y año' : 'Mostrar asignatura y año'}
                className={`flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-black transition-colors ${
                  showQuestionMeta
                    ? 'border-[#2c3e50] bg-[#2c3e50] text-white'
                    : 'border-[#EAE4E2] bg-white text-[#7D8A96] hover:border-[#2c3e50] hover:text-[#2C3E50]'
                }`}
              >
                <span className="material-symbols-outlined text-base">sell</span>
                Etiquetas
              </button>
            </div>
            {activeDeckTab === 'items' ? (
              <div
                className="flex w-full min-w-[220px] items-center gap-2 rounded-full border-2 border-[#EAE4E2] bg-white px-3.5 py-1.5 transition-colors focus-within:border-[#2c3e50] sm:w-64"
              >
                <span className="material-symbols-outlined text-base text-[#7D8A96]">search</span>
                <input
                  type="text"
                  value={itemsSearchInput}
                  onChange={(event) => setItemsSearchInput(event.target.value)}
                  placeholder="Buscar una pregunta..."
                  className="w-full bg-transparent text-sm font-semibold text-[#2C3E50] placeholder:font-medium placeholder:text-[#B9B2AD] outline-none"
                />
                {itemsSearchInput ? (
                  <button
                    type="button"
                    onClick={() => setItemsSearchInput('')}
                    aria-label="Limpiar búsqueda"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#7D8A96] transition hover:bg-[#F5F1EF] hover:text-[#2C3E50]"
                  >
                    <span className="material-symbols-outlined text-base">close</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
          {deckItemsActionError ? (
            <p className="mb-3 rounded-xl border-2 border-[#F1C6BD] bg-[#FFF1EE] px-3 py-2 text-sm font-semibold text-[#C4655A]">
              {deckItemsActionError}
            </p>
          ) : null}
          {activeDeckTab === 'items' ? (
            <>
              <DeckItemsList
                entries={deckItemEntries}
                searchActive={itemsSearch.length > 0}
                highlightQuery={itemsSearch}
                showCorrectAnswers={showCorrectAnswers}
                answerRevealKey={answerRevealKey}
                showMeta={showQuestionMeta}
                defaultExpanded={questionsExpanded}
                expandOverrides={itemExpandOverrides}
                onToggleExpand={(entryId) => {
                  setItemExpandOverrides((prev) => ({
                    ...prev,
                    [entryId]: !(prev[entryId] ?? questionsExpanded),
                  }))
                }}
                onDelete={(entryId) => {
                  setConfirmDeleteEntryId(entryId)
                }}
              />
              {itemsPagination && itemsPagination.totalPages > 1 ? (
                <div className="mt-4 flex items-center justify-between text-sm font-bold text-[#7D8A96]">
                  <GhostButton
                    icon="chevron_left"
                    disabled={itemsPage <= 1 || itemsPageLoading}
                    onClick={() => setItemsPage((prev) => Math.max(1, prev - 1))}
                    className="!px-4 !py-2"
                  >
                    Anterior
                  </GhostButton>
                  <span>
                    Página {itemsPagination.page} de {itemsPagination.totalPages}
                    {itemsPageLoading ? ' · cargando…' : ''}
                  </span>
                  <GhostButton
                    icon="chevron_right"
                    disabled={itemsPage >= itemsPagination.totalPages || itemsPageLoading}
                    onClick={() => setItemsPage((prev) => Math.min(itemsPagination.totalPages, prev + 1))}
                    className="!px-4 !py-2"
                  >
                    Siguiente
                  </GhostButton>
                </div>
              ) : null}
            </>
          ) : (
            <>
              {trashItemsError ? (
                <p className="mb-3 rounded-xl border-2 border-[#F1C6BD] bg-[#FFF1EE] px-3 py-2 text-sm font-semibold text-[#C4655A]">
                  {trashItemsError}
                </p>
              ) : null}
              {trashItemsLoading ? (
                <div className="flex items-center gap-3 text-sm font-semibold text-[#7D8A96]">
                  <GooFissionLoader size={64} label="Cargando papelera" showGlow={false} />
                  <span>Cargando papelera...</span>
                </div>
              ) : (
                <DeckTrashList
                  items={trashItems}
                  restoringItemIds={restoringTrashItemIds}
                  onRestore={(itemId) => {
                    void handleRestoreTrashItem(itemId)
                  }}
                  onExpire={handleExpireTrashItem}
                />
              )}
            </>
          )}
        </StickerCard>
      </main>
      {undoToast ? (
        <UndoDeleteToast
          message={undoToast.message}
          isVisible={undoToast.isVisible}
          tone={undoToast.tone}
          actionLabel={undoToast.showAction && undoItem ? 'Deshacer' : undefined}
          actionDisabled={undoBusy}
          onAction={
            undoToast.showAction && undoItem
              ? () => {
                  void handleUndoDelete()
                }
              : undefined
          }
        />
      ) : null}
      {confirmDeleteEntryId ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c3e50]/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-3xl border border-[#EAE4E2] bg-white p-6 shadow-2xl">
            <span className="text-[11px] font-black uppercase tracking-[0.16em] text-[#C99A8D]">
              Eliminar pregunta
            </span>
            <h3 className="mt-1 text-lg font-black text-[#2C3E50]">¿Eliminar esta pregunta del mazo?</h3>
            {(() => {
              const entry = deckItemEntries.find((candidate) => candidate.id === confirmDeleteEntryId)
              return entry ? (
                <p className="mt-2 line-clamp-2 text-sm font-medium text-[#7D8A96]">{entry.statement}</p>
              ) : null
            })()}
            <p className="mt-2 text-sm text-[#7D8A96]">Podrás restaurarla desde la papelera durante 24 horas.</p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <GhostButton onClick={() => setConfirmDeleteEntryId(null)}>Cancelar</GhostButton>
              <StickerButton
                icon="delete"
                color="#C4655A"
                onClick={() => {
                  const entryId = confirmDeleteEntryId
                  setConfirmDeleteEntryId(null)
                  if (entryId) void handleDeleteDeckItem(entryId)
                }}
              >
                Eliminar
              </StickerButton>
            </div>
          </div>
        </div>
      ) : null}
      {repasar !== null && !deckSummaryLoading ? (
        <AlMontar
          hacer={() => {
            setRepasar(null)
            setStudyRequestMode('smart')
            void handleStartStudy(repasar)
          }}
        />
      ) : null}
      {isStudyLimitModalOpen ? (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[2px] transition-all duration-300 ease-out ${
            isStudyLimitModalVisible ? 'bg-[#2c3e50]/45 opacity-100' : 'bg-[#2c3e50]/0 opacity-0'
          }`}
        >
          <div
            className={`w-full rounded-3xl border border-[#EAE4E2] bg-white p-6 shadow-2xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              subjectFilterOptions.length > 8 ? 'max-w-2xl' : 'max-w-md'
            } ${
              isStudyLimitModalVisible
                ? 'translate-y-0 scale-100 opacity-100'
                : 'translate-y-3 scale-[0.97] opacity-0'
            }`}
          >
            <span className="text-[11px] font-black uppercase tracking-[0.16em] text-[#C99A8D]">
              Configurar sesión
            </span>
            <h3 className="mt-1 text-xl font-black text-[#2C3E50]">¿Cuántas preguntas quieres estudiar?</h3>
            <p className="mt-1.5 text-sm text-[#7D8A96]">
              Elige cuántas preguntas quieres ver en esta sesión.
            </p>

            <div className="mt-5">
              <SectionLabel>Modo de estudio</SectionLabel>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStudyRequestMode('normal')
                  }}
                  className={`rounded-full border-2 px-4 py-1.5 text-xs font-black transition ${
                    studyRequestMode === 'normal'
                      ? 'border-[#2c3e50] bg-[#2c3e50] text-white'
                      : 'border-[#EAE4E2] bg-white text-[#7D8A96] hover:border-[#2c3e50] hover:text-[#2C3E50]'
                  }`}
                >
                  Normal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudyRequestMode('smart')
                    setSmartReviewBurst((n) => n + 1)
                  }}
                  className={`relative flex items-center gap-1.5 overflow-hidden rounded-full border-2 px-4 py-1.5 text-xs font-black transition-colors ${
                    studyRequestMode === 'smart'
                      ? 'border-[#2c3e50] bg-[#E8A598] text-white shadow-[0_0_8px_rgba(232,165,152,0.45)]'
                      : 'border-[#EAE4E2] bg-white text-[#7D8A96] hover:border-[#2c3e50] hover:text-[#2C3E50]'
                  }`}
                >
                  <PremiumShimmer burstKey={smartReviewBurst} />
                  <span className="material-symbols-outlined relative text-sm">bolt</span>
                  Smart Review
                </button>
              </div>
              <p className="mt-1.5 text-xs text-[#7D8A96]">
                {studyRequestMode === 'smart'
                  ? 'El motor decide qué repasar primero: lo que fallas, lo que se te resiste y lo que ya tocaba revisar.'
                  : 'Tú eliges qué repasar; dentro de eso, el orden es aleatorio.'}
              </p>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <SectionLabel>Asignaturas</SectionLabel>
                <button
                  type="button"
                  onClick={() => {
                    setSubjectFilter([])
                  }}
                  className="mb-4 -mt-4 text-xs font-bold text-[#7D8A96] hover:text-[#2C3E50]"
                >
                  Limpiar
                </button>
              </div>
              <div
                className={`space-y-1.5 rounded-2xl border-2 border-[#EAE4E2] bg-[#FAF7F4] p-2 transition-[max-height] duration-300 ease-out ${
                  subjectFilterOptions.length > 8 ? 'max-h-52 overflow-y-auto' : 'max-h-80'
                }`}
              >
                {subjectFilterOptions.length === 0 ? (
                  <p className="p-2 text-sm text-[#7D8A96]">No hay asignaturas disponibles.</p>
                ) : (
                  subjectFilterOptions.map((option) => {
                    const checked = subjectFilter.includes(option.value)
                    return (
                      <label
                        key={option.value}
                        className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border-2 px-3 py-2 text-sm font-semibold transition-colors ${
                          checked
                            ? 'border-[#2c3e50] bg-white text-[#2C3E50]'
                            : 'border-transparent bg-white/60 text-[#7D8A96] hover:bg-white'
                        }`}
                      >
                        <span className="truncate">{option.label}</span>
                        <span className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[#7D8A96]/70">({option.count})</span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) => {
                              const enabled = event.target.checked
                              setSubjectFilter((prev) => {
                                if (enabled) {
                                  if (prev.includes(option.value)) return prev
                                  return [...prev, option.value]
                                }
                                return prev.filter((entry) => entry !== option.value)
                              })
                            }}
                            className="h-4 w-4 rounded border-2 border-[#2c3e50] text-[#E8A598] focus:ring-[#E8A598]/40"
                          />
                        </span>
                      </label>
                    )
                  })
                )}
              </div>

              <div className="mt-4">
                <SectionLabel>Prioridad</SectionLabel>
                <div
                  aria-disabled={studyRequestMode === 'smart'}
                  className={`flex flex-wrap gap-2 ${studyRequestMode === 'smart' ? 'opacity-40' : ''}`}
                >
                  <button
                    type="button"
                    disabled={studyRequestMode === 'smart'}
                    onClick={() => {
                      setStatusFilter(null)
                    }}
                    className={`rounded-full border-2 px-3.5 py-1.5 text-xs font-black transition ${
                      studyRequestMode === 'smart'
                        ? 'cursor-not-allowed border-[#EAE4E2] bg-[#F5F1EF] text-[#B9B2AD]'
                        : statusFilter == null
                          ? 'border-[#2c3e50] bg-[#2c3e50] text-white'
                          : 'border-[#EAE4E2] bg-white text-[#7D8A96] hover:border-[#2c3e50] hover:text-[#2C3E50]'
                    }`}
                  >
                    Todos
                  </button>
                  {STUDY_STATUS_OPTIONS.map((option) => {
                    const selected = statusFilter === option.value
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={studyRequestMode === 'smart'}
                        onClick={() => {
                          setStatusFilter(option.value)
                        }}
                        className={`flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-xs font-black transition ${
                          studyRequestMode === 'smart'
                            ? 'cursor-not-allowed border-[#EAE4E2] bg-[#F5F1EF] text-[#B9B2AD]'
                            : selected
                              ? 'border-[#2c3e50] bg-[#2c3e50] text-white'
                              : 'border-[#EAE4E2] bg-white text-[#7D8A96] hover:border-[#2c3e50] hover:text-[#2C3E50]'
                        }`}
                      >
                        <span className={`inline-block h-2 w-2 rounded-full ${option.dotClass}`} />
                        <span>{option.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="mt-5">
              <label htmlFor="study-limit-input" className="mb-2 block text-xs font-black uppercase tracking-wide text-[#7D8A96]">
                Número de preguntas
              </label>
              <div
                className={`flex w-full items-center rounded-2xl border-2 bg-white px-4 py-3 transition-colors focus-within:border-[#2c3e50] ${
                  studyLimitError ? 'border-[#E6B0A6]' : 'border-[#EAE4E2]'
                }`}
              >
                <input
                  id="study-limit-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={studyLimitInput}
                  autoFocus
                  onChange={(event) => {
                    const digitsOnly = event.target.value.replace(/\D+/g, '')
                    setStudyLimitInput(digitsOnly)
                    if (studyLimitError) setStudyLimitError(null)
                  }}
                  onFocus={(event) => {
                    event.currentTarget.select()
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      confirmStudyLimit()
                    }
                    if (event.key === 'Escape') {
                      event.preventDefault()
                      closeStudyLimitModal(null)
                    }
                  }}
                  className="w-full bg-transparent text-sm font-bold text-[#2C3E50] outline-none"
                />
              </div>
              {studyLimitError ? <p className="mt-2 text-sm font-semibold text-[#C4655A]">{studyLimitError}</p> : null}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <GhostButton
                onClick={() => {
                  closeStudyLimitModal(null)
                }}
              >
                Cancelar
              </GhostButton>
              <StickerButton icon="play_arrow" onClick={confirmStudyLimit}>
                Empezar
              </StickerButton>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

