/* ════════════════════════════════════════════════════════════════════════
   «Las puertas»: lo que pasa entre la pista y la primera pregunta.

   Se agachan en los tacos, salen antes de tiempo y las puertas de urgencias les pillan corriendo: se
   estampan contra el cristal. Si alguien no ha terminado de cargar, los demás le esperan ahí, cada uno a
   lo suyo, y él entra corriendo cuando llega. Con «¡Listos!» se preparan y con «¡Ya!» salen en estampida
   hacia la cámara; el último pasa tan cerca que su bata la tapa, y al irse está la primera pregunta.

   Desde «¡Listos!» hasta la pregunta son siempre los mismos 1,8 s, contados hacia atrás desde la hora
   del servidor. Quién falta, desde cuándo y a qué hora se sale lo dice salida.ts en `e.entrada` (ver SOLA).

   Los corredores son Lottie (public/lottie/versus/puertas, de LAB/versus/puertas/*.py); aquí se pone la
   perspectiva: cada uno está a una distancia, y acercarse es hacerse grande y separarse del punto de fuga.

   El prototipo está en LAB/versus/puertas.js. Los tipos, en puertas.d.ts.
═══════════════════════════════════════════════════════════════════════════ */
import { familiaLetra } from '@/lib/animaciones/lienzo'
import { hayTrajes, trae, trajeDe, traeTrajes } from './ficheros.js'
import { Pelicula } from './lienzo.js'
import { lim, av, suave, mix, ruido, elastico, TAU, pildora, corazon, botDe } from './medico.js'

const { sin, cos, max, min, abs, floor, round, exp, ceil } = Math
const INK = '#2c3e50'
const CIERRA = 0.27, HIT = 0.46, LIS = 1.20, YA = 1.92, TAPA = 2.60, FIN = 2.79
// Con la pista delante: agachados (PREVIA), arrancan antes de tiempo (SALTA) y en el 0 se les cierran las puertas
const PREVIA = -1.5, SALTA = -0.6
// Mientras esperan: el fichero normal se para en POSA y sigue el de la espera, que dura LAZO y vuelve a la misma postura
const POSA = 1.14, LAZO = 3
/** Lo que sabe la escena de la partida. Todo en segundos desde que se cierran las puertas.
    `suelta`: cuándo toca «¡Listos!» (null, aún no se sabe) · `sabe`: cuándo se supo · `llegan`: {id: segundo}, quien falta no está
    `parada`: a este aparato le faltan los muñecos y se queda en la pista · `delante`: con la pista delante */
const SOLA = { delante: false, parada: false, suelta: LIS, sabe: 0, llegan: null, msj: '' }
const fuera = (x) => 1 - (1 - lim(x)) ** 3, tiembla = (d, k = 9, w = 60) => (d < 0 ? 0 : exp(-d * k) * sin(d * w))

// ── Los ficheros ───────────────────────────────────────────────────────
const MONTURAS = ['corre', 'silla', 'gotero', 'camilla', 'cubo', 'muletas']
const textos = new Map(), ratos = new Map(); let pidiendo = null

