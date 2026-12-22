/* ════════════════════════════════════════════════════════════════════════
   El mapa de burbujas, en un lienzo y fuera de React: React le dice QUÉ hay
   (`pon`) y la escena decide cómo llegar hasta ahí. Cada burbuja es un nodo
   con muelles que persigue su destino, así que cambiar de periodo, entrar en
   una asignatura o pasar a la lista es siempre el mismo gesto: mover destinos.

     x  cuánto cae en el MIR     y  acierto     tamaño  preguntas hechas
     la estela va de donde estabas en el periodo anterior a donde estás

   Lo que se dibuja aquí es decorativo para un lector de pantalla: los datos
   están en los botones ocultos y en la lista de MapaAsignaturas.tsx.
═══════════════════════════════════════════════════════════════════════════ */
import { GALACTICA, recorta, repartoHorizontal, zonaDe, type ItemMapa, type QueSi } from './calculo'
import { GALACTICO_CLARO, GRIS, TINTA, anima, colorDe, densidad, limita, mezcla, mezclaColor, rgba, sinMovimiento, type Color } from './motor'

type Etiqueta = { texto: string; dx: number; dy: number }
type Nodo = {
  clave: string
  item: ItemMapa
  x: number
  y: number
  r: number
  o: number
  /** Dónde empieza la estela. */
  p: number
  vx: number
  vy: number
  vr: number
  vp: number
  tx: number
  ty: number
  tr: number
  tp: number
  to: number
  espera: number
  etiqueta: Etiqueta | null
  /** Cuánto se ve la etiqueta. */
  lo: number
  sale: boolean
}
type Caja = [number, number, number, number]
type Marca = { u: number; texto: string }

export type EntradaEscena = {
  items: ItemMapa[]
  /** null: las asignaturas. Un número: los temas de esa asignatura. */
  grupo: number | null
  /** Sitio de cada burbuja en la lista; null si se ve el mapa. */
  lista: Map<string, { x: number; y: number }> | null
  /** Durante el recorrido, la escala es la del final: las burbujas crecen de verdad. */
  recorrido: { maximo: number } | null
  tema: string | null
  quesi: QueSi | null
}

export type AvisosEscena = {
  enfoca: (clave: string | null) => void
  elige: (clave: string) => void
  /** Arrastrando «¿y si…?»: el acierto que tendría. null al soltar. */
  arrastra: (clave: string, valor: number | null) => void
  /** Dónde está la burbuja señalada, para colocar su globo. */
  situa: (x: number, y: number, r: number) => void
}

const ESTANTE = 58
const MARCAS_ASIG: [number, string][] = [[5, '5 de cada 200'], [10, '10'], [15, '15'], [20, '20']]
const MARCAS_TEMA: [number, string][] = [[0.25, '1 cada 4 años'], [0.5, '1 cada 2 años'], [1, '1 al año'], [2, '2 al año'], [3, '3 al año'], [4, '4 al año']]
const TEXTO_EJE = '#5b6672'

export class EscenaMapa {
  w = 0
  h = 0
  private p = 0
  private readonly c: CanvasRenderingContext2D
  private readonly nodos = new Map<string, Nodo>()
  private entrada: EntradaEscena | null = null
  private foco: string | null = null
  private arrastre: { n: Nodo; dy: number } | null = null
  private baja: { x: number; y: number; n: Nodo | null } | null = null
  private para: (() => void) | null = null
  private marcas: Marca[] = []
  private marcasViejas: Marca[] = []
  private rotuloGalactico: { texto: string; x: number } | null = null
  private readonly anchos = new Map<string, number>()
  /** Lo que se ve del eje vertical y cuánto hay de lista, también con inercia. */
  private readonly vista = { y0: 20, y1: 90, v0: 0, v1: 0, t0: 20, t1: 90, est: 0, vest: 0, test: 0, lista: 0, marcas: 1 }
  private readonly suelta_ = new AbortController()

  constructor(
    private readonly lienzo: HTMLCanvasElement,
    private readonly cielo: HTMLElement,
    private readonly familia: string,
    private readonly avisa: AvisosEscena,
  ) {
    this.c = lienzo.getContext('2d')!
    const o = { signal: this.suelta_.signal }
    lienzo.addEventListener('pointermove', this.mueve, o)
    lienzo.addEventListener('pointerdown', this.pulsa, o)
    lienzo.addEventListener('pointerup', this.levanta, o)
    lienzo.addEventListener('pointercancel', this.levanta, o)
    lienzo.addEventListener('pointerleave', () => { if (!this.arrastre) this.enfoca(null) }, o)
  }

