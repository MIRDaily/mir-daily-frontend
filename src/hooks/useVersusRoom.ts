'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabaseBrowser'
import {
  fetchRoomState,
  getAccessToken,
  joinRoom,
  pingRoom,
  salaRecienAbierta,
  sayGoodbye,
} from '@/lib/versus/queries'
import { leeBorrador } from '@/lib/versus/reglas'
import {
  VersusError,
  type VersusLobbyDraft,
  type VersusPhase,
  type VersusPlayer,
  type VersusPreparing,
  type VersusRestoredAnswer,
  type VersusRoom,
  type VersusStatus,
} from '@/lib/versus/types'

/** Sin canal no llega nada: a partir de este rato se pregunta por HTTP, cada tanto, hasta que vuelva. */
const SIN_CANAL_MS = 3500
const PREGUNTA_CADA_MS = 4000
/** Si se corta para todos, vuelven todos a la vez: cada uno pregunta en un momento distinto de este rato. */
const REPARTO_MS = 1500

type UseVersusRoomResult = {
  room: VersusRoom | null
  status: VersusStatus | null
  players: VersusPlayer[]
  playerId: string | null
  isHost: boolean
  phase: VersusPhase | null
  /** Se ha pulsado Empezar y se espera a quien está cargando. Null en cuanto hay primera pregunta. */
  preparing: VersusPreparing | null
  /** Cuántos han respondido ya la pregunta en curso (sin decir qué). */
  progress: { answered: number; total: number } | null
  /** Lo que este jugador ya respondió en la ronda en curso, al reconectar. */
  restored: VersusRestoredAnswer | null
  /** Diferencia entre el reloj del servidor y el del navegador, en ms. */
  clockOffset: number
  connected: boolean
  closed: boolean
  loading: boolean
  error: string | null
  /** Por qué no se pudo entrar en la sala al llegar con la URL puesta. */
  joinError: VersusError | null
  /** Lo que el anfitrión lleva marcado antes de empezar. Solo para enseñarlo. */
  draft: VersusLobbyDraft | null
  /** Anuncia lo que marcas, si eres el anfitrión. */
  publishDraft: (draft: VersusLobbyDraft) => void
  /** Quién manda, si se sabe: el servidor solo lo dice al traspasar el rol. */
  hostPlayerId: string | null
  refresh: () => Promise<void>
}

