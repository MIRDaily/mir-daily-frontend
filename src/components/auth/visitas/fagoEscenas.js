/* Las cinco escenas del fago: por dónde va y qué le pasa al logo en cada una. Su cuerpo y sus tiempos salen de
   LAB/mascota/visitas_login.py (public/lottie/visitas).

   Añadir una: su función en visitas_login.py y aquí otra con el mismo nombre que devuelva
   { donde(seg) → {x, y, rot}, hitos: [[segundo, qué pasa]], cada? }. Entra sola en el sorteo. Las medidas van en px
   desde el centro del logo; `em` es el tamaño de la letra. Letras: 0 M · 1 i · 2 r · 3 D · 4 a · 5 i · 6 l · 7 y */

const suave = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

export const escenas = {};

/** Entrada desde detrás de una esquina de la tarjeta hasta encima de un punto. */
const desdeLaEsquina = (v, lado, x, y) => {
  const { em } = v, b = v[lado].tarjeta, d = lado === 'der' ? 1 : -1;
  return {
    ini: { x: b - d * 1.5 * em, y: v.alto + 1.3 * em }, ci: { x: b - d * .2 * em, y: Math.max(v.techo, y - 2.4 * em) },
    cerca: { x: x + d * 1.15 * em, y: Math.max(v.techo, y - 1.35 * em) },
  };
};

/* 1 · Pincha la «a»; no entra, y la letra lo lanza como una cama elástica. */
escenas.cama = v => {
  const { m, em, s } = v, a = v.sitios[4], l = v.letras[4];
  v.apoya(l);
  v.mueve(v.logo, t => `translateY(${(v.en(m.logo, t) * em).toFixed(2)}px)`);
  v.mueve(l, t => `scale(${v.en(m.sx, t).toFixed(3)},${v.en(m.sy, t).toFixed(3)})`);
  const subido = t => ({ x: a.x, y: a.renglon - a.alto * v.en(m.sy, t) + v.en(m.logo, t) * em - m.apice * s, rot: 0 });
  const f = { x: v.der.logo + Math.min(1.5 * em, v.der.sitio * .5), y: .12 * em }, flota = v.flota(f, m.flota, 1);
  return {
    donde: v.tramos([m.posa, v.llegada(desdeLaEsquina(v, 'der', a.x, a.renglon - a.alto), subido)], [m.lanza, subido],
      [m.flota, v.despedido(subido, flota, m.lanza, m.flota, 1.1 * em)], [m.huye, flota],
      [Infinity, v.huida(flota, { x: f.x + Math.min(1.1 * em, v.der.sitio * .3), y: f.y - 1.3 * em }, { x: f.x + Math.min(5 * em, Math.max(v.der.sitio * .62, 2.4 * em)), y: v.cima - 1.4 * em })]),
    hitos: [[m.posa, () => v.aparta(4, 5)], [m.pica, () => v.aparta(4, 8)], ...m.rapidos.map((r, i) => [r, () => v.aparta(4, i % 2 ? 4 : -4)]),
      [m.embiste, () => v.aparta(4, 16)], [m.huye, p => v.tinta(p)], [m.huye + .6, () => v.ola()]],
  };
};

