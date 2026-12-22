/* ═══════════════════════════════════════════════════════════════════════════
   La caza: un macrófago persigue a una bacteria por la pantalla de acceso, en
   dibujo animado y sin caras.

     const caza = new Caza(contenedor, { obstaculo: () => rect, alLogo, alTerminar })
     caza.empieza()   caza.llega()      caza.pausa(true)
     caza.apura()     (alguien escribe: acaban lo que hacen y se van)
     caza.quita()

   Cada `llega()` es una visita de unos 13 s; cuándo viene lo decide turnos.ts.
   Entre visitas no se calcula nada.

   No es un vídeo ni un Lottie: se simula, así que cada vez es distinta y se
   adapta a la ventana. Va dentro de la lluvia, a la altura de las células
   enfocadas: las borrosas del primer plano pasan por delante y la tarjeta la
   tapa. Con «reducir movimiento» no viene.

   El original es LAB/login/caza.js. Los tipos, en caza.d.ts.

   Cuatro números, que se van turnando:
   · cerco      coge carrerilla, abre los brazos, cierra de golpe… y nada dentro
   · planchazo  salta, cae en plancha y se queda hecho una mancha
   · zarpazo    un manotazo que ella esquiva con un rizo
   · escondite  ella se mete tras la tarjeta y asoma por el otro lado mientras
                él tantea por donde entró

   Reglas de dibujo animado: antes de cada acción hay un gesto contrario
   (se encoge para saltar), todo se estira al correr y se aplasta al parar, y
   después de fallar tiembla como una gelatina.

   El cuerpo es una suma de bolas con unión suave: cada fotograma se calcula el
   campo en una rejilla gruesa y se traza su contorno (marching squares).
   ═══════════════════════════════════════════════════════════════════════════ */
const TAU = Math.PI * 2;
const { sin, cos, atan2, hypot, min, max, abs, exp, log, sqrt, floor, ceil, PI } = Math;
const lim = (x, a, b) => (x < a ? a : x > b ? b : x);
const mez = (a, b, k) => a + (b - a) * k;
const suave = x => (x = lim(x, 0, 1), x * x * (3 - 2 * x));
const frena = x => 1 - (1 - lim(x, 0, 1)) ** 3;
const giro = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };      // a (-π, π]

const rebota = (x, c = 1.7) => (x = lim(x, 0, 1) - 1, 1 + (c + 1) * x ** 3 + c * x * x);   // se pasa y vuelve

/* Los colores de la lluvia, subidos de tono y planos. */
const C = {
  borde: '#8450CC', cuerpo: '#DCC4FD', sombra: '#C29DF1', luz: '#EBDCFF',
  nucleo: '#8A3FF0', nucleoSombra: '#6B1FD0', nucleoBorde: '#4B0AA3',
  grano: '#C57BE2', burbuja: '#FAF5FF',
  bBorde: '#2E7A4E', bCuerpo: '#8BDD8B', bSombra: '#5FBE72', bLuz: '#C4F4B8', bPelo: '#3F9A63',
  nube: '#FFFFFF', nubeBorde: '#CDBBE3', chispa: '#FFD36B', chispaBorde: '#E58B52', susto: '#F0745E', agua: '#6DBDEB',
};

/** Segundos de visita: a partir de aquí se van aunque no hayan terminado. */
const MAXIMA = 15;

export class Caza {
  constructor(cont, { obstaculo, semilla, alLogo, alTerminar, zIndex = 3 } = {}) {
    this.cont = cont;
    this.obstaculo = obstaculo || (() => null);
    this.alLogo = alLogo || (() => {});
    this.alTerminar = alTerminar || (() => {});
    /* Dos lienzos pequeños que viajan con cada célula, y no uno a pantalla
       completa: sin tarjeta gráfica, copiar la pantalla entera sesenta veces
       por segundo costaba más que dibujarlas. */
    const c = this.lienzo = document.createElement('div');
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = `position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:${zIndex};opacity:0;transition:opacity .8s`;
    cont.appendChild(c);
    [this.lb, this.lm, ...this.le] = [2.7, 3.8, 2.6, 2.6].map(lado => {     // bacteria, macrófago y dos para los efectos
      const e = document.createElement('canvas');
      e.style.cssText = 'position:absolute;left:0;top:0;will-change:transform';
      c.appendChild(e);
      return { e, x: e.getContext('2d'), lado };
    });
    let s = (semilla ?? (Math.random() * 2 ** 31)) | 0 || 1;
    this.azar = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    this.entre = (a, b) => a + (b - a) * this.azar();
    this.pausada = this.viva = false;
    this.t = 0;
    this.mide();
    this.nace();
    this.visita = null;
    this.ro = new ResizeObserver(() => this.mide());
    this.ro.observe(cont);
    this.paso = this.paso.bind(this);
  }

  /* ── Tamaños y zonas ─────────────────────────────────────────────────── */

  mide() {
    const W = this.cont.clientWidth, H = this.cont.clientHeight, antes = this.S;
    if (!W || !H) return;
    const dpr = min(window.devicePixelRatio || 1, 2);
    this.W = W; this.H = H; this.dpr = dpr;
    // el mismo tamaño que las células enfocadas de la lluvia, un poco más
    const o = this.obstaculo(), lado = o ? min(o.x0, W - o.x1) : W;
    this.ancha = lado >= 130;                               // ¿caben a los lados de la tarjeta?
    this.S = this.ancha ? lim(min(W * .22, H * .17, lado * .6), 80, 158) : lim(W * .21, 64, 96);
    for (const l of [this.lb, this.lm, ...this.le]) {
      l.px = ceil(l.lado * this.S * dpr); l.e.width = l.e.height = l.px;
      l.e.style.width = l.e.style.height = `${l.px / dpr}px`;
    }
    this.h = max(4, this.S / 33);                          // paso de la rejilla
    if (antes && this.b) {                                  // la ventana cambió: que no se queden fuera
      const f = this.S / antes;
      for (const p of [this.b, this.m]) { p.x = lim(p.x, -.3 * this.S, W + .3 * this.S); p.y = lim(p.y, 0, H); }
      this.rastro = this.rastro.map(q => ({ ...q, x: this.b.x + (q.x - this.b.x) * f, y: this.b.y + (q.y - this.b.y) * f }));
      this.meta = null;
    }
  }

  /* Dónde se la puede ver. Si a los lados de la tarjeta hay sitio, se caza ahí y
     se cruza por detrás; si no (móvil), en las franjas de arriba y de abajo. */
  zonas() {
    const { W, H, S } = this, o = this.obstaculo();
    if (!o) return { lados: [[.3 * S, W / 2, .3 * S, H - .3 * S], [W / 2, W - .3 * S, .3 * S, H - .3 * S]], ancho: true };
    if (this.ancha) {
      const g = min(.5 * S, .34 * min(o.x0, W - o.x1));
      return { lados: [[g, o.x0 - g, .5 * S, H - .5 * S], [o.x1 + g, W - g, .5 * S, H - .5 * S]], ancho: true, o };
    }
    const arriba = max(o.yt, .8 * S), abajo = H - o.y1;     // yt = borde de arriba de la tarjeta (el logo no tapa los lados)
    const f = [[.2 * arriba, .7 * arriba]];
    if (abajo > .5 * S) f.unshift([o.y1 + .42 * abajo, H - .36 * abajo]);   // debajo se ven mejor: arriba está el logo
    return { franjas: f, ancho: false, o };
  }

  tapada(x, y, r = 0) {
    const o = this.o; if (!o) return false;
    return x > o.x0 - r && x < o.x1 + r && y > o.yt - r && y < o.y1 + r;
  }

  /* Siguiente punto al que va la bacteria: un par de vueltas en un lado y a cruzar. */
  siguiente() {
    if (this.visita && this.visita.sale) return this.visita.sale;
    const z = this.zonas(), { S, W } = this; this.o = z.o;
    if (z.ancho) {
      if (this.vueltas-- <= 0) { this.lado ^= 1; this.vueltas = 1 + floor(this.azar() * 2.4); }
      const [x0, x1, y0, y1] = z.lados[this.lado];
      // lejos de donde está, para que las carreras sean largas
      let mejor = null, nota = -1;
      for (let i = 0; i < 7; i++) {
        const p = { x: this.entre(x0, x1), y: this.entre(y0, y1) };
        const vx = p.x - this.b.x, vy = p.y - this.b.y, l = hypot(vx, vy) || 1, hx = this.b.x - this.m.x, hy = this.b.y - this.m.y, k = hypot(hx, hy) || 1;
        const n = l + .4 * hypot(p.x - this.m.x, p.y - this.m.y) + 1.6 * S * (vx * hx + vy * hy) / l / k;   // sin tener que pasarle por encima
        if (n > nota) { nota = n; mejor = p; }
      }
      return mejor;
    }
    if (this.vueltas-- <= 0) { this.franja = (this.franja + 1) % z.franjas.length; this.vueltas = this.franja ? 1 : 5 + floor(this.azar() * 3); }
    const [y0, y1] = z.franjas[this.franja % z.franjas.length];
    this.lado ^= 1;
    return { x: this.lado ? W - this.entre(0, .4) * S : this.entre(0, .4) * S, y: this.entre(y0, y1) };
  }

