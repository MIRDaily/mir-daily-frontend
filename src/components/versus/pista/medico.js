/* ════════════════════════════════════════════════════════════════════════
   El médico de Versus y las piezas de dibujo que comparten la pista, el
   ascensor y los corazones: cuentas, colores, posturas y formas a dos tonos.

   Es el mismo de la app (mirdailyapp/…/versus_salida.dart), llevado a canvas.
   El prototipo está en LAB/versus/estadio.js. Los tipos, en medico.d.ts.
═══════════════════════════════════════════════════════════════════════════ */
const { PI, sin, cos, atan2, acos, max, abs, hypot, floor, round } = Math
export const TAU = PI * 2
export const lim = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export const av = (t, desde, dur) => lim((t - desde) / dur)
export const suave = (x) => x * x * (3 - 2 * x)
export const mix = (a, b, f) => a + (b - a) * f
export const mix2 = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
export const ruido = (s) => { const x = sin(s * 12.9898 + 78.233) * 43758.5453; return x - floor(x) }
export const elastico = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 2 ** (-10 * x) * sin(((x * 10 - 0.75) * TAU) / 3) + 1)
export const atrasFuera = (x) => { const c = 1.70158, y = x - 1; return 1 + (c + 1) * y * y * y + c * y * y }

// ── Colores ────────────────────────────────────────────────────────────
export const C = {
  cieloArriba: '#16212e', cieloAbajo: '#3a546f', estrella: '223,232,242', calido: '#FFD27A', calidoRgb: '255,210,122',
  foco: '255,244,214', mastil: '#2c3e50', panel: '#3d5268', grada: '#1f2d3b', gradaRaya: '#293a4b', valla: '#141d27',
  cesped: '#5b7c5c', cespedRaya: '#678a67', tartanLejos: [190, 104, 92], tartanCerca: [221, 140, 125], miCalle: [244, 188, 175],
  taco: '#a7b1bd', tacoRail: '#5b6875', polvo: '240,192,178',
  bata: '#f6f8fc', bataSombra: '#c3ccdc', bataLejos: '#b8c2d3', bataLejosSombra: '#95a1b5',
  zapa: '#eef1f6', zapaSombra: '#b9c1d0', tubo: '#2c3e50', campana: '#d7ddeb', boca: '#3a1a2c', pupila: '#1b2430',
}
/** Color de cada calle y su sombra. Los mismos de la app: en el móvil y aquí llevas el mismo. */
export const EQUIPOS = [
  ['#FF6F61', '#D24E46'], ['#2EC4B6', '#1E978C'], ['#FFB627', '#CF8A0C'], ['#9B5DE5', '#7440B8'],
  ['#4EA8DE', '#2F7FB3'], ['#57CC99', '#35A274'], ['#F15BB5', '#C23D8D'], ['#FF9F1C', '#D27A06'],
]
const PIELES = [
  ['#F7C59F', '#DB9E78'], ['#E0A47A', '#BF8159'], ['#9F6646', '#7C4B31'], ['#6B4430', '#4F2F20'], ['#FAD7C0', '#E0B399'],
]
const PELOS = ['#3B2A22', '#221815', '#6B4A2B', '#D9A85B', '#1A1A1A']
export const PUBLICO = ['#7f6a7a', '#5c7690', '#96756c', '#68857f', '#a3855f']
export const MEDALLA = { 1: '#D9A93B', 2: '#A9B0B8', 3: '#C98B5E' }
export const FUEGOS = ['#FFD27A', '#E8A598', '#A9C7A6', '#F6F8FC', '#8FB4D6']

