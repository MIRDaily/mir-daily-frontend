'use client'

// Página del creador de simulacros (placeholder, aislado bajo `simulacro/`).
// Orquesta las fases builder → running → results. Las preguntas y su corrección
// se obtienen del BACKEND (autenticado); el cliente nunca recibe la respuesta
// correcta hasta que el usuario responde y el servidor la valida (/check).
//
// El simulacro vive en el SERVIDOR: él sortea y guarda la tirada. Cada respuesta
// se apunta en el dispositivo al momento y se manda por lotes (GuardadoSimulacro).
// Recargar, salir o cambiar de dispositivo no lo pierde: al volver sale el aviso
// «Tienes un simulacro a medias».
//
// El modo examen es un simulacro más con cuenta atrás: el tiempo lo lleva el servidor
// (RelojExamen solo lo va restando) y no se para al salir. A cero, se termina solo.
//
// El "Simulacro a tu medida" (popup de Studio) no pasa por el creador: deja el
// identificador de la tirada ya preparada en sessionStorage y esta página la
// empieza al montar.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAuthContext } from '@/providers/AuthProvider'
import { useProgressContext } from '@/providers/ProgressProvider'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import SimulacroBuilder from '@/components/simulacro/SimulacroBuilder'
import SimulacroRunner, { type SimulacroRunnerStart } from '@/components/simulacro/SimulacroRunner'
import SimulacroAMedias from '@/components/simulacro/SimulacroAMedias'
import DialogoSimulacro from '@/components/simulacro/DialogoSimulacro'
import SimulacroResultsGrid from '@/components/simulacro/SimulacroResultsGrid'
import SimulacroTransition from '@/components/simulacro/SimulacroTransition'
import EntradaSimulacro, { type SalidaHoja } from '@/components/animaciones/EntradaSimulacro'
import MorphHoja from '@/components/animaciones/MorphHoja'
import { animacionesNuevasActivas } from '@/lib/animaciones/preferencia'
import { countWords, rangesToSet, setToRanges } from '@/components/simulacro/HighlightableStatement'
import { SMART_SIM_STORAGE_KEY } from '@/components/simulacro/SmartSimulacroModal'
import { codigoDe, SimulacroApiError } from '@/lib/simulacro/errores'
import { formatoQueda, horaDeFin, marcarExamenVisto, RelojExamen } from '@/lib/simulacro/examen'
import {
  borrarBorradorLocal,
  esperaReintento,
  GuardadoSimulacro,
  juntar,
  leerBorradorLocal,
  respuestaDeResultado,
  type EstadoGuardado,
  type PuntoDePartida,
} from '@/lib/simulacro/guardado'
import {
  checkSimulacroAnswers,
  discardSimulacro,
  finishSimulacro,
  resumeSimulacro,
  saveSimulacro,
  saveSimulacroOnLeave,
  startSimulacro,
} from '@/lib/simulacro/queries'
import { CONTINUAR_STORAGE_KEY, useSimulacroAMedias } from '@/lib/simulacro/useSimulacroAMedias'
import { useHeaderUI } from '@/providers/HeaderUIProvider'
import type {
  SimulacroAMediasResumen,
  SimulacroAnswer,
  SimulacroConfig,
  SimulacroMode,
  SimulacroNota,
  SimulacroPhase,
  SimulacroQuestion,
  SimulacroResult,
  SimulacroSavedHighlights,
  SimulacroTirada,
  TiempoExamen,
} from '@/lib/simulacro/types'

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
/** Cuánto se guarda un simulacro a medias (lo decide el servidor; aquí, para decirlo al momento). */
const DIAS_GUARDADO = 7
/** Un hueco mayor entre dos avisos del temporizador es que el equipo estuvo suspendido: se pregunta la hora. */
const HUECO_SUSPENSION_MS = 5000

/** Espera lo que falte para completar `min` desde `startedAt`. */
function waitRemaining(startedAt: number, min: number): Promise<void> {
  const left = min - (Date.now() - startedAt)
  return left > 0 ? new Promise((resolve) => setTimeout(resolve, left)) : Promise.resolve()
}

/** Lee (y borra) lo que dejó otra pantalla en sessionStorage. */
function recogerDeSesion(clave: string): string | null {
  try {
    const raw = sessionStorage.getItem(clave)
    if (raw) sessionStorage.removeItem(clave)
    return raw
  } catch {
    return null
  }
}

/** La tanda que dejó preparada el popup de Studio. Devuelve null si no hay,
 *  está corrupta o es vieja (más de 2 min: el popup se abrió y se olvidó). */
function readSmartPayload(): { sessionId: string; count: number; mode: SimulacroMode } | null {
  const raw = recogerDeSesion(SMART_SIM_STORAGE_KEY)
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as { sessionId?: unknown; count?: unknown; mode?: unknown; ts?: unknown }
    if (typeof p.sessionId !== 'string') return null
    if (typeof p.ts === 'number' && Date.now() - p.ts > 120_000) return null
    return {
      sessionId: p.sessionId,
      count: typeof p.count === 'number' ? p.count : 30,
      mode: p.mode === 'immediate' ? 'immediate' : 'deferred',
    }
  } catch {
    return null
  }
}

