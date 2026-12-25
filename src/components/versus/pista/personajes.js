/* ════════════════════════════════════════════════════════════════════════
   Lo que hace cada uno mientras espera, y quiénes son los bots.

   GESTOS  calentamiento y saludos. Cada gesto es una postura en función de sus
           segundos; las manos y los pies se dan y el resto (codos, rodillas) sale
           por cinemática inversa, así que tocan de verdad lo que dicen tocar.
             pose(s, k, t)  postura · sube(s) altura del salto · espalda: se gira
             prop(c, p, s, e, a, t)  lo que lleva en la mano (e: 0…1, cuánto ha entrado)

   TRAJES  los siete bots del servidor (mir-daily-backend, src/game/bots.js), vestidos de
           quien son. El color de la calle va en la banda, la pajarita, el cinto… y en el
           pantalón. Cada uno tiene su gesto propio:
             Galeno se toma el pulso · Cajal saca bíceps, como en su foto · Fleming
             estornuda · Curie alza el matraz · Hipócrates jura · Avicena lee ·
             Vesalio mira una calavera, como el esqueleto de su Fabrica

   Medidas del médico: pies en y = 0, 100 de alto, mira a la derecha y está en x ≈ −32.

   El prototipo está en LAB/versus/personajes.js. Se carga solo con importarlo (estadio.js).
═══════════════════════════════════════════════════════════════════════════ */
import { TRAJES, GESTOS, lim, av, suave, mix, TAU, P, mezcla, capsula, circulo, dosTonos, linea, oscurece, corazon, elastico } from './medico.js'

const { sin, cos, abs, max, min, PI } = Math
const LUZ = [1.2, -1.2]
const vaiven = (s, v) => 0.5 - 0.5 * cos(TAU * v * s)