/* 2 · Roba el punto de la «i», pero está pegado con chicle. */
escenas.punto = v => {
  const { m, em, s } = v, I = 1, i = v.sitios[I], l = v.letras[I];
  // en Lexend Bold el punto va de .637 a .801 em sobre el renglón y mide .19 de ancho
  const P = { x: i.x, y: i.renglon - .719 * em, r: .0825 * em }, corte = (v.sube - .585 * em) / em * 100;
  v.viste(l, { clipPath: `inset(${corte.toFixed(1)}% -20% -20% -20%)` });
  const bola = document.createElement('div'), e = getComputedStyle(l), hilo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  bola.textContent = 'i';
  bola.style.cssText = `position:absolute;left:0;top:0;white-space:pre;line-height:1;font:${e.fontWeight} ${em}px/1 ${e.fontFamily};color:${e.color};text-shadow:${e.textShadow};clip-path:inset(-20% -20% ${(100 - corte).toFixed(1)}% -20%);transform-origin:50% ${((v.sube - .719 * em) / em * 100).toFixed(1)}%`;
  hilo.style.cssText = 'position:absolute;left:0;top:0;overflow:visible';
  hilo.setAttribute('width', 1); hilo.setAttribute('height', 1);
  hilo.innerHTML = `<path fill="none" stroke="${e.color}" stroke-linecap="round"/>`;
  v.capa.prepend(hilo, bola);
  const raya = hilo.firstChild, medio = bola.offsetWidth / 2, tallo = { x: i.x, y: i.renglon - .53 * em };
  const pon = (x, y, rot = 0, sx = 1, sy = 1) => { bola.style.transform = `translate(${x - medio}px,${y - (v.sube - .719 * em)}px) rotate(${rot}deg) scale(${sx},${sy})`; };

  const casa = t => ({ x: P.x, y: P.y - (v.en(m.alza, t) - .06 * v.en(m.toque, t)) * em });
  const subido = t => { const c = casa(t); return { x: c.x, y: c.y - P.r - m.apice * s, rot: 0 }; };
  // con el punto en brazos manda él: el punto cuelga de sus patas
  const largo = 2.35 * em, brazo = m.apice * s + P.r;
  const arranca = subido(m.suelta), salta = { x: arranca.x - .1 * em, y: Math.max(v.techo, arranca.y - .3 * em), rot: 0 };
  const lejos = { x: P.x - largo - .3 * em, y: Math.max(v.techo + .35 * em, P.y - .5 * em) };
  const carga = t => {
    if (t < m.suelta + .3) { const k = 1 - (1 - (t - m.suelta) / .3) ** 2; return { x: arranca.x + (salta.x - arranca.x) * k, y: arranca.y + (salta.y - arranca.y) * k, rot: -8 * k }; }
    const c = v.curva(salta, { x: salta.x - .7 * em, y: salta.y - .1 * em }, lejos, v.en(m.lleva, t)), forcejea = t > m.tope ? Math.sin(2 * Math.PI * 4.6 * (t - m.tope)) : 0;
    const estira = t > m.tope ? .16 * em * suave((t - m.tope) / (m.resbala - m.tope)) : 0;
    return { x: c.x - estira + .035 * em * forcejea, y: c.y + .02 * em * forcejea, rot: -8 + (-62 + 8) * suave((t - m.suelta - .3) / .45) + 4 * forcejea };
  };
  const f = { x: v.izq.logo - Math.min(1.35 * em, v.izq.sitio * .5), y: .05 * em }, flota = v.flota(f, m.flota, -1);
  const colgado = p => { const g = p.rot * Math.PI / 180; return { x: p.x - Math.sin(g) * brazo, y: p.y + Math.cos(g) * brazo }; };
  const ultimo = colgado(carga(m.resbala));
  return {
    donde: v.tramos([m.posa, v.llegada(desdeLaEsquina(v, 'izq', P.x, P.y - P.r), subido)], [m.suelta, subido], [m.resbala, carga],
      [m.flota, v.despedido(carga, flota, m.resbala, m.flota, .5 * em)], [m.huye, flota],
      [Infinity, v.huida(flota, { x: f.x - Math.min(1.1 * em, v.izq.sitio * .3), y: f.y - 1.2 * em }, { x: f.x - Math.min(4.5 * em, Math.max(v.izq.sitio * .62, 2.4 * em)), y: v.cima - 1.4 * em })]),
    cada(t, p) {
      if (t > m.resbala + .48) {                                  // ya está en casa: vuelve a ser parte de la letra
        if (bola.style.display !== 'none') { bola.style.display = 'none'; l.style.clipPath = ''; raya.setAttribute('d', ''); }
        return;
      }
      let q, giro = 0, sx = 1;
      if (t < m.suelta) { q = casa(t); sx = 1 + .5 * v.en(m.toque, t); }
      else if (t < m.resbala) { q = colgado(p); giro = p.rot; }
      else {                                                      // vuelve a su sitio como una goma
        const u = t - m.resbala, k = Math.exp(-11 * u) * Math.cos(2 * Math.PI * 3 * u);
        q = { x: P.x + (ultimo.x - P.x) * k, y: P.y + (ultimo.y - P.y) * k }; giro = -62 * Math.exp(-6 * u) * Math.cos(2 * Math.PI * 2.4 * u);
      }
      pon(q.x, q.y, giro, sx, 1 / sx);
      const d = Math.hypot(q.x - tallo.x, q.y - tallo.y) / em, hay = d > .26 && (t > m.tira[0] - .2) ;
      raya.setAttribute('d', hay ? `M${tallo.x} ${tallo.y}Q${(tallo.x + q.x) / 2} ${(tallo.y + q.y) / 2 + .16 * em * Math.max(0, 1 - d / 1.6)} ${q.x} ${q.y}` : '');
      raya.setAttribute('stroke-width', em * Math.max(.035, .13 / (1 + 1.5 * d)));
    },
    hitos: [[m.posa, () => v.aparta(I, 4)], [m.pica, () => v.aparta(I, 7)], ...m.tira.map(r => [r, () => v.aparta(I, -5)]), [m.suelta, () => v.aparta(I, 10)],
      [m.resbala + .06, () => v.aparta(I, 13)], [m.resbala + .5, () => v.ola()]],
  };
};

