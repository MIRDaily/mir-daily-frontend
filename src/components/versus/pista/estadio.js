/* ════════════════════════════════════════════════════════════════════════
   El estadio de Versus: la pista que no desaparece nunca.

   Escenas:
     calienta  la portada y la sala: cada uno llega corriendo a su calle y calienta a su aire (personajes.js)
     salida    «preparados… listos… ¡ya!», los 3 s antes de la primera pregunta
     puertas   la salida y la espera a quien falte por cargar (puertas.js)
     ascensor  el podio (ascensor.js) · ascensorDibujado: el de recambio, si no se descargan sus escenas

   No sabe nada de la partida: se le dice quién hay y qué escena toca. Todo
   depende del reloj que se le pasa a `pinta(t)`, en segundos, así que un
   fotograma suelto es siempre igual.

   El prototipo está en LAB/versus/estadio.js. Los tipos, en estadio.d.ts.
═══════════════════════════════════════════════════════════════════════════ */
import { familiaLetra } from '@/lib/animaciones/lienzo'
import { pintaAscensor } from './ascensor.js'
import { pintaAscensorDibujado } from './ascensorDibujado.js'
import {
  lim, av, suave, mix, ruido, elastico, TAU, C, PUBLICO, FUEGOS, GRIS, GESTOS, G, SENTADO, FRENA, huella, mezcla, mueve, espera, corre, reaccion, poseSalida, dosTonos, linea, cuerpo, corazon, pildora, aspectoDe, botDe,
} from './medico.js'
import './personajes.js'
import { pintaPuertas } from './puertas.js'

const { PI, sin, cos, min, max, abs, floor, round } = Math

/** Los que siguen al pasar de una sala a otra. El servidor da a cada uno un identificador nuevo en cada sala (y en la
    portada el tuyo es el de tu perfil), así que se reconocen por el nombre, que no se repite dentro de una. `era`: quién
    eras tú en la de antes. */
const losQueSiguen = (corredores, lista, era, yo) => lista.flatMap((j) => {
  const r = corredores.find((q) => (era !== null && q.id === era && j.id === yo) || (!q.bot === !j.bot && q.nombre.toLowerCase() === j.nombre.toLowerCase()))
  return r ? [Object.assign(r, { id: j.id })] : []
})

export class Estadio {
  /** `imagen(id)` devuelve el <img> ya cargado del avatar de un jugador, o null. */
  constructor(lienzo, { imagen = () => null, quieto = false } = {}) {
    this.lienzo = lienzo; this.c = lienzo.getContext('2d'); this.imagen = imagen; this.quieto = quieto
    this.w = 0; this.h = 0
    this.escena = 'calienta'; this.t = 0; this.t0 = 0
    this.corredores = []; this.yo = null; this.libres = 0; this.modo = 'classic'; this.vidas = 0
    this.tension = 0; this.tensionMeta = 0
    this.encima = { arriba: 0, abajo: 0 } // px que tapa la página en el final: el titular, y los mandos con los resultados que asoman
    this.techo = null; this.techoVe = 0 // px que ocupa lo de arriba de la pista cuando cuelga el marcador
    this.ola = -9; this.vidasSala = 0; this.vidasDesde = []; this.mirada = null; this.boton = -1; this.viva = false; this.geo = null
    this.abierto = 0 // 0 = pista de la sala (poco cielo); 1 = pantalla completa de la salida
    this.pesos = []; this.anchos = new Map()
    this.publico = document.createElement('canvas'); this.publicoEn = -1
    this.fondo = document.createElement('canvas'); this.fondoClave = ''
  }

  tamano(w, h) {
    const dpr = min(window.devicePixelRatio || 1, w * h > 620000 ? 1.25 : 2)
    const W = max(1, round(w * dpr)), H = max(1, round(h * dpr))
    if (this.lienzo.width !== W || this.lienzo.height !== H) { this.lienzo.width = W; this.lienzo.height = H }
    this.w = w; this.h = h; this.dpr = dpr
  }

