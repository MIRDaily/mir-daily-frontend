'use client'

/* Una sala de Versus, de la espera al podio. Aquí se decide qué pantalla toca y se dirige la pista: en la
   espera, cada uno en su calle; al empezar, se abre a pantalla completa para la salida (pista/salida.ts), que
   espera a quien aún esté cargando, y se recoge en el marcador; y al acabar, el mismo lienzo cuenta el podio. */

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useVersusRoom } from '@/hooks/useVersusRoom'
import { guardaCronica, leeCronica } from '@/lib/versus/cronica'
import { advanceRoom, avisaListo, leaveRoom } from '@/lib/versus/queries'
import { callesLibres, esRevancha, fichaDe, modoDeSala, rondaDe, type Marca, type ModoJugable } from '@/lib/versus/reglas'
import type { VersusPhase, VersusRoom as Sala } from '@/lib/versus/types'
import { useHeaderUI } from '@/providers/HeaderUIProvider'
import AvisosPresencia from './AvisosPresencia'
import { useEscenario } from './EscenaVersus'
import FinalVersus from './FinalVersus'
import PartidaVersus from './PartidaVersus'
import SalaEspera from './SalaEspera'
import { Aviso, Dialogo, Ms, useSonido, useTareas } from './piezas'
import { queToca } from './pista/caidas'
import { Puertas } from './pista/puertas'
import { ruidosDeSalida } from './pista/ruidos'
import { CUENTA_MS, DESTAPA_MS, Salida, juegoTraido, traeJuego } from './pista/salida'
import { CORTOS, corta, dePartida, preparaSonidos, vigilaSonido } from './pista/sonido'

type Conexion = ReturnType<typeof useVersusRoom>

export default function VersusRoom({ pin }: { pin: string }) {
  const router = useRouter()
  const escenario = useEscenario()
  const c = useVersusRoom(pin)
  const { room, playerId, loading, closed, error, joinError } = c

  // Sin nombre de usuario no se puede jugar. Quien llega con el enlace se salta el formulario de la portada.
  useEffect(() => {
    if (joinError?.code === 'USERNAME_REQUIRED') router.push('/onboarding')
  }, [joinError, router])

  // Al saltar a la revancha, el router reutiliza esta pantalla con otro código: hasta que llega la sala nueva,
  // lo que hay es de la anterior.
  const deOtra = room !== null && room.pin !== pin
  const tarde = playerId === null && room !== null && !deOtra && room.status !== 'lobby'
  const sinSala = closed || tarde || (!loading && !deOtra && (error !== null || room === null))
  useEffect(() => {
    if (sinSala) escenario?.viaja(null)
  }, [sinSala, escenario])

  const volver = (
    <button type="button" className="vs-gh" onClick={() => router.push('/versus')}>
      Volver a Versus
    </button>
  )
  if (closed) {
    return (
      <Aviso icono="door_front" titulo="La sala se ha cerrado" botones={volver}>
        El anfitrión ha salido. Podéis seguir en otra: abre tú una y pásales el código.
      </Aviso>
    )
  }
  if (tarde) {
    return (
      <Aviso icono="sprint" titulo="Esta partida ya ha empezado" botones={volver}>
        A mitad de carrera no se entra. Pídeles el código de la siguiente o abre tú una sala.
      </Aviso>
    )
  }
  if (sinSala) {
    return (
      <Aviso
        icono="wifi_off"
        titulo="No se ha podido abrir la sala"
        botones={
          <>
            <button type="button" className="vs-bt" onClick={() => void c.refresh()}>
              <Ms>refresh</Ms>Probar otra vez
            </button>
            {volver}
          </>
        }
      >
        {error ?? 'Puede ser la conexión, o que el código haya caducado.'}
      </Aviso>
    )
  }
  if (!room || deOtra) {
    return (
      <main className="vs-app vs-abriendo" aria-busy="true">
        <p role="status">Abriendo la sala…</p>
      </main>
    )
  }
  // Otra sala, otra partida: nada de la anterior vale.
  return <SalaViva key={room.id} pin={pin} sala={room} c={c} />
}

type Vista = 'sala' | 'partida' | 'final'
const vistaDe = (fase: VersusPhase | null, sala: Sala): Vista =>
  !fase || sala.status === 'lobby' ? 'sala' : fase.event === 'ended' ? 'final' : 'partida'

