/* ════════════════════════════════════════════════════════════════════════
   «El ascensor», dibujado: el podio de recambio.

   Es el de antes del 24/12/2026. Sale si no se han podido descargar las escenas de ascensor.js.

   Suben todos juntos en el ascensor del hospital y cada uno se queda en la planta de su
   puesto, del último al segundo. Al último se le cierra la puerta en las narices; a los
   demás los echa un guante con muelle. Solo quien gana llega a la azotea, donde un
   helicóptero le baja la copa y se enciende su nombre en neón. Al final la cámara se
   aleja y se ve el edificio entero, con cada uno en su planta: ese es el podio.

   Salen todos, no solo tres. Todo depende del segundo `ts`, así que se puede saltar,
   congelar o adelantar. Medidas en unidades del médico (100 de pie); el suelo de la
   calle es y = 0 y hacia arriba es negativo. El hueco del ascensor está en x = 0.

   El prototipo está en LAB/versus-v1/ascensor.js. Los tipos, en ascensorDibujado.d.ts.
═══════════════════════════════════════════════════════════════════════════ */
import { familiaLetra } from '@/lib/animaciones/lienzo'
import {
  lim, av, suave, mix, ruido, elastico, TAU, MEDALLA, P, SALTO, ATERRIZA, mezcla, mueve, espera, corre, celebra, dosTonos, linea, cuerpo, pildora, aspectoDe, botDe,
} from './medico.js'

const { sin, cos, PI, max, min, abs, floor, round } = Math
const INK = '#2c3e50', F = 150, ANCHO = 330, IZQ = -62, DER = 58 + ANCHO, LOSA = 11, XG = 138 // XG: dónde celebra quien gana
const fuera = (x) => 1 - (1 - x) ** 3
const TODO = (dx, dy = 0) => ({ ca: [dx, dy], pc: [dx, dy], pl: [dx, dy], mc: [dx, dy], ml: [dx, dy] })
const parado = (t, k, a) => mueve(espera(t, k, a), TODO(32))

// ── Guion ──────────────────────────────────────────────────────────────
/** `grupos` va del último al primero; los empatados bajan juntos. */
export function guionDibujado(grupos) {
  const n = grupos.length, corto = n > 5, plantas = [], v = corto ? 0.44 : 0.72, para = corto ? 0.62 : 0.86
  let t = 1.3
  plantas.push({ y: 0, abre: -1, echa: 0.72, cierra: 0.5 })
  for (let i = 1; i < n - 1; i++) {
    const duda = i === n - 2, dur = duda ? 1.55 : v, llega = t + dur
    plantas.push({ y: -i * F, sale: t, llega, duda, abre: llega + 0.08, echa: llega + 0.24, cierra: llega + para - 0.24 }); t = llega + para
  }
  const llega = t + 1.0
  const azotea = { y: -max(1, n - 1) * F, sale: t, llega, abre: llega + 0.05, echa: llega + 0.18 }
  if (n > 1) plantas.push(azotea); else Object.assign(plantas[0], { abre: 0, echa: 0.3, cierra: 99 })
  const cima = n > 1 ? azotea : { ...azotea, llega: 0.4, echa: 0.5 }
  return { plantas, cima, titulo: cima.llega + 0.95, lejos: cima.llega + 2.7, fin: cima.llega + 4.3 }
}
function yCabina(g, ts) {
  let y = 0
  for (const p of g.plantas) {
    if (p.sale === undefined || ts <= p.sale) continue
    const f = av(ts, p.sale, p.llega - p.sale)
    if (p.duda) {
      // Se para a medio camino, da un tirón hacia abajo y sigue
      const sube = suave(lim(f / 0.4)) * 0.62, cae = 0.09 * sin(PI * lim((f - 0.42) / 0.14)), sigue = suave(lim((f - 0.68) / 0.32)) * 0.38
      y = mix(y, p.y, sube - cae + sigue)
    } else y = mix(y, p.y, suave(f))
  }
  return y
}

