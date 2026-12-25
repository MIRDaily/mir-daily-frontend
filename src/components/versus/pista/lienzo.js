/* ════════════════════════════════════════════════════════════════════════
   Reproduce un Lottie dentro de un lienzo que ya lleva otras cosas.

   El reproductor oficial quiere un hueco propio en la página. En «Las puertas» cada corredor es
   un Lottie que se acerca, se aleja y pasa por delante y por detrás de otros, así que hace falta
   poder pintar cualquier fichero en cualquier sitio, a cualquier tamaño y en el fotograma que
   toque. Entiende lo que escriben los .py de LAB/versus (capas de formas y nulos, padres, curvas,
   rellenos, trazos —también discontinuos o a medio dibujar— y recortes) y nada más.

     const p = new Pelicula(json, { colores, traje, medalla })
     p.pinta(c, segundo, escala)     c ya colocado: (0, 0) es la esquina de la sala
     p.dura · p.desde                desde ese segundo, se repite

   Lo que no se mueve se guarda en una imagen y se reutiliza: el decorado cuesta una vez.

   El prototipo está en LAB/versus/ascensor/lienzo.js. Los tipos, en lienzo.d.ts.
═══════════════════════════════════════════════════════════════════════════ */
const TAU = Math.PI * 2
const rgb = (h) => [1, 3, 5].map((i) => +(parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3))
const quieta = (p) => !p || p.a !== 1
/** La silueta del gorro (`gorro_formas` de LAB/versus/muertes/medico.py), como en etiqueta.ts. */
const GORRO = [[-160, -36], [-154, -98], [-106, -160], [0, -186], [106, -160], [154, -98], [160, -36], [0, -65]]

/** Lo que vale una propiedad en el fotograma f. Entre claves se va en línea recta. */
function valor(p, f) {
  if (p.a !== 1) return p.k
  const k = p.k, n = k.length - 1
  if (f <= k[0].t) return k[0].s
  if (f >= k[n].t) return k[n].s
  let i = p.i || 0
  if (k[i].t > f) i = 0
  while (k[i + 1].t <= f) i++
  p.i = i
  const a = k[i], b = k[i + 1], u = (f - a.t) / (b.t - a.t), s = a.s, e = b.s, r = p.r || (p.r = new Array(s.length))
  for (let j = 0; j < s.length; j++) r[j] = s[j] + (e[j] - s[j]) * u
  return r
}
const uno = (v) => (typeof v === 'number' ? v : v[0])

function traza(q, F, cierra) {
  const { v, i, o } = F, n = v.length
  if (!n) return
  q.moveTo(v[0][0], v[0][1])
  for (let k = 1; k < n; k++) tramo(q, v[k - 1], o[k - 1], i[k], v[k])
  if (cierra) { tramo(q, v[n - 1], o[n - 1], i[0], v[0]); q.closePath() }
}
function tramo(q, a, o, i, b) {
  if (!o[0] && !o[1] && !i[0] && !i[1]) q.lineTo(b[0], b[1])
  else q.bezierCurveTo(a[0] + o[0], a[1] + o[1], b[0] + i[0], b[1] + i[1], b[0], b[1])
}
function trazaEntre(q, A, B, u, cierra) {
  const m = (a, b) => a + (b - a) * u, n = A.v.length, V = (k) => [m(A.v[k][0], B.v[k][0]), m(A.v[k][1], B.v[k][1])]
  let a = V(0); const ini = a; q.moveTo(a[0], a[1])
  const va = (k, l, b) => q.bezierCurveTo(a[0] + m(A.o[k][0], B.o[k][0]), a[1] + m(A.o[k][1], B.o[k][1]), b[0] + m(A.i[l][0], B.i[l][0]), b[1] + m(A.i[l][1], B.i[l][1]), b[0], b[1])
  for (let k = 1; k < n; k++) { const b = V(k); va(k - 1, k, b); a = b }
  if (cierra) { va(n - 1, 0, ini); q.closePath() }
}
function anade(q, s, f) {
  if (s.ty === 'el') { const p = valor(s.p, f), t = valor(s.s, f); q.moveTo(p[0] + t[0] / 2, p[1]); q.ellipse(p[0], p[1], Math.abs(t[0] / 2), Math.abs(t[1] / 2), 0, 0, TAU); return }
  const p = s.ks
  if (p.a !== 1) return traza(q, p.k, p.k.c)
  const k = p.k, n = k.length - 1
  if (f <= k[0].t) return traza(q, k[0].s[0], k[0].s[0].c)
  if (f >= k[n].t) return traza(q, k[n].s[0], k[n].s[0].c)
  let i = p.i || 0; if (k[i].t > f) i = 0; while (k[i + 1].t <= f) i++; p.i = i
  trazaEntre(q, k[i].s[0], k[i + 1].s[0], (f - k[i].t) / (k[i + 1].t - k[i].t), k[i].s[0].c)
}

