/* ════════════════════════════════════════════════════════════════════════
   Las caídas de Guardia (public/lottie/versus): cómo se reparten, cómo se
   traen y cómo se tiñen con los colores de quien cae.

   No llevan reloj propio: quien las usa les dice por qué segundo van. Se pintan en un
   lienzo (lienzo.js), que con siete a la vez cuesta la mitad que el reproductor oficial.
   El reparto sale del código de la sala, así que todos ven la misma. Depende de
   la lista y de su orden: la app (caidas_versus.dart) lleva todavía las ocho
   primeras, así que en una sala con web y app cada uno ve la suya.

   Los dibujos se generan en LAB/versus/muertes/*.py y los trae LAB/versus/a-la-web.py.
   Cuando caen cuatro o más a la vez, una escena para todos: conjuntas.ts.
═══════════════════════════════════════════════════════════════════════════ */
import { montaEtiqueta, rastroDelGorro, type Capa, type Paso, type Quien } from './etiqueta'
import { Pelicula } from './lienzo.js'
import type { Aspecto } from './medico'

export type Caida = {
  id: string
  frase: string
  /** El segundo que se enseña con «reducir movimiento». */
  foto: number
  /** Por dónde anda la etiqueta con el nombre. */
  pasos: readonly Paso[]
}

/* Los pasos de la etiqueta esquivan lo que cuenta cada dibujo: el corazón que se parte, las letras del golpe,
   el paraguas. Cuando no hay hueco, se esconde y vuelve a señalar lo que quede. */
export const CAIDAS: readonly Caida[] = [
  {
    id: 'fuera', frase: 'El desfibrilador no perdona.', foto: 2.14,
    pasos: [[0.35, { x: 430, y: 90, acaba: true, siCabe: true }], [1.3, 'gorro'], [1.95, 'nada'], [3.3, { x: 430, y: 90, acaba: true }], [3.95, 'gorro']],
  },
  { id: 'plana', frase: 'Se queda en línea plana.', foto: 4.1, pasos: [[0.35, { x: 452, y: 112, acaba: true }], [3.4, 'nada'], [3.98, 'gorro']] },
  { id: 'globo', frase: 'Era aire.', foto: 2.62, pasos: [[0.35, 'gorro'], [3.05, 'nada'], [4.32, 'gorro']] },
  { id: 'efervescente', frase: 'La piscina era un vaso de agua oxigenada.', foto: 3.8, pasos: [[0.5, { x: 600, y: 776 }], [3.42, 'nada'], [3.6, 'gorro']] },
  {
    id: 'manual', frase: 'Se le viene encima el temario.', foto: 3,
    pasos: [[0.35, { x: 592, y: 150, acaba: true }], [1.42, 'nada'], [1.62, { x: 600, y: 520, mira: [600, 640] }], [2.14, 'nada'], [2.5, 'gorro'], [3.82, 'nada']],
  },
  {
    id: 'macrofago', frase: 'Parecía muy mono.', foto: 2.5,
    pasos: [[0.35, 'gorro'], [2.05, 'nada'], [2.9, { x: 600, y: 190, mira: [600, 340] }], [3.8, 'nada'], [4.4, 'gorro']],
  },
  { id: 'ambulancia', frase: 'Venía a salvarle.', foto: 2.6, pasos: [[0.35, 'gorro'], [2.15, 'nada'], [2.36, { x: 600, y: 706 }]] },
  { id: 'guardia24', frase: 'Siete cafés no bastan.', foto: 4.2, pasos: [[0.35, 'gorro']] },
  {
    id: 'takotsubo', frase: 'Un beso, y el corazón como una vasija de pulpos.', foto: 5,
    pasos: [[0.34, 'gorro'], [0.88, 'nada'], [1.55, 'gorro'], [2.51, { x: 540, y: 150, acaba: true }], [3.49, 'nada'], [4.04, { x: 690, y: 520, acaba: true, mira: [556, 604] }]],
  },
  {
    id: 'complemento', frase: 'Opsonizado y con goteras.', foto: 2.54,
    pasos: [[0.34, 'gorro'], [2.25, { x: 600, y: 852, mira: [600, 768] }], [3.7, 'nada'], [4.3, { x: 500, y: 610, acaba: true }]],
  },
  {
    id: 'lobulo', frase: 'Alguien tropezó con el cable.', foto: 3.27,
    pasos: [[0.34, 'gorro'], [0.53, { x: 430, y: 190, acaba: true }], [1.01, 'nada'], [2.92, { x: 352, y: 190, acaba: true }], [3.87, 'nada'], [4.39, 'gorro']],
  },
  {
    id: 'amanita', frase: 'La phalloides estaba buenísima.', foto: 4.82,
    pasos: [[0.34, 'gorro'], [1.26, { x: 600, y: 852, mira: [600, 768] }], [3.59, 'nada'], [4.4, 'gorro']],
  },
  {
    id: 'ojo', frase: 'Vio demasiados diagnósticos.', foto: 2.92,
    pasos: [[0.34, 'gorro'], [0.84, { x: 600, y: 852, mira: [600, 768] }], [1.48, 'gorro'], [3.53, 'nada'], [4.01, { x: 560, y: 852, mira: [600, 770] }]],
  },
  {
    id: 'pajara', frase: 'Le dio una pájara.', foto: 4.9,
    pasos: [[0.34, 'gorro'], [1.36, { x: 600, y: 852, mira: [600, 768] }], [3.1, 'nada'], [3.61, { x: 888, y: 500, mira: [888, 592] }]],
  },
  {
    id: 'tension', frase: 'Solo era una analítica.', foto: 2.15,
    pasos: [[0.34, 'gorro'], [2.58, 'nada'], [3.18, { x: 640, y: 852, mira: [600, 776] }]],
  },
  {
    id: 'valsalva', frase: 'Cogió aire y no lo soltó.', foto: 2.24,
    pasos: [[0.64, 'gorro'], [1.41, { x: 600, y: 852, mira: [600, 768] }], [3.41, 'nada'], [3.82, 'gorro']],
  },
  {
    id: 'azucar', frase: 'Se le bajó el azúcar. Tarde.', foto: 5.2,
    pasos: [[0.34, { x: 400, y: 852, mira: [400, 768] }], [2.58, 'nada'], [3.91, { x: 525, y: 190 }]],
  },
  {
    id: 'resonancia', frase: 'Se le olvidó quitarse el reloj.', foto: 2.87,
    pasos: [[0.34, 'gorro'], [2.8, 'nada'], [4.65, { x: 730, y: 176, mira: [730, 318] }]],
  },
]

