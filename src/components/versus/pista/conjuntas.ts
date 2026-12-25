/* ════════════════════════════════════════════════════════════════════════
   Las caídas conjuntas de Guardia: cuando caen cuatro o más a la vez, una sola
   escena con todos dentro (public/lottie/versus/conjuntas, una por número de
   caídos). Como mucho, siete: si fueran a caer los ocho, se salvan.

   Como las sueltas (caidas.ts), no llevan reloj: se les dice por qué segundo van.
   Si estás tú, te toca el papel del que aguanta hasta el final. Los bots salen
   con su traje. Las etiquetas con el nombre van todas a la vez y sin pisarse.

   El servidor sabe cuánto dura cada una para no dejar seguir antes de que acabe
   (src/game/conjuntas.js, en el backend): la lista, su orden y el reparto son los
   mismos allí.

   Los dibujos se generan en LAB/versus/muertes/grupo/*.py.
═══════════════════════════════════════════════════════════════════════════ */
import { urlCara } from '@/lib/versus/caras'
import type { Caido, CaidaMontada } from './caidas'
import { trae as traeFichero, trajeDe, traeTrajes } from './ficheros.js'
import { Pelicula } from './lienzo.js'
import { botDe, lim } from './medico.js'

export type Conjunta = { id: string; frase: string }

export const CONJUNTAS: readonly Conjunta[] = [
  { id: 'bolera', frase: 'El MIR ha hecho pleno.' },
  { id: 'foto', frase: 'La cámara era un aparato de rayos.' },
  { id: 'centrifuga', frase: 'Separados por densidades.' },
  { id: 'rusa', frase: 'Se les acabó el trazado.' },
  { id: 'blister', frase: 'Uno cada ocho horas, decía.' },
  { id: 'paracaidas', frase: 'Cada uno hizo su mochila.' },
  { id: 'piramide', frase: 'Se quedaron a una milésima.' },
  { id: 'torrente', frase: 'Venían a replicarse.' },
  { id: 'titan', frase: 'Reflejo rotuliano: conservado.' },
]

/** Desde cuántos hay escena, y hasta cuántos. */
export const DESDE = 4
export const HASTA = 7

const semilla = (t: string) => {
  let s = 7
  for (const x of t) s = (s * 31 + x.charCodeAt(0)) % 99991
  return s
}

/** La de esta partida: sale del código de la sala, la misma para todos. No puede haber dos: con ocho jugadores,
    tras caer cuatro ya no quedan otros cuatro que puedan caer. */
export function conjuntaDe(pin: string): Conjunta {
  const s = semilla(pin)
  const azar = (n: number) => {
    const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
    return x - Math.floor(x)
  }
  return CONJUNTAS.map((c, i) => [azar(s + i * 23), c] as const).sort((a, b) => a[0] - b[0])[0][1]
}

const hay = (n: number) => n >= DESDE && n <= HASTA
const clave = (c: Conjunta, n: number) => `${c.id}-${n}`

/** Solo se guarda una: si al final caen menos de los que podían, la otra se suelta. */
let guardada: { clave: string; texto: Promise<string>; ya: string | null } | null = null

/** Va trayendo la escena para `n` caídos. Que falle no rompe nada: salen las viñetas sueltas. */
export function preparaConjunta(c: Conjunta, n: number) {
  if (!hay(n)) return
  void traeTrajes().catch(() => {})
  const k = clave(c, n)
  if (guardada?.clave === k) return
  const esta = { clave: k, texto: traeFichero(`conjuntas/${k}`), ya: null as string | null }
  guardada = esta
  esta.texto.then(
    (t) => {
      esta.ya = t
    },
    () => {
      if (guardada === esta) guardada = null
    },
  )
}

// ---- Repartir los huecos y vestirlos ---------------------------------------------------------------

export type Miembro = Caido & { id: string; bot: boolean }

type Ventana = { de: number; a: number; solo?: number[]; pegada?: { ancho: number; y: number } }
type Meta = {
  papeles?: { aguanta?: number }
  foto: number
  colores: Record<string, string>
  /** Dónde está el gorro de cada uno, cada `cada` segundos. */
  anclas: [number, number][][]
  cada: number
  /** Cuándo se ven los nombres, y de quién. */
  nombres: Ventana[]
}
type Pintura = { ty: string; it?: Pintura[]; c?: { a: number; k: unknown } }
type Dibujo = { w: number; op: number; fr: number; meta: Meta; layers: { nm: string; shapes?: Pintura[] }[] }

