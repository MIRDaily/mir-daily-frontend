/* ════════════════════════════════════════════════════════════════════════
   El escenario de Versus: el lienzo de la pista, que viaja de pantalla en
   pantalla, y el de los corazones, que va por encima de todo.

   Es una sola pieza para toda la sección (se monta en app/versus/layout.tsx):
   está en la portada, en la sala, se abre a pantalla completa en la salida, se
   recoge en el marcador y vuelve a llenar la ventana para el podio. Las demás
   pantallas dejan un hueco con `data-vs-hueco` y el lienzo se coloca encima.

   Un solo bucle para los dos lienzos, y solo mientras hay algo que mover.
═══════════════════════════════════════════════════════════════════════════ */
import { urlCara } from '@/lib/versus/caras'
import { Corazones } from './corazones'
import { Estadio, type JugadorPista } from './estadio'
import { lim, suave } from './medico'

/** Dónde está la pista. `llena`, en la salida, y `final`, en el podio: toda la ventana. */
export type Sitio = 'portada' | 'sala' | 'llena' | 'carrera' | 'final'
const entera = (s: Sitio | null) => s === 'llena' || s === 'final'

type Caja = { x: number; y: number; w: number; h: number; radio: number; sombra: number; borde: number }
/** Dónde ha quedado la primera calle libre, para poner encima el botón de los bots. */
export type Calle = { i: number; x: number; y: number; alto: number; esc: number }
type AlColocar = (geo: { libre: Calle | null } | null, quieta: boolean) => number | undefined | void

type Piezas = { raiz: HTMLElement; caja: HTMLElement; lienzo: HTMLCanvasElement; trozos: HTMLCanvasElement }

const TINTA = '#2c3e50'
/** En reposo son saltitos: no hace falta pintar más a menudo (ms). */
const CADA_CALMA = 30
/** Lo que siguen sonando los fuegos cuando acaba el podio (s). */
export const FIESTA_S = 12

export class Escenario {
  readonly estadio: Estadio
  readonly corazones: Corazones
  readonly quieto: boolean
  private readonly p: Piezas
  private readonly caras = new Map<number, HTMLImageElement>()
  private sitio: Sitio | null = null
  private de: (Caja & { op: number }) | null = null
  private ahi: (Caja & { op: number }) | null = null
  private t0 = 0
  private dur = 0
  private op = [0, 0]
  private ab = [0, 0]
  private puesto = ''
  /** Venía de ocupar la ventana y se está recogiendo. */
  private recoge = false
  /** Hay algo encima que la tapa entera: no se pinta. */
  private tapada = false
  private pintado = 0
  private antes = 0
  private cuadro = 0
  /** Algo cambió estando quieto: hay que volver a pintar aunque nada se mueva. */
  private sucio = true
  private muerto = false
  private colocado: AlColocar | null = null
  private readonly oyentes = new Set<(ts: number) => void>()
  /** A quién se señala con el puntero, y si se está sobre el botón de la calle libre. */
  private sobre: string | null = null
  private sobreLibre = false

  constructor(p: Piezas, quieto: boolean) {
    this.p = p
    this.quieto = quieto
    this.estadio = new Estadio(p.lienzo, { imagen: (id) => this.cara(id), quieto })
    this.corazones = new Corazones(p.trozos)
    p.caja.addEventListener('pointermove', this.mueve)
    p.caja.addEventListener('pointerleave', this.sale)
    p.lienzo.addEventListener('click', this.toca)
    window.addEventListener('resize', this.revisa)
    void document.fonts?.ready.then(this.revisa)
  }

  destruye() {
    this.muerto = true
    cancelAnimationFrame(this.cuadro)
    this.cuadro = 0
    this.p.caja.removeEventListener('pointermove', this.mueve)
    this.p.caja.removeEventListener('pointerleave', this.sale)
    this.p.lienzo.removeEventListener('click', this.toca)
    window.removeEventListener('resize', this.revisa)
    this.corazones.limpia()
    this.sinBarra(false)
  }

