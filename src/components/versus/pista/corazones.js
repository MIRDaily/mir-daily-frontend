/* ════════════════════════════════════════════════════════════════════════
   Los corazones que se pierden en Guardia.

   Un lienzo por encima de la página. Cada vida perdida se hincha en su calle, tiembla y
   sale disparada: vuela, rebota en los bordes, se parte y las dos mitades siguen a lo suyo.
   La tuya viene hacia ti, se estampa contra el cristal y lo raja.
   Si fallan todos y no cae nadie, no se rompen: se abren, se cierran y vuelven a su hueco (esto
   último está solo en la web).

   Píxeles de pantalla y segundos. Solo existe mientras haya algo volando.

   El prototipo está en LAB/versus/corazones.js. Los tipos, en corazones.d.ts.
═══════════════════════════════════════════════════════════════════════════ */
import { lim, suave, mix, elastico, TAU } from './medico.js'

const { sin, cos, PI, max, min, hypot, atan2 } = Math
const ROJO = '#D4493B', LUZ = '#F0806F', SOMBRA = '#A8362B', INK = '#2c3e50', G = 2100
const azar = (a, b) => a + Math.random() * (b - a)

// Medio corazón (unidades: 1 = radio). La rotura en zigzag es la misma en las dos mitades.
const mitad = (l) => {
  const p = new Path2D(), x = (v) => v * l
  p.moveTo(0, -0.36); p.bezierCurveTo(x(0.42), -1.12, x(1.5), -0.92, x(1.24), 0.02); p.bezierCurveTo(x(1.04), 0.56, x(0.42), 0.76, 0, 1.12)
  p.lineTo(-0.2, 0.62); p.lineTo(0.16, 0.3); p.lineTo(-0.16, -0.02); p.closePath()
  return p
}
const corazonEntero = () => {
  const p = new Path2D()
  p.moveTo(0, -0.36); p.bezierCurveTo(0.42, -1.12, 1.5, -0.92, 1.24, 0.02); p.bezierCurveTo(1.04, 0.56, 0.42, 0.76, 0, 1.12)
  p.bezierCurveTo(-0.42, 0.76, -1.04, 0.56, -1.24, 0.02); p.bezierCurveTo(-1.5, -0.92, -0.42, -1.12, 0, -0.36); p.closePath()
  return p
}
// Cuándo pasa cada cosa en el corazón que se salva, contado desde que se estampa: se abre, se cierra, la tirita y se va.
const ABRE = 0.42, CIERRA = 0.84, TIRITA = 0.98, SALE = 1.68, VUELVE = 0.42
const GRIETA = [[0, -0.36], [-0.16, -0.02], [0.16, 0.3], [-0.2, 0.62], [0, 1.12]]
// Lo separadas que están las dos mitades, de 0 a 1.
const hueco = (g) => (g < ABRE || g >= CIERRA ? 0 : suave(lim((g - ABRE) / 0.16)) * (1 - lim((g - CIERRA + 0.13) / 0.13) ** 2))
// Se hacen al montar el primer lienzo: en el servidor no hay Path2D.
let DER = null, IZQ = null, ENTERO = null

export class Corazones {
  constructor(lienzo) {
    this.l = lienzo; this.c = lienzo.getContext('2d'); this.cosas = []
    ENTERO ??= corazonEntero(); DER ??= mitad(1); IZQ ??= mitad(-1)
  }
  get vivo() { return this.cosas.length > 0 }
  limpia() { this.cosas = []; this.l.hidden = true }
  mide() {
    // Lo que mide el lienzo, no la ventana: con el hueco de la barra reservado, son 15 px menos.
    const d = min(devicePixelRatio || 1, 1.5), w = this.l.clientWidth || document.documentElement.clientWidth, h = this.l.clientHeight || innerHeight
    if (this.w !== w || this.h !== h || this.d !== d) { this.w = w; this.h = h; this.d = d; this.l.width = w * d; this.l.height = h * d }
  }