export const Puertas = {
  FIN, LIS, PREVIA: -PREVIA * 1000, SALTA: -SALTA * 1000,
  /** Están los corredores: sin ellos no hay puertas. */
  get lista() { return hayTrajes() && textos.size === MONTURAS.length },
  /** Trae los corredores. Se pide en la sala de espera; si no llegan a tiempo, sale la cuenta de siempre. */
  prepara() {
    return (pidiendo ??= Promise.all([
      traeTrajes(),
      ...MONTURAS.map((n) => trae(`puertas/${n}`).then((t) => textos.set(n, t))),
    ]).catch((e) => { pidiendo = null; throw e }))
  },
  /** Lo que hacen en el cristal mientras esperan. Si falta alguno, ese se queda quieto. */
  esperas() { return Promise.allSettled(MONTURAS.filter((n) => !ratos.has(n)).map((n) => trae(`puertas/${n}_espera`).then((t) => ratos.set(n, t)))) },
  ensaya,
}
/** Qué le toca a cada uno: barajado con quienes juegan, así que todos ven lo mismo y cambia si cambia la gente. */
function monturas(gente) {
  let s = 11; for (const r of gente) for (const x of String(r.id + r.nombre)) s = (s * 31 + x.charCodeAt(0)) % 99991
  return [s, gente.map((_, i) => [ruido(s + (i % 6) * 13 + floor(i / 6) * 97), i]).sort((a, b) => a[0] - b[0]).map((x) => MONTURAS[x[1] % 6])]
}
// Vestir a uno cuesta unos milisegundos: se hace en la sala, de uno en uno y en los ratos libres, y se guarda
const vestidos = new Map(); let ensayo = 0
function ensaya(e) {
  cancelAnimationFrame(ensayo); if (!Puertas.lista) return
  const gente = e.corredores.filter((r) => !r.yendose), mont = monturas(gente)[1], sirve = new Set(gente.map((r, i) => clave(mont[i], r))); for (const k of vestidos.keys()) if (!sirve.has(k)) vestidos.delete(k)
  const una = () => { if (e.escena !== 'calienta') return; const i = gente.findIndex((r, q) => !vestidos.has(clave(mont[q], r))); if (i < 0) return caldea(e); viste(mont[i], gente[i]); setTimeout(() => { ensayo = requestAnimationFrame(una) }, 90) }; ensayo = requestAnimationFrame(una)
}
// La primera vez que se pintan, la tarjeta gráfica se para ~0,1 s a prepararse: que sea en la sala, en un lienzo que nadie ve
let caldeada = false
function caldea(e) {
  if (caldeada || e.quieto) return; caldeada = true
  const l = document.createElement('canvas'), c = l.getContext('2d'), k = e.dpr || 1, T = [0.9, 1.6, 2.3]; l.width = round(e.w * k); l.height = round(e.h * k)
  const paso = () => {
    if (!T.length || e.escena !== 'calienta') { l.width = l.height = 0; return }
    const falso = Object.create(e, { ts: { value: T.shift() }, reparto: { value: null, writable: true }, deGolpe: { value: true }, escena: { value: 'puertas', writable: true } })
    c.setTransform(k, 0, 0, k, 0, 0); falso.entrada = null; pintaPuertas(falso, c, 0.016); createImageBitmap(l).then((q) => { q.close(); setTimeout(paso, 160) }, () => {})
  }
  setTimeout(paso, 160)
}
const clave = (nombre, r) => `${nombre}|${r.id}|${r.aspecto.equipo}`
function viste(nombre, r) { const k = clave(nombre, r); if (!vestidos.has(k)) vestidos.set(k, cose(nombre, r)); return vestidos.get(k) }
/** Los de la espera, ya vestidos: se hacen cuando hacen falta, que es en la espera. */
const enPausa = new Map()
function vistePausa(nombre, r) { if (!ratos.has(nombre)) return null; const k = clave(nombre, r); if (!enPausa.has(k)) { if (enPausa.size > 16) enPausa.clear(); enPausa.set(k, cose(nombre, r, ratos)) } return enPausa.get(k) }
function cose(nombre, r, de = textos) {
  const a = r.aspecto, t = trajeDe(botDe(r))
  return new Pelicula(JSON.parse(de.get(nombre)), { traje: t, colores: { equipo: a.equipo, equipoSombra: a.equipoSombra, piel: a.piel, pielSombra: a.pielSombra, pelo: a.pelo, ...t?.colores } })
}

// ── Dibujo, con el trazo de los muñecos ────────────────────────────────
const rr = (x, y, w, h, r = 0) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p }
const poli = (...q) => { const p = new Path2D(); q.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](x, y)); p.closePath(); return p }
function pieza(c, p, col, borde = 11) { if (borde) { c.strokeStyle = INK; c.lineWidth = borde * 2; c.lineJoin = 'round'; c.stroke(p) } c.fillStyle = col; c.fill(p) }
const raya = (c, x1, y1, x2, y2, col, w, borde = 0) => { c.lineCap = 'round'; for (const [q, l] of borde ? [[INK, w + borde * 2], [col, w]] : [[col, w]]) { c.strokeStyle = q; c.lineWidth = l; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke() } }
const bola = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill() }

// ── Quién va dónde ─────────────────────────────────────────────────────
// Medidas en las del muñeco (614 de alto). El suelo del cristal es y = 0; el horizonte, a la altura de los ojos.
const HOR = -330
/** El reparto se decide una vez por salida: qué lleva cada uno, en qué fila está y en qué orden sale. */
function reparto(e) {
  const gente = e.corredores.filter((r) => !r.yendose), n = gente.length, alto = e.h > e.w * 1.05
  // A lo ancho caben todos en fila; en vertical, como en una foto de grupo: los de detrás, más altos y en los huecos
  const reparte = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [3, 2, 2], 8: [3, 2, 3] }[n] || [3, 3, n - 6]
  const porFila = alto ? reparte : e.w / e.h >= 1.35 || n < 6 ? [n] : [ceil(n / 2), floor(n / 2)], col = max(...porFila), filas = porFila.length
  const [s, mont] = monturas(gente)
  // Tú, delante y al centro; los demás, según llegan
  const orden = [...gente].sort((a, b) => (b.id === e.yo) - (a.id === e.yo)), sitios = []
  porFila.forEach((m, f) => { for (let q = 0; q < m; q++) sitios.push({ f, x: (q - (m - 1) / 2) * 330 * (1 + 0.17 * f) }) })
  sitios.sort((a, b) => a.f - b.f || abs(a.x) - abs(b.x))
  const lista = orden.map((r, i) => ({ r, ...sitios[i], monta: mont[gente.indexOf(r)], tarda: 0.10 * ruido(s + i * 7) + 0.03 * i, pasa: 0, peli: null, rato: null, paso: 0.88 + 0.26 * ruido(s + i * 29), vivo: -1 }))
  // Salen a la vez, pero no igual de rápido; el que va por el centro pasa el último y tapa la cámara
  const por = [...lista.slice(1)].sort((a, b) => ruido(s + a.x) - ruido(s + b.x)); por.forEach((q, i) => { q.pasa = 0.01 + (0.12 * i) / max(1, n - 2) }); lista[0].pasa = 0.17
  const ancho = max(2, col) * 330 + 90
  return { lista, filas, ancho, alto: 800 + 235 * (filas - 1) }
}