  /** Quién está en la pista. Los nuevos llegan corriendo, los de al lado los saludan y los que ya no están se van.
      Si no queda nadie de los de antes, es otra sala: en la revancha, los mismos siguen en su sitio, y nadie se va
      corriendo de una sala en la que ya no se está. */
  jugadores(lista, yo, { libres = 0, deGolpe = false } = {}) {
    let estaban = this.corredores.filter((r) => !r.yendose)
    const otra = lista.length > 0 && !estaban.some((r) => lista.some((j) => j.id === r.id))
    if (otra) estaban = losQueSiguen(estaban, lista, this.yo, yo)
    this.yo = yo; this.libres = libres
    const antes = new Map(estaban.map((r) => [r.id, r])), habia = otra ? 0 : antes.size, nuevos = [], t = this.t
    const vivos = lista.map((j, i) => {
      let r = antes.get(j.id)
      if (!r) { r = { id: j.id, k: 1 + (huella(String(j.id)) % 97), pos: null, desde: deGolpe ? -99 : t + (lista.length > 1 && habia === 0 ? i * 0.16 : 0) }; if (habia && !deGolpe) nuevos.push(r) }
      antes.delete(j.id)
      if (r.conectado === true && j.conectado === false) r.cambio = t
      if (r.conectado === false && j.conectado !== false) r.cambio = t
      return Object.assign(r, { aspecto: aspectoDe(j.id, i, botDe(j)), nombre: j.nombre, conectado: j.conectado !== false, yendose: null, avatar: j.avatar, anfitrion: j.anfitrion, bot: j.bot })
    })
    for (const r of antes.values()) { r.yendose = t; r.hueco = round(r.pos ?? 0); vivos.push(r) }
    this.corredores = vivos
    if (this.escena !== 'calienta' || deGolpe) return
    if (nuevos.length) this.ola = t + 0.5
    const saluda = (cerca, cuando) => vivos.forEach((r, i) => { if (!r.yendose && !nuevos.includes(r) && r.conectado && abs(i - cerca) <= 2) this.haz(r.id, 'saludaAtras', cuando + ruido(r.k + cerca) * 0.35) })
    for (const r of nuevos) { saluda(vivos.indexOf(r), 0.35); this.haz(r.id, 'saluda', 1.9) }
    for (const r of antes.values()) if (!r.bot) saluda(r.hueco, 0.1)
  }
  /** Le pide un gesto a alguien, dentro de `en` segundos. */
  haz(id, tipo, en = 0) {
    const r = this.corredores.find((q) => q.id === id && !q.yendose)
    if (r && !this.quieto && GESTOS[tipo]) r.gesto = { tipo, t0: this.t + en, dur: GESTOS[tipo].dur }
  }
  /** El gesto que toca ahora: el pedido o, si no hay, uno de calentamiento cada pocos segundos. Sin azar: sale del reloj. */
  gestoDe(r) {
    const t = this.t, g = r.gesto
    if (g) { if (t < g.t0 + g.dur) return t >= g.t0 ? g : null; r.gesto = null }
    const per = 6.4 + ruido(r.k * 3.1 + 0.7) * 3.2, tt = t - max(r.desde, 0) - 2.4 + ruido(r.k * 5.3 + 1) * per * 0.7
    if (tt < 0) return null
    const vez = floor(tt / per), tj = r.aspecto.traje, lista = tj ? (tj.largo > 20 ? GESTOS.deTunica : GESTOS.sueltos) : GESTOS.sueltos
    const tipo = tj && vez % 2 === 0 ? tj.firma : lista[(floor(ruido(r.k * 1.7) * 31) + vez * 3) % lista.length], dur = GESTOS[tipo].dur
    const ini = ruido(r.k + vez * 7.7) * max(0, per - dur - 0.6), loc = tt - vez * per - ini
    return loc >= 0 && loc < dur ? { tipo, t0: t - loc, dur } : null
  }
  /** Los corazones de Guardia encima de la pista, tantos como vidas se elijan. */
  ponVidas(n) { for (let i = 0; i < 5; i++) if (i < n && i >= this.vidasSala) this.vidasDesde[i] = this.t + (i - this.vidasSala) * 0.07; this.vidasSala = n }
  /** Lo que hay pintado en el suelo, a la derecha: el modo. Se borra con el rodillo el de antes y se pinta el nuevo. */
  escribe(txt) { const s = this.escrito; if (s?.txt === txt) return; this.escrito = { txt, antes: s && this.escena === 'calienta' ? s.txt : '', t0: this.t } }
  rotulo(c, g) {
    const s = this.escrito, { w, h } = this, alto = h - g.y.pista, a = suave(lim((w - 860) / 200)) * (this.escena === 'calienta' ? 1 : max(0, 1 - this.ts * 4))
    if (!s || !this.techo && this.escena === 'calienta' || a <= 0) return
    const pinta = (txt, x0, x1, alfa = 1) => {
      if (!txt || x1 <= x0) return
      c.save(); c.beginPath(); c.rect(x0, g.y.pista, x1 - x0, alto); c.clip(); c.globalAlpha = 0.2 * a * alfa; c.fillStyle = '#fff'; c.textAlign = 'right'; c.textBaseline = 'middle'
      const lineas = [txt.toUpperCase()], y = g.y.pista + alto * 0.27; c.translate(w - 34, y); c.transform(1, 0, -0.32, 0.8, 0, 0)
      lineas.forEach((l, i) => { c.font = `900 100px ${familiaLetra()}`; const e = min(1.15, (w * 0.27) / this.ancho(l, 900, 100), (alto * 0.42) / lineas.length / 80); c.save(); c.translate(0, (i - (lineas.length - 1) / 2) * alto * 0.25); c.scale(e, e); c.fillText(l, 0, 0); c.restore() }); c.restore()
    }
    const de = w * 0.6, f = this.quieto ? 1 : lim((this.t - s.t0) / 0.75), x = mix(de, w, suave(f)); if (f < 1) this.viva = true
    pinta(s.txt, de - 40, x); if (f < 1) { pinta(s.antes, x, w); c.fillStyle = `rgba(255,255,255,${0.16 * a * sin(PI * f)})`; c.fillRect(x - 5, g.y.pista, 10, alto) }
  }
  /** Qué corredor hay bajo el puntero, en píxeles de la pista. */
  quienEn(x, y) {
    if (!this.geo || this.escena !== 'calienta') return null
    let mejor = null
    for (const r of this.corredores) { const q = r.q; if (q && !r.yendose && y < q.y + q.alto && y > q.suelo - 104 * q.esc && x > q.x - 58 * q.esc && x < q.x + 4 && (!mejor || q.y > mejor.q.y)) mejor = r }
    return mejor
  }

  pon(escena, datos = {}) { this.escena = escena; this.t0 = this.t; Object.assign(this, datos) }
  /** Segundos dentro de la escena actual. */
  get ts() { return this.t - this.t0 }

