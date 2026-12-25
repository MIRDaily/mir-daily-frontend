'use client'

/* La pregunta: enunciado, imagen, opciones, quién ha marcado qué y, al destaparla, la solución. */

import HighlightableStatement, { ClearHighlightButton } from '@/components/simulacro/HighlightableStatement'
import SaveToDeckButton from '@/components/simulacro/SaveToDeckButton'
import ReportButton from '@/components/report/ReportButton'
import { conSigno, enSegundos, puntosDe, type ModoJugable } from '@/lib/versus/reglas'
import type { VersusPicksEvent, VersusPlayer, VersusQuestionEvent, VersusRevealEvent, VersusRoundContent } from '@/lib/versus/types'
import FotoPregunta from './FotoPregunta'
import { EQUIPOS } from './pista/medico'
import { Cara, LETRAS, Ms, nombreDe, variables } from './piezas'

export type MiRespuesta = { idx: number; elegida: number | null; tardo: number | null }

type Props = {
  pin: string
  fase: VersusQuestionEvent | VersusPicksEvent | VersusRevealEvent
  pregunta: VersusRoundContent
  jugadores: VersusPlayer[]
  yo: string | null
  modo: ModoJugable
  mia: MiRespuesta | null
  /** Caíste en una ronda anterior: solo miras. */
  miras: boolean
  /** Guardia: las vidas que te quedan, contada ya esta ronda. */
  misVidas: number
  /** Guardia: era tu última vida, pero han fallado todos y no cae nadie. */
  salvado: boolean
  progreso: { answered: number; total: number } | null
  subrayado: ReadonlySet<number>
  alSubrayar: (s: ReadonlySet<number>) => void
  alResponder: (i: number) => void
}

export default function RondaVersus({ pin, fase, pregunta, jugadores, yo, modo, mia, miras, misVidas, salvado, progreso, subrayado, alSubrayar, alResponder }: Props) {
  const revelado = fase.event === 'reveal' ? fase : null
  const respondida = mia !== null
  const largo = pregunta.statement.length + (pregunta.hasImage ? 60 : 0)
  const masLarga = Math.max(...pregunta.options.map((o) => o.length))

  // Quién ha marcado cada opción. Solo viaja cuando ya está cerrado el plazo.
  const quienes = new Map<number, VersusPlayer[]>()
  const marcas = fase.event === 'picks' ? fase.picks : (revelado?.results ?? [])
  for (const m of marcas) {
    const j = m.selected === null ? undefined : jugadores.find((x) => x.id === m.playerId)
    if (j && m.selected !== null) quienes.set(m.selected, [...(quienes.get(m.selected) ?? []), j])
  }

  const clases = [
    'vs-ops',
    masLarga <= 36 ? 'vs-dos' : '',
    masLarga <= 20 ? 'vs-dosm' : '',
    // Con textos largos, las caras van debajo: al lado los estrecharían y se recolocaría todo al llegar.
    masLarga > 42 ? 'vs-largas' : '',
    fase.event === 'question' && respondida ? 'vs-hecha' : '',
    fase.event !== 'question' ? 'vs-elec' : '',
    revelado ? 'vs-sol' : '',
  ].join(' ')

  return (
    <div className="vs-ronda">
      <div className="vs-ro-cab">
        <span className="vs-asig">{pregunta.subject}</span>
        <ClearHighlightButton compact visible={subrayado.size > 0} onClear={() => alSubrayar(new Set())} />
      </div>
      <p className={`vs-enun ${largo > 210 ? 'vs-l' : largo > 95 ? 'vs-m' : ''}`}>
        <HighlightableStatement text={pregunta.statement} highlighted={subrayado} onChange={alSubrayar} />
      </p>
      {pregunta.hasImage && pregunta.imageUrl ? <FotoPregunta key={pregunta.imageUrl} url={pregunta.imageUrl} /> : null}

      <div className={clases}>
        {pregunta.options.map((texto, i) => {
          const elegida = mia?.elegida === i
          const buena = revelado?.correctIndex === i
          const mala = revelado !== null && elegida && !buena
          return (
            <button
              key={i}
              type="button"
              data-vs-opcion={i}
              className={['vs-op', (quienes.get(i)?.length ?? 0) > 3 ? 'vs-muchas' : '', buena ? 'vs-si vs-pop' : mala ? 'vs-no' : elegida ? 'vs-mia' : ''].join(' ')}
              style={variables({ '--i': i })}
              disabled={fase.event !== 'question' || respondida || miras}
              aria-label={`${LETRAS[i]}: ${texto}${buena ? ', correcta' : mala ? ', tu respuesta, incorrecta' : elegida ? ', enviada' : ''}`}
              onClick={() => alResponder(i)}
            >
              <span className="vs-le">{LETRAS[i] ?? i + 1}</span>
              <span className="vs-tx">{texto}</span>
              <span className="vs-qn">
                {(quienes.get(i) ?? []).map((j) => (
                  <Cara
                    key={j.id}
                    avatar={j.avatarId}
                    alt={nombreDe(j, yo)}
                    title={nombreDe(j, yo)}
                    style={variables({ '--col': EQUIPOS[Math.max(0, jugadores.indexOf(j)) % EQUIPOS.length][1] })}
                    // Quien la anima desde su calle la busca por aquí.
                    {...{ 'data-vs-cara': j.id }}
                  />
                ))}
              </span>
              {elegida && fase.event === 'question' && mia?.tardo != null ? <span className="vs-sello">Enviada en {enSegundos(mia.tardo)}</span> : null}
            </button>
          )
        })}
      </div>

      {fase.event === 'reveal' ? (
        <Explicacion pin={pin} f={fase} yo={yo} modo={modo} miras={miras} misVidas={misVidas} salvado={salvado} cuantas={pregunta.options.length} />
      ) : (
        <Pie fase={fase} miras={miras} respondida={respondida} progreso={progreso} />
      )}
    </div>
  )
}