/** Barajadas con el código de la sala: no se repite ninguna hasta que han salido todas. */
export function reparto(pin: string): Caida[] {
  let s = 0
  for (const x of pin) s = (s * 31 + x.charCodeAt(0)) % 99991
  const azar = (n: number) => {
    const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
    return x - Math.floor(x)
  }
  return CAIDAS.map((c, i) => [azar(s + i * 17), c] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, c]) => c)
}

/** Las que tocan a los que caen en esta ronda, cuando ya han caído `antes`. Una para cada uno: como mucho, siete. */
export function queToca(pin: string, antes: number, cuantos: number): Caida[] {
  const r = reparto(pin)
  return Array.from({ length: Math.min(r.length, cuantos) }, (_, i) => r[(antes + i) % r.length])
}

type Dibujo = { op: number; fr: number; layers: Capa[] }

const textos = new Map<string, string>()
const pedidos = new Map<string, Promise<void>>()

function trae(id: string): Promise<void> {
  if (textos.has(id)) return Promise.resolve()
  let p = pedidos.get(id)
  if (!p) {
    p = fetch(`/lottie/versus/${id}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(id)
        return r.text()
      })
      .then((t) => {
        textos.set(id, t)
      })
      .finally(() => pedidos.delete(id))
    pedidos.set(id, p)
  }
  return p
}

/** Va trayendo los dibujos que pueden salir. Que falle no rompe nada: el aviso se lee igual. */
export function preparaCaidas(cuales: readonly Caida[]): Promise<unknown> {
  return Promise.allSettled(cuales.map((c) => trae(c.id)))
}
export const hayCaida = (c: Caida) => textos.has(c.id)

/** El gorro chamuscado sigue siendo el suyo: su color, mezclado con hollín. */
const tizna = (h: string, f: number) =>
  '#' + [1, 3, 5].map((i, j) => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - f) + [46, 48, 54][j] * f).toString(16).padStart(2, '0')).join('')

/** Los colores de este jugador, con los nombres que llevan en el fichero. */
export const coloresDe = (a: Aspecto) => ({
  equipo: a.equipo,
  equipoSombra: a.equipoSombra,
  piel: a.piel,
  pielSombra: a.pielSombra,
  pelo: a.pelo,
  quemado: tizna(a.equipo, 0.6),
  quemadoSombra: tizna(a.equipo, 0.74),
})

export type CaidaMontada = {
  /** Cuánto dura, en segundos. */
  dura: number
  pon: (segundo: number) => void
  foto: () => void
  quita: () => void
}

/** Quién cae: su nombre, su cara, si eres tú y cómo se le dibuja. */
export type Caido = Omit<Quien, 'equipo'> & { aspecto: Aspecto }

/** La deja lista y parada en `caja`, con la etiqueta de quien cae. Null si todavía no ha llegado. */
export function montaCaida(caja: HTMLElement, caida: Caida, quien: Caido): CaidaMontada | null {
  const texto = textos.get(caida.id)
  const lienzo = document.createElement('canvas')
  const c = lienzo.getContext('2d')
  if (!texto || !c) return null
  const d = JSON.parse(texto) as Dibujo
  // Antes de dárselo a la película, que lo cambia al leerlo.
  const rastro = rastroDelGorro(d)
  const pelicula = new Pelicula(d, { colores: coloresDe(quien.aspecto) })
  caja.append(lienzo)
  const etiqueta = montaEtiqueta(caja, { ...quien, equipo: quien.aspecto.equipo }, caida.pasos, rastro)
  const dura = d.op / d.fr
  let va = 0
  let escala = 0
  const pinta = () => {
    if (!escala) return
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, lienzo.width, lienzo.height)
    c.setTransform(escala, 0, 0, escala, 0, 0)
    pelicula.pinta(c, va, escala)
  }
  const mide = () => {
    const ancho = Math.round(caja.clientWidth * Math.min(window.devicePixelRatio || 1, 2))
    if (!ancho || ancho === lienzo.width) return
    lienzo.width = ancho
    lienzo.height = Math.round((ancho * 3) / 4)
    escala = ancho / 1200
    pinta()
  }
  const pon = (segundo: number, quieto = false) => {
    va = Math.max(0, Math.min(dura - 0.01 / d.fr, segundo))
    pinta()
    etiqueta.pon(va, quieto)
  }
  const ojo = new ResizeObserver(mide)
  ojo.observe(caja)
  mide()
  pon(0)
  return {
    dura,
    pon: (s) => pon(s),
    foto: () => pon(caida.foto, true),
    quita() {
      ojo.disconnect()
      etiqueta.quita()
      lienzo.remove()
    },
  }
}