// ── La escena ──────────────────────────────────────────────────────────
/** La pista, delante: se agachan, salen antes de tiempo y las puertas les pillan corriendo. */
function pistaDelante(e, c, dt, real, E) {
  const t0 = e.t0, regla = e.regla, s = real < SALTA - 0.15 ? (real - PREVIA) * 1.6 : real < SALTA ? 1.3 + (real - SALTA + 0.15) * 2.13 : 2.28 + real - SALTA
  e.escena = 'salida'; e.t0 = e.t - max(0, s); if (E.parada) e.regla = ''
  e.voz = (q, r) => Object.getPrototypeOf(e).voz.call(e, q, min(r, 1.2)) // el «listos» y el «ya» son de las puertas
  e.carrera(c, dt); delete e.voz; e.escena = 'puertas'; e.t0 = t0; e.regla = regla
  if (E.parada && E.msj) letrero(c, E.msj, e.w / 2, e.h * 0.245, e.w, e.t, true, 1)
}

/** Por dónde va cada uno: cuánto hace que llegó, y si está esperando, por qué segundo de la espera. */
function pasos(P, E, real, L) {
  for (const q of P.lista) {
    let a = E.llegan ? E.llegan[q.r.id] ?? Infinity : 0
    if (L < Infinity && !(q.r.conectado === false && a === Infinity)) a = min(a, L - LIS) // al soltar, quien faltaba llega corriendo
    const v = real - a; q.falta = a === Infinity || v < 0; q.vivo = v - q.tarda * (1 - lim((v - 0.75) / 0.2)); q.fase = null
    if (q.falta || real >= L) continue
    const cuando = E.sabe - a // lo que llevaba en el cristal al saberse la hora
    if (L === Infinity) { if (q.vivo > POSA) q.fase = ((q.vivo - POSA) * q.paso) % LAZO }
    else if (cuando > POSA) { // termina el gesto, o lo deshace si acababa de empezarlo, justo para «¡Listos!»
      const f = ((cuando - POSA) * q.paso) % LAZO, r = max(0.01, L - E.sabe), k = lim((real - E.sabe) / r); q.fase = real < E.sabe ? ((q.vivo - POSA) * q.paso) % LAZO : mix(f, (LAZO - f) < f * 1.4 ? LAZO - 0.001 : 0, k)
    }
  }
}