function Pie({ fase, miras, respondida, progreso }: { fase: VersusQuestionEvent | VersusPicksEvent; miras: boolean; respondida: boolean; progreso: Props['progreso'] }) {
  if (fase.event === 'picks') {
    const marcadas = fase.picks.filter((p) => p.selected !== null)
    const iguales = marcadas.length > 1 && new Set(marcadas.map((p) => p.selected)).size === 1
    return (
      <p className="vs-pie" aria-live="polite">
        {marcadas.length === 0 ? 'No ha respondido nadie.' : iguales ? 'Todos habéis marcado lo mismo. ¿Será esa?' : 'Esto ha marcado cada uno. ¿Quién acierta?'}
      </p>
    )
  }
  return (
    <p className="vs-pie" aria-live="polite">
      {miras ? (
        <>
          <Ms>visibility</Ms>Ya no juegas: miras cómo sigue.
        </>
      ) : respondida ? (
        progreso ? (
          `Esperando al resto: ${progreso.answered} de ${progreso.total}`
        ) : (
          'Esperando al resto'
        )
      ) : (
        <>
          <span className="vs-tec" aria-hidden="true">
            <kbd>A</kbd>
            <kbd>B</kbd>
            <kbd>C</kbd>
            <kbd>D</kbd>
          </span>
          <span className="vs-con-teclas">También con el teclado. Lo que marques queda enviado.</span>
          <span className="vs-con-dedo">Al tocar una opción, queda enviada.</span>
        </>
      )}
    </p>
  )
}

function Explicacion({ pin, f, yo, modo, miras, misVidas, salvado, cuantas }: { pin: string; f: VersusRevealEvent; yo: string | null; modo: ModoJugable; miras: boolean; misVidas: number; salvado: boolean; cuantas: number }) {
  const mio = f.results.find((r) => r.playerId === yo)
  const enBlanco = mio?.selected == null
  const acierta = mio?.isCorrect === true
  const guardia = modo === 'survival'
  const buena = LETRAS[f.correctIndex] ?? String(f.correctIndex + 1)
  const clase = miras || enBlanco ? 'nada' : acierta ? 'si' : 'no'
  const puntos = puntosDe(modo, mio?.points ?? 0)

  const titulo = miras ? `Era la ${buena}` : acierta ? '¡Correcto!' : enBlanco ? 'Sin respuesta' : `Era la ${buena}`
  const detalle = miras
    ? 'Estás de espectador'
    : guardia
      ? acierta
        ? 'Sigues en pie'
        : yo && f.eliminated.includes(yo)
          ? 'Era tu última vida'
          : salvado
            ? 'Falláis todos, así que no cae nadie. Te queda 1 vida'
            : yo && f.wounded.includes(yo)
              ? `Pierdes una vida. ${misVidas === 1 ? 'Te queda 1' : `Te quedan ${misVidas}`}`
              : 'Esta vez no pierdes vida'
      : !enBlanco && mio
        ? `Respondiste en ${enSegundos(mio.msTaken)}`
        : modo === 'mir_rank'
          ? 'En blanco no resta'
          : 'Se acabó el tiempo'

  return (
    <article className={`vs-st vs-expl vs-${clase}`} data-vs-explicacion>
      <header className="vs-ex-cab">
        <span className="vs-bola">
          <Ms>{clase === 'si' ? 'check' : clase === 'no' ? 'close' : miras ? 'visibility' : 'remove'}</Ms>
        </span>
        <div>
          <b>{titulo}</b>
          <small>{detalle}</small>
        </div>
        {!miras && !guardia ? <span className="vs-ex-mas">{puntos ? conSigno(puntos) : '0'}</span> : null}
        {f.questionId ? (
          <span className="vs-ex-ac">
            <SaveToDeckButton compact questionId={f.questionId} />
            <ReportButton
              compact
              target={{ type: 'question', questionId: f.questionId }}
              context={{ origin: 'versus', sessionRef: pin, answered: true, isCorrect: mio?.isCorrect ?? null }}
              optionCount={cuantas}
            />
          </span>
        ) : null}
      </header>
      <p className="vs-ex-tx">{f.explanation || 'Esta pregunta no tiene explicación.'}</p>
    </article>
  )
}
