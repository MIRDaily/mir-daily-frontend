'use client'

/* El final: el ascensor cuenta quién se queda en cada planta y, cuando ya se sabe, sale lo demás: tus cifras,
   cómo fue la carrera, la clasificación y el repaso, con las falladas a un mazo. */

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import ReportButton from '@/components/report/ReportButton'
import SaveQuestionsToDeck from '@/components/simulacro/SaveQuestionsToDeck'
import { voteRematch } from '@/lib/versus/queries'
import {
  cifra,
  clasificacion,
  desenlace,
  enSegundos,
  fichaDe,
  gruposDelPodio,
  mientrasJugabas,
  type ModoJugable,
  type Puesto,
  type Ronda,
} from '@/lib/versus/reglas'
import type { VersusEndedEvent, VersusPlayer } from '@/lib/versus/types'
import { useEscenario } from './EscenaVersus'
import FotoPregunta from './FotoPregunta'
import GraficaVersus from './GraficaVersus'
import { Ascensor, guionAscensor } from './pista/ascensor'
import { guionDibujado } from './pista/ascensorDibujado'
import { EQUIPOS } from './pista/medico'
import { ruidosDelFinal } from './pista/ruidos'
import { FINAL, dePartida, preparaSonidos, vigilaSonido } from './pista/sonido'
import { BotonSonido, Cara, Corazon, LETRAS, Ms, nombreDe, orden, useEnHora, useSonido, useTareas, variables } from './piezas'

/** Cuánto se espera a oscuras a que lleguen las escenas del ascensor. Lo normal es que lleven rato aquí. */
const ESPERA_ESCENAS_MS = 5000

type Props = {
  pin: string
  fase: VersusEndedEvent
  jugadores: VersusPlayer[]
  yo: string | null
  modo: ModoJugable
  vidas: number
  rondas: Ronda[]
  desfase: number
  /** Se ha llegado con la partida ya acabada (recargando): no hace falta la ceremonia. */
  sinCeremonia: boolean
}

