'use client'

/* Lo que va encima de la pista en la sala de espera: el código en su marcador, que también dice quién entra y
   quién sale; los bots, y el botón de salir. Cuelga del propio lienzo (EscenaVersus), así que viaja con él y,
   al empezar, se recoge hacia arriba. */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { matrizQR } from '@/lib/versus/qr'
import type { Escenario } from './pista/escenario'
import { BotonSonido, Ms, useTareas } from './piezas'

/** Algo que decir en el renglón. `clave` cambia aunque el texto sea el mismo. */
export type Noticia = { clave: string; dice: ReactNode; /** Ha llegado alguien: el marcador se balancea. */ llega?: boolean; suena?: 'entra' | 'sale' }

const DURA_MS = 2800

type Props = {
  escenario: Escenario
  pin: string
  conectado: boolean
  /** Cuántos están delante, y cuántos caben. */
  estan: number
  caben: number
  frase: string
  noticia: Noticia | null
  /** Null: no se pueden poner bots (no mandas, o el servidor no los tiene). */
  bots: { hay: number; tope: number; pide: (n: number) => void } | null
  mando: boolean
  empezando: boolean
  /** Se ha pulsado Empezar: se quita de en medio. */
  sube: boolean
  alSalir: () => void
}

export default function MarcadorSala(p: Props) {
  const { escenario, bots, empezando, sube } = p
  const tablero = useRef<HTMLDivElement>(null)
  const pon = useRef<HTMLButtonElement>(null)
  const [copiado, setCopiado] = useState<'codigo' | 'enlace' | null>(null)
  const [aviso, setAviso] = useState<Noticia | null>(null)
  const [qr, setQr] = useState(false)
  const cajaQr = useRef<HTMLDivElement>(null)
  const tareas = useTareas()

  // La pista empieza por debajo del marcador, dejando ver la grada.
  useEffect(() => {
    const el = tablero.current
    if (!el) return
    if (sube) {
      escenario.ajusta({ techo: null, boton: -1 })
      return
    }
    const mide = () => escenario.ajusta({ techo: el.offsetTop + el.offsetHeight })
    mide()
    const ro = new ResizeObserver(mide)
    ro.observe(el)
    return () => ro.disconnect()
  }, [escenario, sube])
  useEffect(() => () => escenario.ajusta({ techo: null, boton: -1 }), [escenario])

  // El botón de la primera calle libre va donde esté la calle, que se mueve al llegar gente.
  const puedePoner = bots !== null && !empezando && !sube && bots.hay < bots.tope
  useEffect(() => {
    escenario.alColocar((geo, quieto) => {
      const b = pon.current
      if (!b) return
      const calle = geo?.libre
      const cabe = Boolean(calle) && puedePoner && quieto && window.innerWidth > 700 && calle!.alto > 33
      b.hidden = !cabe
      if (!cabe || !calle) return -1
      const x = calle.x - 66 * calle.esc - 6 - b.offsetWidth
      b.style.transform = `translate(${x.toFixed(1)}px,${(calle.y + (calle.alto - b.offsetHeight) / 2).toFixed(1)}px)`
      return calle.i
    })
    return () => escenario.alColocar(null)
  }, [escenario, puedePoner])

  // ── El renglón ──
  // Manda lo último: una copia, quién acaba de entrar… y, si no pasa nada, la frase de siempre.
  const [visto, setVisto] = useState<string | null>(null)
  if (p.noticia && p.noticia.clave !== visto) {
    setVisto(p.noticia.clave)
    setAviso(p.noticia)
  }
  const clave = aviso?.clave
  useEffect(() => {
    if (!clave) return
    const id = window.setTimeout(() => setAviso((a) => (a?.clave === clave ? null : a)), DURA_MS)
    return () => window.clearTimeout(id)
  }, [clave])

  const empuja = (f: number) => {
    if (escenario.quieto) return
    tablero.current?.animate(
      [{ transform: 'none' }, { transform: `rotate(${0.8 * f}deg)` }, { transform: `rotate(${-0.5 * f}deg)` }, { transform: `rotate(${0.25 * f}deg)` }, { transform: 'none' }],
      { duration: 760, easing: 'ease-out' },
    )
  }
  const llegaClave = p.noticia?.llega ? p.noticia.clave : null
  useEffect(() => {
    if (!llegaClave) return
    // Cuando clava los pies, no cuando se sabe que viene.
    const id = window.setTimeout(() => empuja(0.6), 1100)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llegaClave])

  // ── Copiar y el QR ──
  const enlace = () => `${window.location.origin}/versus/${p.pin}`
  async function copia(que: 'codigo' | 'enlace') {
    try {
      await navigator.clipboard.writeText(que === 'codigo' ? p.pin : enlace())
    } catch {
      setAviso({ clave: `mal-${performance.now()}`, dice: 'No se ha podido copiar. Díctales el código' })
      return
    }
    setAviso({ clave: `copia-${performance.now()}`, dice: que === 'codigo' ? 'Código copiado' : 'Enlace copiado. Quien lo abra entra directo' })
    setCopiado(que)
    empuja(0.7)
    if (!escenario.quieto) tablero.current?.querySelectorAll('.vs-pal').forEach((l, i) => l.animate([{ transform: 'none' }, { transform: 'translateY(-.4rem)' }, { transform: 'none' }], { duration: 300, delay: i * 40, easing: 'ease-out' }))
    tareas.limpia()
    tareas.en(2200, () => setCopiado(null))
  }
  useEffect(() => {
    if (!qr) return
    const fuera = (e: PointerEvent) => {
      if (!cajaQr.current?.contains(e.target as Node)) setQr(false)
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQr(false)
    }
    document.addEventListener('pointerdown', fuera)
    window.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      window.removeEventListener('keydown', tecla)
    }
  }, [qr])

  const salir = p.mando ? 'Cerrar sala' : 'Salir de la sala'
  return createPortal(
    <div className={`vs-es-sala vs-on${sube ? ' vs-sube' : ''}`} inert={sube}>
      <div className="vs-es-izq">
        <button type="button" className="vs-es-b" onClick={p.alSalir} aria-label={salir} title={salir}>
          <Ms>close</Ms>
        </button>
        <BotonSonido className="vs-es-b vs-es-son" />
        <span className={`vs-vivo${p.conectado ? '' : ' vs-mal'}`}>
          <i />
          {p.conectado ? 'En directo' : 'Reconectando…'}
        </span>
      </div>

      <div className="vs-marcador" ref={tablero}>
        <button type="button" className={`vs-paletas${copiado ? ' vs-copiado' : ''}`} onClick={() => void copia('codigo')} aria-label={`Copiar el código ${[...p.pin].join(' ')}`}>
          <Paletas pin={p.pin} quieto={escenario.quieto} />
        </button>
        <div className="vs-ma-b" ref={cajaQr}>
          <button type="button" className={`vs-bt${copiado ? ' vs-hecho' : ''}`} onClick={() => void copia('enlace')}>
            <Ms>{copiado ? 'check' : 'link'}</Ms>
            <span>{copiado ? 'Copiado' : 'Copiar enlace'}</span>
          </button>
          <button type="button" className="vs-ma-qr" aria-expanded={qr} aria-controls="vs-qr" aria-label="Código QR" title="Código QR" onClick={() => setQr((v) => !v)}>
            <Ms>qr_code_2</Ms>
          </button>
          {qr ? (
            <div className="vs-qr" id="vs-qr">
              <Qr texto={enlace()} otro={`https://mirdaily.com/versus/${p.pin}`} />
              <p>Escanéalo con el móvil</p>
            </div>
          ) : null}
        </div>
        <Renglon clave={aviso?.clave ?? p.frase}>{aviso?.dice ?? p.frase}</Renglon>
      </div>

      <div className="vs-es-der">
        {bots ? (
          <div className="vs-bots" role="group" aria-label="Bots">
            <Ms>smart_toy</Ms>
            <b>Bots</b>
            <button type="button" aria-label="Quitar un bot" disabled={bots.hay === 0 || empezando} onClick={() => bots.pide(bots.hay - 1)}>
              <Ms>remove</Ms>
            </button>
            <output key={bots.hay} className="vs-pum">
              {bots.hay}
            </output>
            <button type="button" aria-label="Poner un bot" disabled={bots.hay >= bots.tope || empezando} onClick={() => bots.pide(bots.hay + 1)}>
              <Ms>add</Ms>
            </button>
          </div>
        ) : null}
        <span key={p.estan} className="vs-es-n vs-pum">
          {p.estan} de {p.caben}
        </span>
      </div>

      <button
        ref={pon}
        type="button"
        className="vs-pon-bot"
        hidden
        onClick={() => bots?.pide(bots.hay + 1)}
        onPointerEnter={() => escenario.señalaLibre(true)}
        onPointerLeave={() => escenario.señalaLibre(false)}
        onFocus={() => escenario.señalaLibre(true)}
        onBlur={() => escenario.señalaLibre(false)}
      >
        <Ms>add</Ms>Poner un bot
      </button>
    </div>,
    escenario.caja,
  )
}