/** Quién va en cada hueco. El que aguanta eres tú; si no estás, uno cualquiera. */
function huecos(gente: readonly Miembro[], aguanta: number | undefined): Miembro[] {
  const quedan = [...gente].sort((a, b) => semilla(a.id + a.nombre) - semilla(b.id + b.nombre) || (a.id < b.id ? -1 : 1))
  const puestos: Miembro[] = []
  if (aguanta !== undefined) puestos[aguanta] = quedan.splice(Math.max(0, quedan.findIndex((g) => g.soy)), 1)[0]
  for (let i = 0; i < gente.length; i++) puestos[i] ??= quedan.shift() as Miembro
  return puestos
}

const rgb = (h: string) => [1, 3, 5].map((i) => +(parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3))
/** Los colores con los que están dibujados los trajes (medico.py y muneco.py, en LAB). */
const MUESTRA: Record<string, string> = { equipo: '#FF6F61', equipoSombra: '#D24E46', piel: '#F7C59F', pielSombra: '#DB9E78', pelo: '#3B2A22', bata: '#FEFEFD', bataSombra: '#D7E0E9' }

function viste(d: Dibujo, puestos: readonly Miembro[]) {
  const colores: Record<string, string> = {}
  puestos.forEach((g, i) => {
    const traje = trajeDe(botDe(g)) as { colores?: Record<string, string>; capas: Record<string, Pintura[]> } | null
    const { equipo, equipoSombra, piel, pielSombra, pelo } = g.aspecto
    for (const [k, v] of Object.entries({ equipo, equipoSombra, piel, pielSombra, pelo, ...traje?.colores })) colores[`${k}#${i}`] = v
    if (!traje) return
    // Las piezas del traje vienen con los colores de muestra: se cambian por los de su hueco, que luego se tiñen.
    const por = new Map(Object.entries(MUESTRA).map(([k, v]) => [rgb(v).join(), d.meta.colores[`${k}#${i}`]]))
    const entra = (formas: Pintura[]) => {
      for (const f of formas) {
        if (f.it) entra(f.it)
        else if (f.c && (f.ty === 'fl' || f.ty === 'st')) {
          for (const q of f.c.a === 1 ? (f.c.k as { s: number[] }[]).map((x) => x.s) : [f.c.k as number[]]) {
            const nuevo = por.get(q.slice(0, 3).join())
            if (nuevo) rgb(nuevo).forEach((v, j) => (q[j] = v))
          }
        }
      }
    }
    const pre = `j${i}:`
    for (const l of d.layers) {
      const pieza = l.nm.startsWith(pre) ? traje.capas[l.nm.slice(pre.length)] : undefined
      if (!pieza) continue
      l.shapes = structuredClone(pieza)
      entra(l.shapes)
    }
  })
  return new Pelicula(d, { colores })
}

// ---- Las etiquetas ---------------------------------------------------------------------------------

type Sitio = { i: number; dx: number; ancho: number; renglon: number }
/** De la etiqueta al gorro. */
type Hilo = { x0: number; y0: number; x1: number; y1: number; quien: Miembro }

/** Aparece pasándose un poco y se va encogiendo. */
function tamano(v: Ventana, s: number, turno: number, quieto: boolean) {
  if (quieto) return 1
  const u = lim((s - v.de - turno * 0.035) / 0.22) - 1
  return u <= -1 ? 0 : (1 + 2.2 * u ** 3 + 1.2 * u ** 2) * lim((v.a + 0.12 - s) / 0.12)
}

/** Todas a la vez y sin pisarse: las que no caben en un renglón suben al siguiente, con su hilo hasta el gorro. */
class Nombres {
  private readonly e: HTMLElement[]
  private W = 0
  private k = 0
  private h = 0
  private anchos: number[] = []
  private reparto = new Map<Ventana, { alto: number; sitios: Sitio[] }>()

  private readonly puestos: readonly Miembro[]
  private readonly meta: Meta
  /** Los segundos que dura la escena y lo ancho que es su dibujo. */
  private readonly dura: number
  private readonly ancho: number

