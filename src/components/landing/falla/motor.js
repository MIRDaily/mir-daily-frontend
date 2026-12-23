/* ════════════════════════════════════════════════════════════════════════
   Motor de la landing «Falla aquí»: 2.257 puntos (canvas), uno por pregunta
   del banco, los cinco protagonistas (HTML) y el guion por desplazamiento.
   Sin librerías. Cada índice de F es una formación; entre dos índices, los
   puntos viajan.

     const m = monta(caja, telon)
     m.va('planes')         lleva a una sección
     await m.sale(evento)   el telón: el punto del botón se come la pantalla
     m.quita()              lo para todo

   React solo pinta la página una vez (LandingV10.tsx); a partir de ahí, los
   textos y estilos que cambian los lleva este fichero. banco.json sale de
   LAB/landing/recursos/genera-banco.cjs: año, número y tema de cada pregunta,
   sin enunciados. El original de este fichero es LAB/landing/
   landing-variante-3.js. Los tipos, en motor.d.ts.
═══════════════════════════════════════════════════════════════════════════ */
import BANCO from './banco.json'

export function monta(caja, telon) {
const $ = (s, r = caja) => r.querySelector(s), $$ = (s, r = caja) => [...r.querySelectorAll(s)];
const raiz = document.documentElement, quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const corte = new AbortController(), oye = (e, tipo, f, o = {}) => e.addEventListener(tipo, f, { ...o, signal: corte.signal }), pendientes = new Set();
const luego = (f, ms) => { const t = setTimeout(() => { pendientes.delete(t); f(); }, ms); pendientes.add(t); return t; };
const lim = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const mez = (a, b, t) => a + (b - a) * t;
const suave = (t) => { t = lim(t); return t * t * (3 - 2 * t); };
const tramo = (v, a, b) => suave((v - a) / (b - a));
const vaiven = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const miles = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
let semilla = 20280122;
const azar = () => { semilla = semilla + 0x6D2B79F5 | 0; let t = Math.imul(semilla ^ semilla >>> 15, 1 | semilla); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ═══ Los datos ══════════════════════════════════════════════════════════ */
const { asigs, anios, temas, datos } = BANCO;
const N = datos.length / 4, TAU = Math.PI * 2;
const qA = new Uint16Array(N), qT = new Uint16Array(N), qN = new Uint16Array(N), qS = new Uint8Array(N);
{ let i = 0; for (const [y, n] of anios) for (let k = 0; k < n; k++, i++) { qA[i] = y; qT[i] = parseInt(datos.substr(i * 4, 2), 36); qN[i] = parseInt(datos.substr(i * 4 + 2, 2), 36); qS[i] = temas[qT[i]][0]; } }
const busca = (y, n) => { for (let i = 0; i < N; i++) if (qA[i] === y && qN[i] === n) return i; throw new Error(`No está la ${n} de ${y}`); };

/* Las cinco de hoy: la de arriba y cuatro más, una por fila del Daily de ejemplo */
const ID5 = [[2020, 114], [2021, 84], [2024, 118], [2023, 206], [2024, 50]].map(([y, n]) => busca(y, n));
const esCinco = new Int8Array(N).fill(-1); ID5.forEach((i, j) => { esCinco[i] = j; });

/* Preguntas que volvieron casi calcadas. Emparejadas a mano (REDES, regalo-contenido.js, 18/12/2026) */
const PARES = [[2020, 114, 2024, 141, 'Acidosis con anion gap normal'], [2017, 218, 2025, 177, 'Consentimiento de una paciente incapaz'], [2020, 35, 2026, 26, 'Los cinco momentos de la higiene de manos'],
  [2016, 81, 2024, 165, 'Tirotoxicosis facticia'], [2018, 230, 2021, 181, 'Linfangioleiomiomatosis'], [2016, 157, 2025, 196, 'Impétigo contagioso'], [2017, 53, 2023, 164, 'E. coli productora de BLEE'],
  [2023, 202, 2025, 195, 'Glomerulonefritis pauciinmune'], [2020, 30, 2022, 48, 'Estudio de cohortes'], [2017, 185, 2020, 89, 'Intoxicación por litio'], [2020, 141, 2023, 113, 'Estenosis de canal lumbar'],
  [2025, 203, 2026, 85, 'Cáncer de próstata metastásico'], [2020, 183, 2022, 49, 'Carga de enfermedad'], [2019, 189, 2020, 85, 'Síndrome confusional'], [2021, 59, 2023, 58, 'Fractura de cóndilo mandibular'],
  [2024, 132, 2025, 126, 'Tumor de colédoco distal'], [2022, 78, 2023, 41, 'Herencia dominante y recesiva'], [2019, 179, 2020, 80, 'Adrenarquia precoz']].map(([a, n, b, m, t]) => ({ a, n, b, m, t, i: busca(a, n), k: busca(b, m) }));

let mia = null;                                  // lo que contestó el visitante: null, true o false
const fallada = () => mia === true ? 1 : 0;      // cuál de las cinco se falla en el relato
const nota5 = (j) => j === fallada() ? 'mal' : 'bien';

/* ═══ Color ══════════════════════════════════════════════════════════════ */
const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const PARADAS = [[0, '#617A91'], [.32, '#9A99A6'], [.62, '#D9A8A0'], [.82, '#E8A191'], [1, '#DB6F5D']].map(([t, h]) => [t, hex(h)]);
const colorAnio = (y) => { const t = (y - 2016) / 10; let k = 1; while (PARADAS[k][0] < t) k++; const [t0, a] = PARADAS[k - 1], [t1, b] = PARADAS[k], u = (t - t0) / (t1 - t0); return `rgb(${a.map((v, i) => Math.round(mez(v, b[i], u)))})`; };
const PAL = [...Array(11)].map((_, k) => colorAnio(2016 + k)), COL = {};
for (const [n, h] of Object.entries({ papel: '#D8CDC6', palido: '#E3D9D2', sueno: '#C2CDD7', gana: '#EFB9AB', vivo: '#D9644F', coral: '#E8A598', verde: '#79A274', gris: '#A7A3A5', rojo: '#DB7C6C', blanco: '#D3C9C2', noche1: '#4C6379', noche2: '#35495C' })) COL[n] = PAL.push(h) - 1;
const cAnio = new Uint8Array(N); for (let i = 0; i < N; i++) cAnio[i] = qA[i] - 2016;
const FONDO = { noche: '#22313F', crema: '#FAF7F4', coral: '#E8A598' };
const lienzo = $('#lienzo'), ctx = lienzo.getContext('2d'), TAM = [8, 16, 34, 80];
const sprites = PAL.map((c) => TAM.map((s) => { const k = document.createElement('canvas'); k.width = k.height = s; const g = k.getContext('2d'); g.fillStyle = c; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - .5, 0, TAU); g.fill(); return k; }));

/* ═══ Formaciones ════════════════════════════════════════════════════════
   x, y, r, a, c: los puntos. sx, sy, sr y cls: los cinco. vivo(T) mueve los
   puntos; cinco(T), los cinco; extra(o, T) dibuja líneas encima. */
let W = 0, H = 0, dpr = 1, movil = false;
const nueva = () => ({ x: new Float32Array(N), y: new Float32Array(N), r: new Float32Array(N), a: new Float32Array(N), c: new Uint8Array(N), sx: new Float32Array(5), sy: new Float32Array(5), sr: new Float32Array(5), cls: () => '' });
const [ANILLO, ANOS1, ANOS2, PAPEL, MAPA, CURVA, HOJA, RELOJ, CIELO, PAPEL2, PAPEL3, UNO] = [...Array(12)].map(nueva);
const F = [ANILLO, ANOS1, ANOS2, PAPEL, MAPA, CURVA, HOJA, RELOJ, RELOJ, RELOJ, RELOJ, RELOJ, RELOJ, CIELO, PAPEL2, PAPEL3, UNO];
const D = new Float32Array(N), Q = new Float32Array(N), AZ = new Float32Array(N);
for (let i = 0; i < N; i++) { AZ[i] = azar(); D[i] = .62 * azar() + .38 * i / N; Q[i] = (azar() - .5) * .62; }
const zona = () => movil ? { x: 18, y: 78, w: W - 36, h: H * .53 - 78 } : { x: W * .475, y: H * .15, w: W * .525 - Math.max(40, W * .05), h: H * .7 };
const pone = (f, pts) => { const n = Math.min(N, pts.length); for (let i = 0; i < N; i++) { const p = pts[i % n]; f.x[i] = p.x; f.y[i] = p.y; f.r[i] = p.r; f.c[i] = p.c; f.a[i] = i < n ? p.a ?? 1 : 0; } return n; };
const atraca = (f, j, el, r) => { const b = el.getBoundingClientRect(); f.sx[j] = b.left + b.width / 2; f.sy[j] = b.top + b.height / 2; f.sr[j] = r; };
const golpe = new Float32Array(5);
let P = 0, Pt = 0, T = 0, T0 = 0, sucio = true;

/* 0 · El anillo: el banco entero gira alrededor de la pregunta */
const mesa = $('#mesa'), cA = $('#cA'), cB = $('#cB'), huecosA = $$('#huecosA li');
let g0 = quieto ? 1 : 0, animo = 0;
function fAnillo() {
  const f = ANILLO, R1 = movil ? Math.min(W * .66, 300) : Math.min(H * .437, W * .272), R0 = R1 * (movil ? .5 : .64);
  const ra = new Float32Array(N), an = new Float32Array(N), m = mesa.getBoundingClientRect(), cx = movil ? W / 2 : m.left + m.width / 2, rp = Math.sqrt((R1 * R1 - R0 * R0) / N) * .56;
  for (let i = 0; i < N; i++) { ra[i] = Math.sqrt(R0 * R0 + (R1 * R1 - R0 * R0) * (i + .5) / N); an[i] = i * 2.39996323; f.c[i] = cAnio[i]; }
  f.vivo = (T) => {
    let cy = H * .5 + 20; if (movil) { const b = cA.getBoundingClientRect(); cy = b.top + Math.min(b.height, 420) * .5; }
    const w = quieto ? 0 : T * .035, e0 = quieto ? 0 : 1;
    for (let i = 0; i < N; i++) {
      const n = g0 >= 1 ? 1 : lim((g0 * 1.5 - (i / N) * .5)), e = 1 - Math.pow(1 - n, 3), th = an[i] + w + (1 - e) * 1.9;
      const r = ra[i] * (1.75 - .75 * e) * (1 + e0 * .022 * Math.sin(3 * th - T * .9) + e0 * .012 * Math.sin(5 * th + T * .6) + animo * .05);
      f.x[i] = cx + Math.cos(th) * r; f.y[i] = cy + Math.sin(th) * r; f.r[i] = rp * (.4 + .6 * e); f.a[i] = Math.min(1, n * 1.8);
    }
  };
  f.cinco = (T) => { const p = g0 >= 1 ? 1 : lim((g0 - .55) / .45), u = parseFloat(getComputedStyle(cA).fontSize); for (let j = 0; j < 5; j++) { const b = j ? 0 : mia === null && !quieto ? .05 * Math.sin(T * 2.6) : 0; atraca(f, j, huecosA[j], u * (j ? .92 : 1.08) * suave(p * 1.6 - j * .15) * (1 + golpe[j] * .5 + b)); } };
  f.cls = (j) => j ? 'con gris' : mia === null ? 'con toca' : mia ? 'con bien' : 'con mal';
}

/* 1 y 2 · Once columnas, una por examen, y los arcos de las que volvieron */
function columnas(f, Z, base, alto, sel, hMax) {
  const paso = Z.w / 11, an = movil ? 7 : 8, s = Math.min(paso / (an + 1.7), alto / Math.ceil(232 / an)), cuenta = new Array(11).fill(0), tope = [];
  for (let i = 0; i < N; i++) { const y = qA[i] - 2016, k = cuenta[y]++; f.x[i] = Z.x + paso * (y + .5) + (k % an - (an - 1) / 2) * s; f.y[i] = base - Math.floor(k / an) * s; f.r[i] = s * .4; f.a[i] = 1; f.c[i] = cAnio[i]; }
  for (let y = 0; y < 11; y++) tope[y] = base - Math.ceil(cuenta[y] / an) * s;
  f.arcos = PARES.map((q) => {
    const x0 = f.x[q.i], y0 = tope[q.a - 2016] - s * .2, x1 = f.x[q.k], y1 = tope[q.b - 2016] - s * .2, cima = Math.min(...tope.slice(q.a - 2016, q.b - 2015)) - hMax * Math.pow((q.b - q.a) / 9, .8), yc = (cima - (y0 + y1) * .125) / .75, pts = new Float32Array(66);
    for (let k = 0; k <= 32; k++) { const u = k / 32, v = 1 - u; pts[k * 2] = v * v * v * x0 + 3 * v * v * u * (x0 * .86 + x1 * .14) + 3 * v * u * u * (x1 * .86 + x0 * .14) + u * u * u * x1; pts[k * 2 + 1] = v * v * v * y0 + 3 * v * u * yc + u * u * u * y1; }
    return pts;
  });
  f.s = s; rotula(sel, [...Array(11)].map((_, y) => ({ t: movil ? '’' + (16 + y) : 2016 + y, x: Z.x + paso * (y + .5), y: base + s + 12, al: 'c' })));
}
const enArco = (p, u) => { const k = lim(u) * 32, i = Math.min(31, k | 0), t = k - i; return [mez(p[i * 2], p[i * 2 + 2], t), mez(p[i * 2 + 1], p[i * 2 + 3], t)]; };
function trazaArco(p, e, color, ancho, o) {
  if (e <= 0) return; ctx.globalAlpha = o; ctx.strokeStyle = color; ctx.lineWidth = ancho; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  const n = Math.max(1, Math.floor(e * 32)); for (let k = 1; k <= n; k++) ctx.lineTo(p[k * 2], p[k * 2 + 1]); if (e < 1) { const [x, y] = enArco(p, e); ctx.lineTo(x, y); } ctx.stroke();
}
let arcoRaton = -1, arcoVa = 0;
function fAnios() {
  const Z = zona();
  if (movil) {
    for (const k of 'xyra') ANOS1[k].set(PAPEL[k]); ANOS1.c.set(PAPEL.c); ANOS1.extra = null; ANOS1.arcos = null; rotula('#r-anios1', []);
    ANOS1.cinco = () => { atraca(ANOS1, 0, $('#huecoB'), 13); for (let j = 1; j < 5; j++) atraca(ANOS1, j, huecosA[j], 14); }; ANOS1.cls = (j) => j ? 'con gris' : 'con bien';
  } else {
    columnas(ANOS1, Z, H * .925, H * .2, '#r-anios1', H * .13);
    ANOS1.extra = (o) => trazaArco(ANOS1.arcos[0], suave((o - .35) / .65), '#D9644F', 3.5, 1);
    ANOS1.cinco = (T) => { const u = quieto ? 1 : lim((T % 3.6) / 1.9), [x, y] = enArco(ANOS1.arcos[0], vaiven(u)); ID5.forEach((i, j) => { ANOS1.sx[j] = j ? ANOS1.x[i] : x; ANOS1.sy[j] = j ? ANOS1.y[i] : y; ANOS1.sr[j] = j ? ANOS1.s * .8 : 12 * (quieto ? 1 : Math.min(1, u * 9, (3.6 - T % 3.6) * 4)); }); };
    ANOS1.cls = () => '';
  }
  columnas(ANOS2, movil ? { ...Z, y: Z.y } : Z, movil ? Z.y + Z.h - 30 : H * .86, movil ? Z.h * .36 : H * .22, '#r-anios2', movil ? Z.h * .5 : H * .42);
  ANOS2.extra = (o) => { const va = arcoRaton >= 0 ? arcoRaton : arcoVa; ANOS2.arcos.forEach((p, i) => { if (i !== va) trazaArco(p, suave((o * 1.5 - i * .028)), '#E3A79B', movil ? 1.4 : 2, arcoRaton >= 0 ? .4 : .8); }); trazaArco(ANOS2.arcos[va], suave(o * 1.5 - va * .028), '#D9644F', movil ? 2.6 : 3.6, 1); };
  ANOS2.cinco = (T) => { const ciclo = 2.8; if (!quieto) arcoVa = Math.floor(T / ciclo) % PARES.length;
    for (let j = 0; j < 5; j++) { const w = T / ciclo + j * .21, i = j ? (Math.floor(w) + j * 4) % PARES.length : arcoRaton >= 0 ? arcoRaton : arcoVa, u = quieto ? 1 : lim(w % 1 * 1.55), [x, y] = enArco(ANOS2.arcos[i], vaiven(u)); ANOS2.sx[j] = x; ANOS2.sy[j] = y; ANOS2.sr[j] = (j ? movil ? 4 : 6.5 : movil ? 8 : 11) * (quieto ? 1 : Math.min(1, u * 8, (1 - w % 1) * 7)); } };
}

/* 3, 14 y 15 · Papel punteado: el banco, de fondo, y los cinco atracados en la página */
const filas = $$('#filas .hueco'), fila5 = $$('#fila5 li'), gratis = $$('#lista-gratis .hueco'), dudas = $$('#dudas .hueco'), pDaily = $('#pDaily');
let vistas = quieto ? 5 : 0, tVistas = 0;
function fPapel() {
  const s = Math.sqrt(W * H * 1.04 / N), nc = Math.ceil(W / s) + 1, orden = [...Array(N).keys()];
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(AZ[i] * (i + 1)); [orden[i], orden[j]] = [orden[j], orden[i]]; }
  for (let k = 0; k < N; k++) { const i = orden[k]; for (const f of [PAPEL, PAPEL2, PAPEL3]) { f.x[i] = (k % nc) * s; f.y[i] = Math.floor(k / nc) * s + s * .5; f.r[i] = 1.5; f.a[i] = 1; f.c[i] = COL.papel; } }
  PAPEL.cinco = () => {
    const b = pDaily.getBoundingClientRect(), u = 1 - tramo(b.top / H, .5, .98), r = b.width / 29 * .92;
    for (let j = 0; j < 5; j++) { const v = suave(u * 1.5 - j * .125), p = fila5[j].getBoundingClientRect(), q = filas[j].getBoundingClientRect(), a = p.left + 15, c = p.top + 15, dx = q.left + q.width / 2 - a, dy = q.top + q.height / 2 - c, g = Math.sin(Math.PI * v) * .16; PAPEL.sx[j] = a + dx * v - dy * g; PAPEL.sy[j] = c + dy * v + dx * g; PAPEL.sr[j] = mez(15, r, v) * (1 + golpe[j] * .5); }
  };
  PAPEL.cls = (j) => j < vistas ? 'con ' + nota5(j) : 'con gris';
  PAPEL2.cinco = () => gratis.forEach((h, j) => atraca(PAPEL2, j, h, 8)); PAPEL3.cinco = () => dudas.forEach((h, j) => atraca(PAPEL3, j, h, 7.5));
}