  destruye() {
    this.suelta_.abort()
    this.para?.()
  }

  /* ── Medidas ── */

  mide(w: number, h: number) {
    const p = densidad()
    if (w === this.w && h === this.h && p === this.p) return
    Object.assign(this, { w, h, p })
    this.lienzo.width = w * p
    this.lienzo.height = h * p
    this.lienzo.style.width = `${w}px`
    this.lienzo.style.height = `${h}px`
  }

  private get estrecha() {
    return this.w < 560
  }
  private get margen() {
    return this.estrecha ? { i: 34, d: 18, ar: 100, ab: 46 } : { i: 58, d: 34, ar: 108, ab: 52 }
  }
  private get cajaX(): [number, number] {
    const r = this.estrecha ? 14 : 26
    return [this.margen.i + r, this.w - this.margen.d - r]
  }
  /** Dónde cae un acierto. Por defecto, en lo que se ve ahora mismo; `fin`, en lo que se verá al parar. */
  private yDe(v: number, fin = false) {
    const { y0, y1, est, t0, t1, test } = this.vista
    const [a, b, e] = fin ? [t0, t1, test] : [y0, y1, est]
    const base = this.h - this.margen.ab - e * ESTANTE
    return base - ((v - a) / (b - a)) * (base - this.margen.ar)
  }
  private aciertoEn(y: number) {
    const base = this.h - this.margen.ab - this.vista.est * ESTANTE
    return this.vista.y0 + ((base - y) / (base - this.margen.ar)) * (this.vista.y1 - this.vista.y0)
  }
  private fuente(peso: number, px: number) {
    return `${peso} ${px}px ${this.familia}`
  }
  private get fuenteNombre() {
    return this.fuente(600, this.estrecha ? 11 : 12.5)
  }
  private ancho(texto: string, fuente: string) {
    const k = fuente + texto
    let v = this.anchos.get(k)
    if (v === undefined) {
      this.c.font = fuente
      this.anchos.set(k, (v = this.c.measureText(texto).width))
    }
    return v
  }

  /* ── Qué hay ── */

  pon(e: EntradaEscena) {
    if (this.w === 0) return
    const previa = this.entrada
    const primera = previa === null
    const otroGrupo = !primera && previa.grupo !== e.grupo
    this.entrada = e
    let hijos: Nodo[] = []
    if (otroGrupo) {
      this.enfoca(null)
      if (e.grupo === null) hijos = [...this.nodos.values()].filter((n) => n.item.esTema)
      else if (previa.grupo === null) this.abre(`a${e.grupo}`, e.items)
      if (e.grupo === null) this.nodos.delete(`a${previa.grupo}`)
    }

    const { posicion, enEje } = repartoHorizontal(e.items)
    if (primera || otroGrupo) {
      this.marcasViejas = this.marcas
      this.vista.marcas = primera ? 1 : 0
      this.marcas = (e.grupo === null ? MARCAS_ASIG : MARCAS_TEMA).flatMap(([v, texto]) => {
        const u = enEje(v)
        return u === null ? [] : [{ u, texto }]
      })
    }

    // Eje vertical: lo que hay, con aire; siempre con sitio para la zona galáctica.
    const v = this.vista
    let min = 100
    let max = 0
    let hechas = e.recorrido?.maximo ?? 1
    v.test = 0
    for (const it of e.items) {
      if (it.acierto === null) {
        v.test = 1
        continue
      }
      min = Math.min(min, it.acierto)
      max = Math.max(max, it.acierto)
      hechas = Math.max(hechas, it.suma.n)
    }
    if (e.recorrido) {
      min = Math.min(min, 30)
      max = Math.max(max, 80)
    }
    if (max < min) Object.assign(v, { t0: 20, t1: 90 })
    else {
      v.t0 = min < 4 ? -5 : limita(Math.floor((min - 6) / 10) * 10, 0, 40)
      v.t1 = limita(Math.ceil((max + 6) / 10) * 10, 80, 100)
    }

    const [x0, x1] = this.cajaX
    const rMax = (this.estrecha ? 25 : 38) * (e.grupo !== null && e.items.length > 30 ? 0.72 : 1)
    const claves = new Set<string>()
    for (const it of e.items) {
      claves.add(it.clave)
      const u = posicion.get(it.clave) ?? 0.5
      let n = this.nodos.get(it.clave)
      if (!n) n = this.nace(it, mezcla(x0, x1, u), this.h - 60, 0, 0)
      n.item = it
      n.sale = false
      const valor = e.quesi?.clave === it.clave ? e.quesi.valor : it.acierto
      const talla = Math.sqrt(it.suma.n / hechas)
      if (e.lista) {
        const s = e.lista.get(it.clave)
        n.tx = s ? s.x : -40
        n.ty = s ? s.y : this.h / 2
        n.tr = valor === null ? 5 : limita(talla * 13, 4.5, 13)
        n.tp = n.ty
        n.to = s ? 1 : 0
      } else {
        n.tx = mezcla(x0, x1, u)
        n.to = 1
        if (valor === null) {
          n.ty = this.h - this.margen.ab - 20
          n.tr = 6
          n.tp = n.ty
        } else {
          n.ty = this.yDe(valor, true)
          n.tr = limita(talla * rMax, 6.5, rMax)
          n.tp = it.antes === null || e.quesi?.clave === it.clave ? n.ty : this.yDe(limita(it.antes, v.t0 - 4, v.t1 + 4), true)
        }
      }
      if (primera) n.espera = u * 0.32
    }
    for (const [k, n] of this.nodos) {
      if (claves.has(k) || n.sale) continue
      n.sale = true
      n.to = 0
      n.tr = 0
    }
    if (!e.lista) {
      const suyos = e.items.map((it) => this.nodos.get(it.clave)!)
      this.separa(suyos)
      this.etiqueta(suyos)
    }
    if (otroGrupo && e.grupo === null) this.cierra(`a${previa.grupo}`, hijos)

    if (sinMovimiento()) this.salta()
    else this.despierta()
  }