// ── Las plantas ────────────────────────────────────────────────────────
// Origen en la esquina de abajo a la izquierda de la sala; x de 0 a 330, y de 0 a −139.
const ALTO = F - LOSA
const caja = (c, x, y, w, h, col, r = 0) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }
const bola = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill() }
const rotulo = (c, t, x, y, tam, col, peso = 900, al = 'center') => { c.font = `${peso} ${tam}px ${familiaLetra()}`; c.textAlign = al; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(t, x, y) }
const SALAS = {
  urgencias: {
    pared: '#EDF3EB', zocalo: '#D3E1CF', nombre: 'Urgencias',
    fijo(c) {
      caja(c, 236, -104, 84, 104, '#6d8296', 3); caja(c, 241, -99, 36, 99, '#CFE2EE', 1); caja(c, 280, -99, 36, 99, '#CFE2EE', 1)
      for (const x of [247, 286]) { c.save(); c.globalAlpha = 0.6; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, -40); c.lineTo(x + 16, -92); c.lineTo(x + 23, -92); c.lineTo(x + 7, -40); c.fill(); c.restore() }
      caja(c, 238, -131, 80, 20, '#C4655A', 5); rotulo(c, 'URGENCIAS', 278, -120.5, 11, '#fff')
      for (let i = 0; i < 3; i++) { const x = 150 + i * 27; caja(c, x, -44, 22, 22, '#E8A598', 5); caja(c, x - 1, -24, 24, 7, '#D18D80', 3); linea(c, [x + 4, -17], [x + 4, -1], '#7d8a96', 2.4); linea(c, [x + 18, -17], [x + 18, -1], '#7d8a96', 2.4) }
      caja(c, 152, -104, 60, 38, '#fff', 4); caja(c, 158, -97, 34, 4, '#8BA888', 2); caja(c, 158, -89, 46, 3, '#DCE3E9', 1); caja(c, 158, -82, 40, 3, '#DCE3E9', 1); caja(c, 158, -75, 44, 3, '#DCE3E9', 1)
    },
    vivo(c, t) { const g = c; bola(g, 108, -104, 13, INK); bola(g, 108, -104, 11, '#fff'); linea(g, [108, -104], [108 + 7 * sin(t * 1.6), -104 - 7 * cos(t * 1.6)], INK, 1.8); linea(g, [108, -104], [108 + 5 * sin(t * 0.13), -104 - 5 * cos(t * 0.13)], INK, 2.2) },
  },
  archivo: {
    pared: '#ECE3D8', zocalo: '#DCCFC0', nombre: 'Archivo',
    fijo(c) {
      for (const x of [134, 232]) { caja(c, x, -122, 88, 122, '#8c98a4', 2); for (let e = 0; e < 4; e++) { const y = -117 + e * 30; caja(c, x + 4, y, 80, 25, '#5d6b79'); let q = x + 6, i = 0; while (q < x + 78) { const an = 5 + 5 * ruido(x + e * 9 + i), al = 16 + 8 * ruido(x + e * 5 + i * 3); caja(c, q, y + 25 - al, an, al, ['#E8A598', '#F3E4D4', '#8BA888', '#D9A93B', '#C9D4DE'][floor(ruido(x + e * 3 + i * 7) * 5)], 1); q += an + 1.2; i++ } } }
    },
    vivo(c, t) { for (let i = 0; i < 9; i++) { const q = i / 9; caja(c, 108 + 5 * sin(t * 1.3) * q * q - 13, -7 - i * 6, 27, 5.4, i % 3 ? '#FFFDFA' : '#F0D9CF', 1) } },
  },
  cafeteria: {
    pared: '#FCE8E0', zocalo: '#F1D2C6', nombre: 'Cafetería',
    fijo(c) {
      caja(c, 176, -48, 146, 48, '#A86F55', 3); caja(c, 170, -53, 156, 8, '#7E4F3B', 3); for (let i = 0; i < 6; i++) caja(c, 183 + i * 23, -40, 17, 34, '#BB8267', 2)
      for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#fff' : '#E8A598'; c.beginPath(); c.moveTo(172 + i * 17, -128); c.lineTo(189 + i * 17, -128); c.lineTo(189 + i * 17, -112); c.arc(180.5 + i * 17, -112, 8.5, 0, PI); c.lineTo(172 + i * 17, -128); c.fill() }
      caja(c, 254, -92, 48, 39, '#54667a', 5); caja(c, 259, -87, 38, 10, '#8BA888', 2); caja(c, 266, -72, 24, 5, '#cfd6de'); caja(c, 192, -66, 34, 13, 'rgba(255,255,255,.75)', 4); bola(c, 201, -58, 5, '#D9A35F'); bola(c, 214, -58, 5, '#C98B5E')
      caja(c, 112, -36, 40, 5, '#7E4F3B', 2); linea(c, [132, -32], [132, -2], '#7d8a96', 3); linea(c, [120, -1], [144, -1], '#7d8a96', 3)
    },
    vivo(c, t) { caja(c, 272, -62, 11, 9, '#fff', 2); caja(c, 126, -43, 10, 7, '#fff', 2); for (const [x, y] of [[277, -64], [131, -45]]) for (let i = 0; i < 3; i++) { const q = (t * 0.45 + i / 3) % 1; bola(c, x + 3 * sin(q * 7 + i), y - 22 * q, 2 + 3 * q, `rgba(255,255,255,${0.75 * (1 - q)})`) } },
  },
  biblioteca: {
    pared: '#F6E9D9', zocalo: '#E7D2BA', nombre: 'Biblioteca',
    fijo(c) {
      caja(c, 136, -128, 186, 128, '#9A6B4B', 3); for (let e = 0; e < 4; e++) { const y = -122 + e * 31; caja(c, 142, y, 174, 26, '#6E4A33'); let q = 144, i = 0; while (q < 310) { const an = 5 + 6 * ruido(e * 31 + i * 3), al = 16 + 9 * ruido(e * 17 + i * 5); if (ruido(e * 7 + i * 11) > 0.1) { const col = ['#E8A598', '#8BA888', '#F3E4D4', '#5E7D99', '#D9A93B', '#C4655A'][floor(ruido(e * 13 + i * 7) * 6)]; caja(c, q, y + 26 - al, an, al, col, 1); caja(c, q + 1, y + 29 - al, an - 2, 2, 'rgba(255,255,255,.5)') } q += an + 0.8; i++ } }
      linea(c, [232, -128], [214, 0], '#C99B6D', 4); linea(c, [250, -128], [232, 0], '#C99B6D', 4); for (let i = 0; i < 6; i++) linea(c, [230 - i * 2.9, -112 + i * 20], [247 - i * 2.9, -112 + i * 20], '#C99B6D', 3)
    },
    vivo() {},
  },
  radiologia: {
    pared: '#4b637b', zocalo: '#3d5269', nombre: 'Radiología',
    fijo(c) {
      for (const [x, w] of [[132, 84], [226, 62]]) { caja(c, x, -122, w, 66, '#22303e', 4); caja(c, x + 4, -118, w - 8, 58, '#E4F3FB', 2) }
      c.strokeStyle = '#5b7288'; c.lineCap = 'round'; c.lineWidth = 4; c.beginPath(); c.moveTo(174, -114); c.lineTo(174, -64); c.stroke(); c.lineWidth = 2.6
      for (let i = 0; i < 5; i++) for (const l of [-1, 1]) { c.beginPath(); c.moveTo(174, -110 + i * 8); c.quadraticCurveTo(174 + l * 25, -112 + i * 8, 174 + l * (24 - i), -98 + i * 8); c.stroke() }
      c.fillStyle = 'rgba(91,114,136,.5)'; c.beginPath(); c.ellipse(181, -80, 10, 13, 0.4, 0, TAU); c.fill()
      c.lineWidth = 4.4; for (const [a, b] of [[[250, -66], [250, -86]], [[258, -66], [258, -88]], [[266, -66], [267, -86]]]) linea(c, a, b, '#5b7288', 5); for (let i = 0; i < 4; i++) linea(c, [248 + i * 7, -90], [244 + i * 10, -110 + abs(i - 1.5) * 4], '#5b7288', 3.2)
      caja(c, 150, -40, 128, 8, '#DDE5EC', 4); caja(c, 166, -32, 10, 32, '#9FB0C0'); caja(c, 252, -32, 10, 32, '#9FB0C0'); caja(c, 302, -132, 12, 132, '#8EA1B3', 3); caja(c, 272, -74, 38, 18, '#DDE5EC', 6)
    },
    vivo(c, t) { const g = c.createRadialGradient(200, -90, 4, 200, -90, 110); g.addColorStop(0, `rgba(228,243,251,${0.2 + 0.04 * sin(t * 9)})`); g.addColorStop(1, 'rgba(228,243,251,0)'); c.fillStyle = g; c.fillRect(90, -ALTO, 230, ALTO) },
  },
  laboratorio: {
    pared: '#EAF0F6', zocalo: '#D3DEE8', nombre: 'Laboratorio',
    fijo(c) {
      caja(c, 136, -46, 186, 46, '#fff', 3); caja(c, 130, -51, 198, 7, '#7E93A8', 3); for (let i = 0; i < 4; i++) { caja(c, 142 + i * 45, -38, 39, 32, '#EDF2F6', 3); caja(c, 156 + i * 45, -34, 11, 3, '#9FB0C0', 1) }
      caja(c, 146, -96, 166, 5, '#9FB0C0', 2); for (let i = 0; i < 9; i++) { const h = 13 + 11 * ruido(i * 7), col = ['#E8A598', '#8BA888', '#D9A93B', '#8FB4D6'][i % 4]; caja(c, 151 + i * 17.6, -96 - h, 11, h, col, 3); caja(c, 154 + i * 17.6, -100 - h, 5, 5, '#fff', 1) }
      c.fillStyle = INK; caja(c, 278, -55, 32, 5, INK, 2); linea(c, [302, -54], [300, -76], INK, 5); linea(c, [300, -76], [284, -84], INK, 5); caja(c, 279, -88, 9, 24, '#54667a', 2)
    },
    vivo(c, t) {
      const matraz = (x, col, s) => { c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.moveTo(x - 4, -82); c.lineTo(x + 4, -82); c.lineTo(x + 4, -72); c.lineTo(x + 14, -51); c.lineTo(x - 14, -51); c.lineTo(x - 4, -72); c.fill(); c.strokeStyle = '#A9BCCD'; c.lineWidth = 1.6; c.stroke(); c.fillStyle = col; c.beginPath(); c.moveTo(x - 7.5, -64); c.lineTo(x + 7.5, -64); c.lineTo(x + 12.6, -52); c.lineTo(x - 12.6, -52); c.fill(); for (let i = 0; i < 4; i++) { const q = (t * 0.7 + i / 4 + s) % 1; bola(c, x + 6 * sin(i * 2.4 + s), -54 - 34 * q, 1.4 + 2 * q, q < 0.35 ? 'rgba(255,255,255,.85)' : `rgba(170,200,220,${0.8 * (1 - q)})`) } }
      matraz(166, '#E8A598', 0); matraz(203, '#8BC29A', 0.4); for (let i = 0; i < 4; i++) { caja(c, 228 + i * 10, -72, 6, 20, 'rgba(255,255,255,.9)', 3); caja(c, 228 + i * 10, -62, 6, 10, ['#C4655A', '#D9A93B', '#8FB4D6', '#8BA888'][i], 3) } caja(c, 225, -61, 42, 4, '#7E93A8', 1)
    },
  },
  quirofano: {
    pared: '#DDECE7', zocalo: '#C3DAD2', nombre: 'Quirófano',
    fijo(c) {
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.2; for (let x = 0; x < 330; x += 22) { c.beginPath(); c.moveTo(x, -ALTO); c.lineTo(x, 0); c.stroke() } for (let y = -132; y < 0; y += 22) { c.beginPath(); c.moveTo(0, y); c.lineTo(330, y); c.stroke() }
      linea(c, [214, -ALTO], [214, -122], '#8EA1B3', 5); linea(c, [214, -122], [196, -112], '#8EA1B3', 5); c.fillStyle = '#54667a'; c.beginPath(); c.ellipse(196, -106, 40, 9, 0, PI, TAU); c.fill(); caja(c, 156, -107, 80, 6, '#cfd9e2', 3); for (let i = 0; i < 5; i++) bola(c, 166 + i * 15, -103, 4, '#FFF7DC')
      const g = c.createLinearGradient(0, -100, 0, 0); g.addColorStop(0, 'rgba(255,247,220,.75)'); g.addColorStop(1, 'rgba(255,247,220,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(160, -100); c.lineTo(232, -100); c.lineTo(270, 0); c.lineTo(122, 0); c.fill()
      caja(c, 150, -46, 108, 9, '#7FA79A', 4); caja(c, 144, -42, 120, 18, '#93BBAE', 4); caja(c, 198, -24, 12, 22, '#8EA1B3'); caja(c, 180, -4, 48, 4, '#8EA1B3', 2); caja(c, 152, -52, 22, 8, '#fff', 4); caja(c, 280, -64, 6, 64, '#8EA1B3'); caja(c, 262, -104, 46, 36, INK, 5)
    },
    vivo(c, t) { c.save(); c.beginPath(); c.rect(266, -100, 38, 28); c.clip(); c.strokeStyle = '#A9E0A2'; c.lineWidth = 1.8; c.beginPath(); for (let x = 0; x <= 38; x++) { const q = (x / 38 + t * 0.9) % 1, y = q < 0.45 ? 0 : q < 0.5 ? -12 * ((q - 0.45) / 0.05) : q < 0.58 ? -12 + 19 * ((q - 0.5) / 0.08) : q < 0.64 ? 7 - 7 * ((q - 0.58) / 0.06) : 0; c.lineTo(266 + x, -84 + y) } c.stroke(); c.restore() },
  },
}
// De arriba abajo: quien queda segundo opera; el último, siempre en la calle.
const POR_ALTURA = ['quirofano', 'laboratorio', 'radiologia', 'biblioteca', 'cafeteria', 'archivo']

