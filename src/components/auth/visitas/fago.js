/* ════════════════════════════════════════════════════════════════════════
   Las visitas del fago al acceso. Mide lo que una letra del logo; llega
   nadando, intenta inocularlo, fracasa y se va como un pulpo. Hay cinco
   escenas (fagoEscenas.js) y cada vez toca una distinta: no se repiten hasta
   haberlas visto todas.

     const v = new Visita({ lottie, logo, letras, costura, tarjeta, alAcabar })
     await v.prepara()      decide cuál toca y la baja
     await v.empieza()      true si ha llegado a salir
     v.apura()              la termina deprisa (alguien se ha puesto a escribir)
     v.quita()              la corta (se ha enviado el formulario)

   Todo va en em del logo, así que sale igual en el móvil que en una pantalla
   grande. El Lottie de cada escena solo mueve el cuerpo; el recorrido y lo que
   le pasa al logo están en fagoEscenas.js. Todo cuelga de la caja del logo:
   flota con él y, como la tarjeta va por encima, el fago sale de detrás de
   ella y nunca la tapa.

   Los Lottie se generan por código, no se editan a mano: en LAB/mascota,
   `python visitas_web.py "<web>/public/lottie/visitas"`. El original de este
   fichero es LAB/mascota/visita-motor.js. Los tipos, en fago.d.ts.
═══════════════════════════════════════════════════════════════════════════ */
import { escenas } from './fagoEscenas'

const RUTA = '/lottie/visitas/'

export class Visita {
  static MEMORIA = 'mirdaily.visitas';

  constructor({ lottie, logo, letras, costura, tarjeta, alAcabar }) {
    Object.assign(this, { lottie, logo, letras: [...letras], costura, tarjeta, alAcabar, estado: 'fuera', prisa: 1, datos: {} });
    this.nombres = Object.keys(escenas);
    this.caja = logo.parentElement;
  }