  private nace(item: ItemMapa, x: number, y: number, r: number, o: number): Nodo {
    const n: Nodo = { clave: item.clave, item, x, y, r, o, p: y, vx: 0, vy: 0, vr: 0, vp: 0, tx: x, ty: y, tr: r, tp: y, to: o, espera: 0, etiqueta: null, lo: 0, sale: false }
    this.nodos.set(item.clave, n)
    return n
  }

  /** La burbuja se abre, las demás se apartan y de dentro salen sus temas. */
  private abre(clave: string, temas: ItemMapa[]) {
    const n = this.nodos.get(clave)
    if (!n) return
    const R = Math.max(n.r, 16)
    for (const o of this.nodos.values()) {
      o.sale = true
      o.to = 0
      if (o === n) {
        o.tr = R * 2.1
        o.tp = o.ty
        continue
      }
      const d = Math.hypot(o.x - n.x, o.y - n.y) || 1
      o.tx = o.x + ((o.x - n.x) / d) * 90
      o.ty = o.y + ((o.y - n.y) / d) * 90
      o.tr = o.r * 0.6
      o.tp = o.ty
    }
    temas.forEach((t, i) => {
      const angulo = i * 2.4
      const lejos = Math.sqrt((i + 0.5) / 46) * R * 1.5
      const m = this.nace(t, n.x + Math.cos(angulo) * lejos, n.y + Math.sin(angulo) * lejos, 3.5, 0.9)
      m.espera = 0.06 + (i % 9) * 0.018
    })
  }

  /** Al volver, los temas se recogen dentro de su asignatura y las demás regresan. */
  private cierra(clave: string, hijos: Nodo[]) {
    const n = this.nodos.get(clave)
    if (!n) return
    Object.assign(n, { x: n.tx, y: n.ty, p: n.tp, r: 2, espera: 0.1 })
    for (const h of hijos) Object.assign(h, { sale: true, tx: n.tx, ty: n.ty, tp: n.ty, tr: 3, to: 0 })
    for (const o of this.nodos.values()) {
      if (o.item.esTema || o === n || o.o >= 0.5) continue
      const d = Math.hypot(o.tx - n.tx, o.ty - n.ty) || 1
      o.x = o.tx + ((o.tx - n.tx) / d) * 90
      o.y = o.ty + ((o.ty - n.ty) / d) * 90
      o.p = o.y
      o.r = o.tr * 0.6
    }
  }

  /** Dos que caen casi lo mismo y se aciertan parecido se taparían: se apartan un poco de lado, nunca de alto. */
  private separa(nodos: Nodo[]) {
    const ns = [...nodos].sort((a, b) => a.tx - b.tx)
    const [x0, x1] = this.cajaX
    const tope = this.estrecha ? 14 : 30
    const suyo = new Map(ns.map((n) => [n, n.tx]))
    for (let vuelta = 0; vuelta < 40; vuelta++) {
      for (let i = 0; i < ns.length; i++) {
        for (let j = i + 1; j < ns.length; j++) {
          const a = ns[i]
          const b = ns[j]
          const dy = Math.abs(a.ty - b.ty)
          const min = (a.tr + b.tr) * 0.96 + 2
          if (dy >= min) continue
          const falta = Math.sqrt(min * min - dy * dy) - (b.tx - a.tx)
          if (falta <= 0) continue
          a.tx = Math.max(a.tx - falta * 0.25, suyo.get(a)! - tope, x0 - 8)
          b.tx = Math.min(b.tx + falta * 0.25, suyo.get(b)! + tope, x1 + 8)
        }
      }
    }
  }

