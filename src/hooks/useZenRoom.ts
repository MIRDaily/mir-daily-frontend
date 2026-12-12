'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabaseBrowser'
import { ErrorZen, zenApi, type MotivoDenuncia } from '@/lib/zen/api'
import {
  anfitrionDe,
  crearLlaves,
  deB64,
  firmarMensaje,
  llaveDelServidor,
  Portero,
  type Abierto,
  type DatosPase,
  type MisLlaves,
  type Sobre,
} from '@/lib/zen/protocolo'
import type { AvatarState, UserMood } from '@/components/zen/ZenAvatar'
import type { ZenPreset, TimerPhase } from '@/state/zenTimerStore'

// La sala compartida vive entera en Supabase Realtime, en un canal PRIVADO: para
// entrar hace falta sesión y no estar suspendido. El servidor solo firma el pase
// con el que se entra (POST /api/zen/pase); los mensajes van de navegador a
// navegador, firmados, y aquí no se pinta nada que no pase por el portero
// (lib/zen/protocolo.ts): el nombre de cada uno sale de su pase, nunca del mensaje.
//
// Mientras haya alguien dentro la sala existe; cuando se va el último, desaparece
// con todo lo que se dijo. Si el canal no llega a conectar, el hook se queda en
// `connected: false` y la sala funciona como la de siempre.

export type ZenMode = 'solo' | 'public' | 'private'

export type ZenPose = {
  xPct: number
  yPct: number
  state: AvatarState
  /** Va por los aires: el receptor debe seguir la posición al instante, sin la
   *  transición larga que hace que un lanzamiento parezca un paseo. */
  flying?: boolean
}

/** El gato lo simula el anfitrión y el resto solo lo reproduce. `at` permite al
 *  seguidor saber si sigue llegando algo aunque el gato esté quieto o dormido. */
export type ZenCatPose = { x: number; y: number; flip: boolean; sleeping: boolean; at: number }

export type ZenPinned = { text: string; byName: string; at: number } | null

export type ZenPeer = ZenPose & {
  id: string
  /** La cuenta que hay detrás (opaca): la misma en todas sus pestañas. Con ella se bloquea. */
  persona: string
  name: string
  /** El @ de la cuenta, que no se repite. El nombre público sí puede repetirse. */
  usuario: string | null
  color: string
  mood: UserMood
  joinedAt: number
}

export type ZenChatMessage = {
  id: string
  authorId: string
  name: string
  text: string
  at: number
}

/** Quién tiene agarrado a qué muñeco. El primero que agarra manda. */
export type ZenClaim = { targetId: string; byId: string; byName: string; at: number }

export type ZenTimerSnapshot = {
  phase: TimerPhase
  timeRemaining: number
  cycle: number
  running: boolean
  preset: ZenPreset
  studyDuration: number
  breakDuration: number
  at: number
}

/** Por qué no se puede estar en la sala compartida. Reintentar no lo arregla. */
export type ZenAviso =
  | { tipo: 'sin-sesion'; texto: string }
  | { tipo: 'suspendido'; hasta: string | null; enRevision: boolean }
  | null

export const CHAT_MAX_LENGTH = 180
const CHAT_MIN_INTERVAL_MS = 900
const CHAT_HISTORY_LIMIT = 60
/** Un agarre sin noticias se libera solo: si alguien cierra la pestaña
 *  a media faena, su muñeco no se queda secuestrado para siempre. */
const CLAIM_TTL_MS = 8000
const POSE_THROTTLE_MS = 100
/** Cada cuánto se revisa si algún agarre (o alguna persona) se ha quedado huérfano. */
const CLAIM_SWEEP_MS = 2000
/** Espera antes de emitir un cambio de perfil, para agrupar ráfagas de clics. */
const PROFILE_DEBOUNCE_MS = 450
const RESUBSCRIBE_BASE_MS = 1500
const RESUBSCRIBE_MAX_MS = 60_000
/** Lo que tarda el muñeco en estallar al marcharse su dueño. */
export const POP_DURATION_MS = 650
export const PIN_MAX_LENGTH = 90
/** Cada cuánto vuelve a presentarse cada uno, aunque no haga nada. */
const LATIDO_MS = 45_000
/** Sin una sola señal firmada en este rato, ya no está (aunque su presencia siga). Holgado:
 *  una pestaña en segundo plano solo puede latir una vez por minuto. */
const SILENCIO_MS = 150_000
/** Al llegar alguien se presentan todos, pero no a la vez. */
const SALUDO_MS = 600
/** Mensajes de cada persona que se guardan (firmados) por si hay que denunciarla. */
const MAX_PRUEBAS = 10

const COLOR_POR_DEFECTO = '#7D9A96'
const MOODS: UserMood[] = ['sad', 'neutral', 'happy']
const ESTADOS: AvatarState[] = ['idle', 'walking', 'studying', 'paper', 'break_walking', 'chatting', 'sitting', 'coffee']