/** El decorado fijo de cada sala se dibuja una vez y se guarda. */
const guardadas = new Map()
function decorado(id, s) {
  const clave = id + '|' + s.toFixed(2); let l = guardadas.get(clave)
  if (!l) {
    if (guardadas.size > 24) guardadas.clear()
    l = document.createElement('canvas'); l.width = Math.ceil(ANCHO * s); l.height = Math.ceil(ALTO * s)
    const c = l.getContext('2d'), q = SALAS[id]; c.scale(s, s); c.translate(0, ALTO); caja(c, 0, -ALTO, ANCHO, ALTO, q.pared); caja(c, 0, -30, ANCHO, 30, q.zocalo); q.fijo(c); guardadas.set(clave, l)
  }
  return l
}

// ── Piezas sueltas ─────────────────────────────────────────────────────
function copa(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s); const O = '#E3B23C', S = '#B9862A'
  c.strokeStyle = S; c.lineWidth = 3.4; for (const l of [-1, 1]) { c.beginPath(); c.ellipse(l * 13, -25, 7, 8, 0, 0, TAU); c.stroke() }
  const g = new Path2D(); g.moveTo(-14, -38); g.lineTo(14, -38); g.quadraticCurveTo(14, -12, 3, -9); g.lineTo(3, -4); g.lineTo(-3, -4); g.lineTo(-3, -9); g.quadraticCurveTo(-14, -12, -14, -38); g.closePath(); dosTonos(c, g, O, S, [2, -2]); caja(c, -10, -5, 20, 6, '#7E4F3B', 2)
  c.fillStyle = '#fff'; c.fillRect(-1.7, -32, 3.4, 12); c.fillRect(-6, -27.7, 12, 3.4); c.restore()
}
function helicoptero(c, x, y, t, mira, incl) {
  c.save(); c.translate(x, y); c.scale(mira, 1); c.rotate(incl)
  const cola = new Path2D(); cola.moveTo(-18, -8); cola.lineTo(-86, -13); cola.lineTo(-88, -5); cola.lineTo(-18, 10); cola.closePath(); dosTonos(c, cola, '#E8A598', '#C4655A', [0, -3]); caja(c, -95, -30, 9, 27, '#C4655A', 3); bola(c, -90, -14, 3, INK); c.save(); c.translate(-90, -14); c.rotate(t * 40); linea(c, [-11, 0], [11, 0], 'rgba(255,255,255,.8)', 2.4); c.restore()
  const cu = new Path2D(); cu.ellipse(6, 0, 42, 25, 0, 0, TAU); dosTonos(c, cu, '#FFF6F2', '#E2BDB2', [3, -4]); c.save(); c.clip(cu); caja(c, -40, 6, 92, 22, '#E8A598'); c.fillStyle = '#8FB9D3'; c.beginPath(); c.ellipse(32, -6, 21, 17, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(37, -13, 8, 4, 0.6, 0, TAU); c.fill(); c.restore()
  c.fillStyle = '#C4655A'; c.fillRect(-12.500, -13, 5, 16); c.fillRect(-18, -7.5, 16, 5); linea(c, [-16, 32], [36, 32], INK, 3); linea(c, [-6, 22], [-8, 32], INK, 2.4); linea(c, [22, 22], [24, 32], INK, 2.4)
  caja(c, 2, -36, 6, 13, INK); const r = 66 * abs(cos(t * 31)); linea(c, [5 - r, -37], [5 + r, -37], 'rgba(255,255,255,.85)', 3.4); c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.ellipse(5, -37, 68, 5, 0, 0, TAU); c.fill(); c.restore()
}
/** El guante con muelle que echa a cada uno en su planta. */
function guante(c, x, y, f) {
  if (f <= 0) return
  const l = 92 * f, n = 7; c.strokeStyle = '#8c98a4'; c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x, y); for (let i = 1; i < n * 2; i++) c.lineTo(x + (l * i) / (n * 2), y + (i % 2 ? -8 : 8)); c.lineTo(x + l, y); c.stroke()
  const g = new Path2D(); g.roundRect(x + l - 2, y - 14, 30, 27, 12); g.roundRect(x + l + 2, y - 21, 17, 15, 7); dosTonos(c, g, '#E8715F', '#B04A3C', [2, -3]); caja(c, x + l - 6, y - 10, 8, 20, '#fff', 2)
}
const POSTES = { enfado: (t) => { const g = sin(t * 11); return P([0, -46 - 1.5 * abs(g)], 0.08, 0.1, [6, -5 * max(0, g)], [-6, -5 * max(0, -g)], [13, -40 + 5 * g], [-8, -40 - 5 * g], 1, 1) },
  encoge: (t) => { const s = 3 * suave(lim(1.6 * sin(t * 1.7))); return P([0, -47], 0.02, 0.12, [5, 0], [-5, 0], [24, -60 - s], [-19, -60 - s]) },
  mira: (t) => P([0, -47], -0.05, -0.38 + 0.03 * sin(t * 2), [6, 0], [-6, 0], [15, -84], [-7, -46]),
  aporrea: (t) => { const g = sin(t * 15); return P([0, -46], 0.22, -0.1, [5, 0], [-9, 0], [27, -72 + 9 * g], [27, -72 - 9 * g], 1, 1) },
  sentado: (t) => mueve(P([-38, -9], 0.26, 0.42, [-8, 0], [-14, 0], [-16, -20], [-22, -18]), { ...TODO(24), ca: [24, 0.6 * sin(t * 1.8)] }) }