export function pintaPuertas(e, c, dt) {
  const E = e.entrada || SOLA, real = E.parada ? min(e.ts, SALTA - 0.16) : e.ts, L = E.suelta ?? Infinity
  if (real < 0) { if (E.delante) return pistaDelante(e, c, dt, real, E); e.carrera(c, dt); return }
  // El tiempo de la escena se para justo antes de «¡Listos!» hasta que toque
  const { w, h, quieto } = e, hora = real < L ? min(real, LIS - 0.001) : LIS + real - L, ts = quieto ? (hora < LIS ? 0.9 : hora < YA ? 1.6 : 1.8) : hora, P = (e.reparto ??= reparto(e)); e.hora = hora
  pasos(P, E, real, L)
  // La pista sigue debajo hasta que se cierran las puertas
  if (hora < CIERRA && !e.deGolpe) { if (E.delante) pistaDelante(e, c, dt, real, E); else e.carrera(c, dt); if (hora < 0.02) return }
  // Los corredores se preparan mientras se cierran, uno por fotograma; los de la espera, mientras esperan
  const falta = P.lista.find((q) => !q.peli); if (falta) falta.peli = viste(falta.monta, falta.r); if (quieto) for (const q of P.lista) q.peli ??= viste(q.monta, q.r)
  if (!falta && !quieto && real > 0.7 && L === Infinity) { const q = P.lista.find((x) => !x.rato && ratos.has(x.monta)); if (q) q.rato = vistePausa(q.monta, q.r) }

  // Cámara: se acerca en «¡Listos!» y da un tirón atrás en «¡Ya!»
  const pecho = min(w * (w < h ? 0.97 : 0.94) / P.ancho, (h * (w < h ? 0.56 : 0.53)) / P.alto), zoom = (1 + 0.07 * suave(av(ts, LIS, YA - LIS))) * (1 - 0.05 * suave(av(ts, YA, 0.12))), s = pecho * zoom
  const golpe = P.lista.reduce((a, q) => a + (q.falta ? 0 : tiembla(q.vivo - HIT, 13, 75)), 0), fx = quieto ? 0 : 5 * tiembla(ts - CIERRA, 9, 80) + 3 * golpe + 1.6 * sin(ts * 83) * suave(av(ts, LIS + 0.25, 0.4)) * (ts < YA) + 9 * tiembla(ts - YA, 6, 70), fy = quieto ? 0 : 2.5 * golpe + 6 * tiembla(ts - YA, 6, 54)
  const X0 = w / 2 + fx, Y0 = h * (w < h ? 0.80 : 0.86) + fy
  /** De la escena a la pantalla. `d`: a qué distancia está (1 = en el cristal). */
  const pon = (x, y, d) => [X0 + (x * s) / d, Y0 + (HOR + (y - HOR) / d) * s]
  const abre = quieto ? 0 : fuera(av(ts, YA, 0.13)) * (1 + 0.05 * tiembla(ts - YA - 0.12, 8, 50)), cierra = quieto || e.deGolpe ? 1 : av(ts, 0, CIERRA) ** 1.8
  const HW = P.ancho / 2, HH = P.alto + 40 // media puerta y alto del hueco

  c.save()
  if (cierra < 1) { // hojas que entran desde los lados, tapando la pista
    for (const l of [-1, 1]) { c.save(); c.translate(l * (1 - cierra) * (w / 2 + 40), 0); c.beginPath(); c.rect(l < 0 ? -60 : X0, 0, l < 0 ? X0 + 60 : w, h); c.clip(); fachada(c, e, P, s, X0, Y0, w, h, HW, HH, ts, 0, 1); c.restore() }
    c.restore(); voz(c, e, E, real, w, h, Y0 - HH * s); return
  }
  fachada(c, e, P, s, X0, Y0, w, h, HW, HH, ts, abre, 0)

  // ── Corredores, de lejos a cerca
  const dibuja = P.lista.filter((q) => !q.falta).map((q, i) => {
    const loc = ts >= LIS ? ts : min(q.vivo, q.fase === null && ts < LIS && L < Infinity ? LIS : POSA), llega = quieto ? 1 : lim(loc / HIT), sal = max(0, ts - YA - q.pasa)
    const fondo = 1 + q.f * 0.17, d = quieto ? fondo : mix(4.6, fondo, llega ** 0.85) - (sal > 0 ? min(fondo - 0.02, 2.05 * sal ** 1.32) : 0)
    return { q, i, d, loc: quieto ? (ts < LIS ? 0.95 : ts < YA ? 1.6 : 1.85) : loc, x: q.x }
  }).sort((a, b) => b.d - a.d)
  const pinta = (o) => { if (o.d < 0.07 || !o.q.peli) return; const [x, y] = pon(o.x, -285 * o.q.f * lim((o.d - 0.35) / 0.75), o.d), k = s / o.d; if (y - 700 * k > h + 50) return; c.save(); c.translate(x, y); c.scale(k, k); c.translate(-450, -800); const rato = !quieto && o.q.fase !== null && o.q.rato; if (rato) rato.pinta(c, o.q.fase, e.dpr * k); else o.q.peli.pinta(c, o.loc, e.dpr * k); c.restore() }
  const dentro = dibuja.filter((o) => ts < YA || o.d > 0.985), salidos = dibuja.filter((o) => ts >= YA && o.d <= 0.985)
  c.save(); c.beginPath(); c.rect(X0 - HW * s, Y0 - HH * s, 2 * HW * s, HH * s + 40 * s); c.clip(); dentro.forEach(pinta); c.restore()
  cristales(c, e, P, s, X0, Y0, HW, HH, ts, abre)
  if (ts >= YA && !quieto) rafaga(c, w, h, X0, Y0 + HOR * s, ts - YA)
  salidos.forEach(pinta)

  // Nombres: pegados al cristal, a los pies de cada uno
  const na = quieto ? 1 : av(real, HIT + 0.12, 0.2) * (1 - av(ts, YA - 0.04, 0.1))
  if (na > 0) for (const q of [...P.lista].sort((a, b) => b.f - a.f)) placa(c, e, q, ...pon(q.x, q.f ? -285 * q.f - 668 : 34, 1 + q.f * 0.17), s, P, na, real)
  voz(c, e, E, real, w, h, Y0 - HH * s)

  // La bata del último tapa la cámara, de abajo arriba, y queda la página en blanco
  if (!quieto && ts > TAPA) bata(c, w, h, fuera(av(ts, TAPA, 0.17)), P.lista[0].r.aspecto)
  c.restore()
}