// FNV-1a: estable entre navegadores y móviles. Decide piel, pelo y coleta.
export function huella(s) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) & 0x7fffffff }
  return h
}
/** Los bots van vestidos de quien son. Los rellena personajes.js: personaje → { aspecto, cabeza, pecho… }. */
export const TRAJES = {}, GESTOS = {}
/** Qué personaje es un bot, por su nombre: lo pone el servidor (src/game/bots.js). Undefined si es una persona. */
const DE_BOT = { Galeno: 'galeno', 'Ramón y Cajal': 'cajal', Fleming: 'fleming', 'Marie Curie': 'curie', Hipócrates: 'hipocrates', Avicena: 'avicena', Vesalio: 'vesalio' }
export const botDe = (j) => (j.bot ? DE_BOT[j.nombre] : undefined)
/** `bot`: el personaje, si lo es (botDe). */
export function aspectoDe(id, orden, bot) {
  const h = huella(String(id)), [equipo, equipoSombra] = EQUIPOS[orden % EQUIPOS.length], [piel, pielSombra] = PIELES[h % 5], traje = TRAJES[bot]
  return { equipo, equipoSombra, piel, pielSombra, pelo: PELOS[floor(h / 7) % 5], coleta: !traje && floor(h / 41) % 2 === 0, ...(traje && { ...traje.aspecto, traje }) }
}
export const GRIS = { equipo: '#aab4bf', equipoSombra: '#8a96a3', piel: '#d5d9de', pielSombra: '#b4bbc4', pelo: '#8a939d', coleta: false }

// ── Posturas ───────────────────────────────────────────────────────────
// El médico de perfil, mirando a la derecha. Los pies en y = 0 y mide 100 de pie.
// ca cadera · tr tronco · cb cabeza · pc/pl pies · mc/ml manos · bo boca · ce ceño · vi viento
export const P = (ca, tr, cb, pc, pl, mc, ml, bo = 0, ce = 0, vi = 0) => ({ ca, tr, cb, pc, pl, mc, ml, bo, ce, vi })
const MUSLO = 24, PIERNA = 24, BRAZO = 20, ANTEBRAZO = 20, ESPALDA = 30

export const DE_PIE = P([-32, -47], 0.06, 0, [-27, 0], [-37, 0], [-24, -47], [-35, -48])
const PREPARADOS = P([-29, -24], 1.047, 0.5, [-28, -2], [-50, -5], [-2, 0], [-0.5, 0], 0, 0.4)
const LISTOS = P([-28, -42.4], 1.65, -0.05, [-28, -2], [-50, -5], [-2, 0], [-0.5, 0], 0, 1)
export const SENTADO = P([-38, -9], 0.26, 0.42, [-8, 0], [-14, 0], [-16, -20], [-22, -18])
export const SALTO = P([0, -46], 0.25, -0.15, [10, -14], [-5, -11], [20, -96], [12, -100], 1, 0, 0.6)
export const ATERRIZA = P([0, -36], 0.18, 0.1, [7, 0], [-7, 0], [15, -40], [-8, -40])

export const mezcla = (a, b, f) => ({
  ca: mix2(a.ca, b.ca, f), tr: mix(a.tr, b.tr, f), cb: mix(a.cb, b.cb, f), pc: mix2(a.pc, b.pc, f), pl: mix2(a.pl, b.pl, f),
  mc: mix2(a.mc, b.mc, f), ml: mix2(a.ml, b.ml, f), bo: mix(a.bo, b.bo, f), ce: mix(a.ce, b.ce, f), vi: mix(a.vi, b.vi, f),
})
export const mueve = (p, d) => {
  const q = { ...p }
  for (const k in d) q[k] = [p[k][0] + d[k][0], p[k][1] + d[k][1]]
  return q
}

/** De pie, respirando y pasando el peso de un pie al otro. `agacha` lo va llevando a «preparados». */
export function espera(t, k, agacha = 0) {
  const f = TAU * ruido(k * 3 + 2), aire = sin(TAU * 0.34 * t + f), peso = sin(TAU * 0.13 * t + f * 2.3)
  let p = mueve(DE_PIE, { ca: [1.3 * peso, 0.5 * aire + 0.4], mc: [0.7 * peso, 1.3 * aire], ml: [0.5 * peso, 1.1 * aire] })
  p.tr += 0.018 * aire; p.cb += 0.05 * sin(TAU * 0.09 * t + f)
  if (agacha > 0) {
    p = mezcla(p, PREPARADOS, agacha)
    p = mueve(p, { pl: [0, -9 * sin(PI * agacha)], ca: [0, 0.7 * sin(TAU * 1.4 * t + k) * agacha] })
  }
  return p
}
/** Clava los pies para frenar, con el cuerpo echado hacia atrás. */
export const FRENA = P([-37, -40], -0.34, 0.12, [-13, -1], [-25, 0], [-17, -60], [-50, -62], 1, 0, 0.25)

