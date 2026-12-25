'use client'

/* La portada de Versus: abrir una sala o entrar en la de alguien, y los tres modos contados con un
   dibujo que se mueve en vez de con un párrafo. */

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { prefiereQuieto } from '@/lib/animaciones/preferencia'
import { useProfile } from '@/hooks/useProfile'
import { createRoom, joinRoom } from '@/lib/versus/queries'
import { cifra, conSigno, leeCodigo, MODOS, unidad, type ModoJugable } from '@/lib/versus/reglas'
import { VersusError } from '@/lib/versus/types'
import { useEscenario } from './EscenaVersus'
import { Cara, Corazon, LETRAS, Ms, orden, variables } from './piezas'

const FONDO: Record<ModoJugable, string> = { classic: '#FFE9E2', mir_rank: '#E9F0E7', survival: '#E8EDF2' }
const PISTA_CODIGO = 'Entras al escribir el sexto.'

export default function PortadaVersus() {
  const router = useRouter()
  const escenario = useEscenario()
  const { profile } = useProfile()
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState<'crear' | 'entrar' | null>(null)
  const [errorSala, setErrorSala] = useState<string | null>(null)
  const [errorCodigo, setErrorCodigo] = useState<string | null>(null)

  // Tú, en tu calle, esperando a que haya contra quién.
  const miId = profile?.id
  const miNombre = profile?.display_name
  const miAvatar = profile?.avatar_id
  useEffect(() => {
    if (!escenario) return
    escenario.ajusta({ lineaSala: 0.52 })
    escenario.tensa(0)
    escenario.pon('calienta')
    escenario.viaja('portada')
  }, [escenario])
  useEffect(() => {
    if (!escenario) return
    escenario.pista(miId ? [{ id: miId, nombre: miNombre ?? 'Tú', avatar: miAvatar ?? 1 }] : [], miId ?? null, { libres: miId ? 2 : 3 })
  }, [escenario, miId, miNombre, miAvatar])

  const fallo = (err: unknown, pon: (t: string) => void) => {
    if (err instanceof VersusError && err.code === 'USERNAME_REQUIRED') {
      router.push('/onboarding')
      return
    }
    pon(err instanceof Error ? err.message : 'Algo ha ido mal. Inténtalo otra vez.')
    setOcupado(null)
    escenario?.tensa(0)
  }

  async function crear(modo: ModoJugable = 'classic') {
    if (ocupado) return
    setOcupado('crear')
    setErrorSala(null)
    try {
      const { room } = await createRoom(modo)
      router.push(`/versus/${room.pin}`)
    } catch (err) {
      fallo(err, setErrorSala)
    }
  }

  async function entrar(pin: string) {
    if (ocupado) return
    setOcupado('entrar')
    setErrorCodigo(null)
    try {
      const { room } = await joinRoom(pin)
      router.push(`/versus/${room.pin}`)
    } catch (err) {
      fallo(err, setErrorCodigo)
    }
  }

  function escribe(bruto: string) {
    if (ocupado) return
    const pin = leeCodigo(bruto)
    setCodigo(pin)
    setErrorCodigo(null)
    // Con cada letra se agacha un poco más.
    escenario?.tensa(pin.length / 6)
    if (pin.length === 6 && pin !== codigo) void entrar(pin)
  }

  async function pegar() {
    let texto = ''
    try {
      texto = await navigator.clipboard.readText()
    } catch {
      // Sin permiso para leer el portapapeles: se dice abajo, como si no hubiera nada.
    }
    const pin = leeCodigo(texto)
    if (pin.length !== 6) setErrorCodigo('No hay ningún código copiado.')
    else escribe(pin)
  }

  function alEnviar(e: FormEvent) {
    e.preventDefault()
    if (codigo.length === 6) void entrar(codigo)
    else setErrorCodigo('Faltan caracteres: el código tiene seis.')
  }

  return (
    <main className="vs-app vs-vista">
      <div className="vs-st vs-portada" data-e>
        <div className="vs-po-txt">
          <span className="vs-dist">
            <Ms>bolt</Ms>Versus
          </span>
          <h1>Compite en directo</h1>
          <p className="vs-po-sub">
            Las mismas preguntas y el mismo reloj para todos. Abre una sala y pasa el código, o entra en la de alguien.
          </p>
          <button
            type="button"
            className="vs-bt vs-bt-g"
            onClick={() => void crear()}
            disabled={ocupado !== null}
            onPointerEnter={() => escenario?.tensa(1)}
            onPointerLeave={() => escenario?.tensa(codigo.length / 6)}
            onFocus={() => escenario?.tensa(1)}
            onBlur={() => escenario?.tensa(codigo.length / 6)}
          >
            <Ms>add</Ms>
            {ocupado === 'crear' ? 'Abriendo…' : 'Crear sala'}
          </button>
          {errorSala ? (
            <p role="alert" className="vs-un-nota vs-mal">
              {errorSala}
            </p>
          ) : null}

          <form className="vs-unirse" onSubmit={alEnviar} noValidate>
            <div className="vs-un-cab">
              <label htmlFor="vs-pin">Entrar con un código</label>
              <button type="button" className="vs-enlace" onClick={() => void pegar()}>
                <Ms>content_paste</Ms>Pegar
              </button>
            </div>
            <div className={`vs-casillas${errorCodigo && codigo.length === 6 ? ' vs-mal' : ''}`}>
              <input
                id="vs-pin"
                value={codigo}
                onChange={(e) => escribe(e.target.value)}
                maxLength={64}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                inputMode="text"
                aria-describedby="vs-pin-nota"
              />
              {Array.from({ length: 6 }, (_, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className={`${codigo[i] ? 'vs-llena' : ''} ${i === codigo.length ? 'vs-aqui' : ''}`}
                >
                  {codigo[i] ?? ''}
                </span>
              ))}
            </div>
            <p className={`vs-un-nota${errorCodigo ? ' vs-mal' : ''}`} id="vs-pin-nota" role="status">
              {ocupado === 'entrar' ? 'Entrando…' : (errorCodigo ?? PISTA_CODIGO)}
            </p>
          </form>
        </div>
        <div className="vs-hueco" data-vs-hueco="portada" />
      </div>

      <h2 className="vs-rot" data-e style={orden(1)}>
        Tres formas de jugar
      </h2>
      <DemoModos ocupado={ocupado !== null} alJugar={(m) => void crear(m)} />

      <ul className="vs-notas" data-e style={orden(5)}>
        <Nota icono="key" titulo="Solo por invitación" texto="Se entra con el código o el enlace, nunca con desconocidos." />
        <Nota icono="devices" titulo="Web y móvil, en la misma sala" texto="De 2 a 8 personas, cada una desde donde quiera." />
        <Nota icono="query_stats" titulo="No cuenta en tu Panel" texto="Lo que aciertes o falles aquí no toca tus estadísticas." />
      </ul>

      <h2 className="vs-rot" data-e style={orden(6)}>
        Por llegar
      </h2>
      <ul className="vs-llegar" data-e style={orden(7)}>
        <Nota icono="visibility" titulo="Ojo clínico" texto="Solo la imagen, sin enunciado y con diez segundos." />
        <Nota icono="timeline" titulo="Diagnóstico progresivo" texto="El caso se destapa por partes. Con menos pistas, más puntos." />
        <Nota icono="schedule" titulo="Reto asíncrono" texto="Las mismas preguntas, sin tener que coincidir a una hora." />
      </ul>
    </main>
  )
}