function SalaViva({ pin, sala, c }: { pin: string; sala: Sala; c: Conexion }) {
  const router = useRouter()
  const escenario = useEscenario()
  const { setHidden } = useHeaderUI()
  const { phase: fase, preparing: preparando, players: jugadores, playerId: yo, clockOffset: desfase, isHost, refresh } = c

  const toca = vistaDe(fase, sala)
  const [vista, setVista] = useState<Vista>(toca)
  const [entro] = useState<Vista>(toca)
  const [saliendo, setSaliendo] = useState(false)
  const [preguntaSalir, setPreguntaSalir] = useState(false)

  /** Ya ha llegado algo de la partida: el arranque no se ha perdido. */
  const arrancada = useRef(false)
  useEffect(() => {
    arrancada.current = fase !== null || preparando !== null
  }, [fase, preparando])

  // ── El modo ──
  // Se fija en /start y no viaja con las fases: hasta que llega el refresco, manda lo que se sabe de primera
  // mano, que es lo que mandaste tú o lo que anunció el anfitrión.
  const [empezado, setEmpezado] = useState<ModoJugable | null>(null)
  const deLaSala = modoDeSala(sala.mode, jugadores)
  const alSalir = fase?.event === 'question' && fase.idx === 0 && deLaSala === 'classic'
  const modo: ModoJugable = alSalir ? (empezado ?? c.draft?.mode ?? deLaSala) : deLaSala
  const vidas = Math.max(1, sala.config?.lives ?? 1, ...jugadores.map((j) => j.lives ?? 0))

  // ── Lo que ha pasado en la partida ──
  const [cronica, setCronica] = useState(() => leeCronica(sala.id))
  if (fase?.event === 'reveal' && !cronica.rondas.some((r) => r.idx === fase.idx)) {
    const r = rondaDe(fase, yo)
    if (r) setCronica({ ...cronica, rondas: [...cronica.rondas, r].sort((a, b) => a.idx - b.idx) })
  }
  useEffect(() => {
    if (cronica.rondas.length) guardaCronica(sala.id, cronica)
  }, [cronica, sala.id])
  const alMarcar = useCallback((marca: Record<string, Marca>) => setCronica((x) => ({ ...x, marca })), [])

  // ── Pedir que avance ──
  // Cuando vence el plazo de la fase, este cliente lo pide UNA vez. El servidor decide si de verdad toca, así
  // que si varios lo piden a la vez solo uno provoca el cambio. El azar evita que lleguen todos en el mismo ms.
  const pedida = useRef<string | null>(null)
  useEffect(() => {
    if (!fase || fase.event === 'ended') return
    const clave = `${fase.event}:${fase.idx}`
    if (pedida.current === clave) return
    const id = window.setTimeout(
      () => {
        pedida.current = clave
        // Que falle no rompe nada: queda el barrido del servidor.
        void advanceRoom(pin).catch(() => {})
      },
      Math.max(0, fase.endsAt - Date.now() - desfase + Math.random() * 400),
    )
    return () => window.clearTimeout(id)
  }, [fase, pin, desfase])

  // Lo mismo con la espera a quien está cargando, que también tiene su tope.
  const topeEspera = preparando?.until ?? null
  useEffect(() => {
    if (topeEspera === null) return
    const id = window.setTimeout(() => void advanceRoom(pin).catch(() => {}), Math.max(0, topeEspera - Date.now() - desfase + 150 + Math.random() * 400))
    return () => window.clearTimeout(id)
  }, [topeEspera, pin, desfase])

  // ── Traer el juego ──
  // En la sala de espera es donde hay tiempo. Mientras, se le dice al servidor que se está en ello, para que no
  // ponga la primera pregunta con la salida a medio descargar; y al acabar, que ya está. En la revancha no hay
  // nada que traer ni que decir.
  const salida = useRef<Salida | null>(null)
  const [traido, setTraido] = useState(juegoTraido)
  const enGuardia = sala.mode === 'survival' || c.draft?.mode === 'survival'
  const guardiaRef = useRef(enGuardia)
  useEffect(() => {
    guardiaRef.current = enGuardia
  }, [enGuardia])
  useEffect(() => {
    if (yo === null || entro !== 'sala' || juegoTraido()) return
    let vivo = true
    const cargando = avisaListo(pin, false).catch(() => {})
    const listo = async () => {
      // El aviso de antes tiene que haber llegado primero. Si este se pierde, la sala espera el tope: se insiste.
      await cargando
      for (let i = 0; vivo && i < 3; i++) {
        try {
          return await avisaListo(pin, true)
        } catch {
          await new Promise((ok) => window.setTimeout(ok, 700))
        }
      }
    }
    void traeJuego(guardiaRef.current ? queToca(pin, 0, 3) : []).then(() => {
      if (!vivo) return
      setTraido(true)
      if (salida.current) salida.current.cuandoSeVea(() => void listo())
      else void listo()
    })
    return () => {
      vivo = false
    }
  }, [pin, yo, entro])

  // ── La pista ──
  const enPista = jugadores.map((j) => ({ id: j.id, nombre: j.nickname, avatar: j.avatarId, conectado: j.connected && !j.left, anfitrion: j.id === c.hostPlayerId, bot: j.isBot }))
  const clavePista = JSON.stringify(enPista)
  const primera = fase?.event === 'question' && fase.idx === 0 ? fase : null
  const haySalida = primera !== null && vista === 'sala'
  /** Ya se ha pulsado Empezar: la sala se queda como está debajo de la salida. */
  const saliendoYa = haySalida || (preparando !== null && vista === 'sala')

  useEffect(() => {
    if (!escenario || vista !== 'sala' || saliendoYa) return
    salida.current?.limpia()
    salida.current = null
    escenario.ajusta({ lineaSala: 0.5 })
    escenario.tensa(0)
    if (escenario.estadio.escena !== 'calienta') escenario.pon('calienta')
    escenario.viaja('sala', { dur: 760 })
  }, [escenario, vista, saliendoYa])

  useEffect(() => {
    if (!escenario || vista !== 'sala') return
    const l = JSON.parse(clavePista) as typeof enPista
    escenario.pista(l, yo, { libres: saliendoYa ? 0 : callesLibres(l.length), deGolpe: saliendoYa })
    if (traido && !saliendoYa && !escenario.quieto) Puertas.ensaya(escenario.estadio)
  }, [escenario, vista, clavePista, yo, saliendoYa, traido])

  // El modo y las vidas pueden llegar con la salida ya empezada.
  useEffect(() => {
    escenario?.ajusta({ modo, vidas: modo === 'survival' ? vidas : 0, regla: fichaDe(modo).regla })
  }, [escenario, modo, vidas])

  // La salida. Primero, si lo hay, el paso «preparando»: la pista se abre a pantalla completa, corren hasta las
  // puertas y allí esperan a quien falte.
  const dice = useRef<HTMLParagraphElement>(null)
  const [revancha] = useState(() => esRevancha(sala.config))
  const nuevaSalida = useCallback(
    (e: NonNullable<typeof escenario>, cierra: number, tope: number | null, delante: boolean) =>
      new Salida(e, {
        yo,
        cierra,
        tope,
        delante,
        dice: (msj) => {
          if (dice.current) dice.current.textContent = msj
        },
      }),
    [yo],
  )
  useEffect(() => {
    if (!preparando || !escenario || vista !== 'sala' || primera) return
    salida.current ??= nuevaSalida(escenario, preparando.from - desfase, preparando.until - desfase, preparando.from - preparando.serverNow > 700)
    salida.current.llegan(preparando.loading, jugadores)
  }, [preparando, escenario, vista, primera, desfase, jugadores, nuevaSalida])
  useEffect(() => () => salida.current?.limpia(), [])

  // Y cuando ya hay hora, «¡Listos!» y «¡Ya!». Debajo se cambia de pantalla y, un momento antes de la primera
  // pregunta, se destapa. Si no hay muñecos, o el servidor no sabe esperar, la cuenta entera es en la pista.
  const vistaSalida = useRef(false)
  const tareas = useTareas()
  useEffect(() => {
    if (!primera || vistaSalida.current || vista !== 'sala') return
    vistaSalida.current = true
    const falta = primera.startsAt - Date.now() - desfase
    if (!escenario || falta < 900) {
      salida.current?.limpia()
      escenario?.viaja(null)
      tareas.en(0, () => setVista('partida'))
      return
    }
    const empieza = Date.now() + falta
    if (!salida.current && revancha && Puertas.lista) {
      salida.current = nuevaSalida(escenario, empieza - CUENTA_MS, null, false)
      salida.current.llegan([], jugadores)
    }
    // No se anulan al cambiar de pantalla: son la misma salida.
    tareas.en(falta / 2, () => setVista('partida'))
    if (salida.current?.suelta(empieza)) {
      // La bata lo ha dejado todo blanco: se funde sin moverse, y luego se guarda en su sitio.
      tareas.en(falta - DESTAPA_MS, () => escenario.viaja('llena', { dur: 210, op: 0, abierto: 1 }))
      tareas.en(falta + 120, () => escenario.viaja('carrera', { dur: 1, op: 0, abierto: 1 }))
      return
    }
    // Si ya estaban agachados esperando, no se levantan para volver a agacharse.
    if (!salida.current) {
      escenario.tensa(0)
      escenario.ajusta({ yaVidas: escenario.estadio.vidasSala > 0 })
    }
    escenario.pon('salida', {}, (CUENTA_MS - falta) / 1000)
    escenario.viaja('llena', { dur: Math.min(520, falta / 3), abierto: 1 })
    tareas.en(falta - 340, () => escenario.viaja('carrera', { dur: 420, op: 0, abierto: 1 }))
  }, [primera, escenario, vista, desfase, tareas, revancha, nuevaSalida, jugadores])

  // Lo demás cambia en cuanto toca.
  useEffect(() => {
    if (toca === vista || (toca === 'partida' && vista === 'sala' && haySalida)) return
    const id = window.setTimeout(() => {
      if (toca === 'partida') escenario?.viaja(null)
      setVista(toca)
      window.scrollTo(0, 0)
    }, 0)
    return () => window.clearTimeout(id)
  }, [toca, vista, haySalida, escenario])

  // Jugando no hay cabecera: el sitio es para la pregunta. Tampoco en el final, que ocupa la ventana.
  useEffect(() => {
    setHidden(vista !== 'sala')
    if (vista === 'partida') window.scrollTo(0, 0)
    return () => setHidden(false)
  }, [vista, setHidden])

  // ── El sonido ──
  // Desde que se entra hasta el podio, que lleva el suyo. En la sala se piden los sonidos cortos.
  const sonido = useSonido()
  const jugando = vista !== 'final'
  useEffect(() => {
    if (jugando) return vigilaSonido()
  }, [jugando])
  useEffect(() => {
    if (jugando && sonido) preparaSonidos(dePartida(CORTOS))
  }, [jugando, sonido])
  useEffect(() => {
    if (escenario && !escenario.quieto && entro === 'sala') return escenario.alPaso(ruidosDeSalida(escenario))
  }, [escenario, entro])
  useEffect(() => () => corta(0.2), [])

  // ── Irse ──
  const otros = jugadores.filter((j) => j.id !== yo && !j.left).length
  async function salir() {
    setSaliendo(true)
    try {
      await leaveRoom(pin)
    } catch {
      // Salir nunca debe dejar a nadie atrapado en la pantalla.
    }
    router.push('/versus')
  }
  function pideSalir() {
    if (saliendo) return
    // En la espera, un invitado o el anfitrión a solas no le estropean nada a nadie.
    if (vista === 'sala' && (!isHost || otros === 0)) void salir()
    else setPreguntaSalir(true)
  }

  return (
    <>
      {vista === 'sala' ? (
        <SalaEspera
          sala={sala}
          jugadores={jugadores}
          yo={yo}
          mando={isHost}
          anfitrion={c.hostPlayerId}
          conectado={c.connected}
          borrador={c.draft}
          anuncia={c.publishDraft}
          soloMiras={yo === null && c.joinError ? c.joinError.message : null}
          saliendo={saliendoYa}
          alEmpezar={(m) => {
            setEmpezado(m)
            // Si el arranque se perdiera por el camino, se pregunta.
            window.setTimeout(() => {
              if (!arrancada.current) void refresh()
            }, 2500)
          }}
          alSalir={pideSalir}
        />
      ) : vista === 'partida' && fase && fase.event !== 'ended' ? (
        <PartidaVersus
          pin={pin}
          fase={fase}
          jugadores={jugadores}
          yo={yo}
          modo={modo}
          vidas={vidas}
          progreso={c.progress}
          restaurada={c.restored}
          desfase={desfase}
          rondas={cronica.rondas}
          marcaGuardada={cronica.marca}
          alMarcar={alMarcar}
          alSalir={pideSalir}
          conectado={c.connected}
        />
      ) : vista === 'final' && fase?.event === 'ended' ? (
        <FinalVersus pin={pin} fase={fase} jugadores={jugadores} yo={yo} modo={modo} vidas={vidas} rondas={cronica.rondas} desfase={desfase} sinCeremonia={entro === 'final'} />
      ) : null}

      <p ref={dice} className="sr-only" role="status" />
      <AvisosPresencia jugadores={jugadores} yo={yo} mando={isHost} enSala={vista === 'sala'} />

      {preguntaSalir ? (
        vista === 'sala' ? (
          <Dialogo titulo="Cerrar la sala" si="Cerrar sala" no="Quedarme" alNo={() => setPreguntaSalir(false)} alSi={() => void salir()}>
            Se cierra también para {otros === 1 ? 'la persona que está' : `las ${otros} personas que están`} dentro.
          </Dialogo>
        ) : (
          <Dialogo titulo="Salir de la partida" si="Salir" no="Seguir jugando" alNo={() => setPreguntaSalir(false)} alSi={() => void salir()}>
            La partida sigue sin ti. Lo que llevas se queda en el marcador.
          </Dialogo>
        )
      ) : null}
    </>
  )
}
