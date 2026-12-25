'use client'

/* La partida: la barra de arriba con el reloj, la pregunta y la carrera.

   Aquí no se decide nada: se cuenta lo que manda el servidor. El orden en el que se cuenta sí es de esta
   pantalla. Al destapar una pregunta, primero se ve la solución; luego corre la pista y se rompen los
   corazones; y, si alguien cae, su viñeta (o, si caen cuatro o más, una escena para todos). */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSessionHighlights } from '@/components/simulacro/HighlightableStatement'
import { prefiereQuieto } from '@/lib/animaciones/preferencia'
import { submitAnswer, voteContinue } from '@/lib/versus/queries'
import { fueLaRed } from '@/lib/versus/reintento'
import {
  avisoDeCaida,
  avisoDeCaidaConjunta,
  carreraTras,
  cifra,
  comoVas,
  conSigno,
  fichaDe,
  marcaInicial,
  puntosDe,
  valeAhora,
  salvados,
  vidasTras,
  type Marca,
  type ModoJugable,
  type Ronda,
} from '@/lib/versus/reglas'
import type {
  VersusPhase,
  VersusPlayer,
  VersusQuestionEvent,
  VersusRestoredAnswer,
  VersusRevealEvent,
  VersusRoundContent,
} from '@/lib/versus/types'
import { Ascensor } from './pista/ascensor'
import { aspectoDe, botDe } from './pista/medico'
import { preparaCaidas, queToca } from './pista/caidas'
import { DESDE as DESDE_JUNTOS, conjuntaDe, preparaConjunta } from './pista/conjuntas'
import { salasPara } from './pista/ruidos'
import { FINAL, dePartida, preparaSonidos, suena, traeSonidos } from './pista/sonido'
import CaidaVersus, { type EscenaCaida } from './CaidaVersus'
import CarreraVersus from './CarreraVersus'
import { useEscenario } from './EscenaVersus'
import { pideFoto } from './FotoPregunta'
import RondaVersus, { type MiRespuesta } from './RondaVersus'
import { BotonSonido, Cara, Ms, useEnHora, useHaLlegado, useSonido, useTareas } from './piezas'

export type FaseDeRonda = Exclude<VersusPhase, { event: 'ended' }>

type Props = {
  pin: string
  fase: FaseDeRonda
  jugadores: VersusPlayer[]
  yo: string | null
  modo: ModoJugable
  /** Guardia: con cuántas vidas se repartió. */
  vidas: number
  progreso: { answered: number; total: number } | null
  restaurada: VersusRestoredAnswer | null
  desfase: number
  rondas: Ronda[]
  /** El marcador que ya se llevaba, si se ha recargado a mitad. */
  marcaGuardada: Record<string, Marca> | null
  alMarcar: (m: Record<string, Marca>) => void
  alSalir: () => void
  conectado: boolean
}

const estrecha = () => window.innerWidth <= 900
const contenidoDe = (f: FaseDeRonda): VersusRoundContent | null => (f.options ? (f as VersusRoundContent) : null)