/* 4 · El Panel: cada asignatura es un montón con sus preguntas. A la derecha, lo que más cae; arriba, lo que más aciertas (ejemplo) */
const ACIERTO = { Digestivo: 73, 'Cardiología': 37, Mosaico: 62, Infecciosas: 25, 'Neurología': 82, 'Neumología': 58, 'Endocrinología': 67, 'Ginecología': 90, 'Traumatología': 37, 'Reumatología': 57, 'Estadística': 80, 'Pediatría': 25, 'Nefrología': 45, 'Psiquiatría': 71, 'Hematología': 57, 'Otorrinolaringología': 32, 'Urología': 63, 'Dermatología': 84, 'Inmunología': 44, 'Oftalmología': 68 };
const CORTAS = { 'Otorrinolaringología': 'ORL' }, EN_MOVIL = new Set(['Digestivo', 'Cardiología', 'Infecciosas', 'Ginecología', 'Pediatría', 'Nefrología', 'Dermatología', 'Oftalmología', 'Psiquiatría']);
function fMapa() {
  const f = MAPA, Z = zona(), cuenta = new Array(20).fill(0), s = Math.min(Z.w * (movil ? .0071 : .0083), Z.h * (movil ? .0095 : .0091)), cx = [], cy = [], bx = new Float32Array(N), by = new Float32Array(N), rot = [];
  for (let i = 0; i < N; i++) { const q = qS[i], k = cuenta[q]++, r = s * .6 * Math.sqrt(k + .5), t = k * 2.39996323; bx[i] = Math.cos(t) * r; by[i] = Math.sin(t) * r; f.r[i] = s * .46; f.a[i] = 1; const v = ACIERTO[asigs[q]]; f.c[i] = v >= 65 ? COL.verde : v >= 50 ? COL.gris : COL.rojo; }
  const mg = s * 9.6;
  for (let q = 0; q < 20; q++) {
    const lin = (cuenta[q] - 36) / 197, rango = (19 - q) / 19, x = mez(lin, rango, .62); cx[q] = Z.x + mg * .75 + x * (Z.w - mg * 1.75); cy[q] = Z.y + 22 + (Z.h - 62 - mg) * (1 - (ACIERTO[asigs[q]] - 22) / 68) + mg * .4;
  }
  /* Que ningún montón pise a otro ni a su nombre: se empujan un poco, sin alejarse de su sitio */
  const nom = asigs.map((a) => !movil || EN_MOVIL.has(a) ? CORTAS[a] || a : ''), rad = cuenta.map((n) => s * .6 * Math.sqrt(n)), caja = nom.map((t, q) => [Math.max(rad[q], t.length * (movil ? 3 : 3.75)) + 3, rad[q] + 3, rad[q] + (t ? movil ? 15 : 21 : 3)]), ox = [...cx], oy = [...cy], iA = asigs.indexOf('Infecciosas'), iC = asigs.indexOf('Cardiología');
  const corro = () => [(cx[iA] + cx[iC]) / 2, (cy[iA] + cy[iC]) / 2 + (movil ? 3 : 6), Math.hypot(cx[iA] - cx[iC], cy[iA] - cy[iC]) / 2 + rad[iC] + (movil ? 10 : 17)], letrero = movil ? [62, 20] : [78, 24];
  for (let v = 0; v < 420; v++) for (let a = 0; a < 20; a++) {
    const tira = v < 200 ? .012 : 0; cx[a] += (ox[a] - cx[a]) * tira; cy[a] += (oy[a] - cy[a]) * tira;
    for (let b = a + 1; b < 20; b++) { const px = caja[a][0] + caja[b][0] - Math.abs(cx[a] - cx[b]), arr = cy[a] < cy[b], py = arr ? cy[a] + caja[a][2] - cy[b] + caja[b][1] : cy[b] + caja[b][2] - cy[a] + caja[a][1]; if (px <= 0 || py <= 0) continue; if (px < py * .8) { const d = px * .3 * (cx[a] < cx[b] ? -1 : 1); cx[a] += d; cx[b] -= d; } else { const d = py * .3 * (arr ? -1 : 1), l = Math.min(px, py) * .16 * (cx[a] < cx[b] ? -1 : 1); cy[a] += d; cy[b] -= d; cx[a] += l; cx[b] -= l; } }
    if (a !== iA && a !== iC) { const [X, Y, R] = corro(), dx = cx[a] - X, dy = cy[a] + 6 - Y, d = Math.hypot(dx, dy) || 1, falta = R + rad[a] + 9 - d; if (falta > 0) { cx[a] += dx / d * falta * .5; cy[a] += dy / d * falta * .5; } if (Math.abs(dx) < letrero[0] + caja[a][0] && cy[a] + caja[a][2] > Y - R - letrero[1] && cy[a] < Y) cy[a] -= (cy[a] + caja[a][2] - Y + R + letrero[1]) * .5; }
    cx[a] = lim(cx[a], Z.x + caja[a][0] + 4, Z.x + Z.w - caja[a][0]); cy[a] = lim(cy[a], Z.y + 20 + rad[a], Z.y + Z.h - 26 - caja[a][2] - (a === iA ? movil ? 6 : 14 : 0));
  }
  nom.forEach((t, q) => { if (t) rot.push({ t, x: cx[q], y: cy[q] + rad[q] + (movil ? 8 : 12), al: 'c' }); });
  const suya = (j) => qS[ID5[j]], [aquiX, aquiY, aquiR] = corro();
  f.vivo = (T) => { const t = quieto ? 0 : T; for (let i = 0; i < N; i++) { const q = qS[i]; f.x[i] = cx[q] + bx[i] + Math.sin(t * .5 + q * 1.7) * 2.4; f.y[i] = cy[q] + by[i] + Math.cos(t * .6 + q * 2.3) * 3; } };
  f.cinco = (T) => { for (let j = 0; j < 5; j++) { const q = suya(j), b = j === fallada() && !quieto ? Math.max(0, Math.sin((T - T0) * 2.4)) ** 5 : 0; f.sx[j] = cx[q] + (quieto ? 0 : Math.sin(T * .5 + q * 1.7) * 2.4); f.sy[j] = cy[q] + (quieto ? 0 : Math.cos(T * .6 + q * 2.3) * 3); f.sr[j] = (movil ? 7 : 11) * (1 + b * .3); } };
  f.cls = nota5;
  f.extra = (o, T) => { ctx.globalAlpha = o; ctx.strokeStyle = '#DACFC8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(Z.x, Z.y + 18); ctx.lineTo(Z.x, Z.y + Z.h - 22); ctx.lineTo(Z.x + Z.w, Z.y + Z.h - 22); ctx.stroke();
    const e = suave((o - .5) * 2), u = quieto ? 0 : (T * .55) % 1; ctx.strokeStyle = '#D9644F'; ctx.lineWidth = 2.5; ctx.globalAlpha = e; ctx.beginPath(); ctx.arc(aquiX, aquiY, aquiR * (.8 + .2 * e), 0, TAU); ctx.stroke(); if (u) { ctx.globalAlpha = e * (1 - u) * .45; ctx.beginPath(); ctx.arc(aquiX, aquiY, aquiR * (1 + u * .16), 0, TAU); ctx.stroke(); } };
  rotula('#r-mapa', [...rot, { t: '↑ Aciertas más', x: Z.x + (movil ? 4 : 10), y: Z.y + 4, al: 'i', num: 1 }, { t: 'Cae más en el MIR →', x: Z.x + Z.w, y: Z.y + Z.h - 6, al: 'd', num: 1 }, { t: 'Datos de ejemplo', x: Z.x + Z.w, y: Z.y + 4, al: 'd', num: 1 }, { t: 'Empieza por aquí', x: aquiX, y: aquiY - aquiR, al: 'c', cl: 'aqui' }]);
}