// ══ Gestos de todos ════════════════════════════════════════════════════
Object.assign(GESTOS, {
  trote: {
    dur: 2.6,
    pose(s) {
      const a = sin(TAU * 2.1 * s), b = abs(cos(TAU * 2.1 * s)), u = max(0, a), v = max(0, -a)
      return P([-32, -45.5 - 2.5 * b], 0.1, 0, [-26 + 3 * u, -15 * u], [-36 + 3 * v, -15 * v], [-15 - 7 * a, -61 - 6 * a], [-17 + 7 * a, -61 + 6 * a])
    },
  },
  puntas: {
    dur: 3.2,
    pose(s) { const b = vaiven(s, 1.05); return P([-40, -46], 1.72 + 0.13 * b, 0.4, [-27, 0], [-36, 0], [-17, -13 + 9 * b], [-21, -13 + 9 * b]) },
  },
  cuadriceps: {
    dur: 3.1,
    pose(s) { const b = sin(TAU * 0.9 * s); return P([-31 + 0.6 * b, -47], 0.02 + 0.02 * b, 0, [-30, 0], [-48, -40], [-6, -71 + 2.5 * b], [-47, -43]) },
  },
  zancada: {
    dur: 3.2,
    pose(s) { const b = vaiven(s, 0.95); return P([-37, -33.5 + 4 * b], 0.16, 0, [-12, 0], [-66, -1], [-17, -31 + 2 * b], [-20, -31 + 2 * b]) },
  },
  molino: {
    dur: 2.7,
    pose(s) { const w = TAU * 1.05 * s; return P([-32, -47], 0.04, 0, [-26, 0], [-38, 0], [-30.5 + 35 * sin(w), -77 - 35 * cos(w)], [-30.5 - 35 * sin(w), -77 + 35 * cos(w)]) },
  },
  cuello: {
    dur: 2.7,
    pose(s) { return P([-32, -47], 0.05, 0.4 * sin(TAU * 0.55 * s), [-26, 0], [-38, 0], [-25, -51], [-37, -51]) },
  },
  reloj: {
    dur: 2.8,
    pose(s) { return P([-32, -47], 0.08, 0.42, [-25, -2.6 * max(0, sin(TAU * 2.2 * s))], [-37, 0], [-25, -49], [-10, -65]) },
    prop(c, p, s, e) { if (e < 0.5) return; c.fillStyle = '#2c3e50'; c.beginPath(); c.ellipse(p.ml[0] - 4.4, p.ml[1] - 0.8, 1.6, 4.2, 0.2, 0, TAU); c.fill(); c.fillStyle = '#FFD27A'; c.beginPath(); c.arc(p.ml[0] - 4.2, p.ml[1] - 3.6, 1.7, 0, TAU); c.fill() },
  },
  salto: {
    dur: 1.45,
    sube(s) { const f = (s % 0.66) / 0.66; return s < 1.32 ? 78 * f * (1 - f) : 0 },
    pose(s) {
      const f = s < 1.32 ? sin(PI * ((s % 0.66) / 0.66)) : 0
      return mezcla(P([-34, -38], 0.3, 0.05, [-27, 0], [-37, 0], [-32, -40], [-44, -42]), P([-32, -47], 0, -0.16, [-28, 0], [-37, -1], [-19, -111], [-30, -112], 1), suave(f))
    },
  },
  saluda: { dur: 1.7, pose: (s) => P([-32, -47], 0.03, -0.08, [-27, 0], [-37, 0], [-13 + 7 * sin(TAU * 2.5 * s), -105], [-35, -48], 1) },
  saludaAtras: { dur: 2.1, espalda: true, pose: (s) => P([-32, -47], 0.03, -0.08, [-27, 0], [-37, 0], [-13 + 7 * sin(TAU * 2.5 * s), -105], [-35, -48], 1) },
  listo: { dur: 0.9, pose: () => P([-32, -46], 0.1, 0.12, [-26, 0], [-38, 0], [-17, -92], [-35, -48]) },

  // ══ Los de cada bot ══════════════════════════════════════════════════
  pulso: {
    dur: 3.6,
    pose: () => P([-32, -47], 0.05, 0.4, [-27, 0], [-37, 0], [-15.5, -64], [-8, -62]),
    prop(c, p, s, e, a) {
      const f = (s % 0.82) / 0.82, x = p.ml[0] + 5, y = p.ml[1] - 20
      c.globalAlpha = e; c.strokeStyle = `rgba(255,255,255,${0.75 * (1 - f)})`; c.lineWidth = 1.4; c.beginPath(); c.arc(x, y, 7 + 10 * f, 0, TAU); c.stroke()
      corazon(c, x, y, 6.6 * (1 + 0.32 * Math.exp(-f * 9)), '#fff'); corazon(c, x, y, 5 * (1 + 0.32 * Math.exp(-f * 9)), a.equipo); c.globalAlpha = 1
    },
  },
  biceps: {
    dur: 3.3,
    pose: (s) => P([-32, -47], -0.04, 0.12, [-24, 0], [-40, 0], [-17, -94 + 1.2 * vaiven(s, 1.2)], [-39, -52]),
    prop(c, p, s, e, a, t) {
      // El bulto del brazo, que se hincha, y las rayitas de esfuerzo
      const b = e * (0.72 + 0.28 * vaiven(s, 1.2)), x = -20, y = -79.5
      dosTonos(c, circulo(x, y, 6.8 * b), a.piel, a.pielSombra, [0.8, -1])
      const f = (s % 0.83) / 0.83
      for (let i = 0; i < 3; i++) { const an = -0.95 + i * 0.5; linea(c, [x + 7 + cos(an) * (6 + 5 * f), y - 1 + sin(an) * (6 + 5 * f)], [x + 7 + cos(an) * (9 + 9 * f), y - 1 + sin(an) * (9 + 9 * f)], `rgba(255,255,255,${0.9 * e * (1 - f)})`, 1.7) }
    },
  },
  estornudo: {
    dur: 3,
    pose(s) {
      const coge = P([-33, -47], -0.16, -0.5, [-27, 0], [-37, 0], [-18, -84], [-37, -50], 1), suelta = P([-37, -44], 0.72, 0.42, [-26, 0], [-38, 0], [-13, -60], [-44, -56], 1), limpia = P([-32, -47], 0.05, 0.16, [-27, 0], [-37, 0], [-19.5, -86], [-35, -48])
      if (s < 1.15) return mezcla(limpia, coge, suave(lim(s / 0.8)))
      return s < 1.7 ? mezcla(coge, suelta, lim((s - 1.15) / 0.09)) : mezcla(suelta, limpia, suave(lim((s - 1.7) / 0.35)))
    },
    prop(c, p, s) {
      const d = s - 1.2; if (d < 0 || d > 0.95) return
      for (let i = 0; i < 13; i++) { const v = 34 + ((i * 37) % 50), an = -0.32 + ((i * 53) % 40) / 62, x = 6 + v * d * cos(an) * 1.5, y = -60 + v * d * sin(an) + 26 * d * d; c.fillStyle = `rgba(255,255,255,${0.85 * (1 - d / 0.95)})`; c.beginPath(); c.arc(x, y, 1 + ((i * 7) % 5) * 0.32, 0, TAU); c.fill() }
    },
  },
  matraz: { dur: 3.6, pose: (s) => P([-32, -47], -0.02, -0.16, [-27, 0], [-37, 0], [-9 + 1.5 * sin(TAU * 1.3 * s), -87], [-36, -50]) },
  juramento: { dur: 3.4, pose: (s) => P([-32, -47], -0.02, -0.12, [-27, 0], [-37, 0], [-19, -112], [-13, -57], sin(TAU * 2.1 * s) > 0.1 ? 0.9 : 0) },
  libro: {
    dur: 4,
    pose: (s) => P([-32, -47], 0.05, 0.42 + 0.05 * sin(TAU * 0.6 * s), [-27, 0], [-37, 0], [-11, -61], [-9, -61]),
    prop(c, p, s, e, a) {
      const x = p.mc[0] + 3, y = p.mc[1] - 3
      c.save(); c.translate(x, y); c.rotate(-0.12); c.scale(e, e)
      for (const l of [-1, 1]) { c.fillStyle = a.equipo; c.beginPath(); c.moveTo(0, 2); c.lineTo(l * 13, -4.5); c.lineTo(l * 13, 0.5); c.lineTo(0, 7); c.fill(); c.fillStyle = l < 0 ? '#FBF6EC' : '#EDE4D2'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 5, -6, l * 12, -6.5); c.lineTo(l * 12, -1.5); c.quadraticCurveTo(l * 5, -1, 0, 5); c.fill() }
      const h = (s - 1.5) / 0.5; if (h > 0 && h < 1) { const g = cos(PI * h); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(g * 5, -6 - 7 * sin(PI * h), g * 12, -6.5 - 6 * sin(PI * h)); c.lineTo(g * 12, -1.5 - 6 * sin(PI * h)); c.lineTo(0, 5); c.fill() }
      c.restore()
    },
  },
  calavera: {
    dur: 3.8,
    pose: (s) => P([-32, -47], 0.05, 0.2 + 0.05 * sin(TAU * 0.5 * s), [-27, 0], [-37, 0], [-7, -76 + 1.4 * sin(TAU * 0.5 * s)], [-26, -52]),
    prop(c, p, s, e) {
      c.save(); c.translate(p.mc[0] + 1, p.mc[1] - 9.5); c.scale(-e, e)
      dosTonos(c, circulo(-0.5, -0.8, 7), '#FBF6EC', '#D8CDBB', [0.9, -0.9])
      c.fillStyle = '#FBF6EC'; c.fillRect(-0.5, 3, 7, 5); c.fillStyle = '#2c3e50'; c.beginPath(); c.arc(3.4, 0.4, 1.9, 0, TAU); c.fill(); c.beginPath(); c.moveTo(6.6, 2.2); c.lineTo(5.3, 4); c.lineTo(6.9, 4); c.fill()
      for (const x of [1.4, 3.2, 5]) linea(c, [x, 5.8], [x, 8], '#B9AC98', 0.7)
      c.restore()
    },
  },
})
GESTOS.sueltos = ['trote', 'puntas', 'molino', 'cuadriceps', 'cuello', 'zancada', 'reloj', 'salto']
GESTOS.deTunica = ['cuello', 'molino', 'reloj', 'salto', 'trote'] // con túnica larga, nada de abrir las piernas