export default function PartidaVersus(p: Props) {
  const { pin, fase, jugadores, yo, modo, vidas, progreso, restaurada, desfase, rondas, alMarcar } = p
  const escenario = useEscenario()
  const guardia = modo === 'survival'
  const pregunta = contenidoDe(fase)
  const revelado = fase.event === 'reveal' ? fase : null

  // ── Tu respuesta ──
  const [mia, setMia] = useState<MiRespuesta | null>(null)
  const [enviando, setEnviando] = useState(false)
  const respuesta = useMemo((): MiRespuesta | null => {
    if (mia?.idx === fase.idx) return mia
    // Al recargar, lo que ya se había respondido lo dice el servidor.
    if (restaurada?.idx === fase.idx) return { idx: fase.idx, elegida: restaurada.selected, tardo: null }
    const r = fase.event === 'reveal' ? fase.results.find((x) => x.playerId === yo) : undefined
    return r ? { idx: fase.idx, elegida: r.selected, tardo: r.msTaken } : null
  }, [mia, restaurada, fase, yo])

  // ── El marcador ──
  const [marca, setMarca] = useState<Record<string, Marca>>(() =>
    fase.event === 'reveal' ? carreraTras(fase, jugadores, modo) : (p.marcaGuardada ?? marcaInicial(jugadores)),
  )
  const [contada, setContada] = useState(() => (fase.event === 'reveal' ? fase.idx : -1))
  const [ganados, setGanados] = useState<{ ronda: number; de: Record<string, number> } | null>(null)
  const [heridos, setHeridos] = useState<string[]>([])
  // Guardia: han fallado todos con la última vida, y se la devuelven. Su corazón sale del hueco y vuelve.
  const [librados, setLibrados] = useState<string[]>(() => (fase.event === 'reveal' ? salvados(fase, {}, vidas) : []))
  const [enElAire, setEnElAire] = useState<string[]>([])
  const [abierta, setAbierta] = useState(false)
  const [golpe, setGolpe] = useState<{ vez: number; quedan: number; salva: boolean } | null>(null)
  const [caida, setCaida] = useState<EscenaCaida | null>(null)
  const cuerpo = useRef<HTMLDivElement>(null)
  const vuelos = useRef<HTMLDivElement>(null)
  const tareas = useTareas()

  const caeEn = jugadores.find((j) => j.id === yo)?.eliminatedAtIdx ?? null
  /** Caíste antes de esta ronda: ya solo miras. */
  const miras = yo === null || (caeEn !== null && caeEn < fase.idx)
  const misVidas = revelado
    ? (vidasTras(revelado, jugadores.find((j) => j.id === yo) ?? jugadores[0], contada === fase.idx ? null : marca[yo ?? '']?.vidas) ?? 0)
    : 0

  const seLibran = !revelado ? [] : contada === fase.idx ? librados : salvados(revelado, marca, vidas)

  const empezada = useHaLlegado(fase.event === 'question' ? fase.startsAt : 0, desfase)
  const contando = fase.event === 'question' && !empezada
  const enPregunta = fase.event === 'question' && !contando ? fase.idx : -1
  const anunciada = useRef(enPregunta)
  useEffect(() => {
    if (enPregunta < 0 || anunciada.current === enPregunta) return
    anunciada.current = enPregunta
    suena('pregunta')
  }, [enPregunta])

  const subrayados = useSessionHighlights()
  const claveSubrayado = pregunta?.statement ?? ''

  // Lo último, para las tareas con retraso: cuando les toca, la plantilla puede ser otra.
  const ultimo = useRef({ jugadores, marca })
  useEffect(() => {
    ultimo.current = { jugadores, marca }
  })

  /** La pregunta cuya respuesta no ha llegado al servidor. −1: ninguna. */
  const [perdida, setPerdida] = useState(-1)
  const responde = useCallback(
    async (i: number) => {
      if (fase.event !== 'question' || contando || respuesta || enviando || miras || !pregunta || i >= pregunta.options.length) return
      // Se bloquea al pulsar: sin cambios de última milésima, el tiempo de respuesta significa algo.
      setPerdida(-1)
      setMia({ idx: fase.idx, elegida: i, tardo: Math.max(0, Date.now() + desfase - fase.startsAt) })
      setEnviando(true)
      suena('elige')
      try {
        await submitAnswer(pin, fase.idx, i)
      } catch (err) {
        // Rechazada (fuera de tiempo, ronda cerrada): se devuelve el control en vez de fingir que cuenta. Si lo que
        // ha fallado es la red, se dice: aún puede dar tiempo a marcarla otra vez.
        setMia(null)
        if (fueLaRed(err)) setPerdida(fase.idx)
      } finally {
        setEnviando(false)
      }
    },
    [fase, contando, respuesta, enviando, miras, pregunta, desfase, pin],
  )

  // ── Continuar ──
  const libre = useHaLlegado(revelado?.skipFrom ?? 0, desfase)
  const [votando, setVotando] = useState(false)
  const heVotado = revelado !== null && yo !== null && revelado.continueVotes.includes(yo)
  const puedeSeguir = revelado !== null && !miras && caeEn === null && !heVotado && libre && !votando
  const sigue = useCallback(async () => {
    if (!puedeSeguir) return
    suena('elige', { vol: 0.6 })
    setVotando(true)
    try {
      await voteContinue(pin)
    } catch {
      // Que falle no rompe nada: el minuto de lectura sigue corriendo.
    } finally {
      setVotando(false)
    }
  }, [puedeSeguir, pin])

  // ── Teclado ──
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const en = e.target as HTMLElement
      // Con una ventana encima (la imagen ampliada, el reporte), las teclas son suyas.
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(en.tagName) || document.querySelector('[role=dialog], .fixed.inset-0')) return
      const letra = 'abcdef'.indexOf(e.key.toLowerCase())
      const i = letra >= 0 ? letra : '123456'.indexOf(e.key)
      if (e.key.length === 1 && i >= 0) {
        e.preventDefault()
        void responde(i)
      } else if (e.key === 'Enter' && !en.closest('button')) void sigue()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [responde, sigue])

  // ── La imagen se pide ya en la cuenta atrás, para que esté cuando aparezca la pregunta ──
  const imagen = pregunta?.hasImage ? pregunta.imageUrl : null
  useEffect(() => {
    if (imagen) pideFoto(imagen)
  }, [imagen])

  // ── Las caídas que pueden salir, traídas de antemano ──
  const caidos = jugadores.filter((j) => j.eliminatedAtIdx !== null && j.eliminatedAtIdx < fase.idx).length
  /** A cuántos puede tocarles en esta ronda: a los que tienen una vida. Todos a la vez, no: se salvarían. */
  const enPeligro = Math.min(jugadores.length - 1, jugadores.filter((j) => j.eliminatedAtIdx === null && j.lives === 1).length)
  useEffect(() => {
    if (!guardia) return
    // Con cuatro o más hay una escena para todos: las sueltas solo hacen falta para los tres de siempre.
    void preparaCaidas(queToca(pin, caidos, 3))
    preparaConjunta(conjuntaDe(pin), enPeligro)
  }, [guardia, pin, caidos, enPeligro])
  // Si caen varios sueltos solo suena uno, el primero: tú, si estás.
  const sonido = useSonido()
  useEffect(() => {
    if (!guardia || !sonido || prefiereQuieto()) return
    preparaSonidos(queToca(pin, caidos, 1).map((c) => `muertes/${c.id}`))
    if (enPeligro >= DESDE_JUNTOS) traeSonidos([`conjuntas/${conjuntaDe(pin).id}-${enPeligro}`])
  }, [guardia, sonido, pin, caidos, enPeligro])
  // Y lo del final, con la partida en marcha.
  const cuantos = jugadores.length
  useEffect(() => {
    const id = window.setTimeout(() => {
      void Ascensor.prepara(cuantos).catch(() => {})
      if (sonido) traeSonidos([...dePartida(FINAL), ...salasPara(cuantos)])
    }, 4000)
    return () => window.clearTimeout(id)
  }, [sonido, cuantos])

  // ── Se cierran las respuestas: cada cara vuela desde su calle a lo que ha marcado ──
  const volada = useRef(fase.event === 'question' ? -1 : fase.idx)
  useLayoutEffect(() => {
    if (fase.event !== 'picks' || volada.current === fase.idx) return
    volada.current = fase.idx
    suena('cierra')
    if (prefiereQuieto() || !cuerpo.current || !vuelos.current) return
    const caras = [...cuerpo.current.querySelectorAll<HTMLImageElement>('[data-vs-cara]')]
    caras.forEach((cara, i) => {
      const ficha = cuerpo.current?.querySelector(`[data-vs-calle="${cara.dataset.vsCara}"] .vs-ca-tok`)
      if (ficha && vuelos.current) vuela(cara, ficha.getBoundingClientRect(), vuelos.current, i * 110)
      tareas.en(i * 110 + 470, () => suena('cara', { tono: 1 + 0.07 * i }))
    })
  }, [fase, tareas])

  // ── Se destapa ──
  const destapada = useRef(fase.event === 'reveal' ? fase.idx : -1)
  const idx = fase.idx
  useEffect(() => {
    if (fase.event !== 'reveal') return
    // Al votar para seguir llega el mismo revelado con otro recuento: esto se cuenta una sola vez.
    if (destapada.current === fase.idx) return
    destapada.current = fase.idx
    const f = fase
    const quieto = prefiereQuieto()
    const ms = (n: number) => (quieto ? 0 : n)
    const mio = f.results.find((r) => r.playerId === yo)
    suena(miras || mio?.selected == null ? 'blanco' : mio.isCorrect ? 'acierto' : 'fallo', { vol: miras ? 0.6 : 1 })
    // Ya se sabe cuántos caen: si no son los que podían, hay dos segundos para traer la suya.
    if (f.eliminated.length >= DESDE_JUNTOS) {
      preparaConjunta(conjuntaDe(pin), f.eliminated.length)
      if (!quieto) preparaSonidos([`conjuntas/${conjuntaDe(pin).id}-${f.eliminated.length}`])
    }

    tareas.en(ms(650), () => {
      const { jugadores: js, marca: antes } = ultimo.current
      const nueva = carreraTras(f, js, modo, antes)
      const libres = salvados(f, antes, vidas)
      setAbierta(true)
      setLibrados(libres)
      setMarca(nueva)
      alMarcar(nueva)
      setContada(f.idx)
      setGanados({ ronda: f.idx, de: Object.fromEntries(f.results.map((r) => [r.playerId, puntosDe(modo, r.points)])) })
      setHeridos([...f.wounded, ...f.eliminated])
      if (js.some((j) => (nueva[j.id]?.x ?? 0) > (antes[j.id]?.x ?? 0))) suena('corre')
      const [puestoAntes, puesto] = [antes[yo ?? '']?.puesto, nueva[yo ?? '']?.puesto]
      if (modo !== 'survival' && f.idx > 0 && puestoAntes && puesto && puesto < puestoAntes) tareas.en(1000, () => suena(puesto === 1 ? 'lider' : 'sube'))
      if (modo === 'survival') {
        const rompe = () => rompeCorazones(f, js, antes, nueva, libres)
        // Un fotograma después: la pista tiene que estar abierta para saber de dónde salen.
        requestAnimationFrame(rompe)
      } else {
        const puntos = puntosDe(modo, mio?.points ?? 0)
        if (!quieto && puntos > 0 && vuelos.current && cuerpo.current) {
          vuelanPuntos(conSigno(puntos), cuerpo.current, vuelos.current)
          tareas.en(700, () => suena('puntos'))
        }
      }
    })
    // En pantallas estrechas la pista se abre para enseñar el marcador y se recoge sola.
    tareas.en(ms(estrecha() ? 3900 : 900), () => {
      setAbierta(false)
      // Recogida la pista, a la vista la opción correcta y toda la explicación que quepa.
      tareas.en(ms(estrecha() ? 520 : 0), () => acercaSolucion(cuerpo.current))
    })
    if (f.eliminated.length) {
      const antesCaidos = caidos
      tareas.en(ms(yo !== null && f.wounded.includes(yo) ? 2800 : 2000), () => setCaida(escenaDe(f, ultimo.current.jugadores, yo, pin, antesCaidos)))
    }

    function rompeCorazones(f: VersusRevealEvent, js: VersusPlayer[], antes: Record<string, Marca>, nueva: Record<string, Marca>, libres: string[]) {
      let n = 0
      const salen: string[] = []
      for (const id of [...f.wounded, ...f.eliminated]) {
        // Quien pierde la última ya tiene su viñeta: su corazón vuela, pero no se estampa.
        const mio = id === yo && f.wounded.includes(id)
        const salva = libres.includes(id)
        const alGolpe = () => {
          suena('vida')
          setGolpe({ vez: f.idx, quedan: nueva[id]?.vidas ?? 0, salva })
          tareas.en(!salva ? 1950 : quieto ? 2800 : 2150, () => setGolpe(null))
          cuerpo.current?.classList.remove('vs-tiembla')
          void cuerpo.current?.offsetWidth
          cuerpo.current?.classList.add('vs-tiembla')
        }
        if (quieto || !escenario) {
          if (mio) alGolpe()
          continue
        }
        const quedaban = antes[id]?.vidas ?? js.find((j) => j.id === id)?.lives ?? 1
        const calle = cuerpo.current?.querySelector<HTMLElement>(`[data-vs-calle="${id}"]`)
        const pista = calle?.parentElement?.getBoundingClientRect()
        if (!calle || !pista) continue
        // La altura se calcula: en pantallas estrechas las calles aún se están abriendo.
        const deCalle = calle.getBoundingClientRect()
        const hueco = calle.querySelectorAll('.vs-ca-pts .vs-cz')[Math.max(0, quedaban - 1)]?.getBoundingClientRect() ?? new DOMRect(deCalle.right - 40, deCalle.top + 6, 14, 14)
        const x = hueco.left + hueco.width / 2
        const y = pista.top + js.findIndex((j) => j.id === id) * calle.offsetHeight + (hueco.top - deCalle.top) + hueco.height / 2
        escenario.lanzaCorazon({ x, y, r: Math.max(6, hueco.width / 2), espera: mio ? 0 : 0.1 * n++, mio, alGolpe: mio ? alGolpe : undefined, ...(salva ? { sitio: () => sitioDe(calle, quedaban), alVolver: () => setEnElAire((v) => v.filter((x) => x !== id)) } : null) })
        if (salva) salen.push(id)
      }
      if (salen.length) {
        setEnElAire(salen)
        // Por si el vuelo se corta (la pestaña se tapa a medias): el hueco no se queda vacío.
        tareas.en(4600, () => setEnElAire([]))
      }
    }
  }, [fase, modo, yo, pin, caidos, miras, tareas, alMarcar, escenario, vidas])

  // Con la pregunta siguiente se acaba lo de la anterior, esté como esté.
  const [rondaVista, setRondaVista] = useState(idx)
  if (rondaVista !== idx) {
    setRondaVista(idx)
    setCaida(null)
    setGolpe(null)
    setAbierta(false)
    setGanados(null)
    setHeridos([])
    setLibrados([])
    setEnElAire([])
  }
  useEffect(() => {
    return () => tareas.limpia()
  }, [idx, tareas])
  useEffect(() => {
    if (window.scrollY > 40) window.scrollTo({ top: 0, behavior: prefiereQuieto() ? 'auto' : 'smooth' })
  }, [idx])

  const total = pregunta?.total ?? idx + 1
  const quedanTras = total - idx - 1
  const ultima = quedanTras <= 0 || (guardia && revelado !== null && contada === idx && jugadores.filter((j) => marca[j.id]?.caeEn == null && !j.left).length <= 1)
  const enPie = jugadores.filter((j) => j.connected && !j.left && marca[j.id]?.caeEn == null).length
  const han = progreso?.answered ?? 0

  return (
    <main className="vs-app vs-vista vs-inmersa">
      <Barra
        fase={fase}
        total={total}
        modo={modo}
        rondas={rondas}
        desfase={desfase}
        tardo={respuesta?.tardo ?? null}
        respondida={respuesta !== null}
        miras={miras}
        alSalir={p.alSalir}
      />
      <div className="vs-juego" ref={cuerpo}>
        <div className="vs-jg-main">
          {contando ? (
            <Cuenta fase={fase} jugadores={jugadores} guardia={guardia} desfase={desfase} />
          ) : pregunta ? (
            <RondaVersus
              key={idx}
              pin={pin}
              fase={fase}
              pregunta={pregunta}
              jugadores={jugadores}
              yo={yo}
              modo={modo}
              mia={respuesta}
              miras={miras}
              misVidas={misVidas}
              salvado={yo !== null && seLibran.includes(yo)}
              progreso={progreso}
              subrayado={subrayados.get(claveSubrayado)}
              alSubrayar={(s) => subrayados.set(claveSubrayado, s)}
              alResponder={(i) => void responde(i)}
            />
          ) : null}
          {revelado ? (
            <Seguir f={revelado} jugadores={jugadores} desfase={desfase} mira={miras || caeEn !== null} votado={heVotado} puede={puedeSeguir} ultima={ultima} alSeguir={() => void sigue()} />
          ) : null}
        </div>
        <CarreraVersus
          jugadores={jugadores}
          marca={marca}
          modo={modo}
          yo={yo}
          vidas={vidas}
          mini={!abierta}
          ganados={ganados}
          heridos={heridos}
          salvados={librados}
          enElAire={enElAire}
          quedan={ultima ? 'La última' : `${quedanTras === 1 ? 'Queda 1' : `Quedan ${quedanTras}`} tras esta`}
        >
          {fase.event === 'question' ? (
            <>
              <span className="vs-resp" aria-hidden="true">
                {Array.from({ length: enPie }, (_, i) => (
                  <i key={i} className={i < han ? 'vs-on' : ''} />
                ))}
              </span>
              <span>{contando ? 'Preparados' : han ? `${han} de ${progreso?.total ?? enPie} ${han === 1 ? 'ha' : 'han'} respondido` : 'Nadie ha respondido aún'}</span>
            </>
          ) : fase.event === 'picks' ? (
            <span>Respuestas cerradas</span>
          ) : (
            <span>{contada !== idx ? 'Contando…' : seLibran.length ? `${miras ? 'Fallan' : 'Falláis'} todos: no cae nadie` : comoVas(marca, jugadores, yo, modo)}</span>
          )}
        </CarreraVersus>
      </div>

      <div ref={vuelos} className="vs-vuelos" aria-hidden="true" />
      {golpe ? (
        <div key={golpe.vez} className={`vs-golpe${golpe.salva ? ' vs-salva' : ''}`} role="status">
          <div className="vs-g-c">
            <b>{golpe.salva ? '¡Falláis todos!' : '−1 vida'}</b>
            <span>
              {golpe.salva
                ? `Así que no cae nadie. ${ultima ? 'Acabáis todos en pie.' : 'Seguís con una vida.'}`
                : golpe.quedan === 1
                  ? 'Te queda una. La siguiente decide.'
                  : `Te quedan ${golpe.quedan}.`}
            </span>
          </div>
        </div>
      ) : null}
      {caida ? <CaidaVersus escena={caida} alCerrar={() => setCaida(null)} /> : null}
      {p.conectado ? null : (
        <div className="vs-sinred" role="alert">
          <Ms>wifi_off</Ms>
          <span>Sin conexión. La partida sigue; estamos intentando volver.</span>
        </div>
      )}
      {p.conectado && fase.event === 'question' && perdida === fase.idx && !respuesta ? (
        <div className="vs-sinred" role="alert">
          <Ms>wifi_off</Ms>
          <span>Tu respuesta no ha llegado. Márcala otra vez.</span>
        </div>
      ) : null}
    </main>
  )
}