  /** A pantalla completa sobra la barra de desplazamiento, y el hueco que la web le reserva siempre (globals.css): se
      vería una tira clara. Lo de debajo guarda su sitio para que nada se mueva. */
  private sinBarra(si: boolean) {
    const { documentElement: html, body } = document
    if (si === (html.dataset.vsLlena !== undefined)) return
    if (si) {
      const ancho = window.innerWidth - html.clientWidth
      html.dataset.vsLlena = ''
      html.style.overflow = 'hidden'
      html.style.scrollbarGutter = 'auto'
      if (ancho > 0) body.style.paddingRight = `${ancho}px`
    } else {
      delete html.dataset.vsLlena
      html.style.overflow = ''
      html.style.scrollbarGutter = ''
      body.style.paddingRight = ''
    }
  }

  /** El marco del lienzo: lo que va encima de la pista se cuelga de aquí y viaja con ella. */
  get caja() {
    return this.p.caja
  }

  /** La hora de la escena, en segundos. */
  get hora() {
    return performance.now() / 1000
  }

  /** Cambia de escena. `lleva`: cuántos segundos hace que empezó (negativo, lo que falta). */
  pon(escena: Estadio['escena'], datos: Parameters<Estadio['pon']>[1] = {}, lleva = 0) {
    this.estadio.t = this.hora
    this.estadio.pon(escena, datos)
    this.estadio.t0 = this.hora - (this.quieto && (escena === 'ascensor' || escena === 'ascensorDibujado') ? 0 : lleva)
    this.despierta()
  }

  /** Mueve el reloj de la escena: `lleva` es cuántos segundos hace que empezó. */
  enHora(lleva: number) {
    this.estadio.t0 = this.hora - lleva
    this.despierta()
  }

  /** En cada fotograma, por qué segundo va la escena: para el sonido. Devuelve cómo dejar de oírlo. */
  alPaso(fn: (ts: number) => void): () => void {
    this.oyentes.add(fn)
    return () => {
      this.oyentes.delete(fn)
    }
  }

  /** Cambia lo que se dibuja sin cambiar de escena: el modo, las vidas, dónde cae la salida… */
  ajusta(datos: Partial<Pick<Estadio, 'modo' | 'vidas' | 'regla' | 'lineaSala' | 'yo' | 'techo' | 'boton' | 'yaVidas' | 'encima'>>) {
    Object.assign(this.estadio, datos)
    this.despierta()
  }

  /** Quién está en la pista. Los que no estaban llegan corriendo, salvo `deGolpe`. */
  pista(jugadores: JugadorPista[], yo: string | null, opciones: { libres?: number; deGolpe?: boolean } = {}) {
    if (!this.cuadro) this.estadio.t = this.hora
    this.estadio.jugadores(jugadores, yo, opciones)
    this.despierta()
  }

  /** En la sala: el modo elegido, pintado en el suelo, y las vidas sobre cada uno. */
  anuncia(modo: string, vidas: number) {
    if (!this.cuadro) this.estadio.t = this.hora
    this.estadio.ponVidas(vidas)
    this.estadio.escribe(modo)
    this.despierta()
  }

  /** Se llama cada vez que se coloca la pista. Devuelve en qué calle hay un botón puesto encima (−1, en ninguna). */
  alColocar(fn: AlColocar | null) {
    this.colocado = fn
    if (!fn) this.estadio.boton = -1
    this.despierta()
  }

  /** El puntero está sobre el botón de la calle libre: se ilumina la calle. */
  señalaLibre(si: boolean) {
    this.sobreLibre = si
    this.despierta()
  }

  /** 1: se agachan en los tacos. 0: vuelven a dar saltitos. */
  tensa(v: number) {
    if (this.estadio.tensionMeta === v) return
    this.estadio.tensionMeta = v
    this.despierta()
  }

  /** Lleva la pista a otro sitio desde donde esté. `op`: con cuánta opacidad llega; `abierto`: 1, con las gradas. */
  viaja(sitio: Sitio | null, { dur = 640, op = 1, abierto = 0 }: { dur?: number; op?: number; abierto?: number } = {}) {
    this.sinBarra(entera(sitio))
    this.recoge = entera(this.sitio) && !entera(sitio)
    if (sitio === null) {
      this.sitio = null
      this.ahi = null
      this.coloca(performance.now())
      return
    }
    this.sitio = sitio
    this.de = this.ahi ? { ...this.ahi } : null
    this.t0 = performance.now()
    this.dur = this.quieto ? 0 : dur
    this.op = [this.ahi ? this.ahi.op : 0, op]
    this.ab = [this.estadio.abierto, abierto]
    // Mientras no se ve, la pista no lleva la cuenta: antes de una escena se pone en hora.
    if (!this.ahi || this.ahi.op < 0.01) this.estadio.t = this.hora
    this.despierta()
  }

