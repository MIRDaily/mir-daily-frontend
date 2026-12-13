'use client'

// Página de un grupo de flashcards: gestión de tarjetas (crear / editar /
// borrar) + modo estudio con repetición espaciada (SRS) y tarjetas 3D
// volteables. El estudio reutiliza el motor de sesiones de los mazos y NO
// cuenta para las estadísticas globales.

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabaseBrowser'
import DropdownMenu from '@/components/studio/DropdownMenu'
import FlashcardCreateModal from '@/components/studio/FlashcardCreateModal'
import CharCounter from '@/components/studio/CharCounter'
import { MAX_FLASHCARD_CHARS, resolveColor, resolveIcon } from '@/lib/flashcardTheme'
import {
  CardStackArt,
  GhostButton,
  Hero,
  SectionLabel,
  StatChip,
  StickerButton,
  tintedPaper,
} from '@/components/flashcards/ui'
import {
  answerFlashcard,
  deleteFlashcard,
  endFlashcardSession,
  fetchFlashcardLadder,
  fetchFlashcardPrefs,
  saveFlashcardPrefs,
  fetchFlashcards,
  logFlashcard,
  nextFlashcard,
  restoreFlashcards,
  startFlashcardSession,
  undoFlashcardReview,
  updateFlashcard,
  FLASHCARD_LEVELS,
  LEVEL_INFO,
  USAR_ANSWER,
  type Flashcard,
  type FlashcardLevel,
  type Grade,
  type NextFlashcardResult,
  type StudyFlashcard,
} from '@/lib/studioFlashcards'
import { NivelBadge } from '@/components/flashcards/ia/NivelBadge'
import { FuenteTarjeta } from '@/components/flashcards/ia/FuenteTarjeta'
import { leerNivelesURL } from '@/lib/flashcards/ia/tarjetas'
import { desbloqueados, hayEscalera, textoDesbloqueo, type Escalera } from '@/lib/flashcards/escalera'
import { EscaleraNiveles } from '@/components/flashcards/EscaleraNiveles'
import { AjustesSesionDialogo } from '@/components/flashcards/AjustesSesion'
import {
  AJUSTES_POR_DEFECTO,
  guardarAjustes,
  leerAjustesGuardados,
  paraEmpezar,
  type AjustesSesion,
} from '@/lib/flashcards/sesion'
import GradeButtons from '@/components/flashcards/GradeButtons'
import { POR_DEFECTO as BOTONES_POR_DEFECTO, repartoDe, teclaAGrado, type NumBotones } from '@/lib/flashcards/botones'
import { useHeaderUI } from '@/providers/HeaderUIProvider'
import { useToastDeshacer } from '@/hooks/useToastDeshacer'

type Mode = 'manage' | 'study'