/** Dónde está ahora el hueco de su última vida: la página puede haberse movido desde que salió el corazón. */
function sitioDe(calle: HTMLElement, vida: number) {
  const c = calle.querySelectorAll('.vs-ca-pts .vs-cz')[vida - 1]?.getBoundingClientRect()
  return c?.width ? { x: c.left + c.width / 2, y: c.top + c.height / 2, r: Math.max(6, c.width / 2) } : null
}

// ---- La barra de arriba ------------------------------------------------------------------------

function Barra({ fase, total, modo, rondas, desfase, tardo, respondida, miras, alSalir }: { fase: FaseDeRonda; total: number; modo: ModoJugable; rondas: Ronda[]; desfase: number; tardo: number | null; respondida: boolean; miras: boolean; alSalir: () => void }) {
  const ficha = fichaDe(modo)
  const reloj = useRef<HTMLSpanElement>(null)
  const cifras = useRef<HTMLElement>(null)
  const ultimoTic = useRef('')
  const hilo = useRef<HTMLElement>(null)
  const vale = useRef<HTMLElement>(null)
  const conVale = modo === 'classic' && !miras && fase.event === 'question'

  useEnHora((ahora) => {
    if (!reloj.current || !cifras.current || !hilo.current) return
    if (fase.event !== 'question') {
      reloj.current.className = 'vs-ba-t vs-txt'
      hilo.current.className = ''
      cifras.current.textContent = fase.event === 'picks' ? 'Cerradas' : 'Solución'
      hilo.current.style.transform = `scaleX(${fase.event === 'reveal' ? Math.max(0, Math.min(1, (fase.endsAt - ahora) / 60000)).toFixed(4) : 0})`
      return
    }
    const dura = Math.max(1, fase.endsAt - fase.startsAt)
    const queda = Math.max(0, Math.min(dura, fase.endsAt - ahora))
    const prisa = queda <= 5000 && ahora >= fase.startsAt && !respondida
    reloj.current.className = `vs-ba-t${prisa ? ' vs-prisa' : ''}`
    hilo.current.className = prisa ? 'vs-prisa' : ''
    const s = String(Math.ceil(queda / 1000))
    if (cifras.current.textContent !== s) cifras.current.textContent = s
    const tic = `${fase.idx}:${s}`
    if (prisa && !miras && queda > 0 && ultimoTic.current !== tic) {
      ultimoTic.current = tic
      suena('tic', { vol: 0.6 + 0.08 * (5 - Number(s)), tono: Number(s) < 3 ? 1.12 : 1 })
    }
    hilo.current.style.transform = `scaleX(${(queda / dura).toFixed(4)})`
    if (vale.current) {
      const v = cifra(valeAhora(respondida && tardo !== null ? tardo : ahora - fase.startsAt, dura))
      if (vale.current.textContent !== v) vale.current.textContent = v
    }
  }, desfase)

  return (
    <div className="vs-st vs-barra">
      <button type="button" className="vs-cuad" onClick={alSalir} aria-label="Salir de la partida">
        <Ms>close</Ms>
      </button>
      <span className="vs-ba-modo">
        <Ms>{ficha.icono}</Ms>
        {ficha.nombre}
      </span>
      <ol className="vs-ba-seg" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => {
          const r = rondas.find((x) => x.idx === i)
          const c = r ? (r.acertada ? 'vs-si' : r.elegida === null ? 'vs-nada' : 'vs-no') : i === fase.idx ? 'vs-aqui' : i < fase.idx ? 'vs-nada' : ''
          return <li key={i} className={c} />
        })}
      </ol>
      <span className="vs-ba-n">
        <b>{fase.idx + 1}</b> de {total}
      </span>
      {conVale ? (
        <span className="vs-ba-vale">
          <span>{respondida ? 'Si aciertas' : 'Ahora vale'}</span> <b ref={vale}>1.000</b>
        </span>
      ) : null}
      <span className="vs-ba-t" ref={reloj} role="timer">
        <Ms>timer</Ms>
        <b ref={cifras} />
      </span>
      <BotonSonido className="vs-cuad vs-ba-son" />
      <span className="vs-ba-hilo">
        <i ref={hilo} />
      </span>
    </div>
  )
}

