/* ════════════════════════════════════════════════════════════════════════
   La etiqueta con el nombre de quien cae: la misma placa que lleva en la pista,
   con un pico que apunta a su gorro, que es lo que siempre queda de él.

   Los sitios de cada escena están en las medidas de su dibujo, 1200 × 900. Las
   cuentas son las de la app (etiqueta_caida.dart): si se toca aquí, se toca allí.
═══════════════════════════════════════════════════════════════════════════ */
import { getAvatarUrl, getSafeAvatarId } from '@/lib/avatar'

const ANCHO = 1200
const MARGEN = 6

type Punto = readonly [number, number]

/** Encima del gorro y con él, quieta en un sitio del dibujo, o en ninguno mientras taparía lo que pasa.
    `x` es su centro o, con `acaba`, donde acaba; `y`, su centro a lo alto. Apunta al gorro o a `mira`. Con
    `siCabe`, un nombre que se pase mucho de `x` espera al siguiente paso en vez de tapar el dibujo. */
export type Sitio = 'gorro' | 'nada' | { x: number; y: number; acaba?: boolean; mira?: Punto; siCabe?: boolean }
/** Desde qué segundo del dibujo, y dónde. */
export type Paso = readonly [number, Sitio]

// ---- Por dónde va el gorro -------------------------------------------------------------------------

type Valor = { a: number; k: unknown }
type Clave = { t: number; s: number[] }
export type Capa = { ind: number; nm: string; parent?: number; ks: Record<'p' | 'a' | 's' | 'r' | 'o', Valor> }

const GORROS = new Set(['gorro', 'gorro suelto', 'gorro enganchado', 'gorro quemado'])
/** La silueta del gorro (`gorro_formas` de LAB/versus/muertes/medico.py). */
const SILUETA: Punto[] = [[-160, -36], [-154, -98], [-106, -160], [0, -186], [106, -160], [154, -98], [160, -36], [0, -65]]

/** Lo que vale una propiedad en el fotograma `f`. Los movimientos van en línea recta entre claves. */
function valor(p: Valor, f: number): number[] {
  if (p.a !== 1) return Array.isArray(p.k) ? (p.k as number[]) : [p.k as number]
  const k = p.k as Clave[]
  let i = k.length - 1
  while (i > 0 && k[i].t > f) i--
  const a = k[i]
  const b = k[i + 1]
  if (!b || f <= a.t) return a.s
  const u = (f - a.t) / (b.t - a.t)
  return a.s.map((x, j) => x + (b.s[j] - x) * u)
}

/** Los puntos de una capa en coordenadas del dibujo: con lo suyo y lo de todos sus padres. */
function coloca(capas: Map<number, Capa>, capa: Capa | undefined, puntos: Punto[], f: number): Punto[] {
  let q = puntos
  for (let c = capa; c; c = c.parent === undefined ? undefined : capas.get(c.parent)) {
    const [p, a, s] = [valor(c.ks.p, f), valor(c.ks.a, f), valor(c.ks.s, f)]
    const g = (valor(c.ks.r, f)[0] * Math.PI) / 180
    const [co, se] = [Math.cos(g), Math.sin(g)]
    q = q.map(([x, y]) => {
      const u = ((x - a[0]) * s[0]) / 100
      const v = ((y - a[1]) * s[1]) / 100
      return [p[0] + u * co - v * se, p[1] + u * se + v * co]
    })
  }
  return q
}

/** El centro del gorro, lo más alto y lo más bajo, cada `cada` segundos. */
export type Rastro = { cada: number; x: number[]; alto: number[]; bajo: number[]; xSuave: number[]; altoSuave: number[] }

/** Sin los temblores del dibujo: un nombre que vibra no se lee. */
const suaviza = (v: number[]) =>
  v.map((_, i) => {
    const cerca = v.slice(Math.max(0, i - 2), i + 3)
    return cerca.reduce((s, x) => s + x, 0) / cerca.length
  })