// ── La escena ──────────────────────────────────────────────────────────
export function pintaAscensorDibujado(e, c) {
  const { w, h, t, quieto } = e, g = e.guion, grupos = e.grupos, n = grupos.length, ts = quieto ? g.fin + 1 : e.ts, m = max(1, n - 1), yAzotea = -m * F
  // Lo que hay encima, como en ascensor.js: el titular (en ancho va a un lado) y, por abajo, los mandos y los resultados que asoman
  const { arriba, abajo } = e.encima, movil = w < 600, techo = movil ? min(arriba, h * 0.34) : 0
  // Cámara: de cerca siguiendo la cabina; al final se aleja hasta que cabe el edificio
  const s1 = min(h / (movil ? 330 : 250), (movil ? 0.95 : 0.64) * w / (DER - IZQ + 14)), alto = m * F + 215, s2 = min(s1, (h - abajo - techo) * 0.97 / alto), le = suave(av(ts, g.lejos, g.fin - g.lejos))
  const s = Math.exp(mix(Math.log(s1), Math.log(s2), le)); let yc = 0; for (let i = 0; i < 6; i++) yc += yCabina(g, ts - i * 0.05) / 6
  const cerca = mix(yc - 62, yAzotea - 78, suave(av(ts, g.cima.llega - 0.3, 1.1))), ay0 = h * (movil ? 0.6 : 0.55), cy0 = min(cerca, -(h - 34 - ay0) / s1) // sin enseñar más calle de la cuenta
  // Se aleja contando desde la azotea: si no, a medio camino se mete detrás del titular
  const cy = yAzotea, ay = mix(ay0 + (yAzotea - cy0) * s1, h - abajo - 24 * s2 + yAzotea * s2, le)
  const ax = w * (movil ? 0.5 : mix(0.665, 0.7, le)), cx = (IZQ + DER) / 2, X = (x) => ax + (x - cx) * s, Y = (y) => ay + (y - cy) * s
  const mundo = () => c.setTransform(e.dpr * s, 0, 0, e.dpr * s, e.dpr * (ax - cx * s), e.dpr * (ay - cy * s)), pantalla = () => c.setTransform(e.dpr, 0, 0, e.dpr, 0, 0)
  const ve = (y0, y1) => Y(y1) > -30 && Y(y0) < h + 30, yCab = yCabina(g, ts)

  cielo(c, e, w, h, mix(cy0, 0, le), s); if (ts > g.cima.llega + 0.9) e.fuegos(c, ts - g.cima.llega - 0.9, 0)
  mundo(); calle(c, t, X, w, s, ax, cx); 
  // Edificio
  const S = e.dpr * s
  caja(c, IZQ - 12, yAzotea - 3, DER - IZQ + 24, m * F + 6, '#54697e', 3); caja(c, IZQ - 7, yAzotea, DER - IZQ + 14, m * F, '#3a4d60')
  for (let i = 0; i < m; i++) {
    const y = -i * F, sala = i === 0 ? 'urgencias' : POR_ALTURA[min(m - 1 - i, 5)]
    if (!ve(y - F, y + 12)) continue
    c.save(); c.translate(58, y - LOSA * 0); c.drawImage(decorado(sala, max(0.35, round(S * 5) / 5)), 0, -ALTO, ANCHO, ALTO); c.beginPath(); c.rect(0, -ALTO, ANCHO, ALTO); c.clip(); SALAS[sala].vivo(c, t); 
    // A oscuras hasta que alguien llega; entonces se enciende la luz
    const luz = i === 0 ? 1 : suave(av(ts, g.plantas[i].abre - 0.1, 0.16)) * (ts > g.plantas[i].abre + 0.1 || floor(ts * 30) % 2 ? 1 : 0.5); if (luz < 1) { c.fillStyle = `rgba(22,33,46,${0.72 * (1 - luz)})`; c.fillRect(0, -ALTO, ANCHO, ALTO) }
    c.restore()
    const p = grupos[i].puesto, col = MEDALLA[p] || '#7d8a96'; bola(c, 90, y - 112, 19, '#fff'); bola(c, 90, y - 112, 16, col); rotulo(c, `${p}.º`, 91, y - 111, 15, '#fff')
    c.fillStyle = '#54697e'; c.fillRect(IZQ - 7, y - F, DER - IZQ + 14, LOSA); caja(c, DER, y - F, 7, F, '#54697e')
  }
  // Hueco, guías y cable
  caja(c, IZQ, yAzotea, 58 - IZQ, m * F, '#1c2936'); c.strokeStyle = '#33475a'; c.lineWidth = 3; for (const x of [-55, 50]) { c.beginPath(); c.moveTo(x, yAzotea); c.lineTo(x, 0); c.stroke() }
  for (let i = 0; i < m * 3; i++) { const y = -i * 50 - 20; if (ve(y - 4, y + 4)) caja(c, IZQ + 2, y, 58 - IZQ - 4, 2, '#26384a') }
  azotea(c, e, g, ts, t, yAzotea, grupos)
  linea(c, [-14, yCab - 126], [-14, yAzotea - 130], '#8c98a4', 1.8); linea(c, [6, yCab - 126], [6, yAzotea - 130], '#8c98a4', 1.8)
  cabina(c, e, g, ts, t, yCab, grupos)
  // Puertas de planta
  for (let i = 0; i <= m; i++) { const p = i === m ? g.cima : g.plantas[i], y = -i * F; if (!p || (i === m && n < 2) || !ve(y - F, y)) continue; const ab = abierta(p, ts); caja(c, 52, y - 112, 8, 112 * (1 - 0.92 * ab), i === m ? '#8fa3b5' : '#c9d3dc', 2); caja(c, 50, y - 128, 12, 17, '#54697e', 2); bola(c, 56, y - 119.500, 3.4, ab > 0.05 ? '#FFD27A' : '#2c3e50') }
  // Los que ya se han quedado, y los que salen volando
  for (let i = 0; i < n - 1; i++) if (ve(-i * F - F, -i * F + 6)) grupos[i].gente.forEach((j, q) => enPlanta(c, e, g, ts, t, i, j, q, grupos[i].gente.length))
  ganadores(c, e, g, ts, t, yAzotea, grupos[n - 1])
  pantalla()
  // Nombres
  for (let i = 0; i < n; i++) grupos[i].gente.forEach((j, q) => nombre(c, e, g, ts, i, j, q, grupos[i], n, X, Y, s))
  if (le < 1) marcador(c, e, g, ts, grupos, w, h, movil, 1 - suave(av(ts, g.titulo - 0.25, 0.25)))
}
const abierta = (p, ts) => suave(av(ts, p.abre, 0.14)) * (p.cierra === undefined ? 1 : 1 - suave(av(ts, p.cierra, 0.16)))