/** Qué se va a empezar: lo del creador o, con `prepared`, la tirada de «a tu medida». */
type Arranque = { config: SimulacroConfig; prepared?: string }

/** Palabras subrayadas, por índice de pregunta. */
type Subrayado = Record<number, ReadonlySet<number>>

/** Subrayado por índice de pregunta → por id, como se guarda (y como lo lee el historial). */
function subrayadoParaGuardar(h: Subrayado, questions: SimulacroQuestion[]): SimulacroSavedHighlights {
  const out: SimulacroSavedHighlights = {}
  for (const [i, set] of Object.entries(h)) {
    const q = questions[Number(i)]
    if (q && set.size > 0) out[String(q.id)] = { w: countWords(q.statement), r: setToRanges(set) }
  }
  return out
}

/** Y la vuelta. Si el enunciado ha cambiado desde entonces, ese subrayado se descarta. */
function subrayadoGuardado(saved: SimulacroSavedHighlights, questions: SimulacroQuestion[]): Subrayado {
  const out: Subrayado = {}
  questions.forEach((q, i) => {
    const entry = saved[String(q.id)]
    if (entry && entry.w === countWords(q.statement)) out[i] = rangesToSet(entry.r)
  })
  return out
}

export default function SimulacroPage() {
  const router = useRouter()
  const { setBackAction, setHidden } = useHeaderUI()
  const { user } = useAuthContext()
  const userId = user?.id ?? null
  const [phase, setPhase] = useState<SimulacroPhase>('builder')
  const { refresh: refreshProgress, permitirCelebracion } = useProgressContext()
  // Aviso al salir (botón "Salir", atrás del navegador, enlaces): no se pierde
  // nada, pero que se sepa que se queda guardado y hasta cuándo. Recargar o
  // cerrar la pestaña no pregunta: al volver se ofrece continuar.
  const [showExitModal, setShowExitModal] = useState(false)
  const exitResolverRef = useRef<((confirmed: boolean) => void) | null>(null)
  const [mode, setMode] = useState<SimulacroConfig['mode']>('immediate')
  // Asignatura visible en el runner (elegido en el creador; oculta por defecto).
  const [showSubject, setShowSubject] = useState(false)
  // Año y nº de pregunta del MIR original (también desde el creador; ocultos por defecto).
  const [showOrigin, setShowOrigin] = useState(false)
  const [questions, setQuestions] = useState<SimulacroQuestion[]>([])
  const [answers, setAnswers] = useState<SimulacroAnswer[]>([])
  // Correcciones alineadas por índice de pregunta (null hasta que llegan).
  const [results, setResults] = useState<(SimulacroResult | null)[]>([])
  // Subrayado del enunciado, por índice de pregunta. Se guarda con el borrador
  // y, si el simulacro entra al historial, se queda con él.
  const [highlights, setHighlights] = useState<Subrayado>({})
  // Preguntas marcadas "para revisar" durante el test (por índice).
  const [flagged, setFlagged] = useState<ReadonlySet<number>>(() => new Set())
  const [generating, setGenerating] = useState(false)
  const [generationError, setGenerationError] = useState<string | null>(null)
  // Config del simulacro que se está generando, para que el pase pueda contar
  // qué se está preparando (nº de preguntas y modo).
  const [pendingConfig, setPendingConfig] = useState<SimulacroConfig | null>(null)
  const [finishing, setFinishing] = useState(false)
  // true si esta sesión salió del "Simulacro a tu medida" (popup de Studio).
  const [wasSmart, setWasSmart] = useState(false)
  // Modo examen: su cuenta atrás (null si es un simulacro normal) y si ya ha llegado a cero.
  const [relojExamen, setRelojExamen] = useState<RelojExamen | null>(null)
  const [sinTiempo, setSinTiempo] = useState(false)
  const relojExamenRef = useRef<RelojExamen | null>(null)
  // Netas, nota y tipo, cuando el servidor lo ha corregido.
  const [nota, setNota] = useState<SimulacroNota | null>(null)

  /* ─── Guardado ─────────────────────────────────────────────────────────── */
  // Lo que se va guardando del simulacro en marcha (dispositivo al momento,
  // servidor por lotes). Lleva su identificador y su turno.
  const guardadoRef = useRef<GuardadoSimulacro | null>(null)
  const [estadoGuardado, setEstadoGuardado] = useState<EstadoGuardado>('al-dia')
  // Por dónde entra el runner, y su `key`: al continuar se monta de nuevo.
  const [entrada, setEntrada] = useState<{ clave: string; start: SimulacroRunnerStart }>({
    clave: '',
    start: { index: 0, times: [], elapsed: 0 },
  })
  // Cómo va el cierre en el servidor. Hasta 'hecho' no hay corrección completa.
  const [cierre, setCierre] = useState<'hecho' | 'enviando' | 'pendiente' | 'perdido'>('hecho')
  // El simulacro que hay a medias (el aviso del creador).
  const aMedias = useSimulacroAMedias(userId)
  const [continuando, setContinuando] = useState(false)
  // Viniendo de «Continuar» en Studio: el creador se tapa mientras se abre.
  const [tapado, setTapado] = useState(false)
  // Se quiso empezar otro teniendo uno a medias.
  const [conflicto, setConflicto] = useState<{ arranque: Arranque; active: SimulacroAMediasResumen } | null>(null)

  // Copia siempre actualizada de answers para leerla de forma síncrona
  // (p. ej. finalizar justo después de marcar la última en blanco).
  const answersRef = useRef<SimulacroAnswer[]>([])
  // Lo mismo para lo que leen los envíos, que contestan cuando contestan.
  const questionsRef = useRef<SimulacroQuestion[]>([])
  const userIdRef = useRef(userId)
  const phaseRef = useRef<SimulacroPhase>('builder')
  useLayoutEffect(() => {
    questionsRef.current = questions
    userIdRef.current = userId
    phaseRef.current = phase
  })

  const updateAnswers = (
    updater: (prev: SimulacroAnswer[]) => SimulacroAnswer[],
  ) => {
    setAnswers((prev) => {
      const next = updater(prev)
      answersRef.current = next
      return next
    })
  }

  // Segundos acumulados por pregunta (índice → s), que publica el runner. Son
  // la fuente del tiempo que se manda al servidor: incluye las visitas
  // repetidas y las preguntas sin responder, que la respuesta sola no recoge.
  const timesRef = useRef<number[]>([])
  // Reloj de la sesión: lo que llevaba y desde cuándo corre. Cerrado no cuenta.
  const relojRef = useRef<{ base: number; desde: number | null }>({ base: 0, desde: null })
  const reloj = useCallback(() => {
    const { base, desde } = relojRef.current
    return Math.round(base + (desde == null ? 0 : (Date.now() - desde) / 1000))
  }, [])
  const pararReloj = () => {
    relojRef.current = { base: reloj(), desde: null }
  }

  // Deja el simulacro listo: recién empezado o, con `partida`, por donde iba.
  const abrirSesion = (tirada: SimulacroTirada, partida?: PuntoDePartida) => {
    const qs = tirada.questions
    const indiceDe = new Map(qs.map((q, i) => [q.id, i]))
    setQuestions(qs)
    updateAnswers(() => qs.map((q) => partida?.respuestas.get(q.id) ?? { selectedIndex: null }))
    setResults(qs.map((q) => partida?.resultados.get(q.id) ?? null))
    setHighlights(partida ? subrayadoGuardado(partida.highlights, qs) : {})
    setFlagged(new Set((partida?.flagged ?? []).map((id) => indiceDe.get(id)).filter((i) => i != null)))
    setMode(tirada.mode)
    setShowSubject(tirada.showSubject)
    setShowOrigin(tirada.showOrigin)
    setWasSmart(tirada.source === 'smart')
    setCierre('hecho')
    setEstadoGuardado('al-dia')
    setNota(null)
    setSinTiempo(false)
    relojExamenRef.current = tirada.remainingSeconds == null ? null : new RelojExamen(tirada.remainingSeconds)
    setRelojExamen(relojExamenRef.current)

    const times = qs.map((q) => partida?.respuestas.get(q.id)?.timeSpent ?? 0)
    const elapsed = partida?.elapsedSeconds ?? 0
    timesRef.current = [...times]
    relojRef.current = { base: elapsed, desde: null }
    setEntrada({
      clave: `${tirada.sessionId}:${tirada.turn}`,
      start: { index: partida?.position ?? 0, times, elapsed },
    })
    guardadoRef.current?.parar()
    guardadoRef.current = new GuardadoSimulacro({
      userId: userIdRef.current ?? 'sin-cuenta',
      sessionId: tirada.sessionId,
      turn: tirada.turn,
      reloj,
      enviar: async (lote) => ponerEnHora(await saveSimulacro(lote)),
      enviarAlSalir: saveSimulacroOnLeave,
      alCambiar: setEstadoGuardado,
      almacen: localStorage,
      inicio: partida,
    })
  }

  // Cada respuesta del servidor dice cuánto queda.
  const ponerEnHora = ({ remainingSeconds }: TiempoExamen) => {
    if (remainingSeconds != null) relojExamenRef.current?.poner(remainingSeconds)
  }

  const handleTime = (questionIndex: number, seconds: number) => {
    timesRef.current[questionIndex] = seconds
    const q = questions[questionIndex]
    if (q) guardadoRef.current?.tiempo(q.id, seconds)
  }

  const handleToggleFlag = (questionIndex: number) => {
    const next = new Set(flagged)
    if (!next.delete(questionIndex)) next.add(questionIndex)
    setFlagged(next)
    guardadoRef.current?.marcas([...next].map((i) => questions[i]?.id).filter((id) => id != null))
  }

  const handleHighlightChange = (questionIndex: number, next: Set<number>) => {
    const copy = { ...highlights }
    if (next.size > 0) copy[questionIndex] = next
    else delete copy[questionIndex]
    setHighlights(copy)
    guardadoRef.current?.subrayado(subrayadoParaGuardar(copy, questions))
  }

  // Cambia la respuesta de una pregunta en la pantalla y en el guardado.
  const apuntarRespuesta = (questionIndex: number, respuesta: SimulacroAnswer) => {
    updateAnswers((prev) => {
      const next = [...prev]
      next[questionIndex] = respuesta
      return next
    })
    const q = questions[questionIndex]
    if (q) guardadoRef.current?.responder(q.id, respuesta)
  }

  // Apunta la opción elegida. NO corrige, ni siquiera en modo inmediato: eso
  // lo hace handleCheck cuando el usuario pulsa "Comprobar". Así se puede
  // cambiar de idea antes de comprometerse, como en la app. Elegir una opción
  // quita el blanco, si lo había.
  const handleSelect = (
    questionIndex: number,
    optionIndex: number,
    timeSpent?: number,
  ) => apuntarRespuesta(questionIndex, { selectedIndex: optionIndex, timeSpent })

  // Dejar la pregunta en blanco (no puntúa ni penaliza, pero se registra).
  // Como al elegir, se apunta y ya: la corrección espera a "Comprobar".
  const handleBlank = (questionIndex: number, timeSpent?: number) =>
    apuntarRespuesta(questionIndex, { selectedIndex: null, blank: true, timeSpent })

  // Corrección inmediata de UNA pregunta en el servidor, al pulsar
  // "Comprobar". Rechaza si falla, para que el runner ofrezca reintentar.
  const handleCheck = async (questionIndex: number, timeSpent?: number) => {
    if (mode !== 'immediate' || results[questionIndex] != null) return
    const question = questions[questionIndex]
    const answer = answersRef.current[questionIndex]
    const guardado = guardadoRef.current
    if (!question || !answer || !guardado) return
    // El tiempo cuenta hasta que se comprueba, no hasta que se elige: es lo
    // que de verdad ha tardado en decidirse (igual que en la app).
    const spent = timeSpent ?? timesRef.current[questionIndex] ?? answer.timeSpent
    let result: SimulacroResult | undefined
    try {
      const res = await checkSimulacroAnswers(
        [{ questionId: question.id, selectedIndex: answer.selectedIndex, timeSpent: spent }],
        guardado.sessionId,
        guardado.turn,
      )
      result = res[0]
    } catch (err: unknown) {
      const codigo = codigoDe(err)
      if (codigo === 'stale_turn') setEstadoGuardado('otro-sitio')
      else if (codigo === 'closed' || codigo === 'not_found') setEstadoGuardado('cerrado')
      throw err
    }
    if (!result) throw new Error('Sin corrección')
    const corregida = result
    guardado.corregida(question.id)
    setResults((prev) => {
      const next = [...prev]
      next[questionIndex] = corregida
      return next
    })
    // Vale lo que consta en el servidor (si ya estaba corregida, aquella).
    updateAnswers((prev) => {
      const next = [...prev]
      next[questionIndex] = { ...respuestaDeResultado(corregida), timeSpent: spent }
      return next
    })
  }

  /* ─── Terminar ─────────────────────────────────────────────────────────── */

  // Cierra el simulacro en el servidor: manda lo que falte y recibe la
  // corrección entera. Si no contesta, no pasa nada: las respuestas están
  // apuntadas en el dispositivo y se reintenta (ver el efecto de abajo). Es lo
  // que guarda el historial y da el bono, todo o nada, y se puede repetir.
  const cerrandoRef = useRef(false)
  const cerrarEnServidor = async () => {
    const guardado = guardadoRef.current
    if (!guardado || cerrandoRef.current) return
    cerrandoRef.current = true
    setCierre('enviando')
    try {
      const fin = await finishSimulacro(guardado.terminar())
      const corregidas = fin.results
      const porId = new Map(corregidas.map((r) => [r.questionId, r]))
      setResults((prev) => prev.map((r, i) => porId.get(questionsRef.current[i]?.id) ?? r))
      updateAnswers((prev) =>
        prev.map((a, i) => {
          const r = porId.get(questionsRef.current[i]?.id)
          return r ? respuestaDeResultado(r) : a
        }),
      )
      guardado.cerrar()
      setNota({ netas: fin.netas ?? null, nota: fin.nota ?? null, kind: fin.kind ?? 'normal', full: fin.saved, timeUp: fin.timeUp })
      if (fin.timeUp) marcarExamenVisto(guardado.sessionId)
      setCierre('hecho')
      // La rejilla corregida ES el final de la actividad: ya se puede celebrar
      // sin interrumpir a nadie. El progreso se recarga ahora y no antes porque
      // el bono de simulacro completado (+80 XP) lo concede este cierre.
      refreshProgress()
      permitirCelebracion()
    } catch (err: unknown) {
      const codigo = codigoDe(err)
      if (codigo === 'stale_turn') setEstadoGuardado('otro-sitio')
      if (codigo === 'closed' || codigo === 'not_found') {
        guardado.cerrar()
        setCierre('perdido')
      } else {
        setCierre('pendiente')
      }
    } finally {
      cerrandoRef.current = false
    }
  }
  // Los temporizadores y los eventos llegan a la versión actual por aquí.
  const cerrarEnServidorRef = useRef(cerrarEnServidor)
  useLayoutEffect(() => {
    cerrarEnServidorRef.current = cerrarEnServidor
  })

  // Reintenta el cierre hasta que el servidor conteste: cada vez más espaciado,
  // y en el acto cuando vuelve la conexión.
  const intentosCierreRef = useRef(0)
  useEffect(() => {
    if (cierre === 'hecho') intentosCierreRef.current = 0
    if (phase !== 'results' || cierre !== 'pendiente' || estadoGuardado === 'otro-sitio') return
    const reintentar = () => void cerrarEnServidorRef.current()
    const t = setTimeout(reintentar, esperaReintento(intentosCierreRef.current++))
    window.addEventListener('online', reintentar)
    return () => {
      clearTimeout(t)
      window.removeEventListener('online', reintentar)
    }
  }, [phase, cierre, estadoGuardado])

  const handleFinish = async () => {
    pararReloj()
    setFinishing(true)
    await cerrarEnServidor()
    setFinishing(false)
    // Con corrección o sin ella: si no ha llegado, la rejilla sale «pendiente».
    setPhase('results')
  }
  const handleFinishRef = useRef(handleFinish)
  useLayoutEffect(() => {
    handleFinishRef.current = handleFinish
  })

  /* ─── Modo examen: la cuenta atrás ─────────────────────────────────────── */

  // Vigila que no se pase la hora. Al volver a la pestaña o tras una suspensión
  // del equipo pregunta al servidor cuánto queda: el reloj de aquí ha podido
  // quedarse parado.
  useEffect(() => {
    if (phase !== 'running' || !relojExamen) return
    let ultimo = Date.now()
    const preguntarHora = async () => {
      const guardado = guardadoRef.current
      if (!guardado || document.visibilityState === 'hidden') return
      try {
        const r = await saveSimulacro({ sessionId: guardado.sessionId, turn: guardado.turn, answers: [] })
        if (r.remainingSeconds != null) relojExamen.poner(r.remainingSeconds)
      } catch (err: unknown) {
        const codigo = codigoDe(err)
        if (codigo === 'stale_turn') setEstadoGuardado('otro-sitio')
        else if (codigo === 'closed' || codigo === 'not_found') setEstadoGuardado('cerrado')
      }
    }
    const id = window.setInterval(() => {
      const ahora = Date.now()
      if (Math.abs(ahora - ultimo) > HUECO_SUSPENSION_MS) void preguntarHora()
      ultimo = ahora
      if (relojExamen.restantes() > 0) return
      window.clearInterval(id)
      setSinTiempo(true)
      void handleFinishRef.current()
    }, 500)
    const alVolver = () => {
      ultimo = Date.now()
      void preguntarHora()
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [phase, relojExamen])

  // Al guardar, el servidor dice que ese examen ya está cerrado: se acabó el
  // tiempo y lo ha corregido él. Se va a los resultados, que los da /finish.
  useEffect(() => {
    if (phase !== 'running' || !relojExamen || estadoGuardado !== 'cerrado') return
    void handleFinishRef.current()
  }, [phase, relojExamen, estadoGuardado])

  /* ─── Salir ────────────────────────────────────────────────────────────── */

  const handleRestart = () => {
    setQuestions([])
    updateAnswers(() => [])
    setResults([])
    setHighlights({})
    setFlagged(new Set())
    setGenerationError(null)
    setPendingConfig(null)
    setWasSmart(false)
    setCierre('hecho')
    setEstadoGuardado('al-dia')
    setNota(null)
    setSinTiempo(false)
    relojExamenRef.current = null
    setRelojExamen(null)
    setPhase('builder')
  }

  // El simulacro de esta pantalla, como lo contaría el servidor: para enseñar el
  // aviso al momento, también sin conexión.
  const avisarDeEste = (guardado: GuardadoSimulacro) => {
    const ahora = new Date()
    aMedias.poner({
      sessionId: guardado.sessionId,
      source: wasSmart ? 'smart' : 'builder',
      mode,
      turn: guardado.turn,
      total: questions.length,
      answered: answersRef.current.filter((a, i) => a.selectedIndex != null || a.blank === true || results[i] != null).length,
      elapsedSeconds: reloj(),
      updatedAt: ahora.toISOString(),
      expiresAt: new Date(ahora.getTime() + DIAS_GUARDADO * 24 * 3600 * 1000).toISOString(),
      ...(relojExamen ? { exam: true, remainingSeconds: relojExamen.restantes() } : {}),
    })
  }

  // Salir sin terminar: se queda guardado para continuarlo. El envío sigue solo
  // por detrás; si falla, lo apuntado en el dispositivo sale al volver.
  const salirGuardando = () => {
    const guardado = guardadoRef.current
    pararReloj()
    if (guardado) {
      void guardado.vaciar()
      avisarDeEste(guardado)
    }
    handleRestart()
  }
  // Los manejadores de salida se registran una vez por fase y verían un estado
  // viejo: se llega a la versión actual a través de esta referencia.
  const salirGuardandoRef = useRef(salirGuardando)
  useEffect(() => {
    salirGuardandoRef.current = salirGuardando
  })

  // "Crear otro simulacro" en la pantalla de resultados. El "Simulacro a tu
  // medida" no tiene creador en esta página: se vuelve a Studio, donde está su
  // tarjeta. El resto de caminos (Salir, atrás, enlaces) usan salirGuardando y
  // caen en el creador normal, donde sale el aviso para continuarlo.
  const handleResultsRestart = () => {
    if (wasSmart) {
      router.push('/studio')
      return
    }
    // Se va sin que haya llegado a corregirse: que el creador se lo recuerde.
    if (guardadoRef.current && (cierre === 'pendiente' || cierre === 'enviando')) avisarDeEste(guardadoRef.current)
    handleRestart()
  }

  // Al esconder la pestaña o cerrarla, lo que falte por mandar sale en el acto
  // (es cuando se coge el otro dispositivo). Al volver la red, también.
  useEffect(() => {
    if (phase !== 'running') return
    const alEsconder = () => {
      if (document.visibilityState === 'hidden') guardadoRef.current?.alSalir()
    }
    const alCerrar = () => guardadoRef.current?.alSalir()
    const alVolverLaRed = () => void guardadoRef.current?.vaciar()
    document.addEventListener('visibilitychange', alEsconder)
    window.addEventListener('pagehide', alCerrar)
    window.addEventListener('online', alVolverLaRed)
    return () => {
      document.removeEventListener('visibilitychange', alEsconder)
      window.removeEventListener('pagehide', alCerrar)
      window.removeEventListener('online', alVolverLaRed)
    }
  }, [phase])
  // Y al irse a otra pantalla de la web.
  useEffect(
    () => () => {
      guardadoRef.current?.alSalir()
      guardadoRef.current?.parar()
    },
    [],
  )

  /* ─── Empezar ──────────────────────────────────────────────────────────────
     Entrada nueva: la hoja del MIR. Con el ajuste «Animaciones nuevas de
     Studio» encendido, el pase de siempre (SimulacroTransition) se cambia por la
     entrada de la app: la hoja de respuestas que se rellena y luego se convierte
     en la primera pregunta (MorphHoja). El simulacro se monta detrás de la hoja
     en cuanto llegan las preguntas, para que esté listo cuando la hoja se alce. */
  const [entradaNueva, setEntradaNueva] = useState(false)
  const [entradaLista, setEntradaLista] = useState(false)
  const [morph, setMorph] = useState<SalidaHoja | null>(null)
  // Cada generación lleva su número: si se cancela, lo que llegue después se tira.
  const peticionRef = useRef(0)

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

  // Empieza un simulacro. Con otro a medias no lo pisa: pregunta (ver el diálogo
  // de `conflicto`), salvo que ya se haya dicho que se descarta (`replace`).
  const arrancar = async (arranque: Arranque, replace = false) => {
    const { config, prepared } = arranque
    const conHoja = animacionesNuevasActivas()
    const id = ++peticionRef.current
    setConflicto(null)
    setGenerationError(null)
    setPendingConfig(config)
    setEntradaNueva(conHoja)
    setEntradaLista(false)
    setGenerating(true)
    const startedAt = Date.now()
    // Quita el pase sin haber llegado a empezar. false = ya se había cancelado.
    const retirar = async () => {
      if (conHoja) await waitRemaining(startedAt, ENTRADA_SIN_DESTELLO_MS)
      if (id !== peticionRef.current) return false
      setGenerating(false)
      setEntradaNueva(false)
      return true
    }
    try {
      const comun = { mode: config.mode, showSubject: config.showSubject, showOrigin: config.showOrigin, replace }
      const tirada = await startSimulacro(
        config.exam
          ? { exam: true, replace }
          : prepared
          ? { ...comun, prepared }
          : { ...comun, subjectIds: config.subjectIds, topicIds: config.topicIds, count: config.count, weights: config.weights },
      )
      if (id !== peticionRef.current) {
        // Se canceló mientras se creaba: que no quede como «a medias».
        if (tirada) discardSimulacro(tirada.sessionId).catch(() => {})
        return
      }
      if (!tirada) {
        if (await retirar()) {
          setGenerationError('No se encontraron preguntas con esa selección. Prueba con otras asignaturas o temas.')
        }
        return
      }
      abrirSesion(tirada)
      aMedias.poner(null)
      if (conHoja) {
        await montarDetrasDeLaHoja(id, startedAt)
        return
      }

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
      if (!(await retirar())) return
      if (err instanceof SimulacroApiError && err.code === 'active_exists' && err.active) {
        aMedias.poner(err.active)
        setConflicto({ arranque, active: err.active })
        return
      }
      setGenerationError(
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

  /* ─── Continuar ────────────────────────────────────────────────────────── */

  // Continúa el que está a medias, empezado aquí o en otro dispositivo. Si aquí
  // ya se había pulsado «Finalizar», va directo a los resultados y lo cierra.
  const continuandoRef = useRef(false)
  const continuar = async (sessionId: string) => {
    if (continuandoRef.current) return
    continuandoRef.current = true
    setContinuando(true)
    setConflicto(null)
    setGenerationError(null)
    try {
      const tirada = await resumeSimulacro(sessionId)
      const usuario = userIdRef.current
      const partida = juntar(tirada, usuario ? leerBorradorLocal(localStorage, usuario) : null)
      abrirSesion(tirada, partida)
      aMedias.poner(null)
      setPhase(partida.terminando ? 'results' : 'running')
      // Desde el aviso de «otro sitio» la fase no cambia: el reloj se pone en
      // marcha aquí (si no, lo hace el efecto de la fase).
      if (phaseRef.current === 'running') relojRef.current = { ...relojRef.current, desde: Date.now() }
      window.scrollTo({ top: 0, behavior: 'auto' })
      if (partida.terminando) void cerrarEnServidor()
    } catch (err: unknown) {
      const codigo = codigoDe(err)
      if (codigo === 'closed' || codigo === 'not_found') {
        if (userIdRef.current) borrarBorradorLocal(localStorage, userIdRef.current, sessionId)
        aMedias.poner(null)
        // Si se estaba haciendo aquí (aviso de «otro sitio»), ya no hay a qué volver.
        if (phaseRef.current !== 'builder') handleRestart()
        setGenerationError('Ese simulacro ya no está a medias: se terminó o se descartó en otro sitio.')
        // Si era un examen sin tiempo, el servidor acaba de corregirlo: que salga su aviso.
        aMedias.recargar()
      } else if (phaseRef.current === 'builder') {
        setGenerationError('No se pudo abrir tu simulacro a medias. Comprueba la conexión e inténtalo otra vez.')
      }
    } finally {
      continuandoRef.current = false
      setContinuando(false)
      setTapado(false)
    }
  }

  // Lo que dejó otra pantalla, una sola vez al montar: la tanda del popup de
  // Studio o el «Continuar» de su aviso. Las claves se borran al leerlas, así que
  // el segundo pase de StrictMode en desarrollo las encuentra vacías y no hace
  // nada. Sin setTimeout a propósito: si el arranque fuese diferido, el cleanup
  // del primer pase de StrictMode lo cancelaría y la tanda se perdería. Antes de
  // pintar, para que no se vea el creador un instante.
  const porContinuarRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    const id = recogerDeSesion(CONTINUAR_STORAGE_KEY)
    if (id) {
      porContinuarRef.current = id
      setTapado(true)
      return
    }
    const payload = readSmartPayload()
    if (!payload) return
    void arrancar({
      config: { subjectIds: [], topicIds: [], count: payload.count, mode: payload.mode },
      prepared: payload.sessionId,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // «Continuar» desde Studio, en cuanto se sabe quién es: lo apuntado en el
  // dispositivo va por usuario.
  useEffect(() => {
    const id = porContinuarRef.current
    if (!id || !userId) return
    porContinuarRef.current = null
    void continuar(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  // Al volver a entrar con uno ya finalizado y sin corregir, se corrige solo. Solo
  // al entrar: si se sale de los resultados a propósito, queda el aviso.
  const autocierreRef = useRef(true)
  const { resumen: resumenAMedias, terminado: terminadoAMedias } = aMedias
  useEffect(() => {
    if (phase !== 'builder') autocierreRef.current = false
    if (!autocierreRef.current || !terminadoAMedias || !resumenAMedias) return
    autocierreRef.current = false
    void continuar(resumenAMedias.sessionId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, terminadoAMedias, resumenAMedias])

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

  const handleExitClick = async () => {
    if (await askToLeave()) salirGuardandoRef.current()
  }

  // Respondiendo, la cabecera global sobra: el runner trae su propia barra.
  useEffect(() => {
    setHidden(phase === 'running')
    // El reloj corre solo mientras se responde.
    if (phase === 'running') relojRef.current = { ...relojRef.current, desde: Date.now() }
    return () => setHidden(false)
  }, [phase, setHidden])

  // Flecha de "volver" en la cabecera global (mismo mecanismo que GramSwipe).
  // Se retira durante 'running': el runner ya tiene su propia barra de
  // progreso y su "Salir" con confirmación, así que un segundo botón de
  // retroceso en la cabecera sería redundante.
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

  // Botón "atrás" del navegador: se empuja un estado centinela al entrar en
  // la fase "running"; el primer "atrás" lo consume y dispara la
  // confirmación en vez de abandonar la página directamente.
  useEffect(() => {
    if (phase !== 'running') return
    window.history.pushState({ simulacroGuard: true }, '')
    const onPopState = () => {
      askToLeave().then((confirmed) => {
        if (confirmed) {
          salirGuardandoRef.current()
          window.history.back()
        } else {
          window.history.pushState({ simulacroGuard: true }, '')
        }
      })
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
     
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
          salirGuardandoRef.current()
          router.push(url.pathname + url.search + url.hash)
        }
      })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
     
  }, [phase, router])

  const quedaExamen = useMemo(() => (relojExamen ? () => relojExamen.restantes() : undefined), [relojExamen])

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
            se solapen dos pantallas completas a la vez. Se sube arriba justo
            entre una y otra: si no, al finalizar con la página bajada los
            resultados salían a media altura, con el título tapado. */}
        <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo({ top: 0, behavior: 'instant' })}>
          {phase === 'builder' ? (
            <motion.div
              key="builder"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12, filter: 'blur(4px)' }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <SimulacroAMedias
                resumen={aMedias.resumen}
                terminado={aMedias.terminado}
                ocupado={continuando || aMedias.descartando}
                error={aMedias.error}
                onContinuar={() => aMedias.resumen && void continuar(aMedias.resumen.sessionId)}
                onDescartar={() => {
                  guardadoRef.current?.parar()
                  void aMedias.descartar()
                }}
                sinTiempo={aMedias.sinTiempo}
                onCerrarSinTiempo={aMedias.cerrarSinTiempo}
                onSinTiempo={aMedias.recargar}
                className="mx-auto mb-6 w-full max-w-6xl"
              />
              <SimulacroBuilder
                onSubmit={(config) => void arrancar({ config })}
                onExam={() =>
                  void arrancar({ config: { subjectIds: [], topicIds: [], count: 210, mode: 'deferred', exam: true } })
                }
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
                key={entrada.clave}
                start={entrada.start}
                onIndexChange={(i) => guardadoRef.current?.posicion(i)}
                offline={estadoGuardado === 'sin-conexion'}
                remaining={quedaExamen}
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
                summary={nota ?? undefined}
                closing={
                  cierre === 'hecho'
                    ? undefined
                    : {
                        exam: relojExamen != null,
                        state: cierre === 'enviando' ? 'sending' : cierre === 'perdido' ? 'lost' : 'waiting',
                        onRetry: () => void cerrarEnServidor(),
                      }
                }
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
          titulo={pendingConfig.exam ? 'Preparando tu examen' : 'Preparando tu simulacro'}
          detalle={`${pendingConfig.count} ${pendingConfig.count === 1 ? 'pregunta' : 'preguntas'}${
            pendingConfig.subjectIds.length > 1 ? ` de ${pendingConfig.subjectIds.length} asignaturas` : ''
          }`}
          alTerminar={terminarEntrada}
          alCancelar={cancelarEntrada}
        />
      ) : null}

      {tapado && phase === 'builder' ? (
        <div
          role="status"
          className="fixed inset-0 z-40 flex items-center justify-center gap-3 bg-[#FAF7F4] text-sm font-bold text-[#7D8A96]"
        >
          <span className="material-symbols-outlined animate-spin text-[#E8A598]">progress_activity</span>
          Abriendo tu simulacro…
        </div>
      ) : null}

      {showExitModal ? (
        <DialogoSimulacro
          icono="bookmark_added"
          colorIcono="#8BA888"
          titulo={relojExamen ? 'Salir del examen' : 'Salir del simulacro'}
          onFuera={() => resolveExit(false)}
          acciones={[
            { texto: 'Quedarme', onClick: () => resolveExit(false) },
            { texto: 'Salir', onClick: () => resolveExit(true), tono: 'principal' },
          ]}
        >
          {relojExamen ? (
            <>
              El reloj no se para: quedan {formatoQueda(relojExamen.restantes())}, hasta las {horaDeFin(relojExamen.restantes())}.
              Puedes volver antes, aquí o en otro dispositivo. Si no, se corregirá con lo que lleves contestado.
            </>
          ) : (
            <>
              Se queda guardado por donde vas. Tienes {DIAS_GUARDADO} días para continuarlo, aquí o en otro dispositivo.
            </>
          )}
        </DialogoSimulacro>
      ) : null}

      {conflicto ? (
        <DialogoSimulacro
          icono="pending_actions"
          colorIcono="#C9A24A"
          titulo={conflicto.active.exam ? 'Tienes un examen en marcha' : 'Tienes un simulacro a medias'}
          onFuera={() => setConflicto(null)}
          acciones={[
            { texto: 'Descartar y empezar', onClick: () => void arrancar(conflicto.arranque, true), ocupada: continuando },
            {
              texto: 'Continuar el que tengo',
              onClick: () => void continuar(conflicto.active.sessionId),
              tono: 'principal',
              ocupada: continuando,
            },
          ]}
        >
          Llevas {conflicto.active.answered} de {conflicto.active.total}. Si empiezas otro, ese se descarta: lo que
          respondiste cuenta en tus estadísticas, pero no podrás continuarlo ni entrará en el historial.
        </DialogoSimulacro>
      ) : null}

      {phase !== 'builder' && estadoGuardado === 'otro-sitio' ? (
        <DialogoSimulacro
          icono="devices"
          colorIcono="#C9A24A"
          titulo="Has seguido este simulacro en otro sitio"
          acciones={[
            { texto: 'Salir', onClick: handleRestart },
            {
              texto: continuando ? 'Abriendo…' : 'Seguir aquí',
              onClick: () => {
                if (guardadoRef.current) void continuar(guardadoRef.current.sessionId)
              },
              tono: 'principal',
              ocupada: continuando,
            },
          ]}
        >
          Lo que respondas aquí ya no se guarda. Si sigues aquí, se recupera todo lo que llevas y se detiene allí.
        </DialogoSimulacro>
      ) : phase === 'running' && sinTiempo ? (
        <DialogoSimulacro icono="timer_off" colorIcono="#C9A24A" titulo="Se acabó el tiempo" acciones={[]}>
          Corrigiendo lo que has contestado…
        </DialogoSimulacro>
      ) : phase === 'running' && estadoGuardado === 'cerrado' && !relojExamen ? (
        <DialogoSimulacro
          icono="lock"
          colorIcono="#C9A24A"
          titulo="Este simulacro ya está cerrado"
          acciones={[{ texto: 'Volver al creador', onClick: handleRestart, tono: 'principal' }]}
        >
          Se terminó o se descartó en otro sitio. Si lo terminaste, está en tu historial.
        </DialogoSimulacro>
      ) : null}
    </div>
  )
}