  /** Los resultados del final han tapado la escena entera, o ya no. */
  tapa(si: boolean) {
    if (si === this.tapada) return
    this.tapada = si
    if (!si) this.despierta()
  }

  /** Ha cambiado algo de lo que se dibuja. */
  despierta() {
    this.sucio = true
    if (!this.cuadro && !this.muerto) this.cuadro = requestAnimationFrame(this.paso)
  }

  private readonly revisa = () => {
    this.puesto = ''
    this.estadio.fondoClave = ''
    this.despierta()
  }

  // Quien está calentando se entera de que pasas por encima y, si le tocas, salta; un bot hace lo suyo.
  private readonly quienHay = (e: PointerEvent | MouseEvent) => {
    if (e.target !== this.p.lienzo) return null
    const r = this.p.caja.getBoundingClientRect()
    return this.estadio.quienEn(e.clientX - r.left - 2, e.clientY - r.top - 2)
  }
  private readonly mueve = (e: PointerEvent) => {
    const id = this.quienHay(e)?.id ?? null
    if (id === this.sobre) return
    this.sobre = id
    this.p.caja.dataset.toca = String(id !== null)
    this.despierta()
  }
  private readonly sale = () => {
    this.sobre = null
    this.p.caja.dataset.toca = 'false'
    this.despierta()
  }
  private readonly toca = (e: MouseEvent) => {
    const r = this.quienHay(e)
    if (!r?.conectado) return
    const firma = r.aspecto.traje?.firma
    this.estadio.haz(r.id, firma && r.gesto?.tipo !== firma ? firma : 'salto')
    this.despierta()
  }
  /** Qué calle se ilumina: la del botón, o la de a quien señalas (la tuya ya se distingue). */
  private mirada(): number | null {
    const est = this.estadio
    if (this.sitio !== 'sala' && this.sitio !== 'portada') return null
    if (this.sobreLibre && est.boton >= 0) return est.boton
    const r = this.sobre ? est.corredores.find((q) => q.id === this.sobre && !q.yendose) : undefined
    return r && r.id !== est.yo ? Math.round(r.pos ?? 0) : null
  }

  private cara(id: number): HTMLImageElement | null {
    let im = this.caras.get(id)
    if (!im) {
      im = new Image()
      im.onload = () => this.despierta()
      im.src = urlCara(id)
      this.caras.set(id, im)
    }
    return im.complete && im.naturalWidth > 0 ? im : null
  }

  /** El hueco de un sitio, en coordenadas de la raíz de Versus. Null si esa pantalla aún no está. */
  private hueco(sitio: Sitio): Caja | null {
    const o = this.p.raiz.getBoundingClientRect()
    if (entera(sitio)) {
      return { x: -o.left, y: -o.top, w: document.documentElement.clientWidth, h: window.innerHeight, radio: 0, sombra: 0, borde: 0 }
    }
    const el = this.p.raiz.querySelector<HTMLElement>(`[data-vs-hueco="${sitio}"]`)
    if (!el || !el.offsetParent) return null
    const r = el.getBoundingClientRect()
    return {
      x: r.left - o.left,
      y: r.top - o.top,
      w: r.width,
      h: r.height,
      radio: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
      sombra: sitio === 'portada' ? 0 : 5,
      borde: 2,
    }
  }