/** Corriendo a toda velocidad, con el ancla entre los pies. `z` cuenta zancadas. */
export function corre(z, tronco = 0.42) {
  const a = TAU * z, bote = abs(sin(2 * a)), ca = [0, -43 - 2.2 * bote]
  const ho = [ca[0] + sin(tronco) * ESPALDA, ca[1] - cos(tronco) * ESPALDA]
  const pie = (f) => { const s = sin(f); return [ca[0] + 4 + 19 * cos(f), s > 0 ? 0 : 15 * s] }
  const mano = (f) => { const w = 1.1 * cos(f); return [ho[0] + 20 * sin(w), ho[1] + 22 * cos(w) - 4] }
  return P(ca, tronco, -0.1, pie(a), pie(a + PI), mano(a + PI), mano(a), 0, 0.3, 1)
}

export const reaccion = (k) => 0.02 + ruido(k * 13 + 5) * 0.07
const cruce = (k) => 0.46 + ruido(k * 17 + 9) * 0.12

// Momentos del guion de la salida, en segundos. La primera pregunta entra en el 3,00.
export const G = { preparados: 0.28, agachaIni: 0.34, agachaDur: 0.5, listos: 1.3, subeDur: 0.32, ya: 2.28 }

/** Postura del corredor k en el segundo ts del guion y lo que lleva corrido desde la línea. */
export function poseSalida(ts, t, k, recorrido, agachado) {
  const dk = ruido(k * 7 + 1) * 0.08
  let p = espera(t, k, max(agachado, suave(av(ts, G.agachaIni + dk, G.agachaDur))))
  const sube = suave(av(ts, G.listos + 0.04 + dk * 0.6, G.subeDur))
  if (sube > 0) {
    p = mezcla(p, LISTOS, sube)
    const tension = av(ts, G.listos + 0.3, 0.6) * sube
    p = mueve(p, { ca: [sin(ts * 61 + k) * 0.5 * tension, cos(ts * 53 + k) * 0.5 * tension] })
  }
  const tt = ts - G.ya - reaccion(k)
  if (tt <= 0) return [p, 0]
  const a = TAU * (3 * tt + 2.6 * tt * tt), tronco = mix(1, 0.38, suave(lim(tt / 0.42))), bote = abs(sin(2 * a))
  const ca = [-14, -43 - 2.2 * bote], ho = [ca[0] + sin(tronco) * ESPALDA, ca[1] - cos(tronco) * ESPALDA]
  const pie = (f) => { const s = sin(f); return [ca[0] + 4 + 19 * cos(f), s > 0 ? 0 : 15 * s] }
  const mano = (f) => { const w = 1.1 * cos(f); return [ho[0] + 20 * sin(w), ho[1] + 22 * cos(w) - 4] }
  const carrera = P(ca, tronco, -0.1, pie(a), pie(a + PI), mano(a + PI), mano(a), tt < 0.3 ? 1 : 0.4, 1, lim(tt / 0.2))
  return [mezcla(p, carrera, suave(lim(tt / 0.1))), (recorrido / cruce(k) ** 2) * tt * tt]
}

/** De pie en el cajón: el primero salta con los brazos en alto, el segundo saluda, el tercero aplaude. */
export function celebra(puesto, tau) {
  const b = P([0, -47], 0.03, -0.05, [5, 0], [-5, 0], [8, -47], [-6, -47])
  if (puesto === 1) {
    const o = sin(TAU * 1.6 * tau), g = 0.5 + 0.5 * o, s = 3.5 * max(0, o)
    return P([0, -47 - s], 0.03, -0.2, [5, -s * 0.6], [-5, -s * 0.6], [mix(19, 24, g), mix(-95, -109, g) - s], [mix(-12, -16, g), mix(-96, -110, g) - s], 1)
  }
  if (puesto === 2) return { ...b, cb: -0.1, mc: [17 + 6 * sin(TAU * 2.2 * tau), -108], ml: [-5, -50] }
  const abre = abs(sin(TAU * 2 * tau))
  return { ...b, cb: 0, mc: [22 + 4 * abre, -72], ml: [19 - 4 * abre, -72] }
}