/**
 * Identidad de la pestaña, no del componente: se genera una sola vez por carga
 * y sobrevive a que el hook se monte y desmonte. Al ser un singleton memoizado,
 * leerlo en render es idempotente. Con ella empieza el id de la sala
 * (`<pestaña>.<persona>`), que completa el servidor al dar el pase.
 */
let tabId: string | null = null
function getTabId(): string {
  if (!tabId) {
    tabId =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
        : Array.from({ length: 12 }, () => Math.floor(Math.random() * 36).toString(36)).join('')
  }
  return tabId
}

/** El par de llaves y la cuenta de mensajes también son de la pestaña: al reconectar siguen. */
let llavesDePestana: Promise<MisLlaves> | null = null
let numeroDeMensaje = 0
function getLlaves(): Promise<MisLlaves> {
  llavesDePestana ??= crearLlaves().catch((e) => {
    llavesDePestana = null
    throw e
  })
  return llavesDePestana
}

export function zenChannelTopic(mode: ZenMode, code: string, preset: ZenPreset): string | null {
  if (mode === 'solo') return null
  if (mode === 'private') return code ? `zen:code:${code}` : null
  return `zen:public:${preset}`
}

/** Ids realmente presentes en el canal ahora mismo. La presencia solo dice eso: quién es
 *  cada uno lo dice su pase. Al avisar de una salida, la entrada sigue ahí pero vacía. */
function presentIds(channel: RealtimeChannel): Set<string> {
  return new Set(
    Object.entries(channel.presenceState())
      .filter(([, filas]) => filas.length > 0)
      .map(([id]) => id),
  )
}

function sanitizeChat(raw: string): string {
  // Sin saltos de línea ni espacios en ristra: el chat es una tira lateral
  // estrecha y un mensaje "decorado" la rompe entera.
  return raw.replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX_LENGTH)
}

function leerPose(datos: unknown): ZenPose | null {
  const { xPct, yPct, state, flying } = (datos ?? {}) as Record<string, unknown>
  if (typeof xPct !== 'number' || typeof yPct !== 'number') return null
  return {
    xPct,
    yPct,
    state: ESTADOS.includes(state as AvatarState) ? (state as AvatarState) : 'idle',
    // `flying` tiene que sobrevivir al viaje: si se pierde aquí, el receptor
    // mantiene la transición larga de posición y un lanzamiento se ve como si
    // el muñeco se fuera caminando hasta donde cae.
    flying: Boolean(flying),
  }
}

/**
 * Resolución determinista de agarres: gana el `at` más bajo y, si empatan, el id
 * menor. Todos los clientes aplican la misma regla sobre los mismos datos, así
 * que convergen sin necesidad de un árbitro central. El `at` es la hora a la que
 * se firmó el mensaje, medida con el reloj del servidor.
 */
function claimWins(incoming: ZenClaim, current: ZenClaim | undefined, now: number): boolean {
  if (!current) return true
  if (now - current.at > CLAIM_TTL_MS) return true
  if (incoming.at !== current.at) return incoming.at < current.at
  return incoming.byId < current.byId
}

/** Con qué se está en la sala: mi pase, mis llaves y quién comprueba a los demás. */
type Sesion = { yo: DatosPase; pase: string; llaves: MisLlaves; portero: Portero }
type Mensaje = ZenChatMessage & { persona: string }
type Nota = NonNullable<ZenPinned> & { persona: string }

