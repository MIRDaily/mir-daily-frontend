/* ════════════════════════════════════════════════════════════════════════
   El motor de la cabecera «La línea».

   El borde de abajo es una cuerda (ecuación de onda en nodos cada 8 px) y lo
   que se mueve va con muelles. Vive fuera de React: escribe directamente en
   los elementos marcados con `data-cl`, y el bucle solo corre mientras algo se
   mueve. En reposo no gasta nada.
═══════════════════════════════════════════════════════════════════════════ */

export type PanelId = 'cred' | 'racha' | 'avisos' | 'cuenta'
/** Dónde va la marca: una sección, uno de tus botones o ninguno. */
export type Sitio = { seccion: string | null; mio: PanelId | null; interior: boolean }
export type Recado = {
  /** De dónde sale: 'daily' (el punto de la pestaña), 'fuera' (el borde derecho) o uno de tus botones. */
  desde: 'daily' | 'fuera' | PanelId
  /** Adónde va: un botón o la sección en la que estás. */
  hasta: PanelId | 'seccion'
  color: string
  alLlegar: () => void
}
export type Motor = {
  situa: (s: Sitio, salto?: boolean) => void
  abre: (id: PanelId, teclado: boolean) => void
  cierra: () => void
  ajusta: (id: PanelId) => void
  mide: () => void
  manda: (r: Recado) => void
  destruye: () => void
}

const acota = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const mezcla = (a: number, b: number, t: number) => a + (b - a) * t
const suave = (t: number) => {
  const q = acota(t, 0, 1)
  return q * q * (3 - 2 * q)
}

class Muelle {
  obj: number
  v = 0
  constructor(public x: number, public k: number, public z: number, private e = 0.05) {
    this.obj = x
  }
  paso(h: number) {
    this.v += (-this.k * (this.x - this.obj) - 2 * this.z * Math.sqrt(this.k) * this.v) * h
    this.x += this.v * h
  }
  salta(x = this.obj) {
    this.x = this.obj = x
    this.v = 0
  }
  asienta() {
    if (Math.abs(this.x - this.obj) >= this.e || Math.abs(this.v) >= this.e * 12) return false
    this.x = this.obj
    this.v = 0
    return true
  }
}

const DX = 8
const C2 = (2500 / DX) ** 2

class Cuerda {
  private w = 0
  private n = 0
  private u = new Float32Array(0)
  private v = new Float32Array(0)
  private viva = false
  ancho(w: number) {
    if (w === this.w) return
    this.w = w
    this.n = Math.ceil(w / DX) + 1
    this.u = new Float32Array(this.n)
    this.v = new Float32Array(this.n)
    this.viva = false
  }
  /** Un golpe cambia la velocidad, no la posición: la línea arranca desde donde esté. */
  golpe(x: number, j: number, s = 30) {
    for (let i = 1; i < this.n - 1; i++) {
      const d = (i * DX - x) / s
      if (d * d < 16) this.v[i] += j * Math.exp((-d * d) / 2)
    }
    this.viva = true
  }
  paso(h: number) {
    if (!this.viva) return
    const { u, v, n } = this
    for (let i = 1; i < n - 1; i++) v[i] += (C2 * (u[i - 1] - 2 * u[i] + u[i + 1]) - 900 * u[i] - 11 * v[i]) * h
    for (let i = 1; i < n - 1; i++) u[i] += v[i] * h
  }
  asienta() {
    if (!this.viva) return true
    for (let i = 0; i < this.n; i++) if (Math.abs(this.u[i]) > 0.05 || Math.abs(this.v[i]) > 3) return false
    this.u.fill(0)
    this.v.fill(0)
    this.viva = false
    return true
  }
  en(x: number) {
    if (!this.viva) return 0
    const f = acota(x / DX, 0, this.n - 1.001)
    const i = f | 0
    return mezcla(this.u[i], this.u[i + 1], f - i)
  }
}