// ---- La cuenta atrás entre preguntas -----------------------------------------------------------

function Cuenta({ fase, jugadores, guardia, desfase }: { fase: VersusQuestionEvent; jugadores: VersusPlayer[]; guardia: boolean; desfase: number }) {
  const [n, setN] = useState(() => Math.max(1, Math.ceil((fase.startsAt - Date.now() - desfase) / 1000)))
  const aro = useRef<SVGCircleElement>(null)
  useEnHora((ahora) => {
    const falta = Math.max(0, fase.startsAt - ahora)
    const nuevo = Math.max(1, Math.ceil(falta / 1000))
    if (nuevo !== n) setN(nuevo)
    if (aro.current) aro.current.style.strokeDashoffset = String(1 - Math.min(1, falta / 3000))
  }, desfase)
  // En la primera, encima está la salida, que ya lleva lo suyo.
  const conSonido = fase.idx > 0
  useEffect(() => {
    if (conSonido) suena('cuenta')
  }, [n, conSonido])
  const vivos = jugadores.filter((j) => j.eliminatedAtIdx === null && !j.left).length
  return (
    <div className="vs-cuenta">
      <p>{fase.idx + 1 === fase.total ? 'La última' : `Pregunta ${fase.idx + 1} de ${fase.total}`}</p>
      <h2>{fase.subject ?? 'Preparados'}</h2>
      <div className="vs-cu-ani">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="45" fill="#fff" stroke="#EAE4E2" strokeWidth="7" />
          <circle ref={aro} cx="50" cy="50" r="45" fill="none" stroke="#E8A598" strokeWidth="7" strokeLinecap="round" pathLength={1} strokeDasharray="1" />
        </svg>
        <b key={n} className="vs-pop">
          {n}
        </b>
      </div>
      {guardia ? (
        <>
          <div className="vs-cu-pie">
            {jugadores.map((j) => (
              <Cara key={j.id} avatar={j.avatarId} className={j.eliminatedAtIdx !== null || j.left ? 'vs-fuera' : ''} />
            ))}
          </div>
          <p>{vivos === 1 ? 'Queda 1 en pie' : `Quedan ${vivos} en pie`}</p>
        </>
      ) : null}
    </div>
  )
}

