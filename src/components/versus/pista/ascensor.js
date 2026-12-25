/* ════════════════════════════════════════════════════════════════════════
   «El ascensor»: el podio de Versus.

   El último llega tarde y se come la puerta. Los demás suben apretados; en cada planta una
   flecha va saltando de cabeza en cabeza, se para en uno y un guante con muelle lo echa a una
   sala donde le pasa algo: hay siete, y en cada una toca, tira o se agarra a lo que hay. Quien
   gana llega a la azotea, salta a por la copa que trae un helicóptero y se va colgando de ella.
   Al final la cámara se aleja y se ve el edificio entero, con cada uno a lo suyo: ese es el podio.
   Una placa con su nombre señala siempre a cada uno, como en las muertes, y el puesto va en el hueco.

   Las escenas son Lottie (public/lottie/versus/ascensor). Aquí se decide quién va a cada una,
   cuándo, y por dónde mira la cámara. Salen todos, no solo tres. Todo depende del segundo `ts`,
   así que se puede saltar, congelar o adelantar.

   En los empates no se apila a nadie: la planta se ensancha. Quien entra empuja a la fila y la fila empuja
   la pared; en la planta baja llegan de la calle y hacen cola. Cada uno tiene siempre SEP para él.

   Medidas: las de las salas (2000 × 880, el médico mide 614). El suelo de la calle es y = 0 y
   hacia arriba es negativo. El hueco del ascensor va de −640 a −20; las salas, de 0 a 2000.

   El prototipo está en LAB/versus/ascensor.js. Los tipos, en ascensor.d.ts.
═══════════════════════════════════════════════════════════════════════════ */
import { familiaLetra } from '@/lib/animaciones/lienzo'
import { hayTrajes, trae, trajeDe, traeTrajes } from './ficheros.js'
import { Pelicula } from './lienzo.js'
import { lim, av, suave, mix, ruido, elastico, TAU, MEDALLA, pildora, aspectoDe, botDe } from './medico.js'

const { sin, cos, PI, max, min, abs, floor, round, exp, log } = Math
const INK = '#2c3e50', AN = 2000, AL = 880, F = 950, PIE = 80, HX = -330, CAB = 560 // PIE: lo que hay del borde de abajo de la sala a los pies
// La gente de más: lo que ocupa cada uno, lo que se deja hasta la pared, dónde cae quien entra (en la azotea y en las salas: a la derecha de lo que pasa en cada una, para no taparlo), dónde empieza la cola de abajo y cada cuánto entran
const SEP = 310, MARGEN = 245, CAE_AZ = 1440, COLA = 1270, PRISA = 0.2, CAE = (sala) => (sala === 'biblioteca' ? 2085 : 1755)
const fuera = (x) => 1 - (1 - lim(x)) ** 3, muelle = (d, k = 7, w = 22) => (d <= 0 ? 0 : exp(-d * k) * cos(d * w))

// ── Los ficheros ───────────────────────────────────────────────────────
const NOMBRES = ['urgencias', 'archivo', 'cafeteria', 'laboratorio', 'radiologia', 'biblioteca', 'quirofano', 'azotea', 'pasajero-1', 'pasajero-2', 'pasajero-3', 'elegido', 'ganador', 'graba', 'salta', 'guante']
// Los que llegan tarde con el último, cada uno a su manera (tarde.py). El segundo es el que se enseña con «reducir movimiento»
const TARDE = { rodillas: 4.2, pataleta: 2.7, llora: 3.2, ahogo: 3.6, nube: 3.0, reloj: 5.0 }
NOMBRES.push(...Object.keys(TARDE).map((n) => `tarde-${n}`))
const textos = new Map(), pidiendo = new Map()
/** Las escenas que pueden salir con esa gente, acabe como acabe. Con dos, una cuarta parte de lo que pesan todas. */
export function escenasPara(cuantos) {
  if (cuantos > 3) return NOMBRES
  const l = ['azotea', 'urgencias', 'pasajero-1', 'pasajero-2', 'ganador', 'guante', 'salta']
  return cuantos < 3 ? l : [...l, 'quirofano', 'elegido', 'pasajero-3', ...Object.keys(TARDE).map((n) => `tarde-${n}`)]
}
const una = (n) => { if (textos.has(n)) return null; if (!pidiendo.has(n)) pidiendo.set(n, trae(`ascensor/${n}`).then((t) => { textos.set(n, t) }).finally(() => pidiendo.delete(n))); return pidiendo.get(n) }
export const Ascensor = {
  /** Están las escenas que hacen falta. Sin ellas, el final lo cuenta el de antes (ascensorDibujado.js). */
  tiene(cuantos) { return hayTrajes() && escenasPara(cuantos).every((n) => textos.has(n)) },
  /** Trae las escenas. Conviene pedirlas con la partida en marcha: pesan como una foto grande. */
  prepara(cuantos) { return Promise.all([traeTrajes(), ...escenasPara(cuantos).map(una)]) },
}
const COL_MED = { 1: ['#E9BC45', '#C8962C'], 2: ['#B4BCC6', '#8A94A1'], 3: ['#D0905F', '#A96C41'] }
/** Una escena con la ropa de alguien puesta. */
function peli(nombre, j, puesto) {
  const bot = botDe(j), a = aspectoDe(j.id, j.orden, bot), t = trajeDe(bot), m = COL_MED[puesto]
  return new Pelicula(JSON.parse(textos.get(nombre)), { traje: t, medalla: m ? {} : null, colores: { equipo: a.equipo, equipoSombra: a.equipoSombra, piel: a.piel, pielSombra: a.pielSombra, pelo: a.pelo, ...t?.colores, medalla: (m || ['#9AA7B4'])[0], medallaSombra: (m || [0, '#76838F'])[1] } })
}