export default function FlashcardDeckPage() {
  const params = useParams<{ deckId: string }>()
  const deckId = String(params?.deckId ?? '')

  const [token, setToken] = useState('')
  const [deckName, setDeckName] = useState('')
  const [deckColor, setDeckColor] = useState<string | null>(null)
  const [deckIcon, setDeckIcon] = useState<string | null>(null)
  const [cards, setCards] = useState<Flashcard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('manage')

  // Alta de tarjeta (modal)
  const [showCreate, setShowCreate] = useState(false)

  // Edición
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editFront, setEditFront] = useState('')
  const [editBack, setEditBack] = useState('')
  const [editLevel, setEditLevel] = useState<FlashcardLevel | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  // Estudio
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [current, setCurrent] = useState<StudyFlashcard | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [studied, setStudied] = useState(0)
  const [finishState, setFinishState] = useState<null | 'done' | 'limit' | 'expired'>(null)
  // Llegada con ?study=1 («Estudiar» desde la lista, «Empezar a estudiar» tras la IA): al cargar, los
  // ajustes de la sesión.
  const [autoStudy, setAutoStudy] = useState(false)
  // Llegada con ?hoy=1 (el aviso de Studio): al cargar, empieza «Lo de hoy» entero, sin pasar por los ajustes.
  const [autoHoy, setAutoHoy] = useState(false)
  // Borrar manda a la papelera (24 h) y ofrece deshacer, también estudiando.
  const { ofrecerDeshacer, toast } = useToastDeshacer()
  // Reparto de respuestas de la sesión, para el resumen del final.
  const [byGrade, setByGrade] = useState<Record<number, number>>({})
  const [undoStack, setUndoStack] = useState<{ card: StudyFlashcard; grade: Grade }[]>([])
  const [undoing, setUndoing] = useState(false)
  const [sessionLimit, setSessionLimit] = useState(0)
  // Ajustes de la sesión («Estudiar» → cuántas, qué tarjetas, temas, dificultad y escalera). Los últimos
  // de este grupo se recuerdan en el navegador; ?niveles= y ?tema= los cambian al llegar.
  const [ajustes, setAjustes] = useState<AjustesSesion>(AJUSTES_POR_DEFECTO)
  const [ajustesAbierto, setAjustesAbierto] = useState(false)
  // Escalera de dificultad: lo nuevo de un nivel sale cuando se domina lo de abajo de su tema. La
  // regla y los números son del servidor (fetchFlashcardLadder). Se activa o no en los ajustes.
  const [ladder, setLadder] = useState<Escalera | null>(null)
  // Foto de la escalera al empezar la sesión, para decir al final qué se ha desbloqueado.
  const ladderAntes = useRef<Escalera | null>(null)
  const [unlockedMsg, setUnlockedMsg] = useState('')
  // Cuándo se mostró la tarjeta actual: cronómetro de la respuesta y origen
  // desde el que se leen los intervalos previstos.
  const [shownAt, setShownAt] = useState(() => new Date())
  const shownAtRef = useRef(Date.now())
  // Botones al responder: semáforo (3) o Anki (4). Preferencia del usuario en el servidor; si no se puede
  // leer, el semáforo.
  const [botones, setBotones] = useState<NumBotones>(BOTONES_POR_DEFECTO)
  // Cupo de nuevas al día y las ya empezadas hoy (etapa B3): para «Lo de hoy». Se releen al acabar.
  const [nuevasDia, setNuevasDia] = useState(20)
  const [nuevasHoy, setNuevasHoy] = useState(0)

  const { setBackAction, setHidden } = useHeaderUI()

  // Mismo mecanismo que los mazos. En modo estudio se apaga: esta pantalla ya
  // tiene su propia salida, que cierra la sesión como toca — un "volver" de la
  // cabecera se la saltaría dejándola abierta.
  useEffect(() => {
    if (mode === 'study') {
      setBackAction(null)
      return () => setBackAction(null)
    }
    setBackAction({
      label: 'Estudio',
      href: '/studio',
      trail: [{ label: 'Mis flashcards', href: '/flashcards' }],
      current: deckName || undefined,
    })
    return () => setBackAction(null)
  }, [mode, deckName, setBackAction])

  // Respondiendo tarjetas la cabecera global sobra, como en el daily.
  useEffect(() => {
    setHidden(mode === 'study')
    return () => setHidden(false)
  }, [mode, setHidden])

  const load = useCallback(
    async (authToken: string) => {
      setLoading(true)
      setError(null)
      try {
        const { deck, cards: list } = await fetchFlashcards(authToken, deckId)
        setDeckName(deck.name || 'Grupo de flashcards')
        setDeckColor(deck.color ?? null)
        setDeckIcon(deck.icon ?? null)
        setCards(list)
        // La escalera no es imprescindible: si falla, el grupo se usa igual (sin el panel).
        if (list.some((c) => c.level)) {
          void fetchFlashcardLadder(authToken, deckId)
            .then(setLadder)
            .catch(() => setLadder(null))
        } else setLadder(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo cargar el grupo.')
      } finally {
        setLoading(false)
      }
    },
    [deckId],
  )

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const accessToken = session?.access_token ?? ''
      if (!mounted) return
      if (!accessToken) {
        setError('No hay sesión activa.')
        setLoading(false)
        return
      }
      setToken(accessToken)
      void fetchFlashcardPrefs(accessToken)
        .then((p) => {
          if (!mounted) return
          setBotones(p.botones)
          setNuevasDia(p.nuevasDia)
          setNuevasHoy(p.nuevasHoy)
        })
        .catch(() => {})
      await load(accessToken)
    })()
    return () => {
      mounted = false
    }
  }, [load])

  // ---- Gestión de tarjetas -------------------------------------------------

  const startEdit = (card: Flashcard) => {
    setEditingId(card.flashcardId)
    setEditFront(card.front)
    setEditBack(card.back)
    setEditLevel(card.level ?? null)
  }

  const editFrontOver = editFront.length > MAX_FLASHCARD_CHARS
  const editBackOver = editBack.length > MAX_FLASHCARD_CHARS

  const handleSaveEdit = async (card: Flashcard) => {
    if (savingEdit) return
    if (!editFront.trim() || !editBack.trim() || editFrontOver || editBackOver) return
    setSavingEdit(true)
    setError(null)
    try {
      const levelChanged = (card.level ?? null) !== editLevel
      await updateFlashcard(token, card.flashcardId, {
        front: editFront,
        back: editBack,
        ...(levelChanged ? { level: editLevel } : {}),
      })
      setCards((prev) =>
        prev.map((c) =>
          c.flashcardId === card.flashcardId
            ? { ...c, front: editFront.trim(), back: editBack.trim(), level: editLevel }
            : c,
        ),
      )
      setEditingId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la tarjeta.')
    } finally {
      setSavingEdit(false)
    }
  }

  /** Deshace un borrado y vuelve a pedir la lista, sin tapar la pantalla (puede estar estudiando). */
  const recuperar = async (itemId: number) => {
    await restoreFlashcards(token, [itemId])
    setCards((await fetchFlashcards(token, deckId)).cards)
    return 'Tarjeta recuperada'
  }

  const handleDelete = async (card: Flashcard) => {
    if (deletingId) return
    setDeletingId(card.itemId)
    setError(null)
    setCards((prev) => prev.filter((c) => c.itemId !== card.itemId))
    try {
      await deleteFlashcard(token, deckId, card.itemId)
      ofrecerDeshacer('Tarjeta enviada a la papelera (24 h)', () => recuperar(card.itemId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la tarjeta.')
      await load(token)
    } finally {
      setDeletingId(null)
    }
  }

  // ---- Estudio SRS ---------------------------------------------------------

  // Enseña lo que viene después: la tarjeta siguiente o el final de la sesión. Lo usan /next (al empezar y
  // en el modo de antes) y /answer, que ya trae la siguiente.
  const mostrarSiguiente = useCallback(
    (res: NextFlashcardResult, sid: string) => {
      if (res.kind === 'card') {
        setCurrent(res.card)
        setRevealed(false)
        // Momento en que llega la tarjeta: sirve para cronometrar la respuesta
        // y como origen para leer los intervalos, que el servidor calculó
        // justo al servirla.
        const ahora = new Date()
        shownAtRef.current = ahora.getTime()
        setShownAt(ahora)
      } else {
        setCurrent(null)
        setFinishState(res.kind)
        void endFlashcardSession(token, sid)
      }
    },
    [token],
  )

  const advance = useCallback(
    async (sid: string) => {
      setBusy(true)
      try {
        mostrarSiguiente(await nextFlashcard(token, deckId, sid), sid)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo cargar la siguiente tarjeta.')
      } finally {
        setBusy(false)
      }
    },
    [token, deckId, mostrarSiguiente],
  )

  const conNivel = cards.some((c) => c.level)

  // Cambiar de botones se nota al momento; se guarda en el servidor por detrás (y se avisa si falla).
  const cambiarBotones = useCallback(
    (n: NumBotones) => {
      setBotones(n)
      void saveFlashcardPrefs(token, { botones: n }).catch(() => setError('No se pudo guardar qué botones prefieres.'))
    },
    [token],
  )
  const cambiarNuevasDia = useCallback(
    (n: number) => {
      setNuevasDia(n)
      void saveFlashcardPrefs(token, { nuevasDia: n }).catch(() => setError('No se pudo guardar cuántas nuevas quieres al día.'))
    },
    [token],
  )
  // Tras una sesión, las nuevas empezadas hoy han cambiado.
  const recargarNuevasHoy = useCallback(() => {
    if (!token) return
    void fetchFlashcardPrefs(token)
      .then((p) => setNuevasHoy(p.nuevasHoy))
      .catch(() => {})
  }, [token])

  /** `recordar`: si estos ajustes pasan a ser los últimos del grupo (los del aviso de Studio, no). */
  const handleStartStudy = async (a: AjustesSesion = ajustes, { recordar = true } = {}) => {
    if (busy || cards.length === 0) return
    setAjustesAbierto(false)
    setAjustes(a)
    if (recordar) guardarAjustes(deckId, a)
    setBusy(true)
    setError(null)
    setStudied(0)
    setFinishState(null)
    setByGrade({})
    setUnlockedMsg('')
    // La pila de deshacer es de la sesión: el servidor solo deshace repasos de
    // la sesión en curso, así que arrastrarla sería prometer algo que no puede.
    setUndoStack([])
    try {
      // Con la escalera vieja el tope daba igual, porque una tarjeta acertada no
      // volvía en 3 días. Con FSRS y las repeticiones dentro de la sesión, un
      // tope real evita sesiones que no se acaban nunca.
      // Los ajustes van en la sesión y los aplica la cola (cuántas, temas, qué tarjetas, niveles, escalera).
      const { limit, opciones } = paraEmpezar(a, cards, conNivel, ladder, Math.max(0, nuevasDia - nuevasHoy))
      // Foto de antes (la de ahora mismo: puede haber cambiado desde que se cargó la página).
      ladderAntes.current = opciones.ladder ? await fetchFlashcardLadder(token, deckId).catch(() => null) : null
      const sid = await startFlashcardSession(token, deckId, limit, opciones)
      setSessionLimit(limit)
      setSessionId(sid)
      setMode('study')
      await advance(sid)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar el estudio.')
    } finally {
      setBusy(false)
    }
  }

  // Los ajustes de partida: los últimos de este grupo y, encima, lo que diga la dirección: ?niveles=1,2
  // y ?tema=… («Estudiar» desde un tema de /flashcards). Con ?study=1 se abren al cargar. Leemos el
  // query desde window para evitar el requisito de Suspense de useSearchParams en el build.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const qs = new URLSearchParams(window.location.search)
    const base = leerAjustesGuardados(deckId) ?? AJUSTES_POR_DEFECTO
    const niveles = leerNivelesURL(qs.get('niveles'))
    const tema = qs.get('tema')
    setAjustes({ ...base, ...(niveles ? { niveles } : {}), ...(tema !== null ? { temas: [tema.slice(0, 120)] } : {}) })
    if (qs.get('hoy') === '1') setAutoHoy(true)
    else if (qs.get('study') === '1') setAutoStudy(true)
  }, [deckId])

  useEffect(() => {
    if (finishState) recargarNuevasHoy()
  }, [finishState, recargarNuevasHoy])

  // Al terminar una sesión con escalera: la foto de después, y qué niveles se han abierto.
  useEffect(() => {
    if (!finishState || !ladderAntes.current || !token) return
    const antes = ladderAntes.current
    ladderAntes.current = null
    let vivo = true
    void fetchFlashcardLadder(token, deckId)
      .then((despues) => {
        if (!vivo) return
        setLadder(despues)
        setUnlockedMsg(textoDesbloqueo(desbloqueados(antes, despues)))
      })
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [finishState, token, deckId])

  const autoStudyRef = useRef(false)
  useEffect(() => {
    if (!autoStudy || autoStudyRef.current) return
    if (loading || mode !== 'manage') return
    if (cards.length === 0) {
      setAutoStudy(false) // no hay nada que estudiar: mostrar el workspace
      return
    }
    autoStudyRef.current = true
    setAutoStudy(false)
    setAjustesAbierto(true)
  }, [autoStudy, loading, mode, cards.length])

  // «Lo de hoy» desde Studio: todas las que toquen. Se quita de la dirección para que recargar el grupo más
  // tarde no vuelva a empezar.
  const empezarHoy = useRef<() => void>(() => {})
  useEffect(() => {
    empezarHoy.current = () => void handleStartStudy({ ...AJUSTES_POR_DEFECTO, cantidad: null }, { recordar: false })
  })
  useEffect(() => {
    if (!autoHoy || loading || !token) return
    setAutoHoy(false)
    window.history.replaceState(null, '', window.location.pathname)
    empezarHoy.current()
  }, [autoHoy, loading, token])

  const handleRate = useCallback(
    async (grade: Grade) => {
      if (busy || !current || !sessionId || !revealed) return
      setBusy(true)
      const respuesta = {
        deckItemId: current.id,
        grade,
        sessionId,
        timeSpent: Math.round((Date.now() - shownAtRef.current) / 1000),
      }
      const apuntar = () => {
        setStudied((n) => n + 1)
        setByGrade((prev) => ({ ...prev, [grade]: (prev[grade] ?? 0) + 1 }))
        // Pila para deshacer: hay que guardar la tarjeta Y el grado, porque al
        // deshacer se descuenta del reparto del resumen.
        setUndoStack((prev) => [...prev, { card: current, grade }])
      }
      try {
        if (USAR_ANSWER) {
          // Una petición: registra y trae la siguiente (etapa C2).
          const { next } = await answerFlashcard(token, deckId, respuesta)
          apuntar()
          mostrarSiguiente(next, sessionId)
          setBusy(false)
        } else {
          await logFlashcard(token, deckId, respuesta)
          apuntar()
          await advance(sessionId)
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo registrar la respuesta.')
        setBusy(false)
      }
    },
    [busy, current, sessionId, revealed, token, deckId, advance, mostrarSiguiente],
  )

  const handleUndo = useCallback(async () => {
    if (busy || undoing || !sessionId || undoStack.length === 0) return
    setUndoing(true)
    setError(null)
    try {
      const restored = await undoFlashcardReview(token, deckId, sessionId)
      if (!restored) {
        setError('Ese repaso ya no se puede deshacer.')
        return
      }

      const ultimo = undoStack[undoStack.length - 1]
      setUndoStack((prev) => prev.slice(0, -1))
      setStudied((n) => Math.max(0, n - 1))
      setByGrade((prev) => ({
        ...prev,
        [ultimo.grade]: Math.max(0, (prev[ultimo.grade] ?? 0) - 1),
      }))

      // Se vuelve a enseñar la tarjeta ya girada: quien deshace es porque
      // quiere cambiar la respuesta, no volver a leerse el anverso. Los
      // intervalos se refrescan con los que devuelve el servidor sobre el
      // estado ya restaurado.
      setCurrent({ ...ultimo.card, srs: restored.srs, preview: restored.preview })
      setRevealed(true)
      setFinishState(null)
      const ahora = new Date()
      shownAtRef.current = ahora.getTime()
      setShownAt(ahora)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo deshacer el repaso.')
    } finally {
      setUndoing(false)
    }
  }, [busy, undoing, sessionId, undoStack, token, deckId])

  // ---- Corregir desde el estudio ---------------------------------------------
  // Editar (anverso, reverso, nivel) o borrar la tarjeta que se está estudiando, sin salir de la
  // sesión. Al borrarla, la cola ya no la vuelve a servir (sql/2026-10-flashcards-ia-2.sql).
  const [editStudy, setEditStudy] = useState<null | { front: string; back: string; level: FlashcardLevel | null }>(null)
  const [savingStudy, setSavingStudy] = useState(false)
  const [showSource, setShowSource] = useState(false)

  useEffect(() => {
    setEditStudy(null)
    setShowSource(false)
  }, [current?.id])

  const startEditStudy = useCallback(() => {
    if (!current) return
    setEditStudy({ front: current.flashcard.front, back: current.flashcard.back, level: current.flashcard.level ?? null })
  }, [current])

  const saveEditStudy = async () => {
    if (!current || !editStudy || savingStudy) return
    const front = editStudy.front.trim()
    const back = editStudy.back.trim()
    if (!front || !back || front.length > MAX_FLASHCARD_CHARS || back.length > MAX_FLASHCARD_CHARS) return
    setSavingStudy(true)
    setError(null)
    try {
      const levelChanged = (current.flashcard.level ?? null) !== editStudy.level
      await updateFlashcard(token, current.flashcard.id, { front, back, ...(levelChanged ? { level: editStudy.level } : {}) })
      setCurrent({ ...current, flashcard: { ...current.flashcard, front, back, level: editStudy.level } })
      setCards((prev) => prev.map((c) => (c.flashcardId === current.flashcard.id ? { ...c, front, back, level: editStudy.level } : c)))
      setEditStudy(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la tarjeta.')
    } finally {
      setSavingStudy(false)
    }
  }

  const deleteCurrent = async () => {
    if (!current || !sessionId || busy) return
    const borrada = current.id
    setBusy(true)
    setError(null)
    try {
      await deleteFlashcard(token, deckId, borrada)
      setCards((prev) => prev.filter((c) => c.itemId !== borrada))
      setEditStudy(null)
      // Si se deshace, vuelve a salir en esta misma sesión (la cola la tiene servida y sin contestar).
      ofrecerDeshacer('Tarjeta enviada a la papelera (24 h)', () => recuperar(borrada))
      await advance(sessionId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar la tarjeta.')
      setBusy(false)
    }
  }

  const exitStudy = async () => {
    if (sessionId) void endFlashcardSession(token, sessionId)
    setSessionId(null)
    setCurrent(null)
    setRevealed(false)
    setFinishState(null)
    setMode('manage')
    await load(token)
  }

  // Atajos de teclado en modo estudio: Espacio = girar, 1-3 (o 1-4 con los botones de Anki) = responder.
  useEffect(() => {
    if (mode !== 'study') return
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (editStudy) return
      // Deshacer funciona también con la sesión terminada: es justo cuando uno
      // se da cuenta de que la última respuesta no era la que quería.
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        void handleUndo()
        return
      }
      if (finishState || !current) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        setRevealed((v) => !v)
      } else if (revealed && teclaAGrado(e.key, botones)) {
        e.preventDefault()
        void handleRate(teclaAGrado(e.key, botones) as Grade)
      } else if (e.key === 'e' || e.key === 'E') {
        e.preventDefault()
        startEditStudy()
      } else if ((e.key === 'f' || e.key === 'F') && revealed && current.flashcard.source) {
        e.preventDefault()
        setShowSource((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, finishState, current, revealed, handleRate, handleUndo, editStudy, startEditStudy, botones])

  // Indicador de scroll: muestra un degradado al pie de la tarjeta 3D cuando
  // el texto no cabe entero, para avisar de que hay más contenido debajo.
  const frontScrollRef = useRef<HTMLDivElement | null>(null)
  const backScrollRef = useRef<HTMLDivElement | null>(null)
  const [frontHasMore, setFrontHasMore] = useState(false)
  const [backHasMore, setBackHasMore] = useState(false)

  const checkOverflow = useCallback(
    (el: HTMLDivElement | null, setFlag: (v: boolean) => void) => {
      if (!el) return
      setFlag(el.scrollHeight - el.scrollTop - el.clientHeight > 4)
    },
    [],
  )

  useEffect(() => {
    if (mode !== 'study') return
    const check = () => {
      checkOverflow(frontScrollRef.current, setFrontHasMore)
      checkOverflow(backScrollRef.current, setBackHasMore)
    }
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [mode, current, checkOverflow])

  // ---- Render --------------------------------------------------------------

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[#FAF7F4] text-[#7D8A96]">
        <div className="flex items-center gap-3 font-bold">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#E8A598] border-t-transparent" />
          Cargando grupo…
        </div>
      </div>
    )
  }

  if (mode === 'study') {
    return (
      <div className="relative min-h-screen overflow-x-hidden bg-[#FAF7F4] text-[#7D8A96]">
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-0 opacity-60"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, transparent 0 31px, rgba(125,138,150,0.06) 31px 32px)',
          }}
        />
        <div className="pointer-events-none fixed top-[-12%] right-[-8%] z-0 h-[26rem] w-[26rem] rounded-full bg-[#E8A598]/12 blur-3xl" />

        <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-col px-5 py-8">
          {/* Barra de sesión: salir, grupo y cuántas llevas */}
          <div
            className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[#2c3e50] bg-white px-4 py-3"
            style={{ boxShadow: '4px 4px 0 0 #2c3e50' }}
          >
            <button
              type="button"
              onClick={() => void exitStudy()}
              className="flex items-center justify-center rounded-lg p-1.5 text-[#7D8A96] transition-colors hover:bg-[#F2EFED] hover:text-[#2C3E50]"
              aria-label="Salir del repaso"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: resolveColor(deckColor).bg }}
            >
              <span className="material-symbols-outlined text-lg">{resolveIcon(deckIcon)}</span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-black leading-tight text-[#2C3E50]">{deckName}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#7D8A96]/60">
                {ajustes.solo === 'libre' ? 'Repaso libre · no cambia cuándo vuelven' : ajustes.solo === 'hoy' ? 'Lo de hoy' : 'Repaso'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleUndo()}
              disabled={undoStack.length === 0 || undoing || busy}
              title="Deshacer el último repaso (Ctrl+Z)"
              className="flex items-center gap-1.5 rounded-xl border-2 border-[#E4DCD8] px-2.5 py-1.5 text-xs font-black text-[#7D8A96] transition-colors hover:border-[#2c3e50] hover:text-[#2C3E50] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-[#E4DCD8] disabled:hover:text-[#7D8A96]"
            >
              <span className="material-symbols-outlined text-base">undo</span>
              Deshacer
            </button>
            <span
              className="rounded-full px-3 py-1.5 text-xs font-black text-white"
              style={{ backgroundColor: resolveColor(deckColor).bg }}
            >
              {studied} repasadas
            </span>

            {/* Avance de la sesión: antes solo había un contador que subía, sin
                nada con lo que compararlo. */}
            {sessionLimit > 0 ? (
              <div className="w-full" aria-hidden>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAE7]">
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{
                      width: `${Math.min(100, (studied / sessionLimit) * 100)}%`,
                      backgroundColor: resolveColor(deckColor).bg,
                    }}
                  />
                </div>
              </div>
            ) : null}
          </div>

          {error ? (
            <p className="mb-6 rounded-2xl border-2 border-[#E8A598]/40 bg-[#FFF8F6] px-4 py-3 text-sm font-semibold text-[#C4655A]">
              {error}
            </p>
          ) : null}

          {finishState ? (
            <div
              className="flex flex-col items-center gap-5 rounded-3xl border-2 border-[#2c3e50] bg-white p-10 text-center"
              style={{ boxShadow: '7px 7px 0 0 #2c3e50' }}
            >
              <span
                className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#2c3e50] text-white"
                style={{ backgroundColor: '#8BA888', boxShadow: '4px 4px 0 0 #2c3e50' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 40 }}>
                  {finishState === 'done' ? 'task_alt' : 'timer'}
                </span>
              </span>
              <h2 className="text-2xl font-black text-[#2C3E50]">
                {finishState === 'done'
                  ? ajustes.solo === 'hoy'
                    ? '¡Lo de hoy, hecho!'
                    : '¡Sesión completada!'
                  : finishState === 'limit'
                    ? 'Límite de la sesión alcanzado'
                    : 'La sesión expiró'}
              </h2>
              <p>
                Has repasado <span className="font-black text-[#2C3E50]">{studied}</span> tarjetas.
              </p>
              {unlockedMsg ? (
                <p
                  role="status"
                  className="flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold text-[#2C3E50]"
                  style={{ background: '#FBF0DA', border: '2px solid #2c3e50', boxShadow: '3px 3px 0 0 #2c3e50' }}
                >
                  <span aria-hidden className="inline-block text-[#B07A1E]">
                    <span className="material-symbols-outlined text-[1.3rem] leading-none">lock_open</span>
                  </span>
                  {unlockedMsg}
                </p>
              ) : null}

              {studied > 0 ? (
                <div className={`grid w-full gap-2 ${repartoDe(byGrade, botones).length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
                  {repartoDe(byGrade, botones).map(({ boton: t, total }) => (
                    <div
                      key={t.grade}
                      className="flex flex-col items-center rounded-2xl border-2 px-3 py-2"
                      style={{ background: t.bg, borderColor: t.fg }}
                    >
                      <span className="text-xl font-black tabular-nums" style={{ color: t.fg }}>
                        {total}
                      </span>
                      <span className="text-center text-[10px] font-bold uppercase tracking-wide text-[#7D8A96]/80">
                        {t.label}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="flex flex-wrap justify-center gap-3">
                <StickerButton icon="replay" color="#8BA888" onClick={() => void handleStartStudy()}>
                  Repasar de nuevo
                </StickerButton>
                {/* Hay algo ya visto: lo repasado en esta sesión (la lista `cards` es de antes de empezar y no lo
                    sabe) o lo de antes. Sin nada visto, el repaso libre saldría vacío. */}
                {finishState === 'done' && ajustes.solo === 'hoy' && (studied > 0 || cards.some((c) => c.status !== 'new')) ? (
                  <GhostButton icon="self_improvement" onClick={() => void handleStartStudy({ ...ajustes, solo: 'libre' })}>
                    Repaso libre
                  </GhostButton>
                ) : null}
                <GhostButton
                  icon="tune"
                  onClick={() => {
                    void exitStudy()
                    setAjustesAbierto(true)
                  }}
                >
                  Otros ajustes
                </GhostButton>
                {undoStack.length > 0 ? (
                  <GhostButton icon="undo" onClick={() => void handleUndo()}>
                    Deshacer la última
                  </GhostButton>
                ) : null}
                <GhostButton onClick={() => void exitStudy()}>Volver al grupo</GhostButton>
              </div>
            </div>
          ) : current && editStudy ? (
            <div
              className="flex flex-col gap-3 rounded-3xl border-2 border-[#2c3e50] bg-white p-5"
              style={{ boxShadow: '6px 6px 0 0 #2c3e50' }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault()
                  setEditStudy(null)
                } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault()
                  void saveEditStudy()
                }
              }}
            >
              <p className="text-[11px] font-black uppercase tracking-[0.16em] text-[#7D8A96]">Editar la tarjeta</p>
              <label className="block">
                <span className="mb-1 flex items-center justify-between text-xs font-semibold text-[#C99A8D]">
                  Anverso <CharCounter length={editStudy.front.length} />
                </span>
                <textarea
                  autoFocus
                  value={editStudy.front}
                  onChange={(e) => setEditStudy({ ...editStudy, front: e.target.value })}
                  rows={3}
                  className="w-full resize-y rounded-xl border border-[#EAE4E2] bg-[#FAF7F4] px-3 py-2 text-sm font-semibold text-[#2C3E50] outline-none focus:border-[#8BA888] focus:bg-white"
                />
              </label>
              <label className="block">
                <span className="mb-1 flex items-center justify-between text-xs font-semibold text-[#7FA07B]">
                  Reverso <CharCounter length={editStudy.back.length} />
                </span>
                <textarea
                  value={editStudy.back}
                  onChange={(e) => setEditStudy({ ...editStudy, back: e.target.value })}
                  rows={3}
                  className="w-full resize-y rounded-xl border border-[#EAE4E2] bg-[#FAF7F4] px-3 py-2 text-sm text-[#2C3E50] outline-none focus:border-[#8BA888] focus:bg-white"
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="mr-auto flex items-center gap-2 text-xs font-semibold text-[#7D8A96]">
                  Dificultad
                  <select
                    value={editStudy.level ?? ''}
                    onChange={(e) => setEditStudy({ ...editStudy, level: e.target.value ? (Number(e.target.value) as FlashcardLevel) : null })}
                    className="rounded-lg border border-[#EAE4E2] bg-[#FAF7F4] px-2 py-1 text-xs font-bold text-[#2C3E50] outline-none focus:border-[#8BA888]"
                  >
                    <option value="">Sin nivel</option>
                    {FLASHCARD_LEVELS.map((n) => (
                      <option key={n} value={n}>
                        {LEVEL_INFO[n].name}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="text-[11px] text-[#7D8A96]/80">
                  <kbd className="kbd">Ctrl</kbd>+<kbd className="kbd">Enter</kbd> guardar · <kbd className="kbd">Esc</kbd> cancelar
                </span>
                <button
                  type="button"
                  onClick={() => setEditStudy(null)}
                  className="rounded-lg border border-[#EAE4E2] px-4 py-2 text-sm font-semibold text-[#7D8A96] hover:border-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void saveEditStudy()}
                  disabled={savingStudy || !editStudy.front.trim() || !editStudy.back.trim()}
                  className="rounded-lg bg-[#8BA888] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {savingStudy ? 'Guardando…' : 'Guardar y seguir'}
                </button>
              </div>
            </div>
          ) : current ? (
            <div className="flex flex-col gap-6">
              {/* Corregir sin salir de la sesión: la IA se equivoca y es aquí donde se ve. */}
              <div className="-mb-3 flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={startEditStudy}
                  disabled={busy}
                  title="Editar esta tarjeta (E)"
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-[#7D8A96] hover:bg-white hover:text-[#2C3E50] disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-base">edit</span>
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => void deleteCurrent()}
                  disabled={busy}
                  title="Borrar esta tarjeta"
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-[#7D8A96] hover:bg-white hover:text-[#C4655A] disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-base">delete</span>
                  Borrar
                </button>
              </div>
              <div className="flip-scene" key={current.id}>
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={revealed ? 'Ocultar respuesta' : 'Mostrar respuesta'}
                  onClick={() => setRevealed((v) => !v)}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault()
                      setRevealed((v) => !v)
                    }
                  }}
                  className={`flip-card ${revealed ? 'is-flipped' : ''}`}
                >
                  <div className="flip-face flip-front">
                    <div
                      ref={frontScrollRef}
                      onScroll={() => checkOverflow(frontScrollRef.current, setFrontHasMore)}
                      className="flip-scroll"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black uppercase tracking-[0.16em] text-[#C99A8D]">Anverso</span>
                        {current.flashcard.level ? <NivelBadge nivel={current.flashcard.level} /> : null}
                      </span>
                      <div className="flex flex-1 items-center justify-center">
                        <p className="whitespace-pre-wrap text-center text-2xl font-bold leading-relaxed text-[#2C3E50]">
                          {current.flashcard.front}
                        </p>
                      </div>
                      <span className="text-center text-xs font-semibold text-[#7D8A96]/70">
                        Toca la tarjeta o pulsa <kbd className="kbd">Espacio</kbd> para girar
                      </span>
                    </div>
                    {frontHasMore ? (
                      <div className="flip-fade flip-fade-front" aria-hidden>
                        <span className="material-symbols-outlined">expand_more</span>
                      </div>
                    ) : null}
                  </div>
                  <div className="flip-face flip-back">
                    <div
                      ref={backScrollRef}
                      onScroll={() => checkOverflow(backScrollRef.current, setBackHasMore)}
                      className="flip-scroll"
                    >
                      <span className="text-[11px] font-black uppercase tracking-[0.16em] text-[#7FA07B]">
                        Reverso
                      </span>
                      <div className="flex flex-1 items-center justify-center">
                        <p className="whitespace-pre-wrap text-center text-xl leading-relaxed text-[#2C3E50]">
                          {current.flashcard.back}
                        </p>
                      </div>
                      <span className="text-center text-xs font-semibold text-[#7D8A96]/70">¿La sabías?</span>
                    </div>
                    {backHasMore ? (
                      <div className="flip-fade flip-fade-back" aria-hidden>
                        <span className="material-symbols-outlined">expand_more</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>

              {!revealed ? (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  disabled={busy}
                  className="rounded-2xl border-2 border-[#2c3e50] bg-[#7D8A96] px-6 py-4 text-base font-black text-white transition-transform hover:-translate-y-0.5 disabled:opacity-50 disabled:hover:translate-y-0"
                  style={{ boxShadow: '4px 4px 0 0 #2c3e50' }}
                >
                  Mostrar respuesta
                </button>
              ) : (
                <GradeButtons
                  preview={current.preview}
                  now={shownAt}
                  disabled={busy}
                  botones={botones}
                  onGrade={(g) => void handleRate(g)}
                />
              )}

              {/* De dónde sale: el archivo y la página, un trozo del texto y, si salió de un mapa, su rama. */}
              {revealed && current.flashcard.source ? (
                <FuenteTarjeta source={current.flashcard.source} abierta={showSource} onAlternar={() => setShowSource((v) => !v)} />
              ) : null}
            </div>
          ) : (
            <div className="py-16 text-center text-[#7D8A96]">Cargando tarjeta...</div>
          )}
        </main>

        {toast}

        <style jsx>{`
          .flip-scene {
            perspective: 1800px;
          }
          .flip-card {
            position: relative;
            width: 100%;
            min-height: 360px;
            transform-style: preserve-3d;
            transition: transform 0.55s cubic-bezier(0.2, 0.85, 0.25, 1);
            cursor: pointer;
            outline: none;
          }
          .flip-card:focus-visible {
            box-shadow: 0 0 0 3px rgba(232, 165, 152, 0.5);
            border-radius: 28px;
          }
          .flip-card.is-flipped {
            transform: rotateY(180deg);
          }
          .flip-face {
            position: absolute;
            inset: 0;
            -webkit-backface-visibility: hidden;
            backface-visibility: hidden;
            border-radius: 24px;
            overflow: hidden;
            /* Ficha de cartulina: borde de tinta y sombra dura, como el resto
               de la web, con los renglones pintados por gradiente. */
            border: 2px solid #2c3e50;
            box-shadow: 6px 6px 0 0 #2c3e50;
          }
          .flip-scroll {
            height: 100%;
            overflow-y: auto;
            display: flex;
            flex-direction: column;
            gap: 1rem;
            padding: 2rem;
          }
          .flip-front {
            background-color: #ffffff;
            background-image:
              repeating-linear-gradient(to bottom, transparent 0 31px, rgba(125, 138, 150, 0.13) 31px 32px),
              linear-gradient(150deg, rgba(232, 165, 152, 0.14) 0%, transparent 55%);
            background-position: 0 10px, 0 0;
          }
          .flip-back {
            transform: rotateY(180deg);
            background-color: #ffffff;
            background-image:
              repeating-linear-gradient(to bottom, transparent 0 31px, rgba(125, 138, 150, 0.13) 31px 32px),
              linear-gradient(150deg, rgba(139, 168, 136, 0.16) 0%, transparent 55%);
            background-position: 0 10px, 0 0;
          }
          /* Indicador de que hay más contenido por debajo (hace falta scroll) */
          .flip-fade {
            position: absolute;
            left: 0;
            right: 0;
            bottom: 0;
            height: 48px;
            display: flex;
            align-items: flex-end;
            justify-content: center;
            padding-bottom: 4px;
            pointer-events: none;
            color: #a89a92;
          }
          .flip-fade .material-symbols-outlined {
            font-size: 20px;
            animation: flipFadeBounce 1.6s ease-in-out infinite;
          }
          .flip-fade-front {
            background: linear-gradient(to bottom, rgba(253, 246, 243, 0) 0%, #fdf6f3 80%);
          }
          .flip-fade-back {
            background: linear-gradient(to bottom, rgba(241, 246, 240, 0) 0%, #f1f6f0 80%);
            color: #93a892;
          }
          @keyframes flipFadeBounce {
            0%, 100% { transform: translateY(0); opacity: 0.7; }
            50% { transform: translateY(3px); opacity: 1; }
          }
          .kbd {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 1.4rem;
            padding: 0.05rem 0.35rem;
            border-radius: 0.4rem;
            border: 1px solid #d9d0cb;
            background: #fbf8f6;
            font-size: 0.68rem;
            font-weight: 700;
            color: #8a7f79;
            line-height: 1.4;
          }
          .kbd-on-dark {
            border-color: rgba(255, 255, 255, 0.5);
            background: rgba(255, 255, 255, 0.18);
            color: #ffffff;
          }
        `}</style>
      </div>
    )
  }

  // ---- Modo gestión --------------------------------------------------------
  const deckHue = resolveColor(deckColor)

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#FAF7F4] text-[#7D8A96]">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 opacity-60"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, transparent 0 31px, rgba(125,138,150,0.06) 31px 32px)',
        }}
      />
      <div className="pointer-events-none fixed top-[-12%] right-[-8%] z-0 h-[26rem] w-[26rem] rounded-full bg-[#E8A598]/12 blur-3xl" />

      <main className="relative z-10 mx-auto flex w-full max-w-4xl flex-col gap-6 px-6 py-8">
        <Hero
          badge="Grupo de flashcards"
          badgeIcon={resolveIcon(deckIcon)}
          accent={deckHue.bg}
          title={deckName}
          aside={<CardStackArt accent={deckHue.bg} />}
          actions={
            <>
              <StickerButton icon="bolt" color={deckHue.bg} onClick={() => setShowCreate(true)}>
                Crear tarjetas
              </StickerButton>
              <GhostButton icon="play_arrow" onClick={() => setAjustesAbierto(true)} disabled={cards.length === 0 || busy}>
                Estudiar
              </GhostButton>
            </>
          }
        >
          <nav className="mt-4 flex flex-wrap items-center gap-1.5 text-xs font-bold" aria-label="Ruta">
            <Link
              href="/flashcards"
              className="flex items-center gap-1 rounded-full border-2 border-[#EAE4E2] bg-white px-2.5 py-1 text-[#7D8A96] transition-colors hover:border-[#2c3e50] hover:text-[#2C3E50]"
            >
              <span className="material-symbols-outlined text-sm">arrow_back</span>
              Mis flashcards
            </Link>
          </nav>

          {cards.length > 0 ? (
            <div className="mt-5 flex flex-wrap gap-2">
              <StatChip value={cards.length} label={cards.length === 1 ? 'tarjeta' : 'tarjetas'} color={deckHue.bg} />
            </div>
          ) : null}

        </Hero>

        {conNivel && ladder && hayEscalera(ladder) ? <EscaleraNiveles escalera={ladder} activa={ajustes.escalera} /> : null}

        {error ? (
          <p className="rounded-2xl border-2 border-[#E8A598]/40 bg-[#FFF8F6] px-4 py-3 text-sm font-semibold text-[#C4655A]">
            {error}
          </p>
        ) : null}

        {/* Lista de tarjetas */}
        <section>
          <SectionLabel>
            {cards.length} {cards.length === 1 ? 'tarjeta' : 'tarjetas'}
          </SectionLabel>

          {cards.length === 0 ? (
            <div className="flex flex-col items-center gap-4 rounded-3xl border-2 border-dashed border-[#D8CDC7] bg-white/60 p-12 text-center">
              <CardStackArt accent={deckHue.bg} />
              <p className="text-lg font-black text-[#2C3E50]">Aún no hay tarjetas</p>
              <p className="text-sm">Pulsa «Crear tarjetas» para empezar.</p>
              <StickerButton icon="bolt" color={deckHue.bg} onClick={() => setShowCreate(true)}>
                Crear tarjetas
              </StickerButton>
            </div>
          ) : (
            <ul className="space-y-3">
              {cards.map((card) => (
                <li
                  key={card.itemId}
                  className="relative overflow-hidden rounded-2xl border-2 border-[#2c3e50] p-4 transition-transform hover:-translate-y-0.5"
                  style={{ ...tintedPaper(deckHue.bg), boxShadow: '4px 4px 0 0 #2c3e50' }}
                >
                  {editingId === card.flashcardId ? (
                    <div className="flex flex-col gap-3">
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <div className="mb-1 flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#7D8A96]/70">Anverso</span>
                            <CharCounter length={editFront.length} />
                          </div>
                          <textarea
                            value={editFront}
                            onChange={(e) => setEditFront(e.target.value)}
                            rows={3}
                            className={`w-full resize-y rounded-xl border bg-[#FAF7F4] px-3 py-2 text-sm outline-none focus:border-[#8BA888] focus:bg-white ${
                              editFrontOver ? 'border-[#E8A598]' : 'border-[#EAE4E2]'
                            }`}
                          />
                        </div>
                        <div>
                          <div className="mb-1 flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#7D8A96]/70">Reverso</span>
                            <CharCounter length={editBack.length} />
                          </div>
                          <textarea
                            value={editBack}
                            onChange={(e) => setEditBack(e.target.value)}
                            rows={3}
                            className={`w-full resize-y rounded-xl border bg-[#FAF7F4] px-3 py-2 text-sm outline-none focus:border-[#8BA888] focus:bg-white ${
                              editBackOver ? 'border-[#E8A598]' : 'border-[#EAE4E2]'
                            }`}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <label className="mr-auto flex items-center gap-2 text-xs font-semibold text-[#7D8A96]/80">
                          Dificultad
                          <select
                            value={editLevel ?? ''}
                            onChange={(e) => setEditLevel(e.target.value ? (Number(e.target.value) as FlashcardLevel) : null)}
                            className="rounded-lg border border-[#EAE4E2] bg-[#FAF7F4] px-2 py-1 text-xs font-bold text-[#2C3E50] outline-none focus:border-[#8BA888]"
                          >
                            <option value="">Sin nivel</option>
                            {FLASHCARD_LEVELS.map((n) => (
                              <option key={n} value={n}>
                                {LEVEL_INFO[n].name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(card)}
                          disabled={savingEdit || !editFront.trim() || !editBack.trim() || editFrontOver || editBackOver}
                          className="rounded-lg bg-[#8BA888] px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          {savingEdit ? 'Guardando...' : 'Guardar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-[#EAE4E2] px-4 py-2 text-sm font-semibold text-[#7D8A96] hover:border-slate-300"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        {card.topic || card.level || card.aiGenerated ? (
                          <div className="mb-2 flex flex-wrap items-center gap-1.5">
                            {card.topic ? (
                              <span className="inline-block rounded-full bg-[#8BA888]/12 px-2 py-0.5 text-[10px] font-bold text-[#5C7A59]">
                                {card.topic}
                              </span>
                            ) : null}
                            {card.level ? <NivelBadge nivel={card.level} /> : null}
                            {card.aiGenerated ? (
                              <span className="rounded-full bg-[#2C3E50] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-white" title="Generada con IA">
                                IA
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="min-w-0">
                            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#C99A8D]">
                              Anverso
                            </span>
                            <p className="whitespace-pre-wrap break-words text-sm font-semibold text-[#2C3E50]">
                              {card.front}
                            </p>
                          </div>
                          <div className="min-w-0 md:border-l md:border-[#EFE7E3] md:pl-3">
                            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#7FA07B]">
                              Reverso
                            </span>
                            <p className="whitespace-pre-wrap break-words text-sm text-[#7D8A96]">
                              {card.back}
                            </p>
                          </div>
                        </div>
                      </div>
                      <DropdownMenu
                        ariaLabel="Acciones de la tarjeta"
                        items={[
                          { label: 'Editar', icon: 'edit', onSelect: () => startEdit(card) },
                          {
                            label: 'Eliminar',
                            icon: 'delete',
                            danger: true,
                            onSelect: () => void handleDelete(card),
                          },
                        ]}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      {showCreate ? (
        <FlashcardCreateModal
          token={token}
          deckId={deckId}
          subjectName={deckName}
          colorKey={deckColor}
          initialCount={cards.length}
          onCreated={(card) => setCards((prev) => [card, ...prev])}
          onClose={() => setShowCreate(false)}
        />
      ) : null}

      {ajustesAbierto && cards.length > 0 ? (
        <AjustesSesionDialogo
          deckName={deckName}
          cards={cards}
          inicial={ajustes}
          escalera={ladder}
          botones={botones}
          onBotones={cambiarBotones}
          nuevasDia={nuevasDia}
          nuevasHoy={nuevasHoy}
          onNuevasDia={cambiarNuevasDia}
          onEmpezar={(a) => void handleStartStudy(a)}
          onCerrar={() => setAjustesAbierto(false)}
        />
      ) : null}

      {toast}

      <style jsx>{`
        .fc-create-btn {
          animation: fcCreatePulse 2.4s ease-in-out infinite;
        }
        @keyframes fcCreatePulse {
          0%, 100% { transform: translateY(0); filter: brightness(1); }
          50% { transform: translateY(-2px); filter: brightness(1.06); }
        }
      `}</style>
    </div>
  )
}