  // Reparto de la pista: una calle por jugador más las libres. Las de arriba quedan más lejos.
  pista(dt) {
    const quedan = this.corredores.filter((r) => !r.yendose || this.t - r.yendose < 0.9)
    const minimo = this.escena === 'salida' ? max(3, quedan.length) : quedan.length + this.libres
    while (this.pesos.length < minimo) this.pesos.push(this.w && this.pesos.length ? 0 : 1)
    for (let i = 0; i < this.pesos.length; i++) {
      const meta = i < minimo ? 1 : 0
      this.pesos[i] = this.quieto || dt === 0 ? meta : this.pesos[i] + (meta - this.pesos[i]) * (1 - Math.exp(-dt * 9))
      if (abs(this.pesos[i] - meta) < 0.002) this.pesos[i] = meta
    }
    while (this.pesos.length > minimo && this.pesos.at(-1) === 0) this.pesos.pop()
    const o = suave(lim(this.abierto)), h = this.h, ancha = suave(lim((this.w - 640) / 340)) * (1 - o), talla = 1.3 + (0.36 + 0.07 * max(0, minimo - 5)) * ancha
    // Lo que hay que dejar debajo del marcador para que quepa entero el de la calle 1 (depende de su altura, que depende de esto)
    let sitio = 40; if (this.techo) for (let v = 0; v < 4; v++) { const al = ((h - this.techo - sitio) * 0.85) / minimo; sitio = lim(1.03 * min(al * talla, h * 0.225, this.w * 0.29) - 0.66 * al + 6, 22, 130) }
    const meta = this.techo ? this.techo + sitio : 0.335 * h; this.techoVe = this.techoVe && dt && !this.quieto ? this.techoVe + (meta - this.techoVe) * (1 - Math.exp(-dt * 8)) : meta
    const T = this.techoVe
    const y = { gradas: mix(0.39 * T, 0.3 * h, o), vallas: mix(0.79 * T, 0.455 * h, o), cesped: mix(0.955 * T, 0.49 * h, o), pista: mix(T, 0.51 * h, o) }
    // El fondo y el público se dibujan para donde va a quedar la grada; mientras se mueve, solo se desplaza la imagen
    y.fijo = o ? null : { gradas: 0.39 * meta, vallas: 0.79 * meta }
    const n = this.pesos.length, p = this.pesos.map((v, i) => v * (0.74 + (0.26 * i) / max(1, n - 1)))
    const suma = p.reduce((a, b) => a + b, 0) || 1
    const calles = []; let yy = y.pista
    for (let i = 0; i < n; i++) {
      const alto = ((h - y.pista) * p[i]) / suma
      calles.push({ y: yy, alto, fondo: i / max(1, n - 1), esc: min(alto * mix(talla, 1.42, o), h * mix(0.225, 0.19, o), this.w * 0.29) / 100 })
      yy += alto
    }
    const escMax = calles.length ? max(...calles.map((q) => q.esc)) : 0.8
    const base = max(this.w * mix(this.lineaSala ?? 0.52, 0.5, o), min(this.w * 0.62, 170 + 62 * escMax))
    // Salida compensada, como en una pista de verdad: además evita que los de delante tapen a los de detrás
    const paso = mix(lim(this.w * (this.w < 600 ? 0.03 : 0.05), 3, 46), lim(this.w * 0.07, 40, 88), ancha) * min(1, 6 / n)
    calles.forEach((q, i) => { q.x = base + (i - (n - 1) / 2) * paso; q.paso = paso; q.suelo = q.y + q.alto * 0.66; if (this.techo) q.esc = min(q.esc, (q.suelo - T + sitio - 3) / 103) }) // que la cabeza no se meta detrás del marcador
    return (this.geo = { y, calles })
  }

  pinta(t) {
    if (!this.w || !this.h) return
    const dt = lim(t - this.t, 0, 0.1); this.t = t
    this.tension += (this.tensionMeta - this.tension) * (1 - Math.exp(-dt * 10))
    const c = this.c
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    c.clearRect(0, 0, this.w, this.h)
    if (this.escena === 'ascensor') pintaAscensor(this, c)
    else if (this.escena === 'ascensorDibujado') pintaAscensorDibujado(this, c)
    else if (this.escena === 'puertas') pintaPuertas(this, c, dt)
    else this.carrera(c, dt)
  }

  // ── Portada, sala y salida ──
  carrera(c, dt) {
    const { w, h, quieto } = this, enSalida = this.escena === 'salida', g = this.pista(dt)
    const ts = enSalida ? (quieto ? (this.ts < G.preparados ? 0.1 : this.ts < G.listos ? 1.1 : 2) : this.ts) : -1
    const real = enSalida ? this.ts : -1

    c.save()
    // Cámara: se acerca en el «listos» y vuelve de golpe en el «¡ya!», con una sacudida.
    if (enSalida && !quieto) {
      const zoom = 1 + 0.045 * suave(av(real, G.listos, G.ya - G.listos)) * (1 - suave(av(real, G.ya, 0.16)))
      const s = real < G.ya ? 0 : 1 - av(real, G.ya, 0.26), fx = g.calles[0]?.x ?? w / 2, fy = mix(g.y.pista, h, 0.35)
      c.translate(sin(real * 97) * 5 * s, cos(real * 83) * 4 * s)
      c.translate(fx, fy); c.scale(zoom, zoom); c.translate(-fx, -fy)
    }
    const animo = !enSalida ? 0.7 : real < G.listos ? 1 : real < G.ya ? 0.12 : 2.2
    this.estadio(c, g.y, animo, enSalida && real >= G.ya ? 16 : enSalida ? 7 : 3)
    this.calles(c, g)

    // Cada uno a su calle. Quien se va deja la suya vacía un momento y luego los de abajo suben un puesto.
    const orden = this.corredores.filter((r) => !r.yendose), yendose = this.corredores.filter((r) => r.yendose), ocupa = new Set(yendose.filter((r) => this.t - r.yendose < 0.75).map((r) => r.hueco)), tope = g.calles.length - 1
    let hueco = 0; this.viva = this.t - this.ola < 2.2
    for (const r of orden) {
      while (ocupa.has(hueco)) hueco++
      const m = hueco++; r.pos = r.pos === null || quieto || enSalida ? m : r.pos + (m - r.pos) * (1 - Math.exp(-dt * 7)); if (abs(r.pos - m) < 0.004) r.pos = m; else this.viva = true
    }
    this.primeraLibre = orden.length + yendose.length
    for (let i = this.primeraLibre; i <= tope; i++) this.calleLibre(c, g.calles[i], enSalida, i === this.boton)
    if (enSalida && real >= G.ya && !quieto) this.estallido(c, w / 2, h * 0.135, av(real, G.ya, 0.55), w)

    const en = (pos) => { const i = min(floor(pos), tope), a = g.calles[i], b = g.calles[min(i + 1, tope)], f = pos - i; if (!a || f <= 0 || a === b) return a; const q = {}; for (const k in a) q[k] = mix(a[k], b[k], f); q.suelo -= 9 * q.esc * sin(PI * f); return q }
    const fila = [...orden.map((r) => [r.pos, r]), ...yendose.map((r) => [r.hueco, r])].sort((a, b) => a[0] - b[0])
    g.calles.forEach((q, i) => {
      if (q.alto > 14 && i < this.primeraLibre) { c.save(); c.translate(q.x, q.suelo); c.scale(q.esc, q.esc); this.tacos(c); c.restore() }
      for (const [pos, r] of fila) if (min(round(pos), tope) === i) { r.q = en(pos); if (r.yendose) this.seVa(c, r, r.q); else if (r.q.alto > 4) this.corredor(c, r, r.k, r.q, ts) }
    })
    this.corredores = this.corredores.filter((r) => !r.yendose || this.t - r.yendose < 1)

    if (enSalida && !quieto && real >= G.ya) {
      const f = av(real, G.ya, 0.14)
      if (f < 1) { c.fillStyle = `rgba(255,255,255,${0.35 * (1 - f)})`; c.fillRect(-24, -24, w + 48, h + 48) }
    }
    c.restore()
    if (enSalida) this.voz(c, real)
  }