// ── Guion ──────────────────────────────────────────────────────────────
// Cuándo ha pasado ya lo gracioso de cada sala (en su propio tiempo): entonces la cámara se va
const REMATE = { urgencias: 2.3, archivo: 3.8, cafeteria: 3.65, laboratorio: 3.7, radiologia: 3.5, biblioteca: 3.3, quirofano: 4.1 }
// Con mucha gente, en las plantas de abajo se va antes: con el primer golpe basta, y al final se les ve a todos
const GOLPE = { archivo: 3.05, cafeteria: 2.9, laboratorio: 3.1, radiologia: 2.35, biblioteca: 2.6 }
const MEDIAS = ['radiologia', 'laboratorio', 'biblioteca', 'cafeteria', 'archivo']
/** `grupos` va del último al primero; los empatados bajan juntos. */
export function guionAscensor(grupos) {
  const n = grupos.length, vel = n <= 4 ? 1.2 : n <= 6 ? 1.36 : 1.5, rul = n <= 4 ? 0.85 : n <= 6 ? 0.62 : 0.42
  // Las salas de en medio salen barajadas con los jugadores: a todos les toca el mismo reparto, mire quien mire, y cambia de una partida a otra
  let sem = 7; for (const j of grupos.flatMap((g) => g.gente.map((q) => String(q.id + q.nombre))).sort()) for (const x of j) sem = (sem * 31 + x.charCodeAt(0)) % 99991
  const medias = MEDIAS.map((s, i) => [ruido(sem + i * 17), s]).sort((a, b) => a[0] - b[0]).map((x) => x[1])
  const tardes = Object.keys(TARDE).map((s, i) => [ruido(sem + i * 23 + 5), s]).sort((a, b) => a[0] - b[0]).map((x) => x[1])
  const salaDe = (i) => (i === 0 ? 'urgencias' : i === n - 2 ? 'quirofano' : medias[(i - 1) % medias.length])
  const plantas = [], planos = [], de = grupos.map((g) => g.gente.length - 1), cola = (i) => max(0, de[i] - 1) * PRISA + (i || !de[0] ? 0 : 0.9) // abajo, un rato más: que se vea cómo se lo toman
  const anchos = de.map((q, i) => max(AN, q ? (i === n - 1 ? CAE_AZ : i ? CAE(salaDe(i)) : COLA) + SEP * (q - 1) + MARGEN : 0)), ancho = max(...anchos)
  if (n > 1) {
    plantas.push({ sala: 'urgencias', abre: -9, echa: 0.12, cierra: 0.12 + 0.78 / vel - 0.27 }); planos.push({ t: -9, sala: 0 })
    let t = 0.12 + REMATE.urgencias / vel + cola(0); plantas[0].deja = t
    for (let i = 1; i < n - 1; i++) {
      const sala = salaDe(i), llega = t + 0.30, r = i === n - 2 ? max(rul, 0.7) * 1.25 : rul, toca = llega + 0.08 + r, echa = toca + 0.36, queda = n > 5 && i < n - 4 ? GOLPE[sala] : REMATE[sala]
      plantas.push({ sala, sale: max(plantas[i - 1].cierra + 0.2, llega - 1.15), llega, abre: llega + 0.04, gira: llega + 0.06, toca, echa, cierra: echa + 0.42 })
      planos.push({ t: t, cabina: true, dur: 0.46 }, { t: echa + 0.04, sala: i, dur: 0.5 }); t = echa + queda / vel + cola(i); plantas[i].deja = t
    }
    const sale = t + 0.24, llega = sale + 1.1; planos.push({ t, cabina: true, dur: 0.5 })
    plantas.push({ azotea: true, sale, llega, abre: llega + 0.06, echa: llega + 0.2 })
  } else plantas.push({ azotea: true, abre: 0.3, echa: 0.45, llega: 0 })
  plantas.forEach((p, i) => { p.ancho = anchos[i]; p.entran = Array.from({ length: de[i] }, (_, q) => p.echa + (p.azotea ? 0.35 : 0.16) + PRISA * q) })
  const cima = plantas.at(-1), g0 = cima.echa; planos.push({ t: g0 - 0.12, azotea: true, dur: n > 1 ? 0.7 : 0.01 })
  cima.vel = 1.12; const titulo = g0 + 3.72 / cima.vel, lejos = titulo + 0.95
  return { n, vel, ancho, tardes, plantas, planos, cima, titulo, lejos, fin: lejos + 1.7, medias, nadie: n < 2, dentro: grupos.flatMap((g, i) => (i || n < 2 ? g.gente.map((j) => ({ j, i })) : [])), pelis: new Map(), cola: null }
}
/** El tiempo dentro de una escena: la entrada va algo más deprisa cuantos más sois; el bucle, a su ritmo. */
const dentroDe = (g, p, ts) => { const d = ts - p.echa, b = p.desde ?? 4, v = p.vel || g.vel; return d <= 0 ? 0 : d * v < b ? d * v : b + (d - b / v) }
// ── Los empatados ──────────────────────────────────────────────────────
/** En las salas unos caen del guante grabándolo todo (`graba`) y otros entran corriendo (`salta`), como en la azotea. Los de la calle también corren, pero no están para fiestas (`tarde-…`). */
const corre = (g, i, q) => i === 0 || i === g.n - 1 || q % 2 === 1
const TOCA = (c) => (c ? 0.8 : 0.72) // cuándo se para, en el tiempo de su escena
/** Lo que le queda por recorrer de más: los dibujos están hechos para caer en x = 1560, y según la sala hay que llegar más lejos. */
const deMas = (p, c, l) => (p.azotea ? 0 : (CAE(p.sala) - 1560) * (1 - suave(lim(l / TOCA(c)))))
/** Lo que ha empujado ya a la fila el que entra el `q`: de 0 a 1, desde que la toca, y con el rebote de todos. */
function empuje(g, i, q, ts) {
  const p = g.plantas[i], c = corre(g, i, q), l = (ts - p.entran[q]) * (p.azotea ? 1 : g.vel); if (l <= 0) return 0
  const falta = (c ? 1840 * (1 - lim(l / 0.8)) : 80 * (1 - fuera((l - 0.72) / 0.36)) + 1772 * (1 - lim(l / 0.72)) ** 1.45) + deMas(p, c, l), d = l - TOCA(c) + 0.04
  return lim(1 - falta / SEP) + (d > 0 ? 0.17 * exp(-d * 6.5) * sin(d * 19) : 0)
}
/** Dónde está cada uno. Arriba, el último en entrar es el que queda más cerca de la puerta. */
function puestos(g, i, ts) {
  const p = g.plantas[i], n = p.entran.length, x = new Array(n); let s = 0
  if (i === 0 && g.n > 1) { for (let q = 0; q < n; q++) { const d = q + 1 < n ? (ts - p.entran[q + 1]) * g.vel - 0.76 : 0; x[q] = COLA + SEP * q - (d > 0 ? 34 * exp(-d * 6) * sin(d * 17) : 0) } return x }
  for (let q = n - 1; q >= 0; q--) { x[q] = (p.azotea ? CAE_AZ : CAE(p.sala)) + SEP * s; s += empuje(g, i, q, ts) }
  return x
}
/** Hasta dónde llega la sala ahora mismo: la pared cede cuando la fila la toca. */
const pared = (g, i, ts, x) => (i === 0 ? g.ancho : g.plantas[i].ancho > AN && x.length ? max(AN, x[0] + MARGEN) : AN)
const abierta = (p, ts) => fuera(av(ts, p.abre, 0.16)) * (p.cierra === undefined ? 1 : 1 - av(ts, p.cierra, 0.27) ** 1.6)
function yCabina(g, ts) {
  let y = g.nadie ? -F : 0
  g.plantas.forEach((p, i) => { if (p.sale !== undefined && ts > p.sale) y = mix(y, -i * F, suave(av(ts, p.sale, p.llega - p.sale))) })
  return y
}
/** Qué escenas salen en este final y con quién: clave, fichero, persona y puesto. */
export function repertorio(g, grupos) {
  const l = [], pon = (k, n, j, p) => l.push([k, n, j, p])
  grupos.forEach((q, i) => { const p = g.plantas[i]; pon(`s${i}`, p.sala || 'azotea', q.gente[0], q.puesto); if (i === 0 || g.nadie) g.dentro.forEach(({ j }, k) => pon('p' + j.id, `pasajero-${(k % 3) + 1}`, j)); if (i === 1 || g.nadie) pon('guante', 'guante', q.gente[0]) })
  grupos.forEach((q, i) => { q.gente.forEach((j, k) => { if (i) pon('e' + j.id, i === g.n - 1 ? 'ganador' : 'elegido', j); if (k) pon(`c${i}-${k}`, !i && !g.nadie ? `tarde-${g.tardes[(k - 1) % g.tardes.length]}` : corre(g, i, k - 1) ? 'salta' : 'graba', j, q.puesto) }) })
  return l
}
/** Cada escena se prepara un poco antes de hacer falta, de una en una, para no dar tirones. */
function prepara(e, g, grupos) {
  g.cola ??= repertorio(g, grupos)
  const haz = ([k, n, j, p]) => { if (!g.pelis.has(k)) g.pelis.set(k, peli(n, j, p)) }
  if (e.quieto) { g.cola.forEach(haz); g.cola.length = 0 } else if (g.cola.length && ((g.turno = (g.turno || 0) + 1) < 12 || g.turno % 3 === 0)) haz(g.cola.shift())
  return (k, sinPrisa) => { let p = g.pelis.get(k); if (!p) { if (sinPrisa) return null; const q = g.cola.find((x) => x[0] === k); if (!q) return null; haz(q); p = g.pelis.get(k) } return p }
}

// ── Dibujo de lo que no es Lottie, con el mismo trazo ──────────────────
const rr = (x, y, w, h, r = 0) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p }
function pieza(c, p, col, borde = 11) { if (borde) { c.strokeStyle = INK; c.lineWidth = borde * 2; c.lineJoin = 'round'; c.stroke(p) } c.fillStyle = col; c.fill(p) }
const caja = (c, x, y, w, h, col, r = 0) => { c.fillStyle = col; if (r) c.fill(rr(x, y, w, h, r)); else c.fillRect(x, y, w, h) }
const bola = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill() }
const raya = (c, x1, y1, x2, y2, col, w, borde = 0) => { c.lineCap = 'round'; for (const [q, l] of borde ? [[INK, w + borde * 2], [col, w]] : [[col, w]]) { c.strokeStyle = q; c.lineWidth = l; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke() } }
const letras = (c, t, x, y, tam, col, peso = 900, al = 'center') => { c.font = `${peso} ${tam}px ${familiaLetra()}`; c.textAlign = al; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(t, x, y) }