// ══ Piezas de los trajes ═══════════════════════════════════════════════
// En la cabeza, el centro es (0, 0), el radio 10 y la cara mira a +x.
const rizos = (c, color, l) => { const p = new Path2D(); for (const [x, y, r] of l) { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU) } c.fillStyle = color; c.fill(p) }
/** Pelo corto: el casquete, la patilla y la nuca. */
function pelo(c, color, frente = -3.6) { c.save(); c.clip(circulo(0, -0.3, 11)); c.fillStyle = color; c.beginPath(); c.moveTo(-13, -13); c.lineTo(13, -13); c.lineTo(9.5, frente - 1.6); c.quadraticCurveTo(3, frente + 0.6, 0.6, frente + 0.4); c.lineTo(0.2, 1.4); c.lineTo(-3.4, 1.6); c.lineTo(-5, 6); c.lineTo(-13, 6); c.fill(); c.restore() }
/** Barba de la patilla a la barbilla, `largo` por debajo de la cara. */
function barba(c, color, largo, sombra) {
  const p = new Path2D(); p.moveTo(-1.8, 1.6); p.quadraticCurveTo(-1.6, 9 + largo * 0.4, 4.2, 10.6 + largo); p.quadraticCurveTo(10.6, 9 + largo * 0.6, 10, 6.2); p.lineTo(8.4, 4.3); p.quadraticCurveTo(4.6, 3.4, 2.4, 5); p.lineTo(0.8, 1.2); p.closePath()
  dosTonos(c, p, color, sombra || oscurece(color, 0.16), [1, -0.8])
}
const oreja = (c, a) => { c.fillStyle = a.pielSombra; c.beginPath(); c.arc(-1.2, 1.6, 2, 0, TAU); c.fill() }
/** Un punto del tronco: `s` hacia delante y `h` hacia arriba desde el hombro. */
const en = (d, s, h) => [d.ho[0] + d.pe[0] * s + d.u[0] * h, d.ho[1] + d.pe[1] * s + d.u[1] * h]
/** Banda de tela del hombro a la cadera contraria, con su caída. */
function banda(c, d, ancho = 4.4) {
  c.strokeStyle = d.a.equipoSombra; c.lineWidth = ancho + 1.4; c.lineCap = 'butt'; const x = en(d, -7.6, 1.5), y = en(d, 8.2, -23), m = en(d, 3.5, -8)
  for (const [col, w] of [[d.a.equipoSombra, ancho + 1.6], [d.a.equipo, ancho]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x[0], x[1]); c.quadraticCurveTo(m[0], m[1], y[0], y[1]); c.stroke() }
}
const cinto = (c, d, alto = 3.6) => { const x = en(d, -8.6, -25), y = en(d, 8.4, -25); c.lineCap = 'butt'; c.strokeStyle = d.a.equipo; c.lineWidth = alto; c.beginPath(); c.moveTo(x[0], x[1]); c.lineTo(y[0], y[1]); c.stroke() }
const pliegue = (c, d, col, l) => { for (const [s, h] of l) { const x = en(d, s, h), y = [d.ca[0] + (d.bajo[0] - d.ca[0]) * 0.8 + (s - 8) * 0.9, d.ca[1] + (d.bajo[1] - d.ca[1]) * 0.86]; linea(c, x, y, col, 1.1) } }