function cielo(c, e, w, h, cy, s) {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#16212e'); g.addColorStop(0.75, '#3a546f'); g.addColorStop(1, '#6d7f92'); c.fillStyle = g; c.fillRect(0, 0, w, h)
  const dy = -cy * 0.05
  for (let i = 0; i < 46; i++) { const y = (ruido(i * 5 + 2) * h * 0.95 + dy) % h; c.fillStyle = `rgba(223,232,242,${0.35 + 0.4 * ruido(i * 11) + 0.2 * sin(e.t * 2 + i)})`; c.beginPath(); c.arc(ruido(i * 3 + 1) * w, y, 0.6 + ruido(i * 7) * 1, 0, TAU); c.fill() }
  const lx = w * (w < 600 ? 0.93 : 0.53), ly = h * (w < 600 ? 0.2 : 0.16) + dy * 0.3, R = min(w, h) * 0.085; bola(c, lx, ly, R * 1.7, 'rgba(255,244,214,.07)'); bola(c, lx, ly, R, '#FFF1CF'); for (const [a, b, r] of [[-0.3, -0.2, 0.2], [0.35, 0.2, 0.26], [-0.1, 0.45, 0.13]]) bola(c, lx + a * R, ly + b * R, r * R, '#EBD9AE')
  // Dos filas de ciudad, con más o menos distancia
  for (const [k, col, amp, luz] of [[0.16, '#2c4055', 0.32, 0.25], [0.32, '#233446', 0.22, 0.5]]) {
    const base = h * (0.93 + (k - 0.16) * 0.4) - cy * s * k * 0.5, an = max(34, w / 17)
    for (let i = -1; i * an < w; i++) { const al = h * amp * (0.45 + ruido(i * 7 + k * 90)), x = i * an; c.fillStyle = col; c.fillRect(x, base - al, an + 1, h * 3); for (let q = 0; q < 8; q++) if (ruido(i * 31 + q * 3 + k * 50) > 0.62) { c.fillStyle = `rgba(255,220,150,${luz})`; c.fillRect(x + 6 + (q % 3) * (an / 3.4), base - al + 9 + floor(q / 3) * 15, 5, 7) } }
  }
}
function calle(c, t, X, w, s, ax, cx) {
  const x0 = cx - ax / s - 20, W = w / s + 40; caja(c, x0, 0, W, 9, '#8b9aa8'); caja(c, x0, 8, W, 400, '#3b4855'); for (let x = floor(x0 / 60) * 60; x < x0 + W; x += 60) caja(c, x, 22, 32, 4, 'rgba(255,255,255,.55)')
  for (const [x, r] of [[-108, 30], [-158, 22], [432, 26]]) { caja(c, x - 3, -34, 6, 34, '#6E4A33'); bola(c, x, -46, r, '#5b7c5c'); bola(c, x + r * 0.25, -52, r * 0.72, '#6f9470') }
  // Ambulancia
  c.save(); c.translate(478, 0); const on = floor(t * 6) % 2; const cu = new Path2D(); cu.roundRect(0, -62, 92, 50, 7); cu.roundRect(80, -46, 34, 34, 7); dosTonos(c, cu, '#fff', '#cdd6e0', [2, -3]); caja(c, 0, -34, 114, 8, '#E8A598'); caja(c, 90, -42, 17, 15, '#8FB9D3', 3); c.fillStyle = '#C4655A'; c.fillRect(38, -56, 6, 18); c.fillRect(32, -50, 18, 6); bola(c, 22, -10, 11, INK); bola(c, 22, -10, 5, '#cfd6de'); bola(c, 88, -10, 11, INK); bola(c, 88, -10, 5, '#cfd6de'); caja(c, 58, -69, 18, 8, on ? '#F0604E' : '#6FB4E8', 3); bola(c, 67, -66, 26, on ? 'rgba(240,96,78,.2)' : 'rgba(111,180,232,.2)'); c.restore()
}