// ---- Votar para seguir -------------------------------------------------------------------------

function Seguir({ f, jugadores, desfase, mira, votado, puede, ultima, alSeguir }: { f: VersusRevealEvent; jugadores: VersusPlayer[]; desfase: number; mira: boolean; votado: boolean; puede: boolean; ultima: boolean; alSeguir: () => void }) {
  const quedan = useRef<HTMLElement>(null)
  useEnHora((ahora) => {
    const s = `${Math.max(0, Math.ceil((f.endsAt - ahora) / 1000))} s`
    if (quedan.current && quedan.current.textContent !== s) quedan.current.textContent = s
  }, desfase)
  const falta = Math.max(0, Math.floor(f.continueTotal / 2) + 1 - f.continueVotes.length)
  return (
    <div className="vs-st vs-seguir">
      <div className="vs-se-t">
        <b>{mira ? 'Deciden los que siguen en pie' : votado ? 'Esperando al resto…' : '¿Ya lo has leído?'}</b>
        {f.continueTotal === 0 ? 'Pasa sola al acabar el tiempo' : falta ? `${falta === 1 ? 'Falta 1 voto' : `Faltan ${falta} votos`} para seguir` : 'Seguimos'}
      </div>
      <div className="vs-se-v" aria-hidden="true">
        {Array.from({ length: f.continueTotal }, (_, i) => {
          const j = jugadores.find((x) => x.id === f.continueVotes[i])
          return (
            <i key={i} className={j ? 'vs-on' : ''}>
              {j ? <Cara avatar={j.avatarId} /> : null}
            </i>
          )
        })}
      </div>
      <button type="button" className={`vs-bt${votado ? ' vs-verde' : ''}`} onClick={alSeguir} disabled={!puede}>
        {votado ? (
          <>
            <Ms>check</Ms>Listo
          </>
        ) : (
          <>
            {ultima ? 'Ver el podio' : 'Seguir'}
            <Ms>arrow_forward</Ms>
          </>
        )}
        <small ref={quedan} />
      </button>
    </div>
  )
}

