'use client'

import { useEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import LandingSwitcher from './LandingSwitcher'
import { monta, type MotorFalla, type SeccionFalla } from './falla/motor'
import './falla/falla.css'

/* ────────────────────────────────────────────────────────────────────────
   Landing «Falla aquí. No en el MIR.» (/falla-aqui)

   Una sola pregunta es el hilo: se responde arriba, se ve que volvió a caer
   cuatro años después y se la sigue por el Daily, el Panel, el repaso y el
   examen. Luego, las herramientas a lo largo de un día, con cuántas preguntas
   llegas a tu MIR, los planes y las dudas.

   Aquí solo está el contenido, que se pinta una vez y sale ya del servidor.
   Todo lo que se mueve (los puntos, los textos que entran y salen, la pregunta
   de arriba) lo lleva falla/motor.js: por eso no hay estado de React.
   ──────────────────────────────────────────────────────────────────────── */

const REGISTRO = '/auth?modo=registro'

const MENU: [SeccionFalla, string][] = [
  ['funciona', 'Cómo funciona'],
  ['dia', 'Qué incluye'],
  ['planes', 'Precio'],
  ['dudas', 'Dudas'],
]

const DAILY = [
  ['Nefrología', '1 min 04 s'],
  ['Psiquiatría', '48 s'],
  ['Cardiología', '1 min 31 s'],
  ['Reumatología', '1 min 22 s'],
  ['Estadística', '1 min 10 s'],
]

const MOMENTOS = [
  { hora: '8:45', donde: 'En el metro', titulo: 'Las flashcards que tocan hoy.', texto: 'Ni una más. Las escribes tú o salen de tus apuntes, y cada una vuelve a su ritmo.' },
  { hora: '11:30', donde: 'En la biblioteca', titulo: 'Tus apuntes, listos para estudiar.', texto: 'Subes un PDF, un Word o un PowerPoint y la IA te prepara un mapa mental, flashcards y un resumen con huecos.' },
  { hora: '17:00', donde: 'Al empezar un tema', titulo: 'Qué cae de cada asignatura.', texto: 'Trece guías con los temas ordenados por lo que se han preguntado, para que sepas qué mirar primero.' },
  { hora: '19:30', donde: 'Un rato suelto', titulo: 'Electros, desde cero.', texto: 'Una academia para aprender a leerlos paso a paso y trazados de 12 derivaciones para practicar.' },
  { hora: '22:00', donde: 'Con tu grupo', titulo: 'Un duelo antes de dormir.', texto: 'En Versus todos respondéis la misma pregunta con el mismo reloj. Se entra con un código.' },
]

/* Los planes son los de «Elige tu plan», en el onboarding (PasoPlan.tsx): si cambian allí, cambian aquí. */
const GRATIS = ['El Daily: cinco preguntas al día', 'La explicación de cada una', 'Tu percentil y tus estadísticas del Daily', 'Versus, para retar a tu grupo', 'MedGuess, el juego de palabras médicas']
const PLUS = ['Mazos y flashcards con repaso espaciado', 'Simulacros con netas y nota', 'Panel de rendimiento', 'Mapas mentales y resúmenes activos', '50 créditos de IA al mes para probarla']
const PRO = ['700 créditos de IA al mes', 'Mapas, flashcards y resúmenes desde tus documentos', 'Libros enteros, tema a tema', 'Rehacer o ampliar las ramas de un mapa']

const DUDAS = [
  ['¿Y si ya voy a una academia?', 'Encaja bien. La academia te da el temario; MirDaily comprueba cada día qué se te ha quedado y te devuelve lo que no. También puedes pasar tus apuntes a flashcards y mapas.'],
  ['¿Las preguntas son del MIR de verdad?', 'Sí. Son las de los exámenes oficiales de 2016 a 2026, con su año y su número, y sin las anuladas. El de 2026 se está terminando de cargar.'],
  ['¿Es pronto si todavía estoy en la carrera?', 'No. Las cinco te llevan siete minutos y te enseñan qué se pide de cada asignatura mientras la estudias. Llegas al último curso con cientos ya vistas.'],
  ['¿Qué pasa cuando acabe la beta?', 'Plus y Pro pasarán a ser de pago y Gratis se queda como está. No te pedimos tarjeta, así que no hay ningún cobro automático.'],
  ['¿Puedo usarlo en el móvil?', 'Sí, desde el navegador. Tu racha, tus mazos y tus fallos son los mismos en el móvil y en el ordenador.'],
]

const orden = (i: number) => ({ '--i': i }) as CSSProperties
const PILDORA = 'M116 8H193A31 31 0 0 1 193 70H39A31 31 0 0 1 39 8Z'

function Flecha() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M6 13l6 6 6-6" />
    </svg>
  )
}