  /* ── Estado inicial: entran por la izquierda ─────────────────────────── */

  nace(d = 1) {                                              // d: 1 entra por la izquierda, -1 por la derecha
    const { S, H } = this;
    this.lado = d > 0 ? 0 : 1; this.vueltas = this.ancha ? 2 : 6; this.franja = 0; this.meta = null;
    const z = this.zonas(); this.o = z.o;
    const y = z.ancho ? this.entre(.25, .5) * H : mez(...z.franjas[0], .5);
    const x0 = d > 0 ? 0 : this.W, a0 = d > 0 ? 0 : PI;
    this.b = { x: x0 - d * .5 * S, y, a: a0, v: 1.7 * S, voltea: 0, abre: 0, giraA: 0, huye: 0, duda: 0, fase: 0, s: 0, sv: 0, prep: 0, rizo: 0, rs: 1, susto: 0, luego: 0 };
    this.m = { x: x0 - d * 2.1 * S, y, a: a0, v: S, vx: d * S, vy: 0, fase: 0, s: 0, sv: 0, tira: 0, temblor: 0, plan: 0, z: 0, mareo: 0, derrape: 0 };
    this.nuc = { x: this.m.x - d * .1 * S, y, a: a0, vx: 0, vy: 0 };
    this.rastro = [];                                       // por donde ha pasado la bacteria (cada .03 S)
    for (let i = 90; i >= 0; i--) this.rastro.push({ x: this.b.x - d * i * .03 * S, y, t: this.t - i * .02 });
    this.cola = Array.from({ length: 30 }, (_, i) => ({ x: this.m.x - d * (30 - i) * .03 * S, y }));
    this.b.fl = [0, 1, 2].map(() => Array.from({ length: 10 }, (_, i) => { const x = this.b.x - d * (.35 + i * .066) * S; return { x, y, px: x, py: y }; }));
    this.burbujas = []; this.gotas = [];
    this.le.forEach(l => { l.ef = []; l.hasta = -1; });
    this.ataque = null; this.gesto = null; this.esconde = null; this.descanso = 1; this.apretada = 0;
    this.saco ||= []; this.ultimoEscondite ??= -99; this.ultimoLogo ??= -99;     // entre visitas se acuerda, para no repetirse
    this.vesiculas = [];
    this.granos = Array.from({ length: 11 }, (_, i) => ({ r: .35 + .85 * sqrt(this.azar()), a: i / 11 * TAU + this.entre(-.3, .3), w: this.entre(-.5, .5), t: this.entre(.018, .032) }));
    this.vacuolas = [{ r: .84, a: 2.3, t: .06, w: .06 }, { r: 1, a: -1.8, t: .04, w: -.08 }, { r: .75, a: .5, t: .036, w: .07 }];
    this.ruido = Array.from({ length: 16 }, () => [this.entre(0, TAU), this.entre(.75, 1.3)]);
  }

  /* ── Simulación ──────────────────────────────────────────────────────── */

  avanza(seg) {                                             // para probar sin requestAnimationFrame
    for (let r = seg; r > 1e-6; r -= 1 / 60) this.mueve(min(r, 1 / 60));
    this.pinta();
  }

  mueve(dt) {
    this.t += dt;
    const { S, b, m } = this;
    if (!this.meta) this.meta = this.siguiente();
    const dx = b.x - m.x, dy = b.y - m.y, d = hypot(dx, dy) || 1, dS = d / S;
    const oculta = this.tapada(b.x, b.y, -.15 * S);
    this.jugarAlEscondite(dt, oculta);
    this.mueveBacteria(dt, dx, dy, d, dS, oculta);
    this.mueveMacrofago(dt, dS, oculta);
    this.caza(dt, d, dx / d, dy / d);
    if (this.visita) { this.cuidaVisita(dt); if (!this.visita) return; }

    // muelles: todo se estira, se aplasta y rebota
    const muelle = (o, k, v, meta, hz, am) => { const w = TAU * hz; o[v] += (w * w * (meta - o[k]) - 2 * am * w * o[v]) * dt; o[k] += o[v] * dt; };
    muelle(b, 's', 'sv', b.prep > 0 ? -.42 : b.huye > 0 ? .5 : b.rizo > 0 ? .3 : b.voltea > 0 ? -.2 : lim((b.v / S - 1.2) * .16, -.12, .25), 5.2, .32);
    b.s = lim(b.s, -.45, .65);
    muelle(m, 's', 'sv', m.tira, 2.9, .24);
    m.s = lim(m.s, -.42, .62);
    m.temblor *= exp(-dt * 2.1); m.mareo = max(0, m.mareo - dt); b.susto = max(0, b.susto - dt); m.derrape -= dt;

    for (const g of this.granos) g.a += g.w * dt;
    for (const g of this.vacuolas) g.a += g.w * dt;
    for (const v of this.vesiculas) v.t += dt;
    this.vesiculas = this.vesiculas.filter(v => v.t < 5);
    for (const l of this.le) l.ef = l.ef.filter(e => this.t - e.t < e.dura);
    // el logo se entera cuando le pasan por detrás
    const g = this.o && this.o.logo;
    if (g && this.t - this.ultimoLogo > 5 && b.x > g.x0 && b.x < g.x1 && b.y > (g.y0 ?? 0) && b.y < g.y1) { this.ultimoLogo = this.t; this.alLogo(); }
  }