// ── La cámara ──────────────────────────────────────────────────────────
/** En el móvil, cuando hay fila: hasta su final, sin que nadie se quede pequeño. Lo que no quepa se ve pasando la cámara. */
const conFila = (w, W, desde, s, menos) => ({ s: lim(w / (W + 70 - desde), s * menos, s), cx: W + 70 })
/** La misma vista, contada desde otro punto. Entre dos vistas, ese punto va derecho de un sitio al otro de la pantalla; los demás, según cambia la escala, pueden pasarse y volver. */
const desde = (q, cx, cy) => ({ cx, cy, ax: q.ax + (cx - q.cx) * q.s, ay: q.ay + (cy - q.cy) * q.s, s: q.s })
/** El edificio entero en un alto de `h`. En ancho, al lado del titular; o debajo, si así cabe más grande. */
function lejana(g, w, h0, m, movil, techo, arriba) {
  const h = h0 - (g.cima.entran.length ? (movil ? 60 : 36) : 0) // con empate arriba, el neón va por encima de los nombres
  const alto = m * F + 1230, sH = ((h - techo) * 0.97) / alto, B = g.ancho + 784
  if (movil) return { s: min(sH, (w - 14) / (B + 30)), ax: w / 2 }
  const s = min(sH, max((0.52 * w) / B, min(((h - arriba) * 0.97) / alto, (w - 60) / (B + 60)))); return { s, ax: min(w * 0.7, w - 30 - (B * s) / 2) }
}
export function camara(e, g, ts, m) {
  // Lo que hay encima (escenario.ts): el titular, que en ancho va a un lado y no quita alto, y por abajo los mandos y los resultados que asoman
  const { w, h, encima: { arriba, abajo } } = e, movil = w < 600, techo = movil ? min(arriba, h * 0.34) : 0, yRoof = -m * F
  // Cada plano: qué punto del mundo va al centro (cx, cy), en qué sitio de la pantalla cae (ax, ay) y a qué escala
  // En ancho se ve el edificio de lado a lado (y la fila que haya) y la cámara solo sube; en el móvil no cabe, y la sigue
  const sC = movil ? w / 1750 : min(h / 2250, w / (AN + 1000)), sS = w / 1900, deLado = (W, s) => ({ cx: (W - 640) / 2, ax: w / 2 + min(40, w * 0.025), s: min(s, w / (W + 1000)) })
  const alSuelo = (cy, s) => min(cy, (h / 2 - h * (movil ? 0.8 : 0.86)) / s) // en las plantas de abajo, sin enseñar más calle de la cuenta
  let yCab = 0; for (let i = 0; i < 5; i++) yCab += yCabina(g, ts - i * 0.035) / 5
  const plano = (p) => {
    if (p.cabina) { const cy = alSuelo(yCab - 442, sC); return movil ? { cx: -40, cy, ax: w / 2, ay: h / 2, s: sC } : { ...deLado(AN, sC), cy, ay: h / 2 } }
    if (p.azotea) {
      const L = g.cima.entran, W = CAE_AZ + SEP * (L.length - 1) + MARGEN, f = L.length ? suave(av(ts, L[0] + 0.45, L.length * PRISA + 0.5)) : 0, cy = yRoof - 80
      if (!movil) return { ...deLado(mix(AN, max(AN, W), f), h / 2100), cy, ay: min(h * 0.955, h - 76) } // por encima de los mandos
      const s = min(w / 1750, (h - techo) / 1420), v = conFila(w, W, 330, s, 0.5); return { cx: mix(620, v.cx, f), cy, ax: mix(w / 2, w, f), ay: min(h * 0.955, (h + techo) / 2 + 1420 * s * 0.42), s: mix(s, v.s, f) }
    }
    const i = p.sala, d = ts - g.plantas[i].echa, L = g.plantas[i].entran, W = (i ? CAE(g.plantas[i].sala) : COLA) + SEP * (L.length - 1) + MARGEN, f = L.length > 1 ? suave(av(ts, L[0] + 0.5, (L.length - 1) * PRISA + 0.75)) : 0
    if (!movil) { const q = deLado(mix(AN, max(AN, W + (i ? 0 : 330)), f), sC); return { ...q, cy: alSuelo(-i * F - 442 + min(0, yCab + i * F) * 0.65, q.s), ay: h / 2 } } // si la cabina ya sube, entre las dos
    const v = conFila(w, W, i ? (g.plantas[i].sala === 'archivo' ? 420 : 560) : 640, sS, 0.6), s = mix(sS, v.s, f), cx = i ? mix(420, 1000, suave(av(d, 0.5, 0.9))) : mix(1000, 260, suave(av(d, 0.1, 0.55))); return { cx: mix(cx, v.cx, f), cy: alSuelo(-i * F - 442, s), ax: mix(w / 2, w, f), ay: h / 2, s }
  }
  const P = g.planos; let k = 0; while (k + 1 < P.length && ts >= P[k + 1].t) k++
  let q = plano(P[k]); if (k > 0) { const f = suave(av(ts, P[k].t, P[k].dur)); if (f < 1) { const a = plano(P[k - 1]); q = { cx: mix(a.cx, q.cx, f), cy: mix(a.cy, q.cy, f), ax: mix(a.ax, q.ax, f), ay: mix(a.ay, q.ay, f), s: exp(mix(log(a.s), log(q.s), f)) } } }
  const le = suave(av(ts, g.lejos, g.fin - g.lejos))
  const L = lejana(g, w, h - abajo, m, movil, techo, arriba)
  // Desde la azotea: si no, a medio camino se mete detrás del titular
  const alt = -mix(q.cy, 0, le) // cuánto se ha subido, para el cielo
  if (le > 0) { const a = desde(q, 620, yRoof), f = desde({ cx: (g.ancho - 640) / 2, cy: 0, ax: L.ax, ay: h - abajo - 60 * L.s - (movil ? 6 : 12), s: L.s }, 620, yRoof); q = { ...a, ax: mix(a.ax, f.ax, le), ay: mix(a.ay, f.ay, le), s: exp(mix(log(a.s), log(f.s), le)) } }
  // Sacudidas: el portazo, el guante, la explosión…
  let gx = 0, gy = 0
  if (!e.quieto) g.plantas.forEach((p, i) => { const pe = g.pelis.get('s' + i); if (!pe || ts < p.echa || ts > p.echa + 7) return; const l = dentroDe(g, p, ts); for (const x of pe.golpes) { const d = l - x.t; if (d > 0 && d < 0.6) { const a = x.f * 5.5 * exp(-d * 8) * (1 - le); gx += a * sin(d * 74 + 1); gy += a * cos(d * 61) } } if (p.toca) { const d = ts - p.echa; if (d > -0.02 && d < 0.4) gx += 7 * exp(-max(0, d) * 9) * sin(d * 70 + 1) }
    // Abajo, las rodillas al suelo, el salto de la pataleta…
    if (!i && ts < p.deja) p.entran.forEach((t0, q) => { const l = (ts - t0) * g.vel; for (const x of g.pelis.get(`c0-${q + 1}`)?.golpes ?? []) { const d = l - x.t; if (d > 0 && d < 0.5) gy += x.f * 5 * exp(-d * 9) * cos(d * 58) } })
    // Cada empujón que mueve la pared
    if (i && p.ancho > AN) p.entran.forEach((t0, q) => { const d = ts - t0 - 0.6 / g.vel; if (q && d > 0 && d < 0.4) gx += 4.5 * exp(-d * 10) * sin(d * 66) * (1 - le) }) })
  return { ...q, ax: q.ax + gx, ay: q.ay + gy, alt: alt * q.s, le, movil, techo }
}

// ── La escena ──────────────────────────────────────────────────────────
export function pintaAscensor(e, c, otra) {
  // Mientras llegan las escenas, a oscuras: quien espera es FinalVersus.tsx
  if (!e.guion || !(e.guion.listo ||= Ascensor.tiene(e.grupos.reduce((a, q) => a + q.gente.length, 0)))) { c.fillStyle = '#1b2836'; c.fillRect(0, 0, e.w, e.h); return }
  const { w, h, t, quieto } = e, g = e.guion, G = e.grupos, n = g.n, ts = quieto ? g.fin + 1 : e.ts, m = max(1, n - 1), dame = prepara(e, g, G)
  const k = camara(e, g, ts, m), { s, le } = k, señala = (...a) => apunta(e, g, k, c, ...a); g.marcas = []
  const X = (x) => k.ax + (x - k.cx) * s, Y = (y) => k.ay + (y - k.cy) * s, S = e.dpr * s
  const mundo = () => c.setTransform(S, 0, 0, S, e.dpr * (k.ax - k.cx * s), e.dpr * (k.ay - k.cy * s)), pantalla = () => c.setTransform(e.dpr, 0, 0, e.dpr, 0, 0)
  const ve = (y0, y1) => Y(y1) > -20 && Y(y0) < h + 20, yC = yCabina(g, ts), yR = -m * F

  cielo(c, e, w, h, k, ts, g)
  if (ts > g.titulo - 0.2) e.fuegos(c, min(ts - g.titulo + 0.2, 13.5) + (quieto ? 0 : 0), 0)
  mundo(); if (ve(-900, 600)) calle(c, t, k, w, g.ancho - AN + (g.plantas[0].entran.length && !g.nadie ? 330 : 0))

  // ── Edificio
  pieza(c, rr(-712, yR - 4, g.ancho + 784, m * F + 14, 10), '#5B7088', 13)
  for (let i = 0; i < m; i++) {
    const y = -i * F; if (!ve(y - F, y + 20)) continue
    const p = g.plantas[i], xs = g.nadie ? [] : puestos(g, i, quieto ? 1e4 : ts), W = g.nadie ? g.ancho : pared(g, i, ts, xs), cierra = () => { bordes(c, y, W, !i && xs.length); if (i && !g.nadie) { if (p.ancho > AN) corredera(c, g, i, ts, y, W); if (g.ancho > W + 1) fachada(c, y, W, g.ancho, i) } }
    if (i && !g.nadie && g.ancho > W + 1) caja(c, W, y - AL, g.ancho - W, AL, '#5B7088')
    c.save(); c.translate(0, y - AL); c.beginPath(); c.rect(-4, 0, W + 4, AL); c.clip()
    if (g.nadie) { caja(c, 0, 0, W, AL, '#2b3a4a'); c.restore(); cierra(); continue }
    /** Los empatados. Los de abajo vienen de la calle: suben la rampa y se ponen a la cola. */
    const fila = () => { const n = xs.length; for (let k = 0; k < n; k++) { const q = i ? k : n - 1 - k, co = dame(`c${i}-${q + 1}`), d = ts - p.entran[q], lo = co.desde, ritmo = 0.92 + 0.045 * ((q * 3) % 5), tt = quieto ? (i ? co.dura - 0.6 - 0.23 * q : TARDE[g.tardes[q % g.tardes.length]]) : d * g.vel < lo ? d * g.vel : lo + (d - lo / g.vel) * ritmo; if (d <= 0 && !quieto) continue; c.save(); if (i === 0) { const lejos = 1840 * (1 - (quieto ? 1 : lim((d * g.vel) / 0.8))); c.translate(xs[q] - 350, PIE * lim((xs[q] + lejos - g.ancho) / 380)) } else { const co = corre(g, i, q), x = xs[q] - (quieto ? 0 : deMas(p, co, d * g.vel)); c.translate(x - (co ? 1440 : 1620), co ? -300 : 0) } co.pinta(c, tt, S); señala(co, G[i].gente[q + 1], i, xs[q]); c.restore() } }
    // Todas las salas, en cada fotograma: por turnos se notaba que iban a la tercera parte de ritmo que la azotea
    const pe = dame('s' + i), l = (p.desde = pe.desde, dentroDe(g, p, ts)); pe.pinta(c, quieto ? pe.dura - 0.4 : l, S); if (quieto || ts >= p.echa) señala(pe, G[i].gente[0], i, 0)
    if (W > AN + 1) alarga(c, p.sala, W, t)
    if (i) fila()
    // A oscuras hasta que se abre la puerta: parpadea el tubo y se enciende
    if (i > 0) { const d = ts - p.abre, luz = quieto || d > 0.34 ? 1 : d < 0 ? 0 : floor(d * 26) % 3 === 1 ? 0.25 : 0.75; if (luz < 1) { c.fillStyle = `rgba(16,25,35,${0.74 * (1 - luz)})`; c.fillRect(-4, 0, W + 4, AL) } }
    c.restore(); cierra()
    if (!i && xs.length) { entrada(c, g, ts, y, quieto); c.save(); c.translate(0, y - AL); c.beginPath(); c.rect(-4, 0, W + 4000, AL + PIE + 60); c.clip(); fila(); c.restore() }
  }
  hueco(c, g, ts, t, yC, yR, m, ve)
  if (ve(yR - 1900, yR + 60)) azotea(c, e, g, ts, t, yR, G, dame, S, señala)
  cabina(c, e, g, ts, t, yC, G, dame, S, señala)
  // Puertas de planta, que suben y bajan
  for (let i = 0; i <= m; i++) {
    const p = i === m ? (g.nadie ? g.cima : g.plantas[m]) : g.nadie ? null : g.plantas[i], y = -i * F - PIE; if (!p || !ve(y - F, y + 100)) continue
    const ab = quieto ? 0.94 : abierta(p, ts), reb = i === 0 ? 9 * muelle(ts - p.echa - 0.78 / g.vel, 8, 40) : 0
    c.save(); c.beginPath(); c.rect(-60, y - 700, 90, 720); c.clip(); pieza(c, rr(-34 + reb, y - 700 - 690 * ab, 30, 700, 5), '#C9D3DD', 9); c.restore()
    pieza(c, rr(-46, y - 760, 54, 62, 10), '#7D91A5', 9); bola(c, -19, y - 729, 12, ab > 0.05 ? '#FFD27A' : '#33475a')
  }
  // El guante pasa por la puerta abierta
  g.plantas.forEach((p, i) => { const d = ts - p.echa + 0.05; if (p.toca && d > 0 && d < 0.62) { c.save(); c.translate(HX - CAB / 2 + 4, -i * F - PIE - 300 - 210); dame('guante').pinta(c, d, S); c.restore(); if (d < 0.2) estallido(c, HX + 190 + 500 * d, -i * F - PIE - 330, d / 0.2) } })
  pantalla()
  insignias(c, e, g, ts, G, X, Y, s, m); etiquetas(c, e, g, ts, k, X, Y, yC)
  if (le < 1) panel(c, e, g, ts, G, k, 1 - suave(av(ts, g.titulo - 0.5, 0.25)))
  if (quieto && !otra) pintaAscensor(e, c, true) // el neón se coloca según los nombres: en una foto fija hacen falta dos pasadas
}
function bordes(c, y, W, puerta) { raya(c, 0, y - AL, W, y - AL, INK, 10); raya(c, 0, y, W, y, INK, 10); raya(c, W + 2, y - AL, W + 2, puerta ? y - PIE - 660 : y, INK, 10) }