export default function FinalVersus(p: Props) {
  const { fase, jugadores, yo, modo, rondas } = p
  const escenario = useEscenario()
  const [sabido, setSabido] = useState(p.sinCeremonia)
  const [saltable, setSaltable] = useState(false)
  const tareas = useTareas()

  // La clasificación se fija al llegar: quien se vaya después no cambia de puesto.
  const filas = useMemo(() => clasificacion(fase.scores, jugadores, modo, yo), [fase.scores, jugadores, modo, yo])
  const [grupos] = useState(() => gruposDelPodio(filas))
  const cuantos = jugadores.length
  // Con las escenas, el ascensor de verdad; si no llegan, el dibujado. Null: aún no se sabe.
  const [conEscenas, setConEscenas] = useState<boolean | null>(() => (Ascensor.tiene(p.jugadores.length) ? true : null))
  useEffect(() => {
    if (conEscenas !== null) return
    let vivo = true
    const decide = (si: boolean) => {
      if (vivo) setConEscenas((v) => v ?? si)
    }
    void Ascensor.prepara(cuantos).then(() => decide(true), () => decide(false))
    const id = window.setTimeout(() => decide(false), ESPERA_ESCENAS_MS)
    return () => {
      vivo = false
      window.clearTimeout(id)
    }
  }, [conEscenas, cuantos])
  const podio = useMemo(() => (conEscenas === null ? null : { escena: conEscenas ? ('ascensor' as const) : ('ascensorDibujado' as const), guion: (conEscenas ? guionAscensor : guionDibujado)(grupos) }), [conEscenas, grupos])
  const { titulo, detalle } = desenlace(filas, yo, modo)
  const preguntas = Math.max(0, ...fase.series.map((s) => s.points.length))
  const ficha = fichaDe(modo)

  const { sinCeremonia } = p
  const haViajado = useRef(false)
  useEffect(() => {
    if (!escenario) return
    escenario.ajusta({ yo })
    if (!haViajado.current) escenario.viaja('final', { dur: 720 })
    haViajado.current = true
    if (!podio) {
      escenario.pon('ascensor', { guion: undefined })
      return
    }
    const directo = sinCeremonia || escenario.quieto
    escenario.pon(podio.escena, { grupos, guion: podio.guion }, directo ? podio.guion.fin + 1 : -0.5)
    tareas.en(directo ? 0 : 60, () => setSaltable(!directo))
    tareas.en(directo ? 0 : (podio.guion.titulo + 0.5) * 1000, () => setSabido(true))
    tareas.en((podio.guion.fin + 0.5) * 1000, () => setSaltable(false))
    return () => tareas.limpia()
  }, [escenario, podio, grupos, yo, sinCeremonia, tareas])

  // ── Cómo suena ──
  const sonido = useSonido()
  const banda = useMemo(() => (podio && !sinCeremonia ? ruidosDelFinal(podio.guion, filas.some((x) => x.puesto === 1 && x.jugador.id === yo), podio.escena === 'ascensor') : null), [podio, sinCeremonia, filas, yo])
  useEffect(() => {
    if (!sonido || !banda) return
    preparaSonidos(dePartida(FINAL))
    banda.prepara()
  }, [sonido, banda])
  useEffect(() => {
    if (!escenario || !banda || !podio) return
    const duerme = vigilaSonido()
    // Acabados los fuegos ya no suena nada: el audio se apaga y no gasta batería.
    const id = window.setTimeout(duerme, (podio.guion.fin + 12) * 1000)
    const calla = escenario.quieto ? undefined : escenario.alPaso(banda.paso)
    return () => {
      window.clearTimeout(id)
      calla?.()
      banda.quita()
      duerme()
    }
  }, [escenario, banda, podio])
  // Con «reducir movimiento» no hay ceremonia: solo lo del final.
  useEffect(() => {
    if (sabido && escenario?.quieto) banda?.fiesta()
  }, [sabido, escenario, banda])

  function saltar() {
    if (!podio) return
    tareas.limpia()
    escenario?.enHora(podio.guion.fin)
    setSabido(true)
    setSaltable(false)
  }

  return (
    <main className={`vs-app vs-vista vs-alto${sabido ? '' : ' vs-sorpresa'}`}>
      <div className="vs-fi-arriba">
        <div className="vs-sitio">
          <div className="vs-hueco" data-vs-hueco="final" />
          <div className={`vs-es-final${sabido ? ' vs-on' : ''}`} aria-live="polite">
            {sabido ? (
              <>
                <span className="vs-dist vs-claro">
                  <Ms>{ficha.icono}</Ms>
                  {ficha.nombre} · {preguntas} {preguntas === 1 ? 'pregunta' : 'preguntas'}
                </span>
                <h1>{titulo}</h1>
                <p>{detalle}</p>
              </>
            ) : null}
          </div>
          {saltable ? (
            <button type="button" className="vs-saltar" onClick={saltar}>
              <Ms>fast_forward</Ms>Saltar
            </button>
          ) : null}
          <BotonSonido className="vs-saltar vs-son-fi" />
        </div>
        <Revancha {...p} />
      </div>

      {/* Hasta que se sabe, ocupa su sitio pero no se ve: adelantaría el resultado. */}
      <div aria-hidden={!sabido} inert={!sabido}>
        <Cifras {...p} filas={filas} />
        <div className="vs-fi-dos">
          <GraficaVersus key={String(sabido)} filas={filas} series={fase.series} modo={modo} yo={yo} />
          <Clasificacion filas={filas} modo={modo} yo={yo} />
        </div>
        {rondas.length > 0 ? <Repaso pin={p.pin} rondas={rondas} yo={jugadores.find((j) => j.id === yo)} /> : null}
      </div>
    </main>
  )
}

// ---- Tus cifras --------------------------------------------------------------------------------

function Cifras({ fase, jugadores, yo, modo, vidas, rondas, filas }: Props & { filas: Puesto[] }) {
  const mio = filas.find((f) => f.jugador.id === yo)
  const score = fase.scores.find((s) => s.playerId === yo)
  if (!mio || !score) return null
  const yoMismo = mio.jugador
  const preguntas = Math.max(0, ...fase.series.map((s) => s.points.length))
  const jugadas = yoMismo.eliminatedAtIdx !== null ? yoMismo.eliminatedAtIdx + 1 : preguntas
  const tiempos = rondas.filter((r) => r.acertada && r.tardaste !== null).map((r) => r.tardaste as number)
  const rapido: [React.ReactNode, string, string] = [tiempos.length ? enSegundos(Math.min(...tiempos)) : '—', 'Tu acierto más rápido', '--oro']
  const fallos = score.answered - score.correct

  const l: [React.ReactNode, string, string][] = [
    [
      <>
        {score.correct}
        <small> / {jugadas}</small>
      </>,
      'Aciertos',
      '--verde',
    ],
  ]
  if (modo === 'mir_rank') {
    l.push([fallos, fallos === 1 ? 'Fallo' : 'Fallos', '--rojo'], [cifra(mio.puntos), 'Netas', '--coral'], [Math.max(0, jugadas - score.answered), 'En blanco', '--muted'])
  } else if (modo === 'survival') {
    const cayo = yoMismo.eliminatedAtIdx
    l.push(
      [cayo === null ? 'En pie' : cayo + 1, cayo === null ? 'Hasta el final' : 'Pregunta en la que caes', '--coral'],
      [
        <>
          {yoMismo.lives ?? 0}
          <small> / {vidas}</small>
        </>,
        'Vidas',
        '--rojo',
      ],
      rapido,
    )
  } else {
    l.push([cifra(mio.puntos), 'Puntos', '--coral'], rapido, [
      <>
        {mio.puesto}.º<small> de {jugadores.length}</small>
      </>,
      'Puesto',
      '--muted',
    ])
  }
  return (
    <div className="vs-cifras" data-e style={orden(1)}>
      {l.map(([v, t, s]) => (
        <div key={t} style={variables({ '--s': `var(${s})` })}>
          <b>{v}</b>
          <span>{t}</span>
        </div>
      ))}
    </div>
  )
}