/** Muro, letrero, marco y lo que se ve dentro. `solo`: hoja que entra (el interior va detrás de las puertas cerradas). */
function fachada(c, e, P, s, X0, Y0, w, h, HW, HH, ts, abre, solo) {
  c.save(); c.translate(X0, Y0); c.scale(s, s); const L = X0 / s + 80, T = Y0 / s + 80, B = (h - Y0) / s + 80, HL = HH
  // Muro de paneles
  c.fillStyle = '#5F7790'; c.fillRect(-L, -T, 2 * L, T + 40); c.strokeStyle = '#536A82'; c.lineWidth = 9; c.beginPath(); for (let y = -60; y > -T; y -= 230) { c.moveTo(-L, y); c.lineTo(L, y) } for (let i = 0, x = HW + 200; x < L; x += 360, i++) for (const q of [-1, 1]) { c.moveTo(q * x, 0); c.lineTo(q * x, -T) } c.stroke()
  // Acera, con la línea de salida
  c.fillStyle = '#93A3B2'; c.fillRect(-L, 30, 2 * L, B); raya(c, -L, 30, L, 30, INK, 12)
  c.fillStyle = '#A7B5C2'; c.fill(poli([-HW * 0.98, 38], [HW * 0.98, 38], [HW * 1.6 + 260, 38 + B], [-HW * 1.6 - 260, 38 + B])); c.fillStyle = '#fff'
  const yL = 186, n = 14; for (let i = 0; i < n; i++) for (const f of [0, 1]) if ((i + f) % 2 === 0) { const x0 = -HW * 1.12 + (i * 2.24 * HW) / n, an = (2.24 * HW) / n; c.fillRect(x0, yL + f * 26, an, 26) } c.strokeStyle = INK; c.lineWidth = 7; c.strokeRect(-HW * 1.12, yL, 2.24 * HW, 52)
  // Interior: pasillo en fuga
  c.save(); c.beginPath(); c.rect(-HW, -HL, 2 * HW, HL + 30); c.clip()
  const q = 0.24, y1 = HOR + (-HL - HOR) * q, y2 = HOR + (30 - HOR) * q, xq = HW * q
  c.fillStyle = '#E8EFE6'; c.fillRect(-HW, -HL, 2 * HW, HL + 30); c.fillStyle = '#F6F3EA'; c.fill(poli([-HW, -HL], [HW, -HL], [xq, y1], [-xq, y1])); c.fillStyle = '#C3D3C4'; c.fill(poli([-HW, 30], [HW, 30], [xq, y2], [-xq, y2]))
  for (const l of [-1, 1]) { c.fillStyle = l < 0 ? '#DCE7DA' : '#CFDDCD'; c.fill(poli([l * HW, -HL], [l * xq, y1], [l * xq, y2], [l * HW, 30])); for (const [a, b] of [[0.9, 0.62], [0.52, 0.38]]) { const z = (k, y) => [l * HW * k, HOR + (y - HOR) * k]; c.fillStyle = l < 0 ? '#A9C2A8' : '#9BB59B'; c.fill(poli(z(a, -470), z(b, -470), z(b, 30), z(a, 30))); c.fillStyle = '#E4F3FB'; c.fill(poli(z(a - 0.06, -400), z(b + 0.05, -400), z(b + 0.05, -250), z(a - 0.06, -250))) } }
  c.fillStyle = '#FFFDF2'; for (const [a, b] of [[0.95, 0.74], [0.6, 0.48], [0.4, 0.33]]) c.fill(poli([-HW * 0.26 * a, HOR + (-HL - HOR) * a], [HW * 0.26 * a, HOR + (-HL - HOR) * a], [HW * 0.26 * b, HOR + (-HL - HOR) * b], [-HW * 0.26 * b, HOR + (-HL - HOR) * b]))
  c.strokeStyle = '#A9BDAB'; c.lineWidth = 6; c.beginPath(); for (const [x, y] of [[-HW, -HL], [HW, -HL], [-HW, 30], [HW, 30]]) { c.moveTo(x, y); c.lineTo(x * q, HOR + (y - HOR) * q) } for (const k of [0.8, 0.58, 0.42, 0.31]) { c.moveTo(-HW * k, HOR + (30 - HOR) * k); c.lineTo(HW * k, HOR + (30 - HOR) * k) } c.stroke(); c.fillStyle = '#B9CDBA'; c.fillRect(-xq, y1, 2 * xq, y2 - y1); c.fillStyle = '#7FA08A'; c.fillRect(-xq * 0.72, y1 + (y2 - y1) * 0.2, xq * 1.44, (y2 - y1) * 0.8)
  c.fillStyle = '#C4655A'; c.fillRect(-xq * 0.34, y1 + (y2 - y1) * 0.06, xq * 0.68, (y2 - y1) * 0.1); c.restore()
  // Letrero con el modo y su semáforo
  const H = 168, yS = -HL - 54 - H, luz = e.hora >= YA ? 2 : e.hora >= LIS ? 1 : 0, late = (e.entrada?.espera && !luz && !e.quieto) ? 0.5 + 0.5 * sin(e.t * 7) : 1, an = min(max(2 * HW + 120, 900), w / s - 44)
  pieza(c, rr(-an / 2, yS, an, H, 26), '#C4655A', 13); c.fillStyle = 'rgba(255,255,255,.22)'; c.fill(rr(-an / 2 + 18, yS + 14, an - 36, 18, 9))
  c.font = `900 ${an < 1150 ? 62 : 78}px ${familiaLetra()}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; const tx = { classic: 'CLÁSICO', mir_rank: 'N.º DE ORDEN', survival: 'GUARDIA' }[e.modo] || 'URGENCIAS', wt = c.measureText(tx).width, hay = an - 330 - 48 - 34; if (wt > hay) c.font = `900 ${floor((an < 1150 ? 62 : 78) * hay / wt)}px ${familiaLetra()}`; c.fillText(tx, -an / 2 + 48, yS + H / 2 + 8)
  const xl = an / 2 - 330; pieza(c, rr(xl, yS + 26, 290, H - 52, 58), '#22303d', 10); [['#FF5B4A', '#5b3634'], ['#FFC94D', '#5b4c30'], ['#6FE08A', '#2f5140']].forEach(([on, no], i) => { const x = xl + 58 + i * 87, y = yS + H / 2, act = i === luz, r = 34 * (act ? 1 + 0.14 * (1 - elastico(av(ts, [HIT, LIS, YA][i], 0.4))) : 1); if (act) { const g = c.createRadialGradient(x, y, 10, x, y, 120); g.addColorStop(0, on + round(60 + 110 * late).toString(16).padStart(2, '0')); g.addColorStop(1, on + '00'); c.fillStyle = g; c.fillRect(x - 120, y - 120, 240, 240) } bola(c, x, y, r, no); if (act) { c.save(); c.globalAlpha *= 0.35 + 0.65 * late; bola(c, x, y, r, on); c.restore() } if (act) bola(c, x - 10, y - 11, 8, 'rgba(255,255,255,.8)') }); void wt
  // Lo de los lados, si hay sitio
  for (const l of [-1, 1]) if (L > HW + 330) { const x = l * (HW + 250); pieza(c, poli([x - 88, -110], [x + 88, -110], [x + 66, 40], [x - 66, 40]), '#E8715F', 11); c.save(); c.translate(x, -110); c.rotate(0.05 * tiembla(ts - CIERRA, 5, 30) + 0.12 * l * tiembla(ts - YA, 4, 24)); for (const [a, b, t] of [[-70, -190, -0.5], [70, -190, 0.5], [-26, -270, -0.16], [30, -262, 0.2]]) { const p = new Path2D(); p.moveTo(0, 0); p.quadraticCurveTo(a * 1.5, b * 0.5, a, b); p.quadraticCurveTo(a * 0.2, b * 0.6, 0, 0); pieza(c, p, t < 0 ? '#6E9A72' : '#5F8A62', 9) } c.restore() }
  if (L > HW + 620) { pieza(c, rr(HW + 470, -560, 250, 320, 16), '#4E7FA6', 11); c.font = `900 200px ${familiaLetra()}`; c.textAlign = 'center'; c.fillStyle = '#fff'; c.fillText('H', HW + 595, -392); pieza(c, rr(-HW - 775, -560, 340, 210, 16), '#FFF9F4', 11); c.font = `900 60px ${familiaLetra()}`; c.fillStyle = '#C4655A'; c.fillText('ABIERTO', -HW - 605, -490); c.font = `900 74px ${familiaLetra()}`; c.fillStyle = INK; c.fillText('24 h', -HW - 605, -412) }
  void solo; void abre; c.restore()
  if (solo) cristales(c, e, P, s, X0, Y0, HW, HH, ts, 0)
}

/** Las dos hojas de cristal, con sus marcos. Al abrirse se meten detrás del muro. */
function cristales(c, e, P, s, X0, Y0, HW, HH, ts, abre) {
  c.save(); c.translate(X0, Y0); c.scale(s, s); const HL = HH
  c.save(); c.beginPath(); c.rect(-HW - 4, -HL - 4, 2 * HW + 8, HL + 50); c.clip()
  for (const l of [-1, 1]) {
    const x = l < 0 ? -HW - abre * HW * 0.97 : abre * HW * 0.97, bom = P.lista.reduce((a, q) => a + (q.x * l >= -10 && !q.falta ? tiembla(q.vivo - HIT, 12, 80) : 0), 0) * 5
    c.save(); c.translate(x + bom * 0.4, 0); c.fillStyle = 'rgba(186,222,240,.20)'; c.fillRect(0, -HL, HW, HL + 24)
    c.fillStyle = 'rgba(255,255,255,.13)'; for (const [a, b] of [[0.16, 0.13], [0.36, 0.05]]) c.fill(poli([HW * a, -HL * 0.06], [HW * (a + b), -HL * 0.06], [HW * (a + b + 0.36), -HL * 0.94], [HW * (a + 0.36), -HL * 0.94]))
    const canto = l < 0 ? HW - 5 : 5, zoc = (y, al) => pieza(c, rr(-20, y, HW + 40, al, 0), '#DDE5EC', 9)
    c.save(); c.beginPath(); c.rect(0, -HL, HW, HL + 60); c.clip(); zoc(-HL - 12, 40); zoc(-4, 60); c.restore(); raya(c, canto, -HL + 30, canto, -6, 'rgba(255,255,255,.95)', 7, 4)
    c.restore()
  }
  // El cartel que nadie va a respetar
  if (abre < 0.02) { c.save(); c.translate(-HW + 250, -HL + 96); c.rotate(-0.05 + 0.05 * tiembla(ts - HIT, 5, 30)); pieza(c, rr(-172, -44, 344, 88, 14), '#FFF3CE', 9); c.font = `900 50px ${familiaLetra()}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#C4655A'; c.fillText('NO CORRER', 0, 4); c.restore() }
  c.restore()
  c.strokeStyle = INK; c.lineWidth = 60; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-HW - 8, 34); c.lineTo(-HW - 8, -HL - 8); c.lineTo(HW + 8, -HL - 8); c.lineTo(HW + 8, 34); c.stroke(); c.strokeStyle = '#8CA0B2'; c.lineWidth = 38; c.stroke()
  // El cartel sale volando con la estampida
  if (abre >= 0.02) { const d = ts - YA; c.save(); c.translate(-HW + 250 + 420 * d, -HL + 96 - 900 * d + 1500 * d * d); c.rotate(d * 9); c.scale(1 + d * 1.6, 1 + d * 1.6); pieza(c, rr(-172, -44, 344, 88, 14), '#FFF3CE', 9); c.font = `900 50px ${familiaLetra()}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#C4655A'; c.fillText('NO CORRER', 0, 4); c.restore() }
  c.restore()
}

/** Líneas de velocidad desde el fondo del pasillo y un fogonazo corto. */
function rafaga(c, w, h, x, y, d) {
  const R = Math.hypot(w, h) * 0.62; c.save(); c.translate(x, y); c.globalAlpha = lim(d / 0.08) * (1 - lim((d - 0.55) / 0.25)); c.fillStyle = 'rgba(255,255,255,.55)'
  for (let i = 0; i < 34; i++) { const a = (i / 34) * TAU + ruido(i) * 0.12, f = (d * 2.6 + ruido(i * 3)) % 1, r0 = R * (0.42 + 0.5 * f), r1 = r0 + R * (0.16 + 0.2 * f), g = 0.006 + 0.008 * ruido(i * 5); c.beginPath(); c.moveTo(cos(a) * r0, sin(a) * r0); c.lineTo(cos(a - g) * r1, sin(a - g) * r1); c.lineTo(cos(a + g) * r1, sin(a + g) * r1); c.fill() }
  c.restore(); const f = 1 - lim(d / 0.13); if (f > 0) { c.fillStyle = `rgba(255,255,255,${0.42 * f})`; c.fillRect(-40, -40, w + 80, h + 80) }
}

/** La bata que tapa la cámara: sube arrugándose y lo deja todo blanco. */
function bata(c, w, h, f, a) {
  const y = h * 1.12 - f * (h * 1.36), o = w * 0.05 * (1 - f), p = new Path2D(); p.moveTo(-60, h + 60); p.lineTo(-60, y + h * 0.05); p.bezierCurveTo(w * 0.2, y - h * 0.03 + o, w * 0.32, y + h * 0.08, w * 0.5, y); p.bezierCurveTo(w * 0.68, y - h * 0.07, w * 0.82, y + h * 0.05 - o, w + 60, y - h * 0.02); p.lineTo(w + 60, h + 60); p.closePath()
  pieza(c, p, '#FBF8F6', max(6, w * 0.008)); if (f < 0.96) { const k = min(w, h) / 900; c.save(); c.translate(w * 0.5, y + h * 0.16); c.scale(k, k); raya(c, 0, -30, 0, h / k, '#D7E0E9', 14); bola(c, 60, 130, 26, INK); bola(c, 60, 330, 26, INK); pieza(c, rr(210, 60, 250, 26, 13), a.equipo, 11); c.restore() }
}

// ── Rótulos ────────────────────────────────────────────────────────────
/** Quién es: nombre y cara, y los corazones si es Guardia. */
function placa(c, e, q, x, y, s, P, alfa, real) {
  const no_ = q.falta; if (no_ && (q.r.conectado === false || real < 0.7)) return
  const soy = q.r.id === e.yo, H = lim(s * 78, 19, 34), tope = 318 * s , f = e.quieto ? 1 : elastico(no_ ? av(real, 0.7 + q.tarda, 0.5) : av(q.vivo, HIT + 0.12, 0.5)); if (f <= 0) return
  c.save(); c.translate(x, y + H * 0.2); c.globalAlpha = alfa; c.scale(f, f); const letra = round(H * 0.94) / 2; c.font = `700 ${letra}px ${familiaLetra()}`; let no = soy ? 'Tú' : q.r.nombre; const vida = e.modo === 'survival' ? e.vidas : 0, wv = 0
  while (no.length > 3 && c.measureText(no).width > tope - H - 10) no = no.replace(/…$/, '').slice(0, -1).trimEnd() + '…'
  const W = H * 1.32 + c.measureText(no).width + wv; pildora(c, -W / 2, -H / 2, W, H); c.fillStyle = soy ? '#fff' : no_ ? 'rgba(66,84,102,.92)' : 'rgba(22,33,46,.95)'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = no_ ? '#A9B8C6' : q.r.aspecto.equipo; c.stroke(); if (no_) c.globalAlpha = alfa * 0.55; e.cara(c, q.r, -W / 2 + H / 2, 0, H / 2 - 3); c.globalAlpha = alfa
  if (no_) { const a = e.quieto ? -1 : e.t * 5; c.beginPath(); c.arc(-W / 2 + H / 2, 0, H / 2 - 1, a, a + 1.7); c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = '#FFD27A'; c.stroke() }
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = soy ? INK : '#fff'; c.fillText(no, -W / 2 + H + 2, 0.5)
  for (let i = 0; i < vida; i++) { const r = H * 0.21, k = e.quieto ? 1 : elastico(av(q.vivo, HIT + 0.3 + i * 0.07, 0.45)); if (k > 0 && !no_) { corazon(c, (i - (vida - 1) / 2) * r * 2.7, H * (q.f ? -0.92 : 0.86), r * k + 2.2, INK); corazon(c, (i - (vida - 1) / 2) * r * 2.7, H * (q.f ? -0.92 : 0.86), r * k, '#FF6B5A') } }
  c.restore()
}
/** Un renglón en su pastilla. `gira`: con la rueda de estar cargando. */
function letrero(c, txt, x, y, w, t, gira, alfa) {
  let T = lim(w * 0.019, 13, 21); c.save(); c.globalAlpha *= alfa; c.font = `600 ${T}px ${familiaLetra()}`; const cabe = (w - 24) / (c.measureText(txt).width + T * (gira ? 3.6 : 2)); if (cabe < 1) { T *= cabe; c.font = `600 ${T}px ${familiaLetra()}` }
  const g = gira ? T * 1.6 : 0, W = c.measureText(txt).width + T * 2 + g; pildora(c, x - W / 2, y - T * 0.95, W, T * 1.9); c.fillStyle = 'rgba(22,33,46,.9)'; c.fill()
  if (gira) { c.beginPath(); c.arc(x - W / 2 + T * 1.35, y, T * 0.5, t * 5, t * 5 + 4.2); c.lineWidth = T * 0.17; c.lineCap = 'round'; c.strokeStyle = '#FFD27A'; c.stroke() }
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x + g / 2, y + 0.5); c.restore()
}
/** Lo que se canta arriba y, debajo, la regla del modo o a quién se espera. */
function voz(c, e, E, real, w, h, techo) {
  const ts = e.hora, L = E.suelta ?? Infinity, espera = E.espera != null && real >= E.espera
  const [txt, desde, reloj_] = ts >= YA ? ['¡YA!', YA, ts] : ts >= LIS ? ['¡LISTOS!', LIS, ts] : espera ? (L < Infinity && real >= E.sabe ? ['PREPARADOS', E.sabe, real] : ['UN MOMENTO', E.espera, real]) : E.delante ? (real >= HIT + 0.07 && real < 1.16 ? ['¡PUM!', HIT + 0.07, real] : ['', 0, real]) : ts >= 0.34 ? ['PREPARADOS', 0.34, real] : ['', 0, real]
  if (ts > TAPA + 0.1) return
  const ya = txt === '¡YA!', pum = txt === '¡PUM!', d = reloj_ - desde, hueco = techo - (54 + 168) * (min(w * (w < h ? 0.97 : 0.94) / e.reparto.ancho, (h * (w < h ? 0.56 : 0.53)) / e.reparto.alto)), y = max(h * 0.05, hueco * 0.42), tam = min(w * (ya ? 0.2 : 0.125), h * (ya ? 0.2 : 0.115), ya ? 170 : 104, ya ? 999 : max(34, hueco * 0.52)), k = e.quieto ? 1 : 0.5 + 0.5 * elastico(av(d, 0, 0.5))
  if (txt) { c.save(); c.translate(w / 2, y); if (pum && !e.quieto) c.rotate(-0.07 + 0.05 * tiembla(d, 6, 40)); if (ya && !e.quieto) { c.translate(0, h * 0.10 * suave(av(d, 0, 0.3))); c.scale(1 + 0.5 * av(d, 0.1, 0.6), 1 + 0.5 * av(d, 0.1, 0.6)); c.rotate(-0.05) } c.scale(k, k); c.globalAlpha = av(d, 0, 0.05) * (ya ? 1 - av(d, 0.45, 0.2) : pum ? 1 - av(d, 0.52, 0.14) : 1)
  c.font = `900 ${tam}px ${familiaLetra()}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = tam * 0.24; c.strokeText(txt, 0, tam * 0.07); c.strokeText(txt, 0, 0); c.fillStyle = INK; c.fillText(txt, 0, tam * 0.07); c.fillStyle = ya ? '#FFD27A' : txt === '¡LISTOS!' ? '#FFE9B8' : pum ? '#FF9B82' : '#fff'; c.fillText(txt, 0, 0); c.restore() }
  const debajo = espera && ts < LIS ? E.msj : e.regla
  if (!ya && debajo) letrero(c, debajo, w / 2, y + tam * 0.86, w, e.t, espera && L === Infinity, suave(av(real, 0.45, 0.25)))
}