// ── Las plantas que se ensanchan ───────────────────────────────────────
// Los colores de cada sala (los de LAB/versus/ascensor/*.py): pared, zócalo, suelo, alto del zócalo y su junta. Y lo que se corta en el borde: desde qué altura y de qué color se remata
const PAREDES = {
  urgencias: ['#E6EFE4', '#C9DBC4', '#A5B8A0', 250, '#FFFFFF'], archivo: ['#EFE3D3', '#DECBB4', '#B99C7C', 250, '#FFF8EE', 104, '#8A6A4A'], cafeteria: ['#FCE8DF', '#F2CDBF', '#D9A58F', 230, '#FFFFFF', 552, '#8A5A38'],
  laboratorio: ['#EAF1F7', '#D2DFEA', '#AFC0CE', 250, '#FFFFFF', 634, '#C9D6E2'], radiologia: ['#5C7892', '#4E687F', '#93A7B9', 250, '#6E89A2'], biblioteca: ['#F6E6D2', '#E6CDB0', '#C99B6D', 250, '#D9B994', 42, '#7A4B30'], quirofano: ['#D3E8E1', '#A9CFC3', '#8FB5AA', 260, '#7FB0A2'],
}
const PISO = AL - PIE
/** Lo que la sala tiene de más, de AN a W: la misma pared, con sus cosas colgadas. */
function alarga(c, sala, W, t) {
  const [pa, zo, su, al, ju, remate, col] = PAREDES[sala], x = AN - 3, w = W - x
  caja(c, x, 0, w, PISO - al, pa); if (sala === 'quirofano') { c.fillStyle = 'rgba(255,255,255,.6)'; for (let q = x + 80; q < W; q += 104) c.fillRect(q, 0, 6, PISO - al); for (let q = 60; q < PISO - al; q += 88) c.fillRect(x, q, w, 6) }
  caja(c, x, PISO - al, w, al - 26, zo); caja(c, x, PISO - al - 6, w, 12, ju); caja(c, x, PISO - 26, w, PIE + 30, su); // cada franja en su sitio: si se pisan, se nota la junta
   caja(c, x, PISO - 29, w, 7, INK)
  if (remate) pieza(c, rr(AN - 16, remate, 26, PISO - 22 - remate, 5), col, 8)
  for (let i = 0, q = AN + 150; q < W; i++, q += 470) COLGADO[(i + sala.length) % COLGADO.length](c, q, t)
}
const COLGADO = [
  // Un reloj en hora
  (c, x) => { const d = new Date(), m = d.getMinutes() / 60, h = (d.getHours() + m) / 12; bola(c, x + 100, 150, 92, INK); bola(c, x + 100, 150, 80, '#FFF9F4'); for (let i = 0; i < 12; i++) bola(c, x + 100 + 64 * sin((i * PI) / 6), 150 - 64 * cos((i * PI) / 6), i % 3 ? 4 : 7, INK); raya(c, x + 100, 150, x + 100 + 36 * sin(h * TAU), 150 - 36 * cos(h * TAU), INK, 11); raya(c, x + 100, 150, x + 100 + 56 * sin(m * TAU), 150 - 56 * cos(m * TAU), INK, 8); bola(c, x + 100, 150, 9, '#E8715F') },
  // Una ventana, de noche
  (c, x) => { pieza(c, rr(x, 48, 250, 250, 12), '#FFF9F4', 10); caja(c, x + 16, 64, 218, 218, '#2F4A66', 5); for (let i = 0; i < 6; i++) bola(c, x + 34 + ((i * 71) % 190), 84 + ((i * 47) % 90), 3.5, '#DFE8F2'); for (const [a, h] of [[16, 70], [72, 112], [130, 58], [176, 92]]) { caja(c, x + a, 282 - h, 54, h, '#1F3246'); caja(c, x + a + 12, 296 - h, 10, 14, '#FFDC96'); caja(c, x + a + 31, 318 - h, 10, 14, '#FFDC96') } caja(c, x + 119, 60, 12, 226, '#FFF9F4'); caja(c, x + 16, 168, 218, 12, '#FFF9F4'); pieza(c, rr(x - 16, 292, 282, 22, 8), '#FFF9F4', 8) },
  // El corcho de los avisos
  (c, x) => { pieza(c, rr(x, 62, 290, 210, 12), '#C98F5F', 11); caja(c, x + 14, 76, 262, 182, '#E0B98D', 6); for (const [a, b, w, h, col, g] of [[30, 90, 74, 92, '#FFFFFF', -0.06], [122, 98, 66, 66, '#FFE08A', 0.07], [204, 86, 58, 84, '#A9D8EE', -0.03], [112, 176, 84, 60, '#F6B7AB', -0.04]]) { c.save(); c.translate(x + a + w / 2, b + h / 2); c.rotate(g); caja(c, -w / 2, -h / 2, w, h, col, 4); for (let i = 0; i < 3; i++) caja(c, -w / 2 + 10, -h / 2 + 20 + i * 15, w - 20 - (i === 2 ? 16 : 0), 5, 'rgba(44,62,80,.4)', 2); bola(c, 0, -h / 2 + 8, 6, '#C4655A'); c.restore() } },
  // Un cartel con su latido
  (c, x, t) => { pieza(c, rr(x, 40, 200, 262, 10), '#FFF9F4', 10); caja(c, x + 14, 54, 172, 176, '#FBE3DC', 6); const b = 1 + 0.07 * max(0, sin(t * 5.2)); c.save(); c.translate(x + 100, 142); c.scale(56 * b, 56 * b); c.fillStyle = '#E8554A'; c.beginPath(); c.moveTo(0, -0.36); c.bezierCurveTo(0.42, -1.12, 1.5, -0.92, 1.24, 0.02); c.bezierCurveTo(1.04, 0.56, 0.42, 0.76, 0, 1.12); c.bezierCurveTo(-0.42, 0.76, -1.04, 0.56, -1.24, 0.02); c.bezierCurveTo(-1.5, -0.92, -0.42, -1.12, 0, -0.36); c.fill(); c.restore(); c.strokeStyle = '#FFFFFF'; c.lineWidth = 9; c.lineJoin = c.lineCap = 'round'; c.beginPath(); for (const [a, q] of [[-52, 0], [-22, 0], [-10, -26], [8, 26], [20, 0], [52, 0]]) c.lineTo(x + 100 + a, 142 + q); c.stroke(); for (let i = 0; i < 2; i++) caja(c, x + 34 + 14 * i, 248 + i * 20, 132 - 28 * i, 9, 'rgba(44,62,80,.45)', 4) },
]
/** La pared que cede: va sobre ruedas y suelta polvo con cada empujón. */
function corredera(c, g, i, ts, y, W) {
  const s = y - PIE; pieza(c, rr(W - 8, y - AL + 8, 38, AL - PIE - 40, 6), '#8CA0B2', 9); caja(c, W + 2, y - AL + 20, 8, AL - PIE - 64, 'rgba(255,255,255,.3)', 4)
  for (const a of [-300, -470]) for (const [d, col] of [[0, '#FFD27A'], [66, '#FFD27A']]) { c.strokeStyle = col; c.lineWidth = 9; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(W + 5, s + a + d - 18); c.lineTo(W + 17, s + a + d); c.lineTo(W + 5, s + a + d + 18); c.stroke() }
  const gira = W / 24; for (const x of [W - 12, W + 34]) { bola(c, x, s - 16, 25, INK); bola(c, x, s - 16, 15, '#C9D3DD'); raya(c, x - 10 * cos(gira), s - 16 - 10 * sin(gira), x + 10 * cos(gira), s - 16 + 10 * sin(gira), INK, 5) }
  g.plantas[i].entran.forEach((t0, q) => { const d = (ts - t0 - 0.58 / g.vel) / 0.45; if (!q || d <= 0 || d >= 1 || W < AN + 20) return; for (let k = 0; k < 4; k++) bola(c, W - 30 - 150 * d * (0.4 + 0.3 * k), s - 14 - 46 * d * ((k * 7) % 3), (15 + 9 * (k % 3)) * (1 - d * 0.5), `rgba(255,255,255,${0.75 * (1 - d)})`) })
}
/** Lo que queda de esa planta por fuera, con sus ventanas: en unas hay luz. */
function fachada(c, y, x0, x1, i) {
  const a = x0 + 62, n = floor((x1 - a) / 270); if (n < 1) return
  const paso = (x1 - a) / n; for (let k = 0; k < n; k++) { const x = a + paso * (k + 0.5) - 80, luz = ruido(i * 13 + k * 7 + 3) > 0.45; pieza(c, rr(x, y - 640, 160, 290, 10), luz ? '#FFDF9C' : '#33475A', 10); if (luz) caja(c, x, y - 640, 160, 96, 'rgba(255,255,255,.35)', 8); else caja(c, x + 18, y - 616, 26, 240, 'rgba(255,255,255,.07)', 8); caja(c, x + 75, y - 640, 10, 290, INK); caja(c, x, y - 504, 160, 10, INK); pieza(c, rr(x - 18, y - 352, 196, 24, 6), '#8CA0B2', 8) }
}
/** La puerta de la calle, para los que llegan tarde: marquesina, rampa y un cristal que sube y baja. */
function entrada(c, g, ts, y, quieto) {
  const W = g.ancho, p = g.plantas[0], ult = p.entran.at(-1) + 0.8 / g.vel, ab = quieto ? 0 : fuera(av(ts, p.entran[0] - 0.05, 0.2)) * (1 - suave(av(ts, ult + 0.25, 0.4))), s = y - PIE
  const r = new Path2D(); r.moveTo(W + 6, s); r.lineTo(W + 390, y); r.lineTo(W + 6, y); r.closePath(); pieza(c, r, '#93A3B2', 11)
  c.save(); c.beginPath(); c.rect(W - 20, s - 660, 70, 664); c.clip(); pieza(c, rr(W + 2, s - 660 - 650 * ab, 22, 656, 5), '#A9D8EE', 9); c.restore()
  raya(c, W + 250, s - 640, W + 250, y - 22, '#7D91A5', 16, 9); pieza(c, rr(W - 6, s - 724, 330, 74, 12), '#E8715F', 11); caja(c, W + 6, s - 672, 306, 12, '#C4503F'); caja(c, W + 143, s - 714, 16, 40, '#FFFFFF', 3); caja(c, W + 131, s - 702, 40, 16, '#FFFFFF', 3)
}
function estallido(c, x, y, f) { c.save(); c.translate(x, y); c.globalAlpha = 1 - f ** 3; const p = new Path2D(); for (let i = 0; i < 20; i++) { const r = (i % 2 ? 120 : 230) * (0.6 + 0.6 * fuera(f)), a = (i * PI) / 10; p[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r) } p.closePath(); pieza(c, p, '#FFE9A8', 12); c.restore() }