export function useZenRoom({
  mode,
  code,
  preset,
  name,
  color,
  mood,
  initialPose,
}: {
  mode: ZenMode
  code: string
  preset: ZenPreset
  /** Solo para lo que ves tú (tus mensajes). A los demás les llega el de tu pase. */
  name: string
  color: string
  mood: UserMood
  /** Dónde colocar a alguien de quien aún no ha llegado ninguna posición. Sin
   *  esto los recién llegados verían a los presentes aparecer en el centro y
   *  saltar después a su sitio. */
  initialPose: (peerId: string) => ZenPose
}) {
  const topic = useMemo(() => zenChannelTopic(mode, code, preset), [mode, code, preset])

  const [idDelPase, setIdDelPase] = useState<string | null>(null)
  const myId = idDelPase ?? getTabId()

  const [connected, setConnected] = useState(false)
  const [aviso, setAviso] = useState<ZenAviso>(null)
  /** Al subir, se tira el canal y se monta uno nuevo. */
  const [reconnectNonce, setReconnectNonce] = useState(0)
  const [isHost, setIsHost] = useState(true)
  /** Todos los que están, también los bloqueados: cuentan para saber quién lleva el reloj. */
  const [todos, setTodos] = useState<ZenPeer[]>([])
  const [messages, setMessages] = useState<Mensaje[]>([])
  const [claims, setClaimsState] = useState<Record<string, ZenClaim>>({})
  const [remoteTimer, setRemoteTimer] = useState<ZenTimerSnapshot | null>(null)
  const [mutedIds, setMutedIds] = useState<string[]>([])
  const [bloqueados, setBloqueados] = useState<ReadonlySet<string>>(() => new Set())
  /** Dónde me lleva quien me tenga agarrado. Null si mando yo sobre mi muñeco. */
  const [foreignPoseOnMe, setForeignPoseOnMe] = useState<ZenPose | null>(null)
  /** Quien acaba de irse, aún en pantalla el tiempo justo para estallar. */
  const [leaving, setLeaving] = useState<ZenPeer[]>([])
  const [pinned, setPinned] = useState<Nota | null>(null)
  /** El gato va por ref: se mueve muchas veces por segundo y no debe provocar
   *  un render por cada paso. */
  const catPoseRef = useRef<ZenCatPose | null>(null)

  const channelRef = useRef<RealtimeChannel | null>(null)
  const sesionRef = useRef<Sesion | null>(null)
  /** Diferencia con el reloj del servidor. */
  const desfaseRef = useRef(0)
  /** Firmar es asíncrono: los mensajes se firman y salen de uno en uno, en orden. */
  const colaEnvioRef = useRef<Promise<unknown>>(Promise.resolve())
  const todosRef = useRef<ZenPeer[]>([])
  const anfitrionRef = useRef<string | null>(null)
  const perfilesRef = useRef<Record<string, { color: string; mood: UserMood }>>({})
  const claimsRef = useRef<Record<string, ZenClaim>>({})
  const posesRef = useRef<Record<string, ZenPose>>({})
  const bloqueadosRef = useRef<ReadonlySet<string>>(new Set())
  /** Lo último que ha escrito cada uno, firmado, y su pase: es lo que se manda si se le denuncia. */
  const pruebasRef = useRef<Map<string, { pase: string; persona: string; sobres: Sobre[] }>>(new Map())
  /** La nota fijada tal y como la firmó su autor, para enseñársela a quien llegue. */
  const notaFirmadaRef = useRef<{ sobre: Sobre; pase: string } | null>(null)
  const saludoRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastChatAtRef = useRef(0)
  const lastPoseSentRef = useRef(0)
  const lastCatSentRef = useRef(0)
  /** Última vez que llegó movimiento de cada muñeco agarrado. En ref para no
   *  provocar un render por cada una de las ~22 poses por segundo del vuelo. */
  const grabActivityRef = useRef<Record<string, number>>({})
  const myPoseRef = useRef<ZenPose>({ xPct: 50, yPct: 50, state: 'idle' })

  // El perfil viaja al presentarse; guardarlo en una ref evita re-suscribir el
  // canal cada vez que el usuario cambia de color o de humor.
  const profileRef = useRef({ name, color, mood })
  const initialPoseRef = useRef(initialPose)
  const popTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([])
  const retriesRef = useRef(0)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const conectandoRef = useRef(false)

  useEffect(() => {
    initialPoseRef.current = initialPose
  }, [initialPose])

  // Este espejo se refresca tras cada commit (no en render) porque los
  // manejadores de puntero necesitan leer el valor vigente de forma síncrona.
  useEffect(() => {
    profileRef.current = { name, color, mood }
  }, [name, color, mood])

  const ahora = useCallback(() => Date.now() + desfaseRef.current, [])
  const miId = useCallback(() => sesionRef.current?.yo.i ?? getTabId(), [])

  /** Los agarres se leen nada más cambiar (la pose llega pegada al agarre): la ref, primero. */
  const setClaims = useCallback((cambio: (prev: Record<string, ZenClaim>) => Record<string, ZenClaim>) => {
    const next = cambio(claimsRef.current)
    if (next === claimsRef.current) return
    claimsRef.current = next
    setClaimsState(next)
  }, [])

  const cambiarBloqueados = useCallback((lista: Iterable<string>) => {
    const next = new Set(lista)
    bloqueadosRef.current = next
    setBloqueados(next)
  }, [])

  /** Firma y emite. Devuelve lo que ha salido, o null si no hay sala a la que mandarlo. */
  const send = useCallback(
    (evento: string, datos: unknown): Promise<Sobre | null> => {
      const ch = channelRef.current
      // Sin estar dentro no se manda nada: supabase-js lo intentaría por HTTP.
      if (!ch || ch.state !== 'joined' || !sesionRef.current) return Promise.resolve(null)
      const t = ahora()
      const n = ++numeroDeMensaje
      const envio = colaEnvioRef.current
        .then(async () => {
          const s = sesionRef.current
          if (!s || channelRef.current !== ch) return null
          const sobre = await firmarMensaje(s.llaves, s.yo, { evento, t, n, datos })
          void ch.send({ type: 'broadcast', event: 'zen', payload: sobre })
          return sobre
        })
        .catch(() => null)
      colaEnvioRef.current = envio
      return envio
    },
    [ahora],
  )

  /** Presentarse: el pase (de ahí sale el nombre), el aspecto y dónde estoy. */
  const saludar = useCallback(() => {
    const pase = sesionRef.current?.pase
    if (!pase) return
    const { color: c, mood: m } = profileRef.current
    void send('hola', { pase, color: c, mood: m, pose: myPoseRef.current })
  }, [send])

  // Cambiar de sala empieza de nuevo la cuenta de reintentos. Va antes que la
  // suscripción a propósito: los dos corren al cambiar de sala.
  useEffect(() => {
    retriesRef.current = 0
  }, [topic])

  // ── Suscripción ───────────────────────────────────────────────────────────
  useEffect(() => {
    // Sin topic (modo individual) no hay nada que montar: el estado ya está en
    // sus valores iniciales y la limpieza de abajo lo devuelve ahí al salir.
    if (!topic) return

    let vivo = true
    let canal: RealtimeChannel | null = null
    let renovacion: ReturnType<typeof setTimeout> | null = null
    let latido: ReturnType<typeof setInterval> | null = null

    const reintentar = () => {
      // Sin canal la sala sigue siendo jugable: se queda como la de siempre.
      setConnected(false)
      // Y se vuelve a intentar con espera creciente. Se rehace el canal
      // entero (subiendo el testigo) en vez de resuscribir este: un canal ya
      // cerrado está desenganchado del socket y `subscribe` sobre él no
      // devuelve ni un estado.
      const espera = Math.min(RESUBSCRIBE_BASE_MS * 2 ** retriesRef.current, RESUBSCRIBE_MAX_MS)
      retriesRef.current += 1
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
      retryTimerRef.current = setTimeout(() => setReconnectNonce((n) => n + 1), espera)
    }

    /** Lo que no se arregla reintentando se cuenta; lo demás, se reintenta. */
    const alFallar = (e: unknown) => {
      if (!vivo) return
      conectandoRef.current = false
      if (e instanceof ErrorZen && e.code === 'ZEN_SUSPENDIDO') {
        setAviso({ tipo: 'suspendido', hasta: e.extra.hasta ?? null, enRevision: Boolean(e.extra.enRevision) })
      } else if (e instanceof ErrorZen && (e.estado === 401 || e.code === 'ZEN_SIN_PERFIL')) {
        setAviso({ tipo: 'sin-sesion', texto: e.message })
      } else {
        reintentar()
        return
      }
      // Fuera de la sala: se queda como la de siempre, en solitario.
      setConnected(false)
      setTodos([])
      todosRef.current = []
      setIsHost(true)
      channelRef.current = null
      if (canal) void supabase.removeChannel(canal)
    }

    const pedirPase = async (llaves: MisLlaves, anterior?: string) => {
      const r = await zenApi.pase({ sala: topic, pestana: getTabId(), llave: llaves.publica, anterior })
      desfaseRef.current = r.ahora - Date.now()
      const yo = JSON.parse(new TextDecoder().decode(deB64(r.pase.split('.')[0]))) as DatosPase
      return { ...r, yo }
    }

    /** El pase dura diez minutos: se renueva con margen, y los demás lo saben al saludar. */
    const programarRenovacion = () => {
      const falta = (sesionRef.current?.yo.exp ?? 0) - ahora()
      renovacion = setTimeout(async () => {
        const s = sesionRef.current
        if (!vivo || !s) return
        try {
          const r = await pedirPase(s.llaves, s.pase)
          if (!vivo) return
          // Otra cuenta en la misma pestaña: es otra persona, entra de cero.
          if (r.id !== s.yo.i) {
            setReconnectNonce((n) => n + 1)
            return
          }
          sesionRef.current = { ...s, yo: r.yo, pase: r.pase }
          cambiarBloqueados(r.bloqueados)
          saludar()
          programarRenovacion()
        } catch (e) {
          if (!vivo) return
          // Un fallo pasajero se vuelve a probar mientras el pase siga valiendo.
          const rechazado = e instanceof ErrorZen && (e.estado === 401 || e.estado === 403)
          if (rechazado || s.yo.exp - ahora() < 30_000) alFallar(e)
          else programarRenovacion()
        }
      }, Math.max(15_000, falta * 0.7))
    }

    /** Quién está: los que se han presentado con un pase bueno, siguen en el canal y dan señales. */
    const recomputar = () => {
      const s = sesionRef.current
      if (!canal || !s) return
      const aqui = presentIds(canal)
      const t = ahora()
      const next: ZenPeer[] = []
      for (const p of s.portero.personas.values()) {
        if (!aqui.has(p.i) || p.exp <= t || t - p.visto > SILENCIO_MS) continue
        next.push({
          id: p.i,
          persona: p.p,
          name: p.n,
          usuario: p.a ?? null,
          color: perfilesRef.current[p.i]?.color ?? COLOR_POR_DEFECTO,
          mood: perfilesRef.current[p.i]?.mood ?? 'neutral',
          joinedAt: p.e,
          // Quien ya estaba en la sala aparece directamente en su sitio, no en el
          // centro para luego desplazarse: eso era el "refresh" al unirse.
          ...(posesRef.current[p.i] ?? initialPoseRef.current(p.i)),
        })
      }
      next.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id))
      todosRef.current = next
      setTodos(next)
      // Anfitrión = quien lleva más tiempo en la sala. Si se va, el siguiente
      // hereda el papel solo, sin que nadie tenga que elegirlo.
      anfitrionRef.current = anfitrionDe([...next.map((p) => ({ i: p.id, e: p.joinedAt })), s.yo])
      setIsHost(anfitrionRef.current === s.yo.i)
    }

    /** Presentarme a quien llega. Todos a la vez serían demasiados mensajes de golpe. */
    const saludarPronto = () => {
      if (saludoRef.current) return
      saludoRef.current = setTimeout(() => {
        saludoRef.current = null
        saludar()
        // Y si hay una nota fijada, que la vea también: se la enseña el anfitrión,
        // con la firma de quien la fijó.
        const nota = notaFirmadaRef.current
        if (nota && anfitrionRef.current === miId()) void send('nota', nota)
      }, 50 + Math.random() * SALUDO_MS)
    }

    const guardarPrueba = (id: string, sobre: Sobre) => {
      const p = pruebasRef.current.get(id)
      if (p) p.sobres = [...p.sobres, sobre].slice(-MAX_PRUEBAS)
    }

    const recibir = ({ de, evento, t, datos, sobre }: Abierto) => {
      const yo = miId()

      switch (evento) {
        case 'hola': {
          perfilesRef.current[de.i] = {
            color: /^#[0-9a-f]{6}$/i.test(String(datos.color)) ? String(datos.color) : COLOR_POR_DEFECTO,
            mood: MOODS.includes(datos.mood as UserMood) ? (datos.mood as UserMood) : 'neutral',
          }
          const pose = leerPose(datos.pose)
          // Si alguien lo lleva en la mano, manda quien lo lleva.
          if (pose && !claimsRef.current[de.i]) posesRef.current[de.i] = pose
          pruebasRef.current.set(de.i, {
            pase: de.pase,
            persona: de.p,
            sobres: pruebasRef.current.get(de.i)?.sobres ?? [],
          })
          recomputar()
          return
        }

        case 'pose': {
          const pose = leerPose(datos)
          if (!pose) return
          const quien = typeof datos.id === 'string' ? datos.id : de.i
          // El muñeco de otro solo lo mueve quien lo tiene agarrado.
          if (quien !== de.i && claimsRef.current[quien]?.byId !== de.i) return
          if (pose.flying) grabActivityRef.current[quien] = Date.now()

          // El canal va con `self: false`, así que una pose con mi propio id solo
          // puede venir de alguien que me tiene agarrado y me está zarandeando.
          if (quien === yo) {
            setForeignPoseOnMe(pose)
            return
          }
          posesRef.current[quien] = pose
          todosRef.current = todosRef.current.map((p) => (p.id === quien ? { ...p, ...pose } : p))
          setTodos(todosRef.current)
          return
        }

        case 'chat': {
          const text = sanitizeChat(String(datos.texto ?? ''))
          if (!text) return
          guardarPrueba(de.i, sobre)
          setMessages((prev) => {
            // Anti-spam del lado que recibe: aunque el emisor se salte su propio
            // límite, aquí se le descarta igual.
            const last = [...prev].reverse().find((x) => x.authorId === de.i)
            if (last && Date.now() - last.at < CHAT_MIN_INTERVAL_MS) return prev
            const msg: Mensaje = { id: `${de.i}-${t}`, authorId: de.i, persona: de.p, name: de.n, text, at: Date.now() }
            return [...prev, msg].slice(-CHAT_HISTORY_LIMIT)
          })
          return
        }

        case 'grab': {
          const targetId = String(datos.targetId ?? '')
          if (!targetId || (targetId === yo && bloqueadosRef.current.has(de.p))) return
          const incoming: ZenClaim = { targetId, byId: de.i, byName: de.n, at: t }
          setClaims((prev) =>
            claimWins(incoming, prev[targetId], ahora()) ? { ...prev, [targetId]: incoming } : prev,
          )
          return
        }

        case 'drop': {
          const targetId = String(datos.targetId ?? '')
          if (claimsRef.current[targetId]?.byId !== de.i) return
          if (targetId === yo) setForeignPoseOnMe(null)
          setClaims((prev) => {
            const next = { ...prev }
            delete next[targetId]
            return next
          })
          return
        }

        case 'pin': {
          const text = sanitizeChat(String(datos.texto ?? '')).slice(0, PIN_MAX_LENGTH)
          if (text) guardarPrueba(de.i, sobre)
          notaFirmadaRef.current = text ? { sobre, pase: de.pase } : null
          setPinned(text ? { text, byName: de.n, at: t, persona: de.p } : null)
          return
        }

        // La nota que ya estaba fijada cuando llegué: la trae el anfitrión, pero
        // vale la firma de quien la escribió.
        case 'nota': {
          if (de.i !== anfitrionRef.current || notaFirmadaRef.current) return
          void sesionRef.current?.portero.abrirReenviado(datos.sobre, datos.pase, 'pin').then((r) => {
            const text = r ? sanitizeChat(String(r.datos.texto ?? '')).slice(0, PIN_MAX_LENGTH) : ''
            if (!vivo || !r || !text || notaFirmadaRef.current) return
            notaFirmadaRef.current = { sobre: datos.sobre as Sobre, pase: String(datos.pase) }
            setPinned({ text, byName: r.autor.n, at: r.t, persona: r.autor.p })
          })
          return
        }

        // El reloj y el gato, solo del anfitrión. También si lo tengo bloqueado:
        // son números, y sin ellos mi reloj iría por libre.
        case 'cat': {
          if (de.i !== anfitrionRef.current) return
          if (typeof datos.x !== 'number' || typeof datos.y !== 'number') return
          catPoseRef.current = {
            x: datos.x,
            y: datos.y,
            flip: Boolean(datos.flip),
            sleeping: Boolean(datos.sleeping),
            at: t,
          }
          return
        }

        case 'timer': {
          if (de.i !== anfitrionRef.current) return
          if (typeof datos.timeRemaining !== 'number' || !datos.phase) return
          setRemoteTimer({
            phase: datos.phase as TimerPhase,
            timeRemaining: datos.timeRemaining,
            cycle: Number(datos.cycle) || 1,
            running: Boolean(datos.running),
            preset: (datos.preset ?? 'classic') as ZenPreset,
            studyDuration: Number(datos.studyDuration) || 25 * 60,
            breakDuration: Number(datos.breakDuration) || 5 * 60,
            at: t,
          })
        }
      }
    }

    const alSalirAlguien = () => {
      const s = sesionRef.current
      if (!canal || !s) return
      // Reconectar llega al resto como una salida seguida de una entrada: solo
      // estalla el muñeco de quien de verdad ya no está.
      const stillHere = presentIds(canal)
      const gone = todosRef.current.filter((p) => !stillHere.has(p.id))
      if (gone.length) {
        const ids = gone.map((p) => p.id)
        setLeaving((prev) => [...prev, ...gone.filter((p) => !bloqueadosRef.current.has(p.persona))])
        for (const id of ids) s.portero.olvidar(id)
        popTimersRef.current.push(
          setTimeout(() => {
            setLeaving((prev) => prev.filter((p) => !ids.includes(p.id)))
            for (const id of ids) if (!s.portero.personas.has(id)) delete posesRef.current[id]
          }, POP_DURATION_MS),
        )
      }
      recomputar()
      // Al irse alguien de verdad, se sueltan los muñecos que tuviera agarrados.
      setClaims((prev) => {
        const quedan = Object.entries(prev).filter(([, c]) => c.byId === s.yo.i || stillHere.has(c.byId))
        if (quedan.length === Object.keys(prev).length) return prev
        const mio = prev[s.yo.i]
        if (mio && mio.byId !== s.yo.i && !stillHere.has(mio.byId)) setForeignPoseOnMe(null)
        return Object.fromEntries(quedan)
      })
    }

    const montar = async () => {
      const llaves = await getLlaves()
      // Con el pase anterior de esta misma sala, una caída de la red no te quita la antigüedad.
      const previa = sesionRef.current
      const r = await pedirPase(llaves, previa?.yo.s === topic ? previa.pase : undefined)
      const servidor = await llaveDelServidor(r.servidor)
      // El canal es privado: Realtime decide quién entra por la sesión.
      await supabase.realtime.setAuth()
      if (!vivo) return

      const portero = new Portero(topic, servidor, r.id, ahora)
      sesionRef.current = { yo: r.yo, pase: r.pase, llaves, portero }
      anfitrionRef.current = r.id
      setIdDelPase(r.id)
      setAviso(null)
      cambiarBloqueados(r.bloqueados)

      const channel = supabase.channel(topic, {
        config: { private: true, presence: { key: r.id }, broadcast: { self: false } },
      })
      canal = channel
      channelRef.current = channel

      channel.on('presence', { event: 'sync' }, recomputar)
      channel.on('presence', { event: 'join' }, ({ key }) => {
        if (key !== r.id) saludarPronto()
      })
      channel.on('presence', { event: 'leave' }, alSalirAlguien)
      channel.on('broadcast', { event: 'zen' }, ({ payload }) => {
        void portero.abrir(payload).then((m) => {
          if (m && vivo) recibir(m)
        })
      })

      channel.subscribe((status) => {
        if (!vivo) return
        conectandoRef.current = false
        if (status === 'SUBSCRIBED') {
          retriesRef.current = 0
          setConnected(true)
          // La presencia solo dice que esta pestaña está: quién es va en el pase.
          void channel.track({ v: 1 })
          saludar()
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          reintentar()
        }
      })

      programarRenovacion()
      latido = setInterval(saludar, LATIDO_MS)
    }

    conectandoRef.current = true
    montar().catch(alFallar)

    // Alguien puede quedarse en la presencia sin dar señales (se cayó, o su pase
    // caducó y no se lo renovaron): se le quita al revisar.
    const revision = setInterval(() => {
      const t = ahora()
      const fantasma = todosRef.current.some((p) => {
        const de = sesionRef.current?.portero.personas.get(p.id)
        return !de || de.exp <= t || t - de.visto > SILENCIO_MS
      })
      if (fantasma) recomputar()
    }, CLAIM_SWEEP_MS)

    // Al salir de la sala (o al cambiar de canal) no queda rastro: ni mensajes,
    // ni agarres, ni compañeros.
    return () => {
      vivo = false
      conectandoRef.current = false
      if (renovacion) clearTimeout(renovacion)
      if (latido) clearInterval(latido)
      clearInterval(revision)
      if (saludoRef.current) clearTimeout(saludoRef.current)
      saludoRef.current = null
      channelRef.current = null
      posesRef.current = {}
      perfilesRef.current = {}
      pruebasRef.current = new Map()
      notaFirmadaRef.current = null
      todosRef.current = []
      setConnected(false)
      setAviso(null)
      setIsHost(true)
      setTodos([])
      setLeaving([])
      setPinned(null)
      setMessages([])
      setClaims(() => ({}))
      setForeignPoseOnMe(null)
      setRemoteTimer(null)
      catPoseRef.current = null
      for (const t of popTimersRef.current) clearTimeout(t)
      popTimersRef.current = []
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
      retryTimerRef.current = null
      if (canal) void supabase.removeChannel(canal)
    }
  }, [topic, ahora, miId, send, saludar, setClaims, cambiarBloqueados, reconnectNonce])

  // Barrido de agarres muertos.
  //
  // Si quien te tiene agarrado se cae, cierra la pestaña de golpe o pierde la
  // red, nunca llega su "drop". Sin esto el agarre quedaba vivo para siempre:
  // tu cliente dejaba de publicar tu posición y tu muñeco se quedaba congelado
  // en la pantalla de todos, sin arreglo salvo recargar.
  useEffect(() => {
    if (!connected) return
    const id = setInterval(() => {
      const now = Date.now()
      setClaims((prev) => {
        const next: Record<string, ZenClaim> = {}
        let changed = false
        for (const [target, claim] of Object.entries(prev)) {
          const vivo = Math.max(claim.at - desfaseRef.current, grabActivityRef.current[target] ?? 0)
          if (claim.byId !== myId && now - vivo > CLAIM_TTL_MS) {
            changed = true
            delete grabActivityRef.current[target]
            if (target === myId) setForeignPoseOnMe(null)
            continue
          }
          next[target] = claim
        }
        return changed ? next : prev
      })
    }, CLAIM_SWEEP_MS)
    return () => clearInterval(id)
  }, [connected, myId, setClaims])

  // El navegador estrangula los temporizadores de las pestañas en segundo
  // plano, así que Realtime pierde el latido y el servidor acaba cerrando el
  // canal. Al volver a la pestaña se reconstruye en el acto en vez de esperar
  // al siguiente reintento.
  useEffect(() => {
    if (!topic || aviso) return
    function onVisible() {
      if (document.visibilityState !== 'visible' || conectandoRef.current) return
      if (channelRef.current?.state === 'joined') return
      retriesRef.current = 0
      setReconnectNonce((n) => n + 1)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [topic, aviso])

  // Volver a presentarse cuando cambia el color o el humor, con antirrebote.
  //
  // Sin él, pasar rápido por los colores del editor emitía un mensaje por
  // clic; la ráfaga superaba el límite de tasa de Realtime y el canal se caía,
  // dejando la sala en "Sin conexión". Nadie necesita ver el color intermedio
  // mientras eliges, así que basta con emitir el que quede al parar.
  useEffect(() => {
    if (!connected) return
    const timer = setTimeout(saludar, PROFILE_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [connected, saludar, color, mood])

  // ── Acciones ──────────────────────────────────────────────────────────────

  const publishPose = useCallback(
    (pose: ZenPose, force = false) => {
      myPoseRef.current = pose
      const now = Date.now()
      if (!force && now - lastPoseSentRef.current < POSE_THROTTLE_MS) return
      lastPoseSentRef.current = now
      void send('pose', pose)
    },
    [send],
  )

  /** Publica la posición de un muñeco ajeno mientras lo tienes agarrado. */
  const publishPoseFor = useCallback(
    (targetId: string, pose: ZenPose) => {
      void send('pose', { id: targetId, ...pose })
    },
    [send],
  )

  const sendChat = useCallback(
    (raw: string): boolean => {
      const text = sanitizeChat(raw)
      if (!text) return false
      const now = Date.now()
      if (now - lastChatAtRef.current < CHAT_MIN_INTERVAL_MS) return false
      lastChatAtRef.current = now

      const id = miId()
      const msg: Mensaje = { id: `${id}-${now}`, authorId: id, persona: '', name: profileRef.current.name, text, at: now }
      // El propio mensaje se pinta en local: el canal va con `self: false`.
      setMessages((prev) => [...prev, msg].slice(-CHAT_HISTORY_LIMIT))
      void send('chat', { texto: text })
      return true
    },
    [miId, send],
  )

  /** Intenta agarrar un muñeco. Devuelve false si ya lo tiene otro. */
  const claim = useCallback(
    (targetId: string): boolean => {
      const id = miId()
      const now = ahora()
      const current = claimsRef.current[targetId]
      if (current && current.byId !== id && now - current.at <= CLAIM_TTL_MS) return false

      const mine: ZenClaim = { targetId, byId: id, byName: profileRef.current.name, at: now }
      setClaims((prev) => ({ ...prev, [targetId]: mine }))
      void send('grab', { targetId })
      return true
    },
    [ahora, miId, send, setClaims],
  )

  const releaseClaim = useCallback(
    (targetId: string) => {
      setClaims((prev) => {
        const cur = prev[targetId]
        if (!cur || cur.byId !== miId()) return prev
        const next = { ...prev }
        delete next[targetId]
        return next
      })
      void send('drop', { targetId })
    },
    [miId, send, setClaims],
  )

  const publishTimer = useCallback(
    (snapshot: Omit<ZenTimerSnapshot, 'at'>) => {
      void send('timer', snapshot)
    },
    [send],
  )

  /** El anfitrión emite dónde anda el gato; el resto solo lo reproduce. */
  const getCatPose = useCallback(() => catPoseRef.current, [])

  // Cada mensaje cuenta una vez por persona de la sala, y en el plan gratuito
  // Realtime corta a partir de 100 por segundo en TODO el proyecto, Versus
  // incluido. Cuanta más gente, más despacio se emite: el gato se mueve igual de
  // suave, porque quien lo ve interpola.
  const publishCat = useCallback(
    (pose: ZenCatPose) => {
      const now = Date.now()
      const cada = Math.min(Math.max(70 * (todosRef.current.length + 1), 200), 1000)
      if (now - lastCatSentRef.current < cada - 20) return
      lastCatSentRef.current = now
      void send('cat', pose)
    },
    [send],
  )

  const pin = useCallback(
    (raw: string) => {
      const text = sanitizeChat(raw).slice(0, PIN_MAX_LENGTH)
      const pase = sesionRef.current?.pase
      setPinned(text ? { text, byName: profileRef.current.name, at: Date.now(), persona: '' } : null)
      notaFirmadaRef.current = null
      void send('pin', { texto: text }).then((sobre) => {
        if (sobre && pase && text) notaFirmadaRef.current = { sobre, pase }
      })
    },
    [send],
  )

  const unpin = useCallback(() => pin(''), [pin])

  const toggleMute = useCallback((peerId: string) => {
    setMutedIds((prev) =>
      prev.includes(peerId) ? prev.filter((x) => x !== peerId) : [...prev, peerId],
    )
  }, [])

  /** Deja de ver a esa persona, ya y en las próximas salas. Lanza si no se pudo guardar. */
  const bloquear = useCallback(
    async (peerId: string) => {
      const persona = pruebasRef.current.get(peerId)?.persona
      if (!persona) return
      cambiarBloqueados([...bloqueadosRef.current, persona])
      await zenApi.bloquear(persona)
    },
    [cambiarBloqueados],
  )

  const desbloquear = useCallback(
    async (persona: string) => {
      await zenApi.desbloquear(persona)
      cambiarBloqueados([...bloqueadosRef.current].filter((p) => p !== persona))
    },
    [cambiarBloqueados],
  )

  /** Denuncia a alguien de la sala, con sus últimos mensajes, y deja de verlo. Sirve aunque
   *  acabe de irse. Lanza con el motivo si el servidor no la acepta. */
  const denunciar = useCallback(
    async (peerId: string, motivo: MotivoDenuncia, detalle: string) => {
      const prueba = pruebasRef.current.get(peerId)
      const miPase = sesionRef.current?.pase
      if (!prueba || !miPase) throw new Error('Esa persona ya no está en tu sala')
      await zenApi.denunciar({ pase: prueba.pase, miPase, motivo, detalle, mensajes: prueba.sobres })
      cambiarBloqueados([...bloqueadosRef.current, prueba.persona])
    },
    [cambiarBloqueados],
  )

  const visibleMessages = useMemo(
    () => messages.filter((m) => !mutedIds.includes(m.authorId) && !bloqueados.has(m.persona)),
    [messages, mutedIds, bloqueados],
  )
  const peers = useMemo(() => todos.filter((p) => !bloqueados.has(p.persona)), [todos, bloqueados])

  // OJO al consumir esto: este objeto cambia de identidad en cada render. NO lo
  // metas entero en las dependencias de un efecto — depende de campos concretos
  // (`room.isHost`, `room.connected`) o de los callbacks, que sí son estables.
  // Ponerlo entero hacía que el anfitrión reemitiera en cada render hasta
  // inundar el canal y tumbar la presencia de la sala.
  return {
    myId,
    connected,
    aviso,
    peers,
    leaving,
    pinned: pinned && !bloqueados.has(pinned.persona) ? pinned : null,
    getCatPose,
    messages: visibleMessages,
    claims,
    isHost,
    remoteTimer,
    mutedIds,
    foreignPoseOnMe,
    /** Cada cuánto emitir un muñeco por los aires, según la gente que haya (ver publishCat). */
    flightThrottleMs: Math.min(Math.max(25 * (todos.length + 1), 45), 400),
    publishPose,
    publishPoseFor,
    publishCat,
    pin,
    unpin,
    sendChat,
    claim,
    releaseClaim,
    publishTimer,
    toggleMute,
    bloquear,
    desbloquear,
    denunciar,
  }
}