  /** Un corazón que sale de (x, y). `mio`: se estampa contra el cristal y avisa con `alGolpe`. */
  lanza({ x, y, r = 9, espera = 0, mio = false, alGolpe, sitio, alVolver }) {
    this.l.hidden = false; this.mide()
    const izq = x > this.w * 0.5 ? -1 : 1
    this.cosas.push({ tipo: mio ? 'mio' : sitio ? 'susto' : 'entero', x, y, x0: x, y0: y, r, t: -espera, rot: 0, vr: azar(5, 11) * izq, vx: azar(330, 640) * izq * min(1, this.w / 1100), vy: -azar(760, 1020) * min(1, this.h / 760), rebotes: 0, alGolpe, sitio, alVolver, estela: 0 })
  }
  rompe(o, fuerza = 1) {
    const v = 240 * fuerza + 30
    for (const l of [-1, 1]) this.cosas.push({ tipo: 'medio', l, x: o.x, y: o.y, r: o.r, rot: o.rot, vr: l * azar(5, 10), vx: l * azar(0.8, 1.35) * v + (o.vx || 0) * 0.25, vy: -azar(1.2, 1.9) * v, t: 0, rebotes: 0 })
    const n = fuerza > 1.5 ? 18 : 7
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + azar(-0.2, 0.2), q = azar(0.7, 1.5) * v * 1.5; this.cosas.push({ tipo: i % 3 ? 'gota' : 'mini', x: o.x, y: o.y, r: o.r * azar(0.13, 0.26) + 1.5, rot: a, vr: azar(-9, 9), vx: cos(a) * q, vy: sin(a) * q - v * 0.8, t: 0, vida: azar(0.6, 1.1) }) }
    this.cosas.push({ tipo: 'onda', x: o.x, y: o.y, r: o.r, t: 0 })
  }

  paso(dt) {
    if (!this.vivo) return
    const nacen = this.cosas; this.cosas = []
    for (const o of nacen) { o.t += dt; if (this.mueve(o, dt)) this.cosas.push(o) }
    this.pinta()
    if (!this.vivo) this.l.hidden = true
  }
  mueve(o, dt) {
    const { w, h } = this
    if (o.t < 0) return true
    if (o.tipo === 'mio') {
      const vuelo = lim((o.t - 0.24) / 0.46)
      if (o.t >= 0.7 && !o.dado) { o.dado = true; o.rajas = Array.from({ length: 11 }, (_, i) => ({ a: (i / 11) * TAU + azar(-0.18, 0.18), l: azar(1.6, 3.1), q: [azar(-0.2, 0.2), azar(-0.25, 0.25), azar(-0.2, 0.2)] })); o.alGolpe?.() }
      const e = vuelo * vuelo * (1.6 - 0.6 * vuelo), R = min(w, h) * 0.115
      o.x = mix(o.x0, w / 2, e) + 60 * sin(PI * vuelo) * (o.x0 > w / 2 ? 1 : -1); o.y = mix(o.y0, h * 0.4, e) - 90 * sin(PI * vuelo); o.r = mix(o.r0 ||= o.r, R, e ** 1.5); o.rot = (1 - e) * 6.2 * (vuelo > 0 ? 1 : 0)
      if (o.sitio && o.t > 0.7) return this.cura(o, o.t - 0.7)
      if (o.t > 1.28) { this.rompe({ x: o.x, y: o.y, r: o.r, rot: 0 }, 2.1); this.cosas.push({ tipo: 'rajas', x: o.x, y: o.y, r: o.r, rajas: o.rajas, t: 0 }); return false }
      return true
    }
    if (o.tipo === 'susto') {
      const s = o.sitio(); if (s) { o.x = s.x; o.y = s.y; o.r = s.r }
      if (o.t >= CIERRA && !o.unido) { o.unido = true; this.cosas.push({ tipo: 'onda', x: o.x, y: o.y, r: o.r, t: 0 }) }
      if (o.t < CIERRA + 0.42) return true
      o.alVolver?.(); return false
    }
    if (o.tipo === 'entero') {
      if (o.t < 0.22) return true // se hincha en su sitio
      this.vuela(o, dt)
      if (o.x < o.r || o.x > w - o.r) { o.x = lim(o.x, o.r, w - o.r); o.vx *= -0.7; o.toca = 1 }
      if (o.y > h - o.r - 4 && o.vy > 0) { o.y = h - o.r - 4; this.rompe(o, 1.15); return false }
      // Crece un poco según vuela, como si se acercara
      o.r = min(o.r + dt * 20, 26)
      return o.t < 4
    }
    if (o.tipo === 'medio') {
      this.vuela(o, dt)
      if (o.y > h - o.r * 0.7 && o.vy > 0 && o.rebotes < 2) { o.y = h - o.r * 0.7; o.vy *= -0.42; o.vx *= 0.75; o.vr *= -0.6; o.rebotes++ }
      return o.y < h + o.r * 3 && o.t < 3.4
    }
    if (o.tipo === 'gota' || o.tipo === 'mini') { this.vuela(o, dt); return o.t < o.vida }
    if (o.tipo === 'rajas') return o.t < 0.5
    return o.t < 0.4 // onda
  }
  /** El tuyo, cuando no cae nadie: ya está en el cristal. Se cierra, le ponen una tirita y vuelve a su hueco. */
  cura(o, g) {
    if (g >= CIERRA && !o.unido) { o.unido = true; this.cosas.push({ tipo: 'onda', x: o.x, y: o.y, r: o.r, t: 0 }) }
    if (g < SALE) return true
    const s = o.sitio() || { x: o.x0, y: o.y0, r: o.r0 }, f = lim((g - SALE) / VUELVE), e = f * f * (3 - 2 * f)
    o.x = mix(o.x, s.x, e); o.y = mix(o.y, s.y, e) - 70 * sin(PI * f); o.r = mix(o.r, s.r, e ** 0.7); o.rot = 0
    if (f < 1) return true
    this.cosas.push({ tipo: 'onda', x: s.x, y: s.y, r: s.r, t: 0 }); o.alVolver?.(); return false
  }
  vuela(o, dt) { o.vy += G * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.vr * dt }

  corazon(x, y, r, rot, sx = 1, sy = 1, dir = 0) {
    const c = this.c
    c.save(); c.translate(x, y); c.rotate(dir); c.scale(sx, sy); c.rotate(rot - dir); c.scale(r, r)
    c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = max(0.2, 2.2 / r); c.stroke(ENTERO); c.fillStyle = SOMBRA; c.fill(ENTERO); c.save(); c.clip(ENTERO); c.translate(0.1, -0.14); c.fillStyle = ROJO; c.fill(ENTERO); c.restore()
    c.fillStyle = LUZ; c.beginPath(); c.ellipse(-0.58, -0.36, 0.26, 0.16, -0.7, 0, TAU); c.fill(); c.restore()
  }
  medio(l, x, y, r, rot) {
    const c = this.c, P = l > 0 ? DER : IZQ
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(r, r); c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = max(0.14, 2.2 / r); c.stroke(P); c.fillStyle = SOMBRA; c.fill(P); c.save(); c.clip(P); c.translate(0.1, -0.14); c.fillStyle = ROJO; c.fill(P); c.restore(); if (l < 0) { c.fillStyle = LUZ; c.beginPath(); c.ellipse(-0.58, -0.36, 0.26, 0.16, -0.7, 0, TAU); c.fill() } c.restore()
  }
  /** La raja de arriba abajo, hasta `n` (0 a 1). */
  grieta(x, y, r, n) {
    const c = this.c, z = GRIETA; n = lim(n) * 4; if (!n) return
    c.save(); c.translate(x, y); c.scale(r, r); c.strokeStyle = INK; c.lineWidth = 0.07; c.lineJoin = 'round'; c.beginPath(); c.moveTo(...z[0])
    for (let i = 1; i <= 4; i++) { const k = lim(n - i + 1); if (k > 0) c.lineTo(mix(z[i - 1][0], z[i][0], k), mix(z[i - 1][1], z[i][1], k)) } c.stroke(); c.restore()
  }
  /** Una tirita cruzada sobre la raja. `q`: de 0 (llega) a 1 (pegada). */
  tirita(x, y, r, q) {
    const c = this.c, s = mix(2.1, 1, q * q); if (q <= 0) return
    c.save(); c.globalAlpha = lim(q * 3); c.translate(x, y + r * 0.2 - r * 0.7 * (1 - q)); c.rotate(-0.42 - 0.5 * (1 - q)); c.scale(r * s, r * s); c.lineWidth = 0.075; c.strokeStyle = INK; c.lineJoin = 'round'
    c.beginPath(); c.roundRect(-0.72, -0.21, 1.44, 0.42, 0.21); c.stroke(); c.fillStyle = '#F3D3AE'; c.fill()
    c.beginPath(); c.roundRect(-0.25, -0.21, 0.5, 0.42, 0.04); c.fillStyle = '#FBEBD5'; c.fill(); c.lineWidth = 0.035; c.strokeStyle = 'rgba(44,62,80,.45)'; c.stroke()
    c.fillStyle = 'rgba(44,62,80,.38)'; for (const a of [-0.56, -0.4, 0.4, 0.56]) for (const b of [-0.07, 0.07]) { c.beginPath(); c.arc(a, b, 0.026, 0, TAU); c.fill() }
    c.restore()
  }
  /** Un corazón que se abre por la raja y se vuelve a cerrar. `g`: segundos desde que se agrieta. */
  curado(x, y, r, g, a = 1) {
    const h = hueco(g), tem = g > 0.28 && g < CIERRA ? sin(g * 150) * r * 0.035 : 0
    if (h > 0.001) { for (const l of [-1, 1]) this.medio(l, x + tem + l * h * r * 0.3, y + h * r * 0.05, r, l * h * 0.24); return }
    // Al cerrarse da un achuchón, y luego late.
    const j = g >= CIERRA ? 0.3 * (1 - elastico(lim((g - CIERRA) / 0.5))) : 0, late = g > TIRITA + 0.22 ? 0.07 * max(0, sin((g - TIRITA - 0.22) * 11)) : 0
    this.corazon(x + tem, y, r * (1 + late), 0, a - j, 2 - a + j); this.grieta(x + tem, y, r * (1 + late), g < CIERRA ? (g - 0.16) / 0.24 : 1)
  }
  rajas(o, f, alfa) {
    const c = this.c; c.save(); c.translate(o.x, o.y); c.lineJoin = 'round'; c.lineCap = 'round'
    for (const [ancho, col] of [[5, `rgba(255,255,255,${0.9 * alfa})`], [1.8, `rgba(44,62,80,${0.55 * alfa})`]]) {
      c.strokeStyle = col; c.lineWidth = ancho
      for (const q of o.rajas) { c.beginPath(); c.moveTo(cos(q.a) * o.r * 0.7, sin(q.a) * o.r * 0.7); for (let i = 1; i <= 3; i++) { const a = q.a + q.q[i - 1], l = o.r * (0.7 + (q.l - 0.7) * (i / 3) * f); c.lineTo(cos(a) * l, sin(a) * l) } c.stroke() }
    }
    c.restore()
  }
  pinta() {
    const { c, w, h, d } = this
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h)
    for (const o of this.cosas) {
      if (o.t < 0) continue
      if (o.tipo === 'entero') {
        if (o.t < 0.22) { const q = o.t / 0.22; this.corazon(o.x + sin(o.t * 130) * 1.8 * q, o.y, o.r * (1 + 1.1 * suave(q)), 0); continue }
        // Estela y estirón en la dirección en la que va
        const v = hypot(o.vx, o.vy), dir = atan2(o.vy, o.vx), s = min(0.2, v / 6000), r = o.r * mix(2.1, 1.5, lim((o.t - 0.22) * 3))
        for (let i = 1; i < 4; i++) { c.globalAlpha = 0.16 * (4 - i); c.fillStyle = LUZ; c.beginPath(); c.arc(o.x - (o.vx / v) * r * i * 0.75, o.y - (o.vy / v) * r * i * 0.75, r * (0.75 - i * 0.15), 0, TAU); c.fill() } c.globalAlpha = 1
        this.corazon(o.x, o.y, r, o.rot, 1 + s, 1 - s * 0.6, dir)
      } else if (o.tipo === 'susto') {
        const sube = suave(lim(o.t / 0.22)) * (1 - suave(lim((o.t - CIERRA - 0.18) / 0.24)))
        this.curado(o.x + (o.t < 0.22 ? sin(o.t * 130) * 1.8 : 0), o.y, o.r * (1 + 1.1 * sube), o.t)
      } else if (o.tipo === 'mio') {
        if (o.t < 0.24) { const q = o.t / 0.24; this.corazon(o.x0 + sin(o.t * 130) * 2 * q, o.y0, (o.r0 || o.r) * (1 + 1.2 * suave(q)), 0); continue }
        if (!o.dado) { this.corazon(o.x, o.y, o.r, o.rot); continue }
        if (o.sitio) {
          const g = o.t - 0.7, a = 1 + 0.32 * (1 - elastico(lim(g / 0.5))), fuera = 1 - lim((g - CIERRA) / 0.25)
          if (fuera > 0) this.rajas(o, 1 - (1 - lim(g / 0.12)) ** 3, fuera)
          this.curado(o.x, o.y, o.r, g, g < ABRE ? a : 1); this.tirita(o.x, o.y, o.r, lim((g - TIRITA) / 0.16)); continue
        }
        const g = o.t - 0.7, a = 1 + 0.32 * (1 - elastico(lim(g / 0.5))); this.rajas(o, 1 - (1 - lim(g / 0.12)) ** 3, 1)
        const tem = g > 0.34 ? sin(g * 150) * 5 * lim((g - 0.34) / 0.2) : 0; this.corazon(o.x + tem, o.y, o.r, 0, a, 2 - a)
        if (g > 0.2) { this.grieta(o.x + tem, o.y, o.r, (g - 0.2) / 0.3) }
      } else if (o.tipo === 'medio') {
        this.medio(o.l, o.x, o.y, o.r, o.rot)
      } else if (o.tipo === 'mini') { c.globalAlpha = lim((o.vida - o.t) * 4); this.corazon(o.x, o.y, o.r, o.rot); c.globalAlpha = 1 }
      else if (o.tipo === 'gota') { c.globalAlpha = lim((o.vida - o.t) * 4); c.fillStyle = ROJO; c.beginPath(); c.arc(o.x, o.y, o.r * 0.6, 0, TAU); c.fill(); c.globalAlpha = 1 }
      else if (o.tipo === 'rajas') this.rajas(o, 1, 1 - o.t / 0.5)
      else { const f = o.t / 0.4; c.strokeStyle = `rgba(255,255,255,${0.9 * (1 - f)})`; c.lineWidth = 9 * (1 - f); c.beginPath(); c.arc(o.x, o.y, o.r * (0.8 + 2.2 * f), 0, TAU); c.stroke() }
    }
  }
}