function Clasificacion({ filas, modo, yo }: { filas: Puesto[]; modo: ModoJugable; yo: string | null }) {
  return (
    <section className="vs-st vs-fi-clas">
      <header className="vs-fi-cab">
        <h2>Clasificación</h2>
      </header>
      <ol className="vs-clas">
        {filas.map(({ puesto, jugador: j, puntos, aciertos, orden: o }) => (
          <li key={j.id} className={j.id === yo ? 'vs-yo' : ''} style={variables({ '--col': EQUIPOS[o % EQUIPOS.length][1] })}>
            <span className="vs-pu">{puesto}</span>
            <Cara avatar={j.avatarId} />
            <div>
              <b>{nombreDe(j, yo)}</b>
              <small>
                {j.left ? 'Se fue · ' : ''}
                {aciertos} {aciertos === 1 ? 'acierto' : 'aciertos'}
              </small>
            </div>
            <em>
              {modo !== 'survival' ? (
                cifra(puntos)
              ) : j.eliminatedAtIdx !== null ? (
                <small className="vs-cayo">Cayó en la {j.eliminatedAtIdx + 1}</small>
              ) : (
                Array.from({ length: j.lives ?? 0 }, (_, i) => <Corazon key={i} />)
              )}
            </em>
          </li>
        ))}
      </ol>
    </section>
  )
}

// ---- El repaso ---------------------------------------------------------------------------------

function Repaso({ pin, rondas, yo }: { pin: string; rondas: Ronda[]; yo: VersusPlayer | undefined }) {
  const contaron = mientrasJugabas(rondas, yo)
  const falladas = contaron.filter((r) => !r.acertada && r.elegida !== null)
  const blancas = contaron.filter((r) => r.elegida === null)
  const [sel, setSel] = useState(() => (falladas[0] ?? blancas[0] ?? rondas[0]).idx)
  const q = rondas.find((r) => r.idx === sel) ?? rondas[0]
  const ids = (l: Ronda[]) => l.flatMap((r) => (r.questionId === null ? [] : [String(r.questionId)]))

  return (
    <section className="vs-st vs-repaso" data-e style={orden(3)}>
      <header className="vs-fi-cab">
        <div>
          <h2>Repaso de la partida</h2>
          <p>Toca una pregunta para ver la respuesta y su explicación.</p>
        </div>
        {falladas.length + blancas.length > 0 ? <SaveQuestionsToDeck origen="Versus" failedIds={ids(falladas)} blankIds={ids(blancas)} /> : null}
      </header>
      <div className="vs-rp-n">
        {rondas.map((r) => {
          const c = r.acertada ? 'si' : r.elegida === null ? 'nada' : 'no'
          return (
            <button
              key={r.idx}
              type="button"
              className={`vs-${c}`}
              aria-pressed={r.idx === sel}
              aria-label={`Pregunta ${r.idx + 1}, ${{ si: 'acertada', no: 'fallada', nada: 'sin responder' }[c]}`}
              onClick={() => setSel(r.idx)}
            >
              {r.idx + 1}
            </button>
          )
        })}
      </div>
      <div className="vs-rp-d" aria-live="polite">
        <div className="vs-ro-cab">
          <span className="vs-asig">{q.subject}</span>
          {q.questionId ? (
            <ReportButton compact target={{ type: 'question', questionId: q.questionId }} context={{ origin: 'versus', sessionRef: pin, answered: true, isCorrect: q.elegida === null ? null : q.acertada }} optionCount={q.options.length} />
          ) : null}
        </div>
        <h3>{q.statement}</h3>
        {q.hasImage && q.imageUrl ? <FotoPregunta key={q.imageUrl} url={q.imageUrl} /> : null}
        <ul className="vs-rp-o">
          {q.options.map((o, i) => (
            <li key={i} className={i === q.correctIndex ? 'vs-si' : i === q.elegida ? 'vs-no' : ''}>
              <b>{LETRAS[i] ?? i + 1}</b>
              <span>{o}</span>
              {i === q.correctIndex ? <small>{q.acertada ? 'La marcaste' : 'Correcta'}</small> : i === q.elegida ? <small>Tu respuesta</small> : null}
            </li>
          ))}
        </ul>
        {q.explanation ? <p className="vs-rp-x">{q.explanation}</p> : null}
      </div>
    </section>
  )
}