// El canal es público (cualquiera con el PIN puede escuchar), así que el
// servidor solo emite por ahí lo que puede verse en cada fase. Este hook no
// decide nada del juego: refleja lo que dice el servidor y corrige el reloj.
export function useVersusRoom(pin: string): UseVersusRoomResult {
  const [semilla] = useState(() => salaRecienAbierta(pin))
  const [room, setRoom] = useState<VersusRoom | null>(semilla?.room ?? null)
  const [players, setPlayers] = useState<VersusPlayer[]>(semilla?.players ?? [])
  const [playerId, setPlayerId] = useState<string | null>(semilla?.playerId ?? null)
  const [isHost, setIsHost] = useState(semilla?.isHost ?? false)
  const [phase, setPhase] = useState<VersusPhase | null>(null)
  const [preparing, setPreparing] = useState<VersusPreparing | null>(null)
  const [progress, setProgress] = useState<{ answered: number; total: number } | null>(null)
  const [restored, setRestored] = useState<VersusRestoredAnswer | null>(null)
  const [clockOffset, setClockOffset] = useState(0)
  const [connected, setConnected] = useState(false)
  const [closed, setClosed] = useState(false)
  const [loading, setLoading] = useState(!semilla)
  const [error, setError] = useState<string | null>(null)
  const [joinError, setJoinError] = useState<VersusError | null>(null)
  const [draft, setDraft] = useState<VersusLobbyDraft | null>(null)
  const [hostPlayerId, setHostPlayerId] = useState<string | null>(semilla?.hostPlayerId ?? (semilla?.isHost ? semilla.playerId : null))

  // El borrador que se va anunciando, y por dónde. Los nuevos se han perdido los anteriores, así que se
  // guarda el último para volver a mandarlo cuando entra alguien.
  const canalRef = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const borradorRef = useRef<VersusLobbyDraft | null>(null)
  const borradorTimer = useRef(0)
  const repeticiones = useRef<number[]>([])
  const cuantosRef = useRef(0)
  // Cuándo llegó la última plantilla por el canal. Lo que se pidió antes de eso ya es viejo.
  const plantillaEn = useRef(0)
  // Y lo mismo con la fase: una lectura pedida mientras se esperaba, si llega después de la primera pregunta,
  // devolvería a todos a la sala.
  const faseEn = useRef(0)

  const mandaBorrador = useCallback(() => {
    const canal = canalRef.current
    if (!canal || !borradorRef.current || statusRef.current !== 'lobby') return
    // Que no llegue no rompe nada: es un adorno de la espera.
    void canal.send({ type: 'broadcast', event: 'app_lobby_config', payload: borradorRef.current }).catch(() => {})
  }, [])

  // Marcar asignaturas son muchos toques seguidos: se manda cuando paran.
  const publishDraft = useCallback(
    (nuevo: VersusLobbyDraft) => {
      borradorRef.current = nuevo
      window.clearTimeout(borradorTimer.current)
      borradorTimer.current = window.setTimeout(mandaBorrador, 350)
    },
    [mandaBorrador],
  )

  // Evita que una resincronización lenta pise el estado de una sala ya cerrada.
  const closedRef = useRef(false)

  // El manejador del canal necesita el playerId actual sin depender de que el
  // efecto se vuelva a crear, así que se guarda también en una referencia.
  const playerIdRef = useRef<string | null>(semilla?.playerId ?? null)

  // Y la fase anterior, para detectar el arranque de la partida sin leer estado
  // dentro de un actualizador.
  const statusRef = useRef<VersusStatus | null>(semilla?.room.status ?? null)

  // El navegador puede ir adelantado o atrasado respecto al servidor. Todos los
  // plazos se calculan contra el reloj del servidor, así que cada evento trae
  // su `serverNow` y aquí se guarda la diferencia.
  const syncClock = useCallback((serverNow: number | undefined) => {
    if (typeof serverNow === 'number') setClockOffset(serverNow - Date.now())
  }, [])

  // Entrar en la sala es una acción aparte de leerla, y hasta ahora solo la
  // hacía el formulario de /versus. Quien llegaba con la URL puesta —el enlace
  // compartido en vez del código, o el salto a la sala de revancha— veía el
  // lobby entero sin estar dentro: no salía en la lista, el anfitrión no le
  // contaba y la partida empezaba sin él. Se intenta UNA vez; si la sala ya
  // arrancó o está llena, el error se enseña y no se reintenta.
  const joinTried = useRef(false)

  const refresh = useCallback(async () => {
    const pedido = performance.now()
    try {
      let state = await fetchRoomState(pin)

      if (!state.playerId && !joinTried.current && state.room.status === 'lobby') {
        joinTried.current = true
        try {
          state = await joinRoom(pin)
        } catch (err) {
          // Se sigue con lo que devolvió el GET: mirar la sala sin poder entrar
          // es mejor que una pantalla de error, y el motivo se enseña arriba.
          setJoinError(err instanceof VersusError ? err : new VersusError('No se pudo entrar en la sala.'))
        }
      }

      if (closedRef.current) return
      const alDia = faseEn.current <= pedido
      if (alDia) {
        setRoom(state.room)
        statusRef.current = state.room.status
      }
      // Si mientras tanto ha llegado una plantilla por el canal, esa es más nueva: con la de aquí, quien acaba
      // de entrar desaparecería hasta el siguiente aviso.
      if (plantillaEn.current < pedido) {
        setPlayers(state.players)
        cuantosRef.current = state.players.length
      }
      setPlayerId(state.playerId)
      playerIdRef.current = state.playerId
      setIsHost(state.isHost)
      if (state.isHost || state.hostPlayerId) setHostPlayerId(state.hostPlayerId ?? state.playerId)
      if (alDia) {
        setPhase(state.phase ?? null)
        setPreparing(state.preparing ?? null)
        syncClock(state.phase?.serverNow ?? state.preparing?.serverNow)
        setRestored(
          state.answered && state.room.currentIndex >= 0
            ? { idx: state.room.currentIndex, selected: state.mySelection ?? null }
            : null,
        )
      }
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la sala')
    } finally {
      setLoading(false)
    }
  }, [pin, syncClock])

  useEffect(() => {
    closedRef.current = false
    setClosed(false)
    // Cambiar de sala es empezar de cero. Al saltar a la revancha, el router
    // reutiliza esta pantalla con otro `pin` en vez de montarla otra vez, así
    // que sin esto la sala nueva heredaría el "ya lo intenté" de la anterior y
    // nadie entraría en ella.
    joinTried.current = false
    setJoinError(null)
    setDraft(null)
    setPreparing(null)
    setHostPlayerId(null)
    borradorRef.current = null
    // Quien acaba de crear la sala o de entrar ya la tiene entera: basta con la lectura de cuando se abre el canal.
    if (semilla?.room.pin === pin && salaRecienAbierta(pin)) {
      setHostPlayerId(semilla.hostPlayerId ?? (semilla.isHost ? semilla.playerId : null))
      return
    }
    void refresh()
  }, [refresh, pin, semilla])

  // Sin canal la partida sigue, y hay que verla: se pregunta hasta que vuelva. Con la pestaña escondida, no.
  useEffect(() => {
    if (connected || closed) return
    let id = 0
    const pregunta = () => {
      if (closedRef.current) return
      if (document.visibilityState === 'visible') void refresh()
      id = window.setTimeout(pregunta, PREGUNTA_CADA_MS + Math.random() * 1000)
    }
    id = window.setTimeout(pregunta, SIN_CANAL_MS + Math.random() * 1000)
    return () => window.clearTimeout(id)
  }, [connected, closed, refresh])

  // Latido. Es la única forma que tiene el servidor de distinguir "está
  // pensando la respuesta" de "cerró la pestaña hace un minuto": pulsar Salir
  // no lo hace nadie en mitad de una partida.
  useEffect(() => {
    if (!pin || closed) return

    let alive = true
    const beat = () => {
      if (!alive || closedRef.current) return
      void pingRoom(pin).catch(() => {})
    }

    beat()
    const id = window.setInterval(beat, 8000)

    // Hay tres formas distintas de dejar de estar delante de la sala y cada una
    // avisa por su lado:
    //   - cerrar la pestaña o el navegador  -> pagehide
    //   - irse a otra pestaña o bloquear el móvil -> visibilitychange
    //   - pulsar otra sección de MIRDaily   -> ni una ni otra, porque es
    //     navegación de cliente y la página no se descarga: solo se desmonta
    //     este componente, así que el aviso tiene que salir de la limpieza.
    let token: string | null = null
    void getAccessToken()
      .then((value) => {
        token = value
      })
      .catch(() => {})

    const goodbye = () => {
      if (token && !closedRef.current) sayGoodbye(pin, token)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') goodbye()
      else beat()
    }

    window.addEventListener('pagehide', goodbye)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      alive = false
      window.clearInterval(id)
      window.removeEventListener('pagehide', goodbye)
      document.removeEventListener('visibilitychange', onVisibility)
      goodbye()
    }
  }, [pin, closed])

  useEffect(() => {
    if (!pin) return

    const channel = supabase.channel(`versus:${pin}`)
    let yaEstuvo = false
    let vuelta = 0
    canalRef.current = channel

    channel.on('broadcast', { event: 'players' }, ({ payload }) => {
      if (closedRef.current) return
      const next = payload as { players?: VersusPlayer[] }
      if (!Array.isArray(next.players)) return
      plantillaEn.current = performance.now()
      setPlayers(next.players)
      // Quien acaba de entrar no ha visto lo que llevas marcado. Se repite un par de veces: se entra en la sala
      // antes de abrir el canal, así que el primero suele llegar cuando todavía no hay nadie escuchando.
      if (borradorRef.current && next.players.length > cuantosRef.current) {
        for (const id of repeticiones.current) window.clearTimeout(id)
        repeticiones.current = [0, 1500, 4500].map((ms) => window.setTimeout(mandaBorrador, ms))
      }
      cuantosRef.current = next.players.length
    })

    // Aquí el mensaje se lee entero y no solo su `payload`: la app lo manda aplanado.
    channel.on('broadcast', { event: 'app_lobby_config' }, (mensaje) => {
      if (closedRef.current) return
      setDraft(leeBorrador(mensaje))
    })

    // Durante la pregunta solo llega el contador, nunca qué ha elegido nadie.
    channel.on('broadcast', { event: 'progress' }, ({ payload }) => {
      if (closedRef.current) return
      const next = payload as { answered: number; total: number }
      setProgress({ answered: next.answered, total: next.total })
    })

    // Se ha pulsado Empezar, pero alguien sigue cargando. Trae la sala porque el modo y las vidas se acaban de
    // decidir y la salida los enseña.
    channel.on('broadcast', { event: 'preparing' }, ({ payload }) => {
      if (closedRef.current) return
      const next = payload as VersusPreparing & { room: VersusRoom }
      faseEn.current = performance.now()
      syncClock(next.serverNow)
      setRoom(next.room)
      statusRef.current = next.room.status
      setPreparing(next)
    })
    channel.on('broadcast', { event: 'loading' }, ({ payload }) => {
      if (closedRef.current) return
      const next = payload as { loading: string[] }
      setPreparing((prev) => (prev ? { ...prev, loading: next.loading } : prev))
    })

    for (const event of ['question', 'picks', 'reveal', 'ended'] as const) {
      channel.on('broadcast', { event }, ({ payload }) => {
        if (closedRef.current) return
        faseEn.current = performance.now()
        setPreparing(null)
        const next = payload as VersusPhase & { status?: VersusStatus }
        syncClock(next.serverNow)
        // El nombre del evento al que estamos suscritos determina la variante
        // de la unión; TypeScript no puede deducirlo dentro del bucle.
        setPhase({ ...next, event } as VersusPhase)
        if (event === 'question') setProgress(null)
        if (next.status) {
          // El modo y las vidas se fijan en /start y NO viajan en los eventos de
          // fase, así que al arrancar hay que volver a leer la sala: si no,
          // `mode` se queda en el 'classic' con el que nació y toda la partida
          // de Guardia se juega como si fuera clásica (sin HUD de vidas y, lo
          // peor, sin bloquear a los eliminados).
          //
          // El estado anterior se lee de una referencia y no del actualizador de
          // setRoom, que tiene que ser puro.
          const antes = statusRef.current
          statusRef.current = next.status
          if (antes === 'lobby' && next.status !== 'lobby') void refresh()

          setRoom((prev) => (prev ? { ...prev, status: next.status! } : prev))
        }
      })
    }

    // Si el anfitrión desaparece del lobby, el servidor traspasa el rol. Llega
    // el id de JUGADOR del nuevo anfitrión, no su user_id: es lo único con lo
    // que cada cliente puede reconocerse a sí mismo.
    // Votos de revancha: se fusionan sobre la fase final que ya está en
    // pantalla, sin volver a pedir nada.
    channel.on('broadcast', { event: 'rematch' }, ({ payload }) => {
      if (closedRef.current) return
      const next = payload as { votes: string[]; rematchUntil: number }
      syncClock((payload as { serverNow?: number }).serverNow)
      setPhase((prev) =>
        prev && prev.event === 'ended'
          ? { ...prev, votes: next.votes, rematchUntil: next.rematchUntil }
          : prev,
      )
    })

    // Votos de "continuar": se fusionan sobre el revelado que ya está en
    // pantalla, para que el contador suba en vivo sin pedir nada.
    channel.on('broadcast', { event: 'continue' }, ({ payload }) => {
      if (closedRef.current) return
      const next = payload as { idx: number; votes: string[]; total: number }
      setPhase((prev) =>
        prev && prev.event === 'reveal' && prev.idx === next.idx
          ? { ...prev, continueVotes: next.votes, continueTotal: next.total }
          : prev,
      )
    })

    channel.on('broadcast', { event: 'rematch_ready' }, ({ payload }) => {
      if (closedRef.current) return
      const next = payload as { pin: string }
      setPhase((prev) =>
        prev && prev.event === 'ended' ? { ...prev, rematchPin: next.pin } : prev,
      )
    })

    channel.on('broadcast', { event: 'host_changed' }, ({ payload }) => {
      if (closedRef.current) return
      const next = payload as { hostPlayerId: string | null }
      const mine = playerIdRef.current
      const mando = mine !== null && mine === next.hostPlayerId
      setHostPlayerId(next.hostPlayerId)
      setIsHost(mando)
      if (!mando) borradorRef.current = null
    })

    channel.on('broadcast', { event: 'room_closed' }, () => {
      closedRef.current = true
      setClosed(true)
      setConnected(false)
    })

    channel.subscribe((status) => {
      const isSubscribed = status === 'SUBSCRIBED'
      setConnected(isSubscribed)

      // Al (re)suscribirse se vuelve a pedir el estado: mientras el websocket
      // estuvo caído pudieron pasar rondas enteras y esos broadcasts se
      // perdieron. Este es el único camino de recuperación.
      if (!isSubscribed) return
      window.clearTimeout(vuelta)
      vuelta = window.setTimeout(() => {
        if (!closedRef.current) void refresh()
      }, yaEstuvo ? Math.random() * REPARTO_MS : 0)
      yaEstuvo = true
    })

    return () => {
      window.clearTimeout(vuelta)
      window.clearTimeout(borradorTimer.current)
      for (const id of repeticiones.current) window.clearTimeout(id)
      repeticiones.current = []
      canalRef.current = null
      void supabase.removeChannel(channel)
    }
  }, [pin, refresh, syncClock, mandaBorrador])

  return {
    room,
    status: room?.status ?? null,
    players,
    playerId,
    isHost,
    phase,
    preparing,
    progress,
    restored,
    clockOffset,
    connected,
    closed,
    loading,
    error,
    joinError,
    draft,
    publishDraft,
    hostPlayerId,
    refresh,
  }
}