function Nota({ icono, titulo, texto }: { icono: string; titulo: string; texto: string }) {
  return (
    <li>
      <Ms>{icono}</Ms>
      <div>
        <b>{titulo}</b>
        <span>{texto}</span>
      </div>
    </li>
  )
}

// ---- Los modos, jugándose solos ----------------------------------------------------------------

const PASOS_ORDEN = [1, 1, -1 / 3, 1]
const GOLPES_GUARDIA: [number, number][] = [
  [0.8, 0],
  [1.6, 1],
  [2.4, 0],
  [3.4, 2],
  [4.2, 1],
]

/** Lo que enseña cada demostración en el segundo `t`. */
function demoEn(t: number) {
  const a = t % 5.2
  const resuelto = a >= 1.9
  const b = t % 5.6
  const orden = PASOS_ORDEN.map((p, i) => (b > 0.5 + i * 0.8 && b < 5.1 ? p : 0))
  const c = t % 7
  const vidas = [2, 2, 2]
  for (const [cuando, quien] of GOLPES_GUARDIA) if (c > cuando && c < 6.6) vidas[quien]--
  return {
    vale: Math.round(1000 * (1 - (0.5 * Math.min(a, 1.9)) / 4.4)),
    resuelto,
    orden,
    vidas,
    gana: c > 4.6 && c < 6.6,
  }
}