  mueveBacteria(dt, dx, dy, d, dS, oculta) {
    const { S, b, W, H } = this, e = this.esconde, sale = this.visita && this.visita.sale;
    const mx = this.meta.x - b.x, my = this.meta.y - b.y, dm = hypot(mx, my);
    if (!e && !sale && dm < .4 * S && !(b.huye > 0)) { this.meta = this.siguiente(); b.voltea = b.voltea || .26; b.giraA = null; }
    let qx = mx / (dm || 1), qy = my / (dm || 1);
    const miedo = lim(1.75 - dS, 0, 1.2) * 1.15;            // se aparta del macrófago
    qx += dx / d * miedo; qy += dy / d * miedo;
    const orilla = .28 * S;
    if (this.ancha && !sale) qx += lim((orilla - b.x) / orilla, 0, 1.5) - lim((b.x - W + orilla) / orilla, 0, 1.5);
    qy += 1.4 * (lim((orilla - b.y) / orilla, 0, 1.5) - lim((b.y - H + orilla) / orilla, 0, 1.5));
    // sin prisa va bailando; con él encima, recta
    const baile = .22 + .5 * lim((dS - 1.9) / .8, 0, 1);
    const quiere = atan2(qy, qx) + baile * sin(this.t * 7.5) * (b.huye > 0 ? 0 : 1);

    if (e && e.dentro) {                                    // escondida: la cabeza asoma y se mete
      const k = 1 - exp(-dt * 13), x = e.borde + e.s * (.4 * e.asoma - .1) * S, y = e.y + .035 * S * sin(this.t * 19) * e.asoma;
      b.v = hypot(x - b.x, y - b.y) * 13; b.x += (x - b.x) * k; b.y += (y - b.y) * k;
      b.a += giro((e.s > 0 ? 0 : PI) + .3 * sin(this.t * 6) * e.asoma - b.a) * k; b.abre += (0 - b.abre) * k; b.fase += dt * 9;
    } else {
      if (b.prep > 0) {                                     // se encoge antes de salir disparada
        b.prep -= dt; b.a += lim(giro(b.rumbo - b.a), -22 * dt, 22 * dt);
        if (b.prep <= 0) { b.huye = b.dura; b.sv += 7; this.efecto('nube', b.x - cos(b.rumbo) * .2 * S, b.y - sin(b.rumbo) * .2 * S, { r: .5, a: b.rumbo + PI }); }
      } else if (b.rizo > 0) {                              // un rizo, solo por fastidiar
        b.rizo -= dt; b.a += b.rs * TAU / .5 * dt;
        if (b.rizo <= 0) b.huye = .22;
      } else if (b.voltea > 0) {                            // voltereta: el haz se abre y gira en el sitio
        b.voltea -= dt;
        b.abre += (1 - b.abre) * (1 - exp(-dt * 16));
        b.a += lim(giro((b.giraA ?? quiere) - b.a), -13 * dt, 13 * dt) + 5 * dt * sin(this.t * 33);
      } else {
        b.abre += (0 - b.abre) * (1 - exp(-dt * 7));
        const g = (b.huye > 0 ? 15 : 3.6) * dt;
        b.a += lim(giro((b.huye > 0 ? b.rumbo : quiere) - b.a), -g, g);
        if (!this.ataque && !sale && !oculta && dS > 1.6 && this.azar() < .3 * dt) { if (this.azar() < .5) { b.rizo = .5; b.rs = this.azar() < .5 ? 1 : -1; b.rumbo = b.a; } else { b.voltea = this.entre(.24, .4); b.giraA = quiere + this.entre(-1, 1); } }
      }
      if (b.huye > 0) { b.huye -= dt; if (b.huye <= 0 && b.luego) { b.rizo = .5; b.rs = b.luego; b.luego = 0; } }     // y ya a salvo, un rizo de burla
      this.apretada = !this.ataque && !e && dS < 1.08 ? this.apretada + dt : 0;
      if (this.apretada > .35) { this.apretada = 0; b.susto = .35; this.escapa(atan2(dy, dx), .26, [0, .4, -.4, .8, -.8, 1.3, -1.3]); }
      let vq = S * mez(1.75, .95, lim((dS - 1) / 1.7, 0, 1));
      if (oculta) vq *= 1.5; else if (sale) vq *= this.visita.prisa ? 1.7 : 1.2;
      if (b.voltea > 0) vq *= .2;
      if (b.duda > 0) { b.duda -= dt; vq = (this.ataque ? .22 : .5) * S; }
      if (b.rizo > 0) vq = 2.5 * S;
      if (b.huye > 0) vq = S * 4.1;
      if (b.prep > 0) vq = .1 * S;
      b.v += (vq - b.v) * (1 - exp(-dt * (b.huye > 0 || b.prep > 0 ? 19 : 4.6)));
      b.x += cos(b.a) * b.v * dt; b.y += sin(b.a) * b.v * dt;
      b.fase += dt * (6 + 6.5 * b.v / S);
      if (dS < .74 && !(b.huye > 0) && !this.m.z) { const q = (.74 - dS) * S * min(1, dt * 9); b.x += dx / d * q; b.y += dy / d * q; }
    }
    b.a = giro(b.a);
    this.mueveFlagelos(dt);

    const u = this.rastro[this.rastro.length - 1];
    if (hypot(b.x - u.x, b.y - u.y) >= .03 * S) { this.rastro.push({ x: b.x, y: b.y, t: this.t }); if (this.rastro.length > 170) this.rastro.shift(); }
    // burbujas detrás, y gotas de sudor cuando lo tiene cerca
    const tb = this.burbujas[this.burbujas.length - 1];
    if (!tb || this.t - tb.t > (b.huye > 0 ? .035 : .13)) this.burbujas.push({ x: b.x - cos(b.a) * .42 * S + this.entre(-.07, .07) * S, y: b.y - sin(b.a) * .42 * S + this.entre(-.07, .07) * S, t: this.t, r: this.entre(.018, .046), v: this.entre(.12, .3), d: this.entre(.7, 1.2) });
    while (this.burbujas.length && this.t - this.burbujas[0].t > 1.3) this.burbujas.shift();
    const tg = this.gotas[this.gotas.length - 1];
    if ((dS < 1.35 || b.susto > 0) && !oculta && (!tg || this.t - tg.t > .13)) { const l = this.azar() < .5 ? 1 : -1, w = b.a + PI + l * this.entre(.5, 1.2); this.gotas.push({ x: b.x, y: b.y, vx: cos(w) * S * 1.1, vy: sin(w) * S * 1.1 - .5 * S, t: this.t }); }
    for (const q of this.gotas) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 3.2 * S * dt; }
    this.gotas = this.gotas.filter(q => this.t - q.t < .5);
  }

  mueveMacrofago(dt, dS, oculta) {
    const { S, b, m } = this, at = this.ataque, e = this.esconde;
    let ox = b.x, oy = b.y;
    if (e && e.dentro) { ox = e.xm; oy = e.ym + sin(e.t * 3.1) * .55 * S; }    // la busca por donde la vio entrar
    else if (dS > 1.25) {                                   // el punto del rastro más nuevo que aún le queda por delante
      const k = lim(this.rastro.length - 1 - floor(.62 * (dS - .2) / .03), 0, this.rastro.length - 1), q = this.rastro[k], c = lim((dS - 1.25) / .8, 0, 1) * .8;
      ox = mez(b.x, q.x, c); oy = mez(b.y, q.y, c);
    }
    const lejos = hypot(ox - m.x, oy - m.y) / S;
    const da = giro(atan2(oy - m.y, ox - m.x) - m.a);
    const mirando = e && e.dentro && lejos < .75;           // ya está en el borde: mira a la tarjeta y tantea
    const gira = mirando ? giro((e.s > 0 ? 0 : PI) + .5 * sin(e.t * 5) - m.a) : da;
    m.a = giro(m.a + lim(gira, -3.1 * dt, 3.1 * dt) * (at && at.t > .8 || m.mareo > .3 ? .2 : 1));
    if (abs(da) > 1.25 && m.v > .9 * S && m.derrape < 0 && !at && !mirando && !m.plan) {   // derrapa en las curvas cerradas
      m.derrape = 1.6; m.sv -= 4.5; m.temblor = max(m.temblor, .5);
      this.efecto('nube', m.x + m.vx * .12, m.y + m.vy * .12, { r: .8, a: atan2(m.vy, m.vx) });
    }
    const pulso = sin(m.fase * TAU);                        // va a brincos: se estira y se recoge
    m.fase += dt * (1.15 + .55 * m.v / S);
    let vm = S * lim(.55 + .46 * dS, .8, 2) * (1 + .42 * pulso) * (1 - .45 * lim(abs(da) - .5, 0, 1));
    if (dS < 1.15) vm *= .7;
    if (oculta || this.tapada(m.x, m.y, -.15 * S)) vm *= 1.45;
    if (e && e.dentro) vm = mirando ? S * .55 * lim(lejos / .5, .2, 1) : S * 1.7;
    if (m.mareo > 0) vm *= .25;
    m.tira = .2 * pulso * lim(m.v / S, .3, 1.3) + .1 * (m.v / S - .6);
    if (at) { vm = at.v ?? 0; m.tira = at.tira ?? 0; }
    m.v += (vm - m.v) * (1 - exp(-dt * (at ? 11 : 4.5)));
    if (at && at.salto) { m.vx = m.vy = 0; }                // lo lleva el salto
    else {
      const k = 1 - exp(-dt * 7.5);
      m.vx += (cos(m.a) * m.v - m.vx) * k; m.vy += (sin(m.a) * m.v - m.vy) * k;
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (mirando) m.x += (ox - m.x) * (1 - exp(-dt * 5));
    }
    const uc = this.cola[this.cola.length - 1];
    if (hypot(m.x - uc.x, m.y - uc.y) > .03 * S) { this.cola.push({ x: m.x, y: m.y }); if (this.cola.length > 40) this.cola.shift(); }

    /* El núcleo va suelto en el citoplasma: llega tarde y se balancea */
    const n = this.nuc, nx = m.x - cos(m.a) * .1 * S, ny = m.y - sin(m.a) * .1 * S;
    n.vx += ((nx - n.x) * 130 - (n.vx - m.vx) * 7) * dt; n.vy += ((ny - n.y) * 130 - (n.vy - m.vy) * 7) * dt;
    n.x += n.vx * dt; n.y += n.vy * dt;
    const sep = hypot(n.x - m.x, n.y - m.y), tope = .19 * S;
    if (sep > tope) { n.x = m.x + (n.x - m.x) * tope / sep; n.y = m.y + (n.y - m.y) * tope / sep; }
    n.a += giro(m.a - n.a) * (1 - exp(-dt * 4)) + .35 * m.temblor * sin(this.t * 24) * dt * 8;
  }

  /* Ella se mete tras la tarjeta, él se queda buscándola en la entrada, y ella
     asoma dos veces por el otro lado antes de salir pitando. */
  jugarAlEscondite(dt, oculta) {
    const { b, m, S, o } = this;
    let e = this.esconde;
    if (!e) {
      if (!this.ancha || !o || !oculta || this.ataque || this.t - this.ultimoEscondite < 17 || (this.visita && this.visita.prisa)) return;
      const s = this.meta.x > o.x1 ? 1 : this.meta.x < o.x0 ? -1 : 0;          // solo si iba a cruzar
      const fuera = s > 0 ? m.x < o.x0 - .1 * S : m.x > o.x1 + .1 * S;
      if (!s || !fuera || this.azar() < .25) { this.ultimoEscondite = this.t - 13; return; }
      const y0 = max(o.yt + .5 * S, .5 * S), y1 = min(o.y1 - .5 * S, this.H - .5 * S);
      this.esconde = e = { t: 0, s, dentro: false, asoma: 0, borde: s > 0 ? o.x1 : o.x0, y: lim(this.meta.y, y0, y1), xm: s > 0 ? o.x0 - .66 * S : o.x1 + .66 * S, ym: lim(m.y, y0, y1) };
      this.meta = { x: e.borde - s * .5 * S, y: e.y };
      return;
    }
    if (!e.dentro) {                                        // llegando al escondite
      e.t += dt;
      if (hypot(b.x - this.meta.x, b.y - this.meta.y) < .5 * S || e.t > 2.5) { e.dentro = true; e.t = 0; b.voltea = b.rizo = b.prep = b.huye = b.duda = 0; }
      return;
    }
    e.t += dt;
    const T = e.t;
    e.asoma = T < 1 ? 0 : T < 1.75 ? rebota((T - 1) / .4) : T < 2.15 ? 1 - suave((T - 1.75) / .12) : T < 3.1 ? rebota((T - 2.15) / .4) * 1.12 : 1.12;
    if (!this.gesto && hypot(m.x - e.xm, 0) < .6 * S) this.gesto = { t: 0, brazos: [{ b: .5, s: 1, x: m.x, y: m.y, e: 0, c: 0 }] };
    if (this.gesto) {                                       // con una mano, tanteando el borde
      const g = this.gesto, p = g.brazos[0]; g.t += dt;
      const w = m.a + .95 * sin(g.t * 5.2), l = (.72 + .1 * sin(g.t * 11)) * S;
      p.x = m.x + cos(w) * l; p.y = m.y + sin(w) * l; p.b = .5 * sin(g.t * 5.2); p.c = -.12 * S * cos(g.t * 5.2);
      p.e = T < 3 ? rebota(g.t / .35, 1.2) : 1 - suave((T - 3) / .25);
    }
    if (T > 3.25) {                                         // la ve
      b.rumbo = (e.s > 0 ? 0 : PI) + this.entre(-.5, .5); b.prep = .1; b.dura = .34;
      this.vueltas = 1; this.lado = e.s > 0 ? 1 : 0; this.esconde = null; this.gesto = null; this.ultimoEscondite = this.t; this.descanso = 1.2; if (this.visita) this.visita.hechos++;
      this.meta = this.siguiente(); m.sv += 6; m.alerta = this.t; m.temblor = .5;
    }
  }

  /* Los intentos. Siempre igual: carrerilla, acción, chasco. */
  caza(dt, d, nx, ny) {
    const { S, b, m } = this, dS = d / S;
    this.descanso -= dt;
    let a = this.ataque;
    if (!a) {
      if (this.descanso > 0 || (this.visita && this.visita.sale) || this.esconde || b.prep > 0 || b.huye > 0) return;
      if (dS > 1.55) { if (this.descanso < -2) b.duda = max(b.duda, .1); return; }   // si tarda en llegar, ella afloja
      if (dS < 1.1) return;                                                           // pegada no hay sitio
      const r = this.ancha ? .14 * S : -.12 * S, marg = this.ancha ? .6 * S : .3 * S;    // detrás de la tarjeta no se vería
      if (this.tapada(b.x, b.y, r) || this.tapada(b.x + nx * .6 * S, b.y + ny * .6 * S, r) || this.tapada(m.x, m.y, this.ancha ? .3 * S : r)) return;
      const px = b.x + nx * .55 * S, py = b.y + ny * .55 * S, g = this.o && this.o.logo;       // ni medio fuera de la pantalla, ni detrás del logo
      if (py < .3 * S || py > this.H - (this.ancha ? .3 : .12) * S || (this.ancha && (px < .3 * S || px > this.W - .3 * S))) return;
      if (g && b.x > g.x0 - .5 * S && b.x < g.x1 + .5 * S && b.y < g.y1 + .4 * S) return;
      if (b.x < marg || b.x > this.W - marg || m.x < .32 * S || m.x > this.W - .32 * S || b.y < .45 * S || b.y > this.H - (this.ancha ? .45 : .3) * S) return;
      if (!this.saco.length) { this.saco = ['cerco', 'planchazo', 'zarpazo']; for (let i = 2; i > 0; i--) { const j = floor(this.azar() * (i + 1)); [this.saco[i], this.saco[j]] = [this.saco[j], this.saco[i]]; } if (this.saco[2] === this.ultimo) this.saco.reverse(); }
      const tipo = this.ultimo = this.saco.pop();
      this.ataque = a = { tipo, t: 0, lado: this.azar() < .5 ? 1 : -1, fin: { cerco: 2.35, planchazo: 2.15, zarpazo: 1.55 }[tipo],
        brazos: tipo === 'cerco' ? [{ b: .7, s: 1 }, { b: -.7, s: -1 }] : tipo === 'zarpazo' ? [{ b: .2, s: 1 }] : [] };
      for (const p of a.brazos) { p.x = m.x; p.y = m.y; p.e = 0; p.c = 0; }
      b.duda = .5; m.a = giro(m.a + giro(atan2(ny, nx) - m.a) * .6);
      return;
    }
    const T0 = a.t, T = a.t += dt, pasa = q => T0 < q && T >= q;
    this[a.tipo](a, T, dt, nx, ny, pasa);
    if (T >= a.fin) { this.ataque = null; this.descanso = this.entre(1.3, 2.2); if (this.visita) this.visita.hechos++; }
  }

  cerco(a, T, dt, nx, ny, pasa) {
    const { S, b, m } = this, cierra = suave((T - 1.02) / .2);
    if (T < .86) { a.x = b.x; a.y = b.y; a.nx = nx; a.ny = ny; b.duda = .1; }
    a.v = T < .36 ? -.4 * S : T < .85 ? (hypot(b.x - m.x, b.y - m.y) > 1.12 * S ? 2.5 : .5) * S : .15 * S;                    // hacia atrás y luego adelante
    a.tira = T < .38 ? -.3 : T < .95 ? .22 : 0;
    for (const p of a.brazos) {
      const l = p.s * mez(.42, .05, cierra) * S, f = mez(.1, .2, cierra) * S, agita = T < .4 ? .05 * S * sin(T * 48) : 0;
      const k = 1 - exp(-dt * (T < 1 ? 15 : 30));
      p.x += (a.x - a.ny * l + a.nx * f + agita - p.x) * k; p.y += (a.y + a.nx * l + a.ny * f - p.y) * k;
      p.e = T < .4 ? .3 * rebota(T / .3) : T < 1.62 ? .3 + .7 * rebota((T - .4) / .34, 1.4) : 1 - suave((T - 1.62) / .4);
      p.c = p.s * mez(.42, .46, cierra) * S;
    }
    if (pasa(.5)) b.susto = .5;
    if (pasa(.78)) this.escapa(atan2(a.ny, a.nx), .34, [0, .14, -.14, .28, -.28]);
    if (pasa(1.18)) {                                                          // ¡zas!
      const x = a.x + a.nx * .2 * S, y = a.y + a.ny * .2 * S;
      this.efecto('chasquido', x, y); m.sv -= 5; m.temblor = 1; m.mareo = 1.1;
      this.vesiculas.push({ x, y, t: 0, r: .08 });
    }
  }

  planchazo(a, T, dt, nx, ny, pasa) {
    const { S, b, m } = this;
    a.v = 0; a.tira = T < .42 ? -.36 : 0;
    if (T < .42) { b.duda = .1; m.temblor = max(m.temblor, .35 * T / .42); }
    if (pasa(.42)) {
      const e = .1, r = .55 * S;
      a.x0 = m.x; a.y0 = m.y; a.x1 = lim(b.x + cos(b.a) * b.v * e, r, this.W - r); a.y1 = lim(b.y + sin(b.a) * b.v * e, this.ancha ? r : .3 * S, this.H - (this.ancha ? r : .3 * S));
      a.salto = true; m.sv += 7; b.susto = .5;
      this.efecto('nube', m.x - nx * .38 * S, m.y - ny * .38 * S, { r: .75, a: atan2(-ny, -nx) });
    }
    if (a.salto) {
      const u = lim((T - .42) / .44, 0, 1);
      m.x = mez(a.x0, a.x1, u); m.y = mez(a.y0, a.y1, u); m.z = 4 * u * (1 - u); a.tira = u < 1 ? .3 - .5 * u : 0;
      if (u >= 1) { a.salto = false; m.z = 0; }
    }
    if (pasa(.62)) this.escapa(atan2(ny, nx) + a.lado * 1.2, .3, [0, -a.lado * 2.4, .5, -.5], 0);
    if (pasa(.86)) { m.plan = 1; m.sv = 0; m.s = 0; m.temblor = 1; m.v = 0; this.efecto('plof', m.x, m.y); m.mareo = 1.2; }
    if (T > .86) m.plan = T < 1.5 ? 1 + .22 * exp(-(T - .86) * 7) * cos((T - .86) * 26) : 1 - rebota((T - 1.5) / .4, 2.2);
    if (pasa(1.52)) { m.temblor = .9; m.sv += 5; }
    if (T > 1.95) m.plan = 0;
  }

  zarpazo(a, T, dt, nx, ny, pasa) {
    const { S, b, m } = this, p = a.brazos[0];
    a.v = T < .34 ? -.3 * S : T < .5 ? 1.5 * S : 0; a.tira = T < .34 ? -.22 : T < .6 ? .2 : 0;
    if (T < .34) { b.duda = .1; a.x = b.x; a.y = b.y; a.nx = nx; a.ny = ny; }
    // la mano se levanta por un lado, baja de golpe y se queda ahí plantada
    const w = atan2(a.ny, a.nx), arma = w + a.lado * 1.9, cae = suave((T - .34) / .13);
    const bx = m.x + cos(arma) * .8 * S, by = m.y + sin(arma) * .8 * S, tx = a.x + a.nx * .08 * S, ty = a.y + a.ny * .08 * S;
    const k = 1 - exp(-dt * 34);
    p.x += (mez(bx, tx, cae) - p.x) * k; p.y += (mez(by, ty, cae) - p.y) * k;
    p.b = mez(a.lado * 1.1, .1 * a.lado, cae); p.e = T < .95 ? rebota(T / .26, 1.2) : 1 - rebota((T - .95) / .4, .6); p.c = -a.lado * .3 * S * (1 - .4 * cae);
    p.palma = T > .47 && T < 1 ? 1.35 : 1;
    if (pasa(.27)) { b.susto = .5; this.escapa(w - a.lado * 1.15, .2, [0, .35, -.35, a.lado * 2.3], .06); b.luego = -a.lado; }
    if (pasa(.48)) { this.efecto('estrella', tx, ty); m.temblor = .8; m.sv -= 3; m.mareo = .55; }
  }

  escapa(rumbo, dura, abre, prep = .1) {
    const { b, S, W, H } = this;
    if (this.ataque && this.ancha) this.vueltas = 0;                            // tras un susto, al otro lado
    // entre los rumbos que valen, el que tiene más sitio por delante
    let mejor = rumbo, nota = -1e9;
    for (const g of abre) {
      const a = rumbo + g, x = b.x + cos(a) * 1.9 * S, y = b.y + sin(a) * 1.9 * S;
      const n = -abs(g) * .5 - 3 * (max(0, -x, x - W) + max(0, .2 * S - y, y - H + .2 * S)) / S;
      if (n > nota) { nota = n; mejor = a; }
    }
    b.voltea = b.duda = b.rizo = 0; b.rumbo = giro(mejor); b.dura = dura;
    if (prep) b.prep = prep; else { b.huye = dura; b.sv += 6; }
    if (!this.ataque && this.meta) return;
    this.meta = this.siguiente();
  }

  /* Un efecto se dibuja en uno de los dos lienzos libres, clavado en su sitio. */
  efecto(tipo, x, y, mas = {}) {
    const dura = { chasquido: .5, estrella: .42, nube: .6, plof: .75 }[tipo];
    const cerca = this.le.find(l => l.ef.length && hypot(l.cx - x, l.cy - y) < .45 * this.S);
    const l = cerca || this.le.reduce((a, b) => (a.hasta <= b.hasta ? a : b));
    if (!cerca) { l.ef = []; l.cx = x; l.cy = y; }
    l.hasta = this.t + dura;
    l.ef.push({ tipo, x, y, t: this.t, dura, r: 1, sem: this.azar() * 99, ...mas });
  }

  /* ── El cuerpo: bolas → campo → contorno ─────────────────────────────── */

  bolas() {
    const { S, m, t, ruido } = this, L = [], P = lim(m.plan, 0, 1.3), T = m.temblor;
    const v = lim(hypot(m.vx, m.vy) / S, 0, 2), a = m.a, ux = cos(a), uy = sin(a), qx = -uy, qy = ux;
    const e = this.estira = (1 + m.s) * (1 - .0 * P), an = e ** -.72;
    const pon = (f, l, r) => L.push([m.x + (ux * f * e + qx * l * an) * S, m.y + (uy * f * e + qy * l * an) * S, r * S * (1 + .1 * m.z)]);
    const o = (i, w = 1) => sin(t * ruido[i][1] * w + ruido[i][0]);
    // la gelatina: dos ondas que recorren el contorno y se van apagando
    const onda = g => 1 + T * (.15 * sin(2 * g + t * 19) + .08 * sin(3 * g - t * 27));
    pon(0, 0, .27);
    const abre = 1 + .5 * P;
    for (let i = 0; i < 8; i++) { const g = i / 8 * TAU + .1 * o(i), k = onda(g) * abre; pon(cos(g) * (.205 + .02 * o(i, 1.3)) * k, sin(g) * (.225 + .02 * o(i + 5, 1.1)) * k, .178 + .012 * o(i + 3, 1.7)); }
    if (P > .02) for (let i = 0; i < 9; i++) {              // hecho una mancha: goterones alrededor
      const g = i / 9 * TAU + .2 * o(i), l = (.3 + .17 * (.5 + .5 * sin(i * 4.7 + 1)) + .06) * (1 + .55 * P) * onda(g);
      pon(cos(g) * l * mez(.6, 1, P), sin(g) * l * mez(.6, 1, P), .06 + .05 * (.5 + .5 * sin(i * 4.7 + 1)));
    }
    else {
      for (let i = 0; i < 5; i++) { const g = (i - 2) * .42, w = .5 + .5 * o(i + 8, 3.4); pon(cos(g) * (.34 + .1 * w * lim(v, .3, 1.2)), sin(g) * (.37 + .05 * w), .095 + .035 * w); }   // los deditos de delante
      const n = this.cola.length;
      if (!m.z) for (const [k, r] of [[7, .17], [9.5, .135], [12, .105], [14, .086], [16, .07], [18, .058]]) { const c = this.cola[n - 1 - floor(k * lim(v, .3, 1.2))]; if (c) L.push([c.x, c.y, r * S]); }
    }
    this.brazos = [];
    const activo = this.ataque || this.gesto;
    if (activo) for (const p of activo.brazos) {
      if (p.e < .03) continue;
      const bx = m.x + cos(a + p.b) * .3 * S, by = m.y + sin(a + p.b) * .3 * S;
      const tx = mez(bx, p.x, p.e), ty = mez(by, p.y, p.e), lx = tx - bx, ly = ty - by, l = hypot(lx, ly) || 1;
      const cx = (bx + tx) / 2 - ly / l * p.c * p.e, cy = (by + ty) / 2 + lx / l * p.c * p.e;
      const k = max(3, ceil((l + abs(p.c)) / (.085 * S)));
      const curva = u => [(1 - u) ** 2 * bx + 2 * (1 - u) * u * cx + u * u * tx, (1 - u) ** 2 * by + 2 * (1 - u) * u * cy + u * u * ty];
      for (let i = 1; i < k; i++) { const u = i / k, [x, y] = curva(u); L.push([x, y, S * mez(.13, .058, frena(u))]); }
      // la mano: palma y tres dedos
      const q = min(1, p.e * 1.4) * (p.palma || 1), w = atan2(ty - cy, tx - cx);
      L.push([tx, ty, .078 * S * q]);
      for (const g of [-.95, 0, .95]) L.push([tx + cos(w + g) * .168 * S * q, ty + sin(w + g) * .168 * S * q, .055 * S * q]);
      this.brazos.push(curva);
    }
    return L;
  }

  campo(L) {
    const { h, S } = this, kk = 1 / (.036 * S), alc = 3.2 / kk;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y, r] of L) { x0 = min(x0, x - r); y0 = min(y0, y - r); x1 = max(x1, x + r); y1 = max(y1, y + r); }
    x0 -= .14 * S; y0 -= .14 * S; x1 += .14 * S; y1 += .14 * S;
    x0 = floor(x0 / h) * h; y0 = floor(y0 / h) * h;         // rejilla fija al lienzo: el borde no tiembla
    const nx = ceil((x1 - x0) / h) + 1, ny = ceil((y1 - y0) / h) + 1, N = nx * ny;
    if (!this.f || this.f.length < N) { this.f = new Float32Array(N * 1.4 | 0); this.sig = new Int32Array(this.f.length * 2); }
    const f = this.f; f.fill(0, 0, N);
    for (const [bx, by, r] of L) {
      const R = r + alc, i0 = max(0, ceil((bx - R - x0) / h)), i1 = min(nx - 1, floor((bx + R - x0) / h)), j0 = max(0, ceil((by - R - y0) / h)), j1 = min(ny - 1, floor((by + R - y0) / h));
      for (let j = j0; j <= j1; j++) {
        const dy = y0 + j * h - by, dy2 = dy * dy;
        for (let i = i0, q = j * nx + i0; i <= i1; i++, q++) {
          const dx = x0 + i * h - bx, d2 = dx * dx + dy2;
          if (d2 < R * R) f[q] += exp((r - sqrt(d2)) * kk);
        }
      }
    }
    return { x0, y0, nx, ny, N, kk };
  }

  /* Contornos cerrados del campo a `dentro` píxeles hacia el interior. */
  contorno(g, dentro = 0) {
    const { f, sig, h } = this, { x0, y0, nx, ny, N } = g, iso = exp(dentro * g.kk), li = log(iso);
    sig.fill(-1, 0, N * 2);
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const q = j * nx + i, c = (f[q] > iso ? 1 : 0) | (f[q + 1] > iso ? 2 : 0) | (f[q + nx + 1] > iso ? 4 : 0) | (f[q + nx] > iso ? 8 : 0);
      if (c === 0 || c === 15) continue;
      const T = 2 * q, B = 2 * (q + nx), I = 2 * q + 1, D = 2 * q + 3;
      switch (c) {                                          // siempre con lo de dentro a la derecha
        case 1: sig[T] = I; break;   case 2: sig[D] = T; break;   case 4: sig[B] = D; break;   case 8: sig[I] = B; break;
        case 3: sig[D] = I; break;   case 6: sig[B] = T; break;   case 12: sig[I] = D; break;  case 9: sig[T] = B; break;
        case 14: sig[I] = T; break;  case 13: sig[T] = D; break;  case 11: sig[D] = B; break;  case 7: sig[B] = I; break;
        case 5: sig[T] = I; sig[B] = D; break;                    case 10: sig[D] = T; sig[I] = B; break;
      }
    }
    const punto = id => {
      const q = id >> 1, i = q % nx, j = (q / nx) | 0, r = id & 1 ? q + nx : q + 1;
      const a = log(max(f[q], 1e-9)), b = log(max(f[r], 1e-9)), k = lim((li - a) / (b - a || 1), 0, 1);
      return id & 1 ? [x0 + i * h, y0 + (j + k) * h] : [x0 + (i + k) * h, y0 + j * h];
    };
    const vueltas = [];
    for (let s = 0; s < N * 2; s++) {
      if (sig[s] < 0) continue;
      const v = [];
      for (let e = s; e >= 0 && sig[e] >= 0;) { const n = sig[e]; sig[e] = -1; v.push(punto(e)); e = n; }
      if (v.length < 9) continue;
      const n = v.length, w = [];                           // un alisado y uno de cada dos puntos
      for (let i = 0; i < n; i += 2) { const a = v[(i + n - 1) % n], b = v[i], c = v[(i + 1) % n]; w.push([(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4]); }
      vueltas.push(w);
    }
    return vueltas;
  }

  traza(vueltas) {
    const p = new Path2D();
    for (const v of vueltas) {
      const n = v.length;
      p.moveTo((v[n - 1][0] + v[0][0]) / 2, (v[n - 1][1] + v[0][1]) / 2);
      for (let i = 0; i < n; i++) { const a = v[i], b = v[(i + 1) % n]; p.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
      p.closePath();
    }
    return p;
  }

  /* ── Dibujo ──────────────────────────────────────────────────────────── */

  /* Lleva un lienzo a donde está su célula y lo deja limpio. */
  coloca(l, cx, cy) {
    const { dpr } = this, x = l.x, ox = Math.round(cx * dpr - l.px / 2), oy = Math.round(cy * dpr - l.px / 2);
    l.e.style.transform = `translate(${ox / dpr}px,${oy / dpr}px)`;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, l.px, l.px);
    x.setTransform(dpr, 0, 0, dpr, -ox, -oy);
    this.x = x;
  }

  pinta() {
    const { b, S } = this;
    this.coloca(this.lb, b.x - cos(b.a) * .25 * S, b.y - sin(b.a) * .25 * S);
    this.pintaBurbujas();
    this.pintaBacteria();
    this.pintaMacrofago();
    for (const l of this.le) {
      if (!l.ef.length) { if (l.sucio) { l.sucio = false; l.e.style.visibility = 'hidden'; } continue; }
      l.e.style.visibility = 'visible'; l.sucio = true;
      this.coloca(l, l.cx, l.cy);
      for (const e of l.ef) this.pintaEfecto(e, (this.t - e.t) / e.dura);
    }
  }

  pintaBurbujas() {
    const { x, S, t, b } = this;
    x.lineWidth = max(1.2, .012 * S);
    for (const q of this.burbujas) {
      const u = (t - q.t) / q.d; if (u >= 1) continue;
      const px = q.x + .03 * S * sin(u * 7 + q.r * 900), py = q.y - q.v * u * S * .8, lejos = hypot(px - b.x, py - b.y) / S; if (lejos > 1.25) continue;
      const r = q.r * S * rebota(u / .25) * (1 + .5 * suave((u - .85) / .15));       // crece, sube y revienta
      x.globalAlpha = (1 - suave((u - .85) / .15)) * (1 - suave((lejos - .85) / .4));
      x.fillStyle = 'rgba(214,244,206,.75)'; x.strokeStyle = C.bPelo;
      x.beginPath(); x.arc(px, py, max(.5, r), 0, TAU); x.fill(); x.stroke();
    }
    x.globalAlpha = 1;
  }

  /* Punto a `s` píxeles por detrás de la cabeza, por donde ella ha pasado. */
  atras(s) {
    const { b, rastro } = this;
    let px = b.x, py = b.y, q = s;
    for (let i = rastro.length - 1; i >= 0; i--) {
      const r = rastro[i], d = hypot(px - r.x, py - r.y);
      if (d >= q) { const k = q / (d || 1); return [mez(px, r.x, k), mez(py, r.y, k)]; }
      q -= d; px = r.x; py = r.y;
    }
    return [px, py];
  }

  /* La forma del cuerpo ahora mismo: su eje, dónde acaba y hacia dónde apunta. */
  ejeBacteria() {
    const { S, b, t } = this, LARGO = .27 * S * (1 + b.s), w = .2 * S * (1 + b.s) ** -.7, n = 6;
    const tiembla = (this.ataque && b.susto > 0 ? .02 : 0) * S * sin(t * 85), ux = cos(b.a), uy = sin(b.a);
    const X = b.x - ux * w * .3 - uy * tiembla, Y = b.y - uy * w * .3 + ux * tiembla, eje = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n * LARGO, [rx, ry] = this.atras(s), k = .6 * (1 - b.abre) * (b.rizo > 0 ? 1 : .8), con = .035 * S * sin(i * .9 - b.fase * 1.4) * (i / n);   // culea al nadar
      eje.push([mez(X - ux * s, rx - ux * w * .3, k) - uy * con, mez(Y - uy * s, ry - uy * w * .3, k) + ux * con]);
    }
    const cola = eje[n], pre = eje[n - 1];
    return { eje, n, w, X, Y, cola, ca: atan2(pre[1] - cola[1], pre[0] - cola[0]) };
  }

  /* Cada flagelo es una cuerda de nueve tramos. Solo el primero obedece al
     cuerpo; los demás van a remolque del anterior y el líquido los frena, así
     que al correr se estiran y un coletazo recorre la cuerda hasta la punta. */
  mueveFlagelos(dt) {
    const { S, b } = this, { cola, ca, w } = this.ejeBacteria(), f60 = dt * 60;
    const freno = .4 ** f60, sx = cos(ca + PI), sy = sin(ca + PI);
    for (let j = 0; j < 3; j++) {
      const F = b.fl[j], q = j - 1, L = .6 * S * (1 - .1 * abs(q)) * (1 + .3 * b.s) / 9, g = ca + PI + q * (.2 + .75 * b.abre);
      F[0].x = cola[0] + sx * w * .3 - sy * q * .05 * S; F[0].y = cola[1] + sy * w * .3 + sx * q * .05 * S;
      let ux = cos(g), uy = sin(g);                         // hacia dónde seguiría recto el tramo
      for (let i = 1; i <= 9; i++) {
        const p = F[i], a = F[i - 1], vx = (p.x - p.px) * freno, vy = (p.y - p.py) * freno;
        p.px = p.x; p.py = p.y;
        const k = 1 - (1 - mez(.45, .09, sqrt((i - 1) / 8))) ** f60;      // firme en la base, blando en la punta
        let x = p.x + vx, y = p.y + vy;
        x += (a.x + ux * L - x) * k; y += (a.y + uy * L - y) * k;
        const dx = x - a.x, dy = y - a.y, d = hypot(dx, dy) || 1;
        ux = dx / d; uy = dy / d; p.x = a.x + ux * L; p.y = a.y + uy * L;
      }
    }
  }

  pintaFlagelos() {
    const { x, S, b } = this;
    for (const j of [0, 2, 1]) {
      const F = b.fl[j], P = [];
      for (let i = 0; i <= 9; i++) {                        // y sobre la cuerda, la onda que la hace nadar
        const a = F[max(i - 1, 0)], c = F[min(i + 1, 9)], tx = c.x - a.x, ty = c.y - a.y, l = hypot(tx, ty) || 1, u = i / 9;
        const o = sin(u * 8.2 - b.fase * 2.1 + j * 1.7) * .066 * suave(u * 1.5) * S;
        P.push([F[i].x - ty / l * o, F[i].y + tx / l * o]);
      }
      const p = new Path2D(); p.moveTo(P[0][0], P[0][1]);
      for (let i = 1; i < 9; i++) p.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
      p.lineTo(P[9][0], P[9][1]);
      x.strokeStyle = C.bBorde; x.lineWidth = max(4, .064 * S); x.stroke(p);
      x.strokeStyle = C.bSombra; x.lineWidth = max(2, .034 * S); x.stroke(p);
    }
  }

  pintaBacteria() {
    const { x, S, b, t } = this, { eje, n, w, X, Y } = this.ejeBacteria();
    x.lineCap = x.lineJoin = 'round';
    this.pintaFlagelos();
    const lado = (i, d) => { const q = eje[i], r = eje[min(i + 1, n)], p = eje[max(i - 1, 0)], tx = p[0] - r[0], ty = p[1] - r[1], l = hypot(tx, ty) || 1; return [q[0] - ty / l * d, q[1] + tx / l * d, tx / l, ty / l]; };
    const linea = (d = 0, de = 0, a = n) => { x.beginPath(); for (let i = de; i <= a; i++) { const [px, py] = lado(i, d); if (i === de) x.moveTo(px, py); else x.lineTo(px, py); } };
    x.strokeStyle = C.bPelo;
    // pelillos: pocos, gordos y de punta cuando se asusta
    const eriza = 1 + .7 * suave(b.susto / .15);
    x.lineWidth = max(1.4, .017 * S); x.beginPath();
    for (let i = 0; i <= n; i += 1.5) for (const s of [-1, 1]) {
      const [px, py, tx, ty] = lado(floor(i), s * w * .5), [qx, qy] = lado(floor(i), s * (w * .5 + .045 * S * eriza)), m = .02 * S * sin(t * 13 + i * 2 + s);
      x.moveTo(px, py); x.lineTo(qx + tx * m, qy + ty * m);
    }
    x.stroke();
    // cuerpo plano con sombra de un solo corte
    const g = .031 * S;
    x.strokeStyle = C.bBorde; x.lineWidth = w; linea(); x.stroke();
    x.strokeStyle = C.bSombra; x.lineWidth = w - 2 * g; linea(); x.stroke();
    const sx = -.024 * S, sy = -.03 * S;                    // la luz viene de arriba a la izquierda
    x.save(); x.translate(sx, sy); x.strokeStyle = C.bCuerpo; x.lineWidth = w - 2 * g - .045 * S; linea(); x.stroke(); x.restore();
    x.fillStyle = C.bSombra;
    for (const [i, d, r] of [[2, -.16, .017], [4, .14, .022], [5, -.12, .013]]) { const [px, py] = lado(i, d * w); x.beginPath(); x.arc(px, py, r * S, 0, TAU); x.fill(); }
    // brillo gordo, con su puntito
    const s = (sin(b.a) * .5 - cos(b.a) * .85) > 0 ? 1 : -1;
    x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = max(1.8, .026 * S); linea(s * w * .24, 1, 3); x.stroke();
    { const [px, py] = lado(5, s * w * .24); x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.arc(px, py, .013 * S, 0, TAU); x.fill(); }
    // sudor
    for (const q of this.gotas) {
      const u = (t - q.t) / .5, r = .034 * S * (1 - .5 * u), v = atan2(q.vy, q.vx);
      x.save(); x.translate(q.x, q.y); x.rotate(v); x.globalAlpha = 1 - suave((u - .6) / .4); x.fillStyle = C.agua;
      x.beginPath(); x.moveTo(-r * 2.1, 0); x.quadraticCurveTo(-r * .4, -r, r * .25, -r); x.arc(r * .25, 0, r, -PI / 2, PI / 2); x.quadraticCurveTo(-r * .4, r, -r * 2.1, 0); x.fill();
      x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.arc(r * .3, -r * .3, r * .28, 0, TAU); x.fill(); x.restore();
    }
    // susto: tres rayas que saltan de la cabeza
    if (b.susto > 0) this.rayas(X, Y, -PI / 2, w * .5 + .07 * S, .11 * S * rebota((.5 - b.susto) / .16), C.susto, .026);
  }

  rayas(px, py, dir, r, l, color, g) {
    const { x, S } = this; x.strokeStyle = color; x.lineCap = 'round'; x.lineWidth = max(2, g * S); x.beginPath();
    for (const o of [-.62, 0, .62]) { const c = cos(dir + o), s = sin(dir + o), k = o ? .85 : 1.1; x.moveTo(px + c * r, py + s * r); x.lineTo(px + c * (r + l * k), py + s * (r + l * k)); }
    x.stroke();
  }

  pintaMacrofago() {
    const { S, m, t, nuc } = this, alza = .42 * S * m.z;
    m.y -= alza; nuc.y -= alza;                             // en el aire: todo el muñeco sube y queda la sombra
    const g = this.campo(this.bolas()), fuera = this.contorno(g);
    if (!fuera.length) { m.y += alza; nuc.y += alza; return; }
    this.coloca(this.lm, g.x0 + (g.nx - 1) * this.h / 2, g.y0 + (g.ny - 1) * this.h / 2);
    const x = this.x, piel = this.traza(fuera), ux = cos(m.a), uy = sin(m.a), e = this.estira, P = lim(m.plan, 0, 1);
    x.lineJoin = x.lineCap = 'round';
    if (m.z > 0) { x.fillStyle = 'rgba(92,52,140,.16)'; x.beginPath(); x.ellipse(m.x, m.y + alza + .1 * S, .46 * S * (1 - .35 * m.z), .2 * S * (1 - .35 * m.z), 0, 0, TAU); x.fill(); }

    // cuerpo plano: sombra entera y encima el color, corrido hacia la luz
    x.fillStyle = C.sombra; x.fill(piel);
    x.save(); x.clip(piel);
    x.save(); x.translate(-.045 * S, -.055 * S); x.fillStyle = C.cuerpo; x.fill(piel); x.restore();
    const interior = this.contorno(g, .1 * S);
    if (interior.length) { x.save(); x.translate(-.02 * S, -.025 * S); x.globalAlpha = .6; x.fillStyle = C.luz; x.fill(this.traza(interior)); x.restore(); }
    const an = e ** -.72, ab = 1 + .55 * P, onda = 1 + .12 * m.temblor * sin(t * 21);
    const enCuerpo = (r, a, k = .3) => { const f = cos(a) * r * k * e * ab * onda, l = sin(a) * r * k * an * ab / onda; return [m.x + (ux * f - uy * l) * S, m.y + (uy * f + ux * l) * S]; };
    const burbuja = (px, py, r) => { x.fillStyle = C.burbuja; x.strokeStyle = '#A77BDD'; x.lineWidth = max(1.2, .013 * S); x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); x.stroke(); x.fillStyle = '#fff'; };
    // lo que se comió el otro día
    { const [px, py] = enCuerpo(.95, 2.7 + .15 * sin(t * .6)), r = .085 * S, a = t * .7; burbuja(px, py, r);
      const c = cos(a) * .026 * S, s = sin(a) * .026 * S; for (const [col, g2] of [[C.bBorde, .062], [C.bCuerpo, .036]]) { x.strokeStyle = col; x.lineWidth = g2 * S; x.beginPath(); x.moveTo(px - c, py - s); x.lineTo(px + c, py + s); x.stroke(); } }
    for (const v of this.vacuolas) { const [px, py] = enCuerpo(v.r, v.a); burbuja(px, py, v.t * S); }
    for (const v of this.vesiculas) {                       // el trago de nada que se llevó
      const k = suave((v.t - .3) / 1), [hx, hy] = enCuerpo(.75, .55), r = v.r * S * rebota(v.t / .25) * (1 - suave((v.t - 4) / .9)); if (r > .5) burbuja(mez(v.x, hx, k), mez(v.y, hy, k), r);
    }
    x.fillStyle = C.grano;
    this.granos.forEach((q, i) => {
      let [px, py] = enCuerpo(q.r, q.a, .33);
      const br = this.brazos[i % 4 === 0 ? 0 : i % 4 === 1 ? 1 : 9];
      if (br) { const pz = (this.ataque || this.gesto).brazos[0], u = lim(.2 + .16 * (i % 5) + .08 * sin(t * 3 + i), 0, .9), [cx, cy] = br(u), w = lim(pz.e * 1.3 - .3, 0, 1); px = mez(px, cx, w); py = mez(py, cy, w); }
      x.beginPath(); x.arc(px, py, q.t * S, 0, TAU); x.fill();
    });
    this.pintaNucleo();
    x.restore();

    x.strokeStyle = C.borde; x.lineWidth = max(3, .037 * S); x.stroke(piel);
    // brillo: el tramo del borde que mira a la luz, y un puntito detrás
    let may = fuera[0]; for (const v of fuera) if (v.length > may.length) may = v;
    const N = may.length, V = may.map((p, i) => { const a = may[(i + N - 2) % N], c = may[(i + 2) % N], tx = c[0] - a[0], ty = c[1] - a[1], tl = hypot(tx, ty) || 1; return [ty / tl, -tx / tl, p]; });
    const da = V.map(([vx, vy, p]) => -vx * .55 - vy * .83 > .7 && hypot(p[0] - m.x, p[1] - m.y) < .7 * S);
    let mejor = [0, 0];
    for (let i = 0; i < N; i++) if (da[i] && !da[(i + N - 1) % N]) { let l = 0; while (l < N && da[(i + l) % N]) l++; if (l > mejor[1]) mejor = [i, l]; }
    if (mejor[1] > 6) {
      const q = V.concat(V).slice(mejor[0] + 1, mejor[0] + mejor[1] - 1).map(([vx, vy, p]) => [p[0] - vx * .075 * S, p[1] - vy * .075 * S]), f = max(3, floor(q.length * .72));
      x.globalAlpha = .95 * suave((mejor[1] - 6) / 6); x.strokeStyle = '#fff'; x.lineWidth = max(2.4, .036 * S); x.beginPath(); x.moveTo(q[0][0], q[0][1]);
      for (let i = 1; i < f - 1; i++) x.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
      x.stroke(); if (q.length > f + 2) { x.fillStyle = '#fff'; x.beginPath(); x.arc(...q[q.length - 1], .018 * S, 0, TAU); x.fill(); } x.globalAlpha = 1;
    }
    if (m.mareo > 0) this.pintaMareo();
    if (t - (m.alerta ?? -9) < .5) this.rayas(m.x, m.y, -PI / 2, .56 * S, .16 * S * rebota((t - m.alerta) / .14), C.susto, .034);
    m.y += alza; nuc.y += alza;
  }

  /* Tres estrellitas dando vueltas: se ha quedado viendo las estrellas. */
  pintaMareo() {
    const { S, m, t } = this, k = suave(m.mareo / .2), cy = m.y - (.5 - .12 * m.plan) * S;
    for (let i = 0; i < 3; i++) {
      const w = t * 6.5 + i * TAU / 3, px = m.x + cos(w) * .33 * S, py = cy + sin(w) * .1 * S;
      this.estrella(px, py, (.052 + .016 * sin(w)) * S * k, 5, .5, w * .6, C.chispa, C.chispaBorde, .013);
    }
  }

  estrella(px, py, r, n, dentro, giro_, relleno, borde, g) {
    const { x, S } = this; if (r < .6) return;
    x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = giro_ + i * PI / n - PI / 2, q = i % 2 ? r * dentro : r; x.lineTo(px + cos(a) * q, py + sin(a) * q); } x.closePath();
    x.lineJoin = 'round'; x.fillStyle = relleno; x.strokeStyle = borde; x.lineWidth = max(1.4, g * S); x.fill(); x.stroke();
  }

  /* Arriñonado, con la escotadura hacia delante; va suelto y se bambolea. */
  pintaNucleo() {
    const { x, S, nuc, m, t } = this, d = giro(m.a - nuc.a), k = .2 * S, P = lim(m.plan, 0, 1), e = (this.estira - 1) * .6;
    x.save(); x.translate(nuc.x, nuc.y); x.rotate(nuc.a + .14 * sin(t * 1.3) + .2 * m.temblor * sin(t * 23)); x.scale(k * (1 + e + .15 * P), k * (1 - e * .7 + .15 * P));
    const c = lim(d, -.6, .6) * .35, a = 1 + .05 * sin(t * 2);
    const p = new Path2D();
    p.moveTo(.18, -1.12 * a); p.bezierCurveTo(.72, -1.2 + c, .86, -.6 + c, .5, -.42); p.bezierCurveTo(.12, -.24, .1, .2, .46, .42); p.bezierCurveTo(.84, .64 + c, .66, 1.22 + c, .12, 1.1 * a);
    p.bezierCurveTo(-.62, .98, -.94, .48, -.92, -.04); p.bezierCurveTo(-.9, -.6, -.5, -1.04, .18, -1.12 * a); p.closePath();
    x.fillStyle = C.nucleoSombra; x.fill(p);
    x.save(); x.clip(p); const w = -nuc.a; x.translate((cos(w) * -.16 - sin(w) * -.2), (sin(w) * -.16 + cos(w) * -.2)); x.fillStyle = C.nucleo; x.fill(p); x.restore();
    x.fillStyle = C.nucleoBorde; x.globalAlpha = .55; x.beginPath(); x.ellipse(.16, .74, .16, .14, 0, 0, TAU); x.ellipse(-.5, .28, .1, .09, 0, 0, TAU); x.fill(); x.globalAlpha = 1;
    x.strokeStyle = C.nucleoBorde; x.lineWidth = max(2 / k, .12); x.stroke(p);
    x.restore();
    x.save(); x.translate(nuc.x, nuc.y); x.strokeStyle = 'rgba(255,255,255,.85)'; x.fillStyle = 'rgba(255,255,255,.85)'; x.lineCap = 'round'; x.lineWidth = max(1.8, .024 * S);
    x.beginPath(); x.arc(0, 0, k * .66, -2.75, -2.05); x.stroke(); x.beginPath(); x.arc(cos(-1.78) * k * .66, sin(-1.78) * k * .66, .012 * S, 0, TAU); x.fill(); x.restore();
  }

  pintaEfecto(e, u) {
    const { x, S } = this, r = e.r * S;
    x.lineCap = x.lineJoin = 'round';
    const bocanada = (px, py, q) => { if (q < .8) return; x.fillStyle = C.nube; x.strokeStyle = C.nubeBorde; x.lineWidth = max(1.6, .016 * S); x.beginPath(); x.arc(px, py, q, 0, TAU); x.stroke(); };
    const relleno = (px, py, q) => { if (q < .8) return; x.fillStyle = C.nube; x.beginPath(); x.arc(px, py, q, 0, TAU); x.fill(); };
    if (e.tipo === 'nube' || e.tipo === 'plof') {           // bocanadas: primero todos los bordes y luego los rellenos
      const n = e.tipo === 'plof' ? 11 : 6, P = [];
      for (let i = 0; i < n; i++) {
        const az = .5 + .5 * sin(e.sem + i * 7.3), g = e.tipo === 'plof' ? i / n * TAU + az * .3 : (e.a ?? 0) + (e.a === undefined ? i / n * TAU : (i / (n - 1) - .5) * 1.9);
        const l = (e.tipo === 'plof' ? mez(.5, .98, frena(u * 1.3)) : mez(.05, .42 + .2 * az, frena(u * 1.3)) * (e.r || 1)) * S, q = (e.tipo === 'plof' ? .1 + .05 * az : .075 + .06 * az) * r * rebota(u / .3) * (1 - suave((u - .4) / .6));
        P.push([e.x + cos(g) * l, e.y + sin(g) * l * (e.tipo === 'plof' ? .86 : 1) - .08 * S * u, q]);
      }
      P.forEach(q => bocanada(...q)); P.forEach(q => relleno(...q));
      if (e.tipo === 'plof') for (let i = 0; i < 9; i++) {  // salpicaduras
        const g = i / 9 * TAU + sin(e.sem + i * 3) * .3, l = (.55 + .75 * frena(u) * (.7 + .3 * sin(i * 5 + e.sem))) * S, q = (.03 + .018 * sin(i * 9)) * S * (1 - suave((u - .5) / .5));
        if (q > .6) { x.fillStyle = C.cuerpo; x.strokeStyle = C.borde; x.lineWidth = max(1.4, .014 * S); x.beginPath(); x.arc(e.x + cos(g) * l, e.y + sin(g) * l + .25 * S * u * u, q, 0, TAU); x.fill(); x.stroke(); }
      }
      return;
    }
    if (e.tipo === 'estrella') { const q = rebota(u / .3, 2.4) * (1 - suave((u - .55) / .45)); this.estrella(e.x, e.y, .3 * S * q, 9, .58, e.sem + u * .5, C.chispa, C.chispaBorde, .024); this.estrella(e.x, e.y, .15 * S * q, 9, .6, e.sem + u * .5, '#FFF3CF', 'rgba(0,0,0,0)', 0); }
    // rayas que salen del golpe
    const n = e.tipo === 'chasquido' ? 9 : 7, a0 = mez(.16, .5, frena(u)), l = .17 * (1 - suave((u - .25) / .75));
    if (l > .005) { x.strokeStyle = e.tipo === 'chasquido' ? C.borde : C.chispaBorde; x.lineWidth = max(2, .032 * S * (1 - .6 * u)); x.beginPath();
      for (let i = 0; i < n; i++) { const g = e.sem + i / n * TAU, k = i % 2 ? .75 : 1, c = cos(g), s = sin(g), p = a0 + (e.tipo === 'estrella' ? .14 : 0); x.moveTo(e.x + c * p * S, e.y + s * p * S); x.lineTo(e.x + c * (p + l * k) * S, e.y + s * (p + l * k) * S); } x.stroke(); }
  }

  /* ── Marcha ──────────────────────────────────────────────────────────── */

  /* No están siempre: vienen de visita. Entran por un lado, hacen uno o dos
     números y se van por el otro (cada cuánto, en turnos.ts). Entre visita y
     visita no se calcula ni se dibuja nada. */

  llega() {
    if (this.visita || !this.viva || !this.W) return false;
    this.entra = this.entra ? -this.entra : 1;              // una vez por cada lado
    this.mide(); this.nace(this.entra);
    this.visita = { t: 0, hechos: 0, numeros: this.azar() < .55 ? 1 : 2, sale: null };
    this.lb.e.style.visibility = this.lm.e.style.visibility = 'visible';
    this.sigue();
    return true;
  }

  cuidaVisita(dt) {
    const v = this.visita, { S, W, H, b, m } = this;
    v.t += dt;
    if (!v.sale) {
      if (this.ataque || this.esconde) return;
      if (v.hechos >= v.numeros && this.descanso < .7 || v.t > MAXIMA || v.prisa) {
        const s = b.x >= m.x ? 1 : -1;                      // hacia el lado contrario al macrófago
        v.sale = { x: s > 0 ? W + 2.2 * S : -2.2 * S, y: lim(b.y + this.entre(-.8, .8) * S, .5 * S, H - .5 * S) };
        this.meta = v.sale; b.rizo = b.voltea = b.luego = 0;
      }
      return;
    }
    const f = .85 * S, fuera = q => q.x < -f || q.x > W + f;
    if ((fuera(b) && fuera(m)) || v.t > MAXIMA + 16) this.termina();
  }

  termina() {
    this.visita = null;
    for (const l of [this.lb, this.lm, ...this.le]) l.e.style.visibility = 'hidden';
    this.alTerminar();
  }

  paso(ahora) {
    this.raf = 0;
    if (!this.visita || !this.viva || this.pausada) return;
    const dt = min((ahora - (this.antes ?? ahora)) / 1000, .05);
    this.antes = ahora;
    this.mueve(dt);
    if (!this.visita) return;
    this.pinta();
    this.raf = requestAnimationFrame(this.paso);
  }
  sigue() { if (!this.raf && this.visita && this.viva && !this.pausada) { this.antes = undefined; this.raf = requestAnimationFrame(this.paso); } }

  empieza() { if (this.viva) return; this.viva = true; this.lienzo.style.opacity = '1'; }
  pausa(si) { this.pausada = si; this.sigue(); }
  /** Alguien está escribiendo: si están, acaban lo que hacen y se van. */
  apura() { if (this.visita) this.visita.prisa = true; }

  quita() { this.viva = false; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.lienzo.remove(); }
}