/** Una línea que sube y deja paso a la siguiente. */
function Renglon({ clave, children }: { clave: string; children: ReactNode }) {
  const [lineas, setLineas] = useState<{ clave: string; dice: ReactNode; va?: boolean }[]>([{ clave, dice: children }])
  if (lineas[lineas.length - 1].clave !== clave) setLineas([{ ...lineas[lineas.length - 1], va: true }, { clave, dice: children }])
  return (
    <p className="vs-ma-msj" role="status">
      {lineas.map((l) => (
        <span key={l.clave} className={l.va ? 'vs-va' : ''} aria-hidden={l.va}>
          {l.dice}
        </span>
      ))}
    </p>
  )
}

const ABECEDARIO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

/** El código en paletas, como en un panel de estación: cada una pasa unas cuantas letras hasta dar con la suya. */
function Paletas({ pin, quieto }: { pin: string; quieto: boolean }) {
  const caja = useRef<HTMLSpanElement>(null)
  const tareas = useTareas()
  useEffect(() => {
    const paletas = [...(caja.current?.children ?? [])] as HTMLElement[]
    paletas.forEach((p, i) => {
      const [arriba, abajo, cae, sale] = [...p.children] as HTMLElement[]
      const pon = (e: HTMLElement, l: string) => {
        e.firstElementChild!.textContent = l
      }
      const lee = (e: HTMLElement) => e.firstElementChild!.textContent ?? ''
      if (quieto) {
        pon(arriba, pin[i])
        pon(abajo, pin[i])
        return
      }
      pon(arriba, '')
      pon(abajo, '')
      const vueltas = 4 + i
      for (let v = 0; v <= vueltas; v++) {
        const ultima = v === vueltas
        const letra = ultima ? pin[i] : ABECEDARIO[(pin.charCodeAt(i) * 7 + v * 11 + i * 5) % ABECEDARIO.length]
        const dura = ultima ? 250 : 92
        tareas.en(760 + i * 40 + v * 96, () => {
          const antes = lee(abajo)
          pon(cae, lee(arriba))
          pon(arriba, letra)
          pon(sale, letra)
          pon(abajo, antes)
          cae.style.visibility = sale.style.visibility = 'visible'
          cae.animate([{ transform: 'rotateX(0)' }, { transform: 'rotateX(-90deg)' }], { duration: dura * 0.45, easing: 'ease-in', fill: 'forwards' })
          sale.animate(
            ultima
              ? [{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0)', offset: 0.5 }, { transform: 'rotateX(16deg)', offset: 0.72 }, { transform: 'rotateX(0)' }]
              : [{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0)' }],
            { duration: dura * 0.55, delay: dura * 0.45, easing: 'ease-out', fill: 'both' },
          )
          tareas.en(dura, () => {
            if (lee(arriba) === letra) pon(abajo, letra)
            cae.style.visibility = sale.style.visibility = 'hidden'
          })
        })
      }
    })
    return () => tareas.limpia()
  }, [pin, quieto, tareas])
  return (
    <span ref={caja} className="vs-pals" aria-hidden="true">
      {[...pin].map((_, i) => (
        <span key={i} className="vs-pal">
          <b className="vs-a">
            <i />
          </b>
          <b className="vs-d">
            <i />
          </b>
          <b className="vs-h1">
            <i />
          </b>
          <b className="vs-h2">
            <i />
          </b>
        </span>
      ))}
    </span>
  )
}

function Qr({ texto, otro }: { texto: string; otro: string }) {
  const trazo = useMemo(() => {
    let m: number[][]
    try {
      m = matrizQR(texto)
    } catch {
      // Una dirección de pruebas muy larga no cabe: va la de verdad.
      m = matrizQR(otro)
    }
    return m.flatMap((f, i) => f.map((v, j) => (v ? `M${j} ${i}h1.02v1.02h-1.02z` : ''))).join('')
  }, [texto, otro])
  return (
    <svg viewBox="-1 -1 31 31" role="img" aria-label="Código QR de la sala">
      <path fill="#2c3e50" d={trazo} />
    </svg>
  )
}