export function rastroDelGorro(d: { op: number; fr: number; layers: Capa[] }): Rastro {
  const CADA = 2
  const capas = new Map(d.layers.map((c) => [c.ind, c]))
  const gorros = d.layers.filter((c) => GORROS.has(c.nm))
  const visto: (readonly [number, number, number] | null)[] = []
  for (let f = 0; f < d.op; f += CADA) {
    const g = gorros.find((c) => valor(c.ks.o, f)[0] > 50)
    if (!g) {
      visto.push(null)
      continue
    }
    const q = coloca(capas, g, SILUETA, f)
    const xs = q.map((p) => p[0])
    const ys = q.map((p) => p[1])
    visto.push([(Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...ys) - 10, Math.max(...ys)])
  }
  // Donde no se ve, se sigue recto de un sitio al otro.
  const lleno = visto.map((v, i) => {
    if (v) return v
    let a = i
    let b = i
    while (a >= 0 && !visto[a]) a--
    while (b < visto.length && !visto[b]) b++
    const [de, en] = [visto[a] ?? visto[b], visto[b] ?? visto[a]]
    if (!de || !en) return [ANCHO / 2, 235, 390] as const
    const u = visto[a] && visto[b] ? (i - a) / (b - a) : 0
    return [0, 1, 2].map((k) => de[k] + (en[k] - de[k]) * u) as unknown as readonly [number, number, number]
  })
  const [x, alto, bajo] = [0, 1, 2].map((k) => lleno.map((v) => v[k]))
  return { cada: CADA / d.fr, x, alto, bajo, xSuave: suaviza(x), altoSuave: suaviza(alto) }
}

// ---- Dónde va la etiqueta --------------------------------------------------------------------------

export type Medidas = { ancho: number; alto: number; placa: number; h: number; cola: number }
/** Su centro, a qué apunta y su tamaño (1, entera). */
export type Lugar = { x: number; y: number; mx: number; my: number; escala: number }

const lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const mezcla = (a: number, b: number, f: number) => a + (b - a) * f

/** Dónde está en el segundo `s`. Null si no toca. Con `quieto` se da siempre: es la foto fija de «reducir movimiento». */
export function lugarEtiqueta(pasos: readonly Paso[], r: Rastro, s: number, m: Medidas, quieto = false): Lugar | null {
  const k = m.ancho / ANCHO
  const en = (v: number[]) => {
    const p = lim(s / r.cada, 0, v.length - 1)
    const i = Math.floor(p)
    return mezcla(v[i], v[Math.min(i + 1, v.length - 1)], p - i)
  }
  const pon = (q: Exclude<Sitio, 'nada'>): Lugar => {
    const con = q === 'gorro'
    const x = con ? en(r.xSuave) * k : q.x * k - (q.acaba ? m.placa / 2 : 0)
    const y = con ? en(r.altoSuave) * k - m.cola - m.h / 2 : q.y * k
    const mx = MARGEN + m.placa / 2
    const my = MARGEN + m.h / 2
    const mira = con || !q.mira ? ([en(r.x), en(r.alto) * 0.6 + en(r.bajo) * 0.4] as const) : q.mira
    return { x: lim(x, mx, Math.max(mx, m.ancho - mx)), y: lim(y, my, Math.max(my, m.alto - my)), mx: mira[0] * k, my: mira[1] * k, escala: 1 }
  }
  const seVe = (q: Sitio): q is Exclude<Sitio, 'nada'> => q !== 'nada' && (q === 'gorro' || !q.siCabe || m.placa + MARGEN <= (q.x + 150) * k)

  let i = pasos.length - 1
  while (i >= 0 && pasos[i][0] > s) i--
  if (quieto) {
    const q = i < 0 ? 'nada' : pasos[i][1]
    return pon(seVe(q) ? q : { x: 600, y: 820 })
  }
  if (i < 0) return null
  const [desde, q] = pasos[i]
  const va = s - desde
  const antes: Sitio = i ? pasos[i - 1][1] : 'nada'
  if (!seVe(q)) {
    const f = 1 - va / 0.12
    return seVe(antes) && f > 0 ? { ...pon(antes), escala: f } : null
  }
  if (!seVe(antes)) {
    // Entra pasándose un poco y vuelve.
    const u = lim(va / 0.24, 0, 1) - 1
    return { ...pon(q), escala: 1 + 2.2 * u ** 3 + 1.2 * u ** 2 }
  }
  const v = lim(va / 0.3, 0, 1)
  const f = v < 0.5 ? 4 * v ** 3 : 1 - (2 - 2 * v) ** 3 / 2
  const [a, b] = [pon(antes), pon(q)]
  return { x: mezcla(a.x, b.x, f), y: mezcla(a.y, b.y, f), mx: mezcla(a.mx, b.mx, f), my: mezcla(a.my, b.my, f), escala: 1 }
}