  /** Coloca el lienzo para el instante `ahora` y dice si hay que pintarlo. */
  private coloca(ahora: number): boolean {
    const { caja } = this.p
    const est = this.estadio
    const p = this.dur ? lim((ahora - this.t0) / this.dur) : 1
    if (this.sitio) {
      const e = 1 - (1 - p) ** 3
      const a = this.hueco(this.sitio)
      if (a) {
        const de = this.de ?? { ...a, op: 0 }
        const entre = (k: keyof Caja) => (p >= 1 ? a[k] : de[k] + (a[k] - de[k]) * e)
        const [op0, op1] = this.op
        this.ahi = {
          x: entre('x'),
          y: entre('y'),
          w: entre('w'),
          h: entre('h'),
          radio: entre('radio'),
          sombra: entre('sombra'),
          borde: entre('borde'),
          // Al irse, se ve casi todo el viaje; al llegar, aparece enseguida.
          op: op0 + (op1 - op0) * (op1 < op0 ? lim((p - 0.45) / 0.55) : lim(p * 2.2)),
        }
      }
      // Sin hueco (la pantalla siguiente aún se está cargando) se queda donde estaba.
      est.abierto = this.ab[0] + (this.ab[1] - this.ab[0]) * suave(p)
    }
    const r = this.ahi
    const seVe = r !== null && r.op > 0.004 && r.w > 4
    const clave = seVe ? [r.x, r.y, r.w, r.h, r.radio].map((v) => v.toFixed(1)).join('|') + r.op.toFixed(3) : 'no'
    if (clave !== this.puesto) {
      this.puesto = clave
      this.sucio = true
      if (!seVe) caja.style.visibility = 'hidden'
      else {
        caja.style.cssText =
          `visibility:visible;transform:translate(${r.x}px,${r.y}px);width:${r.w}px;height:${r.h}px;opacity:${r.op};` +
          `border-width:${r.borde}px;border-radius:${r.radio}px;box-shadow:${r.sombra}px ${r.sombra}px 0 0 ${TINTA}`
        est.tamano(r.w - 2 * r.borde, r.h - 2 * r.borde)
      }
    }
    // En la salida va por encima de la cabecera; también mientras se recoge. En el final no hay cabecera.
    caja.dataset.llena = String(this.sitio === 'llena' || (this.recoge && p < 1))
    if (!seVe) return false
    if (p < 1) return true
    const o = this.p.raiz.getBoundingClientRect()
    return r.y + o.top < window.innerHeight && r.y + r.h + o.top > 0
  }

  private readonly paso = () => {
    this.cuadro = 0
    const ahora = performance.now()
    const est = this.estadio
    const seVe = this.coloca(ahora)
    const viajando = this.sitio !== null && ahora - this.t0 < this.dur
    if (this.colocado && this.sitio === 'sala') {
      const i = est.primeraLibre ?? -1
      const q = est.escena === 'calienta' ? est.geo?.calles[i] : undefined
      est.boton = this.colocado(est.geo ? { libre: q ? { i, x: q.x, y: q.y, alto: q.alto, esc: q.esc } : null } : null, ahora - this.t0 >= this.dur * 0.9) ?? -1
    }
    est.mirada = this.mirada()
    // Calentando despacio no hace falta pintar tan a menudo; en cuanto alguien corre, salta o saluda, sí.
    const calma = est.escena === 'calienta' && !viajando && !est.viva && Math.abs(est.tensionMeta - est.tension) < 0.02
    const toca = this.quieto ? this.sucio || est.escena === 'salida' || est.escena === 'puertas' : !calma || ahora - this.pintado >= CADA_CALMA
    if (seVe && toca && !this.tapada) {
      est.viva = false
      est.pinta(ahora / 1000)
      this.pintado = ahora
      this.sucio = false
    }
    for (const fn of this.oyentes) fn(ahora / 1000 - est.t0)
    if (this.corazones.vivo) this.corazones.paso(lim((ahora - this.antes) / 1000, 0, 0.05))
    this.antes = ahora
    // En el marcador la pista ya no se ve: hasta la próxima escena no hay nada que hacer.
    // Tapada tampoco, en cuanto acaban los fuegos: hasta entonces el sonido necesita su reloj.
    const callada = this.tapada && ahora / 1000 - est.t0 > (est.guion?.fin ?? 0) + FIESTA_S
    const sigue = viajando || this.corazones.vivo || (this.sitio !== null && this.op[1] > 0 && !callada)
    if (sigue) this.cuadro = requestAnimationFrame(this.paso)
  }

  lanzaCorazon(o: Parameters<Corazones['lanza']>[0]) {
    this.corazones.lanza(o)
    this.antes = performance.now()
    this.despierta()
  }
}