  /** Dentro de la burbuja va el porcentaje; el nombre, fuera y donde no pise nada. El que no cabe sale al señalarla. */
  private etiqueta(ns: Nodo[]) {
    const m = this.margen
    const alto = 15
    const cajas: Caja[] = []
    const raya = this.yDe(GALACTICA, true)
    const chocaConBurbuja = (b: Caja, yo?: Nodo) =>
      ns.some((n) => {
        if (n === yo || n.tr <= 0) return false
        const dx = Math.max(b[0] - n.tx, 0, n.tx - b[2])
        const dy = Math.max(b[1] - n.ty, 0, n.ty - b[3])
        return dx * dx + dy * dy < (n.tr + 1) ** 2
      })
    const libre = (b: Caja, yo: Nodo, esquivaRaya: boolean) =>
      b[0] > 4 &&
      b[2] < this.w - 6 &&
      b[1] > m.ar - 22 &&
      b[3] < this.h - (this.vista.test ? 26 : m.ab - 6) &&
      !(esquivaRaya && b[1] < raya + 1 && b[3] > raya - 1) &&
      !cajas.some((c) => b[0] < c[2] + 3 && b[2] > c[0] - 3 && b[1] < c[3] && b[3] > c[1]) &&
      !chocaConBurbuja(b, yo)

    const texto = this.estrecha ? 'Galáctica desde el 65 %' : 'Zona galáctica, desde el 65 %'
    const w = this.ancho(texto, this.fuente(600, 12))
    this.rotuloGalactico = null
    for (const x of [this.w - 18, this.w * 0.8, this.w * 0.62, this.w * 0.46, m.i + w + 8]) {
      const b: Caja = [x - w - 4, raya - 21, x + 4, raya - 3]
      if (b[0] <= m.i || chocaConBurbuja(b)) continue
      this.rotuloGalactico = { texto, x }
      cajas.push(b)
      break
    }
    for (let v = 0; v <= 100; v += 10) {
      const y = this.yDe(v, true)
      if (y > m.ar - 16) cajas.push([0, y - 8, m.i - 6, y + 8])
    }

    const importancia = (n: Nodo) => n.tr * Math.sqrt(n.item.peso)
    for (const n of [...ns].sort((a, b) => importancia(b) - importancia(a))) {
      const nombre = recorta(n.item.corto, this.estrecha ? 17 : 28)
      const a = this.ancho(nombre, this.fuenteNombre)
      const r = n.tr + 4
      const h = alto / 2
      const sitios: [number, number][] = [
        [0, r + h + 1], [0, -r - h - 1], [r + a / 2 + 2, 0], [-r - a / 2 - 2, 0],
        [a * 0.3, r + h], [-a * 0.3, r + h], [a * 0.3, -r - h], [-a * 0.3, -r - h],
        [a * 0.45, r + alto / 3], [-a * 0.45, r + alto / 3], [a * 0.45, -r - alto / 3], [-a * 0.45, -r - alto / 3],
      ]
      // Donde estaba, si puede ser: durante el recorrido los nombres no deben saltar.
      if (n.etiqueta) sitios.unshift([n.etiqueta.dx, n.etiqueta.dy])
      n.etiqueta = null
      if (n.item.acierto === null && ns.length > 24) continue
      busca: for (const esquiva of [true, false]) {
        for (const [dx, dy] of sitios) {
          const b: Caja = [n.tx + dx - a / 2, n.ty + dy - h, n.tx + dx + a / 2, n.ty + dy + h]
          if (!libre(b, n, esquiva)) continue
          n.etiqueta = { texto: nombre, dx, dy }
          cajas.push(b)
          break busca
        }
      }
    }
  }

  /* ── Movimiento ── */

  /** «Reducir movimiento»: todo en su sitio, sin viaje. */
  private salta() {
    for (const [k, n] of this.nodos) {
      if (n.sale) this.nodos.delete(k)
      else Object.assign(n, { x: n.tx, y: n.ty, r: n.tr, p: n.tp, o: n.to, lo: n.etiqueta ? 1 : 0, espera: 0 })
    }
    const v = this.vista
    Object.assign(v, { y0: v.t0, y1: v.t1, est: v.test, lista: this.entrada?.lista ? 1 : 0, marcas: 1 })
    this.pinta()
  }