// ---- Lo que vuela y lo que se acerca -----------------------------------------------------------

function vuela(cara: HTMLElement, desde: DOMRect, capa: HTMLElement, espera: number) {
  const hasta = cara.getBoundingClientRect()
  if (!hasta.width || !desde.width) return
  const v = document.createElement('img')
  v.className = 'vs-vuela'
  v.src = (cara as HTMLImageElement).src
  v.alt = ''
  v.style.width = `${desde.width}px`
  v.style.height = `${desde.height}px`
  capa.append(v)
  cara.style.opacity = '0'
  const x = hasta.left - (desde.width - hasta.width) / 2
  const y = hasta.top - (desde.height - hasta.height) / 2
  const a = v.animate(
    [
      { transform: `translate(${desde.left}px,${desde.top}px) scale(1)` },
      { transform: `translate(${(desde.left + x) / 2}px,${Math.min(desde.top, y) - 46}px) scale(1.25)`, easing: 'ease-in' },
      { transform: `translate(${x}px,${y}px) scale(${hasta.width / desde.width})` },
    ],
    { duration: 480, delay: espera, easing: 'ease-out', fill: 'both' },
  )
  const acaba = () => {
    cara.style.opacity = ''
    v.remove()
  }
  a.onfinish = acaba
  a.oncancel = acaba
}