  constructor(caja: HTMLElement, puestos: readonly Miembro[], meta: Meta, dura: number, ancho: number) {
    this.puestos = puestos
    this.meta = meta
    this.dura = dura
    this.ancho = ancho
    this.e = puestos.map((g) => {
      const e = document.createElement('div')
      e.className = g.soy ? 'vs-et vs-tu' : 'vs-et'
      e.style.setProperty('--eq', g.aspecto.equipo)
      e.style.visibility = 'hidden'
      e.innerHTML = '<span><img alt="" draggable="false"><em></em></span>'
      ;(e.querySelector('img') as HTMLImageElement).src = urlCara(g.avatar)
      ;(e.querySelector('em') as HTMLElement).textContent = g.soy ? 'Tú' : g.nombre
      caja.append(e)
      return e
    })
  }

  mide(W: number) {
    const grande = W >= 520
    this.W = W
    this.k = W / this.ancho
    this.h = grande ? lim(W * 0.038, 22, 32) : 17
    this.reparto.clear()
    this.anchos = this.e.map((e) => {
      const placa = e.firstElementChild as HTMLElement
      e.classList.toggle('vs-chica', !grande)
      e.style.setProperty('--h', `${this.h}px`)
      placa.style.maxWidth = `${W * (grande ? 0.24 : 0.3)}px`
      return placa.offsetWidth
    })
  }

  /** Dónde está el gorro del hueco `i`, en píxeles. */
  private gorro(i: number, s: number): [number, number] {
    const a = this.meta.anclas[i]
    const p = lim(s / this.meta.cada, 0, a.length - 1)
    const j = Math.floor(p)
    const b = a[Math.min(j + 1, a.length - 1)]
    return [(a[j][0] + (b[0] - a[j][0]) * (p - j)) * this.k, (a[j][1] + (b[1] - a[j][1]) * (p - j)) * this.k]
  }

  private quienes = (v: Ventana) => v.solo ?? this.puestos.map((_, i) => i)
  private dentro = (x: number, ancho: number) => lim(x, ancho / 2 + 5, this.W - ancho / 2 - 5)

  /** Renglón y sitio de cada una en esa ventana. Se decide una vez, para que no salten. */
  private coloca(v: Ventana) {
    const hecho = this.reparto.get(v)
    if (hecho) return hecho
    const t = Math.min(v.de + 0.35, this.dura)
    const gorros = this.quienes(v)
      .map((i) => ({ i, en: this.gorro(i, t) }))
      .sort((a, b) => a.en[0] - b.en[0])
    const fin: number[] = []
    const sitios = gorros.map(({ i, en }): Sitio => {
      const ancho = this.anchos[i]
      const x = this.dentro(en[0], ancho)
      let renglon = 0
      while (fin[renglon] !== undefined && fin[renglon] + 5 > x - ancho / 2) renglon++
      fin[renglon] = x + ancho / 2
      return { i, dx: x - en[0], ancho, renglon }
    })
    const alto = Math.max(Math.min(...gorros.map((g) => g.en[1])) - this.h * 0.85, this.h * 0.7 + 4 + Math.max(...sitios.map((q) => q.renglon)) * (this.h + 5))
    const r = { alto, sitios }
    this.reparto.set(v, r)
    return r
  }