// ── Cielo, ciudad y calle ──────────────────────────────────────────────
function cielo(c, e, w, h, k, ts, g) {
  const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#16212e'); gr.addColorStop(0.7, '#34506b'); gr.addColorStop(1, '#6d7f92'); c.fillStyle = gr; c.fillRect(0, 0, w, h)
  const { alt } = k, dy = alt * 0.05
  for (let i = 0; i < 52; i++) { const y = (ruido(i * 5 + 2) * h + dy) % h; bola(c, ruido(i * 3 + 1) * w, y, 0.6 + ruido(i * 7), `rgba(223,232,242,${0.35 + 0.4 * ruido(i * 11) + 0.2 * sin(e.t * 2 + i)})`) }
  const lx = w * (k.movil ? 0.86 : 0.93), ly = h * (k.movil ? 0.3 : 0.17) + dy * 0.2, R = min(w, h) * 0.095
  bola(c, lx, ly, R * 1.8, 'rgba(255,244,214,.07)'); bola(c, lx, ly, R * 1.35, 'rgba(255,244,214,.08)'); bola(c, lx, ly, R, '#FFF1CF'); for (const [a, b, r] of [[-0.3, -0.2, 0.2], [0.35, 0.2, 0.26], [-0.1, 0.45, 0.13]]) bola(c, lx + a * R, ly + b * R, r * R, '#EBD9AE')
  for (const [p, col, amp, luz] of [[0.10, '#2c4055', 0.34, 0.25], [0.2, '#233446', 0.24, 0.5]]) {
    const base = h * (0.94 + (p - 0.1) * 0.6) + alt * p * 0.6 * (1 - k.le) + 20 * p, an = max(34, w / 17); if (base - h * amp > h) continue
    for (let i = -1; i * an < w; i++) { const al = h * amp * (0.45 + ruido(i * 7 + p * 90)), x = i * an; c.fillStyle = col; c.fillRect(x, base - al, an + 1, h * 3); for (let q = 0; q < 8; q++) if (ruido(i * 31 + q * 3 + p * 50) > 0.62) { c.fillStyle = `rgba(255,220,150,${luz})`; c.fillRect(x + 6 + (q % 3) * (an / 3.4), base - al + 9 + floor(q / 3) * 15, 5, 7) } }
  }
}
function calle(c, t, k, w, mas = 0) {
  const x0 = k.cx - k.ax / k.s - 60, W = w / k.s + 120; caja(c, x0, 0, W, 5000, '#3b4855'); caja(c, x0, 0, W, 46, '#93A3B2'); raya(c, x0, 0, x0 + W, 0, INK, 14); raya(c, x0, 48, x0 + W, 48, INK, 10)
  for (let x = floor(x0 / 360) * 360; x < x0 + W; x += 360) caja(c, x, 138, 190, 22, 'rgba(255,255,255,.5)', 8)
  for (const [x, r] of [[-960, 170], [-1290, 130], [2330 + mas, 150]]) { pieza(c, rr(x - 18, -200, 36, 200, 6), '#7A5238', 10); const p = new Path2D(); for (const [a, b, q] of [[0, -300, 1], [-0.62 * r, -240, 0.7], [0.62 * r, -244, 0.72], [0, -410, 0.72]]) { p.moveTo(x + a + r * q, b); p.arc(x + a, b, r * q, 0, TAU) } pieza(c, p, '#5F8A62', 12); bola(c, x + r * 0.26, -360, r * 0.42, '#79A47A') }
  c.save(); c.translate(-2230, 0); const on = floor(t * 5) % 2
  bola(c, 390, -430, 170, on ? 'rgba(240,96,78,.22)' : 'rgba(111,180,232,.22)'); pieza(c, rr(350, -440, 90, 50, 14), on ? '#FF6B5A' : '#7CC0F2', 10)
  const p = new Path2D(); p.roundRect(0, -400, 540, 320, 34); p.roundRect(430, -290, 250, 210, [70, 60, 24, 10]); pieza(c, p, '#FFFFFF', 13); caja(c, 0, -210, 676, 46, '#E8715F'); pieza(c, rr(556, -262, 96, 92, [40, 30, 8, 8]), '#A9D8EE', 9); caja(c, 226, -362, 36, 110, '#C4655A', 6); caja(c, 189, -325, 110, 36, '#C4655A', 6)
  for (const x of [140, 540]) { bola(c, x, -66, 70, INK); bola(c, x, -66, 34, '#C9D3DD') } c.restore()
}