function DemoModos({ ocupado, alJugar }: { ocupado: boolean; alJugar: (m: ModoJugable) => void }) {
  const [d, setD] = useState(() => demoEn(3.2))
  const hilo = useRef<HTMLElement>(null)
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (prefiereQuieto()) return
    // Doce pasos por segundo bastan; el hilo lo lleva una transición. Fuera de la vista, parado.
    let seVe = true
    const ojo = new IntersectionObserver(([e]) => {
      seVe = e.isIntersecting
    })
    if (caja.current) ojo.observe(caja.current)
    const t0 = performance.now()
    const id = window.setInterval(() => {
      if (!seVe || document.hidden) return
      const t = (performance.now() - t0) / 1000
      setD((antes) => {
        const nuevo = demoEn(t)
        return JSON.stringify(antes) === JSON.stringify(nuevo) ? antes : nuevo
      })
      if (hilo.current) hilo.current.style.transform = `scaleX(${1 - Math.min(t % 5.2, 1.9) / 4.4})`
    }, 80)
    return () => {
      window.clearInterval(id)
      ojo.disconnect()
    }
  }, [])

  const suma = d.orden.reduce((x, y) => x + y, 0)
  const dibujo: Record<ModoJugable, React.ReactNode> = {
    classic: (
      <div className="vs-d-cl">
        <div className="vs-d-fila">
          <div className="vs-hilo">
            <i ref={hilo} />
          </div>
          <span className={`vs-d-vale${d.resuelto ? ' vs-ya' : ''}`}>{(d.resuelto ? '+' : '') + cifra(d.vale)}</span>
        </div>
        {[46, 62, 38].map((w, i) => (
          <div key={w} className={`vs-d-op${d.resuelto && i === 1 ? ' vs-si' : ''}`} style={variables({ '--w': `${w}%` })}>
            <b>{LETRAS[i]}</b>
            <u />
          </div>
        ))}
      </div>
    ),
    mir_rank: (
      <>
        <span className="vs-d-tot">{unidad('mir_rank', suma)}</span>
        <div className="vs-d-or">
          {d.orden.map((p, i) => (
            <span key={i} className={p > 0 ? 'vs-mas' : p < 0 ? 'vs-men' : ''}>
              {p ? conSigno(p) : '·'}
            </span>
          ))}
        </div>
      </>
    ),
    survival: (
      <div className="vs-d-gu">
        {[12, 4, 10].map((a, i) => (
          <div key={a} className={d.vidas[i] <= 0 ? 'vs-fuera' : d.gana && i === 2 ? 'vs-gana' : ''}>
            <Cara avatar={a} />
            <p>
              <Corazon className={d.vidas[i] > 0 ? '' : 'vs-no'} />
              <Corazon className={d.vidas[i] > 1 ? '' : 'vs-no'} />
            </p>
          </div>
        ))}
      </div>
    ),
  }

  return (
    <div className="vs-modos" ref={caja}>
      {MODOS.map((m, i) => (
        <article key={m.id} className="vs-st vs-modo" data-e style={orden(2 + i)}>
          <div className="vs-demo" style={variables({ '--dm': FONDO[m.id] })} aria-hidden="true">
            {dibujo[m.id]}
          </div>
          <div className="vs-modo-t">
            <h3>{m.nombre}</h3>
            <p>{m.que}</p>
            <button type="button" className="vs-gh vs-tinta" disabled={ocupado} onClick={() => alJugar(m.id)}>
              <Ms>play_arrow</Ms>Jugar
            </button>
          </div>
        </article>
      ))}
    </div>
  )
}
