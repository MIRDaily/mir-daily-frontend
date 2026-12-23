/* El motor de «Una vuelta completa»: carga los órganos (Lottie) al acercarse, calcula el vaso con la posición de cada
   uno, mueve los hematíes y lleva las tres escenas que responden (el monitor, los repasos y las dudas).
   Prototipo original: LAB/landing/landing-variante-2.js. */
import type { AnimationItem, LottiePlayer } from 'lottie-web'

const RUTA = '/lottie/landing-vuelta/'
const REGISTRO = '/auth?modo=registro'
/** Fotograma que se enseña con «reducir movimiento». */
const QUIETO: Record<string, number> = {
  corazon: 16, ribosoma: 40, glomerulo: 90, pulmones: 200, sinapsis: 72, electro: 60,
  'mini-examen': 255, 'mini-mapa': 200, 'mini-trazado': 100, 'mini-reflejo': 58, 'mini-atlas': 0,
}

type Marca = { cm: string; tm: number; dr: number }
type Dibujo = { op: number; markers: Marca[] }
type Punto = [number, number, number] // x, y, ancho del vaso
type Caja = { x: number; y: number; w: number; h: number; b: number }

const datos = new Map<string, Promise<Dibujo>>()
function baja(nombre: string): Promise<Dibujo> {
  let p = datos.get(nombre)
  if (!p) {
    p = fetch(`${RUTA}${nombre}.json`).then((r) => {
      if (!r.ok) throw new Error(`No se ha podido cargar ${nombre}`)
      return r.json() as Promise<Dibujo>
    })
    p.catch(() => datos.delete(nombre))
    datos.set(nombre, p)
  }
  return p
}

/** Un órgano: se baja cuando falta poco para verlo y solo se mueve si está en pantalla. */
class Organo {
  a: AnimationItem | null = null
  dentro = false
  constructor(readonly caja: HTMLElement, readonly nombre: string, readonly solo = false) {}
}

/** Curva suave por los puntos, muestreada cada `paso` px. */
function alisa(p: Punto[], paso = 9): Punto[] {
  const s: Punto[] = []
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]
    const dl = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(2, Math.ceil(dl / 14))
    // Tangentes repartidas según la distancia: con puntos muy desiguales no hacen bucles.
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || dl, l3 = Math.hypot(d[0] - c[0], d[1] - c[1]) || dl
    const m1 = [((c[0] - a[0]) / (l1 + dl)) * dl, ((c[1] - a[1]) / (l1 + dl)) * dl]
    const m2 = [((d[0] - b[0]) / (dl + l3)) * dl, ((d[1] - b[1]) / (dl + l3)) * dl]
    for (let j = 0; j < n; j++) {
      const u = j / n, u2 = u * u, u3 = u2 * u
      const h = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, -2 * u3 + 3 * u2, u3 - u2]
      s.push([
        h[0] * b[0] + h[1] * m1[0] + h[2] * c[0] + h[3] * m2[0],
        h[0] * b[1] + h[1] * m1[1] + h[2] * c[1] + h[3] * m2[1],
        b[2] + (c[2] - b[2]) * (u2 * 3 - u3 * 2),
      ])
    }
  }
  s.push([...p[p.length - 1]] as Punto)
  const sal: Punto[] = [s[0]]
  let falta = paso
  for (let i = 1; i < s.length; i++) {
    let a = s[i - 1], l = Math.hypot(s[i][0] - a[0], s[i][1] - a[1])
    while (l >= falta) {
      const u = falta / l, b = s[i]
      a = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
      sal.push(a); l -= falta; falta = paso
    }
    falta -= l
  }
  return sal
}

/** Tira de ancho variable, paralela a la ruta: el borde, el cuerpo y el brillo del vaso son tres. */
function tira(q: Punto[], medio: number, des: number): string {
  const iz: string[] = [], de: string[] = []
  for (let i = 0; i < q.length; i++) {
    const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, [x, y, w] = q[i]
    iz.push(`${(x + nx * w * (des + medio)).toFixed(1)} ${(y + ny * w * (des + medio)).toFixed(1)}`)
    de.push(`${(x + nx * w * (des - medio)).toFixed(1)} ${(y + ny * w * (des - medio)).toFixed(1)}`)
  }
  return `M${iz.join('L')}L${de.reverse().join('L')}Z`
}