// ---- La revancha -------------------------------------------------------------------------------

function Revancha({ pin, fase, jugadores, yo, desfase }: Props) {
  const router = useRouter()
  const [votando, setVotando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [queda, setQueda] = useState<number | null>(null)
  const { votes, rematchPin, rematchUntil } = fase
  const dentro = yo !== null && votes.includes(yo)
  const acabado = queda === 0 && !rematchPin
  const [aro, setAro] = useState<SVGCircleElement | null>(null)
  // Cuánto dura lo dice el servidor: más cuantos más seáis, para que quede rato después de la ceremonia.
  const [plazo] = useState(() => Math.max(30_000, (rematchUntil ?? 0) - fase.serverNow))

  useEnHora((ahora) => {
    const falta = rematchUntil ? Math.max(0, rematchUntil - ahora) : 0
    const s = Math.ceil(falta / 1000)
    if (s !== queda) setQueda(s)
    if (aro) aro.style.strokeDashoffset = String(1 - (rematchPin ? 0 : Math.min(1, falta / plazo)))
  }, desfase)

  // En cuanto existe la sala nueva, los que votaron entran solos (el servidor ya les ha metido). A quien no
  // votó se le enseña la puerta: arrastrarlo lo dejaría en una sala en la que no está.
  useEffect(() => {
    if (rematchPin && dentro) router.push(`/versus/${rematchPin}`)
  }, [rematchPin, dentro, router])

  async function vota() {
    if (dentro || votando) return
    setVotando(true)
    setError(null)
    try {
      const r = await voteRematch(pin)
      if (r.pin) router.push(`/versus/${r.pin}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se ha podido votar la revancha.')
    } finally {
      setVotando(false)
    }
  }

  const salir = (
    <Link href="/studio" className="vs-gh">
      Salir de Versus
    </Link>
  )

  if (rematchPin && !dentro) {
    return (
      <aside className="vs-st vs-revancha">
        <h2>Se juega otra</h2>
        <p>{votes.length === 1 ? 'Ya hay alguien' : `Ya hay ${votes.length}`} en la sala nueva. Todavía puedes entrar.</p>
        <div className="vs-bts">
          <Link href={`/versus/${rematchPin}`} className="vs-bt">
            <Ms>login</Ms>Entrar
          </Link>
          {salir}
        </div>
      </aside>
    )
  }
  if (acabado) {
    return (
      <aside className="vs-st vs-revancha">
        <h2>Se acabó el plazo</h2>
        <p>Esta vez no hay revancha. Puedes abrir otra sala cuando quieras.</p>
        <div className="vs-bts">
          <Link href="/versus" className="vs-bt">
            <Ms>add</Ms>Nueva sala
          </Link>
          {salir}
        </div>
      </aside>
    )
  }
  return (
    <aside className="vs-st vs-revancha">
      <h2>{rematchPin ? 'Vamos allá' : dentro ? 'Estás dentro' : '¿Revancha?'}</h2>
      <p>{dentro ? 'La sala se abre sola en cuanto estéis todos, sin pasaros otro código.' : 'La misma configuración, con otras preguntas. Manda quien se apunte primero.'}</p>
      <div className="vs-rv-r">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="44" fill="none" stroke="#EAE4E2" strokeWidth="8" />
          <circle ref={setAro} cx="50" cy="50" r="44" fill="none" stroke="#E8A598" strokeWidth="8" strokeLinecap="round" pathLength={1} strokeDasharray="1" />
        </svg>
        <b>{rematchPin ? '¡Ya!' : (queda ?? '')}</b>
      </div>
      <div className="vs-rv-v">
        {jugadores
          .filter((j) => !j.left)
          .map((j) => (
            <i key={j.id} className={votes.includes(j.id) ? 'vs-on' : ''} title={nombreDe(j, yo)}>
              <Cara avatar={j.avatarId} alt={`${nombreDe(j, yo)}${votes.includes(j.id) ? ', se apunta' : ''}`} />
            </i>
          ))}
      </div>
      <div className="vs-bts">
        <button type="button" className={`vs-bt${dentro ? ' vs-verde' : ''}`} onClick={() => void vota()} disabled={dentro || votando || yo === null}>
          <Ms>{dentro ? 'check' : 'replay'}</Ms>
          {dentro ? 'Apuntado' : votando ? 'Un momento…' : 'Revancha'}
        </button>
        {salir}
      </div>
      {error ? (
        <p role="alert" className="vs-me-error">
          {error}
        </p>
      ) : null}
    </aside>
  )
}