/** La marca: dos extremos con muelles distintos (el de delante tira, el de atrás llega después). */
class Marca {
  a = new Muelle(0, 300, 1)
  b = new Muelle(0, 300, 1)
  golpear: 'a' | 'b' | null = null
  leyendo = false
  ve(a: number, b: number, salto = false) {
    if (salto) {
      this.a.salta(a)
      this.b.salta(b)
      this.golpear = null
      return
    }
    const dcha = a + b > this.a.obj + this.b.obj
    this.a.k = dcha ? 170 : 430
    this.b.k = dcha ? 430 : 170
    this.a.z = dcha ? 0.95 : 0.82
    this.b.z = dcha ? 0.82 : 0.95
    this.a.obj = a
    this.b.obj = b
    this.golpear = dcha ? 'b' : 'a'
  }
  sigue(a: number, b: number) {
    this.a.obj = a
    this.b.obj = b
    this.a.k = this.b.k = 420
    this.a.z = this.b.z = 1
  }
  get centro() {
    return (this.a.x + this.b.x) / 2
  }
  get prisa() {
    return (this.a.v + this.b.v) / 2
  }
  /** La línea, engrosada entre los dos extremos y con las puntas redondas; si se estira, adelgaza. */
  forma(y: (x: number) => number, signo: 1 | -1, reposo: number, min = 0, max = 1e5) {
    const a = Math.max(this.a.x, min)
    const l = Math.min(this.b.x, max) - a
    if (l < 2) return ''
    const g = 3.2 * Math.min(1, l / 18) * acota(Math.sqrt(reposo / l), 0.62, 1)
    const rp = Math.min(g, l / 2)
    const n = Math.max(4, Math.min(90, Math.ceil((l - 2 * rp) / 7)))
    const xs: number[] = []
    for (let i = 0; i < 5; i++) xs.push(rp * (1 - Math.cos((i * Math.PI) / 10)))
    for (let i = 0; i <= n; i++) xs.push(rp + ((l - 2 * rp) * i) / n)
    for (let i = 4; i >= 0; i--) xs.push(l - xs[i])
    let ida = ''
    let vuelta = ''
    xs.forEach((dx, i) => {
      const x = a + dx
      const base = y(x)
      const q = Math.min(1, Math.min(dx, l - dx) / rp)
      ida += `${i ? 'L' : 'M'}${x.toFixed(2)} ${(base + signo * 0.5).toFixed(2)}`
      vuelta = `L${x.toFixed(2)} ${(base - signo * g * Math.sqrt(q * (2 - q))).toFixed(2)}${vuelta}`
    })
    return `${ida}${vuelta}Z`
  }
}

type Carga = {
  t: number; x: number; y: number; rx: number; ry: number; pisa: boolean
  x0: number; y0: number | null; x1: number; y1: number; dur: number
  dado: boolean; salta: boolean; alLlegar: () => void
}

/** Alto de la cabecera en reposo y al leer. En móvil no se pliega: ya es una sola fila. */
const ALTO = { escritorio: 68, movil: 56, plegada: 56 }
export const CORTE_MOVIL = 900
const PASO = 1 / 480