function Opciones({ textos, buena }: { textos: string[]; buena?: number }) {
  return textos.map((t, i) =>
    buena === undefined ? (
      <button key={t} type="button" className="op"><span>{i + 1}</span>{t}</button>
    ) : (
      <div key={t} className={i === buena ? 'op buena' : 'op'}><span>{i + 1}</span>{t}</div>
    ),
  )
}

function Paso({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <>
      <span className="n" aria-hidden="true">{n}</span>
      <h3>{titulo}</h3>
      <p className="entradilla">{children}</p>
    </>
  )
}

export default function LandingV10() {
  const router = useRouter()
  const cajaRef = useRef<HTMLDivElement>(null)
  const telonRef = useRef<HTMLDivElement>(null)
  const motorRef = useRef<MotorFalla | null>(null)

  useEffect(() => {
    if (!cajaRef.current || !telonRef.current) return
    const motor = monta(cajaRef.current, telonRef.current)
    motorRef.current = motor
    return () => {
      motorRef.current = null
      motor.quita()
    }
  }, [])

  const va = (e: MouseEvent, seccion: SeccionFalla, foco?: boolean) => {
    if (!motorRef.current) return
    e.preventDefault()
    motorRef.current.va(seccion, foco)
  }

  /* Con Ctrl, Mayús o el botón central, que se abra donde toque; si no, primero cae el telón. */
  const sale = async (e: MouseEvent<HTMLAnchorElement>, destino: string) => {
    if (!motorRef.current || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    await motorRef.current.sale(e)
    router.push(destino)
  }

  const cta = (texto: string, clase = 'btn', destino = REGISTRO) => (
    <Link className={clase} href={destino} onClick={(e) => void sale(e, destino)}>
      {clase === 'btn' || clase === 'btn chico' ? <i /> : null}
      {texto}
    </Link>
  )

  return (
    <>
      <div className="lfa" ref={cajaRef} data-tono="crema">
        <a className="salta" href="#funciona" onClick={(e) => va(e, 'funciona', true)}>Ir a cómo funciona</a>
        <canvas id="lienzo" aria-hidden="true" />
        <div className="rotulos" aria-hidden="true">
          <div id="r-anios1" />
          <div id="r-anios2" />
          <div id="r-mapa" />
          <div id="r-curva" />
          <div id="r-nota">
            <div className="marcador">
              {['aciertos', 'fallos', 'netas', 'nota'].map((t) => (
                <div key={t}><b>0</b><em>{t}</em></div>
              ))}
            </div>
            <span className="num" id="nota-ej">Datos de ejemplo</span>
          </div>
          <div id="r-reloj" />
        </div>

        <header className="cab">
          <a className="logo" id="logo" href="#inicio" aria-label="MirDaily, ir al principio" onClick={(e) => va(e, 'inicio')}>
            <svg viewBox="0 0 232 78" aria-hidden="true">
              <defs>
                <mask id="lfa-m-cose" maskUnits="userSpaceOnUse" x="-10" y="-10" width="252" height="98">
                  <path className="cose" pathLength={100} d={PILDORA} />
                </mask>
              </defs>
              <path className="puntada" mask="url(#lfa-m-cose)" d={PILDORA} />
            </svg>
            <span className="logo-letras" aria-hidden="true">
              {[...'MirDaily'].map((l, i) => <span key={i} style={orden(i)}>{l}</span>)}
            </span>
          </a>
          <nav className="menu" aria-label="Secciones">
            {MENU.map(([id, texto]) => (
              <a key={id} href={`#${id}`} onClick={(e) => va(e, id)}>{texto}</a>
            ))}
          </nav>
          <div className="cab-der">
            {cta('Entrar', 'entrar', '/auth')}
            {cta('Empieza gratis', 'btn chico')}
          </div>
        </header>

        <main>
          <section id="inicio" className="duo">
            <div className="textos">
              <div className="t1">
                <h1><span style={orden(0)}>Falla aquí.</span> <span style={orden(1)}>No en el MIR.</span></h1>
                <p className="entradilla">MirDaily es tu entrenamiento diario para el examen: cinco preguntas oficiales cada día y un repaso que insiste en las que fallas.</p>
                <div className="acciones">
                  {cta('Empieza gratis')}
                  <a className="enlace" href="#funciona" onClick={(e) => va(e, 'funciona')}>Mira cómo funciona <Flecha /></a>
                </div>
                <p className="nota-peq">Sin tarjeta. Prueba con esta pregunta, sin registrarte.</p>
              </div>
              <div className="t2" id="t2">
                <div>
                  <h2>Cayó en 2020.<br />Y volvió en 2024.</h2>
                  <p className="entradilla">Otras palabras, la misma pregunta y la misma respuesta. Quien ya la había trabajado, la tenía hecha.</p>
                </div>
              </div>
            </div>
            <div className="mesa" id="mesa">
              <article className="ui carta" id="cA" aria-labelledby="enA">
                <ol className="huecos" id="huecosA" aria-hidden="true"><li /><li /><li /><li /><li /></ol>
                <p className="de">MIR 2020, pregunta 114 · Nefrología</p>
                <p className="enun" id="enA">¿En cuál de las siguientes situaciones puede aparecer una <mark>acidosis metabólica sin anion gap elevado</mark>?</p>
                <div className="ops" id="ops" role="group" aria-labelledby="enA">
                  <Opciones textos={['Insuficiencia renal.', 'Cetoacidosis diabética.', 'Diarrea.', 'Ayuno prolongado.']} />
                </div>
                <div className="pliega" id="pliega"><div><div className="clave" id="clave" aria-live="polite" /></div></div>
              </article>
              <article className="ui carta" id="cB" aria-labelledby="enB">
                <p className="de"><span className="hueco" id="huecoB" />MIR 2024, pregunta 141 · Nefrología</p>
                <p className="enun" id="enB">¿Cuál de las siguientes es causa de <mark>acidosis metabólica con brecha aniónica (anion gap) normal</mark>?</p>
                <div className="ops">
                  <Opciones buena={1} textos={['Acidosis láctica por metformina.', 'Diarrea aguda.', 'Cetoacidosis diabética.', 'Intoxicación por metanol.']} />
                </div>
              </article>
            </div>
          </section>

          <section className="paso" id="repite">
            <div>
              <h2>18 preguntas han vuelto casi calcadas.</h2>
              <p className="entradilla">Cada arco une dos exámenes, de 2016 a 2026. Y hay 19 temas que cayeron todos los años hasta 2025. Por eso aquí se entrena con preguntas oficiales.</p>
            </div>
          </section>

          <section id="funciona" aria-labelledby="h-funciona">
            <div className="lema">
              <h2 id="h-funciona">Cuatro pasos. El primero dura siete minutos.</h2>
              <p className="entradilla">Así un fallo de hoy acaba siendo un acierto en el examen.</p>
              <ol className="fila5" id="fila5" aria-hidden="true"><li /><li /><li /><li /><li /></ol>
            </div>
            <div className="primero" id="paso1">
              <div className="txt">
                <Paso n={1} titulo="Respondes cinco preguntas.">Cada medianoche salen cinco nuevas, todas de exámenes oficiales. Al terminar tienes la explicación de cada una y tu percentil del día.</Paso>
              </div>
              <div className="ui dia-ui" id="pDaily">
                <header><strong>El Daily de hoy</strong><span className="ejemplo">Ejemplo</span></header>
                <ol className="filas" id="filas">
                  {DAILY.map(([asignatura, tiempo]) => (
                    <li key={asignatura}><span className="hueco" /><b>{asignatura}</b><em>{tiempo}</em></li>
                  ))}
                </ol>
                <div className="percentil" id="percentil"><p>Percentil de hoy <b>0</b></p><div className="barra"><i /></div></div>
              </div>
            </div>
            <div className="paso" id="paso2">
              <div>
                <Paso n={2} titulo="Ves dónde se te escapan.">El Panel cruza lo que aciertas con lo que más cae. Abajo a la derecha está lo que más puntos te puede dar: empieza por ahí.</Paso>
              </div>
            </div>
            <div className="paso" id="paso3">
              <div>
                <Paso n={3} titulo="La que fallas, vuelve.">Se guarda sola en tu mazo de falladas hasta que la aciertas. Y lo que pases a flashcards vuelve al día siguiente, a los 3 días, a los 10 y al mes: justo cuando ibas a olvidarlo.</Paso>
              </div>
            </div>
            <div className="paso" id="paso4">
              <div>
                <Paso n={4} titulo="Y el día del examen, ya la conoces.">Ensáyalo entero cuando quieras: 210 preguntas en cuatro horas y media, con tus netas y tu nota al acabar.</Paso>
              </div>
            </div>
          </section>

          <section id="dia" aria-labelledby="h-dia">
            <div className="fijo">
              <div className="momentos" id="momentos">
                <div>
                  <h2 id="h-dia">Tu día tiene 1.440 minutos. Las cinco te piden siete.</h2>
                  <p className="entradilla">Cada punto es un minuto. El resto de MirDaily, cuando te venga bien.</p>
                </div>
                {MOMENTOS.map((m) => (
                  <div key={m.hora}>
                    <span className="cuando-es"><b>{m.hora}</b> {m.donde}</span>
                    <h3>{m.titulo}</h3>
                    <p className="entradilla">{m.texto}</p>
                  </div>
                ))}
              </div>
              <Pantallas />
            </div>
          </section>

          <section id="cuando" aria-labelledby="h-cuando">
            <div className="fijo">
              <div>
                <fieldset className="cursos" id="cursos"><legend>¿Cuándo te examinas?</legend></fieldset>
                <h2 id="h-cuando">Si empiezas hoy, llegas con <b id="llegas">0</b> preguntas hechas.</h2>
                <p className="entradilla" id="llegas-txt" />
                <div className="acciones">{cta('Empieza hoy')}</div>
              </div>
            </div>
          </section>

          <section id="planes" aria-labelledby="h-planes">
            <div className="centro">
              <div className="cabeza">
                <h2 id="h-planes">Empieza gratis.<br />Sin tarjeta.</h2>
                <p className="entradilla">Plus y Pro tampoco cuestan nada mientras dure la beta.</p>
              </div>
              <div className="tres">
                <article className="ui plan">
                  <h3>Gratis</h3>
                  <p className="precio">0 €</p>
                  <p className="plazo">Para siempre</p>
                  <ul id="lista-gratis">{GRATIS.map((t) => <li key={t}><span className="hueco" />{t}</li>)}</ul>
                  {cta('Empieza gratis')}
                </article>
                <article className="ui plan dos">
                  <h3>Plus</h3>
                  <p className="precio">0 €</p>
                  <p className="plazo">Durante la beta</p>
                  <ul>
                    <li className="antes">Todo lo de Gratis, y además:</li>
                    {PLUS.map((t) => <li key={t}><i />{t}</li>)}
                  </ul>
                  {cta('Prueba Plus', 'btn claro')}
                </article>
                <article className="ui plan pro">
                  <h3>Pro</h3>
                  <p className="precio">0 €</p>
                  <p className="plazo">Durante la beta</p>
                  <ul>
                    <li className="antes">Todo lo de Plus, y además:</li>
                    {PRO.map((t) => <li key={t}><i />{t}</li>)}
                  </ul>
                  {cta('Prueba Pro', 'btn claro')}
                </article>
              </div>
              <p className="pie-planes">Para que te hagas una idea: pasar 8 páginas de apuntes a flashcards gasta unos 6 créditos, y siempre ves el precio antes de generar. Estudiar y repasar no gasta nunca. La Biblioteca, los electros y la Sala Zen también están abiertos durante la beta.</p>
            </div>
          </section>

          <section id="dudas" aria-labelledby="h-dudas">
            <div className="dudas-in">
              <h2 id="h-dudas">Lo que te estás preguntando.</h2>
              <div>
                {DUDAS.map(([pregunta, respuesta], i) => (
                  <details key={pregunta} className="duda" open={i === 0}>
                    <summary><span className="hueco" />{pregunta}</summary>
                    <p>{respuesta}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          <section id="fin" aria-labelledby="h-fin">
            <div className="fijo">
              <div id="fago" aria-hidden="true" />
              <h2 id="h-fin">Cuando vuelva a caer, te la sabrás.</h2>
              <p className="entradilla" id="fin-txt">Las cinco de hoy ya te están esperando.</p>
              {cta('Empieza gratis')}
              <p className="peq">Con tu correo o con Google. Sin tarjeta.</p>
              <footer>
                <span>© {new Date().getFullYear()} MirDaily</span>
                <nav aria-label="Legal">
                  <Link href="/privacidad">Privacidad</Link>
                  <Link href="/aviso-legal">Aviso legal</Link>
                </nav>
              </footer>
            </div>
          </section>
        </main>

        <div id="cinco" aria-hidden="true" />
        <div id="ficha" aria-hidden="true"><div><strong /><span /></div></div>
      </div>

      <LandingSwitcher />
      <div className="lfa-telon" ref={telonRef} aria-hidden="true" />
    </>
  )
}

/** Lo que se ve dentro del reloj a cada hora. Son dibujos: el texto que cuenta está al lado. */
function Pantallas() {
  return (
    <div className="pantallas" id="pantallas" aria-hidden="true">
      <div className="siete"><b>7</b><span>minutos</span><em>a ritmo de examen</em></div>

      <div className="flash" id="flash">
        <div className="gira">
          <span className="ui cara f"><small>Nefrología</small><b>Acidosis con anion gap normal: ¿causa típica?</b></span>
          <span className="ui cara r"><b>Diarrea.</b><small>Se pierde bicarbonato y sube el cloro.</small></span>
        </div>
        <ul className="notas">
          <li>No me la sabía<span>10 min</span></li>
          <li>Me costó<span>14 días</span></li>
          <li>Me la sabía<span>19 días</span></li>
        </ul>
      </div>

      <div className="ia">
        <div className="ui doc"><i /><i /><i /><i /><i /><i /><em>Nefro 4.pdf<br />8 páginas</em><span className="lee" /></div>
        <ul>
          <li className="ui" style={orden(0)}>
            <svg viewBox="0 0 40 40">
              <path d="M14 20h5c4 0 3-11 8-11M19 20h8M19 20c4 0 3 11 8 11" />
              <circle className="c" cx="9" cy="20" r="5" /><circle className="v" cx="31" cy="9" r="4" /><circle className="v" cx="31" cy="20" r="4" /><circle className="v" cx="31" cy="31" r="4" />
            </svg>
            <span>Mapa mental<small>por ramas, editable</small></span>
          </li>
          <li className="ui" style={orden(1)}>
            <svg viewBox="0 0 40 40">
              <rect className="c" x="13" y="6" width="20" height="26" rx="4" transform="rotate(9 23 19)" /><rect x="7" y="8" width="20" height="26" rx="4" fill="#fff" />
              <path d="M12 17h10M12 23h7" />
            </svg>
            <span>Flashcards<small>las revisas y guardas</small></span>
          </li>
          <li className="ui" style={orden(2)}>
            <svg viewBox="0 0 40 40"><path d="M6 10h28M6 20h7M27 20h7M6 30h20" /><rect className="c" x="15" y="15.5" width="10" height="9" rx="3" /></svg>
            <span>Resumen<small>con huecos por rellenar</small></span>
          </li>
        </ul>
      </div>

      <div className="ui guia">
        <header><strong>Cardiología</strong><span className="ejemplo">2016-2026</span></header>
        <ul id="barras" />
      </div>

      <div className="ui electro" id="electro" />

      <div className="ui versus">
        <header><strong>Versus</strong><span>482 913</span></header>
        <ol id="carrera">
          <li className="yo">Tú<i /><b>0</b></li>
          <li>Lucía<i /><b>0</b></li>
          <li>Nacho<i /><b>0</b></li>
          <li>Marta<i /><b>0</b></li>
        </ol>
      </div>
    </div>
  )
}