  /** Las pone en su sitio y devuelve los hilos que hay que pintar en el lienzo. */
  pon(s: number, quieto: boolean): Hilo[] {
    const hilos: Hilo[] = []
    const seVen = new Set<number>()
    const pon = (i: number, x: number, y: number, escala: number) => {
      seVen.add(i)
      this.e[i].style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${escala.toFixed(3)})`
    }
    for (const v of this.meta.nombres) {
      if (s < v.de || s >= v.a + 0.12) continue
      const { pegada } = v
      if (pegada) {
        // Encima de cada uno, sin hilo, encogiendo si no caben en su sitio.
        this.quienes(v).forEach((i, turno) => {
          const e = tamano(v, s, turno, quieto)
          if (e < 0.02) return
          const [x, y] = this.gorro(i, s)
          pon(i, x, y + pegada.y * this.k, e * Math.min(1, (pegada.ancho * this.k) / this.anchos[i]))
        })
        continue
      }
      const { alto, sitios } = this.coloca(v)
      sitios.forEach((q, turno) => {
        const e = tamano(v, s, turno, quieto)
        if (e < 0.02) return
        const [gx, gy] = this.gorro(q.i, s)
        const x = this.dentro(gx + q.dx, q.ancho)
        const y = v.solo ? Math.max(gy - this.h * 0.95, this.h * 0.7) : alto - q.renglon * (this.h + 5)
        pon(q.i, x, y, e)
        if (e > 0.5) hilos.push({ x0: lim(gx, x - q.ancho / 2 + this.h / 2, x + q.ancho / 2 - this.h / 2), y0: y + this.h / 2 - 1, x1: gx, y1: gy, quien: this.puestos[q.i] })
      })
    }
    this.e.forEach((e, i) => {
      const v = seVen.has(i) ? 'visible' : 'hidden'
      if (e.style.visibility !== v) e.style.visibility = v
    })
    return hilos
  }

  quita() {
    for (const e of this.e) e.remove()
  }
}

// ---- En pantalla -----------------------------------------------------------------------------------

const TINTA = '#1D2936'

/** La deja lista y parada en `caja`. Null si no la hay para tantos, o si todavía no ha llegado. */
export function montaConjunta(caja: HTMLElement, escena: Conjunta, gente: readonly Miembro[]): CaidaMontada | null {
  const texto = guardada?.clave === clave(escena, gente.length) ? guardada.ya : null
  const lienzo = document.createElement('canvas')
  const c = lienzo.getContext('2d')
  if (!texto || !c) return null
  const d = JSON.parse(texto) as Dibujo
  const { meta, w } = d
  const puestos = huecos(gente, meta.papeles?.aguanta)
  const pelicula = viste(d, puestos)
  const { dura } = pelicula
  caja.append(lienzo)
  const nombres = new Nombres(caja, puestos, meta, dura, w)

  let W = 0
  let H = 0
  let r = 1
  let ultimo: [number, boolean] = [0, false]
  const mide = () => {
    W = caja.clientWidth
    H = caja.clientHeight
    if (!W) return
    r = Math.min(window.devicePixelRatio || 1, W > 700 ? 1.5 : 2)
    lienzo.width = Math.round(W * r)
    lienzo.height = Math.round(H * r)
    nombres.mide(W)
  }
  const pon = (segundo: number, quieto = false) => {
    const s = lim(segundo, 0, dura - 0.001)
    ultimo = [s, quieto]
    if (!W) return
    const k = (W * r) / w
    // Los golpes sacuden la cámara, que se acerca lo justo para que no asome el borde.
    let dx = 0
    let dy = 0
    if (!quieto) {
      for (const g of pelicula.golpes) {
        const q = s - g.t
        if (q <= 0 || q >= 0.6) continue
        const f = 17 * g.f * Math.exp(-q * 8.5)
        dx += f * Math.sin(q * 71)
        dy += f * Math.cos(q * 57)
      }
    }
    const z = 1 + Math.min(0.05, Math.hypot(dx, dy) / 420)
    c.setTransform(k * z, 0, 0, k * z, (W * r * (1 - z)) / 2 + dx * k, (H * r * (1 - z)) / 2 + dy * k)
    pelicula.pinta(c, s, k)
    const hilos = nombres.pon(s, quieto)
    c.setTransform(r, 0, 0, r, 0, 0)
    c.globalAlpha = 1
    c.lineCap = 'round'
    for (const { x0, y0, x1, y1, quien } of hilos) {
      if (y1 - y0 < 3) continue
      for (const [color, ancho] of [[TINTA, 4.5], [quien.aspecto.equipo, 2]] as const) {
        c.strokeStyle = color
        c.lineWidth = ancho
        c.beginPath()
        c.moveTo(x0, y0)
        c.lineTo(x1, y1)
        c.stroke()
      }
      c.fillStyle = quien.aspecto.equipo
      c.strokeStyle = TINTA
      c.lineWidth = 1.5
      c.beginPath()
      c.arc(x1, y1, 3.4, 0, 7)
      c.fill()
      c.stroke()
    }
  }
  const ajusta = () => {
    mide()
    pon(...ultimo)
  }
  const vigila = new ResizeObserver(ajusta)
  vigila.observe(caja)
  // La letra puede llegar después de montarla, y cambia lo que miden los nombres.
  void document.fonts?.ready.then(ajusta)
  mide()
  pon(0)
  return {
    dura,
    pon: (s) => pon(s),
    foto: () => pon(meta.foto, true),
    quita() {
      vigila.disconnect()
      nombres.quita()
      lienzo.remove()
    },
  }
}
