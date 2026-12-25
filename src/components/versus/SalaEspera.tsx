'use client'

/* La sala de espera. Todo pasa en la pista: el código cuelga en su marcador (MarcadorSala.tsx), cada uno llega
   corriendo a su calle y calienta, y los bots se ponen en las libres. Debajo, la consola con lo que se va a
   jugar (ConsolaSala.tsx).

   Quien manda viene con todo elegido —Clásico, todas las asignaturas, diez preguntas— para poder empezar de un
   clic; en una revancha, con lo de la partida anterior. Lo que va marcando se anuncia a los demás solo para que
   no esperen a ciegas: lo que cuenta es lo que viaja en /start. */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
// La lista de asignaturas es un catálogo compartido, no algo del simulacro.
import { fetchSubjects } from '@/lib/simulacro/queries'
import type { Subject } from '@/lib/simulacro/types'
import { fetchPool, ponBots, startGame } from '@/lib/versus/queries'
import { cifra, esRevancha, fichaDe, masCercano, nombresDe, novedadEnSala, type ModoJugable } from '@/lib/versus/reglas'
import type { VersusLobbyDraft, VersusPlayer, VersusRoom } from '@/lib/versus/types'
import ConsolaSala, { CUANTAS, HojaAsignaturas, type Elegido } from './ConsolaSala'
import { useEscenario } from './EscenaVersus'
import MarcadorSala, { type Noticia } from './MarcadorSala'
import { PISTA_MS } from './pista/salida'
import { suena } from './pista/sonido'
import { Cara, Ms, orden } from './piezas'

/** Los que se enseñan a quien mira, si quien manda anuncia uno. */
const TIEMPOS = [30, 60, 90] as const

/** La asignatura falsa «ZZZ · Pruebas» está en la base de verdad: se puede marcar a mano, pero no entra en «Todas». */
const esDeVerdad = (s: Subject) => !s.name.startsWith('ZZZ')

type Props = {
  sala: VersusRoom
  jugadores: VersusPlayer[]
  yo: string | null
  mando: boolean
  /** Quién manda, si se sabe. */
  anfitrion: string | null
  conectado: boolean
  borrador: VersusLobbyDraft | null
  anuncia: (b: VersusLobbyDraft) => void
  /** Por qué no se pudo entrar, si solo se está mirando. */
  soloMiras: string | null
  /** Ya se está saliendo a jugar: la sala se queda como está debajo de la salida. */
  saliendo: boolean
  /** El modo con el que acaba de empezar quien manda. */
  alEmpezar: (modo: ModoJugable) => void
  alSalir: () => void
}