function azotea(c, e, g, ts, t, y, grupos) {
  caja(c, IZQ - 18, y - 6, DER - IZQ + 36, 14, '#7b8fa2', 3); caja(c, 80, y - 13, DER - 78, 8, '#a9b7c4', 2)
  // Caseta del ascensor, de cristal
  caja(c, IZQ - 2, y - 146, 62 - IZQ, 12, '#54697e', 3); caja(c, IZQ - 2, y - 135, 6, 130, '#54697e'); c.fillStyle = 'rgba(170,205,225,.16)'; c.fillRect(IZQ + 4, y - 135, 56 - IZQ, 130)
  // Baliza y manga de viento
  linea(c, [-30, y - 146], [-30, y - 178], '#8c98a4', 2.4); const b = 0.5 + 0.5 * sin(t * 4); bola(c, -30, y - 180, 3.6, '#F0604E'); bola(c, -30, y - 180, 13, `rgba(240,96,78,${0.35 * b})`)
  linea(c, [382, y - 10], [382, y - 92], '#cfd6de', 2.6); for (let i = 0; i < 4; i++) { const q = 10 - i * 1.7, x = 382 + i * 11, d = 3 * sin(t * 3 + i * 0.8) * (i / 3); c.fillStyle = i % 2 ? '#fff' : '#E8715F'; c.beginPath(); c.moveTo(x, y - 90 - q + d); c.lineTo(x + 11, y - 90 - q + 1.7 + d); c.lineTo(x + 11, y - 90 + q - 1.7 + d); c.lineTo(x, y - 90 + q + d); c.fill() }
  // Helipuerto: luces que corren
  for (let i = 0; i < 9; i++) { const on = (i + floor(t * 6)) % 3 === 0; bola(c, 98 + i * 33, y - 15, 3, on ? '#FFD27A' : '#5d6b79'); if (on) bola(c, 98 + i * 33, y - 15, 9, 'rgba(255,210,122,.25)') }
  // El nombre de quien gana, en neón
  const gana = grupos.at(-1).gente, txt = (gana.length > 1 ? 'EMPATE' : gana[0].nombre).toUpperCase(), on0 = g.cima.llega + 0.75
  c.font = `900 40px ${familiaLetra()}`; const w0 = c.measureText(txt).width + (txt.length - 1) * 3, k = min(1, (gana.length > 1 ? 160 : 186) / w0), an = w0 * k, x0 = (gana.length > 1 ? 292 : 274) - an / 2, yy = y - 118
  for (const x of [x0 + 6, x0 + an - 6]) linea(c, [x, y - 12], [x, yy + 18 * k], '#54697e', 4); for (const d of [12, 24]) linea(c, [x0 - 6, yy + 6 + d * k], [x0 + an + 6, yy + 6 + d * k], '#54697e', 3)
  c.save(); c.translate(x0, yy); c.scale(k, k); c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round'; let x = 0
  ;[...txt].forEach((l, i) => {
    const d = ts - on0 - i * 0.09, on = d > 0.22 || (d > 0 && floor(d * 32) % 2 === 0)
    if (on) { c.shadowColor = '#FF8E7A'; c.shadowBlur = 18 * e.dpr; c.strokeStyle = '#FFD9CF'; c.fillStyle = '#FFF6F2' } else { c.shadowBlur = 0; c.strokeStyle = '#41566b'; c.fillStyle = '#33475a' }
    c.lineWidth = 5; c.strokeText(l, x, 0); c.fillText(l, x, 0); c.shadowBlur = 0; x += c.measureText(l).width + 3
  }); c.restore()
}

function cabina(c, e, g, ts, t, y, grupos) {
  const n = grupos.length; let sube = 0, dudando = 0; for (const p of g.plantas) if (p.sale !== undefined && ts > p.sale && ts < p.llega) { sube = 1; if (p.duda) { const f = av(ts, p.sale, p.llega - p.sale); if (f > 0.38 && f < 0.7) dudando = 1 } }
  const llegada = g.plantas.reduce((a, p) => (p.llega !== undefined && ts > p.llega ? max(a, Math.exp(-(ts - p.llega) * 9) * cos((ts - p.llega) * 34)) : a), 0), dy = 3 * llegada + (dudando ? 1.8 * sin(ts * 80) : sube ? 0.7 * sin(ts * 46) : 0)
  c.save(); c.translate(0, y + dy)
  caja(c, -50, -126, 100, 126, '#C9B08A', 4); caja(c, -46, -121, 92, 116, '#FDF4E8', 2); caja(c, -46, -46, 92, 2.6, '#D9C39E'); caja(c, -46, -8, 92, 5, '#C9B08A'); caja(c, -22, -121, 44, 5, '#FFF9E6', 2)
  const os = dudando && floor(ts * 14) % 3; const gl = c.createLinearGradient(0, -118, 0, -30); gl.addColorStop(0, 'rgba(255,244,200,.7)'); gl.addColorStop(1, 'rgba(255,244,200,0)'); if (!os) { c.fillStyle = gl; c.fillRect(-46, -118, 92, 90) }
  // Quién sigue dentro: el próximo en bajar va junto a la puerta
  const dentro = []; for (let i = n - 1; i >= 1; i--) grupos[i].gente.forEach((j) => { const p = i === n - 1 ? g.cima : g.plantas[i]; if (ts < p.echa) dentro.push([j, i, p]) })
  const q = dentro.length, sep = q > 1 ? min(25, 62 / (q - 1)) : 0
  dentro.forEach(([j, i], k) => {
    const mx = (k - (q - 1) / 2) * sep; j._x ??= mx; j._x += (mx - j._x) * (e.quieto ? 1 : 0.16)
    const nerv = i < n - 1 || dudando ? 1 : 0; let po = parado(t * (nerv ? 1.25 : 0.8), j.orden); po = { ...po, cb: dudando ? 0.1 + 0.4 * sin(ts * 9 + k) : -0.22, bo: dudando ? 1 : 0 }
    if (sube && !dudando) po = mueve(po, { ca: [0, 3] })
    c.save(); c.translate(j._x, -5); c.scale(0.94, 0.94); if (dudando && k % 2) c.scale(-1, 1); cuerpo(c, po, aspectoDe(j.id, j.orden, botDe(j)), j.orden, t); c.restore()
  })
  if (os) { c.fillStyle = 'rgba(22,33,46,.55)'; c.fillRect(-46, -121, 92, 116) }
  // Guante
  for (let i = 1; i < n - 1; i++) { const p = g.plantas[i], d = ts - p.echa + 0.07; if (d > 0 && d < 0.5) guante(c, -46, -58, d < 0.09 ? d / 0.09 : 1 - suave(lim((d - 0.14) / 0.3))) }
  // Puerta de la cabina: solo se abre en su planta
  let ab = 0; for (const p of [...g.plantas, g.cima]) ab = max(ab, abierta(p, ts)); caja(c, 44, -118, 6, 113 * (1 - 0.92 * ab), '#A98F67', 2)
  c.restore()
}