/** La curva de una forma en el fotograma f. */
function curvaEn(p, f) {
  if (p.a !== 1) return p.k
  const k = p.k, n = k.length - 1
  if (f <= k[0].t) return k[0].s[0]
  if (f >= k[n].t) return k[n].s[0]
  let q = 0; while (k[q + 1].t <= f) q++
  const A = k[q].s[0], B = k[q + 1].s[0], u = (f - k[q].t) / (k[q + 1].t - k[q].t), m = (a, b) => a.map((x, j) => [x[0] + (b[j][0] - x[0]) * u, x[1] + (b[j][1] - x[1]) * u])
  return { c: A.c, v: m(A.v, B.v), i: m(A.i, B.i), o: m(A.o, B.o) }
}
/** Lo que mide, dando 12 pasos por tramo: para dibujar solo un trozo. */
function largo({ v, i, o, c }) {
  let s = 0
  for (let k = 1; k < v.length + (c ? 1 : 0); k++) {
    const a = v[k - 1], b = v[k % v.length], p = [a[0] + o[k - 1][0], a[1] + o[k - 1][1]], q = [b[0] + i[k % v.length][0], b[1] + i[k % v.length][1]]; let x = a[0], y = a[1]
    for (let n = 1; n <= 12; n++) { const u = n / 12, w = 1 - u, X = w * w * w * a[0] + 3 * w * w * u * p[0] + 3 * w * u * u * q[0] + u * u * u * b[0], Y = w * w * w * a[1] + 3 * w * w * u * p[1] + 3 * w * u * u * q[1] + u * u * u * b[1]; s += Math.hypot(X - x, Y - y); x = X; y = Y }
  }
  return s
}

const color = (k) => `rgb(${Math.round(k[0] * 255)},${Math.round(k[1] * 255)},${Math.round(k[2] * 255)})`
/** Prepara una lista de formas: qué curvas usa cada relleno y qué está quieto. */
function prepara(items) {
  const ops = []; let fija = true
  items.forEach((it, i) => {
    if (it.ty === 'gr') {
      const tr = it.it.find((x) => x.ty === 'tr'), d = prepara(it.it.filter((x) => x.ty !== 'tr'))
      const trFija = !tr || [tr.p, tr.a, tr.s, tr.r, tr.o].every(quieta), nada = trFija && (!tr || (!uno(tr.p.k) && !tr.p.k[1] && !uno(tr.a.k) && !tr.a.k[1] && tr.s.k[0] === 100 && tr.s.k[1] === 100 && !uno(tr.r.k)))
      ops.push({ ops: d.ops, tr, nada }); fija &&= d.fija && trFija
    } else if (it.ty === 'fl' || it.ty === 'st' || it.ty === 'gf') {
      const cs = items.slice(0, i).filter((x) => x.ty === 'sh' || x.ty === 'el'), qs = cs.every((x) => (x.ty === 'el' ? quieta(x.p) && quieta(x.s) : quieta(x.ks)))
      const col = it.c && quieta(it.c), w = it.w && quieta(it.w)
      // Un trozo del trazo (`tm`, sobre una sola curva) o rayas (`d`: raya y hueco)
      const tm = it.ty === 'st' ? items.slice(0, i).find((x) => x.ty === 'tm') : undefined, rayas = it.d ? ['d', 'g'].map((n) => it.d.find((x) => x.n === n).v.k) : null
      ops.push({ pinta: it, cs, camino: null, qs, col: col ? color(it.c.k) : null, tm, rayas }); fija &&= qs && !tm && (it.ty === 'gf' || col) && quieta(it.o) && (it.ty !== 'st' || w)
    }
  })
  return { ops: ops.reverse(), fija }
}