export default function SalaEspera(p: Props) {
  const { sala, jugadores, yo, mando } = p
  const escenario = useEscenario()
  const estan = jugadores.filter((j) => j.connected).length
  const caben = sala.config?.maxPlayers ?? 8
  /** Cuántos bots deja poner el servidor. Cero: no los tiene, o aún no se sabe. */
  const [topeBots, setTopeBots] = useState(0)
  const [empezando, setEmpezando] = useState(false)
  const [apuro, setApuro] = useState<Noticia | null>(null)

  // ── Quién entra y quién sale ──
  // Lo cuenta el marcador, que ya se está mirando. Se saca al pintar, comparando con la plantilla anterior.
  const [visto, setVisto] = useState({ jugadores, vez: 0 })
  const [noticia, setNoticia] = useState<Noticia | null>(null)
  if (visto.jugadores !== jugadores) {
    const n = novedadEnSala(visto.jugadores, jugadores, yo)
    setVisto({ jugadores, vez: visto.vez + 1 })
    if (n) {
      setNoticia({
        clave: `n${visto.vez}`,
        dice: (
          <>
            <b>{n.quien}</b> {n.que}
          </>
        ),
        llega: n.llega,
        suena: n.llega ? 'entra' : n.sale ? 'sale' : undefined,
      })
    }
  }

  useEffect(() => {
    if (noticia?.suena) suena(noticia.suena)
  }, [noticia])

  // ── Los bots ──
  // Se pide el número final, así que si se toca varias veces seguidas solo importa el último.
  const personas = jugadores.filter((j) => !j.isBot).length
  const hay = jugadores.length - personas
  const quiere = useRef<number | null>(null)
  const pideBots = useCallback(
    async (n: number) => {
      const enMarcha = quiere.current !== null
      quiere.current = n
      if (enMarcha) return
      try {
        while (quiere.current !== null) {
          const este: number = quiere.current
          await ponBots(sala.pin, este)
          if (quiere.current === este) quiere.current = null
        }
      } catch (err) {
        quiere.current = null
        setApuro({ clave: `b${performance.now()}`, dice: err instanceof Error ? err.message : 'No se han podido poner los bots' })
      }
    },
    [sala.pin],
  )

  const revancha = esRevancha(sala.config)
  const frase =
    jugadores.length >= caben
      ? `Sala llena: ya sois ${caben === 8 ? 'ocho' : caben}`
      : revancha
        ? 'Todo listo como en la anterior'
        : mando
          ? jugadores.length < 2
            ? 'Pasa el código a quien quieras retar'
            : 'Pasa el código a quien falte'
          : 'Tú también puedes invitar con este código'
  const anfitrion = jugadores.find((j) => j.id === p.anfitrion)

  return (
    <main className="vs-app vs-vista vs-vista-sala">
      <h1 className="sr-only">Sala de espera</h1>
      {p.soloMiras ? (
        // Decirlo es lo único que evita esperar a una partida en la que no se está.
        <div className="vs-banda" role="alert">
          <Ms>visibility</Ms>
          <p>
            <b>Estás mirando, no jugando</b>
            {p.soloMiras}
          </p>
        </div>
      ) : null}

      <div className="vs-hueco" data-vs-hueco="sala" />
      {escenario ? (
        <MarcadorSala
          escenario={escenario}
          pin={sala.pin}
          conectado={p.conectado}
          estan={estan}
          caben={caben}
          frase={frase}
          noticia={apuro ?? noticia}
          bots={mando && topeBots > 0 ? { hay, tope: Math.min(topeBots, caben - personas), pide: (n) => void pideBots(n) } : null}
          mando={mando}
          empezando={empezando}
          sube={p.saliendo}
          alSalir={p.alSalir}
        />
      ) : null}

      {mando ? (
        <ConsolaAnfitrion {...p} estan={estan} conBots={topeBots > 0} alSaberBots={setTopeBots} empezando={empezando} setEmpezando={setEmpezando} />
      ) : (
        <ConsolaInvitado borrador={p.borrador} sala={sala} anfitrion={anfitrion} />
      )}

      <ul className="sr-only" aria-label="En la sala" aria-live="polite">
        {jugadores.map((j) => (
          <li key={j.id}>
            {j.nickname}
            {j.isBot ? ', bot' : ''}
            {j.id === yo ? ' (tú)' : ''}
            {j.id === p.anfitrion ? ', anfitrión' : ''}
            {j.connected ? '' : ', sin conexión'}
          </li>
        ))}
      </ul>
    </main>
  )
}

/** Lo elegido se ve también en la pista: el modo, pintado en el suelo, y las vidas sobre cada uno. */
function useEnLaPista(modo: ModoJugable, vidas: number) {
  const escenario = useEscenario()
  useEffect(() => {
    escenario?.anuncia(fichaDe(modo).corto, modo === 'survival' ? vidas : 0)
  }, [escenario, modo, vidas])
  // Al irse de la sala se borra: en la portada hay otra pista.
  useEffect(() => () => escenario?.anuncia('', 0), [escenario])
}

// ---- Lo que elige quien manda ------------------------------------------------------------------