  private despierta() {
    this.para ??= anima((dt) => this.paso(dt))
  }

  private paso(dt: number): boolean {
    const v = this.vista
    const enLista = !!this.entrada?.lista
    let vivo = false
    const vueltas = Math.max(1, Math.round(dt * 120))
    const h = dt / vueltas
    const tira = (velocidad: number, falta: number, k: number, roce: number) => velocidad + (k * falta - roce * velocidad) * h
    const quieto = (falta: number, velocidad: number) => Math.abs(falta) < 0.15 && Math.abs(velocidad) < 2
    for (let i = 0; i < vueltas; i++) {
      v.v0 = tira(v.v0, v.t0 - v.y0, 110, 21)
      v.y0 += v.v0 * h
      v.v1 = tira(v.v1, v.t1 - v.y1, 110, 21)
      v.y1 += v.v1 * h
      v.vest = tira(v.vest, v.test - v.est, 110, 21)
      v.est += v.vest * h
      if (Math.abs(v.t0 - v.y0) > 0.02 || Math.abs(v.t1 - v.y1) > 0.02 || Math.abs(v.test - v.est) > 0.002) vivo = true
      for (const n of this.nodos.values()) {
        if (n.espera > 0) {
          n.espera -= h
          vivo = true
          continue
        }
        if (this.arrastre?.n === n) {
          n.x += (n.tx - n.x) * 14 * h
          n.r += (n.tr * 1.12 - n.r) * 14 * h
          vivo = true
          continue
        }
        n.vx = tira(n.vx, n.tx - n.x, 95, 17)
        n.x += n.vx * h
        n.vy = tira(n.vy, n.ty - n.y, 95, 15)
        n.y += n.vy * h
        n.vr = tira(n.vr, n.tr - n.r, 130, 17)
        n.r = Math.max(0, n.r + n.vr * h)
        n.vp = tira(n.vp, n.tp - n.p, 60, 15)
        n.p += n.vp * h
        if (!quieto(n.tx - n.x, n.vx) || !quieto(n.ty - n.y, n.vy) || !quieto(n.tr - n.r, n.vr) || !quieto(n.tp - n.p, n.vp)) vivo = true
      }
    }
    const acerca = (de: number, a: number, sube: number, baja: number) => {
      const s = de + limita(a - de, -baja * dt, sube * dt)
      if (Math.abs(a - s) > 0.01) {
        vivo = true
        return s
      }
      return a
    }
    for (const [k, n] of this.nodos) {
      if (n.espera > 0) continue
      n.o = acerca(n.o, n.to, 5.5, n.sale ? 7 : 9)
      n.lo = acerca(n.lo, n.etiqueta && !n.sale && !enLista && Math.hypot(n.ty - n.y, n.tx - n.x) < 22 ? 1 : 0, 4, 6)
      if (n.sale && n.o < 0.02) this.nodos.delete(k)
    }
    v.lista = acerca(v.lista, enLista ? 1 : 0, 3.4, 3.4)
    v.marcas = acerca(v.marcas, 1, 2.6, 2.6)
    this.pinta()
    this.avisaSitio()
    if (vivo || this.arrastre) return true
    this.para = null
    return false
  }

  private avisaSitio() {
    const n = this.foco ? this.nodos.get(this.foco) : null
    if (n) this.avisa.situa(n.x, n.y, n.r)
  }

  /* ── Dibujo ── */

  private color(n: Nodo): Color {
    if (n.item.acierto === null) return GRIS
    const v = this.vista.lista > 0.5 ? n.item.acierto : this.aciertoEn(n.y)
    return zonaDe(v) === 'galactica' ? mezclaColor(GALACTICO_CLARO, colorDe(100), this.vista.lista) : colorDe(v)
  }

  private pinta() {
    const { c, w, h } = this
    const raya = this.yDe(GALACTICA)
    const mapa = 1 - this.vista.lista
    // El cielo es una capa del navegador: solo se desplaza, no se repinta.
    this.cielo.style.transform = `translateY(${(raya - h).toFixed(1)}px)`
    c.setTransform(this.p, 0, 0, this.p, 0, 0)
    c.clearRect(0, 0, w, h)
    c.textBaseline = 'middle'
    if (mapa > 0.01) this.pintaEjes(raya, mapa)
    const foco = this.foco ? (this.nodos.get(this.foco) ?? null) : null
    const elegido = this.entrada?.tema ? (this.nodos.get(this.entrada.tema) ?? null) : null
    const orden = [...this.nodos.values()].sort((a, b) => Number(a === foco) - Number(b === foco) || b.r - a.r)
    if (mapa > 0.02) {
      this.pintaEstelas(orden, foco, mapa)
      if (foco && mapa > 0.5 && !foco.sale) this.pintaGuias(foco, raya, mapa)
    }
    for (const n of orden) if (n.r >= 0.5 && n.o >= 0.01) this.pintaBurbuja(n, foco, elegido, raya, mapa)
    if (mapa > 0.05) this.pintaNombres(orden, foco, elegido, raya, mapa)
    c.globalAlpha = 1
  }