function vuelanPuntos(texto: string, cuerpo: HTMLElement, capa: HTMLElement) {
  const a = cuerpo.querySelector('.vs-op.vs-si')?.getBoundingClientRect()
  const b = cuerpo.querySelector('.vs-calle.vs-yo .vs-ca-pts')?.getBoundingClientRect()
  if (!a || !b?.width) return
  const v = document.createElement('span')
  v.className = 'vs-vuela-p'
  v.textContent = texto
  capa.append(v)
  const x = Math.min(a.right - 120, window.innerWidth - 110)
  v.animate(
    [
      { transform: `translate(${x}px,${a.top}px) scale(.4)`, opacity: 0 },
      { transform: `translate(${x}px,${a.top - 26}px) scale(1.25)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${b.left - 20}px,${b.top - 6}px) scale(.7)`, opacity: 1, offset: 0.92 },
      { transform: `translate(${b.left - 14}px,${b.top - 4}px) scale(.4)`, opacity: 0 },
    ],
    { duration: 760, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'both' },
  ).onfinish = () => v.remove()
}

/** Si la explicación no cabe, se baja lo justo, sin perder de vista la opción correcta. Si ya se ha movido a mano, nada. */
function acercaSolucion(cuerpo: HTMLElement | null) {
  const buena = cuerpo?.querySelector('.vs-op.vs-si')?.getBoundingClientRect()
  const explicacion = cuerpo?.querySelector('[data-vs-explicacion]')?.getBoundingClientRect()
  if (!buena || !explicacion || window.scrollY > 30) return
  const falta = explicacion.bottom + 96 - window.innerHeight
  const hueco = buena.top - 14
  if (falta > 12 && hueco > 0) window.scrollTo({ top: Math.min(falta, hueco), behavior: prefiereQuieto() ? 'auto' : 'smooth' })
}

