'use client'

// Página del creador de simulacros (placeholder, aislado bajo `simulacro/`).
// Orquesta las fases builder → running → results. Las preguntas y su corrección
// se obtienen del BACKEND (autenticado); el cliente nunca recibe la respuesta
// correcta hasta que el usuario responde y el servidor la valida (/check).
//
// El "Simulacro a tu medida" (popup de Studio) no pasa por el creador: deja las
// 30 preguntas ya elegidas en sessionStorage y esta página las recoge al montar
// y arranca directa en la transición.

import { useEffect, useRef, useState } from 'react'
import { useProgressContext } from '@/providers/ProgressProvider'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import SimulacroBuilder from '@/components/simulacro/SimulacroBuilder'
import SimulacroRunner from '@/components/simulacro/SimulacroRunner'
import SimulacroResultsGrid from '@/components/simulacro/SimulacroResultsGrid'
import SimulacroTransition from '@/components/simulacro/SimulacroTransition'
import EntradaSimulacro, { type SalidaHoja } from '@/components/animaciones/EntradaSimulacro'
import MorphHoja from '@/components/animaciones/MorphHoja'
import { animacionesNuevasActivas } from '@/lib/animaciones/preferencia'
import { countWords, setToRanges } from '@/components/simulacro/HighlightableStatement'
import { SMART_SIM_STORAGE_KEY } from '@/components/simulacro/SmartSimulacroModal'
import {
  checkSimulacroAnswers,
  fetchSimulacroQuestions,
  finishSimulacroSession,
} from '@/lib/simulacro/queries'
import { useHeaderUI } from '@/providers/HeaderUIProvider'
import type {
  SimulacroAnswer,
  SimulacroConfig,
  SimulacroMode,
  SimulacroPhase,
  SimulacroQuestion,
  SimulacroResult,
  SimulacroSavedHighlights,
} from '@/lib/simulacro/types'

// Mensaje único reutilizado en el modal propio (botón "Salir", atrás del
// navegador, cualquier enlace de navegación) mientras hay un simulacro en
// curso. Cerrar/recargar la pestaña usa el diálogo nativo del navegador
// aparte (ver el useEffect de "beforeunload" más abajo): ese SÍ es
// obligatoriamente nativo, ningún navegador deja sustituirlo por UI propia.
const EXIT_WARNING =
  'Si sales ahora no podrás continuar este simulacro ni se guardará en tu historial. ¿Seguro que quieres salir?'

/** Tiempo mínimo que se ve el pase: lo justo para que se marquen los tres
 *  pasos (el último termina en 1500 ms) sin que se haga largo. */
const TRANSITION_MIN_MS = 1650
/** Debe coincidir con la animación de salida del creador (ver el render). */
const BUILDER_EXIT_MS = 300
/** Con la entrada nueva (la hoja del MIR): lo que tarda en tapar del todo el
 *  creador. Antes no se cambia de fase, o se vería el simulacro debajo. */
const ENTRADA_OPACA_MS = 200
/** Si la generación falla, la entrada se deja ver al menos esto: sin destello. */
const ENTRADA_SIN_DESTELLO_MS = 600

/** Espera lo que falte para completar `min` desde `startedAt`. */
function waitRemaining(startedAt: number, min: number): Promise<void> {
  const left = min - (Date.now() - startedAt)
  return left > 0 ? new Promise((resolve) => setTimeout(resolve, left)) : Promise.resolve()
}

/** Lee (y borra) la tanda que dejó el popup de Studio. Devuelve null si no hay,
 *  está corrupta o es vieja (más de 2 min: el popup se abrió y se olvidó). */