  private pintaEjes(raya: number, mapa: number) {
    const { c, w, h } = this
    const m = this.margen
    const suelo = h - m.ab - this.vista.est * ESTANTE
    c.globalAlpha = mapa
    c.textAlign = 'right'
    c.font = this.fuente(500, 11.5)
    for (let v = 0; v <= 100; v += 10) {
      const y = this.yDe(v)
      if (y < m.ar - 16 || y > suelo + 2) continue
      const noche = y < raya - 3
      c.fillStyle = noche ? 'rgba(255,255,255,.14)' : 'rgba(44,62,80,.1)'
      c.fillRect(m.i, Math.round(y), w - m.i - 14, 1)
      c.fillStyle = noche ? 'rgba(240,232,255,.85)' : TEXTO_EJE
      c.fillText(v + (this.estrecha ? '' : ' %'), m.i - 9, y + 0.5)
    }
    c.fillStyle = 'rgba(255,255,255,.8)'
    c.fillRect(0, raya - 0.75, w, 1.5)
    if (this.rotuloGalactico) {
      c.font = this.fuente(600, 12)
      c.fillStyle = '#fff'
      c.fillText(this.rotuloGalactico.texto, this.rotuloGalactico.x, raya - 12)
    }

    c.textAlign = 'center'
    const fuente = this.fuente(500, 11.5)
    const [x0, x1] = this.cajaX
    const marcas = (ts: Marca[], o: number) => {
      if (o < 0.02) return
      c.globalAlpha = mapa * o
      let fin = -1000
      for (const t of ts) {
        const x = mezcla(x0, x1, t.u)
        const a = this.ancho(t.texto, fuente)
        // A la derecha va «Cae más en el MIR».
        if (x - a / 2 < fin + 12 || x + a / 2 > w - 165) continue
        fin = x + a / 2
        c.font = fuente
        c.fillStyle = TEXTO_EJE
        c.fillText(t.texto, x, h - 19)
        c.fillStyle = 'rgba(44,62,80,.25)'
        c.fillRect(Math.round(x), h - 34, 1, 5)
      }
    }
    marcas(this.marcasViejas, 1 - this.vista.marcas * 2)
    marcas(this.marcas, this.vista.marcas * 2 - 1)
    c.globalAlpha = mapa
    c.fillStyle = 'rgba(44,62,80,.16)'
    c.fillRect(m.i, h - 34, w - m.i - 14, 1)

    // El estante de lo que no se ha tocado en el periodo.
    if (this.vista.est > 0.4) {
      c.globalAlpha = (mapa * (this.vista.est - 0.4)) / 0.6
      c.fillStyle = 'rgba(255,255,255,.55)'
      c.beginPath()
      c.roundRect(m.i - 6, h - m.ab - 40, w - m.i - 8, 36, 18)
      c.fill()
      if (!this.estrecha) {
        c.font = fuente
        c.fillStyle = TEXTO_EJE
        c.textAlign = 'right'
        c.fillText('Sin', m.i - 12, h - m.ab - 29)
        c.fillText('hacer', m.i - 12, h - m.ab - 15)
      }
    }
    c.globalAlpha = 1
  }

  private pintaEstelas(orden: Nodo[], foco: Nodo | null, mapa: number) {
    const { c } = this
    for (const n of orden) {
      const largo = n.y - n.p
      if (Math.abs(largo) < n.r * 0.9 || n.r < 3 || n.sale) continue
      const color = this.color(n)
      const g = c.createLinearGradient(0, n.y, 0, n.p)
      g.addColorStop(0, rgba(color, 0.5))
      g.addColorStop(1, rgba(color, 0))
      const a = n.r * 0.82
      c.globalAlpha = n.o * mapa * (foco && foco !== n ? 0.25 : 1)
      c.fillStyle = g
      c.beginPath()
      c.moveTo(n.x - a, n.y)
      c.quadraticCurveTo(n.x - a * 0.7, n.y - largo * 0.55, n.x, n.p)
      c.quadraticCurveTo(n.x + a * 0.7, n.y - largo * 0.55, n.x + a, n.y)
      c.fill()
    }
  }