function escenaDe(f: VersusRevealEvent, jugadores: VersusPlayer[], yo: string | null, pin: string, antes: number): EscenaCaida {
  // Tú, el primero.
  const lista = jugadores.filter((j) => f.eliminated.includes(j.id)).sort((a, b) => Number(b.id === yo) - Number(a.id === yo))
  const tocan = queToca(pin, antes, lista.length)
  const enPie = jugadores.filter((j) => j.eliminatedAtIdx === null && !f.eliminated.includes(j.id))
  const caigoYo = lista[0]?.id === yo
  const soloYo = enPie.length === 1 && enPie[0].id === yo
  const miembro = (j: VersusPlayer) => ({ id: j.id, bot: j.isBot === true, nombre: j.nickname, avatar: j.avatarId, soy: j.id === yo, aspecto: aspectoDe(j.id, jugadores.indexOf(j), botDe({ bot: j.isBot, nombre: j.nickname })) })
  const caen = tocan.map((caida, i) => ({ caida, quien: miembro(lista[i]) }))
  if (lista.length >= DESDE_JUNTOS) {
    const junta = conjuntaDe(pin)
    return { ...avisoDeCaidaConjunta({ caigoYo, cuantos: lista.length, idx: f.idx, vivos: enPie.length, soloYo, frase: junta.frase }), caen, conjunta: { escena: junta, gente: lista.map(miembro) } }
  }
  const aviso = avisoDeCaida({
    caigoYo,
    caen: lista.filter((j) => j.id !== yo).map((j) => j.nickname),
    idx: f.idx,
    vivos: enPie.length,
    soloYo,
    frase: tocan[0]?.frase,
  })
  return { ...aviso, caen }
}