/* 3 · Engancha el hilo y la costura se lo lleva de paseo alrededor del logo. */
escenas.costura = v => {
  const { m, em, s } = v, hilo = v.costura, u = v.w / 232, total = hilo.getTotalLength(), porEm = 1 / u * em;
  const x0 = (.95 * em) / u;                                      // dónde se posa, a la derecha del centro
  const sitio = c => {                                            // punto de la costura y hacia dónde mira «arriba»
    const d = (((x0 + c * porEm) % total) + total) % total, a = hilo.getPointAtLength(d), b = hilo.getPointAtLength((d + .6) % total);
    return { x: a.x * u - v.w / 2, y: a.y * v.h / 78 - v.h / 2, ang: Math.atan2(b.y - a.y, b.x - a.x) };
  };
  const subido = t => {
    const c = v.en(m.camino, t), p = sitio(c), g = p.ang;
    const rot = g * 180 / Math.PI + 360 * Math.round(c / 14.777 - g / (2 * Math.PI));   // que no dé un salto de 360
    return { x: p.x + Math.sin(g) * m.apice * s, y: p.y - Math.cos(g) * m.apice * s, rot };
  };
  v.mueve(hilo, t => `${(-v.en(m.cinta, t) * porEm).toFixed(2)}px`, 'strokeDashoffset');
  const f = { x: v.der.logo + Math.min(1.7 * em, v.der.sitio * .5), y: .1 * em }, fin = Math.round(subido(m.lanza).rot / 360) + 1, flota = v.flota(f, m.flota, fin, 13);
  return {
    donde: v.tramos([m.posa, v.llegada(desdeLaEsquina(v, 'der', subido(0).x, -v.h / 2), subido)], [m.lanza, subido],
      [m.flota, v.despedido(subido, flota, m.lanza, m.flota, .8 * em)], [m.huye, flota],
      [Infinity, v.huida(flota, { x: f.x + Math.min(2 * em, v.der.sitio * .3), y: f.y - .6 * em }, { x: f.x + Math.min(5.5 * em, Math.max(v.der.sitio * .62, 2.4 * em)), y: v.cima - 1.4 * em }, .2 * em)]),
    hitos: [[m.pierde + .25, () => v.ola()], [m.pierde + 1.1, () => v.ola()], [m.pierde + 1.75, () => v.ola()], [m.lanza + 1.1, () => v.ola(true)]],
  };
};