  /** La burbuja señalada enseña a leer los dos ejes. */
  private pintaGuias(n: Nodo, raya: number, mapa: number) {
    const { c, h } = this
    const claro = 'rgba(255,255,255,.75)'
    const oscuro = 'rgba(44,62,80,.5)'
    const noche = n.y < raya
    c.globalAlpha = mapa * n.o
    c.lineWidth = 1.25
    c.strokeStyle = noche ? claro : oscuro
    c.beginPath()
    c.moveTo(this.margen.i, n.y)
    c.lineTo(n.x - n.r - 3, n.y)
    c.stroke()
    const suelo = h - 34
    if (noche) {
      c.beginPath()
      c.moveTo(n.x, n.y + n.r + 3)
      c.lineTo(n.x, Math.max(raya, n.y + n.r + 3))
      c.stroke()
    }
    c.strokeStyle = oscuro
    c.beginPath()
    c.moveTo(n.x, Math.max(raya, n.y + n.r + 3))
    c.lineTo(n.x, suelo)
    c.stroke()
  }

  private pintaBurbuja(n: Nodo, foco: Nodo | null, elegido: Nodo | null, raya: number, mapa: number) {
    const { c } = this
    const color = this.color(n)
    const o = n.o * (foco && foco !== n && !this.arrastre ? 0.38 : elegido && elegido !== n ? 0.5 : 1)
    const circulo = (r: number) => {
      c.beginPath()
      c.arc(n.x, n.y, r, 0, 7)
    }
    c.globalAlpha = o
    if (n.item.acierto === null) {
      c.lineWidth = 1.75
      c.strokeStyle = '#9aa4ad'
      c.fillStyle = 'rgba(255,255,255,.7)'
      circulo(n.r)
      c.fill()
      c.stroke()
    } else {
      const valor = this.vista.lista > 0.5 ? n.item.acierto : this.aciertoEn(n.y)
      const galactica = zonaDe(valor) === 'galactica'
      const pocas = n.item.suma.n < 10
      const quesi = this.entrada?.quesi?.clave === n.clave ? this.entrada.quesi : null
      if ((quesi || this.arrastre?.n === n) && mapa > 0.5) {
        // Dónde está de verdad.
        c.strokeStyle = rgba(TINTA, 0.55)
        c.lineWidth = 1.5
        c.beginPath()
        c.arc(n.x, this.yDe(n.item.acierto), n.tr, 0, 7)
        c.stroke()
      }
      if (pocas) {
        // Con menos de diez preguntas va traslúcida: primero se borra lo de debajo, o se vería la estela a través.
        c.globalAlpha = 1
        c.globalCompositeOperation = 'destination-out'
        circulo(n.r)
        c.fill()
        c.globalCompositeOperation = 'source-over'
        c.globalAlpha = o
      }
      const g = c.createRadialGradient(n.x - n.r * 0.35, n.y - n.r * 0.4, n.r * 0.1, n.x, n.y, n.r)
      g.addColorStop(0, rgba(mezclaColor(color, [255, 255, 255], galactica ? 0.55 : 0.24), pocas ? 0.5 : 1))
      g.addColorStop(1, rgba(color, pocas ? 0.4 : 1))
      c.fillStyle = g
      circulo(n.r)
      c.fill()
      c.lineWidth = n === elegido ? 3 : 1.5
      c.strokeStyle = n === elegido ? '#fff' : pocas ? rgba(color, 0.9) : 'rgba(255,255,255,.6)'
      c.stroke()
      if (galactica && n.r > 9 && mapa > 0.3) {
        const arco = c.createConicGradient(-0.6, n.x, n.y)
        for (const [q, tono] of [[0, '#ffb3d1'], [0.2, '#ffe3a8'], [0.42, '#b6f0d6'], [0.62, '#a8d4ff'], [0.82, '#d9b8ff'], [1, '#ffb3d1']] as const) arco.addColorStop(q, tono)
        c.globalAlpha = o * mapa
        c.strokeStyle = arco
        c.lineWidth = Math.max(1.75, n.r * 0.085)
        circulo(n.r + 2.5)
        c.stroke()
      }
      if (n.r > 15 && mapa > 0.05) {
        c.globalAlpha = o * mapa
        c.textAlign = 'center'
        c.font = this.fuente(700, Math.round(limita(n.r * 0.52, 11, 17) * 2) / 2)
        c.fillStyle = galactica ? '#2c1f58' : zonaDe(valor) === 'media' ? '#fff' : '#4b1c12'
        const dice = this.arrastre?.n === n ? limita(valor, 0, 100) : (quesi?.valor ?? n.item.acierto)
        c.fillText(String(Math.round(dice)), n.x, n.y + 1)
      }
    }
    if (n === foco || n === elegido) {
      c.globalAlpha = n.o
      c.lineWidth = 2
      c.strokeStyle = n.y < raya && mapa > 0.5 ? '#fff' : rgba(TINTA, 0.9)
      circulo(n.r + 6)
      c.stroke()
    }
  }