/* 5 · El repaso: lo que recuerdas con y sin repasos, con el modelo que usa la app (FSRS, retención del 90 %) */
const REPASOS = [0, 1, 3, 10, 29, 77], ESTAB = [.28, 2.15, 6.62, 19.17, 48.3], CAE = .1542, FCAE = Math.pow(.9, -1 / CAE) - 1;
const recuerda = (d, s) => Math.pow(1 + FCAE * d / s, -CAE);
const conRepaso = (d) => { let k = 4; while (REPASOS[k] > d) k--; return recuerda(d - REPASOS[k], ESTAB[k]); };
function fCurva() {
  const f = CURVA, Z = zona(), x0 = Z.x + 6, an = Z.w - 12, y1 = Z.y + (movil ? 34 : 56), base = Z.y + Z.h - (movil ? 34 : 64), ex = (d) => x0 + an * Math.log1p(d * .8) / Math.log1p(77 * .8), ye = (r) => mez(base, y1, r), dia = (x) => Math.expm1((x - x0) / an * Math.log1p(77 * .8)) / .8;
  let p = movil ? 5 : 8, pts; do { pts = []; p += .4; for (let x = x0 + p / 2; x < x0 + an; x += p) { const d = dia(x), a = ye(conRepaso(d)) + p * .9, b = ye(recuerda(d, .28)) - p * .6; for (let y = a; y < b; y += p) pts.push({ x, y, r: p * .3, c: COL.papel }); } } while (pts.length > N);
  const n = pone(f, pts), px = pts.map((q) => q.x), arriba = [], abajo = [];
  for (let k = 0; k <= 240; k++) { const x = x0 + an * k / 240, d = dia(x); abajo.push([x, ye(recuerda(d, .28))]); }
  for (let k = 0; k < 5; k++) { for (let u = 0; u <= 30; u++) { const x = mez(ex(REPASOS[k]), ex(REPASOS[k + 1]), u / 30); arriba.push([x, ye(recuerda(dia(x) - REPASOS[k], ESTAB[k]))]); } arriba.push([ex(REPASOS[k + 1]), ye(1)]); }
  const VIA = .95, SUBE = .3, TOT = 5 * (VIA + SUBE);
  const donde = (t) => { if (t >= TOT) return [ex(77), ye(1), 5]; const k = Math.floor(t / (VIA + SUBE)), u = t - k * (VIA + SUBE), a = ex(REPASOS[k]), b = ex(REPASOS[k + 1]); if (u < VIA) { const x = mez(a, b, vaiven(u / VIA) * .4 + u / VIA * .6); return [x, ye(recuerda(Math.max(0, dia(x) - REPASOS[k]), ESTAB[k])), k]; } const v = (u - VIA) / SUBE; return [b, mez(ye(recuerda(REPASOS[k + 1] - REPASOS[k], ESTAB[k])), ye(1), suave(v)) - Math.sin(Math.PI * v) * 9, k + (v > .5)]; };
  const ahora = (T) => quieto ? TOT : Math.max(0, (T - T0 - .7) % (TOT + 3.4));
  f.vivo = (T) => { const x = donde(ahora(T))[0]; for (let i = 0; i < n; i++) f.c[i] = px[i] <= x ? COL.gana : COL.papel; };
  f.cinco = (T) => { const t = ahora(T), [x, y, k] = donde(t), h = fallada(), sale = quieto ? 1 : Math.min(1, (TOT + 3.4 - t) * 4, t * 5 + .001); let m = 0;
    for (let j = 0; j < 5; j++) { if (j === h) { f.sx[j] = x; f.sy[j] = y; f.sr[j] = (movil ? 10 : 15) * sale; continue; } m++; f.sx[j] = ex(REPASOS[m]); f.sy[j] = ye(1); f.sr[j] = (movil ? 5.5 : 8.5) * (k >= m ? 1.15 : .8) * (j === h ? 0 : 1); } f.k = k; f.t = t; };
  f.cls = (j) => { const h = fallada(); if (j === h) return f.k < 1 ? 'mal' : f.k < 5 ? '' : 'bien'; const m = 1 + (j > h ? j - 1 : j); return f.k >= m ? 'bien' : 'gris'; };
  const linea = (l, e, c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath(); const m = Math.max(2, Math.floor(l.length * e)); for (let k = 0; k < m; k++) ctx[k ? 'lineTo' : 'moveTo'](l[k][0], l[k][1]); ctx.stroke(); };
  f.extra = (o) => { ctx.globalAlpha = o; const e = suave((o - .3) / .7); linea([[x0, base + 6], [x0 + an, base + 6]], 1, '#DACFC8', 1.5); linea(abajo, e, '#A7B0B8', movil ? 2.4 : 3.2); linea(arriba, e, '#2C3E50', movil ? 2.6 : 3.6); };
  rotula('#r-curva', [...['hoy', '1 día', '3 días', '10 días', '1 mes', '77 días'].map((t, k) => ({ t, x: ex(REPASOS[k]), y: base + 22, al: k ? k === 5 ? 'd' : 'c' : 'i', num: 1 })),
    { t: 'Con repasos, 90 %', x: x0 + an, y: y1 - (movil ? 20 : 34), al: 'd', cl: 'fuerte' }, { t: 'Sin repasar, 42 %', x: x0 + an, y: ye(.42) + (movil ? 16 : 24), al: 'd', cl: 'fuerte', col: '#77838E' }, { t: 'Lo que recuerdas', x: x0, y: y1 - (movil ? 20 : 34), al: 'i', num: 1 }]);
}