export class Pelicula {
  constructor(d, { colores = {}, traje = null, medalla = null } = {}) {
    this.w = d.w; this.h = d.h; this.fr = d.fr; this.dura = d.op / d.fr; this.desde = d.meta?.bucle ?? 0; this.nm = d.nm
    this.golpes = (d.markers || []).filter((m) => m.cm.startsWith('golpe')).map((m) => ({ t: m.tm / d.fr, f: +m.cm.split(' ')[1] || 1 }))
    viste(d, traje, medalla); tine(d, colores)
    this.capas = d.layers; this.por = new Map(d.layers.map((l) => [l.ind, l])); this.vez = 0; this.fotos = new Map()
    for (const l of d.layers) { const k = l.ks; l.kFija = [k.p, k.a, k.s, k.r].every(quieta); if (l.ty === 4) Object.assign(l, prepara(l.shapes)); if (l.hasMask) { l.mk = l.masksProperties[0].pt; l.mkFija = quieta(l.mk) } }
    const firme = (l) => l.kFija && (l.parent === undefined || firme(this.por.get(l.parent)))
    // De atrás hacia delante, juntando los tramos seguidos que no se mueven nunca
    this.pasos = []
    for (let i = d.layers.length - 1; i >= 0; i--) {
      const l = d.layers[i]; if (l.ty !== 4 || !l.ops.length) continue
      const f = l.fija && firme(l) && quieta(l.ks.o) && (!l.hasMask || l.mkFija), u = this.pasos.at(-1)
      if (f && u?.foto) u.capas.push(l); else this.pasos.push({ foto: f, capas: [l] })
    }
  }
  fotograma(s) { return (s < this.desde || this.dura <= this.desde ? Math.max(0, Math.min(s, this.dura - 0.001)) : this.desde + ((s - this.desde) % (this.dura - this.desde))) * this.fr }