  private pintaNombres(orden: Nodo[], foco: Nodo | null, elegido: Nodo | null, raya: number, mapa: number) {
    const { c } = this
    c.font = this.fuenteNombre
    c.textAlign = 'center'
    c.lineJoin = 'round'
    c.lineWidth = 3
    for (const n of orden) {
      const e = n.etiqueta
      if (!e || n.lo < 0.02 || foco === n) continue
      const x = n.x + e.dx
      const y = n.y + e.dy
      const noche = y < raya - 4
      c.globalAlpha = n.lo * n.o * mapa * (foco && !this.arrastre ? 0.4 : elegido && elegido !== n ? 0.55 : 1)
      c.strokeStyle = noche ? 'rgba(44,31,88,.65)' : 'rgba(254,243,237,.85)'
      c.strokeText(e.texto, x, y)
      c.fillStyle = noche ? '#fff' : rgba(TINTA)
      c.fillText(e.texto, x, y)
    }
  }

  /* ── Puntero: mirar, entrar y «¿y si…?» ── */

  enfoca(clave: string | null) {
    if (clave === this.foco) return
    if (clave !== null && !this.nodos.has(clave)) return
    this.foco = clave
    this.lienzo.style.cursor = clave ? 'pointer' : ''
    this.avisa.enfoca(clave)
    if (!this.para && this.w > 0) this.pinta()
  }

  /** React acaba de pintar el globo de la burbuja señalada: hay que darle su sitio. */
  resitua() {
    this.avisaSitio()
  }

  private donde(e: PointerEvent): [number, number] {
    const b = this.lienzo.getBoundingClientRect()
    return [e.clientX - b.left, e.clientY - b.top]
  }

  private cerca(x: number, y: number, holgura: number): Nodo | null {
    let mejor: Nodo | null = null
    let d0 = holgura
    for (const n of this.nodos.values()) {
      if (n.sale || n.o < 0.3) continue
      const d = Math.hypot(n.x - x, n.y - y) - n.r
      if (d < d0) {
        d0 = d
        mejor = n
      }
    }
    return mejor
  }

  private readonly mueve = (e: PointerEvent) => {
    const [x, y] = this.donde(e)
    const b = this.baja
    // Con el dedo no se arrastra: subir y bajar es desplazar la página. Para eso está el deslizador.
    if (b?.n && !this.arrastre && e.pointerType !== 'touch' && !this.entrada?.lista && !this.entrada?.recorrido && b.n.item.acierto !== null && Math.abs(y - b.y) > 5) {
      this.arrastre = { n: b.n, dy: b.n.y - b.y }
      this.enfoca(b.n.clave)
      this.lienzo.style.cursor = 'grabbing'
      this.despierta()
    }
    if (this.arrastre) {
      const { n, dy } = this.arrastre
      n.y = limita(y + dy, this.yDe(Math.min(100, this.vista.y1)), this.yDe(Math.max(0, this.vista.y0)))
      n.p = n.y
      n.vy = 0
      this.avisa.arrastra(n.clave, limita(this.aciertoEn(n.y), 0, 100))
      return
    }
    if (e.pointerType !== 'touch') this.enfoca(this.cerca(x, y, 9)?.clave ?? null)
  }

  private readonly pulsa = (e: PointerEvent) => {
    const [x, y] = this.donde(e)
    const n = this.cerca(x, y, e.pointerType === 'touch' ? 14 : 9)
    this.baja = { x, y, n }
    if (n && e.pointerType !== 'touch') this.lienzo.setPointerCapture(e.pointerId)
  }

  private readonly levanta = (e: PointerEvent) => {
    const b = this.baja
    this.baja = null
    if (this.arrastre) {
      const { n } = this.arrastre
      this.arrastre = null
      this.enfoca(null)
      this.avisa.arrastra(n.clave, null)
      return
    }
    if (!b?.n || e.type !== 'pointerup') return
    const [x, y] = this.donde(e)
    if (Math.hypot(x - b.x, y - b.y) < 9) this.avisa.elige(b.n.clave)
  }
}