/** Dónde está en su planta quien ya ha salido, y qué hace. */
function enPlanta(c, e, g, ts, t, i, j, q, cuantos) {
  const p = g.plantas[i], a = aspectoDe(j.id, j.orden, botDe(j)), y = -i * F - 1, d = ts - p.echa, X1 = 58 + (cuantos > 1 ? 40 + q * 46 : 62)
  c.save()
  if (i === 0) {
    // El último llega corriendo y se le cierra la puerta en las narices
    const llega = 0.72 + q * 0.12, f = av(ts, 0, llega), x = mix(58 + 300 + q * 50, 82 + q * 40, f), z = ts - llega
    c.translate(x, y); c.scale(-1, 1)
    if (z < 0) cuerpo(c, { ...corre(f * 6), bo: 1 }, a, j.orden, t)
    else if (z < 0.42) { const k = z / 0.42; c.translate(-26 * sin(PI * k * 0.5), 0); c.scale(1 - 0.34 * Math.exp(-z * 16), 1 + 0.12 * Math.exp(-z * 16)); cuerpo(c, { ...P([0, -46], -0.3 * sin(PI * k), -0.1, [8, 0], [-8, 0], [20, -70], [14, -76], 1) }, a, j.orden, t) }
    else { const h = suave(av(z, 2.6 + q * 0.3, 0.4)); c.translate(-26 + 14 * suave(av(z, 0.42, 0.25)), 0); cuerpo(c, mezcla(POSTES.aporrea(t + q), POSTES.sentado(t), h), a, j.orden, t) }
    c.restore(); if (z > 0 && z < 0.3) golpetazo(c, 62, y - 78, z / 0.3); return
  }
  if (d < 0) { c.restore(); return }
  const vuelo = 0.46
  if (d < vuelo) {
    // Sale despedido: una voltereta y a su sitio
    const f = d / vuelo, x = mix(20, X1, f), al = -46 * 4 * f * (1 - f) * 0.62; c.translate(x, y + al - 48); c.rotate(TAU * fuera(f)); c.translate(0, 48); cuerpo(c, f < 0.85 ? SALTO : mezcla(SALTO, ATERRIZA, (f - 0.85) / 0.15), a, j.orden, t, null, true)
  } else {
    const z = d - vuelo, puesto = e.grupos[i].puesto, po = puesto === 2 ? (z < 1.4 ? POSTES.mira(t) : celebra(3, t)) : puesto === 3 ? celebra(2, t) : i % 3 === 0 ? POSTES.enfado(t) : i % 3 === 1 ? POSTES.encoge(t) : POSTES.mira(t)
    c.translate(X1, y); const gira = i % 2 && puesto > 3 ? cos(PI * suave(av(z, 0.3, 0.2))) : 1; c.scale(abs(gira) < 0.08 ? 0.08 : gira, 1); cuerpo(c, mezcla(ATERRIZA, po, suave(lim(z / 0.24))), a, j.orden, t)
  }
  c.restore(); const pz = av(d, vuelo, 0.36); if (pz > 0 && pz < 1) for (let k = 0; k < 6; k++) bola(c, X1 + (k - 2.5) * (6 + 9 * pz), y - 2 - 7 * pz * ruido(k), 3 + 6 * pz, `rgba(255,255,255,${0.55 * (1 - pz)})`)
}
function golpetazo(c, x, y, f) { c.strokeStyle = `rgba(255,210,122,${1 - f})`; c.lineWidth = 4; c.lineCap = 'round'; for (let i = 0; i < 7; i++) { const a = -PI / 2 + (i / 6) * PI, r = 12 + 26 * f; c.beginPath(); c.moveTo(x + cos(a) * r * 0.6, y + sin(a) * r * 0.6); c.lineTo(x + cos(a) * r, y + sin(a) * r); c.stroke() } }

function ganadores(c, e, g, ts, t, y, grupo) {
  const z = ts - g.cima.echa, suelo = y - 13, L = g.cima.llega, xs = grupo.gente.map((_, q) => XG + (q - (grupo.gente.length - 1) / 2) * 52)
  if (z >= 0) grupo.gente.forEach((j, q) => {
    const a = aspectoDe(j.id, j.orden, botDe(j)), f = av(z, 0.05 + q * 0.1, 0.62), x = mix(24, xs[q], f)
    c.save()
    if (f < 1) { const sal = f > 0.62 ? sin((PI * (f - 0.62)) / 0.38) : 0; c.translate(x, suelo - 34 * sal); cuerpo(c, sal ? SALTO : corre((x - 24) / 42), a, j.orden, t) }
    else { const coge = ts > L + 1.62 && q === 0, po = celebra(1, t); c.translate(x, suelo); cuerpo(c, coge ? { ...po, mc: [15, -109 + 3 * sin(t * 10)], ml: [-1, -109 + 3 * sin(t * 10)], ca: po.ca } : po, a, j.orden, t) }
    c.restore()
  })
  // El helicóptero trae la copa colgando, la suelta en sus manos y se va
  const v = av(ts, L + 0.35, 1.25), va = av(ts, L + 1.9, 1.5)
  if (ts > L + 0.3 && va < 1) {
    const x = mix(760, xs[0] + 4, fuera(v)) - 620 * va ** 2, hy = mix(y - 330, y - 268, suave(v)) - 170 * va ** 1.6 + 3 * sin(t * 3), inc = -0.2 * (1 - v) - 0.24 * va; helicoptero(c, x, hy, t, -1, -inc)
    const mano = suelo - 109, sue = ts > L + 1.62, bal = 0.35 * sin(ts * 5) * (1 - v), yc = sue ? mix(mano, hy + 40, suave(av(ts, L + 1.62, 0.3))) : mix(hy + 60, mano - 14, suave(v)), xc = x + sin(bal) * (yc - hy); linea(c, [x, hy + 24], [xc, yc - 30], '#dfe5ec', 2); if (!sue) copa(c, xc, yc, 1.2)
  }
  if (ts >= L + 1.62) { const po = 3 * sin(t * 10), s = 1.25 + 0.4 * (1 - elastico(av(ts, L + 1.62, 0.5))); copa(c, xs[0] + 7, suelo - 108 + po, s); const br = (t * 0.7) % 1, r = 9 * sin(PI * br); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.2 : r, an = (i * PI) / 4; c.lineTo(xs[0] + 20 + cos(an) * rr, suelo - 150 + po + sin(an) * rr) } c.fill() }
}

