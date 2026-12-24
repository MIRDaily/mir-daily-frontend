'use client'

/* ════════════════════════════════════════════════════════════════════════
   Los sobres del Daily en dibujo animado: la variante de /dashboard que se
   enciende en Ajustes › «Pantallas en prueba». Los de siempre siguen en la
   propia página.

   Solo cambia el sobre y cómo salen las cartas; el botón, el interruptor, la
   barra y los tiempos son los de siempre, y los pone la página. Aquí se ven
   unas fotos mientras carga el motor (motor.ts, que va aparte) y, si no hay
   WebGL, se quedan ellas: entonces la página enseña sus cartas de siempre.
═══════════════════════════════════════════════════════════════════════════ */
import Image from 'next/image'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { DIARIO, ordenCon } from './coreografia'
import type { Medidas, MotorSobres } from './motor'

const NOMBRES = ['semanal', 'MIRDaily', 'de recompensa']
const FOTOS = ['semanal', 'diario', 'recompensa']
/** Los huecos de izquierda, centro y derecha: las medidas de los sobres de siempre. */
const HUECOS = [
  'left-0 md:left-10 lg:left-24 w-56 md:w-[min(14rem,23vh)] hidden sm:block -rotate-6 opacity-50',
  'left-1/2 -translate-x-1/2 w-72 md:w-[min(20rem,33vh)] z-10',
  'right-0 md:right-10 lg:right-24 w-56 md:w-[min(14rem,23vh)] hidden sm:block rotate-6 opacity-50',
]

/** Lo que sobresale el lienzo por arriba y por abajo: por ahí vuelan las cartas y salta la tinta. */
const VUELO = { arriba: 230, abajo: 80 }

function medir(raiz: HTMLElement): Medidas | null {
  const [izquierda, centro] = raiz.querySelectorAll<HTMLElement>('[data-hueco]')
  const { clientWidth: ancho, clientHeight: seccion } = raiz
  if (!ancho || !seccion) return null // con la pregunta delante, la página está escondida
  const vw = document.documentElement.clientWidth
  const sobre = centro.offsetWidth
  return {
    sobre,
    seccion,
    separacion: Math.max(ancho / 2 - izquierda.offsetLeft - izquierda.offsetWidth / 2, sobre * (vw < 640 ? 1.05 : 0.72)),
    ancho: Math.min(vw, 1100),
    alto: seccion + VUELO.arriba + VUELO.abajo,
    arriba: seccion / 2 + VUELO.arriba,
  }
}

interface Props {
  /** Qué sobre va en el centro: 0 semanal, 1 Daily, 2 recompensa. */
  centro: number
  alCentrar: (i: number) => void
  abriendo: boolean
  /** El Daily de hoy ya está hecho: el sobre se queda abierto. */
  hecho: boolean
  asignaturas: string[]
  /** ¿Se enseñan las asignaturas en las cartas? */
  mostrar: boolean
  /** Lo que dura la apertura, en milisegundos. */
  duracion: number
  /** No se puede abrir ahora (ya se está abriendo o comprobando). */
  bloqueado: boolean
  alAbrir: () => void
  /** Avisa de si el motor se encarga de las cartas o las tiene que poner la página. */
  alMotor: (listo: boolean) => void
}