// ---- En pantalla -----------------------------------------------------------------------------------

export type Quien = { nombre: string; avatar: number; equipo: string; soy: boolean }

/** La monta encima de la viñeta `caja`. `pon` la lleva a donde toque en ese segundo. */
export function montaEtiqueta(caja: HTMLElement, quien: Quien, pasos: readonly Paso[], rastro: Rastro) {
  const e = document.createElement('div')
  e.className = quien.soy ? 'vs-et vs-tu' : 'vs-et'
  e.style.setProperty('--eq', quien.equipo)
  // El pico va dos veces: su filo, por detrás de la placa, y su relleno, por delante. Así se funden en una pieza.
  const pico = '<i><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 0 44 100H56L100 0Z"/></svg></i>'
  e.innerHTML = `${pico}<span><img alt="" draggable="false"><em></em></span>${pico}`
  const cara = e.querySelector('img') as HTMLImageElement
  cara.src = getAvatarUrl(getSafeAvatarId(quien.avatar))
  ;(e.querySelector('em') as HTMLElement).textContent = quien.soy ? 'Tú' : quien.nombre
  const picos = [...e.querySelectorAll('i')]
  const placa = e.querySelector('span') as HTMLElement
  caja.append(e)

  let m: Medidas = { ancho: 0, alto: 0, placa: 0, h: 0, cola: 0 }
  let ultimo: [number, boolean] = [0, false]
  const mide = () => {
    const ancho = caja.clientWidth
    // En las viñetas pequeñas (tres a la vez en el móvil), solo el nombre.
    const grande = ancho >= 240
    const h = grande ? lim(ancho * 0.08, 24, 34) : 19
    e.classList.toggle('vs-chica', !grande)
    e.style.setProperty('--h', `${h}px`)
    placa.style.maxWidth = `${ancho * (grande ? 0.5 : 0.72)}px`
    m = { ancho, alto: caja.clientHeight, placa: placa.offsetWidth, h, cola: grande ? h * 0.36 : 6 }
  }
  const pon = (s: number, quieto = false) => {
    ultimo = [s, quieto]
    const l = m.ancho ? lugarEtiqueta(pasos, rastro, s, m, quieto) : null
    e.style.visibility = l && l.escala > 0.02 ? 'visible' : 'hidden'
    if (!l) return
    e.style.transform = `translate(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px) scale(${l.escala.toFixed(3)})`
    // El pico sale del punto de la placa más cercano a lo que señala.
    const dx = l.mx - l.x
    const dy = l.my - l.y
    const base = lim(dx, -m.placa / 2 + m.h / 2, m.placa / 2 - m.h / 2)
    const lejos = Math.hypot(dx - base, dy)
    const sale = Math.min(m.cola, lejos - m.h / 2)
    const giro = (Math.atan2(dy, dx - base) * 180) / Math.PI - 90
    // Nace dentro de la placa, entre su filo y las letras, y se acorta si lo que señala está muy cerca.
    const largo = (sale + m.h * 0.2) / (m.h * 0.56)
    for (const p of picos) {
      p.style.visibility = sale > 1 ? 'inherit' : 'hidden'
      p.style.transform = `translateX(${base.toFixed(1)}px) rotate(${giro.toFixed(1)}deg) translateY(${(m.h * 0.3).toFixed(1)}px) scaleY(${largo.toFixed(3)})`
    }
  }
  const vigila = new ResizeObserver(() => {
    mide()
    pon(...ultimo)
  })
  vigila.observe(caja)
  // La letra puede llegar después de montarla, y cambia lo que mide.
  void document.fonts?.ready.then(mide)
  mide()
  pon(0)
  return {
    pon,
    quita() {
      vigila.disconnect()
      e.remove()
    },
  }
}
