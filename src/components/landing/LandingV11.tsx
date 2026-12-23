'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import Link from 'next/link'
import LandingSwitcher from './LandingSwitcher'
import { arranca } from './vuelta/motor'
import './vuelta/vuelta.css'

/* ────────────────────────────────────────────────────────────────────────
   Landing «Una vuelta completa» (/una-vuelta)

   La sangre sale del corazón de la portada y recorre la página entera; en cada
   parada, un mecanismo real del cuerpo explica una herramienta.

   Aquí solo está el contenido, que ya sale del servidor. Todo lo que se mueve
   lo lleva vuelta/motor.ts, que escribe directamente en el DOM: por eso no hay
   estado de React. Los dibujos son Lottie (public/lottie/landing-vuelta) y se
   generan por código en LAB/landing/organos.
   ──────────────────────────────────────────────────────────────────────── */

const REGISTRO = '/auth?modo=registro'

const OPCIONES = ['Lidocaína IV.', 'Amiodarona IV.', 'Procainamida IV.', 'Cardioversión eléctrica urgente.']

const REPASOS = [['Hoy', '3 receptores'], ['En unos días', '6 receptores'], ['En unas semanas', '10 receptores']]

const RESTO = [
  ['mini-examen', 'Simulacros', '210 preguntas en cuatro horas y media, como el día del examen. O uno corto, a tu medida.'],
  ['mini-mapa', 'Mapas mentales', 'Dibújalos tú o deja que la IA te prepare el primero.'],
  ['mini-trazado', 'Electros', 'Una academia para leerlos paso a paso y un explorador para compararlos.'],
  ['mini-reflejo', 'Versus', 'La misma pregunta y el mismo reloj para todo tu grupo. Ganan los reflejos.'],
  ['mini-atlas', 'Biblioteca', 'Guías por asignatura, hechas a partir de lo que ha preguntado el MIR.'],
]

const DUDAS = [
  ['¿Las preguntas son del MIR de verdad?', 'Sí. Son las de los exámenes oficiales de 2016 a 2026, con su año y su número, y sin las anuladas.'],
  ['¿Cuánto cuesta?', 'El Daily, sus estadísticas, Versus y MedGuess son gratis. El resto de herramientas también, mientras dure la beta.'],
  ['¿Y si ya voy a una academia?', 'Encaja bien. La academia te da el temario; aquí compruebas cada día lo que se te ha quedado y guardas lo que fallas.'],
  ['¿Cuánto tiempo necesito?', 'Unos seis minutos y medio al día para las cinco, si vas a ritmo de examen. Repasar las falladas, lo que quieras.'],
  ['¿Puedo usarlo en el móvil?', 'Sí, desde el navegador. Tu racha y tus mazos son los mismos en el móvil y en el ordenador.'],
]

/** Una etiqueta de la portada: dónde va, hasta dónde llega su línea y en qué fotogramas se enciende. */
const nota = (top: string, linea: number) => ({ top, '--l': `calc(var(--c)*${linea})` }) as CSSProperties