export default function SobresCartoon({ centro, alCentrar, abriendo, hecho, asignaturas, mostrar, duracion, bloqueado, alAbrir, alMotor }: Props) {
  const raiz = useRef<HTMLDivElement>(null)
  const [motor, setMotor] = useState<MotorSobres | null>(null)
  /** Las fotos aguantan debajo hasta que el motor se ve entero. */
  const [conFotos, setConFotos] = useState(true)
  const abriendoRef = useRef(abriendo)
  const gesto = useRef<{ id: number; x0: number; y0: number; x: number; t: number; v: number; sobre: { i: number; d: number } | null; lleva: boolean } | null>(null)

  useEffect(() => { abriendoRef.current = abriendo }, [abriendo])

  useEffect(() => {
    const caja = raiz.current
    if (!caja) return
    let vivo = true
    let suyo: MotorSobres | null = null
    let espera: ReturnType<typeof setTimeout> | undefined
    // El lienzo se crea aquí y no en el JSX: al soltar su contexto ya no sirve para otra vez
    const lienzo = document.createElement('canvas')
    lienzo.className = 'pointer-events-none absolute left-1/2 z-20 block max-w-none -translate-x-1/2 opacity-0 transition-opacity duration-[350ms]'
    lienzo.style.top = `${-VUELO.arriba}px`
    const menos = window.matchMedia('(prefers-reduced-motion: reduce)')

    const mide = () => {
      const m = medir(caja)
      if (!m) return null
      lienzo.style.width = `${m.ancho}px`
      lienzo.style.height = `${m.alto}px`
      suyo?.mide(m)
      return m
    }
    const vuelveALasFotos = () => {
      if (!vivo) return
      lienzo.remove()
      setMotor(null)
      setConFotos(true)
      alMotor(false)
    }
    // Si ya se está abriendo el sobre con las fotos, se espera a que acabe
    const entra = () => {
      if (!vivo || !suyo) return
      if (abriendoRef.current) { espera = setTimeout(entra, 300); return }
      setMotor(suyo)
      alMotor(true)
      lienzo.style.opacity = '1'
      espera = setTimeout(() => setConFotos(false), 400)
    }
    const alCambiar = () => suyo?.quieto(menos.matches)

    void (async () => {
      try {
        const [{ crearMotor }, mallas] = await Promise.all([import('./motor'), fetch('/img/sobres/mallas.bin')])
        const medidas = vivo ? mide() : null
        if (!medidas) return
        caja.append(lienzo)
        const m = await crearMotor(lienzo, { mallas, medidas, quieto: menos.matches, alMedir: mide, alPerder: vuelveALasFotos })
        if (!vivo) { m?.destruye(); return }
        if (!m) { lienzo.remove(); return }
        suyo = m
        mide()
        entra()
      } catch (e) {
        console.error('Sobres del Daily: se quedan las fotos', e)
        lienzo.remove()
      }
    })()

    const ojo = new ResizeObserver(mide)
    ojo.observe(caja)
    window.addEventListener('resize', mide)
    menos.addEventListener('change', alCambiar)
    return () => {
      vivo = false
      clearTimeout(espera)
      ojo.disconnect()
      window.removeEventListener('resize', mide)
      menos.removeEventListener('change', alCambiar)
      suyo?.destruye()
      lienzo.remove()
      alMotor(false)
    }
  }, [alMotor])

  useEffect(() => { motor?.centra(centro) }, [motor, centro])

  useEffect(() => {
    if (!motor) return
    if (abriendo) {
      motor.abre({ asignaturas, mostrar, ms: duracion })
      return () => motor.abierto()
    }
    if (hecho) motor.abierto()
    else motor.cierra() // salió sin acabarlo: se podrá volver a abrir
  }, [motor, abriendo, hecho, asignaturas, mostrar, duracion])

  /* ───── puntero: el sobre sigue al ratón, se hunde al pulsarlo y se arrastra para pasar al siguiente ───── */
  const punto = (e: PointerEvent<HTMLDivElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect()
    return [e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY]
  }
  /** Lo que pasa al pulsar un sobre: el del Daily se abre; los de los lados vienen al centro. */
  const sePulsa = (s: { i: number; d: number } | null) => !!s && !abriendo && (s.d !== 0 || (s.i === DIARIO && !hecho && !bloqueado))

  const alBajar = (e: PointerEvent<HTMLDivElement>) => {
    if (!motor || e.button) return
    const [x, y] = punto(e)
    const sobre = motor.que(x, y)
    e.currentTarget.setPointerCapture(e.pointerId)
    gesto.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, t: e.timeStamp, v: 0, sobre, lleva: false }
    if (sobre?.d === 0) motor.aprieta(x, y)
  }
  const alMover = (e: PointerEvent<HTMLDivElement>) => {
    if (!motor) return
    const [x, y] = punto(e)
    const g = gesto.current
    if (g?.id === e.pointerId) {
      if (!g.lleva && Math.abs(e.clientX - g.x0) > 9 && motor.coge()) {
        g.lleva = true
        g.x0 = e.clientX
        motor.afloja()
      }
      if (g.lleva) {
        g.v = g.v * 0.6 + ((e.clientX - g.x) / Math.max(1, e.timeStamp - g.t)) * 1000 * 0.4
        g.x = e.clientX
        g.t = e.timeStamp
        motor.arrastra(e.clientX - g.x0)
        e.currentTarget.style.cursor = 'grabbing'
        return
      }
    }
    if (e.pointerType === 'mouse') {
      motor.apunta(x, y)
      e.currentTarget.style.cursor = sePulsa(motor.que(x, y)) ? 'pointer' : ''
    }
  }
  const alSoltar = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesto.current
    if (!motor || g?.id !== e.pointerId) return
    gesto.current = null
    e.currentTarget.style.cursor = ''
    motor.afloja()
    if (g.lleva) {
      motor.suelta(e.type === 'pointercancel' || e.timeStamp - g.t > 90 ? 0 : g.v)
      alCentrar(motor.centro)
    } else if (e.type === 'pointerup' && g.sobre && Math.abs(e.clientY - g.y0) < 9 && sePulsa(g.sobre)) {
      if (g.sobre.d) alCentrar((centro + g.sobre.d + 3) % 3)
      else alAbrir()
    }
  }

  const orden = ordenCon(centro)
  return (
    <>
      <div
        ref={raiz}
        aria-hidden
        className="absolute inset-0 z-20 touch-pan-y select-none [-webkit-tap-highlight-color:transparent]"
        onPointerDown={alBajar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onPointerLeave={(e) => { motor?.olvida(); e.currentTarget.style.cursor = '' }}
      >
        {HUECOS.map((clase, k) => {
          const i = orden[k]
          const foto = i === DIARIO && (abriendo || hecho) ? 'diario-abierto' : FOTOS[i]
          return (
            <div key={k} data-hueco className={`pointer-events-none absolute top-1/2 aspect-[3/4] -translate-y-1/2 ${clase}`}>
              {conFotos && (
                <Image
                  src={`/img/sobres/${foto}.webp`}
                  alt=""
                  width={960}
                  height={1120}
                  unoptimized
                  loading="eager"
                  draggable={false}
                  className="absolute left-1/2 top-1/2 h-auto w-[150%] max-w-none -translate-x-1/2 -translate-y-1/2"
                />
              )}
            </div>
          )
        })}
      </div>
      <p className="sr-only" aria-live="polite">
        {abriendo ? (mostrar ? `Asignaturas de hoy: ${asignaturas.join(', ')}` : 'Abriendo el sobre') : `Sobre ${NOMBRES[centro]}`}
      </p>
    </>
  )
}