// ── Hueco del ascensor ─────────────────────────────────────────────────
function hueco(c, g, ts, t, yC, yR, m, ve) {
  caja(c, -652, yR, 640, m * F, '#1f2d3b'); const giro = -yC / 60
  for (let i = 0; i < m * 4; i++) { const y = -i * (F / 4) - 60; if (ve(y - 10, y + 10)) raya(c, -640, y, -24, y, '#2a3b4c', 12) }
  for (const x of [-628, -36]) raya(c, x, yR, x, 0, '#50667c', 12)
  // El contrapeso baja cuando la cabina sube
  const yp = -m * F - yC - 60; caja(c, -606, yR - 640, 5, yp - yR + 540, '#8c98a4'); pieza(c, rr(-622, yp - 110, 36, 210, 6), '#8CA0B2', 9)
  for (const x of [-352, -308]) raya(c, x, yC - PIE - 800, x, yR - 640, '#A9BAC9', 9, 4)
  // Topes con muelle en el foso
  if (ve(-120, 40)) for (const x of [-440, -220]) { c.strokeStyle = '#8CA0B2'; c.lineWidth = 12; c.beginPath(); for (let i = 0; i <= 6; i++) c.lineTo(x + (i % 2 ? 26 : -26), -8 - i * 9); c.stroke() }
  raya(c, -654, yR, -654, 0, INK, 10); raya(c, -8, yR, -8, 0, INK, 14); g.giro = giro
}

// ── Azotea ─────────────────────────────────────────────────────────────
function azotea(c, e, g, ts, t, y, G, dame, S, señala) {
  const gana = G[g.n - 1].gente, l = ts - g.cima.echa, y0 = y - PIE, pe = dame('s' + (g.n - 1))
  // Caseta de máquinas, con la polea que mueve el cable
  pieza(c, rr(-690, y0 - 850, 700, 60, 12), '#7D91A5', 12); pieza(c, rr(-672, y0 - 800, 40, 806, 0), '#6E8398', 11); c.fillStyle = 'rgba(170,205,225,.14)'; c.fillRect(-632, y0 - 790, 600, 790)
  c.save(); c.translate(HX, y0 - 730); c.rotate(g.giro || 0); bola(c, 0, 0, 62, INK); bola(c, 0, 0, 50, '#C9D3DD'); for (let i = 0; i < 4; i++) { c.rotate(PI / 4); raya(c, -40, 0, 40, 0, '#8CA0B2', 10) } bola(c, 0, 0, 14, INK); c.restore()
  raya(c, -560, y0 - 850, -560, y0 - 1010, '#A9BAC9', 13, 8); const b = 0.5 + 0.5 * sin(t * 4); bola(c, -560, y0 - 1024, 70, `rgba(240,96,78,${0.3 * b})`); bola(c, -560, y0 - 1024, 24, INK); bola(c, -560, y0 - 1024, 15, '#FF6B5A')
  // El nombre de quien gana, en neón
  const txt = (gana.length > 1 ? 'EMPATE' : gana[0].id === e.yo ? gana[0].nombre : gana[0].nombre).toUpperCase(), on0 = 3.72
  c.font = `900 200px ${familiaLetra()}`; const w0 = [...txt].reduce((a, q) => a + c.measureText(q).width + 14, -14), kk = min(1, 860 / w0), an = w0 * kk, L = g.cima.entran, x0 = max(1385, L.length ? CAE_AZ + (SEP * (L.length - 1)) / 2 : 0) - an / 2, yy = gana.length > 1 ? min(y0 - 930, (g.nombres ?? 0) - 130) : y0 - 600 // en los empates, por encima de los que celebran y de sus nombres
  for (const x of [x0 + 30, x0 + an - 30]) raya(c, x, y0, x, yy + 110 * kk, '#6E8398', 20, 9); for (const d of [66, 128]) raya(c, x0 - 30, yy + 34 + d * kk, x0 + an + 30, yy + 34 + d * kk, '#6E8398', 14, 8)
  c.save(); c.translate(x0, yy); c.scale(kk, kk); c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round'; let x = 0
  ;[...txt].forEach((q, i) => {
    const d = e.quieto ? 9 : l - on0 / g.cima.vel - i * 0.075, on = d > 0.24 || (d > 0 && floor(d * 30) % 2 === 0); if (l < 0 && !e.quieto) return // desde abajo ya se ve la azotea: apagado, también se leería quién gana
    c.strokeStyle = INK; c.lineWidth = 50; c.shadowBlur = 0; c.strokeText(q, x, 0)
    if (on) { c.shadowColor = '#FF7C66'; c.shadowBlur = 46 * S * kk; c.strokeStyle = '#FF9B88'; c.fillStyle = '#FFF6F2' } else { c.strokeStyle = '#4b6076'; c.fillStyle = '#2f4152' }
    c.lineWidth = 24; c.strokeText(q, x, 0); c.shadowBlur = 0; c.fillText(q, x, 0); x += c.measureText(q).width + 14
  }); c.restore()
  // Quien gana, la copa y el helicóptero
  g.cima.desde = pe.desde; const mov = dentroDe(g, g.cima, ts); c.save(); c.translate(0, y - AL - 1000); if (l < 0.03 && !e.quieto) { c.beginPath(); c.rect(40, 0, AN, 2000); c.clip() } pe.pinta(c, e.quieto ? 5.6 : mov, S); if (e.quieto || l >= 0) señala(pe, gana[0], 'gana', 0); c.restore()
  if (g.ancho > AN) { const x = AN, q = y - AL; caja(c, x, q + 801, g.ancho + 51 - x, AL - 801, INK); caja(c, x - 2, q + 812, g.ancho + 42 - x, AL - 812, '#A9BAC9'); caja(c, x - 2, q + 864, g.ancho + 42 - x, 8, '#8CA0B2'); if (g.ancho - g.cima.ancho > 520) deposito(c, g.ancho - 300, y0) }
  const xs = puestos(g, g.n - 1, e.quieto ? 1e4 : ts); L.forEach((t0, q) => { const co = dame(`c${g.n - 1}-${q + 1}`), d = ts - t0, lo = co.desde; if (d <= 0 && !e.quieto) return; c.save(); c.translate(xs[q] - 1440, y - AL - 300); co.pinta(c, e.quieto ? 2.2 + 0.23 * q : d < lo ? d : lo + (d - lo) * (0.92 + 0.045 * ((q * 3) % 5)), S); señala(co, gana[q + 1], g.n - 1, xs[q]); c.restore() })
  for (let i = 0; 130 + 250 * i < g.ancho; i++) { const on = (i + floor(t * 6)) % 3 === 0; bola(c, 130 + 250 * i, y - 24, 19, INK); bola(c, 130 + 250 * i, y - 24, 12, on ? '#FFD27A' : '#5d6b79'); if (on) bola(c, 130 + 250 * i, y - 24, 52, 'rgba(255,210,122,.25)') }
}

/** El depósito del agua, para que la azotea larga no se quede vacía cuando arriba hay poca gente. */
function deposito(c, x, y) {
  for (const d of [-120, 0, 120]) raya(c, x + d * 1.12, y, x + d, y - 190, '#6E8398', 16, 9); raya(c, x - 126, y - 90, x + 126, y - 90, '#6E8398', 12, 8)
  pieza(c, rr(x - 160, y - 470, 320, 290, 14), '#B98A62', 12); for (let i = 1; i < 6; i++) caja(c, x - 160 + i * 53, y - 466, 6, 282, 'rgba(44,62,80,.28)'); for (const h of [-410, -250]) caja(c, x - 160, y + h, 320, 16, '#6E8398')
  const p = new Path2D(); p.moveTo(x - 186, y - 468); p.lineTo(x, y - 590); p.lineTo(x + 186, y - 468); p.closePath(); pieza(c, p, '#7D91A5', 12)
}