  /** El gorro de quien sale, en el fotograma recién pintado y vuelto a colocar con `M`: su centro a lo ancho, lo más alto y lo más bajo. */
  gorro(M) {
    const l = (this.suGorro ??= this.capas.find((q) => q.nm === 'gorro') ?? null); if (!l) return null
    const [a, b, c, d, e, f] = this.matriz(l, this.va); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const [x, y] of GORRO) { const u = a * x + c * y + e, v = b * x + d * y + f, X = M.a * u + M.c * v + M.e, Y = M.b * u + M.d * v + M.f; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y) }
    return [(x0 + x1) / 2, y0, y1]
  }
  /** `s`: segundo; `e`: cuántos píxeles de verdad mide una unidad (para no guardar imágenes borrosas ni enormes). */
  pinta(c, s, e = 0.5) {
    const f = (this.va = this.fotograma(s)); this.vez++
    const esc = Math.min(1, 1.18 ** Math.ceil(Math.log(Math.max(e, 0.04)) / Math.log(1.18)))
    this.pasos.forEach((p, i) => { if (p.foto) this.foto(c, p, i, esc); else for (const l of p.capas) this.capa(c, l, f) })
  }
  foto(c, p, i, esc) {
    const k = i + '|' + esc.toFixed(3); let l = this.fotos.get(k)
    if (!l) {
      for (const q of this.fotos.keys()) if (q.startsWith(i + '|') && [...this.fotos.keys()].filter((x) => x.startsWith(i + '|')).length > 2) { this.fotos.delete(q); break }
      l = document.createElement('canvas'); l.width = Math.ceil(this.w * esc); l.height = Math.ceil(this.h * esc)
      const x = l.getContext('2d'); x.scale(esc, esc); for (const q of p.capas) this.capa(x, q, 0); this.fotos.set(k, l)
    }
    c.drawImage(l, 0, 0, l.width / esc, l.height / esc)
  }
  matriz(l, f) {
    if (l.vez === this.vez && l.m) return l.m
    if (l.kFija && l.m && l.parent === undefined) return l.m
    const k = l.ks, p = valor(k.p, f), a = valor(k.a, f), s = valor(k.s, f), r = (uno(valor(k.r, f)) * Math.PI) / 180, co = Math.cos(r), se = Math.sin(r), sx = s[0] / 100, sy = s[1] / 100
    let A = co * sx, B = se * sx, C = -se * sy, D = co * sy, E = p[0] - a[0] * A - a[1] * C, F = p[1] - a[0] * B - a[1] * D
    if (l.parent !== undefined) { const m = this.matriz(this.por.get(l.parent), f), [a1, b1, c1, d1, e1, f1] = m; [A, B, C, D, E, F] = [a1 * A + c1 * B, b1 * A + d1 * B, a1 * C + c1 * D, b1 * C + d1 * D, a1 * E + c1 * F + e1, b1 * E + d1 * F + f1] }
    l.vez = this.vez; return (l.m = [A, B, C, D, E, F])
  }
  capa(c, l, f) {
    const o = uno(valor(l.ks.o, Math.round(f))) / 100; if (o <= 0.004) return // entero: los cambios de cara son de golpe, no fundidos
    const m = this.matriz(l, f); if (Math.abs(m[0] * m[3] - m[1] * m[2]) < 1e-7) return
    c.save(); c.transform(m[0], m[1], m[2], m[3], m[4], m[5])
    if (l.hasMask) { const q = new Path2D(); anade(q, { ty: 'sh', ks: l.mk }, f); c.clip(q) }
    this.formas(c, l.ops, f, o); c.restore()
  }
  formas(c, ops, f, o) {
    for (const x of ops) {
      if (x.ops) {
        const t = x.tr, op = t ? (o * uno(valor(t.o, f))) / 100 : o; if (op <= 0.004) continue
        if (x.nada) { this.formas(c, x.ops, f, op); continue }
        const p = valor(t.p, f), px = p[0], py = p[1], a = valor(t.a, f), ax = a[0], ay = a[1], s = valor(t.s, f), sx = s[0] / 100, sy = s[1] / 100, r = uno(valor(t.r, f)); if (!sx || !sy) continue
        c.save(); c.translate(px, py); if (r) c.rotate((r * Math.PI) / 180); if (sx !== 1 || sy !== 1) c.scale(sx, sy); if (ax || ay) c.translate(-ax, -ay); this.formas(c, x.ops, f, op); c.restore(); continue
      }
      let q = x.camino
      if (!q) { const u = x.cs[0]; if (x.cs.length === 1 && u.vez === this.vez) q = u.q; else { q = new Path2D(); for (const s of x.cs) anade(q, s, f); if (x.cs.length === 1) { u.vez = this.vez; u.q = q } } if (x.qs) x.camino = q }
      const z = x.pinta; c.globalAlpha = (o * uno(valor(z.o, f))) / 100
      if (z.ty === 'st') { c.strokeStyle = x.col || color(valor(z.c, f)); c.lineWidth = uno(valor(z.w, f)); c.lineCap = z.lc === 1 ? 'butt' : 'round'; c.lineJoin = 'round'
        if (x.tm) { const L = largo(curvaEn(x.cs[0].ks, f)), a = (uno(valor(x.tm.s, f)) / 100) * L, b = (uno(valor(x.tm.e, f)) / 100) * L; if (b - a < 0.01) continue; c.setLineDash([b - a, L * 2]); c.lineDashOffset = -a } else if (x.rayas) c.setLineDash(x.rayas)
        c.stroke(q); if (x.tm || x.rayas) { c.setLineDash([]); c.lineDashOffset = 0 } }
      else {
        if (z.ty === 'gf') { const a = z.s.k, b = z.e.k, k = z.g.k.k, g = c.createLinearGradient(a[0], a[1], b[0], b[1]); for (let i = 0; i < z.g.p; i++) g.addColorStop(k[i * 4], color(k.slice(i * 4 + 1, i * 4 + 4))); c.fillStyle = g } else c.fillStyle = x.col || color(valor(z.c, f))
        c.fill(q)
      }
    }
  }
}

/** Cambia los colores de muestra del fichero por los que toquen: { equipo, equipoSombra, piel… }. */
function tine(d, nuevos) {
  const de = d.meta?.colores || {}, por = new Map(Object.entries(nuevos).filter(([k, v]) => v && de[k]).map(([k, v]) => [rgb(de[k]).join(), rgb(v)])); if (!por.size) return
  const cambia = (k) => { const q = por.get(k.slice(0, 3).join()); if (q) { k[0] = q[0]; k[1] = q[1]; k[2] = q[2] } }
  const entra = (o) => { for (const f of o) { if (f.it) entra(f.it); else if (f.c && (f.ty === 'fl' || f.ty === 'st')) { if (f.c.a === 1) f.c.k.forEach((x) => cambia(x.s)); else cambia(f.c.k) } } }
  for (const l of d.layers) if (l.shapes) entra(l.shapes)
}
/** Le pone la cabeza de otro (los bots): cambia las formas de unas capas y deja su movimiento. */
function viste(d, traje, medalla) {
  if (medalla === null) d.layers = d.layers.map((l) => (/(^|:)medalla$/.test(l.nm) ? { ...l, shapes: [] } : l))
  if (!traje) return
  for (const l of d.layers) { const n = l.nm.split(':').at(-1); if (n in traje.capas) l.shapes = structuredClone(traje.capas[n]) }
}