// ── Dibujo: formas planas a dos tonos, luz arriba a la derecha ─────────
const LUZ = [1.4, -1.6], LUZ6 = [0.84, -0.96]

/** Articulación intermedia (rodilla o codo) por cinemática inversa de dos huesos. */
function articula(r, p, l1, l2, lado) {
  const dx = p[0] - r[0], dy = p[1] - r[1], d = lim(hypot(dx, dy), abs(l1 - l2) + 0.1, l1 + l2 - 0.1)
  const a = acos(lim((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), th = atan2(dy, dx) + lado * a
  return [r[0] + cos(th) * l1, r[1] + sin(th) * l1]
}
/** Cápsula de a (radio ra) a b (radio rb), siempre en el mismo sentido para que las uniones no se vacíen. */
export function capsula(path, a, b, ra, rb) {
  const th = atan2(b[1] - a[1], b[0] - a[0])
  path.moveTo(a[0] + cos(th + PI / 2) * ra, a[1] + sin(th + PI / 2) * ra)
  path.arc(a[0], a[1], ra, th + PI / 2, th + (3 * PI) / 2)
  path.lineTo(b[0] + cos(th - PI / 2) * rb, b[1] + sin(th - PI / 2) * rb)
  path.arc(b[0], b[1], rb, th - PI / 2, th + PI / 2)
  path.closePath()
  return path
}
export function circulo(x, y, r) { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p }
export function dosTonos(c, forma, base, sombra, luz) {
  c.fillStyle = sombra; c.fill(forma)
  c.save(); c.clip(forma); c.translate(luz[0], luz[1]); c.fillStyle = base; c.fill(forma); c.restore()
}
export function linea(c, a, b, color, ancho) {
  c.strokeStyle = color; c.lineWidth = ancho; c.lineCap = 'round'
  c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke()
}
export function oscurece(hex, f) {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${round((n >> 16) * (1 - f))},${round(((n >> 8) & 255) * (1 - f))},${round((n & 255) * (1 - f))})`
}

function pierna(c, ca, ro, pie, base, sombra, zapa, zapaSombra) {
  const f = new Path2D(); capsula(f, ca, ro, 6.6, 5.4); capsula(f, ro, pie, 5.4, 4.2)
  dosTonos(c, f, base, sombra, LUZ)
  const dx = pie[0] - ro[0], dy = pie[1] - ro[1], l = hypot(dx, dy)
  if (l < 0.01) return
  const ad = [dy / l, -dx / l]
  dosTonos(c, capsula(new Path2D(), [pie[0] - ad[0] * 1.5, pie[1] - ad[1] * 1.5], [pie[0] + ad[0] * 6.5, pie[1] + ad[1] * 6.5], 4, 3.6), zapa, zapaSombra, LUZ6)
}
function brazo(c, ho, co, ma, base, sombra, piel, pielSombra) {
  const f = new Path2D(); capsula(f, ho, co, 5.2, 4.4); capsula(f, co, ma, 4.4, 3.8)
  dosTonos(c, f, base, sombra, LUZ)
  dosTonos(c, circulo(ma[0], ma[1], 3.9), piel, pielSombra, LUZ6)
}

/** El médico entero. `sobrePecho` pinta lo que le cuelga (la medalla), por encima del brazo. */
export function cuerpo(c, p, a, k, t, sobrePecho, sinSombra) {
  const u = [sin(p.tr), -cos(p.tr)], pe = [cos(p.tr), sin(p.tr)], ho = [p.ca[0] + u[0] * ESPALDA, p.ca[1] + u[1] * ESPALDA]
  if (!sinSombra) { c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(p.ca[0] + 6, 0.8, 28, 3.5, 0, 0, TAU); c.fill() }

  const rc = articula(p.ca, p.pc, MUSLO, PIERNA, -1), rl = articula(p.ca, p.pl, MUSLO, PIERNA, -1)
  const cc = articula(ho, p.mc, BRAZO, ANTEBRAZO, 1), cl = articula(ho, p.ml, BRAZO, ANTEBRAZO, 1)

  const tj = a.traje, manga = a.manga || a.bata || C.bata, mangaS = a.manga ? a.pielSombra : a.bataSombra || C.bataSombra
  tj?.lejos?.(c, p.ml, p, a, t, k)
  brazo(c, [ho[0] - pe[0] * 1.5, ho[1] - pe[1] * 1.5], cl, p.ml, tj ? mangaS : C.bataLejos, tj ? oscurece(mangaS, 0.16) : C.bataLejosSombra, a.pielSombra, a.pielSombra)
  pierna(c, p.ca, rl, p.pl, a.equipoSombra, oscurece(a.equipoSombra, 0.25), C.zapaSombra, oscurece(C.zapaSombra, 0.2))
  pierna(c, p.ca, rc, p.pc, a.equipo, a.equipoSombra, C.zapa, C.zapaSombra)
  bata(c, p, ho, u, pe, a, k, t)
  cabeza(c, p, ho, u, a, k, t)
  brazo(c, ho, cc, p.mc, manga, mangaS, a.piel, a.pielSombra)
  tj?.cerca?.(c, p.mc, p, a, t, k)
  if (sobrePecho) sobrePecho(ho, u, pe)
}

function bata(c, p, ho, u, pe, a, k, t) {
  const L = a.largo ?? 15, kc = 1 - 0.35 * abs(sin(p.tr)), f = mix2([-3 * kc, L * kc], [-6 - L, 1 + 3 * sin(t * 38 + k)], p.vi), ca = p.ca
  const m = (o, s) => [o[0] + pe[0] * s, o[1] + pe[1] * s]
  const fh = m(ho, 8.5), fc = m(ca, 8), bf = [fc[0] + f[0] * 0.95, fc[1] + f[1] * 0.95], ec = m(ca, -8.5), be = [ec[0] + f[0] * 1.08, ec[1] + f[1] * 1.08], eh = m(ho, -9)
  const g = new Path2D()
  g.moveTo(fh[0], fh[1]); g.lineTo(fc[0], fc[1]); g.lineTo(bf[0], bf[1])
  g.quadraticCurveTo((bf[0] + be[0]) / 2 + f[1] * 0.15, (bf[1] + be[1]) / 2 + 2, be[0], be[1])
  g.lineTo(ec[0], ec[1]); g.lineTo(eh[0], eh[1]); g.closePath()
  g.moveTo(ho[0] + 9, ho[1]); g.arc(ho[0], ho[1], 9, 0, TAU)
  dosTonos(c, g, a.bata || C.bata, a.bataSombra || C.bataSombra, LUZ)
  if (a.traje) return a.traje.pecho?.(c, { p, ho, u, pe, ca, bajo: bf, a, t, k })

  // Pico del pijama de quirófano asomando por el cuello
  c.fillStyle = a.equipo; c.beginPath()
  c.moveTo(ho[0] + pe[0] * 8.6 + u[0], ho[1] + pe[1] * 8.6 + u[1])
  c.lineTo(ho[0] + pe[0] * 4 - u[0] * 7.5, ho[1] + pe[1] * 4 - u[1] * 7.5)
  c.lineTo(ho[0] + pe[0] * 8.4 - u[0] * 10, ho[1] + pe[1] * 8.4 - u[1] * 10)
  c.closePath(); c.fill()
  linea(c, [fh[0] - u[0] * 9, fh[1] - u[1] * 9], fc, C.bataSombra, 1.2)

  // Fonendo
  const cam = [ho[0] + pe[0] * 9.5 - u[0] * 13 - 2.5 * p.vi, ho[1] + pe[1] * 9.5 - u[1] * 13 + 1.5 * sin(t * 30 + k) * p.vi]
  c.strokeStyle = C.tubo; c.lineWidth = 1.8; c.lineCap = 'round'; c.beginPath()
  c.moveTo(ho[0] - pe[0] * 5 + u[0] * 3, ho[1] - pe[1] * 5 + u[1] * 3)
  c.quadraticCurveTo(ho[0] + pe[0] * 2 + u[0] * 7, ho[1] + pe[1] * 2 + u[1] * 7, ho[0] + pe[0] * 8 - u[0] * 2, ho[1] + pe[1] * 8 - u[1] * 2)
  c.lineTo(cam[0], cam[1]); c.stroke()
  c.fillStyle = C.campana; c.beginPath(); c.arc(cam[0], cam[1], 2.7, 0, TAU); c.fill()
}

function cabeza(c, p, ho, u, a, k, t) {
  const ang = p.tr + p.cb, ar = [sin(ang), -cos(ang)], ce = [ho[0] + ar[0] * 12.5, ho[1] + ar[1] * 12.5]
  c.fillStyle = a.pielSombra
  c.fill(capsula(new Path2D(), [ho[0] + u[0] * 1.5, ho[1] + u[1] * 1.5], [ho[0] + ar[0] * 8, ho[1] + ar[1] * 8], 3.6, 3.4))
  if (a.coleta) {
    const nu = [ce[0] - 8.5 * cos(ang) + sin(ang), ce[1] - 8.5 * sin(ang) - cos(ang)]
    const pu = [nu[0] - 2 - 9 * p.vi, nu[1] + 8 - 7 * p.vi + sin(t * 34 + k) * 1.5 * p.vi]
    c.fillStyle = a.pelo; c.fill(capsula(new Path2D(), nu, pu, 3, 1.8))
  }
  c.save(); c.translate(ce[0], ce[1]); c.rotate(ang)
  a.traje?.detras?.(c, a, p, t, k)
  dosTonos(c, circulo(0, 0, 10), a.piel, a.pielSombra, [1.2, -1.2])
  c.fillStyle = a.piel; c.beginPath(); c.arc(9.6, 2.2, 2.4, 0, TAU); c.fill()
  c.fillStyle = a.pielSombra; c.beginPath(); c.arc(-1.2, 1.6, 2, 0, TAU); c.fill()
  if (a.traje) a.traje.cabeza(c, a, p, t, k)
  else gorro(c, a)
  c.fillStyle = C.pupila; c.beginPath(); c.ellipse(5.4, 0.6, 1.1, 1.4, 0, 0, TAU); c.fill()
  c.fillStyle = '#fff'; c.beginPath(); c.arc(5.9, 0, 0.55, 0, TAU); c.fill()
  linea(c, [2.6, -3.9], [8.3, -3.4 + 1.3 * p.ce], a.pelo, 1.5)
  if (p.bo > 0.5) { c.fillStyle = C.boca; c.beginPath(); c.ellipse(7.4, 6.2, 1.9, 1.8 * p.bo, 0, 0, TAU); c.fill() }
  else linea(c, [5.6, 6.3], [8.6, 6], C.boca, 1.2)
  a.traje?.encima?.(c, a, p, t, k)
  c.restore()
}
/** El gorro de quirófano, con el color de la calle. */
function gorro(c, a) {
  c.save(); c.clip(circulo(0, 0, 10.9))
  c.fillStyle = a.pelo; c.fillRect(-12, -3, 7.5, 9)
  c.fillStyle = a.equipoSombra; c.fillRect(-12, -12, 20.5, 9.4)
  c.fillStyle = a.equipo; c.fillRect(-11, -13, 19.5, 9.4)
  linea(c, [-12, -2.8], [8.5, -2.8], a.equipoSombra, 1.4)
  c.restore()
  c.fillStyle = a.equipoSombra; c.beginPath(); c.arc(-10.6, -3.4, 1.9, 0, TAU); c.fill()
}

export function corazon(c, x, y, r, color) {
  c.fillStyle = color; c.beginPath()
  c.moveTo(x, y + r * 0.95)
  c.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.95, y - r * 1.15, x, y - r * 0.35)
  c.bezierCurveTo(x + r * 0.95, y - r * 1.15, x + r * 1.5, y - r * 0.1, x, y + r * 0.95)
  c.fill()
}
export function pildora(c, x, y, w, h, r = h / 2) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath()
}
