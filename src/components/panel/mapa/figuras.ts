/* Rectángulos en un lienzo que se transforman unos en otros (la tira del Daily y el origen de las preguntas).
   Cada figura tiene una clave: si sigue estando, viaja a su sitio nuevo; si no, nace o se desvanece. */
import { anima, densidad, mezcla, mezclaColor, rgba, sinMovimiento, type Color } from './motor'

export type Figura = { x: number; y: number; w: number; h: number; r: number; c: Color; o: number; espera?: number; /** Solo redondea arriba. */ tapa?: boolean }
type Viva = { de: Figura; a: Figura; ve: Figura; q: number; espera: number; sale: boolean }
export type Pintar = (c: CanvasRenderingContext2D) => void

const DURA = 0.58

export class Figuras {
  w = 0
  h = 0
  private p = 0
  private readonly c: CanvasRenderingContext2D
  private readonly vivas = new Map<string, Viva>()
  private para: (() => void) | null = null
  private debajo: Pintar = () => {}
  private encima: Pintar = () => {}

  constructor(private readonly lienzo: HTMLCanvasElement) {
    this.c = lienzo.getContext('2d')!
  }

  /** ¿Ya se había pintado algo? La primera vez entra en cascada; después, casi a la vez. */
  get estrenado() {
    return this.vivas.size > 0
  }

  mide() {
    const w = this.lienzo.clientWidth
    const h = this.lienzo.clientHeight
    const p = densidad()
    if (w === this.w && h === this.h && p === this.p) return
    Object.assign(this, { w, h, p })
    this.lienzo.width = w * p
    this.lienzo.height = h * p
  }

  pon(figuras: [string, Figura][], { debajo, encima }: { debajo?: Pintar; encima?: Pintar } = {}) {
    this.debajo = debajo ?? (() => {})
    this.encima = encima ?? (() => {})
    const presentes = new Set<string>()
    for (const [k, a] of figuras) {
      presentes.add(k)
      const f = this.vivas.get(k)
      const de = f ? { ...f.ve } : { ...a, y: a.y + a.h, h: 0, o: 0 }
      this.vivas.set(k, { de, a, ve: { ...de }, q: 0, espera: a.espera ?? 0, sale: false })
    }
    for (const [k, f] of this.vivas) if (!presentes.has(k)) this.vivas.set(k, { de: { ...f.ve }, a: { ...f.ve, o: 0 }, ve: f.ve, q: 0, espera: 0, sale: true })

    if (sinMovimiento()) {
      for (const [k, f] of this.vivas) {
        if (f.sale) this.vivas.delete(k)
        else Object.assign(f, { q: 1, ve: { ...f.a } })
      }
      this.pinta()
    } else if (!this.para) {
      this.para = anima((dt) => this.paso(dt))
    }
  }

  private paso(dt: number) {
    let mueve = false
    for (const [k, f] of this.vivas) {
      if (f.q >= 1) continue
      mueve = true
      if (f.espera > 0) {
        f.espera -= dt
        continue
      }
      f.q = Math.min(1, f.q + dt / DURA)
      const s = 1 - (1 - f.q) ** 4
      for (const p of ['x', 'y', 'w', 'h', 'r', 'o'] as const) f.ve[p] = mezcla(f.de[p], f.a[p], s)
      f.ve.c = mezclaColor(f.de.c, f.a.c, s)
      if (f.q >= 1 && f.sale) this.vivas.delete(k)
    }
    this.pinta()
    if (!mueve) this.para = null
    return mueve
  }

  /** Repinta lo que hay (al señalar un día, por ejemplo). Si algo se mueve, ya se pintará solo. */
  repinta() {
    if (!this.para) this.pinta()
  }

  private pinta() {
    const { c, w, h, p } = this
    if (w === 0) return
    c.setTransform(p, 0, 0, p, 0, 0)
    c.clearRect(0, 0, w, h)
    this.debajo(c)
    for (const f of this.vivas.values()) {
      const v = f.ve
      if (v.o < 0.01 || v.h < 0.2 || v.w < 0.2) continue
      const r = Math.max(0, Math.min(v.r, v.w / 2, v.h / 2))
      c.globalAlpha = v.o
      c.fillStyle = rgba(v.c)
      c.beginPath()
      c.roundRect(v.x, v.y, v.w, v.h, f.a.tapa && f.q > 0.5 ? [r, r, 0, 0] : r)
      c.fill()
    }
    c.globalAlpha = 1
    this.encima(c)
  }

  destruye() {
    this.para?.()
    this.para = null
  }
}