const HEMATIE =
  '<svg viewBox="0 0 40 28"><ellipse cx="20" cy="14" rx="19" ry="13" fill="currentColor"/><ellipse cx="20" cy="14.5" rx="8.5" ry="5" fill="#000" opacity=".25"/><path d="M8 9Q17 3 29 6" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/></svg>'
const SEPARACION = 104

/** Pone la landing en marcha. Devuelve cómo quitarla sin dejar rastro. */
export function arranca(raiz: HTMLElement): () => void {
  const $ = <T extends Element = HTMLElement>(s: string, d: ParentNode = raiz) => d.querySelector<T>(s) as T
  const $$ = <T extends Element = HTMLElement>(s: string, d: ParentNode = raiz) => [...d.querySelectorAll<T>(s)]
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const fin = new AbortController(), { signal } = fin
  const observadores: { disconnect: () => void }[] = []
  const temporizadores = new Set<number>()
  const espera = (f: () => void, ms: number) => { const id = window.setTimeout(() => { temporizadores.delete(id); f() }, ms); temporizadores.add(id); return id }
  const main = $('main')

  /* ═══ Órganos ═══════════════════════════════════════════════════════════ */
  const organos = new Map<Element, Organo>()
  let lottie: Promise<LottiePlayer> | null = null
  const listo = new Map<string, (o: Organo) => void>()
  async function monta(o: Organo) {
    try {
      lottie ??= import('lottie-web/build/player/lottie_light').then((m) => (m as { default: LottiePlayer }).default)
      const [l, d] = await Promise.all([lottie, baja(o.nombre)])
      if (signal.aborted || o.a) return
      o.a = l.loadAnimation({ container: o.caja, renderer: 'svg', loop: true, autoplay: false, animationData: structuredClone(d) })
      o.a.goToAndStop(quieto ? QUIETO[o.nombre] ?? 0 : 0, true)
      if (!quieto && !o.solo && o.dentro) o.a.play()
      listo.get(o.caja.id)?.(o)
    } catch { /* Sin el dibujo la página se lee igual. */ }
  }
  const cerca = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return
    cerca.unobserve(e.target)
    const o = organos.get(e.target)
    if (o) void monta(o)
  }), { rootMargin: '900px 0px' })
  const aLaVista = new IntersectionObserver((es) => es.forEach((e) => {
    const o = organos.get(e.target)
    if (!o) return
    o.dentro = e.isIntersecting
    if (quieto || o.solo || !o.a) return
    if (o.dentro) o.a.play()
    else o.a.pause()
  }), { rootMargin: '80px 0px' })
  observadores.push(cerca, aLaVista)
  $$('[data-organo]').forEach((caja) => {
    const o = new Organo(caja, caja.dataset.organo ?? '', caja.dataset.solo !== undefined)
    organos.set(caja, o); cerca.observe(caja); aLaVista.observe(caja)
  })
  const organo = (id: string) => organos.get($(`#${id}`)) as Organo

  // Portada: las etiquetas se encienden al paso del impulso.
  const cor1 = organo('cor1')
  listo.set('cor1', ({ a }) => {
    if (quieto || !a) return
    const notas = $$('.nota-org').map((n) => { const [i, f] = (n.dataset.f ?? '0-0').split('-').map(Number); return { n, i, f } })
    a.addEventListener('enterFrame', () => {
      const k = a.currentFrame
      notas.forEach(({ n, i, f }) => n.classList.toggle('ya', i > f ? k >= i || k <= f : k >= i && k <= f))
    })
  })

  /* ═══ El caso: taquicardia ventricular ══════════════════════════════════ */
  const electro = organo('electro'), cor2 = organo('cor2')
  const monitor = $('#monitor'), fc = $('#v-fc'), ta = $('#v-ta')
  const LATIDO_TV = 188 / 60, LATIDO_SINUSAL = 75 / 60, ONDA = 0.32 * 60
  const caso = { fase: 'tv' as 'tv' | 'espera' | 'pausa' | 'sinusal', f: 0, c: 0 }
  let marcas: Record<string, [number, number]> | null = null
  void baja('electro').then((d) => { marcas = Object.fromEntries(d.markers.map((m) => [m.cm, [m.tm, m.tm + m.dr]])) }).catch(() => {})
  function mueveCaso(dt: number) {
    if (!marcas || !(electro.dentro || cor2.dentro)) return
    const [t0, t1] = marcas.tv, [s0, s1] = marcas.sinusal
    caso.f += dt * 60
    if (caso.fase === 'tv') {
      if (caso.f >= t1) caso.f -= t1 - t0
      caso.c += dt * 60 * LATIDO_TV
    } else {
      if (caso.f >= s1) caso.f -= s1 - s0
      if (caso.fase === 'espera') {
        caso.c += dt * 60 * LATIDO_TV
        if (caso.f >= marcas.choque[0]) { caso.fase = 'pausa'; chispazo() }
      } else if (caso.fase === 'pausa') {
        caso.c = 50
        if (caso.f >= marcas.vuelve[0]) { caso.fase = 'sinusal'; caso.c = 0; recupera() }
      } else caso.c += dt * 60 * LATIDO_SINUSAL
    }
    electro.a?.goToAndStop(caso.f, true)
    cor2.a?.goToAndStop(caso.c % 60, true)
  }
  function descarga() {
    if (caso.fase !== 'tv') return
    if (quieto || !marcas) {
      caso.fase = 'sinusal'
      if (marcas) electro.a?.goToAndStop(marcas.sinusal[0], true)
      recupera()
      return
    }
    // El mismo punto de la onda, justo antes del choque: el trazado no salta.
    caso.f = Math.floor(marcas.tv[1] / ONDA) * ONDA - ONDA + (caso.f % ONDA)
    caso.fase = 'espera'
  }
  function chispazo() {
    fc.textContent = '0'
    $('#fogon').animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' })
    monitor.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-7px)' }, { transform: 'translateY(4px)' }, { transform: 'translateY(0)' }], { duration: 300 })
  }
  function recupera() {
    monitor.classList.add('sano')
    ta.textContent = '118/74'
    if (quieto) { fc.textContent = '75'; return }
    const t0 = performance.now()
    const sube = (t: number) => {
      if (signal.aborted) return
      const u = Math.min(1, Math.max(0, (t - t0) / 900))
      fc.textContent = String(Math.round(75 * (1 - (1 - u) ** 3)))
      if (u < 1) requestAnimationFrame(sube)
    }
    requestAnimationFrame(sube)
  }
  const opciones = $$<HTMLButtonElement>('#ops button'), clave = $('#clave')
  const alMonitor = (block: ScrollLogicalPosition) => monitor.scrollIntoView({ block, behavior: quieto ? 'auto' : 'smooth' })
  const enlaceDaily = () => Object.assign(document.createElement('a'), { className: 'btn', textContent: 'Haz las cinco de hoy', href: REGISTRO })
  opciones.forEach((b, i) => b.addEventListener('click', () => {
    const bien = i === 3
    opciones.forEach((o, j) => { o.disabled = true; o.classList.toggle('buena', j === 3) })
    if (!bien) b.classList.add('fallada')
    const texto = document.createElement('p'), fuerte = document.createElement('strong')
    fuerte.textContent = bien ? 'Correcta.' : 'Era la 4.'
    texto.append(fuerte, 'QRS ancho y paciente inestable: cardioversión urgente. Los fármacos se dejan para cuando está estable.')
    clave.replaceChildren(texto)
    clave.hidden = false
    if (bien) {
      const a = enlaceDaily()
      clave.append(a); a.focus({ preventScroll: true })
      descarga(); alMonitor('nearest')
      return
    }
    const da = Object.assign(document.createElement('button'), { className: 'btn', type: 'button', textContent: 'Dale la descarga' })
    da.addEventListener('click', () => {
      const a = enlaceDaily()
      da.replaceWith(a); a.focus({ preventScroll: true })
      descarga(); alMonitor('center')
    }, { signal })
    clave.append(da); da.focus({ preventScroll: true })
  }, { signal }))

  /* ═══ Sinapsis: tres repasos ════════════════════════════════════════════ */
  const RONDA = 144
  const sina = organo('sina'), repaso = { k: 0, f: 0, pausa: 0 }, rondas = $$('#rondas button')
  const marcaRonda = () => rondas.forEach((b, i) => b.setAttribute('aria-pressed', String(i === repaso.k)))
  rondas.forEach((b, i) => b.addEventListener('click', () => {
    repaso.k = i; repaso.f = i * RONDA; repaso.pausa = 0
    marcaRonda()
    if (quieto) sina.a?.goToAndStop(i * RONDA + 72, true)
  }, { signal }))
  function mueveSinapsis(dt: number) {
    if (!sina.a || !sina.dentro) return
    if (repaso.pausa > 0) {
      repaso.pausa -= dt
      if (repaso.pausa <= 0) { if (repaso.k < 2) repaso.k++; repaso.f = repaso.k * RONDA; marcaRonda() }
      return
    }
    repaso.f += dt * 60
    const tope = (repaso.k + 1) * RONDA
    if (repaso.f >= tope) { repaso.f = tope - 0.01; repaso.pausa = repaso.k < 2 ? 0.9 : 0.5 }
    sina.a.goToAndStop(repaso.f, true)
  }

  /* ═══ Pulmones: la cuenta ═══════════════════════════════════════════════ */
  listo.set('pulm', ({ a }) => {
    if (quieto || !a) return
    const cuenta = $('#cuenta'), fase = $('#fase')
    let antes = ''
    a.addEventListener('enterFrame', () => {
      const s = a.currentFrame / 60, coge = s < 4, n = Math.max(1, Math.ceil(coge ? 4 - s : 10 - s)), k = `${n}${coge}`
      if (k === antes) return
      antes = k; cuenta.textContent = String(n); fase.textContent = coge ? 'Coge aire' : 'Suéltalo'
    })
  })

  /* ═══ El fago contesta las dudas ════════════════════════════════════════
     Está en reposo y habla mientras dura la respuesta. «hablando» lleva dentro las marcas entra / bucle / sale y los
     cortes por donde puede callarse; los dos gestos empiezan y acaban igual, así que se cambian sin que se note. */
  const reposo = organo('fago-reposo'), habla = organo('fago-habla')
  const fago = { habla: false, calla: false, f: 0, t: { bucle: [0, 0], cortes: [] as number[], fin: 0 } }
  let callara = 0
  void baja('hablando').then((d) => {
    const b = d.markers.find((m) => m.cm === 'bucle')
    if (!b) return
    const tope = b.tm + b.dr
    fago.t = { bucle: [b.tm, tope], cortes: [...d.markers.filter((m) => m.cm === 'corte').map((m) => m.tm), tope].sort((x, y) => x - y), fin: d.op - 1 }
  }).catch(() => {})
  function mueveFago(dt: number) {
    if (!reposo.dentro || !reposo.a) return
    if (!fago.habla) { fago.f = (fago.f + dt * 60) % 239; reposo.a.goToAndStop(fago.f, true); return }
    const { bucle: [b0, b1], cortes, fin: ultimo } = fago.t, dentro = fago.f >= b0 && fago.f < b1
    const corte = dentro && fago.calla ? cortes.find((c) => c >= fago.f) ?? b1 : null
    fago.f += dt * 60
    if (corte !== null && fago.f >= corte) fago.f = b1 + (fago.f - corte)
    else if (corte === null && dentro && fago.f >= b1) fago.f -= b1 - b0
    if (fago.f >= ultimo) { cambiaFago(false); return }
    habla.a?.goToAndStop(fago.f, true)
  }
  function cambiaFago(hablando: boolean) {
    fago.habla = hablando; fago.calla = false; fago.f = 0
    ;(hablando ? habla : reposo).a?.goToAndStop(0, true)
    habla.caja.style.visibility = hablando ? 'visible' : 'hidden'
    reposo.caja.style.visibility = hablando ? 'hidden' : 'visible'
  }
  habla.caja.style.visibility = 'hidden'
  const dudas = $$<HTMLDetailsElement>('.duda')
  dudas.forEach((d) => d.addEventListener('toggle', () => {
    if (!d.open) return
    dudas.forEach((o) => { if (o !== d) o.open = false })
    if (quieto || !habla.a || !fago.t.fin) return
    window.clearTimeout(callara)
    if (fago.habla) fago.calla = false
    else cambiaFago(true)
    callara = espera(() => { fago.calla = true }, 1200 + ($('p', d).textContent?.length ?? 0) * 22)
  }, { signal }))

  /* ═══ El vaso ═══════════════════════════════════════════════════════════ */
  const vaso = $<SVGSVGElement>('#vaso'), capa = $('#celulas')
  let rutas: { q: Punto[]; fina: boolean }[] = [], yVenosa = 0, yArterial = 0
  function traza() {
    const m = main.getBoundingClientRect(), ancho = m.width, alto = m.height
    if (!ancho) return
    const caja = (s: string): Caja => { const r = $(s).getBoundingClientRect(); return { x: r.left - m.left, y: r.top - m.top, w: r.width, h: r.height, b: r.bottom - m.top } }
    const en = (r: Caja, fx: number, fy: number) => [r.x + r.w * fx, r.y + r.h * fy]
    const c = caja('#cor1'), g = caja('#glo'), l = caja('#pulm'), z = caja('#cor3'), cont = (id: string) => caja(`#${id}>.c`)
    $('.org-cor').style.setProperty('--c', `${c.w}px`)
    const w0 = c.w * 0.112, movil = ancho < 860, inset = cont('caso').x, w = Math.min(w0, movil ? 34 : 66)
    const I = movil ? Math.min(2, inset - w / 2 - 6) : Math.min(28, inset - w / 2 - 10), D = ancho - I
    const r = movil ? 46 : 96 // radio de los giros
    const cruza = (de: number, a: number, y: number): Punto[] => {
      const s = Math.sign(a - de)
      return [[de, y - r * 1.5, w], [de + s * r * 0.3, y - r * 0.42, w], [de + s * r * 1.3, y, w], [a - s * r * 1.3, y, w], [a - s * r * 0.3, y + r * 0.42, w], [a, y + r * 1.5, w]]
    }
    const [ax] = en(c, 0.7425, 1), entre = (a: string, b: string) => (cont(a).b + cont(b).y) / 2

    // 1. Aorta → margen derecho → sinapsis y ribosoma por la izquierda → arteriola aferente.
    const y1 = entre('caso', 'sinapsis'), eA = en(g, -0.028, 0.0585), wA = g.w * 0.086
    const A: Punto[] = [
      [ax, c.y + c.h * 0.86, w0], [ax, c.b + 4, w0],
      ...(D - ax > r * 1.2
        ? ([[ax + (D - ax) * 0.16, c.b + r * 0.72, w], [ax + (D - ax) * 0.84, c.b + r * 1.05, w]] as Punto[])
        : ([[(ax + D) / 2, c.b + r * 0.9, w]] as Punto[])),
      [D, c.b + r * 1.9, w], [D, (c.b + y1) / 2, w], ...cruza(D, I, y1), [I, (y1 + g.y) / 2, w], [I, g.y - r * 2.3, w],
      ...(eA[0] - I > r * 2.4
        ? ([[I + r * 0.32, g.y - r * 1.05, w], [I + r * 1.35, g.y - r * 0.5, w], [(I + eA[0]) / 2 + r * 0.3, g.y - r * 0.34, (w + wA) / 2], [eA[0] - g.w * 0.13, eA[1] - g.h * 0.021, wA]] as Punto[])
        : ([[I + 1, g.y - r * 1.1, w], [(I + eA[0]) / 2 + 2, g.y - r * 0.34, (w + wA) / 2]] as Punto[])),
      [eA[0], eA[1], wA], [eA[0] + g.w * 0.05, eA[1] + g.h * 0.008, wA],
    ]
    // 2. Eferente → margen derecho, ya venosa → hilio pulmonar → margen izquierdo → margen derecho.
    const eB = en(g, 1.028, 0.0628), wB = g.w * 0.058, y2 = movil ? l.y - r * 0.7 : entre('glomerulo', 'pulmones'), hil = en(l, 0.5, 0.44)
    const y3 = entre('resto', 'dudas'), sal = en(l, 0.5, 1), mY = z.y + z.h * 0.405
    const B: Punto[] = [
      [eB[0] - g.w * 0.05, eB[1] + g.h * 0.006, wB], [eB[0], eB[1], wB],
      ...(D - eB[0] > r * 0.7
        ? ([[eB[0] + (D - eB[0]) * 0.5, eB[1] - r * 0.02, wB * 1.2], [D - (D - eB[0]) * 0.1, eB[1] + r * 0.5, (wB + w) / 2]] as Punto[])
        : ([[eB[0] + (D - eB[0]) * 0.75, eB[1] + r * 0.22, wB * 1.1]] as Punto[])),
      [D, eB[1] + r * 1.5, w], [D, (eB[1] + y2) / 2, w], [D, y2 - r * 1.5, w], [D - r * 0.3, y2 - r * 0.42, w], [D - r * 1.3, y2, w],
      ...(l.x + l.w * 0.74 < D - r * 3 ? ([[l.x + l.w * 0.74 + r * 1.2, y2 + r * 0.1, w]] as Punto[]) : []),
      [l.x + l.w * 0.735, Math.max(y2 + r * 0.55, l.y + l.h * 0.1), w], [l.x + l.w * 0.69, l.y + l.h * 0.3, w * 0.92], [l.x + l.w * 0.6, l.y + l.h * 0.4, w * 0.86],
      [hil[0], l.y + l.h * 0.56, w * 0.9], [hil[0], l.y + l.h * 0.74, w], [sal[0], sal[1] + r * 0.1, w],
      ...(sal[0] - I > r * 3.6
        ? ([[sal[0] - r * 0.5, sal[1] + r, w], [sal[0] - r * 1.5, sal[1] + r * 1.32, w], [I + r * 1.2, sal[1] + r * 1.5, w], [I + r * 0.25, sal[1] + r * 1.95, w]] as Punto[])
        : ([[sal[0] - (sal[0] - I) * 0.16, sal[1] + r * 0.9, w], [sal[0] - (sal[0] - I) * 0.84, sal[1] + r * 1.5, w]] as Punto[])),
      [I, sal[1] + r * 3.1, w], [I, y3 - r * 2.4, w], ...cruza(I, D, y3), [D, (y3 + mY) / 2, w], [D, mY - r * 2.2, w], [D, mY - r * 1.7, w * 0.86],
    ]
    // 3. Al llegar se reparte en las dos venas pulmonares que entran en la aurícula izquierda.
    const u = B[B.length - 1], wV = z.w * 0.046, xV = z.x + z.w * 0.93, hueco = u[0] - xV
    const V = [0.3535, 0.4545].map((fy, k): Punto[] => {
      const y = z.y + z.h * fy
      return [
        [u[0] + (k ? 0.2 : -0.2) * w, u[1] - r * 0.5, w * 0.46], [u[0] + (k ? 0.2 : -0.19) * w, u[1] + r * 0.34, w * 0.46], [u[0] - hueco * (k ? 0.02 : 0.1), y - r * 0.5, wV * 1.35],
        [xV + hueco * 0.48, y + (k ? 5 : -3), wV * 1.12], [xV, y, wV], [xV - z.w * 0.07, y + z.h * (k ? -0.008 : 0.008), wV],
      ]
    })
    rutas = [A, B, ...V].map((p, i) => ({ q: alisa(p), fina: i > 1 }))
    yVenosa = eB[1] + (y2 - eB[1]) * 0.5
    yArterial = l.y + l.h * 0.5
    const pc = (y: number) => `${((y / alto) * 100).toFixed(3)}%`
    const color = (id: string, art: string, ven: string) =>
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${alto.toFixed(0)}">` +
      [[0, art], [eB[1] + 40, art], [y2 - r, ven], [yArterial - 20, ven], [yArterial + l.h * 0.12, art], [alto, art]].map(([y, k]) => `<stop offset="${pc(y as number)}" stop-color="${k}"/>`).join('') + '</linearGradient>'
    vaso.innerHTML = `<defs>${color('lvu-s', '#AE3229', '#51558D')}${color('lvu-b', '#DB4F42', '#7277B4')}${color('lvu-l', '#F58E7C', '#A3A8DB')}</defs>` +
      rutas.slice().reverse().map(({ q }) => `<path fill="url(#lvu-s)" d="${tira(q, 0.5, 0)}"/><path fill="url(#lvu-b)" d="${tira(q, 0.39, 0.07)}"/><path fill="url(#lvu-l)" opacity=".85" d="${tira(q, 0.065, 0.24)}"/>`).join('')
  }

  /* ═══ Hematíes ══════════════════════════════════════════════════════════ */
  const pozo: { el: SVGElement; venoso: boolean | null; oculto: boolean }[] = []
  const nuevo = () => {
    const t = document.createElement('template')
    t.innerHTML = HEMATIE
    const el = t.content.firstChild as SVGElement
    capa.append(el)
    return { el, venoso: null, oculto: false }
  }
  let avance = 0, yAntes = window.scrollY, empuje = 0
  function mueveSangre(dt: number, T: number) {
    const y = window.scrollY, dy = y - yAntes
    yAntes = y
    empuje += (Math.max(-900, Math.min(900, (dy / Math.max(dt, 0.008)) * 0.16)) - empuje) * Math.min(1, dt * 6)
    const late = T % 1, golpe = late > 0.28 && late < 0.62 ? Math.sin(((late - 0.28) / 0.34) * Math.PI) : 0 // sístole
    avance += dt * (46 + 150 * golpe + empuje)
    const arriba = -main.getBoundingClientRect().top - 60, abajo = arriba + window.innerHeight + 120
    let k = 0
    for (let j = 0; j < rutas.length; j++) {
      const { q, fina } = rutas[j], sep = fina ? SEPARACION * 0.7 : SEPARACION, largo = (q.length - 1) * 9
      for (let s = (((avance + j * 37) % sep) + sep) % sep; s < largo; s += sep) {
        const f = s / 9, i = Math.floor(f), a = q[i], b = q[i + 1] ?? a, u = f - i, py = a[1] + (b[1] - a[1]) * u
        if (py < arriba || py > abajo) continue
        const n = (pozo[k] ??= nuevo()), id = Math.round((s - avance) / sep), an = Math.atan2(b[1] - a[1], b[0] - a[0])
        const lado = Math.sin(id * 2.4 + j) * a[2] * 0.12, px = a[0] + (b[0] - a[0]) * u - Math.sin(an) * lado
        n.el.style.transform = `translate3d(${px.toFixed(1)}px,${(py + Math.cos(an) * lado).toFixed(1)}px,0) rotate(${(an + Math.sin(id * 1.7 + T * 0.8) * 0.5).toFixed(3)}rad) scale(${((a[2] / 40) * 0.5).toFixed(3)})`
        const venoso = j === 1 && py > yVenosa && py < yArterial
        if (n.venoso !== venoso) { n.venoso = venoso; n.el.classList.toggle('v', venoso) }
        if (n.oculto) { n.oculto = false; n.el.style.visibility = 'visible' }
        k++
      }
    }
    for (; k < pozo.length; k++) if (!pozo[k].oculto) { pozo[k].oculto = true; pozo[k].el.style.visibility = 'hidden' }
  }

  /* ═══ Arranque y reloj ══════════════════════════════════════════════════ */
  raiz.addEventListener('click', (e) => { // los saltos dentro de la página, con suavidad
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
    if (!a) return
    const id = a.hash.slice(1), d = raiz.querySelector<HTMLElement>(`#${id}`)
    if (!d) return
    e.preventDefault()
    window.scrollTo({ top: id === 'corazon' ? 0 : d.getBoundingClientRect().top + window.scrollY, behavior: quieto ? 'auto' : 'smooth' })
    if (a.classList.contains('salta')) opciones[0]?.focus({ preventScroll: true })
  }, { signal })
  traza()
  void document.fonts.ready.then(() => { if (!signal.aborted) traza() })
  let pendiente = 0, cuadro = 0, antes = 0, T = 0
  const tam = new ResizeObserver(() => { cancelAnimationFrame(pendiente); pendiente = requestAnimationFrame(() => { traza(); if (quieto) mueveSangre(0, 0) }) })
  tam.observe(main)
  observadores.push(tam)
  if (quieto) {
    window.addEventListener('scroll', () => mueveSangre(0, 0), { passive: true, signal })
    mueveSangre(0, 0)
  } else {
    const bucle = (t: number) => {
      const dt = Math.min(0.05, (t - antes) / 1000 || 0)
      antes = t; T += dt
      // Si la portada está a la vista, la sangre empuja con su latido.
      mueveSangre(dt, cor1.a && cor1.dentro ? cor1.a.currentFrame / 60 : T)
      mueveCaso(dt); mueveSinapsis(dt); mueveFago(dt)
      cuadro = requestAnimationFrame(bucle)
    }
    cuadro = requestAnimationFrame(bucle)
  }

  return () => {
    fin.abort()
    cancelAnimationFrame(cuadro); cancelAnimationFrame(pendiente)
    temporizadores.forEach((id) => window.clearTimeout(id))
    observadores.forEach((o) => o.disconnect())
    organos.forEach((o) => o.a?.destroy())
    vaso.replaceChildren(); capa.replaceChildren()
    // Como estaba: en desarrollo, React monta dos veces.
    opciones.forEach((o) => { o.disabled = false; o.classList.remove('buena', 'fallada') })
    clave.replaceChildren(); clave.hidden = true
    monitor.classList.remove('sano'); fc.textContent = '188'; ta.textContent = '70/40'
  }
}