// ── La cabina ──────────────────────────────────────────────────────────
/** Dónde va cada uno: los de atrás, un poco más arriba y más pequeños. Quien ha salido elegido pasa junto a la puerta. */
function sitios(lista) { const q = lista.length, sep = q > 1 ? min(190, 224 / (q - 1)) : 0; return new Map(lista.map(({ j }, k) => [j.id, { x: HX - 4 + (k - (q - 1) / 2) * sep, atras: q > 3 && k % 2 === 1 }])) }
function cabina(c, e, g, ts, t, yC, G, dame, S, señala) {
  const D = 0.03, ac = (yCabina(g, ts + D) - 2 * yCabina(g, ts) + yCabina(g, ts - D)) / (D * D), aprieta = lim(-ac / 9000, -0.09, 0.1) // al arrancar pesan más; al frenar, flotan
  let reb = 0, paso = null; g.plantas.forEach((p, i) => { if (p.llega !== undefined && ts > p.llega) reb = 15 * muelle(ts - p.llega, 7, 26); if (p.toca && ts > p.llega - 0.4 && ts < p.echa + 0.7) paso = [p, i] })
  const y = yC - PIE + reb, sube = g.plantas.some((p) => p.sale !== undefined && ts > p.sale && ts < p.llega), tiem = sube ? 2.5 * sin(ts * 60) : 0, L = HX - CAB / 2
  c.save(); c.translate(tiem, y)
  pieza(c, rr(HX - 130, -812, 260, 44, 10), '#7D91A5', 11); pieza(c, rr(L, -776, CAB, 800, 22), '#E9C998', 13); caja(c, L + 22, -748, CAB - 44, 744, '#FFF3DF', 12); caja(c, L + 22, -300, CAB - 44, 296, '#F3DDBB', 10); caja(c, L + 22, -312, CAB - 44, 18, '#D9B782'); for (let i = 1; i < 4; i++) caja(c, L + 22 + (i * (CAB - 44)) / 4 - 3, -290, 6, 270, '#E0C190')
  pieza(c, rr(HX - 90, -752, 180, 26, 8), '#FFF9E6', 8); const gl = c.createLinearGradient(0, -740, 0, -120); gl.addColorStop(0, 'rgba(255,238,180,.75)'); gl.addColorStop(1, 'rgba(255,238,180,0)'); c.fillStyle = gl; c.fillRect(L + 22, -740, CAB - 44, 620)
  // Botonera y espejo
  pieza(c, rr(L + 44, -470, 60, 140, 14), '#C9D3DD', 8); for (let i = 0; i < 3; i++) bola(c, L + 74, -440 + 40 * i, 12, i === floor(t * 1.4) % 3 && sube ? '#FFD27A' : '#8CA0B2')
  // Quién va dentro
  const aqui = g.dentro.filter(({ i }) => ts < (g.plantas[i] || g.cima).echa), salidos = g.dentro.filter(({ i }) => ts >= (g.plantas[i] || g.cima).echa), ult = salidos.length ? max(...salidos.map(({ i }) => (g.plantas[i] || g.cima).echa)) : -9
  const ahora = sitios(aqui), antes = sitios(g.dentro.filter(({ i }) => ts < (g.plantas[i] || g.cima).echa || (g.plantas[i] || g.cima).echa === ult)), f = suave(av(ts, ult + 0.1, 0.4))
  const elegidos = paso ? aqui.filter(({ i }) => i === paso[1]) : [], toca = paso ? av(ts, paso[0].toca, 0.2) : 0, solo = aqui.length && aqui.every(({ i }) => i === g.n - 1) && !g.nadie
  let flecha = null
  if (paso && ts > paso[0].gira && elegidos.length) {
    // La flecha recorre las cabezas y va frenando hasta la que toca
    const q = aqui.length, meta = aqui.indexOf(elegidos[0]), u = av(ts, paso[0].gira, paso[0].toca - paso[0].gira), vueltas = max(q * 2, 5), pasos = vueltas + ((meta - vueltas) % q + q) % q, v = pasos * (1 - (1 - u) ** 2.1), i0 = min(floor(v), pasos), fr = lim((v - i0) / 0.55), a = ahora.get(aqui[i0 % q].j.id), b = ahora.get(aqui[min(i0 + 1, pasos) % q].j.id)
    flecha = { x: mix(a.x, b.x, u >= 1 ? 0 : suave(fr)), salto: u >= 1 ? 0 : sin(PI * fr) * 40, ya: u >= 1, id: aqui[(fr > 0.5 ? min(i0 + 1, pasos) : i0) % q].j.id }
  }
  const golpe = paso ? av(ts, paso[0].echa - 0.06, 0.3) : 0, agacha = golpe > 0 && golpe < 1 ? sin(PI * golpe) : 0
  c.save(); c.beginPath(); c.roundRect(L + 12, -764, CAB - 24, 780, 14); c.clip()
  const pintaA = ({ j, i }, k) => {
    const a = ahora.get(j.id), b = antes.get(j.id) || a, elegido = elegidos.some((x) => x.j === j) && toca > 0, enfl = flecha && !flecha.ya && flecha.id === j.id
    const x = mix(mix(b.x, a.x, f), HX + 108, elegido ? suave(toca) : 0), at = a.atras && !elegido, z = at ? 0.86 : 0.94, pe = dame((elegido || (solo && ts > ult + 0.9) ? 'e' : 'p') + j.id, ts < 0.1); if (!pe) return
    const tt = elegido ? ts - paso[0].toca : solo && ts > ult + 0.9 ? ts - ult - 0.9 : t * (1 + 0.13 * (k % 3)) + k * 1.31, sq = (1 - aprieta) * (1 - (elegido ? 0 : 0.2 * agacha)) + (enfl ? 0.05 : 0)
    c.save(); c.translate(x, (at ? -34 : 0) - (reb < -4 ? 6 : 0)); c.scale(z * (2 - sq), z * sq); c.translate(-350, -800); pe.pinta(c, tt, S); señala(pe, j, 'cabina', a.x); c.restore()
  }
  aqui.map((q, k) => [q, k]).sort((a, b) => ahora.get(b[0].j.id).atras - ahora.get(a[0].j.id).atras || elegidos.includes(a[0]) - elegidos.includes(b[0])).forEach(([q, k]) => pintaA(q, k))
  c.restore()
  if (flecha) { const x = flecha.ya ? HX + 108 * 1 + 0 : flecha.x, fx = flecha.ya ? mix(flecha.x, HX + 108, suave(toca)) : flecha.x, yy = -664 - flecha.salto + (flecha.ya ? 10 * abs(sin((ts - paso[0].toca) * 16)) : 0); const p = new Path2D(); p.moveTo(fx - 46, yy - 62); p.lineTo(fx + 46, yy - 62); p.lineTo(fx, yy + 8); p.closePath(); pieza(c, p, flecha.ya ? '#FF6B5A' : '#FFD27A', 12); void x }
  // Barandilla y marco por delante
  raya(c, L + 40, -10, L + CAB - 30, -10, '#D9B782', 20, 8)
  let ab = e.quieto ? 1 : 0; if (!e.quieto) for (const p of g.plantas) ab = max(ab, abierta(p, ts))
  c.save(); c.beginPath(); c.rect(L + CAB - 40, -790, 70, 812); c.clip(); pieza(c, rr(L + CAB - 22, -772 - 730 * ab, 26, 770, 5), '#D9B782', 9); c.restore(); pieza(c, rr(L + CAB - 34, -784, 46, 56, 8), '#C9A46C', 9)
  c.restore()
}