const traje = (id, t) => { TRAJES[id] = { largo: t.aspecto.largo ?? 15, ...t } }

traje('galeno', {
  firma: 'pulso', aspecto: { piel: '#E0A47A', pielSombra: '#BF8159', pelo: '#5A4234', bata: '#F2E4CB', bataSombra: '#D2BE9C', largo: 24 },
  cabeza(c, a) { barba(c, a.pelo, 2.2); pelo(c, a.pelo); rizos(c, a.pelo, [[8, -6.6, 2.4], [4.4, -8.8, 2.8], [0, -9.8, 2.9], [-4.6, -8.8, 2.9], [-8.2, -5.8, 2.9], [-10, -1.4, 2.7], [-9.4, 2.8, 2.5]]); linea(c, [-10.6, -3.4], [9, -5], a.equipo, 2.3); oreja(c, a) },
  encima(c, a) { linea(c, [5, 4.6], [9.2, 4.5], a.pelo, 1.7) },
  pecho(c, d) { pliegue(c, d, d.a.bataSombra, [[1, -24], [5, -24]]); banda(c, d); cinto(c, d, 2.4) },
})
traje('hipocrates', {
  firma: 'juramento', aspecto: { piel: '#F0BE98', pielSombra: '#CF9670', pelo: '#EDEAE4', bata: '#FBFAF7', bataSombra: '#D3D0CB', largo: 31 },
  reposo: (t) => ({ ml: [-13, -56 + 0.8 * sin(TAU * 0.3 * t)] }),
  cabeza(c, a) { barba(c, a.pelo, 9, '#CCC7BE'); for (const [x, y] of [[1.6, 9], [5.4, 10]]) linea(c, [x, y], [x + 1.6, y + 6], '#CCC7BE', 0.9); rizos(c, '#D9D5CD', [[-9.6, 4.6, 3], [-8, 7.6, 2.6]]); rizos(c, a.pelo, [[-8.4, -4.6, 2.7], [-10, -0.8, 3], [-9.4, 3.2, 3]]); oreja(c, a); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, 7.6, -1.5, -0.8); c.stroke() },
  encima(c, a) { linea(c, [4.6, 4.7], [9.4, 4.6], a.pelo, 2.2) },
  pecho(c, d) { pliegue(c, d, d.a.bataSombra, [[-2, -24], [2, -24], [6, -24]]); banda(c, d, 5) },
  /** La vara, con su serpiente. Se inclina con el cuerpo para que al agacharse no se clave en el suelo. */
  lejos(c, m, p, a) {
    c.save(); c.translate(m[0], m[1]); c.rotate(min(1.5, max(0, p.tr) * 0.95)); linea(c, [0, -44], [0, min(56, 56 - 24 * max(0, p.tr))], '#8A6240', 3.2)
    c.fillStyle = '#8A6240'; c.beginPath(); c.arc(0, -45, 3.1, 0, TAU); c.fill()
    c.strokeStyle = a.equipo; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); for (let y = -38; y <= -6; y += 1.5) { const x = 4.6 * sin((y + 38) * 0.36); y === -38 ? c.moveTo(x, y) : c.lineTo(x, y) } c.stroke(); c.beginPath(); c.arc(1.6, -39.5, 2.4, 0, TAU); c.fillStyle = a.equipo; c.fill(); c.restore()
  },
})
traje('avicena', {
  firma: 'libro', aspecto: { piel: '#D79A6E', pielSombra: '#B2764E', pelo: '#3A2C25', bata: '#466880', bataSombra: '#34505F', largo: 32 },
  detras(c, a, p, t, k) { c.fillStyle = '#DDD1BA'; c.fill(capsula(new Path2D(), [-9, -2], [-11 - 9 * p.vi, 12 - 9 * p.vi + sin(t * 30 + k) * p.vi], 3, 2.2)) },
  cabeza(c, a) {
    barba(c, a.pelo, 5.5); c.save(); c.translate(-0.8, -7.4); c.rotate(-0.13)
    const v = new Path2D(); v.ellipse(0, 0, 12.4, 6.4, 0, 0, TAU); v.moveTo(9, -4.5); v.ellipse(-0.8, -4.5, 9.6, 5.6, 0, 0, TAU); dosTonos(c, v, '#F7F1E4', '#D6C9AF', [1.4, -1.4])
    c.strokeStyle = '#D6C9AF'; c.lineWidth = 1.2; for (const [x, y, z] of [[-10, 2.6, -8], [-7.5, 5, -3.5], [-2, 6, 2]]) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(0, z, 11, z * 0.4 - 0.4); c.stroke() } c.restore()
    c.fillStyle = a.equipo; c.beginPath(); c.arc(7.6, -8.8, 2.3, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(8.2, -9.5, 0.7, 0, TAU); c.fill(); oreja(c, a)
  },
  encima(c, a) { linea(c, [5, 4.7], [9.3, 4.7], a.pelo, 1.5) },
  pecho(c, d) { pliegue(c, d, d.a.bataSombra, [[2, -24], [6, -24]]); cinto(c, d, 4.4); linea(c, en(d, 8.4, -2), en(d, 7.6, -22), '#F7F1E4', 2) },
})
traje('curie', {
  firma: 'matraz', aspecto: { piel: '#F5D3BC', pielSombra: '#D8AC92', pelo: '#A48F76', bata: '#39434F', bataSombra: '#272F39', largo: 35 },
  reposo: (t) => ({ mc: [-13, -60 + 0.9 * sin(TAU * 0.34 * t)] }),
  detras(c, a) { rizos(c, oscurece(a.pelo, 0.12), [[-10.4, -8.4, 5]]); linea(c, [-8.6, -4.6], [-6, -9.6], a.equipo, 2.2) },
  cabeza(c, a) { rizos(c, a.pelo, [[-9.4, 1.4, 3.2], [-10, -2.8, 3.8], [-7.6, -7, 4.4], [-2.8, -9.4, 4.6], [2.8, -9, 4], [6.6, -6.8, 2.9]]); pelo(c, a.pelo, -4.4); for (const r of [6.6, 9.4]) { c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1; c.beginPath(); c.arc(-1, 0, r + 1.6, -2.5, -1.1); c.stroke() } oreja(c, a) },
  pecho(c, d) { pliegue(c, d, '#222932', [[1, -24], [5, -24]]); const x = en(d, 7.4, 0.5), y = en(d, 8, -11); linea(c, x, y, '#fff', 4.6); linea(c, x, y, d.a.equipo, 2.8) },
  /** El matraz de radio: brilla siempre un poco y mucho cuando lo levanta. */
  cerca(c, m, p, a, t) {
    const luz = lim((-m[1] - 58) / 26) * (p.vi > 0.3 ? 0.3 : 1), l = 0.45 + 0.55 * luz + 0.08 * sin(t * 5.1), x = m[0] + 2, y = m[1] - 7, R = 15 + 15 * luz
    const h = c.createRadialGradient(x, y, 0, x, y, R); h.addColorStop(0, `rgba(150,255,214,${0.6 * l})`); h.addColorStop(1, 'rgba(150,255,214,0)'); c.fillStyle = h; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill()
    c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(x - 1.9, y - 12, 3.8, 8); c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fill()
    c.save(); c.clip(circulo(x, y, 4.9)); c.fillStyle = '#6FE3B8'; c.fillRect(x - 6, y - 0.6 + 0.6 * sin(t * 3), 12, 8); c.restore()
    for (let i = 0; i < 3; i++) { const f = (t * 0.8 + i / 3) % 1; c.fillStyle = `rgba(190,255,228,${luz * (1 - f)})`; c.beginPath(); c.arc(x + 2 * sin(t * 4 + i * 2), y - 13 - 14 * f, 1.3 + f, 0, TAU); c.fill() }
  },
})
traje('fleming', {
  firma: 'estornudo', aspecto: { piel: '#F7CDB0', pielSombra: '#DBA184', pelo: '#D8D4CD', bata: '#F6F8FC', bataSombra: '#C3CCDC', largo: 16 },
  cabeza(c, a) { pelo(c, a.pelo, -4.2); rizos(c, a.pelo, [[7, -7.6, 2.6], [4, -9, 2.8]]); linea(c, [-6, -8.6], [5, -7.4], '#B5B0A7', 1); oreja(c, a) },
  pecho(c, d) {
    linea(c, en(d, 8.6, -7), en(d, 8, -27), d.a.bataSombra, 1.2)
    const n = en(d, 9.4, -2.6); c.save(); c.translate(n[0], n[1]); c.rotate(Math.atan2(d.pe[1], d.pe[0])); c.fillStyle = d.a.equipo; for (const l of [-1, 1]) { c.beginPath(); c.moveTo(0, 0); c.lineTo(l * 5.4, -3.6); c.lineTo(l * 5.4, 3.6); c.fill() } c.fillStyle = d.a.equipoSombra; c.beginPath(); c.arc(0, 0, 1.6, 0, TAU); c.fill(); c.restore()
    const b = en(d, 3.6, -13); linea(c, [b[0] - 2.4, b[1]], [b[0] + 2.6, b[1]], d.a.bataSombra, 1.4)
  },
})
traje('cajal', {
  firma: 'biceps', aspecto: { piel: '#EDB992', pielSombra: '#CB906A', pelo: '#2B2320', bata: '#3F4752', bataSombra: '#2C333C', manga: '#EDB992', largo: 2 },
  cabeza(c, a) { pelo(c, a.pelo); rizos(c, a.pelo, [[7.4, -7, 2.6], [3.6, -8.8, 2.9]]); oreja(c, a) },
  encima(c, a) { const b = new Path2D(); b.moveTo(4.6, 4); b.quadraticCurveTo(8, 2.6, 11, 4.4); b.quadraticCurveTo(12.4, 5.4, 12.6, 3.6); b.quadraticCurveTo(12.8, 7, 9.6, 6.6); b.quadraticCurveTo(6.4, 6.8, 4, 7.2); b.closePath(); c.fillStyle = a.pelo; c.fill(b) },
  pecho(c, d) { cinto(c, d, 4) },
})
traje('vesalio', {
  firma: 'calavera', aspecto: { piel: '#EBBB97', pielSombra: '#C8906B', pelo: '#33241D', bata: '#5C4652', bataSombra: '#43323B', largo: 9 },
  cabeza(c, a) { barba(c, a.pelo, 4.6); pelo(c, a.pelo); rizos(c, a.pelo, [[7.6, -6.6, 2.3], [3.8, -8.8, 2.9], [-1, -9.8, 2.9], [-5.8, -8.2, 3], [-9.2, -4, 3], [-9.8, 1, 2.8]]); oreja(c, a) },
  encima(c, a) { linea(c, [5, 4.6], [9.4, 4.8], a.pelo, 1.6) },
  /** La gorguera rizada y las cuchilladas del jubón. */
  pecho(c, d) {
    for (const [s, h] of [[-3, -9], [1.6, -10], [6, -11]]) linea(c, en(d, s, h), en(d, s + 0.6, h - 9), d.a.equipo, 2)
    const n = en(d, 0.4, 3.4); c.save(); c.translate(n[0], n[1]); c.rotate(Math.atan2(d.pe[1], d.pe[0])); for (const [col, dy] of [['#D5D1CB', 1.2], ['#fff', 0]]) { c.fillStyle = col; for (let i = -3; i <= 3; i++) { c.beginPath(); c.ellipse(i * 3, dy + 0.5 * abs(i) * 0.5, 2.5, 3.5, 0, 0, TAU); c.fill() } } c.restore()
  },
})