  corredor(c, r, k, q, ts) {
    const { t, w } = this, a = r.conectado ? r.aspecto : { ...r.aspecto, ...GRIS, coleta: r.aspecto.coleta }
    if (t < r.desde && !this.quieto) return
    const libre = (q.x + 60) / q.esc
    r.dur ??= lim(libre / 340, 1.05, 1.9)
    const llega = this.quieto ? 1 : lim((t - r.desde) / r.dur)
    let pose, avance = 0, estela = false, giro = 1, sube = 0, prop = null

    if (ts >= 0) {
      // Lo que falta para salir por la derecha, cuerpo incluido
      ;[pose, avance] = poseSalida(ts, t, k, (w - q.x) / q.esc + 70, this.tension)
      estela = avance > 0
    } else if (llega < 1) {
      // Entra corriendo desde fuera, clava los pies y se queda junto a los tacos
      this.viva = true
      const d = max(0, llega - 0.7), f = (min(llega, 0.7) + d - (d * d) / 0.6) / 0.85
      const co = corre((f * libre) / 58), mov = mueve(co, { ca: [-32, 0], pc: [-32, 0], pl: [-32, 0], mc: [-32, 0], ml: [-32, 0] })
      pose = mezcla(mezcla({ ...mov, vi: 0.85 }, FRENA, suave(av(llega, 0.68, 0.1))), espera(t, k), suave(av(llega, 0.86, 0.14)))
      avance = -libre * (1 - f)
    } else {
      const s = r.cambio === undefined ? (r.conectado ? 0 : 1) : r.conectado ? 1 - suave(av(t, r.cambio, 0.45)) : suave(av(t, r.cambio, 0.45)), quieta = r.aspecto.traje?.reposo
      pose = espera(t, k, this.tension)
      if (quieta) pose = mezcla(pose, { ...pose, ...quieta(t, k) }, 1 - this.tension)
      const g = this.quieto || s > 0 || this.tension > 0.6 ? null : this.gestoDe(r)
      if (g) {
        this.viva = true
        const G = GESTOS[g.tipo], tau = t - g.t0, e = suave(lim(tau / 0.26)) * suave(lim((g.dur - tau) / 0.26)) * (1 - this.tension)
        pose = mezcla(pose, G.pose(tau, k, t), e); sube = (G.sube?.(tau) || 0) * e; if (G.prop) prop = () => G.prop(c, pose, tau, e, a, t)
        if (G.espalda) giro = cos(PI * suave(lim(tau / 0.24)) * suave(lim((g.dur - tau) / 0.24)))
      }
      if (s > 0) pose = mezcla(pose, mueve(SENTADO, { ca: [0, 0.5 * sin(t * 1.8 + k)] }), s)
    }

    c.save(); c.translate(q.x, q.suelo); c.scale(q.esc, q.esc)
    if (estela) this.polvo(c, avance, pose.vi, k, ts)
    if (llega > 0.68 && llega < 1 && !this.quieto) {
      const f = av(llega, 0.68, 0.32)
      for (let j = 0; j < 5; j++) { c.fillStyle = `rgba(${C.polvo},${0.45 * (1 - f)})`; c.beginPath(); c.arc(avance - 8 - j * 9 + 10 * f, -3 - (5 + j * 2) * f, 3 + (5 + j) * f, 0, TAU); c.fill() }
    }
    c.translate(avance, 0)
    if (sube) { c.fillStyle = `rgba(0,0,0,${0.28 - sube * 0.006})`; c.beginPath(); c.ellipse(-26, 0.8, 28 - sube * 0.5, 3.5 - sube * 0.05, 0, 0, TAU); c.fill(); c.translate(0, -sube) }
    if (giro !== 1) { const g = abs(giro) < 0.1 ? 0.1 * Math.sign(giro || 1) : giro; c.translate(-31, 0); c.scale(g, 1); c.translate(31, 0) }
    cuerpo(c, pose, a, k, t, null, sube > 0)
    prop?.()
    if (!r.conectado && llega === 1) {
      c.fillStyle = 'rgba(255,255,255,.85)'; c.font = `900 13px ${familiaLetra()}`; c.textAlign = 'left'
      for (let j = 0; j < 3; j++) { const f = (t * 0.5 + j / 3) % 1; c.globalAlpha = sin(PI * f); c.fillText('z', -14 + f * 14, -52 - f * 26) }
      c.globalAlpha = 1
    }
    c.restore()

    // Corazones de Guardia, encima de cada uno durante la salida
    const enSala = ts < 0 && this.escena === 'calienta' && llega === 1
    if (enSala ? this.vidasSala > 0 : ts >= 0 && this.modo === 'survival' && avance === 0) {
      const n = enSala ? this.vidasSala : this.vidas, r0 = lim(q.alto * 0.15, 4, 13), y = q.y + q.alto * 0.5, x0 = q.x + 30 + q.alto * 0.62 + (q.paso || 0)
      for (let j = 0; j < n; j++) {
        const f = this.quieto || (ts >= 0 && this.yaVidas) ? 1 : elastico(enSala ? av(t, max(this.vidasDesde[j] ?? 0, r.desde + r.dur) + q.fondo * 0.1, 0.55) : av(this.ts, 0.35 + j * 0.09 + q.fondo * 0.2, 0.55))
        if (f > 0) corazon(c, x0 + j * r0 * 2.7, y, r0 * f, '#fff')
      }
    }
    this.etiqueta(c, r, q, llega)
  }