/* 6 · El examen: 210 preguntas. La que fallaste es la 141 */
const EXAMEN = (() => { const l = [...Array(142).fill(1), ...Array(51).fill(2), ...Array(17).fill(3)]; for (let i = 209; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } for (const q of [140, 23, 66, 101, 187]) if (l[q] !== 1) { let j = Math.floor(azar() * 210); while (l[j] !== 1 || [140, 23, 66, 101, 187].includes(j)) j = (j + 1) % 210; [l[q], l[j]] = [l[j], l[q]]; } return l; })();
const marcador = $('.marcador'), cifras = $$('b', marcador);
function fHoja() {
  const f = HOJA, Z = zona(), cols = movil ? 15 : 21, fil = 210 / cols, pie = movil ? 62 : 104, p = Math.min(Z.w / cols, (Z.h - pie - (movil ? 16 : 0)) / fil), x0 = Z.x + (Z.w - p * cols) / 2 + p / 2, y0 = Z.y + (movil ? 12 : 0) + (Z.h - (movil ? 12 : 0) - p * fil - pie) / 2 + p / 2, pts = [...Array(210)].map((_, q) => ({ x: x0 + q % cols * p, y: y0 + Math.floor(q / cols) * p, r: p * .2, c: COL.blanco }));
  const n = pone(f, pts), otras = [23, 66, 101, 187]; let ant = -1;
  marcador.style.left = x0 - p * .36 + 'px'; marcador.style.top = y0 + p * (fil - .5) + (movil ? 10 : 30) + 'px';
  { const e = $('#nota-ej'); e.style.fontSize = movil ? '11px' : ''; e.style.transform = `translate(${(x0 + p * (cols - .64)).toFixed(1)}px,${(y0 + p * (fil - .5) + (movil ? 78 : 98)).toFixed(1)}px) translate(-100%,-50%)`; }
  const ahora = (T) => quieto ? 999 : (T - T0 - .8) / 6.2 * 214;
  f.vivo = (T) => { const h = ahora(T); let a = 0, m = 0; for (let q = 0; q < n; q++) { const e = lim((h - q) / 4), v = EXAMEN[q]; if (e > .3) { if (v === 1) a++; else if (v === 2) m++; } f.c[q] = e > .3 ? v === 1 ? COL.verde : v === 2 ? COL.rojo : COL.blanco : COL.palido; f.r[q] = p * (v === 3 && e > 0 ? .2 : mez(.2, .36, e) + .13 * Math.sin(Math.PI * e)); }
    if (a + m * 1e3 !== ant) { ant = a + m * 1e3; const net = Math.max(0, a - m / 3); cifras[0].textContent = a; cifras[1].textContent = m; cifras[2].textContent = Math.round(net); cifras[3].textContent = (net / 21).toFixed(2).replace('.', ','); } };
  f.cinco = (T) => { const h = ahora(T); let o = 0; for (let j = 0; j < 5; j++) { const q = j === fallada() ? 140 : otras[o++], e = suave((h - q) / 5), yo = j === fallada(); f.sx[j] = pts[q].x; f.sy[j] = pts[q].y; f.sr[j] = p * mez(.26, yo ? .62 : .42, e) * (1 + (yo && e >= 1 && !quieto ? .07 * Math.sin(T * 3) : 0)); f['q' + j] = e; } };
  f.cls = (j) => f['q' + j] > .4 ? j === fallada() ? 'con bien' : 'bien' : '';
  f.dice = () => { const j = fallada(); return f['q' + j] > .8 ? [f.sx[j], f.sy[j] - p * .1] : null; };
}

/* 7 a 12 · Un día: 1.440 puntos, uno por minuto. En ancho, un reloj de 24 horas; en estrecho, una fila por hora */
const HORAS = [490, 525, 690, 1020, 1170, 1320], RATOS = [[490, 7], [525, 12], [690, 30], [1020, 40], [1170, 20], [1320, 15]];
const usado = new Uint8Array(1440); RATOS.forEach(([m, n]) => usado.fill(1, m, m + n));
let hora = HORAS[0]; const pant = $('#pantallas');
function fReloj() {
  const f = RELOJ, mx = new Float32Array(1440), my = new Float32Array(1440); let rp, mano;
  if (movil) {
    const px = (W - 36) / 60, py = Math.min(px, H * .185 / 24), y0 = 80; rp = Math.min(px, py) * .37; for (let m = 0; m < 1440; m++) { mx[m] = 18 + px * (m % 60 + .5); my[m] = y0 + py * (Math.floor(m / 60) + .5); }
    mano = (h) => [18 + px * (h % 60 + .5), y0 + py * (Math.floor(h / 60) + .5)]; const hueco = H * .655 - y0 - py * 24, u = lim(hueco / 21, 10.5, 15); f.cy = y0 + py * 24 + hueco / 2; f.cx = W / 2; pant.style.setProperty('--u', u + 'px'); rotula('#r-reloj', []);
  } else {
    const R1 = Math.min(H * .417, W * .283), R0 = R1 * .7, cx = W * .712, cy = H * .525, pr = (R1 - R0) / 9; rp = Math.min(pr, R0 * TAU / 144) * .37;
    for (let m = 0; m < 1440; m++) { const t = (Math.floor(m / 10) + .5) / 144 * TAU - Math.PI / 2, r = R0 + (m % 10) * pr; mx[m] = cx + Math.cos(t) * r; my[m] = cy + Math.sin(t) * r; }
    mano = (h, d = 24) => { const t = h / 1440 * TAU - Math.PI / 2; return [cx + Math.cos(t) * (R1 + d), cy + Math.sin(t) * (R1 + d)]; }; f.cx = cx; f.cy = cy; pant.style.setProperty('--u', lim(R0 * .0535, 12.5, 18) + 'px');
    rotula('#r-reloj', [['0 h', 0], ['6 h', 6], ['12 h', 12], ['18 h', 18]].map(([t, h]) => { const a = h / 24 * TAU - Math.PI / 2; return { t, x: cx + Math.cos(a) * (R0 - 22), y: cy + Math.sin(a) * (R0 - 18), al: 'c', num: 1, col: 'var(--sobre2)' }; }));
  }
  pant.style.setProperty('--cx', f.cx + 'px'); pant.style.setProperty('--cy', f.cy + 'px');
  for (let i = 0; i < N; i++) { const m = i % 1440; f.x[i] = mx[m]; f.y[i] = my[m]; f.a[i] = i < 1440 ? 1 : 0; f.r[i] = rp; }
  f.vivo = () => { const n1 = noche1(), rw = n1 >= 1 ? 1e9 : radio(n1), [ox, oy] = pos5[0]; for (let m = 0; m < 1440; m++) { const de = n1 > 0 && Math.hypot(mx[m] - ox, my[m] - oy) < rw, ya = usado[m] && m <= hora + 16; f.c[m] = ya ? de ? COL.coral : COL.vivo : m < 420 ? de ? COL.noche2 : COL.sueno : de ? COL.noche1 : COL.palido; f.r[m] = rp * (ya ? 1.32 : 1); } };
  const hitos = [490, 690, 1020, 1170];
  f.cinco = (T) => { const [x, y] = mano(hora); f.sx[0] = x; f.sy[0] = y; f.sr[0] = (movil ? 9 : 14) * (1 + (quieto ? 0 : .06 * Math.sin(T * 2.4))); hitos.forEach((h, k) => { const [u, v] = mano(h, 24), e = suave((hora - h - 25) / 30); f.sx[k + 1] = u; f.sy[k + 1] = v; f.sr[k + 1] = (movil ? 4.5 : 6) * e; }); };
}