function readSmartPayload(): { questions: SimulacroQuestion[]; mode: SimulacroMode } | null {
  let raw: string | null = null
  try {
    raw = sessionStorage.getItem(SMART_SIM_STORAGE_KEY)
    if (raw) sessionStorage.removeItem(SMART_SIM_STORAGE_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as {
      questions?: unknown
      mode?: unknown
      ts?: unknown
    }
    if (!Array.isArray(p.questions) || p.questions.length === 0) return null
    if (typeof p.ts === 'number' && Date.now() - p.ts > 120_000) return null
    return {
      questions: p.questions as SimulacroQuestion[],
      mode: p.mode === 'immediate' ? 'immediate' : 'deferred',
    }
  } catch {
    return null
  }
}

export default function SimulacroPage() {
  const router = useRouter()
  const { setBackAction, setHidden } = useHeaderUI()
  const [phase, setPhase] = useState<SimulacroPhase>('builder')
  const { refresh: refreshProgress, permitirCelebracion } = useProgressContext()
  // Modal propio de "¿seguro que quieres salir?" (no el nativo del navegador)
  // para el botón "Salir", el botón atrás y los enlaces de navegación.
  // Cerrar/recargar la pestaña sí usa el diálogo nativo más abajo: ningún
  // navegador permite sustituirlo por una UI propia (medida anti-phishing).
  const [showExitModal, setShowExitModal] = useState(false)
  const exitResolverRef = useRef<((confirmed: boolean) => void) | null>(null)
  const [mode, setMode] = useState<SimulacroConfig['mode']>('immediate')
  // Asignatura visible en el runner (elegido en el creador; oculta por defecto).
  const [showSubject, setShowSubject] = useState(false)
  // Año y nº de pregunta del MIR original (también desde el creador; ocultos por defecto).
  const [showOrigin, setShowOrigin] = useState(false)
  const [questions,setQuestions] = useState<SimulacroQuestion[]>([])
  const [answers, setAnswers] = useState<SimulacroAnswer[]>([])
  // Correcciones alineadas por índice de pregunta (null hasta que llegan).
  const [results, setResults] = useState<(SimulacroResult | null)[]>([])
  // Subrayado del enunciado, por índice de pregunta. En memoria durante la
  // sesión (volver a una pregunta, repaso de resultados); al finalizar se
  // manda con el cierre y, si el simulacro entra al historial, se guarda.
  const [highlights, setHighlights] = useState<Record<number, ReadonlySet<number>>>({})
  // Preguntas marcadas "para revisar" durante el test (solo en memoria).
  const [flagged, setFlagged] = useState<ReadonlySet<number>>(() => new Set())
  const handleToggleFlag = (questionIndex: number) => {
    setFlagged((prev) => {
      const next = new Set(prev)
      if (!next.delete(questionIndex)) next.add(questionIndex)
      return next
    })
  }
  const handleHighlightChange = (questionIndex: number, next: Set<number>) => {
    setHighlights((prev) => {
      const copy = { ...prev }
      if (next.size > 0) copy[questionIndex] = next
      else delete copy[questionIndex]
      return copy
    })
  }
  const [generating, setGenerating] = useState(false)
  const [generationError, setGenerationError] = useState<string | null>(null)
  // Config del simulacro que se está generando, para que el pase pueda contar
  // qué se está preparando (nº de preguntas y modo).
  const [pendingConfig, setPendingConfig] = useState<SimulacroConfig | null>(null)
  const [finishing, setFinishing] = useState(false)
  // true si esta sesión salió del "Simulacro a tu medida" (popup de Studio).
  const [wasSmart, setWasSmart] = useState(false)
  // Identificador de la sesión de simulacro: el backend lo usa para persistir
  // cada respuesta (analítica) de forma idempotente.
  const sessionIdRef = useRef<string | null>(null)
  // Copia siempre actualizada de answers para leerla de forma síncrona
  // (p. ej. finalizar justo después de marcar la última en blanco).
  const answersRef = useRef<SimulacroAnswer[]>([])

  const updateAnswers = (
    updater: (prev: SimulacroAnswer[]) => SimulacroAnswer[],
  ) => {
    setAnswers((prev) => {
      const next = updater(prev)
      answersRef.current = next
      return next
    })
  }

  /* ─── Entrada nueva: la hoja del MIR ───────────────────────────────────
     Con el ajuste «Animaciones nuevas de Studio» encendido, el pase de
     siempre (SimulacroTransition) se cambia por la entrada de la app: la hoja
     de respuestas que se rellena y luego se convierte en la primera pregunta
     (MorphHoja). El simulacro se monta detrás de la hoja en cuanto llegan las
     preguntas, para que esté listo cuando la hoja se alce. */
  const [entradaNueva, setEntradaNueva] = useState(false)
  const [entradaLista, setEntradaLista] = useState(false)
  const [morph, setMorph] = useState<SalidaHoja | null>(null)
  // Cada generación lleva su número: si se cancela, lo que llegue después se tira.
  const peticionRef = useRef(0)
  const phaseRef = useRef<SimulacroPhase>('builder')
  useEffect(() => {
    phaseRef.current = phase
  }, [phase])

  // Deja el simulacro listo para empezar con estas preguntas.
  const prepararSesion = (fetched: SimulacroQuestion[], config: SimulacroConfig) => {
    setQuestions(fetched)
    updateAnswers(() => fetched.map(() => ({ selectedIndex: null })))
    setResults(fetched.map(() => null))
    setHighlights({})
    setFlagged(new Set())
    setMode(config.mode)
    setShowSubject(config.showSubject === true)
    setShowOrigin(config.showOrigin === true)
    sessionIdRef.current = crypto.randomUUID()
  }

  // Con la hoja ya tapando el creador, pasa a la fase del simulacro y avisa a
  // la entrada cuando el simulacro ya está montado detrás.
  const montarDetrasDeLaHoja = async (id: number, startedAt: number) => {
    await waitRemaining(startedAt, ENTRADA_OPACA_MS)
    if (id !== peticionRef.current) return
    setPhase('running')
    window.scrollTo({ top: 0, behavior: 'auto' })
    await new Promise((resolve) => setTimeout(resolve, BUILDER_EXIT_MS + 40))
    if (id !== peticionRef.current) return
    setEntradaLista(true)
  }

  const generarConHoja = async (config: SimulacroConfig) => {
    const id = ++peticionRef.current
    setPendingConfig(config)
    setEntradaNueva(true)
    setEntradaLista(false)
    setGenerating(true)
    setGenerationError(null)
    const startedAt = Date.now()
    const fallar = async (mensaje: string) => {
      await waitRemaining(startedAt, ENTRADA_SIN_DESTELLO_MS)
      if (id !== peticionRef.current) return
      setGenerationError(mensaje)
      setGenerating(false)
      setEntradaNueva(false)
    }
    try {
      const fetched = await fetchSimulacroQuestions(config)
      if (id !== peticionRef.current) return
      if (fetched.length === 0) {
        await fallar('No se encontraron preguntas con esa selección. Prueba con otras asignaturas o temas.')
        return
      }
      prepararSesion(fetched, config)
      await montarDetrasDeLaHoja(id, startedAt)
    } catch (err: unknown) {
      if (id !== peticionRef.current) return
      await fallar(
        err instanceof Error
          ? `No se pudieron cargar las preguntas: ${err.message}`
          : 'No se pudieron cargar las preguntas.',
      )
    }
  }

  // «Cancelar» del aviso de que tarda: vuelve al creador. Si las preguntas ya
  // han llegado y el simulacro está montado, ya no se cancela nada.
  const cancelarEntrada = () => {
    if (phaseRef.current === 'running') return
    peticionRef.current++
    setGenerating(false)
    setEntradaNueva(false)
  }

  // La hoja ya se ha alzado: fuera la entrada y a convertirla en la pregunta.
  const terminarEntrada = (salida: SalidaHoja | null) => {
    setGenerating(false)
    setEntradaNueva(false)
    setMorph(salida)
  }

  const handleSubmit = async (config: SimulacroConfig) => {
    if (animacionesNuevasActivas()) {
      await generarConHoja(config)
      return
    }
    setPendingConfig(config)
    setGenerating(true)
    setGenerationError(null)
    const startedAt = Date.now()
    try {
      const fetched = await fetchSimulacroQuestions(config)
      if (fetched.length === 0) {
        setGenerationError(
          'No se encontraron preguntas con esa selección. Prueba con otras asignaturas o temas.',
        )
        setGenerating(false)
        return
      }
      prepararSesion(fetched, config)

      // La transición tapa el cambio de fase, pero solo si llega a verse: si el
      // backend responde en 80 ms un pase de 300 ms es un parpadeo peor que el
      // salto que venimos a arreglar. Se espera a lo que falte del mínimo.
      await waitRemaining(startedAt, TRANSITION_MIN_MS)

      // El orden importa. `AnimatePresence mode="wait"` no monta el simulacro
      // hasta que el formulario termina de salir, así que si el pase se
      // retirase a la vez se levantaría sobre una pantalla todavía vacía.
      setPhase('running')

      // El creador es largo y se suele pulsar "Generar" con la página bajada.
      // Sin esto el simulacro aparece con el scroll heredado, a media altura:
      // el salto que se ve al final no era solo la animación. Se hace con el
      // pase todavía puesto, así que no se ve mover nada.
      window.scrollTo({ top: 0, behavior: 'auto' })

      await new Promise((resolve) => setTimeout(resolve, BUILDER_EXIT_MS + 40))
      setGenerating(false)
    } catch (err: unknown) {
      setGenerationError(
        err instanceof Error
          ? `No se pudieron cargar las preguntas: ${err.message}`
          : 'No se pudieron cargar las preguntas.',
      )
      setGenerating(false)
    }
  }

  // Arranque del "Simulacro a tu medida": las preguntas ya vienen del popup, así
  // que aquí solo queda la cola de handleSubmit (fijar estado, pase, a correr).
  const bootSmart = (smartQuestions: SimulacroQuestion[], smartMode: SimulacroMode) => {
    setWasSmart(true)
    setQuestions(smartQuestions)
    updateAnswers(() => smartQuestions.map(() => ({ selectedIndex: null })))
    setResults(smartQuestions.map(() => null))
    setHighlights({})
    setFlagged(new Set())
    setMode(smartMode)
    setShowSubject(false)
    setShowOrigin(false)
    sessionIdRef.current = crypto.randomUUID()
    setPendingConfig({ subjectIds: [], topicIds: [], count: smartQuestions.length, mode: smartMode })
    setGenerating(true)
    const startedAt = Date.now()
    if (animacionesNuevasActivas()) {
      const id = ++peticionRef.current
      setEntradaNueva(true)
      setEntradaLista(false)
      void montarDetrasDeLaHoja(id, startedAt)
      return
    }
    waitRemaining(startedAt, TRANSITION_MIN_MS)
      .then(() => {
        setPhase('running')
        window.scrollTo({ top: 0, behavior: 'auto' })
        return new Promise((resolve) => setTimeout(resolve, BUILDER_EXIT_MS + 40))
      })
      .then(() => setGenerating(false))
  }

  // Recoge la tanda que dejó el popup de Studio y arranca, una sola vez al
  // montar. `readSmartPayload` borra la clave al leerla, así que el segundo
  // pase de StrictMode en desarrollo la encuentra vacía y no hace nada. Sin
  // setTimeout a propósito: si el arranque fuese diferido, el cleanup del
  // primer pase de StrictMode lo cancelaría y la tanda se perdería.
  const smartBootedRef = useRef(false)
  useEffect(() => {
    if (smartBootedRef.current) return
    const payload = readSmartPayload()
    if (!payload) return
    smartBootedRef.current = true
    bootSmart(payload.questions, payload.mode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Segundos acumulados por pregunta (índice → s), que publica el runner. Son
  // la fuente del tiempo que se manda al servidor: incluye las visitas
  // repetidas y las preguntas sin responder, que la respuesta sola no recoge.
  const timesRef = useRef<number[]>([])
  // Cuándo empezó la sesión (reloj de pared), para el historial.
  const startedAtRef = useRef<number | null>(null)
  const handleTime = (questionIndex: number, seconds: number) => {
    timesRef.current[questionIndex] = seconds
  }

  // Apunta la opción elegida. NO corrige, ni siquiera en modo inmediato: eso
  // lo hace handleCheck cuando el usuario pulsa "Comprobar". Así se puede
  // cambiar de idea antes de comprometerse, como en la app. Elegir una opción
  // quita el blanco, si lo había.
  const handleSelect = (
    questionIndex: number,
    optionIndex: number,
    timeSpent?: number,
  ) => {
    updateAnswers((prev) => {
      const next = [...prev]
      next[questionIndex] = { selectedIndex: optionIndex, timeSpent }
      return next
    })
  }

  // Dejar la pregunta en blanco (no puntúa ni penaliza, pero se registra).
  // Como al elegir, se apunta y ya: la corrección espera a "Comprobar".
  const handleBlank = (questionIndex: number, timeSpent?: number) => {
    updateAnswers((prev) => {
      const next = [...prev]
      next[questionIndex] = { selectedIndex: null, blank: true, timeSpent }
      return next
    })
  }

  // Corrección inmediata de UNA pregunta en el servidor, al pulsar
  // "Comprobar". Rechaza si falla, para que el runner ofrezca reintentar.
  const handleCheck = async (questionIndex: number, timeSpent?: number) => {
    if (mode !== 'immediate' || results[questionIndex] != null) return
    const question = questions[questionIndex]
    const answer = answersRef.current[questionIndex]
    if (!question || !answer) return
    // El tiempo cuenta hasta que se comprueba, no hasta que se elige: es lo
    // que de verdad ha tardado en decidirse (igual que en la app).
    const spent = timeSpent ?? timesRef.current[questionIndex] ?? answer.timeSpent
    updateAnswers((prev) => {
      const next = [...prev]
      next[questionIndex] = { ...next[questionIndex], timeSpent: spent }
      return next
    })
    const res = await checkSimulacroAnswers(
      [{ questionId: question.id, selectedIndex: answer.selectedIndex, timeSpent: spent }],
      sessionIdRef.current ?? undefined,
    )
    const result = res[0]
    if (!result) throw new Error('Sin corrección')
    setResults((prev) => {
      const next = [...prev]
      next[questionIndex] = result
      return next
    })
  }

  const handleFinish = async () => {
    // En diferido corregimos todo de una vez al terminar. En inmediato solo lo
    // que se quedó sin corregir (p. ej. si "Comprobar" falló por la red): así
    // la rejilla sale completa y el historial recibe todas las respuestas.
    const pending = questions
      .map((q, i) => ({ q, i }))
      .filter(({ i }) => mode === 'deferred' || results[i] == null)
    if (pending.length > 0) {
      setFinishing(true)
      try {
        const payload = pending.map(({ q, i }) => ({
          questionId: q.id,
          selectedIndex: answersRef.current[i]?.selectedIndex ?? null,
          timeSpent: timesRef.current[i] ?? answersRef.current[i]?.timeSpent,
        }))
        const res = await checkSimulacroAnswers(
          payload,
          sessionIdRef.current ?? undefined,
        )
        const byId = new Map(res.map((r) => [r.questionId, r]))
        setResults((prev) => questions.map((q, i) => prev[i] ?? byId.get(q.id) ?? null))
      } catch {
        // Si falla, mostramos la rejilla igualmente (sin corrección).
      } finally {
        setFinishing(false)
      }
    }
    setPhase('results')

    // La rejilla de resultados ES el final de la actividad: a partir de aquí ya
    // se puede celebrar sin interrumpir a nadie.
    const cerrarProgreso = () => {
      refreshProgress()
      permitirCelebracion()
    }

    // Guarda el simulacro en el historial (best-effort: el backend solo lo
    // guarda de verdad si hay >=50 respuestas persistidas para esta sesión;
    // un fallo de red aquí no debe afectar a la pantalla de resultados).
    //
    // El progreso se recarga DESPUÉS de esta llamada, no antes: el bono de
    // simulacro completado (+80 XP) lo concede /finish, así que refrescar
    // primero dejaría fuera justo el logro que acaba de ganarse. Si la llamada
    // falla, se recarga igual: el XP de las preguntas ya está puesto.
    if (sessionIdRef.current) {
      // El subrayado viaja con el cierre: si el simulacro entra al historial
      // (>=50 preguntas), el backend lo guarda para poder repasarlo después.
      const savedHighlights: SimulacroSavedHighlights = {}
      for (const [i, set] of Object.entries(highlights)) {
        const q = questions[Number(i)]
        if (!q || set.size === 0) continue
        savedHighlights[String(q.id)] = { w: countWords(q.statement), r: setToRanges(set) }
      }
      finishSimulacroSession(
        sessionIdRef.current,
        mode,
        Object.keys(savedHighlights).length > 0 ? savedHighlights : undefined,
        buildSessionExtra(),
      )
        .catch(() => {})
        .finally(cerrarProgreso)
    } else {
      cerrarProgreso()
    }
  }

  // Datos de la sesión que viajan a /finish, terminada o no.
  const buildSessionExtra = () => ({
    startedAt: startedAtRef.current ? new Date(startedAtRef.current).toISOString() : undefined,
    elapsedSeconds: startedAtRef.current
      ? Math.round((Date.now() - startedAtRef.current) / 1000)
      : undefined,
    flaggedQuestionIds: [...flagged]
      .map((i) => questions[i]?.id)
      .filter((id): id is number => typeof id === 'number'),
    totalQuestions: questions.length,
  })

  // Salir sin terminar. Para la analítica no basta con perder la sesión: en
  // diferido las respuestas solo se envían al finalizar, así que sin esto un
  // simulacro abandonado a mitad no dejaría NI las respuestas NI los tiempos.
  // Se mandan las respondidas (las que aún no estén corregidas en el servidor)
  // y el cierre marcado "abandoned". Best-effort: nunca bloquea la salida.
  const recordAbandoned = () => {
    const sessionId = sessionIdRef.current
    if (!sessionId || questions.length === 0) return
    const extra = { ...buildSessionExtra(), abandoned: true as const }
    const pending = questions
      .map((q, i) => ({ q, i }))
      .filter(({ i }) => {
        const a = answersRef.current[i]
        const answered = a?.selectedIndex != null || a?.blank === true
        return answered && (mode === 'deferred' || results[i] == null)
      })
      .map(({ q, i }) => ({
        questionId: q.id,
        selectedIndex: answersRef.current[i]?.selectedIndex ?? null,
        timeSpent: timesRef.current[i] ?? answersRef.current[i]?.timeSpent,
      }))
    const send =
      pending.length > 0
        ? checkSimulacroAnswers(pending, sessionId).catch(() => {})
        : Promise.resolve()
    void send
      .then(() => finishSimulacroSession(sessionId, mode, undefined, extra))
      .catch(() => {})
  }
  // Los manejadores de salida se registran una vez por fase y verían un estado
  // viejo: se llega a la versión actual a través de esta referencia.
  const recordAbandonedRef = useRef(recordAbandoned)
  useEffect(() => {
    recordAbandonedRef.current = recordAbandoned
  })

  const handleRestart = () => {
    setQuestions([])
    updateAnswers(() => [])
    setResults([])
    setHighlights({})
    setFlagged(new Set())
    setGenerationError(null)
    setPendingConfig(null)
    setWasSmart(false)
    sessionIdRef.current = null
    setPhase('builder')
  }

  // "Crear otro simulacro" en la pantalla de resultados. El "Simulacro a tu
  // medida" no tiene creador en esta página: se vuelve a Studio, donde está su
  // tarjeta. El resto de caminos de abandono (Salir, atrás, enlaces) usan
  // handleRestart y caen en el creador normal, que es un destino razonable para
  // una sesión dejada a medias.
  const handleResultsRestart = () => {
    if (wasSmart) {
      router.push('/studio')
    } else {
      handleRestart()
    }
  }

  // Abre el modal propio y devuelve una promesa que se resuelve cuando el
  // usuario elige "Salir" (true) o "Cancelar" (false).
  const askToLeave = () =>
    new Promise<boolean>((resolve) => {
      exitResolverRef.current = resolve
      setShowExitModal(true)
    })

  const resolveExit = (confirmed: boolean) => {
    setShowExitModal(false)
    exitResolverRef.current?.(confirmed)
    exitResolverRef.current = null
  }

  // El botón "Salir" del runner ya no descarta el progreso sin avisar.
  const handleExitClick = async () => {
    if (await askToLeave()) {
      recordAbandonedRef.current()
      handleRestart()
    }
  }

  // Respondiendo, la cabecera global sobra: el runner trae su propia barra.
  useEffect(() => {
    setHidden(phase === 'running')
    // Cada simulacro empieza con los tiempos a cero.
    if (phase === 'running') {
      timesRef.current = []
      startedAtRef.current = Date.now()
    }
    return () => setHidden(false)
  }, [phase, setHidden])

  // Flecha de "volver" en la cabecera global (mismo mecanismo que GramSwipe).
  // Se retira durante 'running': el runner ya tiene su propia barra de
  // progreso y su "Salir" con confirmación, así que un segundo botón de
  // retroceso en la cabecera sería redundante y, sin el aviso de abandono,
  // sacaría al usuario sin avisar que pierde el simulacro.
  useEffect(() => {
    setBackAction(
      phase === 'running'
        ? null
        : {
            label: 'Estudio',
            href: '/studio',
            current: wasSmart ? 'Simulacro a tu medida' : 'Crear Simulacro',
          },
    )
    return () => setBackAction(null)
  }, [phase, wasSmart, setBackAction])

  // Cerrar/recargar la pestaña o navegar a una URL externa mientras hay un
  // simulacro en curso (mismo patrón que ZenRoomClient.tsx: "exit friction").
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (phase === 'running') {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [phase])

  // Botón "atrás" del navegador: se empuja un estado centinela al entrar en
  // la fase "running"; el primer "atrás" lo consume y dispara la
  // confirmación en vez de abandonar la página directamente.
  useEffect(() => {
    if (phase !== 'running') return
    window.history.pushState({ simulacroGuard: true }, '')
    const onPopState = () => {
      askToLeave().then((confirmed) => {
        if (confirmed) {
          recordAbandonedRef.current()
          handleRestart()
          window.history.back()
        } else {
          window.history.pushState({ simulacroGuard: true }, '')
        }
      })
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  // Cualquier enlace de navegación interna (el header global es persistente
  // en todas las páginas) también debe avisar antes de sacar al usuario de
  // un simulacro en curso, no solo "Salir" y el botón atrás.
  useEffect(() => {
    if (phase !== 'running') return
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const anchor = (e.target as HTMLElement | null)?.closest('a')
      const href = anchor?.getAttribute('href')
      if (!anchor || !href || href.startsWith('#')) return
      if (anchor.target && anchor.target !== '_self') return

      let url: URL
      try {
        url = new URL(href, window.location.href)
      } catch {
        return
      }
      if (url.origin !== window.location.origin) return
      if (url.pathname === window.location.pathname) return

      e.preventDefault()
      askToLeave().then((confirmed) => {
        if (confirmed) {
          recordAbandonedRef.current()
          handleRestart()
          router.push(url.pathname + url.search + url.hash)
        }
      })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, router])

  return (
    // overflow-x-clip y no -hidden: `hidden` convierte este div en contenedor de
    // scroll propio (el eje Y pasa a `auto`) y el resumen del creador, que es
    // `sticky`, se quedaba pegado a él en vez de seguir al scroll de la ventana.
    <div className="relative min-h-screen overflow-x-clip bg-[#FAF7F4] text-[#7D8A96]">
      {/* Fondo decorativo coherente con Studio */}
      <div className="pointer-events-none fixed inset-0 z-0 opacity-40 [background-image:radial-gradient(circle_at_20%_20%,rgba(125,138,150,0.08)_0,transparent_30%),radial-gradient(circle_at_80%_75%,rgba(232,165,152,0.08)_0,transparent_30%)]" />
      <div className="pointer-events-none fixed -bottom-[10%] -left-[5%] z-0 h-96 w-96 rounded-full bg-[#8BA888]/15 blur-3xl" />

      {/* MorphHoja no hace nada salvo justo al empezar el simulacro con la
          entrada nueva: entonces la página crece desde la hoja del MIR. */}
      <MorphHoja desde={morph} fondo="#FAF7F4" alAcabar={() => setMorph(null)}>
      <main className="relative z-10 mx-auto w-full max-w-7xl px-6 py-10">
        {/* Cada fase entra y sale con su propio pase; `mode="wait"` evita que
            se solapen dos pantallas completas a la vez. */}
        <AnimatePresence mode="wait">
          {phase === 'builder' ? (
            <motion.div
              key="builder"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12, filter: 'blur(4px)' }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <SimulacroBuilder
                onSubmit={handleSubmit}
                generating={generating}
                generationError={generationError}
              />
            </motion.div>
          ) : phase === 'running' ? (
            // Sin animación de entrada a propósito: el simulacro se monta
            // detrás del pase y debe estar ya quieto cuando este se levanta.
            // Si además se moviera, se verían dos cosas a la vez y es justo
            // lo que se leía como un tirón.
            <motion.div
              key="running"
              initial={false}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <SimulacroRunner
                questions={questions}
                mode={mode}
                answers={answers}
                results={results}
                finishing={finishing}
                onSelect={handleSelect}
                onBlank={handleBlank}
                onCheck={handleCheck}
                onFinish={handleFinish}
                onTime={handleTime}
                onExit={handleExitClick}
                highlights={highlights}
                onHighlightChange={handleHighlightChange}
                showSubject={showSubject}
                showOrigin={showOrigin}
                flagged={flagged}
                onToggleFlag={handleToggleFlag}
              />
            </motion.div>
          ) : (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            >
              <SimulacroResultsGrid
                questions={questions}
                answers={answers}
                results={results}
                highlights={highlights}
                onRestart={handleResultsRestart}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
      </MorphHoja>

      {/* Pase entre el creador y el simulacro: el de siempre o, con el
          ajuste de animaciones nuevas, la hoja del MIR. */}
      <AnimatePresence>
        {generating && pendingConfig && !entradaNueva ? (
          <SimulacroTransition count={pendingConfig.count} mode={pendingConfig.mode} />
        ) : null}
      </AnimatePresence>
      {generating && pendingConfig && entradaNueva ? (
        <EntradaSimulacro
          listo={entradaLista}
          titulo="Preparando tu simulacro"
          detalle={`${pendingConfig.count} ${pendingConfig.count === 1 ? 'pregunta' : 'preguntas'}${
            pendingConfig.subjectIds.length > 1 ? ` de ${pendingConfig.subjectIds.length} asignaturas` : ''
          }`}
          alTerminar={terminarEntrada}
          alCancelar={cancelarEntrada}
        />
      ) : null}

      {showExitModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c3e50]/45 p-4 backdrop-blur-sm"
          onClick={() => resolveExit(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border-2 border-[#2c3e50] bg-white p-6"
            style={{ boxShadow: '7px 7px 0 0 #2c3e50' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center gap-2">
              <span className="material-symbols-outlined text-2xl text-[#C4655A]">warning</span>
              <p className="text-base font-black text-[#2C3E50]">Salir del simulacro</p>
            </div>
            <p className="text-sm leading-relaxed text-[#7D8A96]">{EXIT_WARNING}</p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => resolveExit(false)}
                className="flex-1 rounded-2xl border-2 border-[#EAE4E2] bg-white px-4 py-3 text-sm font-bold text-[#7D8A96] transition-colors hover:border-[#2c3e50] hover:text-[#2C3E50]"
              >
                Quedarme
              </button>
              <button
                type="button"
                onClick={() => resolveExit(true)}
                className="flex-1 rounded-2xl border-2 border-[#2c3e50] bg-[#C4655A] px-4 py-3 text-sm font-black text-white transition-transform hover:-translate-y-0.5"
                style={{ boxShadow: '4px 4px 0 0 #2c3e50' }}
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