  /** Se da la vuelta y se marcha por donde vino. */
  seVa(c, r, q) {
    this.viva = true
    const d = this.t - r.yendose, gira = suave(lim(d / 0.2)), f = lim((d - 0.16) / 0.74), ava = f * f * ((q.x + 60) / q.esc), e = max(0.1, abs(cos(PI * gira))) * (gira < 0.5 ? 1 : -1)
    c.save(); c.translate(q.x - 32 * q.esc, q.suelo); c.scale(e * q.esc, q.esc)
    if (gira < 1) { c.translate(32, 0); cuerpo(c, espera(this.t, r.k), r.aspecto, r.k, this.t) }
    else { c.translate(ava, 0); cuerpo(c, mezcla(mueve(espera(this.t, r.k), { ca: [32, 0], pc: [32, 0], pl: [32, 0], mc: [32, 0], ml: [32, 0] }), corre(ava / 50), suave(lim(f / 0.12))), r.aspecto, r.k, this.t) }
    c.restore()
  }

  tacos(c) {
    linea(c, [-60, -0.5], [-22, -0.5], C.tacoRail, 2.4)
    for (const x of [-28, -50]) {
      const p = new Path2D(); p.moveTo(x - 6, 0); p.lineTo(x + 4, 0); p.lineTo(x - 4, -7); p.closePath()
      dosTonos(c, p, C.taco, C.tacoRail, [0.8, -0.8])
    }
  }
  polvo(c, avance, viento, k, ts) {
    const f = lim((ts - G.ya - reaccion(k)) / 0.45)
    if (f < 1) for (let j = 0; j < 4; j++) {
      c.fillStyle = `rgba(${C.polvo},${0.42 * (1 - f)})`; c.beginPath(); c.arc(-34 + j * 7 - 10 * f, -3 - 6 * f - j * 2, 3 + 12 * f + j * 2, 0, TAU); c.fill()
    }
    for (let j = 0; j < 4; j++) {
      const y = -18 - j * 17, fin = avance - 46 - j * 6
      if (fin >= -40) linea(c, [fin - (30 + ruido(k * 5 + j) * 40) * viento, y], [fin, y], `rgba(255,255,255,${0.35 * viento})`, 2.4)
    }
  }