/* 13 · Todo el banco es una luna: se ilumina lo que te da tiempo a hacer */
let lleno = 0, llenoT = 0, lunaVista = false;
const LUNA = (() => { const u = new Float32Array(N), v = new Float32Array(N), k = new Float32Array(N), puesto = new Uint16Array(N); for (let i = 0; i < N; i++) { const r = Math.sqrt((i + .5) / N), t = i * 2.39996323; u[i] = Math.cos(t) * r; v[i] = Math.sin(t) * r; k[i] = u[i] / Math.sqrt(Math.max(1e-4, 1.004 - v[i] * v[i])); } const orden = [...Array(N).keys()].sort((a, b) => k[b] - k[a]); orden.forEach((i, n) => { puesto[i] = n; }); return { u, v, puesto, borde: orden.map((i) => k[i]) }; })();
function fCielo() {
  const f = CIELO, R = movil ? Math.min(W * .4, (H - $('.fijo>div', S.cuando).offsetHeight - 146) / 2) : Math.min(H * .39, W * .245), cx = movil ? W / 2 : W * .735, cy = movil ? 84 + R : H * .53, rp = R / Math.sqrt(N) * .88;
  for (let i = 0; i < N; i++) { f.x[i] = cx + LUNA.u[i] * R; f.y[i] = cy + LUNA.v[i] * R; f.a[i] = 1; }
  f.vivo = () => { const mueve = Math.abs(llenoT - lleno) > 1; for (let i = 0; i < N; i++) { const e = lleno - LUNA.puesto[i]; f.c[i] = e > 0 ? COL.coral : COL.noche2; f.r[i] = rp * (e > 0 ? 1 + (mueve ? .5 * Math.exp(-e * .012) : 0) : .72); } };
  f.cinco = (T) => { const k = LUNA.borde[lim(Math.round(lleno) - 1, 0, N - 1)]; for (let j = 0; j < 5; j++) { const v = [0, -.38, .38, -.72, .72][j]; f.sx[j] = cx + k * Math.sqrt(1 - v * v) * R; f.sy[j] = cy + v * R; f.sr[j] = rp * (j ? 1.5 : 2.1) * (1 + (quieto ? 0 : .1 * Math.sin(T * 2.6 - j))); } };
}

/* 16 · Todos en uno */
const DADO = [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]];
function fUno() { const f = UNO, cx = W / 2, cy = H * .5; for (let i = 0; i < N; i++) { const t = AZ[i] * TAU, r = Math.sqrt(D[i]) * 9; f.x[i] = cx + Math.cos(t) * r; f.y[i] = cy + Math.sin(t) * r; f.r[i] = 3; f.a[i] = 1; f.c[i] = COL.coral; } for (let j = 0; j < 5; j++) { f.sx[j] = cx; f.sy[j] = cy; f.sr[j] = 13; } }

function rotula(sel, l) {
  const c = $(sel); while (c.children.length < l.length) c.append(document.createElement('span')); while (c.children.length > l.length) c.lastChild.remove();
  l.forEach((r, i) => { const e = c.children[i]; e.textContent = r.t; e.className = r.cl || (r.num ? 'num' : ''); e.style.fontSize = movil && !r.cl ? '11px' : ''; e.style.color = r.col || ''; e.style.transform = `translate(${r.x.toFixed(1)}px,${r.y.toFixed(1)}px) translate(${{ c: '-50%', d: '-100%', i: '0' }[r.al]},-50%)`; });
}

/* ═══ Qué toca según el desplazamiento ═══════════════════════════════════ */
const S = { inicio: $('#inicio'), funciona: $('#funciona'), lema: $('.lema'), paso1: $('#paso1'), dia: $('#dia'), cuando: $('#cuando'), planes: $('#planes'), dudas: $('#dudas'), fin: $('#fin') };
const pasosIn = [$('#t2>div'), $('#repite>div'), $('#paso2>div'), $('#paso3>div'), $('#paso4>div')];
let K = [], pasoY = [], yDia = [0, 1], yFin = 0;
const top = (e) => e.getBoundingClientRect().top + scrollY, REF = () => movil ? .76 : .5;
function mide() {
  pasoY = pasosIn.map((p) => top(p) + p.offsetHeight / 2);
  const r = REF() * H, [c0, c1, c2, c3, c4] = pasoY.map((c) => c - r), td = top(S.dia), ld = (S.dia.offsetHeight - H) / 6, tc = top(S.cuando), lc = S.cuando.offsetHeight - H, tp = top(S.planes), tu = top(S.dudas), tf = top(S.fin);
  yDia = [td, ld]; yFin = tf;
  K = [[0, movil ? Math.max(.05 * H, top($('#t2')) - 1.02 * H) : .05 * H], movil ? [top($('#t2')) - .55 * H, top(cB) + cB.offsetHeight - .7 * H] : [c0 - .24 * H, c0 + .16 * H], [c1 - .2 * H, c1 + .2 * H], [top(S.lema) - .55 * H, top(S.paso1) + S.paso1.offsetHeight - (movil ? .8 : .6) * H],
    [c2 - .2 * H, c2 + .2 * H], [c3 - .2 * H, c3 + .22 * H], [c4 - .2 * H, c4 + .22 * H],
    ...[0, 1, 2, 3, 4, 5].map((i) => [td + ld * i + (i ? ld * .24 : -.02 * H), td + ld * (i + 1) - (i === 5 ? 0 : ld * .24)]),
    [tc - .02 * H, tc + lc], [tp - .2 * H, tu - .66 * H], [tu - .3 * H, tu + S.dudas.offsetHeight - .55 * H], [tf + .1 * H, Infinity]];
  for (let k = 1; k < K.length; k++) { K[k][0] = Math.max(K[k][0], K[k - 1][1] + 1); K[k][1] = Math.max(K[k][1], K[k][0] + 1); }
}
function donde(sy) { for (let k = K.length - 1; k > 0; k--) { if (sy >= K[k][0]) return k; if (sy > K[k - 1][1]) return k - 1 + (sy - K[k - 1][1]) / (K[k][0] - K[k - 1][1]); } return 0; }

function coloca() {
  W = raiz.clientWidth; H = innerHeight; movil = W < 900; dpr = Math.min(devicePixelRatio || 1, 2);
  lienzo.width = Math.round(W * dpr); lienzo.height = Math.round(H * dpr); lienzo.style.width = W + 'px'; lienzo.style.height = H + 'px';
  if (movil) { mesa.style.removeProperty('--uc'); mesa.style.removeProperty('--h'); } else mesa.style.setProperty('--uc', lim(H * .0166, 13, 16.5) + 'px');
  cA.style.transform = cB.style.transform = ''; mesa._p = -1; if (movil) { cB.style.opacity = ''; }
  fPapel(); fAnillo(); fAnios(); fMapa(); fCurva(); fHoja(); fReloj(); fCielo(); fUno(); mide(); sucio = true;
}