export default function LandingV11() {
  const raiz = useRef<HTMLDivElement>(null)

  useEffect(() => (raiz.current ? arranca(raiz.current) : undefined), [])

  return (
    <>
      <div className="lvu" ref={raiz}>
        <a className="salta" href="#caso">Ir a la pregunta de hoy</a>
        <header className="cab">
          <a className="logo" href="#corazon" aria-label="MirDaily, ir al principio">
            <svg viewBox="0 0 232 78" aria-hidden="true"><path d="M116 8H193A31 31 0 0 1 193 70H39A31 31 0 0 1 39 8Z" /></svg>
            <b aria-hidden="true">MirDaily</b>
          </a>
          <div className="cab-der">
            <Link className="entrar" href="/auth">Entrar</Link>
            <Link className="btn chico" href={REGISTRO}>Empieza gratis</Link>
          </div>
        </header>

        <main>
          <svg id="vaso" aria-hidden="true" />
          <div id="celulas" aria-hidden="true" />

          <section id="corazon">
            <div className="c dos">
              <div className="txt">
                <h1>Aprender también es fisiología.</h1>
                <p className="guia">
                  Tu cuerpo sabe de constancia, de memoria y de descanso. MirDaily lo aprovecha para preparar el MIR: cinco preguntas reales al día y
                  herramientas para las que falles.
                </p>
                <div className="acc">
                  <Link className="btn" href={REGISTRO}>Empieza gratis</Link>
                  <a className="enlace" href="#caso">
                    Sigue la sangre
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 2v11M3 8.5l5 5 5-5" /></svg>
                  </a>
                </div>
              </div>
              <div className="org org-cor" role="img" aria-label="Corazón latiendo. Se ve el impulso eléctrico pasar del nodo sinusal al nodo AV y a la red de Purkinje.">
                <div className="lienzo" id="cor1" data-organo="corazon" />
                <span className="nota-org" data-f="55-11" style={nota('33.6%', 0.145)}>Nodo sinusal</span>
                <span className="nota-org" data-f="8-20" style={nota('47%', 0.275)}>Nodo AV</span>
                <span className="nota-org" data-f="13-27" style={nota('71.6%', 0.275)}>Red de Purkinje</span>
              </div>
            </div>
          </section>

          <section id="caso">
            <div className="c">
              <div className="txt">
                <h2>Cinco preguntas al día. Empieza por esta.</h2>
                <p className="guia">El Daily son cinco preguntas que ya han caído en el MIR. En esta, el paciente no puede esperar.</p>
              </div>
              <div className="monitor" id="monitor">
                <div className="mini-cor org"><div className="lienzo" id="cor2" data-organo="corazon" data-solo="" /></div>
                <div className="pista" role="img" aria-label="Trazado del monitor"><div id="electro" data-organo="electro" data-solo="" /></div>
                <dl className="vit">
                  <div><dt>Frecuencia</dt><dd id="v-fc">188</dd></div>
                  <div><dt>Tensión</dt><dd id="v-ta">70/40</dd></div>
                </dl>
                <div className="fogon" id="fogon" />
              </div>
              <div className="preg">
                <p className="de">MIR 2024, pregunta 118 · Cardiología</p>
                <h3>
                  Paciente de 65 años con antecedentes de un infarto de miocardio de cara anterior que presenta una taquicardia con QRS ancho que se acompaña de
                  hipotensión (TA 70/40 mmHg) y de obnubilación. ¿Cuál de los siguientes es el tratamiento de elección?
                </h3>
                <div className="ops" id="ops">
                  {OPCIONES.map((o, i) => <button type="button" key={o}><span>{i + 1}</span>{o}</button>)}
                </div>
                <div className="clave" id="clave" aria-live="polite" hidden />
              </div>
            </div>
          </section>

          <section id="sinapsis">
            <div className="c dos">
              <div className="txt">
                <h2>Lo que repasas, se queda.</h2>
                <p className="guia">Una sinapsis que se usa gana receptores AMPA y responde más a la misma señal. Es la potenciación a largo plazo.</p>
                <p>Las flashcards de MirDaily van a por eso: cada tarjeta vuelve justo antes de que la olvides, y cada vez tarda más en volver.</p>
                <div className="rondas" id="rondas" role="group" aria-label="Repasos">
                  {REPASOS.map(([cuando, cuantos], i) => <button type="button" key={cuando} aria-pressed={i === 0}><i />{cuando}<em>{cuantos}</em></button>)}
                </div>
              </div>
              <div className="org" role="img" aria-label="Sinapsis: llega el impulso, se libera el neurotransmisor y, con cada repaso, la neurona siguiente tiene más receptores y responde más.">
                <div className="lienzo" id="sina" data-organo="sinapsis" data-solo="" />
              </div>
            </div>
          </section>

          <section id="ribosoma">
            <div className="c dos">
              <div className="org" role="img" aria-label="Un ribosoma lee la hebra que sale de unos apuntes y va soltando una cadena de tarjetas que cae en un mazo.">
                <div className="lienzo" data-organo="ribosoma" />
              </div>
              <div className="txt">
                <h2>Tus apuntes, traducidos.</h2>
                <p className="guia">
                  Un ribosoma lee la hebra de tres en tres letras y devuelve una proteína. Aquí subes un PDF y la IA te devuelve flashcards, resúmenes con huecos o
                  un mapa mental.
                </p>
                <p>Antes de guardar nada lo revisas tú: corriges, quitas y te quedas con lo que te sirve.</p>
              </div>
            </div>
          </section>

          <section id="glomerulo">
            <div className="c dos">
              <div className="txt">
                <h2>Lo que sabes se filtra. Lo que fallas vuelve.</h2>
                <p className="guia">El glomérulo deja pasar lo pequeño y devuelve a la sangre lo que no cabe. Con tus preguntas pasa lo mismo.</p>
                <ul className="lee">
                  <li>
                    <svg viewBox="0 0 30 26" aria-hidden="true"><circle cx="8" cy="9" r="6" fill="#4FA39A" /><circle cx="21" cy="16" r="6" fill="#F0A92E" /></svg>
                    <span><strong>Las que dominas</strong> pasan la barrera y dejan de ocuparte tiempo.</span>
                  </li>
                  <li>
                    <svg viewBox="0 0 30 26" aria-hidden="true"><ellipse cx="15" cy="13" rx="14" ry="10" fill="#C2372C" /><ellipse cx="15" cy="13" rx="6" ry="4" fill="#8F241B" /></svg>
                    <span><strong>Las que fallas</strong> siguen en circulación: vuelven en tus mazos y en el simulacro inteligente.</span>
                  </li>
                </ul>
              </div>
              <div className="org" role="img" aria-label="Glomérulo renal: los solutos pequeños atraviesan la barrera y bajan por el túbulo; los hematíes y las proteínas siguen en la sangre.">
                <div className="lienzo" id="glo" data-organo="glomerulo" />
              </div>
            </div>
          </section>

          <section id="pulmones">
            <div className="c dos">
              <div className="org" role="img" aria-label="Pulmones que se llenan durante cuatro segundos y se vacían durante seis.">
                <div className="lienzo" id="pulm" data-organo="pulmones" />
              </div>
              <div className="txt">
                <h2>También hay que respirar.</h2>
                <p className="ritmo" aria-hidden="true"><b id="cuenta">4</b><span id="fase">Coge aire</span></p>
                <p className="guia">Cuatro segundos para coger aire y seis para soltarlo. Prueba un par de veces.</p>
                <p>La Sala Zen es ese rato para ti: bloques de estudio y de descanso, a solas o con más gente estudiando a tu lado.</p>
              </div>
            </div>
          </section>

          <section id="resto">
            <div className="c">
              <h2>El resto del organismo.</h2>
              <ul>
                {RESTO.map(([dibujo, nombre, texto]) => (
                  <li key={nombre}>
                    <div className="mini org"><div className="lienzo" data-organo={dibujo} /></div>
                    <h3>{nombre}</h3>
                    <p>{texto}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section id="dudas">
            <div className="c dos">
              <div className="txt">
                <h2>Pregúntale al fago.</h2>
                <p className="guia">Es nuestra mascota. Solo ataca bacterias.</p>
                <div className="fago" aria-hidden="true">
                  <div id="fago-reposo" data-organo="reposo" data-solo="" />
                  <div id="fago-habla" data-organo="hablando" data-solo="" />
                </div>
              </div>
              <div>
                {DUDAS.map(([duda, respuesta]) => (
                  <details className="duda" key={duda}>
                    <summary>
                      {duda}
                      <svg viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M10 3v14M3 10h14" /></svg>
                    </summary>
                    <p>{respuesta}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          <section id="vuelta">
            <div className="c dos">
              <div className="txt">
                <h2>Una vuelta completa.</h2>
                <p className="guia">La sangre tarda alrededor de un minuto en recorrerte entero. Las cinco de hoy, unos seis. Y mañana, otra vuelta.</p>
                <Link className="btn" href={REGISTRO}>Empieza gratis</Link>
                <p className="fin">Con tu correo o con Google. Sin tarjeta.</p>
              </div>
              <div className="org" aria-hidden="true"><div className="lienzo" id="cor3" data-organo="corazon" /></div>
            </div>
          </section>
        </main>
        <footer>
          <p>© 2026 MirDaily</p>
          <nav aria-label="Legal"><Link href="/privacidad">Privacidad</Link><Link href="/aviso-legal">Aviso legal</Link></nav>
        </footer>
      </div>
      <LandingSwitcher />
    </>
  )
}