function ConsolaAnfitrion({ sala, borrador, anuncia, alEmpezar, estan, conBots, alSaberBots, empezando, setEmpezando, yo, jugadores }: Props & { estan: number; conBots: boolean; alSaberBots: (n: number) => void; empezando: boolean; setEmpezando: (si: boolean) => void }) {
  const escenario = useEscenario()
  const revancha = esRevancha(sala.config)
  const antes = sala.config?.selection
  // Si le acaban de pasar el mando, parte de lo que ya se veía elegido.
  const [heredado] = useState(borrador)

  const [modo, setModo] = useState<ModoJugable>(() => fichaDe(heredado?.mode ?? sala.mode).id)
  const [vidas, setVidas] = useState(() => (heredado ? heredado.lives : revancha ? Math.min(5, Math.max(1, sala.config.lives ?? 3)) : 3))
  const [cuenta, setCuenta] = useState<number>(() => masCercano(CUANTAS, heredado?.count ?? antes?.count ?? 10))
  const [segundos, setSegundos] = useState(() => heredado?.seconds ?? sala.config?.secondsPerQuestion ?? 30)
  const [asignaturas, setAsignaturas] = useState<Subject[] | null>(null)
  const [marcadas, setMarcadas] = useState<ReadonlySet<number>>(new Set())
  const [fondo, setFondo] = useState<Record<string, number> | null>(null)
  /** Los que deja elegir el servidor. Vacío: uno anterior, que siempre juega a 30 s; no se ofrece. */
  const [tiempos, setTiempos] = useState<number[]>([])
  /** Lo que se le puede pedir que espere antes de la primera pregunta. Null: un servidor que no sabe esperar. */
  const [espera, setEspera] = useState<number | null>(null)
  const [eligiendo, setEligiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vivo = true
    fetchSubjects()
      .then(async (lista) => {
        if (!vivo) return
        const suyas = lista.filter((s) => (heredado ? !heredado.all && heredado.subjects.includes(s.name) : (antes?.subjectIds ?? []).includes(s.id)))
        setAsignaturas(lista)
        setMarcadas(new Set((suyas.length ? suyas : lista.filter(esDeVerdad)).map((s) => s.id)))
        setError(null)
        // Contar es un extra: sin ello, la partida se configura igual.
        const pool = await fetchPool(lista.map((s) => s.id)).catch(() => null)
        if (!vivo || !pool) return
        const permitidos = pool.times ?? []
        setFondo(pool.bySubject)
        setMarcadas((m) => new Set([...m].filter((id) => pool.bySubject[String(id)] !== 0)))
        setTiempos(permitidos)
        setEspera(pool.prepare?.maxMs ?? null)
        alSaberBots(pool.bots ?? 0)
        if (permitidos.length) setSegundos((s) => masCercano(permitidos, s))
      })
      .catch(() => {
        if (vivo) setError('No se han podido cargar las asignaturas.')
      })
    return () => {
      vivo = false
    }
    // La selección de la que se parte es la del momento de abrir la mesa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intento])

  const validas = useMemo(() => (asignaturas ?? []).filter((s) => esDeVerdad(s) && fondo?.[String(s.id)] !== 0), [asignaturas, fondo])
  const todas = validas.length > 0 && validas.every((s) => marcadas.has(s.id))
  const nombres = useMemo(() => (asignaturas ?? []).filter((s) => marcadas.has(s.id)).map((s) => s.name), [asignaturas, marcadas])
  const hay = fondo ? [...marcadas].reduce((n, id) => n + (fondo[String(id)] ?? 0), 0) : null

  useEffect(() => {
    if (!asignaturas) return
    anuncia({ mode: modo, lives: vidas, count: cuenta, subjects: nombres, all: todas, seconds: tiempos.length ? segundos : null })
  }, [anuncia, asignaturas, modo, vidas, cuenta, nombres, todas, tiempos, segundos])
  useEnLaPista(modo, vidas)

  const falta = estan < 2 ? (conBots ? 'Invita a alguien o pon un bot' : 'Falta gente para empezar') : asignaturas && marcadas.size === 0 ? 'Elige alguna asignatura' : null

  async function empezar() {
    if (empezando || falta || !asignaturas) return
    setEmpezando(true)
    setError(null)
    // Se agachan: preparados.
    escenario?.tensa(1)
    alEmpezar(modo)
    try {
      await startGame(sala.pin, {
        subjectIds: [...marcadas],
        topicIds: [],
        count: cuenta,
        mode: modo,
        lives: vidas,
        ...(tiempos.length ? { secondsPerQuestion: segundos } : {}),
        // En la revancha ya está todo cargado: sin la pista delante, directos a las puertas.
        ...(espera === null ? {} : { prepareMs: revancha ? 0 : Math.min(PISTA_MS, espera) }),
      })
      // El arranque llega por el canal: la pantalla cambia sola.
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se ha podido empezar. Prueba otra vez.')
      setEmpezando(false)
      escenario?.tensa(0)
    }
  }

  const elegido: Elegido = {
    modo,
    vidas,
    cuenta,
    segundos: tiempos.length ? segundos : null,
    asignaturas: asignaturas ? nombresDe(nombres, todas) : 'Cargando…',
    fondo: hay === null ? (asignaturas ? 'Las que tú quieras' : '') : hay === 0 ? 'Elige al menos una' : `${cifra(hay)} ${hay === 1 ? 'pregunta' : 'preguntas'} en el banco`,
    hay,
  }

  return (
    <>
      {error ? (
        <p role="alert" className="vs-me-error">
          {error}
          {asignaturas ? null : (
            <button type="button" className="vs-enlace" onClick={() => setIntento((n) => n + 1)}>
              Reintentar
            </button>
          )}
        </p>
      ) : null}
      <ConsolaSala
        e={elegido}
        tiempos={tiempos}
        anfitrion={jugadores.find((j) => j.id === yo)}
        mandos={{
          modo: setModo,
          vidas: setVidas,
          cuenta: setCuenta,
          segundos: setSegundos,
          asignaturas: asignaturas && !empezando ? () => setEligiendo((v) => !v) : null,
          abiertas: eligiendo,
        }}
      >
        <button
          type="button"
          className="vs-bt"
          onClick={() => void empezar()}
          disabled={Boolean(falta) || empezando || !asignaturas}
          onPointerEnter={() => {
            if (!falta) escenario?.tensa(1)
          }}
          onPointerLeave={() => {
            if (!empezando) escenario?.tensa(0)
          }}
        >
          {falta ? null : <Ms>sports_score</Ms>}
          <span>{empezando ? 'Empezando…' : (falta ?? 'Empezar')}</span>
        </button>
      </ConsolaSala>
      {eligiendo && asignaturas && !empezando ? (
        <HojaAsignaturas lista={asignaturas} fondo={fondo} marcadas={marcadas} todas={todas} validas={validas} hay={hay} alCambiar={setMarcadas} alCerrar={() => setEligiendo(false)} />
      ) : null}
    </>
  )
}

// ---- Lo que ve quien espera --------------------------------------------------------------------

function ConsolaInvitado({ borrador: b, sala, anfitrion }: { borrador: VersusLobbyDraft | null; sala: VersusRoom; anfitrion: VersusPlayer | undefined }) {
  const modo = fichaDe(b?.mode ?? sala.mode).id
  useEnLaPista(modo, b?.lives ?? 3)
  const fuera = anfitrion !== undefined && !anfitrion.connected
  const espera = (
    <div className={`vs-espera${fuera ? ' vs-solo' : ''}`}>
      {anfitrion ? <Cara avatar={anfitrion.avatarId} /> : null}
      <span>
        {!anfitrion ? 'El anfitrión prepara la partida' : fuera ? `${anfitrion.nickname} se ha desconectado. Si no vuelve en un minuto, mandará otro` : `${anfitrion.nickname} prepara la partida`}
        {fuera ? null : (
          <span className="vs-puntos" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        )}
      </span>
    </div>
  )
  // Quien manda puede estar en una versión que no lo cuenta: entonces no se inventa nada.
  if (!b) {
    return (
      <div className="vs-st vs-consola vs-a-ciegas" data-e style={orden(2)}>
        <p>En cuanto empiece, la pista se abre sola y salís todos a la vez.</p>
        <div className="vs-co-ya">{espera}</div>
      </div>
    )
  }
  const cuantas = b.subjects.length
  return (
    <ConsolaSala
      e={{
        modo,
        vidas: b.lives,
        cuenta: b.count,
        segundos: b.seconds,
        asignaturas: b.all ? 'Todas' : cuantas === 0 ? 'Por elegir' : nombresDe(b.subjects, false),
        fondo: b.all ? 'De todo el temario' : cuantas === 0 ? '' : `${cuantas} ${cuantas === 1 ? 'asignatura' : 'asignaturas'}`,
        hay: null,
      }}
      tiempos={TIEMPOS}
      anfitrion={anfitrion}
      mandos={null}
    >
      {espera}
    </ConsolaSala>
  )
}