  /** Cuánto ocupa un texto. Se mide una vez a 100 px: medir y cambiar de cuerpo en cada fotograma es lo más caro de la pista. */
  ancho(txt, peso, px) { const k = peso + txt; let v = this.anchos.get(k); if (v === undefined) { const f = this.c.font; this.c.font = `${peso} 100px ${familiaLetra()}`; v = this.c.measureText(txt).width; this.c.font = f; this.anchos.set(k, v) } return (v * px) / 100 }
  /** Nombre y avatar en su calle, detrás de los tacos. */
  etiqueta(c, r, q, llega) {
    const x0 = max(10, this.w * 0.02), fin = q.x - 66 * q.esc - 6, ancho = fin - x0
    if (ancho < 44 || q.alto < 16) return
    const a = this.quieto ? 1 : lim((llega - 0.75) / 0.25), h = lim(q.alto * 0.52, 20, 40), y = q.y + (q.alto - h) / 2, soy = r.id === this.yo
    if (a <= 0) return
    const letra = round(lim(h * 0.41, 10.5, 15.5) * 2) / 2, extra = soy ? 'TÚ' : r.anfitrion ? 'ANFITRIÓN' : r.bot ? 'BOT' : ''
    c.save(); c.globalAlpha = a; c.translate(-14 * (1 - a), 0)
    c.font = `600 ${letra}px ${familiaLetra()}`
    let nombre = r.nombre
    const wExtra = extra ? letra * 0.72 * extra.length * 0.78 + 12 : 0, tope = ancho - h - 14 - wExtra
    while (nombre.length > 2 && this.ancho(nombre + (nombre === r.nombre ? '' : '…'), 600, letra) > tope) nombre = nombre.slice(0, -1)
    if (nombre !== r.nombre) nombre += '…'
    const wNom = this.ancho(nombre, 600, letra), total = h + 6 + wNom + wExtra + 10, x = fin - total
    pildora(c, x, y, total, h); c.fillStyle = soy ? '#fff' : 'rgba(22,33,46,.82)'; c.fill()
    c.lineWidth = 2; c.strokeStyle = r.conectado ? r.aspecto.equipo : GRIS.equipo; c.stroke()
    this.cara(c, r, x + h / 2, y + h / 2, h / 2 - 3.5)
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = soy ? '#2c3e50' : '#fff'; c.font = `600 ${letra}px ${familiaLetra()}`
    c.fillText(nombre, x + h + 4, y + h / 2 + 0.5)
    if (extra) {
      c.font = `900 ${letra * 0.72}px ${familiaLetra()}`; c.fillStyle = soy ? r.aspecto.equipoSombra : 'rgba(255,255,255,.72)'
      c.fillText(extra, x + h + 4 + wNom + 7, y + h / 2 + 0.5)
    }
    c.restore()
  }
  cara(c, r, x, y, rad) {
    const im = this.imagen(r.avatar)
    c.save(); c.beginPath(); c.arc(x, y, rad, 0, TAU); c.clip()
    if (im) { if (!r.conectado) c.filter = 'grayscale(1)'; c.drawImage(im, x - rad, y - rad, rad * 2, rad * 2) }
    else { c.fillStyle = r.aspecto.equipo; c.fillRect(x - rad, y - rad, rad * 2, rad * 2) }
    c.restore()
  }
  calleLibre(c, q, enSalida, conBoton) {
    if (enSalida || q.alto < 14) return
    const x0 = max(10, this.w * 0.02), fin = q.x - 66 * q.esc - 6
    c.save(); c.translate(q.x, q.suelo); c.scale(q.esc, q.esc); this.tacos(c); c.restore()
    if (conBoton) return // ahí va el botón de poner un bot, que es de la página
    const h = lim(q.alto * 0.46, 18, 34), letra = round(lim(h * 0.42, 10, 14) * 2) / 2, y = q.y + (q.alto - h) / 2
    c.font = `500 ${letra}px ${familiaLetra()}`; const wT = this.ancho('Calle libre', 500, letra) + 24, x = fin - wT
    if (x < x0 - 4) return
    c.save(); c.globalAlpha = lim(q.alto / 30) * 0.9; c.setLineDash([5, 5]); c.lineWidth = 1.6; c.strokeStyle = 'rgba(255,255,255,.75)'
    pildora(c, x, y, wT, h); c.stroke(); c.setLineDash([])
    c.fillStyle = 'rgba(255,255,255,.92)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Calle libre', x + wT / 2, y + h / 2 + 0.5); c.restore()
  }

  // ── Fondo ──
  estadio(c, y, animo, flashes) {
    const { w, h, t } = this, real = y; if (y.fijo) y = { ...y, ...y.fijo }
    // Cielo, estrellas y mástiles no cambian: se guardan hasta que cambie el tamaño o el reparto.
    const clave = `${round(w)}|${round(h)}|${round(y.gradas)}|${this.dpr}|${this.escena}|${!!this.techo}`
    if (clave !== this.fondoClave) {
      this.fondoClave = clave
      const f = this.fondo; f.width = round((w + 48) * this.dpr); f.height = round((h + 48) * this.dpr)
      const q = f.getContext('2d'); q.setTransform(this.dpr, 0, 0, this.dpr, 24 * this.dpr, 24 * this.dpr)
      const cielo = q.createLinearGradient(0, 0, 0, max(1, y.gradas + 20)); cielo.addColorStop(0, C.cieloArriba); cielo.addColorStop(1, C.cieloAbajo)
      q.fillStyle = cielo; q.fillRect(-24, -24, w + 48, h + 48)
      const n = round(lim(w / 34, 14, 44))
      for (let i = 0; i < n; i++) { q.fillStyle = `rgba(${C.estrella},${0.3 + 0.45 * ruido(i * 11 + 4)})`; q.beginPath(); q.arc(ruido(i * 3 + 1) * w, ruido(i * 5 + 2) * y.gradas * 0.9, 0.6 + ruido(i * 7 + 3) * 0.9, 0, TAU); q.fill() }
      this.focos(q, w, h, y)
      q.fillStyle = C.grada; q.beginPath(); q.moveTo(-24, y.gradas + 10); q.quadraticCurveTo(w / 2, y.gradas - 8, w + 24, y.gradas + 10); q.lineTo(w + 24, y.vallas); q.lineTo(-24, y.vallas); q.fill()
    }
    c.drawImage(this.fondo, -24, -24 + (real.gradas - y.gradas), w + 48, h + 48); if (real.gradas > y.gradas) { c.fillStyle = C.cieloArriba; c.fillRect(-24, -24, w + 48, real.gradas - y.gradas + 1) }
    this.gente(c, y, animo, real); y = real
    this.flashes(c, y, flashes)
    this.vallas(c, y)
    c.fillStyle = C.cesped; c.fillRect(-24, y.cesped, w + 48, y.pista - y.cesped + 1)
    c.fillStyle = C.cespedRaya; c.fillRect(-24, mix(y.cesped, y.pista, 0.45), w + 48, (y.pista - y.cesped) * 0.55 + 1)
  }
  focos(q, w, h, y) {
    const yf = y.gradas * 0.62, pw = lim(w * 0.13, 44, 118), ph = lim(h * 0.04, 9, 22)
    for (const lado of this.escena === 'calienta' && w > 600 ? (this.techo && w < 1150 ? [0.2, 0.8] : [0.26, 0.74]) : [0.07, 0.93]) {
      const x = w * lado, izq = lado < 0.5, l = x - pw / 2, b = yf + ph / 2
      const haz = q.createLinearGradient(0, b, 0, h); haz.addColorStop(0, `rgba(${C.foco},.12)`); haz.addColorStop(1, `rgba(${C.foco},0)`)
      q.fillStyle = haz; q.beginPath(); q.moveTo(l, b); q.lineTo(l + pw, b); q.lineTo(w * (izq ? 0.78 : 0.95), h); q.lineTo(w * (izq ? 0.05 : 0.22), h); q.fill()
      q.fillStyle = C.mastil; q.fillRect(x - 1.6, b, 3.2, y.vallas - b)
      const R = pw * 1.2, halo = q.createRadialGradient(x, yf, 0, x, yf, R); halo.addColorStop(0, `rgba(${C.foco},.3)`); halo.addColorStop(1, `rgba(${C.foco},0)`)
      q.fillStyle = halo; q.beginPath(); q.arc(x, yf, R, 0, TAU); q.fill()
      q.fillStyle = C.panel; pildora(q, l, yf - ph / 2, pw, ph, 3); q.fill()
      q.fillStyle = `rgb(${C.foco})`
      for (let f = 0; f < 2; f++) for (let k = 0; k < 4; k++) { q.beginPath(); q.arc(l + (pw * (k + 0.5)) / 4, yf - ph / 2 + (ph * (f + 0.5)) / 2, ph * 0.2, 0, TAU); q.fill() }
    }
  }
  /** El público bota, se calla con el «listos» y estalla con el «¡ya!». Va a 15 imágenes por segundo: no hace falta más. */
  gente(c, y, animo, real = y) {
    const { w, t } = this, alto = y.vallas - y.gradas, frente = (t - this.ola) / 1.5 // la ola que pasa cuando llega alguien
    if (alto < 14) return
    const paso = this.quieto ? 0 : floor(t * 15), clave = `${paso}|${round(w)}|${round(alto)}|${round(animo * 5)}`
    const b = this.publico
    if (clave !== this.publicoEn) {
      this.publicoEn = clave
      const d = min(this.dpr, 1.5); b.width = round((w + 48) * d); b.height = round((alto + 6) * d)
      const q = b.getContext('2d'); q.setTransform(d, 0, 0, d, 24 * d, 0)
      const tt = paso / 15, P2 = PUBLICO.map(() => new Path2D())
      let fila = 0
      q.strokeStyle = C.gradaRaya; q.lineWidth = 1; q.beginPath()
      for (let yy = 12; yy < alto - 3; yy += 9, fila++) {
        for (let x = -10 + (fila % 2 ? 5 : 0); x < w + 10; x += 10) {
          const s = fila * 131 + round(x / 10), bota = max(0, sin(TAU * (1.8 * tt + ruido(s))))
          const d = frente > -0.1 && frente < 1.1 ? (x / w - frente) * 7 : 9, px = x + (ruido(s + 3) - 0.5) * 3, py = yy - 1.6 * bota * animo - 5.5 * Math.exp(-d * d), p = P2[floor(ruido(s + 7) * 5) % 5]
          p.moveTo(px, py); p.lineTo(px + 0.01, py)
        }
        q.moveTo(-24, yy + 3.6); q.lineTo(w + 24, yy + 3.6)
      }
      q.stroke(); q.lineCap = 'round'; q.lineWidth = 6.2; q.globalAlpha = 0.72
      P2.forEach((p, i) => { q.strokeStyle = PUBLICO[i]; q.stroke(p) })
    }
    c.drawImage(b, -24, real.gradas, w + 48, real.vallas - real.gradas + 6)
  }
  flashes(c, y, n) {
    if (this.quieto) return
    const { w, t } = this
    for (let i = 0; i < n; i++) {
      const per = 0.42 + ruido(i * 5 + 1) * 0.3, tt = t + ruido(i * 9 + 2) * per, vez = floor(tt / per), loc = tt - vez * per
      if (loc > 0.1) continue
      const s = i * 977 + vez * 31, x = ruido(s) * w, yy = y.gradas + 12 + ruido(s + 1) * (y.vallas - y.gradas - 18), a = 1 - loc / 0.1, r = 5 * a
      c.fillStyle = `rgba(255,255,255,${a})`; c.beginPath()
      c.moveTo(x - r, yy); c.lineTo(x, yy - r * 0.3); c.lineTo(x + r, yy); c.lineTo(x, yy + r * 0.3); c.closePath()
      c.moveTo(x, yy - r); c.lineTo(x + r * 0.3, yy); c.lineTo(x, yy + r); c.lineTo(x - r * 0.3, yy); c.closePath(); c.fill()
    }
  }
  vallas(c, y) {
    const { w, t } = this, alto = y.cesped - y.vallas
    c.fillStyle = C.valla; c.fillRect(-24, y.vallas, w + 48, alto)
    const ancho = lim(w / 2.2, 130, 300), des = this.quieto ? 0 : (t * 22) % (ancho * 2)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${lim(alto * 0.52, 7, 16)}px ${familiaLetra()}`
    if ('letterSpacing' in c) c.letterSpacing = '2px'
    for (let i = -1; i * ancho - des < w + 24; i++) {
      const x = i * ancho - des, par = (i + 100) % 2 === 0
      c.fillStyle = par ? 'rgba(139,168,136,.42)' : 'rgba(232,165,152,.42)'; c.fillRect(x + 2, y.vallas + 2, ancho - 4, alto - 4)
      c.fillStyle = 'rgba(255,255,255,.9)'; c.fillText(par ? 'MIRDAILY' : 'VERSUS', x + ancho / 2, y.vallas + alto / 2 + 0.5)
    }
    if ('letterSpacing' in c) c.letterSpacing = '0px'
  }
  calles(c, g) {
    const { w, h } = this, n = g.calles.length, mio = this.corredores.find((r) => r.id === this.yo && !r.yendose), mia = mio ? round(mio.pos ?? this.corredores.indexOf(mio)) : -1
    const rgb = (a, b, f) => `rgb(${a.map((v, i) => round(mix(v, b[i], f))).join(',')})`
    g.calles.forEach((q, i) => {
      const col = C.tartanLejos.map((v, j) => mix(v, C.tartanCerca[j], q.fondo))
      c.fillStyle = i === mia ? rgb(col, C.miCalle, 0.5) : rgb(col, col, 0)
      c.fillRect(-24, q.y, w + 48, q.alto + (i === n - 1 ? 26 : 1))
    })
    this.rotulo(c, g)
    for (let i = 0; i <= n; i++) {
      const y = i < n ? g.calles[i].y : h - 1
      if (i < n && g.calles[i].alto < 2) continue
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1 + (1.4 * i) / max(1, n); c.beginPath(); c.moveTo(-24, y); c.lineTo(w + 24, y); c.stroke()
    }
    if (this.mirada != null && g.calles[this.mirada]) { const q = g.calles[this.mirada]; c.fillStyle = 'rgba(255,255,255,.13)'; c.fillRect(-24, q.y, w + 48, q.alto) }
    g.calles.forEach((q, i) => {
      c.strokeStyle = '#fff'; c.lineWidth = 2.2 + 1.8 * q.fondo; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.x, q.y + q.alto); c.stroke()
      // Número de calle, pintado en el suelo
      if (q.alto > 22) {
        c.save(); c.globalAlpha = 0.55; c.translate(q.x + 22 + q.alto * 0.18 + (i < n - 1 ? q.paso * 0.9 : 0), q.y + q.alto * 0.52); const e = min(q.alto * 0.62, 46) / 46; c.scale(1.25 * e, 0.72 * e)
        c.font = `900 46px ${familiaLetra()}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(i + 1, 0, 0); c.restore()
      }
    })
  }
  estallido(c, x, y, f, w) {
    if (f >= 1) return
    const r = min(w, 760) * (0.18 + 0.32 * (1 - (1 - f) ** 2))
    c.fillStyle = `rgba(${C.calidoRgb},${0.35 * (1 - f)})`
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12 + f * 0.6; c.beginPath()
      c.moveTo(x + cos(a - 0.08) * r * 0.35, y + sin(a - 0.08) * r * 0.35); c.lineTo(x + cos(a) * r, y + sin(a) * r); c.lineTo(x + cos(a + 0.08) * r * 0.35, y + sin(a + 0.08) * r * 0.35); c.fill()
    }
    c.strokeStyle = `rgba(${C.calidoRgb},${0.6 * (1 - f)})`; c.lineWidth = 4 * (1 - f); c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke()
  }
  voz(c, ts) {
    const { w, h } = this
    const [txt, desde] = ts >= G.ya ? ['¡YA!', G.ya] : ts >= G.listos ? ['LISTOS', G.listos] : ts >= G.preparados ? ['PREPARADOS', G.preparados] : ['', 0]
    const y = h * 0.135
    if (txt) {
      const e = this.quieto ? 1 : 0.55 + 0.45 * elastico(av(ts, desde, 0.5)), base = min(w * 0.13, h * 0.13, 92) * (txt === '¡YA!' ? 1.35 : 1)
      c.save(); c.globalAlpha = av(ts, desde, 0.08); c.translate(w / 2, y); c.scale(e, e)
      c.font = `900 ${base}px ${familiaLetra()}`; c.textAlign = 'center'; c.textBaseline = 'middle'
      c.fillStyle = 'rgba(12,18,26,.5)'; c.fillText(txt, 0, 5); c.fillStyle = txt === '¡YA!' ? C.calido : '#fff'; c.fillText(txt, 0, 0); c.restore()
    }
    c.save(); c.globalAlpha = 0.9 * suave(av(ts, 0.35, 0.3)); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = `500 ${lim(w * 0.018, 13, 18)}px ${familiaLetra()}`; c.fillText(this.regla || '', w / 2, h * 0.245); c.restore()
  }

  /** Fuegos artificiales desde `gana`. Los pide el ascensor. */
  fuegos(c, ts, gana) {
    const ini = gana + 0.02, { w, h } = this
    if (ts < ini || this.quieto) return
    const tandas = [0, 1, 2].map((i) => [ini + i * 0.14, i]), n = floor((ts - ini) / 0.8)
    if (ts < 14) for (let k = max(1, n - 2); k <= n; k++) tandas.push([ini + k * 0.8, 10 + k])
    for (const [mom, s] of tandas) {
      const ed = ts - mom
      if (ed < 0 || ed > 1.3) continue
      const cx = (0.14 + 0.72 * ruido(s * 7 + 1)) * w, cy = (0.07 + 0.16 * ruido(s * 11 + 2)) * h, vida = lim(1 - ed / 1.3)
      const r = (0.1 + 0.07 * ruido(s * 5 + 3)) * min(w, h * 1.4) * (1 - (1 - lim(ed / 0.7)) ** 3), cae = 16 * ed * ed, col = FUEGOS[s % FUEGOS.length]
      if (ed < 0.14) { c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(cx, cy, 11 * (1 - ed / 0.14), 0, TAU); c.fill() }
      for (let i = 0; i < 16; i++) {
        const an = (i * TAU) / 16 + ruido(s * 13 + i) * 0.25, px = cx + cos(an) * r, py = cy + sin(an) * r + cae
        c.globalAlpha = 0.55 * vida; linea(c, [cx + cos(an) * r * 0.72, cy + sin(an) * r * 0.72 + cae * 0.8], [px, py], col, 1.6)
        c.globalAlpha = vida; c.fillStyle = col; c.beginPath(); c.arc(px, py, 2.4 * (0.4 + 0.6 * vida), 0, TAU); c.fill()
      }
      c.globalAlpha = 1
    }
  }
}