/* ═══ Los cinco ══════════════════════════════════════════════════════════ */
const capa5 = $('#cinco');
capa5.innerHTML = [1, 2, 3, 4, 5].map((n) => `<i><b>${n}</b><svg class="si" viewBox="0 0 24 24"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg><svg class="no" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></i>`).join('');
const cinco = [...capa5.children], pos5 = [...Array(5)].map(() => [0, 0, 0]), HALO = new Set([ANOS1, ANOS2, MAPA, CURVA, RELOJ]);
function mueve5(A, B, t) {
  const cerca = t > (A === ANILLO ? .3 : B === PAPEL ? .6 : .5) ? B : A;
  for (let j = 0; j < 5; j++) {
    const e = t > 0 ? vaiven(lim(t * 1.3 - j * .075)) : 0, ax = A.sx[j], ay = A.sy[j], dx = B.sx[j] - ax, dy = B.sy[j] - ay, q = Math.sin(Math.PI * e) * (j - 2) * .07;
    const x = ax + dx * e - dy * q, y = ay + dy * e + dx * q, r = mez(A.sr[j], B.sr[j], e) * (1 + .5 * Math.sin(Math.PI * e)); pos5[j] = [x, y, r];
    cinco[j].style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${(crece > .04 ? 0 : Math.max(0, r) / 20).toFixed(4)})`;
    const c = cerca.cls(j); if (cinco[j]._c !== c) cinco[j]._c = cinco[j].className = c;
  }
  capa5.classList.toggle('sin-halo', !(HALO.has(A) && (t === 0 || HALO.has(B))));
}

/* ═══ Puntero y fichas ═══════════════════════════════════════════════════ */
const raton = { x: -999, y: -999, f: 0, dentro: false };
oye(window, 'pointermove', (e) => {
  raton.x = e.clientX; raton.y = e.clientY; raton.dentro = !e.target.closest?.('a,button,label,.ui,.duda,.cab'); sucio = true;
  arcoRaton = -1; if (raton.dentro && Math.abs(P - 2) < .06) { let m = 16 * 16; ANOS2.arcos.forEach((p, i) => { for (let k = 3; k <= 29; k++) { const d = (p[k * 2] - raton.x) ** 2 + (p[k * 2 + 1] - raton.y) ** 2; if (d < m) { m = d; arcoRaton = i; } } }); }
}, { passive: true });
oye(document, 'pointerleave', () => { raton.dentro = false; arcoRaton = -1; sucio = true; });
oye(window, 'pointerup', (e) => { if (e.pointerType !== 'mouse') luego(() => { raton.dentro = false; arcoRaton = -1; sucio = true; }, 2600); });
const ficha = $('#ficha'), fTit = $('strong', ficha), fSub = $('span', ficha); let fichaDe = null;
function ponFicha(id, x, y, tit, sub) {
  if (id === null) { if (fichaDe !== null) { ficha.classList.remove('ve'); fichaDe = null; } return; }
  if (id !== fichaDe) { fichaDe = id; fTit.textContent = tit; fSub.textContent = sub; ficha.classList.add('ve'); ficha.ancho = ficha.firstElementChild.offsetWidth / 2 + 12; }
  const bajo = y < 154 || movil && kVa === 2; if (ficha._b !== bajo) { ficha._b = bajo; ficha.classList.toggle('abajo', bajo); } ficha.style.transform = `translate3d(${lim(x, ficha.ancho, W - ficha.ancho).toFixed(1)}px,${y.toFixed(1)}px,0)`;
}
const fichaPregunta = (i, x, y) => { const t = temas[qT[i]][1], a = asigs[qS[i]]; ponFicha(i, x, y, `MIR ${qA[i]}, pregunta ${qN[i]}`, a === 'Mosaico' ? t : `${a} · ${t}`); };

/* ═══ El cuadro ══════════════════════════════════════════════════════════ */
let crece = 0, creceT = 0, kVa = -1, tono = 'crema', seccion = -1, velo = 1; const ondas = [];
const DIAG = () => Math.hypot(W, H), radio = (n) => n ** 2.4 * DIAG() * 1.02, noche1 = () => lim((P - 11.26) / .5), noche2 = () => lim((P - 13.02) / .32);
const rot = { 1: $('#r-anios1'), 2: $('#r-anios2'), 4: $('#r-mapa'), 5: $('#r-curva'), 6: $('#r-nota'), 7: $('#r-reloj') };
const pDia = $('.fijo', S.dia), pCuando = $('.fijo', S.cuando), pFin = $('.fijo', S.fin), navs = $$('.menu a'), rotulos = $('.rotulos');
const ver = (e, o) => { o = Math.round(o * 100) / 100; if (e._o === o) return; e._o = o; e.style.opacity = o; if (e.parentNode === rotulos) e.style.visibility = o > 0 ? 'visible' : 'hidden'; else e.style.pointerEvents = o > .5 ? '' : 'none'; };
function circulo(x, y, r, c) { ctx.globalAlpha = 1; ctx.fillStyle = c; const m = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)); if (r >= m) { ctx.fillRect(0, 0, W, H); return; } ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }

function pinta(dt) {
  T += dt; const sy = scrollY;
  if (g0 < 1) { g0 = sy > H * .6 ? 1 : Math.min(1, g0 + dt / 1.7); sucio = true; }
  Pt = donde(sy); if (quieto) P = Math.round(Pt); else { const d = Pt - P; P = Math.abs(d) < .0006 ? Pt : P + d * (1 - Math.exp(-dt * 8.5)); }
  creceT = lim((sy - yFin - .13 * H) / (.62 * H)); if (quieto) crece = creceT > .3 ? 1 : 0; else if (Math.abs(creceT - crece) > .0005) { crece += (creceT - crece) * (1 - Math.exp(-dt * 9)); sucio = true; } else crece = creceT;
  for (let j = 0; j < 5; j++) if (golpe[j] > .002) { golpe[j] *= Math.exp(-dt * 6); sucio = true; }
  if (Math.abs(animo) > .002) { animo *= Math.exp(-dt * 3.2); sucio = true; }
  if (Math.abs(llenoT - lleno) > 1) { lleno = quieto ? llenoT : lleno + (llenoT - lleno) * (1 - Math.exp(-dt * 3.6)); sucio = true; } else lleno = llenoT;
  const lf = raton.dentro && !quieto ? 1 : 0; if (Math.abs(lf - raton.f) > .004) { raton.f += (lf - raton.f) * (1 - Math.exp(-dt * 10)); sucio = true; }
  const kr = Math.round(P); if (kr !== kVa) { kVa = kr; T0 = T; }
  { const p = lim(P - 7, 0, 5), i = Math.min(4, p | 0); hora = mez(HORAS[i], HORAS[i + 1], suave(p - i)); }
  interfaz(sy);
  let k = Math.min(Math.floor(P), F.length - 2), t = P - k; const A = F[k]; let B = F[k + 1]; const reloj = A === RELOJ && B === RELOJ; if (reloj) { t = 0; B = A; }
  const callada = [3, 7, 8, 9, 10, 11, 12, 13, 14, 15].includes(k) && t === 0 && !ondas.length;
  if (P === pinta.antes && !sucio && (callada || quieto)) { A.cinco?.(T); mueve5(A, A, 0); return; }
  pinta.antes = P; sucio = false; A.vivo?.(T); A.cinco?.(T); if (t > 0) { B.vivo?.(T); B.cinco?.(T); }
  mueve5(A, B, t);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const n1 = noche1(), n2 = noche2(), o = pos5[0];
  if (n1 > 0 && n2 < 1) { circulo(o[0], o[1], radio(n1), FONDO.noche); if (n2 > 0) circulo(o[0], o[1], radio(n2), FONDO.crema); }
  if (crece > 0) circulo(W / 2, H / 2, 13 + crece ** 2.6 * DIAG() * .62, FONDO.coral);
  if (crece > .5) { // la cara del cinco, enorme, detrás del cierre
    const R = Math.min(W * .15, H * .2) * (movil ? 1.15 : 1), ex = movil ? .47 : .41, ey = movil ? .43 : .42; ctx.fillStyle = '#E39A8B';
    for (let j = 0; j < 5; j++) { const e = suave((crece - .6 - j * .045) / .2), [u, v] = DADO[j], l = quieto ? 0 : 1, qx = raton.f * (raton.x - W / 2) * .016 * (j - 2), qy = raton.f * (raton.y - H / 2) * .016 * (j - 2); ctx.beginPath(); ctx.arc(W / 2 + u * W * ex + qx, H / 2 + v * H * ey + qy + l * Math.sin(T * .8 + j * 1.3) * 7, R * e * (1 + l * .02 * Math.sin(T * 1.1 + j)), 0, TAU); ctx.fill(); }
    sucio = !quieto;
  }
  const cruza = (n) => n > 0 && n < 1 && o[1] - radio(n) < 120; const vl = cruza(n1) || cruza(n2) || crece > .3 || P < .03 ? 0 : 1; if (vl !== velo) { velo = vl; caja.style.setProperty('--velo', vl); }

  if (crece < .5) {
    const S1 = .6, corte = B === UNO ? .12 : .5, L = movil ? 60 : 88, lf2 = raton.f, mx = raton.x, my = raton.y, conFicha = [0, 1, 4, 13].includes(kVa) && Math.abs(P - kVa) < .04 && raton.dentro; let mejor = -1, md = 15 * 15;
    for (let i = 0; i < N; i++) {
      let x, y, r, a, c;
      if (t <= 0) { x = A.x[i]; y = A.y[i]; r = A.r[i]; a = A.a[i]; c = A.c[i]; }
      else {
        const u = lim(t * (1 + S1) - D[i] * S1), e = vaiven(u), ax = A.x[i], ay = A.y[i], dx = B.x[i] - ax, dy = B.y[i] - ay, q = Math.sin(Math.PI * e) * Q[i];
        x = ax + dx * e - dy * q; y = ay + dy * e + dx * q; r = mez(A.r[i], B.r[i], e); a = mez(A.a[i], B.a[i], e); c = u < corte ? A.c[i] : B.c[i];
      }
      for (const w of ondas) { const ox = x - w.x, oy = y - w.y, d = Math.hypot(ox, oy) || 1, ed = T - w.t, g = Math.exp(-(((d - ed * 820) / 78) ** 2)) * Math.exp(-ed * 1.5); if (g > .02) { r += g * 4.4; x += ox / d * g * 14; y += oy / d * g * 14; if (g > .12) c = w.c; } }
      if (lf2 > .01) { const ox = x - mx, oy = y - my, d2 = ox * ox + oy * oy; if (d2 < L * L) { const g = (1 - Math.sqrt(d2) / L), h = g * g * lf2; if (conFicha && d2 < md && a > .8) { md = d2; mejor = i; } r *= 1 + h * .85; const d = Math.sqrt(d2) || 1; x += ox / d * h * 9; y += oy / d * h * 9; } }
      if (a < .02 || r < .25 || y < -20 || y > H + 20) continue;
      const px = 2 * r * dpr, s = px <= 8 ? 0 : px <= 16 ? 1 : px <= 34 ? 2 : 3;
      ctx.globalAlpha = a; ctx.drawImage(sprites[c][s], x - r, y - r, 2 * r, 2 * r);
    }
    if (!reloj) { if (A.extra && t < .3) A.extra(1 - suave(t / .3), T); if (B.extra && t > .7) B.extra(suave((t - .7) / .3), T); }
    const dice = kVa === 6 && Math.abs(P - 6) < .1 && HOJA.dice();
    if (mejor >= 0) { const f = t > .5 ? B : A; fichaPregunta(mejor, f.x[mejor], f.y[mejor]); }
    else if (kVa === 2 && Math.abs(P - 2) < .07) { const i = arcoRaton >= 0 ? arcoRaton : arcoVa, q = PARES[i], [x, y] = movil ? [W / 2, zona().y + zona().h - 26] : enArco(ANOS2.arcos[i], .5); if (arcoRaton >= 0 || quieto || T % 2.8 < 2.45) ponFicha('arco' + i, x, y + 8, q.t, `MIR ${q.a}, la ${q.n} → MIR ${q.b}, la ${q.m}`); else ponFicha(null); }
    else if (dice) ponFicha('ya', dice[0], dice[1], 'Esta ya la conocías', movil ? '' : 'La fallaste, la repasaste y hoy la aciertas');
    else ponFicha(null);
  } else ponFicha(null);
  ctx.globalAlpha = 1;
  for (let q = ondas.length - 1; q >= 0; q--) if (T - ondas[q].t > 2.6) ondas.splice(q, 1);
  if (ondas.length) sucio = true;
}

/* Lo que no son puntos: textos, carta, pantallas, cabecera */
const momentos = [...$('#momentos').children], relojes = momentos.map((m) => $('.cuando-es b', m)), pantallas = [...pant.children], op3 = $$('#ops .op')[2];
function interfaz(sy) {
  const r = REF(), a = movil ? .13 : .2, b = movil ? .235 : .36;
  for (let i = movil ? 1 : 0; i < pasosIn.length; i++) { const d = Math.abs(pasoY[i] - sy - r * H) / H, o = Math.round((1 - tramo(d, a, b)) * 100) / 100; if (pasosIn[i]._o !== o) { pasosIn[i]._o = o; pasosIn[i].style.opacity = o; } }
  if (movil && pasosIn[0]._o !== 1) { pasosIn[0]._o = 1; pasosIn[0].style.opacity = 1; }
  for (const k in rot) ver(rot[k], 1 - tramo(+k === 7 ? Math.max(7 - P, P - 12, 0) : Math.abs(P - k), .05, .3));

  /* La carta de 2020 se aparta y entra la de 2024 */
  if (!movil) {
    const p = quieto ? Math.min(1, Math.round(P)) : lim(P); if (mesa._p !== p) { mesa._p = p; const mw = mesa.clientWidth, e = vaiven(lim(p * 1.12)), v = vaiven(lim((p - .22) / .78)), q = .84;
      cA.style.transform = `translate(-50%,-50%) translate(${(-mw * .276 * e).toFixed(1)}px,${(-H * .13 * e).toFixed(1)}px) rotate(${(-1.5 * e).toFixed(2)}deg) scale(${mez(1, q, e).toFixed(4)})`;
      cB.style.transform = `translate(-50%,-50%) translate(${mez(mw * .75, mw * .228, v).toFixed(1)}px,${mez(H * .08, -H * .1, v).toFixed(1)}px) rotate(${mez(10, 1.2, v).toFixed(2)}deg) scale(${q})`; cB.style.opacity = lim(p * 4 - .6).toFixed(2);
      mesa.style.setProperty('--m', tramo(p, .7, 1).toFixed(3)); mesa.style.setProperty('--h', (1 - e).toFixed(3)); }
  } else { const m = tramo(cB.getBoundingClientRect().top / H, .8, .45); if (mesa._m !== m) { mesa._m = m; mesa.style.setProperty('--m', m.toFixed(3)); } }
  if (!movil && mia !== null) pliega.classList.toggle('abre', P < .34);
  if (mia === null) op3.classList.toggle('buena', P > .62);

  /* El Daily de ejemplo se corrige solo al entrar */
  if (vistas < 5 && P > 2.6 && P < 4 && pDaily.getBoundingClientRect().top < H * .52) { if (T - tVistas > .42) { tVistas = T; golpe[vistas] = 1; vistas++; if (vistas === 5) percentil(); } }

  /* Un día */
  ver(pDia, tramo(P, 6.55, 6.9) * (1 - tramo(P, 12.3, 12.6)));
  if (P > 6.3 && P < 12.8) {
    const hh = Math.round(hora / 5) * 5, txt = `${Math.floor(hh / 60)}:${String(hh % 60).padStart(2, '0')}`;
    for (let i = 0; i < 6; i++) {
      const d = P - 7 - i, m = Math.abs(i === 0 ? Math.max(0, d) : i === 5 ? Math.min(0, d) : d), o = Math.round((1 - tramo(m, .2, .46)) * 100) / 100, E = momentos[i], V = pantallas[i];
      if (o > 0 || E._p !== 0) { E._p = o; E.style.opacity = o; E.style.transform = `translateY(${(i ? 0 : -d * 60).toFixed(1)}px)`; E.style.visibility = o > 0 ? 'visible' : 'hidden'; const g = i === 0 ? Math.max(0, d) : i === 5 ? Math.min(0, d) : d; V.style.opacity = o; V.style.visibility = o > 0 ? 'visible' : 'hidden'; V.style.transform = `translateY(${(-g * 9).toFixed(2)}em) scale(${(1 - m * .3).toFixed(3)})`; }
      if (relojes[i] && o > 0 && relojes[i].textContent !== txt) relojes[i].textContent = txt;
      const va = m < .32 && P > 6.7; if (V._va !== va) { V._va = va; V.classList.toggle('va', va); enMarcha(i, va); }
    }
  }
  ver(pCuando, tramo(P, 12.6, 12.92) * (1 - tramo(P, 13.03, 13.2))); if (P > 12.7 && !lunaVista) { lunaVista = true; llenoT = meta; }
  { const v = Math.round(lleno); if (llegas._v !== v) { llegas._v = v; llegas.textContent = miles(v); } }
  ver(pFin, tramo(crece, .74, .93)); if (P > 14.4) traeFago(); fagoVa(crece > .86);
  const tn = crece > .86 ? 'coral' : P > 11.62 && P < 13.24 ? 'noche' : 'crema'; if (tn !== tono) caja.dataset.tono = tono = tn;
  const s = P < 2.65 || P > 15.4 ? -1 : P < 6.6 ? 0 : P < 13.4 ? 1 : P < 14.5 ? 2 : 3; if (s !== seccion) { seccion = s; navs.forEach((n, i) => i === s ? n.setAttribute('aria-current', 'true') : n.removeAttribute('aria-current')); }
}

/* ═══ Las pantallas ══════════════════════════════════════════════════════ */
const pc = $('#percentil');
function percentil() { pc.classList.add('ve'); const b = $('b', pc), t0 = performance.now(), f = (t) => { const u = quieto ? 1 : lim((t - t0) / 1000); b.textContent = Math.round(72 * (1 - (1 - u) ** 3)); if (u < 1) requestAnimationFrame(f); }; f(t0); }
if (quieto) percentil();

const flash = $('#flash'); let tf = [];
{ // Cardiología: los cinco temas que más han caído, contados en el banco
  const c = {}; for (let i = 0; i < N; i++) if (asigs[qS[i]] === 'Cardiología') c[temas[qT[i]][1]] = (c[temas[qT[i]][1]] || 0) + 1;
  const l = Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 5), corto = { 'Enfermedades de la aorta y patología arterial': 'Aorta y patología arterial' };
  $('#barras').innerHTML = l.map(([t, n], i) => `<li style="--i:${i};--v:${(n / l[0][1]).toFixed(3)}"><span>${corto[t] || t}</span><b>${n}</b><i></i></li>`).join('');
}
{ // Tres derivaciones inferiores con el ST elevado
  const g = (u, m, s, a) => a * Math.exp(-(((u - m) / s) ** 2)), onda = (u, st) => g(u, .1, .03, .12) + g(u, .236, .008, -.2) + g(u, .258, .0105, .8) + st * .92 * (u < .262 ? 0 : u < .41 ? mez(.42, 1, suave((u - .262) / .148)) * suave((u - .262) / .014) : Math.exp(-(((u - .41) / .085) ** 2)));
  const fila = (y, st, n, i) => { let d = ''; for (let x = 0; x <= 520; x += 1.5) d += `${x ? 'L' : 'M'}${x} ${(y - 56 * onda((x / 168 + .93) % 1, st)).toFixed(1)}`; return `<text x="12" y="${y - 44}">${n}</text><path class="traza" pathLength="100" stroke-dasharray="100" style="--i:${i}" d="${d}"/>`; };
  let r = ''; for (let k = 1; k < 26; k++) r += `<path class="${k % 5 ? 'rej' : 'rej2'}" d="M${k * 20} 0V290"/>`; for (let k = 1; k < 15; k++) r += `<path class="${k % 5 ? 'rej' : 'rej2'}" d="M0 ${k * 20}H520"/>`;
  $('#electro').innerHTML = `<svg viewBox="0 0 520 290">${r}${fila(82, .82, 'II', 0)}${fila(174, 1, 'III', 1)}${fila(266, .9, 'aVF', 2)}</svg><p>¿Dónde está el infarto? <b>Cara inferior</b></p>`;
}
const carrera = [...$('#carrera').children], RONDAS = [[0, 0, 0, 0], [820, 910, 640, 0], [1510, 1790, 1420, 760], [2460, 2580, 2330, 1450], [3420, 3310, 2470, 2280], [4390, 3980, 3240, 3150]]; let ronda = 0, tc = 0;
function corre() { const v = RONDAS[ronda], ord = [...v.keys()].sort((a, b) => v[b] - v[a] || a - b); carrera.forEach((l, i) => { l.style.transform = `translateY(${ord.indexOf(i) * 3}em)`; l.style.setProperty('--v', (.06 + .94 * v[i] / 4600).toFixed(3)); $('b', l).textContent = miles(v[i]); }); }
corre();
function enMarcha(i, va) {
  if (i === 1) { tf.forEach(clearTimeout); tf = []; flash.classList.remove('vuelta', 'marca'); if (va) { if (quieto) flash.classList.add('vuelta', 'marca'); else tf = [luego(() => flash.classList.add('vuelta'), 1500), luego(() => flash.classList.add('marca'), 2900)]; } }
  if (i === 5) { clearInterval(tc); ronda = quieto ? 5 : 0; corre(); if (va && !quieto) tc = setInterval(() => { ronda = Math.min(5, ronda + 1); corre(); if (ronda === 5) clearInterval(tc); }, 1050); }
}

/* ¿Cuándo te examinas? Los tres próximos exámenes, el cuarto sábado de enero (en 2027, el 23) */
const llegas = $('#llegas'), llegasTxt = $('#llegas-txt'); let meta = 0;
{
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const examen = (y) => { const d = new Date(y, 0, 21); while (d.getDay() !== 6) d.setDate(d.getDate() + 1); return d; };
  let y0 = hoy.getFullYear(); if (examen(y0) <= hoy) y0++;
  const fin6 = hoy.getMonth() >= 6 ? hoy.getFullYear() + 1 : hoy.getFullYear(), quien = (y) => ({ [-1]: 'Ya acabé', 0: 'Estoy en 6.º', 1: 'Estoy en 5.º', 2: 'Estoy en 4.º' }[y - fin6 - 1] ?? 'Aún me queda'), campo = $('#cursos'); $$('label', campo).forEach((l) => l.remove());
  const elige = (y) => {
    const dias = Math.round((examen(y) - hoy) / 864e5), n = Math.min(N, dias * 5); meta = n; if (lunaVista) llenoT = n; sucio = true;
    llegasTxt.textContent = dias * 5 >= N ? `Son todas las del banco, y todavía te quedarían unos ${Math.floor((dias - N / 5) / 10) * 10} días para volver a las que fallaste.` : dias < 80 ? `Quedan ${dias} días. Haz las cinco cada día y un simulacro completo a la semana, para llegar con el examen ensayado.` : `Quedan unos ${dias} días, a cinco preguntas por día. Cada semana que lo dejas son 35 menos.`;
  };
  [0, 1, 2].forEach((k) => { const y = y0 + k, l = document.createElement('label'); l.innerHTML = `<input type="radio" name="examen" value="${y}"${k === 1 ? ' checked' : ''}><span>${quien(y)}<small>MIR ${y}</small></span>`; $('input', l).onchange = () => elige(y); campo.append(l); });
  elige(y0 + 1);
}

/* La mascota del cierre: el saludo en Lottie, que se carga al acercarse */
let fago = null, fagoPide = false, fagoOn = false, tFago = 0;
function traeFago() {
  if (fagoPide) return; fagoPide = true;
  import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
    if (corte.signal.aborted) return;
    fago = lottie.loadAnimation({ container: $('#fago'), renderer: 'svg', loop: false, autoplay: false, path: '/lottie/mascota/saludo.json' });
    fago.addEventListener('DOMLoaded', () => { if (quieto) fago.goToAndStop(70, true); else if (fagoOn) fago.play(); });
    fago.addEventListener('complete', () => { clearTimeout(tFago); tFago = luego(() => { if (fagoOn) fago.goToAndPlay(0, true); }, 2600); });
  }).catch(() => { fagoPide = false; });
}
function fagoVa(v) { if (v === fagoOn) return; fagoOn = v; if (!fago || quieto) return; clearTimeout(tFago); if (v) fago.goToAndPlay(0, true); else fago.pause(); }

/* ═══ La pregunta de arriba ══════════════════════════════════════════════ */
const ops = $$('#ops .op'), clave = $('#clave'), pliega = $('#pliega');
ops.forEach((b, i) => { b.onclick = () => {
  if (mia !== null) return; mia = i === 2; ops.forEach((o, j) => { o.disabled = true; o.classList.toggle('buena', j === 2); }); if (!mia) b.classList.add('fallada');
  clave.innerHTML = `<strong class="${mia ? 'bien' : 'mal'}">${mia ? 'Correcta.' : 'Era la 3. Ahora ya la tienes.'}</strong>En la diarrea se pierde bicarbonato y sube el cloro: el anion gap queda normal. En las otras tres se acumulan ácidos y sube.<br><button type="button" class="enlace">Y volvió a caer. Mira cuándo <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>`;
  $('button', clave).onclick = () => ir(movil ? top($('#t2')) + $('#t2').offsetHeight - H * .42 : pasoY[0] - .5 * H); pliega.classList.add('abre'); luego(() => { mide(); $('button', clave).focus({ preventScroll: true }); if (movil) { const f = cA.getBoundingClientRect().bottom - H + 20; if (f > 0) ir(scrollY + f); } }, quieto ? 0 : 520);
  golpe[0] = 1; animo = mia ? 1 : -.8; if (!quieto) ondas.push({ x: pos5[0][0], y: pos5[0][1], t: T, c: mia ? COL.verde : COL.vivo }); sucio = true;
  $('#fin-txt').textContent = 'Ya llevas una. Las cinco de hoy te están esperando.';
}; });

/* ═══ Enlaces, teclado y salida ══════════════════════════════════════════ */
const ir = (y) => scrollTo({ top: y, behavior: quieto ? 'auto' : 'smooth' });
const DESTINO = { inicio: () => 0, funciona: () => top(S.lema) + S.lema.offsetHeight / 2 - H * .47, dia: () => yDia[0] + yDia[1] * .4, planes: () => top($('.cabeza')) - (movil ? 96 : Math.max(100, H * .12)), dudas: () => top($('.dudas-in')) - (movil ? 96 : H * .24) };
const va = (id, foco) => { ir(DESTINO[id]()); if (foco) { const h = $('#h-funciona'); h.tabIndex = -1; h.focus({ preventScroll: true }); } };
const sale = async (e) => { // el telón: el punto del botón se come la pantalla
  if (quieto) return; const b = e.currentTarget.getBoundingClientRect(), x = e.clientX || b.left + b.width / 2, y = e.clientY || b.top + b.height / 2, R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) / 10 + 1;
  telon.style.visibility = 'visible'; await telon.animate([{ transform: `translate(${x}px,${y}px) scale(0)` }, { transform: `translate(${x}px,${y}px) scale(${R})` }], { duration: 560, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'forwards' }).finished.catch(() => {});
};
const alzaTelon = () => { telon.getAnimations().forEach((a) => a.cancel()); telon.style.visibility = 'hidden'; };
oye(window, 'pageshow', (e) => { if (e.persisted) alzaTelon(); });
oye(S.fin, 'focusin', () => { if (crece < .9) ir(raiz.scrollHeight); });
oye(S.cuando, 'focusin', () => { if (Math.abs(P - 13) > .06) ir(K[13][0] + .1 * H); });
const logo = $('#logo'); oye(logo, 'pointerenter', () => { if (quieto || logo._o > performance.now()) return; logo._o = performance.now() + 760; $$('.logo-letras span', logo).forEach((l, i) => l.animate([{ transform: 'none' }, { transform: 'translateY(-26%) scale(1.06)', offset: .4 }, { transform: 'none' }], { duration: 440, delay: i * 38, easing: 'cubic-bezier(.3,.7,.4,1)' })); });
$$('.duda').forEach((d) => oye(d, 'toggle', () => { if (d.open) $$('.duda').forEach((o) => { if (o !== d) o.open = false; }); mide(); sucio = true; }));

/* ═══ Arranque ═══════════════════════════════════════════════════════════ */
coloca(); P = Pt = donde(scrollY); if (scrollY > H * .6) g0 = 1;
document.fonts.ready.then(() => { if (!corte.signal.aborted) coloca(); });
let rz; oye(window, 'resize', () => { clearTimeout(rz); rz = luego(() => { if (raiz.clientWidth !== W || Math.abs(innerHeight - H) > (movil ? 130 : 1)) coloca(); else mide(); }, 90); });
const mira = new ResizeObserver(() => { mide(); sucio = true; }); mira.observe($('main'));
let antes = 0, manual = false, cuadro = 0; const bucle = (t) => { const dt = Math.min(.05, (t - antes) / 1000 || 0); antes = t; if (!manual) pinta(dt); cuadro = requestAnimationFrame(bucle); }; cuadro = requestAnimationFrame(bucle);
/* Para probar sin fotogramas, solo en desarrollo: __land.avanza(segundos) */
if (process.env.NODE_ENV !== 'production') window.__land = { avanza(s) { manual = true; for (let k = 0; k < s * 60; k++) pinta(1 / 60); manual = false; }, get P() { return P; }, get K() { return K; }, get mia() { return mia; } };

return {
  va, sale,
  quita() {
    corte.abort(); cancelAnimationFrame(cuadro); mira.disconnect(); pendientes.forEach(clearTimeout); clearInterval(tc); fago?.destroy(); alzaTelon();
    // Lo que se apunta en los propios elementos: si se vuelve a montar (desarrollo), que empiece de cero
    for (const e of caja.querySelectorAll('*')) for (const k of ['_b', '_c', '_m', '_o', '_p', '_v', '_va']) delete e[k];
  },
};
}