/* 4 · Se hace pasar por una letra entre la «r» y la «D», y lo estrujan. */
escenas.infiltrado = v => {
  const { m, em, s } = v, r = v.sitios[2], D = v.sitios[3], x = (r.der + D.izq) / 2, piso = r.renglon, HUECO = .26;
  v.letras.forEach((l, i) => {
    v.apoya(l);
    const lado = i < 3 ? -1 : 1, vecina = i === 2 || i === 3, orden = i < 3 ? i : i + 1;
    v.mueve(l, t => {
      const w = t - m.ola - orden * .07, salto = w > 0 && w < .4 ? .27 * 4 * (w / .4) * (1 - w / .4) : 0;       // la ola, en la que él no sabe entrar
      const tira = t > m.aprieta && t < m.escapa ? .012 * Math.sin(2 * Math.PI * 15 * t + i) : 0;
      return `translate(${(lado * HUECO * v.en(m.hueco, t) + tira).toFixed(4)}em,${(-salto).toFixed(4)}em) rotate(${vecina ? (-lado * 11 * v.en(m.ladea, t)).toFixed(2) : 0}deg)`;
    });
  });
  const plantado = t => {
    const e = v.en(m.estruja, t), sx = 1 - .5 * e, sy = 1 + .3 * e;
    return { x, y: piso - m.apice * s * sy - v.en(m.brinco, t) * em, rot: 0, sx, sy };
  };
  const p0 = { ini: { x, y: v.alto + 1.4 * em }, ci: { x: x - .5 * em, y: piso + .7 * em }, cerca: { x, y: piso - m.apice * s - .28 * em } };
  const f = { x: v.der.logo + Math.min(1.5 * em, v.der.sitio * .5), y: -.1 * em }, flota = v.flota(f, m.flota, 1);
  const escapa = v.despedido(plantado, flota, m.escapa, m.flota, 2.3 * em), esquina = v.der.tarjeta;
  return {
    donde: v.tramos([m.posa, v.llegada(p0, plantado)], [m.escapa, plantado],
      [m.flota, t => { const q = escapa(t), e = v.en(m.estruja, t); return { ...q, sx: 1 - .5 * e, sy: 1 + .3 * e }; }], [m.huye, flota],
      [Infinity, v.huida(flota, { x: f.x + .9 * em, y: v.alto - .2 * em }, { x: Math.min(esquina - 1.2 * em, f.x + .2 * em), y: v.alto + 2.6 * em })]),
    hitos: [[m.escapa, p => { v.burbujas(p, 6); }], [m.escapa + .7, () => v.ola()]],
  };
};

/* 5 · Por fin entra… en la «D», que se hincha y se desinfla soplándole. */
escenas.globo = v => {
  const { m, em, s } = v, D = v.sitios[3], ancho = D.der - D.izq;
  v.letras.forEach((q, i) => {
    v.apoya(q);
    if (i === 3) v.mueve(q, t => { const k = v.en(m.infla, t); return `scale(${(1 + k * 1.05).toFixed(3)},${(1 + k * .95).toFixed(3)})`; });
    else { const lado = i < 3 ? -1 : 1; v.mueve(q, t => `translate(${(lado * ancho / 2 * 1.05 * Math.max(v.en(m.infla, t), -.1)).toFixed(2)}px,0) rotate(${(lado * 5 * Math.max(v.en(m.infla, t), 0) * (Math.abs(i - 3) === 1 ? 1 : .4)).toFixed(2)}deg)`); }
  });
  const subido = t => ({ x: D.x, y: D.renglon - D.alto * (1 + .95 * v.en(m.infla, t)) - m.apice * s, rot: 0 });
  const f = { x: v.der.logo + Math.min(1.6 * em, v.der.sitio * .5), y: .05 * em }, flota = v.flota(f, m.flota, 3);
  const R = Math.min(.8 * em, (0 - v.techo) * .42);
  const globo = t => {                                            // como un globo que se suelta: rizos sin rumbo
    const u = (t - m.sopla) / (m.flota - m.sopla), a = subido(m.sopla), b = flota(m.flota), e = 1 - (1 - u) ** 1.35, mengua = (1 - u) ** .6;
    const th = 2 * Math.PI * 3 * (1 - (1 - u) ** 1.5), sube = Math.sin(Math.PI * Math.min(1, u * 1.3));
    const c = q => ({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q });
    const k = c(e);
    return { x: k.x + R * 1.25 * mengua * Math.sin(th) * Math.min(1, u * 6), y: Math.max(v.techo - .3 * em, k.y - R * (1 - Math.cos(th)) * mengua * Math.min(1, u * 6) - .25 * em * sube), rot: a.rot + (b.rot - a.rot) * (1 - (1 - u) ** 1.7) };
  };
  return {
    donde: v.tramos([m.posa, v.llegada(desdeLaEsquina(v, 'izq', D.x, D.renglon - D.alto), subido)], [m.sopla, subido], [m.flota, globo], [m.huye, flota],
      [Infinity, v.huida(flota, { x: f.x + Math.min(1.6 * em, v.der.sitio * .3), y: f.y - .9 * em }, { x: f.x + Math.min(6 * em, Math.max(v.der.sitio * .62, 2.4 * em)), y: v.cima - 1.4 * em })]),
    hitos: [[m.posa, () => v.aparta(3, 4)], ...[0, .14, .28, .44, .62, .82, 1.05, 1.3, 1.6].map(d => [m.sopla + d, p => v.burbujas(p, 2)]), [m.flota + .15, () => v.ola()]],
  };
};