// ── Los nombres ────────────────────────────────────────────────────────
/** El puesto de cada planta, en el hueco: sale en cuanto se va la cabina. El primero, al ganar, en la que ha dejado vacía. */
function insignias(c, e, g, ts, G, X, Y, s, m) {
  const R = lim(s * 165, 12, 38)
  G.forEach((q, i) => {
    const gana = i === g.n - 1, p = g.plantas[i + 1], f = e.quieto ? 1 : elastico(av(ts, gana ? g.titulo : mix(p.sale, p.llega, 0.66), 0.5)); if (f <= 0) return
    c.save(); c.translate(X(HX), Y(gana ? -m * F - PIE - 210 : -i * F - AL / 2)); c.scale(f, f); bola(c, 0, 0, R + 3, INK); bola(c, 0, 0, R, '#fff'); bola(c, 0, 0, R * 0.87, MEDALLA[q.puesto] || '#7d8a96'); letras(c, `${q.puesto}.º`, 0, R * 0.05, R * 0.82, '#fff'); c.restore()
  })
}
/** Recién pintado alguien, apunta por dónde va su gorro, en medidas del mundo. `gr`: con quiénes comparte renglón; `orden`: su sitio entre ellos, de izquierda a derecha. */
function apunta(e, g, k, c, pe, j, gr, orden) {
  const q = pe.gorro(c.getTransform()); if (!q) return
  const Y = (y) => (y / e.dpr - k.ay) / k.s + k.cy; g.marcas.push({ j, gr, orden, x: (q[0] / e.dpr - k.ax) / k.s + k.cx, alto: Y(q[1]), bajo: Y(q[2]) })
}
/** Pone en fila placas de ancho `W`, cada una lo más cerca que pueda de su `x` y sin pisarse, entre `a` y `b`. */
export function enFila(l, hueco, a, b) {
  let o = 0; const pilas = []
  l.forEach((q, i) => { o += i ? (l[i - 1].W + q.W) / 2 + hueco : 0; q.o = o; let p = { s: q.x - o, n: 1 }; while (pilas.length && pilas.at(-1).s / pilas.at(-1).n > p.s / p.n) { const r = pilas.pop(); p = { s: r.s + p.s, n: r.n + p.n } } pilas.push(p) })
  let i = 0; for (const p of pilas) for (let q = 0; q < p.n; q++, i++) l[i].en = p.s / p.n + l[i].o
  for (let i = l.length - 1, tope = b; i >= 0; i--) { l[i].en = min(l[i].en, tope - l[i].W / 2); tope = l[i].en - l[i].W / 2 - hueco }
  for (let i = 0, tope = a; i < l.length; i++) { l[i].en = max(l[i].en, tope + l[i].W / 2); tope = l[i].en + l[i].W / 2 + hueco }
  return l
}
/** Quién es cada muñeco: la placa de las muertes (etiqueta.ts), con su pico hacia el gorro. Los que van juntos comparten renglón y, si no caben, otro encima, con un hilo hasta el suyo. */
function etiquetas(c, e, g, ts, k, X, Y, yC) {
  const { s } = k, { w, h } = e, H = w < 600 ? lim(13 + 60 * s, 19, 25) : lim(14.5 + 60 * s, 20, 31), cola = H * 0.4, dt = ts - (g.placasEn ?? ts), deGolpe = e.quieto || dt < 0 || dt > 0.3, f = deGolpe ? 1 : 1 - exp(-dt / 0.06), f2 = deGolpe ? 1 : 1 - exp(-dt / 0.1)
  g.placas ??= new Map(); g.placasEn = ts; const letra = `600 ${round(H) / 2}px ${familiaLetra()}`; c.font = letra
  const grupos = new Map()
  for (const q of g.marcas) {
    const hx = X(q.x); if (hx < 4 || hx > w - 4 || Y(q.bajo) < 0 || Y(q.alto) > h) { g.placas.delete(q.j.id); continue } // no sale en el plano
    // Sin los temblores del dibujo: un nombre que vibra no se lee
    let p = g.placas.get(q.j.id); if (!p) { p = { x: q.x, alto: q.alto, bajo: q.bajo, nace: deGolpe ? -9 : max(ts, 0.25) + 0.05 * g.placas.size, nueva: true }; g.placas.set(q.j.id, p) }
    p.x = mix(p.x, q.x, f); p.alto = mix(p.alto, q.alto, f); p.bajo = mix(p.bajo, q.bajo, f); p.q = q; if (!grupos.has(q.gr)) grupos.set(q.gr, []); grupos.get(q.gr).push(p)
  }
  const todas = []
  for (const [gr, l] of grupos) {
    l.sort((a, b) => a.q.orden - b.q.orden); const conCara = w >= 600 || H > 21 || l.length < 4
    for (const p of l) { const soy = p.q.j.id === e.yo; let no = soy ? 'Tú' : p.q.j.nombre; while (no.length > 3 && c.measureText(no).width > H * 4.6) no = no.replace(/…$/, '').slice(0, -1).trimEnd() + '…'; Object.assign(p, { soy, no, conCara, hx: X(p.x), hy: Y(p.alto), W: c.measureText(no).width + H * (conCara ? 1.42 : 0.84) }) }
    if (gr === 'gana') { const p = l[0]; p.enX = p.hx - 275 * s - cola - p.W / 2; p.enY = Y((p.alto + p.bajo) / 2) } // encima tiene la copa: a su lado
    else {
      // En cuántos renglones, para que ninguna se aleje mucho de su muñeco
      let r = 0, filas; do { r++; filas = Array.from({ length: r }, (_, i) => enFila(l.filter((_, q) => q % r === i).map((p) => ({ p, x: p.hx, W: p.W })), 4, 5, w - 5)) } while (r < min(l.length, 3) && filas.some((q) => q.some((x) => abs(x.en - lim(x.x, x.W / 2 + 5, w - 5 - x.W / 2)) > max(34, x.W * 0.55))))
      const base = min(...l.map((p) => p.hy), gr === 'cabina' ? Y(yC - PIE - 812) : h * 9) - cola * 0.9 - H / 2; filas.forEach((q, i) => { for (const x of q) { x.p.enX = x.en; x.p.enY = base - i * (H + 4) } })
      if (gr === g.n - 1) { const y = (base - (r - 1) * (H + 4) - H / 2 - k.ay) / s + k.cy; g.nombres = mix(g.nombres ?? y, y, f2) } // hasta dónde llegan los de la azotea
    }
    for (const p of l) { const dx = p.enX - p.hx, dy = p.enY - p.hy; if (p.nueva) { p.dx = dx; p.dy = dy; p.nueva = false } p.dx = mix(p.dx, dx, f2); p.dy = mix(p.dy, dy, f2); todas.push(p) }
  }
  for (const p of todas) {
    p.cx = lim(p.hx + p.dx, p.W / 2 + 4, w - p.W / 2 - 4); p.cy = max(p.hy + p.dy, H / 2 + 5); p.col = aspectoDe(p.q.j.id, p.q.j.orden, botDe(p.q.j)).equipo
    const my = mix(p.hy, Y(p.bajo), 0.3), dx = p.hx - p.cx, bx = lim(dx, (H - p.W) / 2, (p.W - H) / 2), lejos = max(1, Math.hypot(dx - bx, my - p.cy)); p.bx = bx; p.gira = Math.atan2(my - p.cy, dx - bx) - PI / 2; p.sale = min(cola, lejos - H / 2)
    // Si el gorro queda lejos del pico, un hilo hasta él
    if (lejos > H / 2 + cola * 2.2 && (e.quieto || ts > p.nace + 0.25)) { const x0 = p.cx + bx; raya(c, x0, p.cy, p.hx, my, p.col, max(1.3, H * 0.07), 1.3); bola(c, p.hx, my, H * 0.16 + 1.3, INK); bola(c, p.hx, my, H * 0.16, p.col) }
  }
  for (const p of todas) {
    const z = e.quieto ? 1 : elastico(av(ts, p.nace, 0.4)), fondo = p.soy ? '#fff' : '#1D2936', { W } = p; if (z <= 0) continue
    c.save(); c.translate(p.cx, p.cy); c.scale(z, z); c.lineJoin = 'round'
    // El pico va dos veces, detrás de la placa su filo y delante su relleno: así se funden en una pieza
    const pico = () => { c.save(); c.translate(p.bx, 0); c.rotate(p.gira); c.beginPath(); c.moveTo(-H * 0.28, H * 0.3); c.lineTo(-H * 0.03, H / 2 + p.sale); c.lineTo(H * 0.03, H / 2 + p.sale); c.lineTo(H * 0.28, H * 0.3); c.closePath() }
    if (p.sale > 1) { pico(); c.strokeStyle = p.col; c.lineWidth = 4; c.stroke(); c.restore() }
    pildora(c, -W / 2, -H / 2, W, H); c.fillStyle = fondo; c.fill(); c.lineWidth = 2; c.strokeStyle = p.col; c.stroke()
    if (p.sale > 1) { pico(); c.fillStyle = fondo; c.fill(); c.restore() }
    if (p.conCara) e.cara(c, { avatar: p.q.j.avatar, conectado: true, aspecto: { equipo: p.col } }, (H - W) / 2, 0, H * 0.38)
    c.font = letra; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = p.soy ? INK : '#fff'; c.fillText(p.no, -W / 2 + H * (p.conCara ? 1 : 0.42), 0.5); c.restore()
  }
}
/** El indicador del ascensor: por dónde va y quién se queda. */
function panel(c, e, g, ts, G, k, alfa) {
  if (alfa <= 0 || g.nadie) return
  const n = g.n; let i = 0, sube = false; for (let q = 1; q < n; q++) { const p = g.plantas[q]; if (ts > p.llega - 0.45) i = q; if (ts > p.sale && ts < p.llega) sube = true }
  const p = g.plantas[i], arriba = i === n - 1, dicho = ts > (i ? (p.toca ?? p.echa) + 0.05 : 0.95), cam = i ? lim((ts - p.llega + 0.45) / 0.2) : 1, y2 = (l) => (l.length < 2 ? l[0] : l.slice(0, -1).join(', ') + (/^h?i(?![aeou])/i.test(l.at(-1).normalize('NFD').replace(/[\u0300-\u036f]/g, '')) ? ' e ' : ' y ') + l.at(-1)), gr = G[i]
  const son = [...gr.gente].sort((a, b) => (b.id === e.yo) - (a.id === e.yo)).map((j) => (j.id === e.yo ? 'Tú' : j.nombre)), todos = y2(son), nom = !dicho ? '' : todos.length > 20 && son.length > 1 ? `${son[0]} y ${son.length - 1} más` : todos, yo = gr.gente.length === 1 && gr.gente[0].id === e.yo, quedan = g.dentro.filter((q) => q.i >= max(1, i)).length
  const l1 = nom ? (nom.length > 20 ? nom.slice(0, 19) + '…' : nom) : sube && !i ? 'Subiendo…' : i ? (arriba ? 'Azotea' : '¿Quién se queda?') : 'Suben todos', l2 = nom ? (arriba ? (yo ? 'llegas a lo más alto' : son[0] === 'Tú' ? 'llegáis a lo más alto' : gr.gente.length > 1 ? 'llegan a lo más alto' : 'llega a lo más alto') : i ? (yo ? 'te quedas aquí' : son[0] === 'Tú' ? 'os quedáis aquí' : `se ${gr.gente.length > 1 ? 'quedan' : 'queda'} aquí`) : yo ? 'llegas tarde' : son[0] === 'Tú' ? 'llegáis tarde' : gr.gente.length > 1 ? 'llegan tarde' : 'llega tarde') : arriba ? 'última planta' : i ? `Quedan ${quedan} dentro` : `${quedan} dentro`
  const A = k.movil ? 56 : 62, x = 14, y = 14; c.save(); c.globalAlpha = alfa * (e.quieto ? 1 : suave(av(ts, 0, 0.3))); c.font = `900 17px ${familiaLetra()}`; const w1 = c.measureText(l1).width; c.font = `500 13px ${familiaLetra()}`; const W = A + 26 + max(w1, c.measureText(l2).width, 118)
  caja(c, x + 3, y + 3, W, A + 12, 'rgba(10,16,23,.45)', 16); caja(c, x, y, W, A + 12, INK, 16); caja(c, x + 1.5, y + 1.5, W - 3, A + 9, '#1a2532', 15); caja(c, x + 6, y + 6, A, A, '#0e1620', 11)
  c.save(); c.beginPath(); c.rect(x + 6, y + 6, A, A * 0.72); c.clip(); const nu = (q, d) => letras(c, `${G[q].puesto}.º`, x + 6 + A / 2, y + 6 + A * 0.42 + d, A * 0.42, q === n - 1 ? '#FFD27A' : '#FFB4A6'); if (cam < 1) nu(max(0, i - 1), -A * 0.8 * suave(cam)); nu(i, (1 - suave(cam)) * A * 0.8); c.restore()
  for (let q = 0; q < 3; q++) { const u = (ts * 2.4 + q / 3) % 1, xx = x + 6 + A / 2 + (q - 1) * A * 0.22, yy = y + 6 + A * 0.84; c.fillStyle = sube ? `rgba(169,219,166,${sin(PI * u)})` : 'rgba(255,255,255,.14)'; c.beginPath(); c.moveTo(xx - 4, yy + 3); c.lineTo(xx, yy - 4); c.lineTo(xx + 4, yy + 3); c.fill() }
  letras(c, l1, x + A + 16, y + 6 + A * 0.34, 17, '#fff', 900, 'left'); letras(c, l2, x + A + 16, y + 6 + A * 0.72, 13, 'rgba(255,255,255,.82)', 500, 'left'); c.restore()
}