/** Nombres: siempre al mismo tamaño en pantalla, esté la cámara cerca o lejos. */
function nombre(c, e, g, ts, i, j, q, grupo, n, X, Y, s) {
  const gana = i === n - 1, p = gana ? g.cima : g.plantas[i], f = e.quieto ? 1 : av(ts, i === 0 && !gana ? 1.0 : p.echa + (gana ? 0.75 : 0.5), 0.25); if (f <= 0) return
  const k = grupo.gente.length, x = gana ? XG + ((k - 1) / 2) * 52 : i === 0 ? 96 + (k - 1) * 46 : 58 + (k > 1 ? 40 + (k - 1) * 46 : 62), H = lim(s * 34, 16, 27), y = Y(gana ? -max(1, n - 1) * F - 13 - 34 : -i * F - 62) + (q - (k - 1) / 2) * (H + 3), soy = j.id === e.yo, a = aspectoDe(j.id, j.orden, botDe(j))
  let px = X(x) + (gana ? 30 : 24) * s + 8 // a su derecha; los empatados, uno debajo de otro
  c.save(); c.globalAlpha = f; c.font = `600 ${H * 0.46}px ${familiaLetra()}`; let no = soy ? 'Tú' : j.nombre; if (no.length > 13) no = no.slice(0, 12) + '…'; const W = H + c.measureText(no).width + 13
  if (px + W > e.w - 4) px = e.w - 4 - W; pildora(c, px, y - H / 2, W, H); c.fillStyle = soy ? '#fff' : 'rgba(22,33,46,.88)'; c.fill(); c.lineWidth = 2; c.strokeStyle = a.equipo; c.stroke(); e.cara(c, { avatar: j.avatar, conectado: true, aspecto: a }, px + H / 2, y, H / 2 - 2.5)
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = soy ? INK : '#fff'; c.fillText(no, px + H + 3, y + 0.5); c.restore()
}

/** El indicador del ascensor: por dónde va y quién se queda. */
function marcador(c, e, g, ts, grupos, w, h, movil, alfa) {
  if (alfa <= 0) return
  const n = grupos.length; let i = 0, sube = false; for (let k = 1; k < n; k++) { const p = k === n - 1 ? g.cima : g.plantas[k]; if (ts > p.sale) { sube = ts < p.llega; i = ts > (p.sale + p.llega) / 2 ? k : k - 1 } }
  const gr = grupos[i], arriba = i === n - 1, p = arriba ? g.cima : g.plantas[i], dicho = i === 0 ? ts > 1.0 : ts > p.echa + 0.1
  const A = movil ? 92 : 128, x = movil ? w / 2 - 128 : w * 0.17 - A / 2 + 10, y = movil ? 14 : h * 0.24
  c.save(); c.globalAlpha = alfa * (e.quieto ? 1 : suave(av(ts, 0, 0.3)))
  caja(c, x + 4, y + 4, A, A, 'rgba(10,16,23,.45)', A * 0.16); caja(c, x, y, A, A, INK, A * 0.16); caja(c, x + 5, y + 5, A - 10, A - 10, '#101923', A * 0.12)
  const cam = i === 0 ? 9 : ts - (p.sale + p.llega) / 2, vol = lim(cam / 0.16); c.save(); c.beginPath(); c.rect(x + 5, y + 5, A - 10, A - 10); c.clip()
  rotulo(c, arriba ? '1.º' : `${gr.puesto}.º`, x + A / 2, y + A * 0.44 + (1 - vol) * A * 0.4, A * 0.38, arriba ? '#FFD27A' : '#FFB4A6'); c.restore()
  for (let k = 0; k < 3; k++) { const q = (ts * 2.4 + k / 3) % 1; c.fillStyle = sube ? `rgba(169,199,166,${sin(PI * q)})` : 'rgba(255,255,255,.13)'; const xx = x + A / 2 + (k - 1) * A * 0.17, yy = y + A * 0.8; c.beginPath(); c.moveTo(xx - A * 0.055, yy + A * 0.035); c.lineTo(xx, yy - A * 0.05); c.lineTo(xx + A * 0.055, yy + A * 0.035); c.fill() }
  const ms = grupos[i], quien = dicho ? ms : null, y2 = (l) => (l.length < 2 ? l[0] : l.slice(0, -1).join(', ') + ' y ' + l.at(-1)), nom = quien && y2(quien.gente.map((j) => (j.id === e.yo ? 'Tú' : j.nombre)))
  const quedan = grupos.slice(dicho ? i + 1 : i).reduce((a, q) => a + q.gente.length, 0), yo = quien?.gente.some((j) => j.id === e.yo) && quien.gente.length === 1
  const l1 = nom ? (nom.length > 18 ? nom.slice(0, 17) + '…' : nom) : sube ? 'Subiendo…' : i === 0 ? 'Subid todos' : arriba ? 'Azotea' : '¿Quién se queda?', l2 = nom ? (arriba ? 'a la azotea' : yo ? 'te quedas aquí' : `se ${quien.gente.length > 1 ? 'quedan' : 'queda'} aquí`) : quedan > 1 && i > 0 ? `Quedan ${quedan} dentro` : ''
  const tx = movil ? x + A + 14 : x + A / 2, ty = movil ? y + A * 0.38 : y + A + 30, al = movil ? 'left' : 'center'; rotulo(c, l1, tx, ty, movil ? 19 : 23, '#fff', 900, al); rotulo(c, l2, tx, ty + (movil ? 22 : 26), movil ? 13 : 14.5, 'rgba(255,255,255,.85)', 500, al); c.restore()
}