export function creaMotor(cab: HTMLElement, pie: HTMLElement, o: { quieto: boolean; entrada: boolean; alCerrarse: () => void }): Motor {
  const { quieto } = o
  const $ = <T extends Element = HTMLElement>(n: string, r: ParentNode = cab) => r.querySelector(`[data-cl="${n}"]`) as unknown as T
  const el = {
    fondo: $<SVGPathElement>('fondo'), linea: $<SVGPathElement>('linea'), marca: $<SVGPathElement>('marca'), carga: $<SVGEllipseElement>('carga'),
    sombra: $('sombra'), fila: $('fila'), tabs: $('tabs'), acc: $('acc'), ruta: $('ruta'), logo: $('logo'), nombre: $('nombre'), figura: $<SVGPathElement>('figura'), vent: $('vent'),
    bFondo: $<SVGPathElement>('b-fondo', pie), bLinea: $<SVGPathElement>('b-linea', pie), bMarca: $<SVGPathElement>('b-marca', pie),
  }
  const boton = (id: PanelId) => cab.querySelector<HTMLElement>(`[data-p="${id}"]`)
  const seccionPanel = (id: PanelId) => cab.querySelector<HTMLElement>(`[data-pn="${id}"]`)
  const caja = (n: Element): [number, number] => {
    const r = n.getBoundingClientRect()
    const x = cab.getBoundingClientRect().left
    return [r.left - x, r.right - x]
  }

  let W = 0
  let alta = ALTO.escritorio
  let movil = false
  let sitio: Sitio = { seccion: null, mio: null, interior: false }
  let hueco: [number, number] = [0, 0]
  let abierto: PanelId | null = null
  let anchoSombra = 34
  let carga: Carga | null = null
  let cierreAvisado = true
  let muerto = false
  const cola: Array<() => void> = []
  const animaciones = new Set<Animation>()

  const alto = new Muelle(68, 340, 1)
  const pliega = new Muelle(0, 260, 1, 0.002)
  const hx = new Muelle(0, 420, 0.9)
  const ha = new Muelle(0, 300, 0.55)
  const viaje = new Muelle(0, 300, 0.8)
  const pL = new Muelle(0, 300, 0.92)
  const pR = new Muelle(0, 300, 0.92)
  const pD = new Muelle(0, 260, 0.8)
  const onda = new Muelle(1, 90, 0.35, 0.004)
  const entra = new Muelle(quieto || !o.entrada ? 1 : 0, 26, 1, 0.002)
  const marca = new Marca()
  const hilo = new Cuerda()
  const marcaB = new Marca()
  const hiloB = new Cuerda()
  const arriba = [alto, pliega, hx, ha, viaje, pL, pR, pD, onda, entra, marca.a, marca.b]
  const todos = [...arriba, marcaB.a, marcaB.b]
  const golpe = (h: Cuerda, x: number, j: number, s: number) => {
    if (!quieto) h.golpe(x, j, s)
  }

  const anima = (n: Element, kf: Keyframe[], op: KeyframeAnimationOptions) => {
    if (quieto) return null
    const a = n.animate(kf, { easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'backwards', ...op })
    animaciones.add(a)
    a.finished.catch(() => {}).finally(() => animaciones.delete(a))
    return a
  }

  /* ── medidas ── */
  function buscaHueco(): [number, number] {
    const mio = sitio.mio ? (boton(sitio.mio) ?? boton('cuenta')) : null
    if (mio) {
      const [a, b] = caja(mio)
      return [a + 9, b - (sitio.mio === 'cuenta' || mio === boton('cuenta') ? 0 : 9)]
    }
    const t = !movil && sitio.seccion ? el.tabs.querySelector(`[data-k="${sitio.seccion}"] [data-cl="fuerte"]`) : null
    return t ? caja(t) : [-40, -40]
  }
  function situaAbajo(salto: boolean) {
    const t = movil && sitio.seccion ? pie.querySelector(`[data-k="${sitio.seccion}"]`) : null
    if (!t) return marcaB.ve(-60, -26, true)
    const [a, b] = caja(t)
    marcaB.ve((a + b) / 2 - 17, (a + b) / 2 + 17, salto || marcaB.a.x < 0)
  }
  const altoObjetivo = () => (sitio.interior && !movil ? mezcla(alta, ALTO.plegada, pliega.obj) : alta)
  function mide() {
    if (muerto) return
    // Los números cambian de ancho con los datos: eso recoloca con suavidad; un cambio de ventana, de golpe.
    const salto = W !== cab.clientWidth || movil !== window.innerWidth < CORTE_MOVIL || entra.x < 1
    W = cab.clientWidth
    movil = window.innerWidth < CORTE_MOVIL
    alta = movil ? ALTO.movil : ALTO.escritorio
    hilo.ancho(W)
    hiloB.ancho(pie.clientWidth || 100)
    const antes = hueco
    hueco = buscaHueco()
    if (!marca.leyendo && (salto || Math.abs(antes[0] - hueco[0]) + Math.abs(antes[1] - hueco[1]) > 0.6)) {
      marca.ve(...hueco, salto || marca.b.x < 0)
      marca.golpear = null
    }
    if (salto) situaAbajo(true)
    alto.obj = altoObjetivo()
    if (abierto) coloca(abierto, salto)
    inertes()
    despierta()
  }
  function inertes() {
    const dentro = sitio.interior
    const plegada = dentro && pliega.obj === 1
    el.tabs.inert = !movil && plegada
    el.ruta.inert = !(movil ? dentro : plegada)
    el.logo.inert = movil && dentro
  }
  const leido = () => {
    const m = document.documentElement.scrollHeight - window.innerHeight
    return m > 0 ? acota(window.scrollY / m, 0, 1) : 0
  }
  function apunta() {
    // Plegada en una página interior, la marca deja la pestaña y cuenta lo leído desde el borde izquierdo.
    const c = sitio.interior ? suave(pliega.x) : 0
    if (c > 0 || marca.leyendo) marca.sigue(mezcla(hueco[0], 0, c), mezcla(hueco[1], Math.max(28, leido() * W), c))
    marca.leyendo = c > 0
  }

  /* ── fotogramas ── */
  let previo = 0
  let resto = 0
  let cuadro = 0
  function despierta() {
    if (cuadro || muerto) return
    previo = 0
    cuadro = requestAnimationFrame(bucle)
  }
  function bucle(t: number) {
    const dt = previo ? Math.min(0.05, (t - previo) / 1000) : 1 / 60
    previo = t
    cuadro = avanza(dt) ? requestAnimationFrame(bucle) : 0
  }
  function avanza(dt: number) {
    if (quieto) for (const m of todos) m.salta()
    apunta()
    if (quieto) {
      marca.a.salta()
      marca.b.salta()
    }
    resto += dt
    const n = Math.floor(resto / PASO)
    resto -= n * PASO
    for (let i = 0; i < n; i++) {
      for (const m of arriba) m.paso(PASO)
      hilo.paso(PASO)
      if (!movil) continue
      marcaB.a.paso(PASO)
      marcaB.b.paso(PASO)
      hiloB.paso(PASO)
    }
    llegada(marca, hilo, 560)
    if (movil) llegada(marcaB, hiloB, 260)
    viaje.obj = marca.leyendo ? 0 : acota(Math.abs(marca.prisa) / 1500, 0, 1) * 4
    if (carga) mueveCarga(carga, dt)
    pinta()
    let q = true
    for (const m of todos) q = m.asienta() && q
    q = hilo.asienta() && q
    q = hiloB.asienta() && q
    if (!q || carga) return true
    if (cola.length) {
      cola.shift()?.()
      return true
    }
    pinta()
    return false
  }
  /** Al llegar a su sitio, el extremo de delante pulsa la línea. */
  function llegada(m: Marca, h: Cuerda, j: number) {
    if (!m.golpear) return
    const p = m[m.golpear]
    if (Math.abs(p.x - p.obj) >= 6) return
    m.golpear = null
    golpe(h, (m.a.obj + m.b.obj) / 2, j * acota(Math.abs(p.v) / 900, 0.45, 1), 24)
  }

  function pinta() {
    const Y = alto.x
    const D = Math.max(0, pD.x)
    const L = pL.x
    const R = pR.x
    const hay = D > 0.4
    const rf = hay ? Math.min(16, D / 2) : 0
    const rc = Math.min(24, D / 2, Math.max(0, (R - L) / 2))
    const mc = marca.centro
    const g = (x: number, c: number, s: number) => {
      const d = (x - c) / s
      return d * d > 16 ? 0 : Math.exp((-d * d) / 2)
    }
    const y = (x: number) => {
      let d = hilo.en(x) + ha.x * g(x, hx.x, anchoSombra) + viaje.x * g(x, mc, 44)
      if (carga?.pisa) d += 4.5 * g(x, carga.x, 20)
      if (hay) {
        const f = x < (L + R) / 2 ? L - rf - x : x - R - rf
        d *= mezcla(1, suave(f / 50), Math.min(1, D / 24))
      }
      return Y - 0.5 + d
    }
    const tramo = (a: number, b: number) => {
      const n = Math.max(1, Math.ceil((b - a) / DX))
      let s = ''
      for (let i = 0; i <= n; i++) {
        const x = a + ((b - a) * i) / n
        s += `L${x.toFixed(1)} ${y(x).toFixed(2)}`
      }
      return s
    }
    let d: string
    if (hay) {
      const b = Y - 0.5
      d = `${tramo(0, L - rf)}L${L - rf} ${b}A${rf} ${rf} 0 0 1 ${L} ${b + rf}V${b + D - rc}A${rc} ${rc} 0 0 0 ${L + rc} ${b + D}H${R - rc}A${rc} ${rc} 0 0 0 ${R} ${b + D - rc}V${b + rf}A${rf} ${rf} 0 0 1 ${R + rf} ${b}${tramo(R + rf, Math.max(W, R + rf))}`
    } else d = tramo(0, W)
    d = `M${d.slice(1)}`
    el.linea.setAttribute('d', d)
    el.fondo.setAttribute('d', `${d}V-40H0Z`)
    // Con un panel abierto, la marca no se mete por debajo de él.
    const izq = mc < (L + R) / 2
    const reposo = marca.leyendo ? 1e6 : Math.max(20, marca.b.obj - marca.a.obj)
    el.marca.setAttribute('d', marca.forma(y, 1, reposo, hay && !izq ? R + rf : 0, hay && izq ? L - rf : 1e5))
    if (entra.x < 1) {
      const w = entra.x * W
      el.linea.style.strokeDasharray = `${w} 9999`
      el.marca.style.opacity = String(suave((w - marca.a.x) / 60))
    } else if (el.linea.style.strokeDasharray) {
      el.linea.style.strokeDasharray = ''
      el.marca.style.opacity = ''
    }
    el.carga.setAttribute('rx', String(carga?.rx ?? 0))
    if (carga) {
      el.carga.setAttribute('cx', String(carga.x))
      el.carga.setAttribute('cy', String(carga.pisa ? y(carga.x) - 3 : carga.y))
      el.carga.setAttribute('ry', String(carga.ry))
    }

    // Lo que hay dentro de la barra.
    el.fila.style.transform = `translateY(${((Y - alta) / 2).toFixed(2)}px)`
    const dentro = sitio.interior
    const c = dentro ? pliega.x : 0
    el.tabs.style.transform = `translateY(${(-22 * c).toFixed(1)}px)`
    el.tabs.style.opacity = String(acota(1 - c * 1.8, 0, 1))
    el.tabs.style.visibility = c > 0.95 ? 'hidden' : ''
    const rb = movil ? (dentro ? 1 : 0) : acota((c - 0.3) / 0.7, 0, 1)
    el.ruta.style.transform = `translateY(${(24 * (1 - rb)).toFixed(1)}px)`
    el.ruta.style.opacity = String(rb)
    el.ruta.style.visibility = rb < 0.05 ? 'hidden' : 'visible'
    const nm = movil ? (dentro ? 1 : 0) : acota(c * 1.8, 0, 1)
    el.nombre.style.opacity = String(1 - nm)
    el.nombre.style.transform = `translateX(${(-10 * nm).toFixed(1)}px)`
    el.logo.style.visibility = movil && dentro ? 'hidden' : ''
    const s = onda.x
    el.figura.setAttribute('d', `M42.4 44C42.4 44 ${41.4 - 5.3 * s} 33.9 ${41.6 - 0.4 * s} 24C${41.4 + 5.46 * s} 12.93 42.2 4 42.2 4L7 4C7 4 ${6.5 + 5.15 * s} 12.93 ${6.4 - 0.4 * s} 24C${6.5 - 5.6 * s} 33.9 7.27 44 7.27 44Z`)

    // La ventana de los paneles.
    el.vent.style.transform = `translateY(${Y}px)`
    el.vent.style.clipPath = hay ? `inset(0 ${(W - R).toFixed(1)}px calc(100% - ${D.toFixed(1)}px) ${L.toFixed(1)}px round 0 0 ${rc}px ${rc}px)` : 'inset(0 0 100% 0)'
    // La sombra no se mueve (sería cara): entra cuando el panel ya casi está en su sitio.
    el.sombra.style.opacity = String(abierto ? suave(1 - (Math.abs(pD.x - pD.obj) + Math.abs(L - pL.obj) + Math.abs(R - pR.obj)) / 18) : 0)
    if (!abierto && !hay && !cierreAvisado) {
      cierreAvisado = true
      cab.querySelectorAll<HTMLElement>('[data-pn]').forEach((p) => p.removeAttribute('data-ve'))
      o.alCerrarse()
    }

    if (!movil) return
    const wb = pie.clientWidth
    const yb = (x: number) => 0.5 + hiloB.en(x)
    let b = ''
    for (let i = 0, n = Math.ceil(wb / DX); i <= n; i++) {
      const x = (wb * i) / n
      b += `${i ? 'L' : 'M'}${x.toFixed(1)} ${yb(x).toFixed(2)}`
    }
    el.bLinea.setAttribute('d', b)
    el.bFondo.setAttribute('d', `${b}V140H0Z`)
    el.bMarca.setAttribute('d', marcaB.forma(yb, -1, 34))
  }

  /* ── paneles: la línea baja y los rodea ── */
  function coloca(id: PanelId, salto: boolean) {
    const n = seccionPanel(id)
    const b = boton(id)
    if (!n || !b) return
    const deseado = Number(n.dataset.w)
    const w = movil ? Math.min(deseado + 40, W - 24) : deseado
    n.style.width = `${w}px`
    const [a, z] = caja(b)
    const dcha = caja(el.acc)[1]
    const x = movil && W < 480 ? (W - w) / 2 : Math.min((a + z) / 2 - w / 2, (movil ? W - 12 : dcha) - w)
    n.style.left = `${x}px`
    const h = n.offsetHeight
    pL.obj = x
    pR.obj = x + w
    pD.obj = h
    if (salto) for (const m of [pL, pR, pD]) m.salta()
    Object.assign(el.sombra.style, { left: `${x}px`, width: `${w}px`, top: `${altoObjetivo() - 30}px`, height: `${h + 30}px` })
  }
  function abre(id: PanelId, teclado: boolean) {
    const n = seccionPanel(id)
    const b = boton(id)
    if (!n || !b || abierto === id) return
    const antes = abierto
    if (antes) {
      const v = seccionPanel(antes)
      const quita = () => {
        if (abierto !== antes) v?.removeAttribute('data-ve')
      }
      const a = v ? anima(v, [{ opacity: 1 }, { opacity: 0 }], { duration: 90, easing: 'linear', fill: 'both' }) : null
      if (a) a.finished.then(quita).then(() => a.cancel()).catch(() => {})
      else quita()
    } else if (pD.x < 4) {
      const [a, z] = caja(b)
      pL.salta(a + 4)
      pR.salta(z - 4)
    }
    n.dataset.ve = ''
    n.scrollTop = 0
    abierto = id
    cierreAvisado = false
    ha.obj = 0
    pD.k = 260
    pD.z = 0.8
    coloca(id, false)
    Array.from(n.firstElementChild?.children ?? []).forEach((c, i) => anima(c, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 340, delay: (antes ? 60 : 150) + i * 22 }))
    if (teclado) n.querySelector<HTMLElement>('a,button')?.focus({ preventScroll: true })
    despierta()
  }
  function cierra() {
    if (!abierto) return
    const b = boton(abierto)
    abierto = null
    const [a, z] = b ? caja(b) : [pL.x, pR.x]
    const medio = (a + z) / 2
    const ancho = Math.max(z - a, (pR.x - pL.x) * 0.72)
    pL.obj = Math.max(medio - ancho / 2, pL.x)
    pR.obj = Math.min(pR.x, pL.obj + ancho)
    pD.obj = 0
    pD.k = 420
    pD.z = 1
    golpe(hilo, medio, -150, 40)
    despierta()
  }

  /* ── los recados: lo que pasa viaja por la línea ── */
  function manda(r: Recado) {
    if (quieto || document.hidden) return r.alLlegar()
    const sale = () => {
      const destino = r.hasta === 'seccion' ? null : boton(r.hasta)
      const dibujo = destino?.querySelector('[data-cl="dib"]') ?? destino
      if (r.hasta !== 'seccion' && !dibujo) return r.alLlegar()
      const mitad = (n: Element) => {
        const [a, b] = caja(n)
        const q = n.getBoundingClientRect()
        return { x: (a + b) / 2, y: (q.top + q.bottom) / 2 - cab.getBoundingClientRect().top }
      }
      const fin = dibujo ? mitad(dibujo) : { x: marca.leyendo || movil ? W / 2 : marca.centro, y: alto.x - 2 }
      let ini: { x: number; y: number | null } = { x: W + 8, y: null }
      if (r.desde === 'daily') {
        const p = !movil && !el.tabs.inert ? el.tabs.querySelector('[data-cl="pend"]') : null
        ini = p ? mitad(p) : { x: 0, y: null }
      } else if (r.desde !== 'fuera') {
        const p = boton(r.desde)?.querySelector('[data-cl="dib"]')
        if (p) ini = mitad(p)
      }
      el.carga.setAttribute('fill', r.color)
      carga = {
        t: 0, x: ini.x, y: ini.y ?? 0, rx: 0, ry: 0, pisa: ini.y === null, x0: ini.x, y0: ini.y, x1: fin.x, y1: fin.y,
        dur: 0.42 + Math.abs(fin.x - ini.x) * 0.00062, dado: false, salta: false, alLlegar: r.alLlegar,
      }
    }
    if (carga || pD.x > 1 || abierto) cola.push(sale)
    else sale()
    despierta()
  }
  function mueveCarga(k: Carga, dt: number) {
    const cae = k.y0 === null ? 0 : 0.2
    const Y = alto.x - 3.5
    k.t += dt
    if (k.y0 !== null && k.t < cae) {
      const t = k.t / cae
      k.pisa = false
      k.y = mezcla(k.y0, Y, t * t)
      k.rx = 3.6
      k.ry = mezcla(3.6, 5, t)
      return
    }
    if (k.t < cae + k.dur) {
      if (!k.dado) {
        k.dado = true
        if (cae) golpe(hilo, k.x0, 230, 20)
      }
      const t = (k.t - cae) / k.dur
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
      const v = 12 * Math.min(t, 1 - t) ** 2
      k.pisa = true
      k.x = mezcla(k.x0, k.x1, e)
      k.rx = 3.8 + v * Math.min(3.4, k.dur * 3.2)
      k.ry = 3.8 - v * 0.5
      return
    }
    const t = (k.t - cae - k.dur) / 0.24
    if (!k.salta) {
      k.salta = true
      golpe(hilo, k.x1, -260, 20)
    }
    if (t >= 1) {
      carga = null
      k.alLlegar()
      return
    }
    k.pisa = false
    k.x = k.x1
    k.y = mezcla(Y, k.y1, 1 - (1 - t) ** 2)
    k.rx = k.ry = mezcla(3.8, 2.6, t)
  }

  /* ── ratón, desplazamiento y teclado ── */
  const oye = new AbortController()
  const op = { signal: oye.signal }
  if (window.matchMedia('(hover:hover)').matches && !quieto) {
    // Delegado: los botones aparecen cuando llegan los datos.
    let encima: HTMLElement | null = null
    const mira = (e: PointerEvent) => {
      const b = (e.target as Element | null)?.closest?.<HTMLElement>('[data-k],[data-p]') ?? null
      const n = b && el.fila.contains(b) ? b : null
      if (n === encima) return
      encima = n
      if (!n || (abierto && n.dataset.p)) ha.obj = 0
      else {
        const [a, z] = caja(n)
        anchoSombra = Math.max(20, (z - a) * 0.3)
        hx.obj = (a + z) / 2
        if (Math.abs(ha.x) < 0.4) hx.salta()
        ha.obj = -6
      }
      despierta()
    }
    cab.addEventListener('pointerover', mira, op)
    cab.addEventListener('pointerleave', () => { encima = null; ha.obj = 0; despierta() }, op)
    cab.addEventListener('pointerdown', () => { if (ha.obj) { ha.obj = 2.5; despierta() } }, op)
    cab.addEventListener('pointerup', () => { if (ha.obj) { ha.obj = encima?.dataset.p ? 0 : -6; despierta() } }, op)
    el.logo.addEventListener('pointerenter', () => { onda.obj = -1; despierta() }, op)
    el.logo.addEventListener('pointerleave', () => { onda.obj = 1; despierta() }, op)
  }
  let yPrevia = Math.max(0, window.scrollY)
  let subido = 0
  function pliegaA(v: 0 | 1) {
    if (pliega.obj !== v) {
      pliega.obj = v
      inertes()
    }
    alto.obj = altoObjetivo()
    despierta()
  }
  window.addEventListener('scroll', () => {
    const y = Math.max(0, window.scrollY)
    const dy = y - yPrevia
    yPrevia = y
    if (!sitio.interior) return
    if (y < 46) return pliegaA(0)
    if (dy > 0) {
      subido = 0
      return pliegaA(1)
    }
    subido -= dy
    if (subido > 30) pliegaA(0)
    else despierta()
  }, { passive: true, signal: oye.signal })
  // Con el teclado, las pestañas tienen que estar siempre a mano.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !pliega.obj || cab.contains(document.activeElement)) return
    subido = 0
    pliegaA(0)
  }, op)

  const vigia = new ResizeObserver(() => mide())
  vigia.observe(cab)
  vigia.observe(el.tabs)
  vigia.observe(el.acc)
  void document.fonts?.ready.then(() => mide())

  mide()
  pinta()
  cab.dataset.listo = ''
  pie.dataset.listo = ''
  if (!quieto && o.entrada) {
    entra.obj = 1
    onda.salta(-1)
    onda.obj = 1
    const sube = [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }]
    Array.from(el.tabs.children).forEach((t, i) => anima(t, sube, { duration: 420, delay: 80 + i * 40 }))
    despierta()
  }

  return {
    situa(s, salto = false) {
      const cambia = s.interior !== sitio.interior || s.seccion !== sitio.seccion || s.mio !== sitio.mio
      sitio = s
      yPrevia = Math.max(0, window.scrollY)
      subido = 0
      if (yPrevia < 46 || !s.interior) pliega.obj = 0
      alto.obj = altoObjetivo()
      if (cambia || salto) {
        hueco = buscaHueco()
        marca.leyendo = false
        // Desde una página sin marca no hay de dónde venir: nace en su sitio.
        marca.ve(...hueco, salto || marca.b.x < 0)
        situaAbajo(salto)
      }
      inertes()
      despierta()
    },
    abre,
    cierra,
    ajusta(id) {
      if (abierto !== id) return
      coloca(id, false)
      despierta()
    },
    mide,
    manda,
    destruye() {
      muerto = true
      oye.abort()
      vigia.disconnect()
      if (cuadro) cancelAnimationFrame(cuadro)
      // Un recado a medio camino no puede llevarse el dato por delante.
      carga?.alLlegar()
      animaciones.forEach((a) => a.cancel())
    },
  }
}