  static quieto() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }

  /** Baraja las escenas y las va gastando; al acabarse, vuelve a barajar sin que
      la primera sea la última que se vio. Se acuerda entre visitas a la web. */
  sorteo() {
    let m = {};
    try { m = JSON.parse(localStorage.getItem(Visita.MEMORIA)) ?? {}; } catch { /* sin memoria: al azar */ }
    let quedan = (m.quedan ?? []).filter(n => this.nombres.includes(n));
    if (!quedan.length) {
      quedan = [...this.nombres];
      for (let i = quedan.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [quedan[i], quedan[j]] = [quedan[j], quedan[i]]; }
      if (quedan.length > 1 && quedan[0] === m.ultima) quedan.push(quedan.shift());
    }
    return { toca: quedan[0], gasta: () => { try { localStorage.setItem(Visita.MEMORIA, JSON.stringify({ ultima: quedan[0], quedan: quedan.slice(1) })); } catch { /* da igual */ } } };
  }

  carga(n) {
    this.datos[n] ??= fetch(`${RUTA}visita-${n}.json`).then(r => { if (!r.ok) throw new Error(n); return r.json(); });
    this.datos[n].catch(() => { delete this.datos[n]; });
    return this.datos[n];
  }

  /** Decide cuál toca y la va bajando. Llamarla cuando la página esté tranquila. */
  prepara() { this.turno ??= this.sorteo(); return this.carga(this.turno.toca); }

  async empieza(nombre) {
    if (this.estado !== 'fuera' || Visita.quieto()) return false;
    this.estado = 'viene';
    const turno = nombre ? null : this.turno ?? this.sorteo();
    this.turno = undefined;
    this.nombre = nombre ?? turno.toca;
    if (!escenas[this.nombre]) { this.estado = 'fuera'; return false; }
    let d;
    try { d = await this.carga(this.nombre); } catch { this.estado = 'fuera'; return false; }
    if (this.estado !== 'viene') return false;
    turno?.gasta();                                              // solo cuenta como vista si llega a salir
    this.abre(d);
    this.estado = 'dentro';
    this.tic = ahora => {
      if (this.estado !== 'dentro') return;
      const dt = Math.min(ahora - (this.antes ?? ahora), 60);
      this.antes = ahora;
      this.f += dt / 1000 * this.prisa;
      if (this.f >= this.m.fin) return this.quita(true);
      this.pinta(this.f);
      this.reloj = requestAnimationFrame(this.tic);
    };
    this.reloj = requestAnimationFrame(this.tic);
    return true;
  }

  abre(d) {
    Object.assign(this, { d, m: d.mir, f: 0, antes: undefined, hechos: new Set(), prisa: 1, tablas: [], deshaz: [] });
    const c = this.capa = document.createElement('div');
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:1';
    c.innerHTML = '<div style="position:absolute;left:0;top:0"></div><div style="position:absolute;left:0;top:0"></div>';
    this.caja.append(c);
    [this.agua, this.cuerpo] = c.children;
    this.anima = this.lottie.loadAnimation({ container: this.cuerpo, renderer: 'svg', loop: false, autoplay: false, animationData: structuredClone(d) });
    this.mide();
    this.escena = escenas[this.nombre](this);
  }

  /** Mide el logo, la ventana y la tarjeta. Todo se refiere al centro del logo. */
  mide() {
    const { m } = this, r = this.logo.getBoundingClientRect(), t = this.tarjeta.getBoundingClientRect(), e = getComputedStyle(this.letras[0]);
    const em = this.em = parseFloat(getComputedStyle(this.logo).fontSize), s = this.s = m.escala * em;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, w = this.w = this.logo.offsetWidth, ancho = document.documentElement.clientWidth;
    this.h = this.logo.offsetHeight;
    this.cima = -cy;                                              // borde de arriba de la ventana
    this.techo = -cy + .62 * em;                                  // lo más alto que se ve entero
    this.der = { logo: w / 2, sitio: ancho - cx - w / 2, tarjeta: t.right - cx };
    this.izq = { logo: -w / 2, sitio: cx - w / 2, tarjeta: t.left - cx };
    this.alto = t.top - cy;                                       // borde de arriba de la tarjeta
    this.cuerpo.style.width = `${this.d.w * s}px`;
    this.cuerpo.style.height = `${this.d.h * s}px`;
    this.cuerpo.style.transformOrigin = `${m.pivote[0] * s}px ${m.pivote[1] * s}px`;
    this.lapiz ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    this.lapiz.font = `${e.fontWeight} ${em}px ${e.fontFamily}`;
    const a = this.lapiz.measureText('a');
    this.sube = (em - a.fontBoundingBoxAscent - a.fontBoundingBoxDescent) / 2 + a.fontBoundingBoxAscent;   // del borde de la caja al renglón
    this.sitios = this.letras.map(l => { const c = l.getBoundingClientRect(); return { x: c.left + c.width / 2 - cx, izq: c.left - cx, der: c.right - cx, renglon: c.top + this.sube - cy, alto: this.lapiz.measureText(l.textContent).actualBoundingBoxAscent }; });
  }

  /* ── Herramientas para las escenas ───────────────────────────────────── */

  static suave(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }

  /** Valor de una tabla del Lottie en ese segundo. */
  en(tabla, seg) { const i = Math.max(0, Math.min(seg * this.m.fps, tabla.length - 1)), a = Math.floor(i), b = Math.min(a + 1, tabla.length - 1); return tabla[a] + (tabla[b] - tabla[a]) * (i - a); }

  /** Punto y rumbo (la cabeza por delante) de una curva de tres puntos. */
  curva(a, b, c, v) {
    return {
      x: (1 - v) ** 2 * a.x + 2 * (1 - v) * v * b.x + v * v * c.x, y: (1 - v) ** 2 * a.y + 2 * (1 - v) * v * b.y + v * v * c.y,
      rot: Math.atan2((1 - v) * (b.x - a.x) + v * (c.x - b.x), -((1 - v) * (b.y - a.y) + v * (c.y - b.y))) * 180 / Math.PI,
    };
  }

  /** Nada por la curva hasta `llega` y se endereza para caer de patas en `posa`. */
  llegada(p, destino) {
    const { m } = this;
    return seg => {
      if (seg < m.llega) return this.curva(p.ini, p.ci, p.cerca, this.en(m.entra, seg));
      const v = (seg - m.llega) / (m.posa - m.llega), a = this.curva(p.ini, p.ci, p.cerca, 1), b = destino(m.posa), e = Visita.suave(v);
      return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * v * v, rot: a.rot + ((b.rot ?? 0) - a.rot) * Visita.suave(v * 1.2) };
    };
  }

  /** Flota en el sitio, meciéndose. */
  flota(p, desde, vueltas = 0, mece = 7) {
    return seg => ({ x: p.x, y: p.y + .09 * this.em * Math.sin(2 * Math.PI * (seg - desde) / 1.7), rot: vueltas * 360 + mece * Math.sin(2 * Math.PI * (seg - desde) / 2.3) });
  }

  /** Sale despedido dando vueltas desde donde estaba hasta donde flota. */
  despedido(origen, flota, t0, t1, tope) {
    return seg => {
      const v = (seg - t0) / (t1 - t0), a = origen(t0), b = flota(t1);
      return {
        x: a.x + (b.x - a.x) * (1 - (1 - v) ** 2.2), y: a.y + (b.y - a.y) * Visita.suave(v) - Math.min(tope, a.y - this.cima + .1 * this.em) * Math.sin(Math.PI * Math.min(v * 1.35, 1)),
        rot: a.rot + (b.rot - a.rot) * (1 - (1 - v) ** 3),
      };
    };
  }

  /** Se va nadando: del sitio donde flota, por la curva, hasta fuera. */
  huida(flota, cs, fin, borracho = 0) {
    const { m } = this, rumbos = [];                              // el rumbo, seguido: sin saltar de 180 a -180
    for (let i = 0, antes = 0, a = flota(m.huye); i <= 60; i++) { let g = this.curva(a, cs, fin, i / 60).rot; g += 360 * Math.round((antes - g) / 360); rumbos.push(g); antes = g; }
    return seg => {
      const a = flota(seg), v = this.en(m.sale, seg), c = this.curva({ x: a.x, y: a.y }, cs, fin, v), base = Math.round(a.rot / 360) * 360;
      const z = v * 60, i = Math.min(Math.floor(z), 59); c.rot = rumbos[i] + (rumbos[i + 1] - rumbos[i]) * (z - i);
      if (borracho) { const o = Math.sin(2 * Math.PI * 1.05 * (seg - m.huye)) * Visita.suave((seg - m.huye) / .5), g = c.rot * Math.PI / 180; c.x += Math.cos(g) * o * borracho; c.y += Math.sin(g) * o * borracho; c.rot += 26 * Math.cos(2 * Math.PI * 1.05 * (seg - m.huye)); }
      c.rot = a.rot + (c.rot - (a.rot - base)) * Visita.suave((seg - m.huye) / .4);
      return c;
    };
  }

  /** Encadena tramos: [[hasta, donde], …]. */
  tramos(...lista) { return seg => (lista.find(([hasta]) => seg < hasta) ?? lista.at(-1))[1](seg); }

  /** Lo que le pasa a un elemento, contado por fotograma. Va como una animación
      en pausa para mandar sobre las animaciones CSS de entrada del logo. */
  mueve(el, haz, prop = 'transform') {
    const n = this.m.fps * this.m.fin, q = [];
    for (let i = 0; i < n; i += 2) q.push({ offset: i / n, [prop]: haz(i / this.m.fps) });
    q.push({ offset: 1, [prop]: haz(this.m.fin) });
    const a = el.animate(q, { duration: this.m.fin * 1000 });
    a.pause();
    this.tablas.push(a);
  }

  /** Estilo en línea que se quita solo al acabar. */
  viste(el, estilos) { for (const k in estilos) { const antes = el.style[k]; el.style[k] = estilos[k]; this.deshaz.push(() => { el.style[k] = antes; }); } }

  apoya(l) { this.viste(l, { transformOrigin: `50% ${(this.sube / this.em * 100).toFixed(1)}%` }); }   // que se deforme desde el renglón

  /** Las letras de al lado se apartan del golpe. */
  aparta(i, grados) {
    for (const [d, lado] of [[-2, -.4], [-1, -1], [1, 1], [2, .4]]) {
      this.letras[i + d]?.animate([{ transform: 'none' }, { transform: `translate(${lado * Math.abs(grados) * .004}em,0) rotate(${lado * grados}deg)`, offset: .3 }, { transform: 'none' }],
        { duration: 380, easing: 'cubic-bezier(.3,.7,.4,1)' });
    }
  }

  ola(alReves = false) {
    const n = this.letras.length;
    this.letras.forEach((l, i) => l.animate(
      [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-26%) scale(1.06)', offset: .4 }, { transform: 'translateY(0) scale(1)' }],
      { duration: 440, delay: (alReves ? n - 1 - i : i) * 38, easing: 'cubic-bezier(.3,.7,.4,1)' }));
  }

  gota(estilo, pasos, opciones) {
    const b = document.createElement('i');
    b.style.cssText = 'position:absolute;border-radius:50%;' + estilo;
    this.agua.append(b);
    b.animate(pasos, { fill: 'both', ...opciones }).onfinish = () => b.remove();
  }

  /** Las burbujas se quedan donde él estaba, detrás de las patas. */
  burbujas({ x, y, rot }, cuantas = 3) {
    const g = rot * Math.PI / 180, { em, s } = this;
    for (let i = 0; i < cuantas; i++) {
      const l = (330 + 110 * i) * s, dx = (Math.random() - .5) * .22 * em, r = (.045 + Math.random() * .05) * em;
      const px = x - Math.sin(g) * l + Math.cos(g) * dx, py = y + Math.cos(g) * l + Math.sin(g) * dx;
      this.gota(`left:${px - r}px;top:${py - r}px;width:${2 * r}px;height:${2 * r}px;border:1px solid rgba(209,141,128,.9);background:rgba(255,255,255,.6)`,
        [{ transform: 'scale(.3)', opacity: 0 }, { transform: `translateY(${-.05 * em}px) scale(1)`, opacity: 1, offset: .25 }, { transform: `translateY(${-(.4 + .3 * Math.random()) * em}px) scale(1.15)`, opacity: 0 }],
        { duration: 800 + 300 * Math.random(), delay: 60 + 45 * i, easing: 'ease-out' });
    }
  }

  tinta({ x, y }) {
    const { em, s } = this, tonos = ['#c987bd', '#b48fd0', '#e39aa6', '#a98bc9'];
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (.1 + .8 * (i / 8)), l = (.16 + .3 * Math.random()) * em, r = (.09 + .1 * Math.random()) * em, py = y + 260 * s;
      this.gota(`left:${x - r}px;top:${py - r}px;width:${2 * r}px;height:${2 * r}px;background:${tonos[i % 4]}`,
        [{ transform: 'scale(.15)', opacity: 0 }, { transform: `translate(${Math.cos(a) * l * .8}px,${Math.sin(a) * l * .8}px) scale(1)`, opacity: .62, offset: .22 },
          { transform: `translate(${Math.cos(a) * l * 1.5}px,${Math.sin(a) * l * 1.35}px) scale(1.7)`, opacity: 0 }],
        { duration: 1300 + 500 * Math.random(), easing: 'cubic-bezier(.15,.7,.4,1)' });
    }
  }

  /* ── Cada fotograma ──────────────────────────────────────────────────── */

  pinta(seg) {
    const { m, s } = this, p = this.escena.donde(seg);
    this.anima.goToAndStop(seg * m.fps, true);
    this.tablas.forEach(a => { a.currentTime = seg * 1000; });
    this.cuerpo.style.transform = `translate(${p.x - m.pivote[0] * s}px,${p.y - m.pivote[1] * s}px) rotate(${p.rot}deg)${p.sx ? ` scale(${p.sx},${p.sy})` : ''}`;
    this.escena.cada?.(seg, p);
    const vez = (id, cuando, haz) => { if (seg >= cuando && !this.hechos.has(id)) { this.hechos.add(id); if (seg - cuando < .3) haz(p); } };
    m.empujes.forEach((e, i) => vez('e' + i, e, q => this.burbujas(q)));
    this.escena.hitos.forEach(([cuando, haz], i) => vez('h' + i, cuando, haz));
  }

  apura() { if (this.estado === 'viene') this.quita(); else this.prisa = 2.2; }

  quita(entera) {
    const dentro = this.estado === 'dentro';
    this.estado = 'fuera';
    cancelAnimationFrame(this.reloj);
    if (!dentro) return;
    this.tablas.forEach(a => a.cancel());
    this.deshaz.reverse().forEach(f => f());
    const { capa, anima } = this;
    const fuera = () => { anima.destroy(); capa.remove(); };
    if (entera) setTimeout(fuera, 900);                          // que terminen las burbujas
    else capa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).onfinish = fuera;
    this.alAcabar?.(!!entera);
  }
}
