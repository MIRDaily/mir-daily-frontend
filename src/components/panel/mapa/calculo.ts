/* ════════════════════════════════════════════════════════════════════════
   Las cuentas del Panel con mapa, sin React ni DOM (test/panelMapa.test.ts).

   El servidor manda una fila por día, tema y modo; aquí se suman según lo que
   haya elegido la persona. El acierto es el de toda la web: aciertos entre
   TODAS las hechas, también las que quedaron en blanco. Así esta pantalla y el
   Panel de siempre dicen lo mismo.
═══════════════════════════════════════════════════════════════════════════ */
import type { AsignaturaPanel, DatosPanel, TemaPanel } from '@/services/panelService'

export type Periodo = '7d' | '30d' | 'all'
/** 0 Daily, 1 simulacros, 2 mazos: la posición con la que viaja en las filas. */
export type Modo = 'all' | 0 | 1 | 2
export type Suma = { ok: number; mal: number; bl: number; n: number; seg: number }
/** De cuántos días hace a cuántos días hace, los dos incluidos. */
export type Tramo = { desde: number; hasta: number }
export type Filtro = { modo?: Modo; asig?: number | null; tema?: number | null }

/** Desde aquí, la «zona galáctica»: el mismo umbral que el mapa de calor de siempre. */
export const GALACTICA = 65
export type Zona = 'baja' | 'media' | 'galactica'
export const zonaDe = (acierto: number): Zona => (acierto >= GALACTICA ? 'galactica' : acierto >= 50 ? 'media' : 'baja')

const SIEMPRE = 100_000
const NADA: Suma = { ok: 0, mal: 0, bl: 0, n: 0, seg: 0 }

/** Con un decimal, como las funciones analytics_* de la base: si no, al enseñarlo entero los dos Paneles bailarían un punto. */
export const acierto = (s: Suma | undefined | null): number | null => (s && s.n > 0 ? Math.round((s.ok * 1000) / s.n) / 10 : null)

/**
 * El periodo elegido y aquel con el que se compara. «Global» se compara con cómo ibas hace 30 días.
 * Con `corte` (el recorrido), todo lo hecho hasta ese día.
 */
export function tramos(periodo: Periodo, corte: number | null = null): { ahora: Tramo; antes: Tramo } {
  if (corte !== null) return { ahora: { desde: SIEMPRE, hasta: corte }, antes: { desde: SIEMPRE, hasta: corte + 30 } }
  if (periodo === '7d') return { ahora: { desde: 6, hasta: 0 }, antes: { desde: 13, hasta: 7 } }
  if (periodo === '30d') return { ahora: { desde: 29, hasta: 0 }, antes: { desde: 59, hasta: 30 } }
  return { ahora: { desde: SIEMPRE, hasta: 0 }, antes: { desde: SIEMPRE, hasta: 30 } }
}

export type Cubo = ReturnType<typeof crearCubo>

export function crearCubo(datos: DatosPanel) {
  const asignaturas = new Map(datos.asignaturas.map((a) => [a.id, a]))
  const temas = new Map(datos.temas.map((t) => [t.id, t]))

  function agrupa(tramo: Tramo, por: 'asig' | 'tema' | 'modo' | 'todo', { modo = 'all', asig = null, tema = null }: Filtro = {}) {
    const m = new Map<number, Suma>()
    for (const [hace, t, mo, ok, mal, bl, seg] of datos.filas) {
      if (hace > tramo.desde || hace < tramo.hasta || (modo !== 'all' && mo !== modo) || (tema !== null && t !== tema)) continue
      const a = temas.get(t)?.asig
      if (a === undefined || (asig !== null && a !== asig)) continue
      const k = por === 'asig' ? a : por === 'tema' ? t : por === 'modo' ? mo : 0
      let s = m.get(k)
      if (!s) m.set(k, (s = { ...NADA }))
      s.ok += ok
      s.mal += mal
      s.bl += bl
      s.n += ok + mal + bl
      s.seg += seg
    }
    return m
  }

  return {
    datos,
    asignaturas,
    temas,
    agrupa,
    total: (tramo: Tramo, filtro?: Filtro): Suma => agrupa(tramo, 'todo', filtro).get(0) ?? NADA,
  }
}

/* ── El mapa ──────────────────────────────────────────────────────────── */

export type ItemMapa = {
  /** 'a12' (asignatura) o 't87' (tema). */
  clave: string
  id: number
  esTema: boolean
  nombre: string
  corto: string
  peso: number
  suma: Suma
  acierto: number | null
  /** Acierto en el periodo de antes; null si hubo menos de 5 preguntas. */
  antes: number | null
}

const MIN_ANTES = 5

export function itemsDelMapa(cubo: Cubo, { periodo, modo, asig, corte }: { periodo: Periodo; modo: Modo; asig: number | null; corte: number | null }): ItemMapa[] {
  const { ahora, antes } = tramos(periodo, corte)
  const por = asig === null ? 'asig' : 'tema'
  const a = cubo.agrupa(ahora, por, { modo, asig })
  const b = cubo.agrupa(antes, por, { modo, asig })
  const lista: (AsignaturaPanel | TemaPanel)[] = asig === null ? cubo.datos.asignaturas : cubo.datos.temas.filter((t) => t.asig === asig)
  return lista.map((x) => {
    const suma = a.get(x.id) ?? NADA
    const previa = b.get(x.id)
    return {
      clave: (asig === null ? 'a' : 't') + x.id,
      id: x.id,
      esTema: asig !== null,
      nombre: x.nombre,
      corto: 'corto' in x ? x.corto : x.nombre,
      peso: x.peso,
      suma,
      acierto: acierto(suma),
      antes: previa && previa.n >= MIN_ANTES ? acierto(previa) : null,
    }
  })
}

/**
 * Dónde va cada burbuja de izquierda (cae poco) a derecha (cae mucho), de 0 a 1, y dónde cae un valor del eje.
 * Mezcla el puesto y el valor: las que caen casi lo mismo no se pisan y el orden nunca engaña.
 */
export function repartoHorizontal(items: Pick<ItemMapa, 'clave' | 'id' | 'peso'>[]) {
  const orden = [...items].sort((a, b) => a.peso - b.peso || a.id - b.id)
  const n = orden.length
  const min = orden[0]?.peso ?? 0
  const max = orden[n - 1]?.peso ?? 0
  const puntos: [number, number][] = []
  const posicion = new Map<string, number>()
  orden.forEach((it, i) => {
    const u = n < 2 ? 0.5 : (0.55 * i) / (n - 1) + 0.45 * (max > min ? (it.peso - min) / (max - min) : 0.5)
    posicion.set(it.clave, u)
    puntos.push([it.peso, u])
  })
  /** null si el valor se sale de lo que hay. */
  const enEje = (v: number): number | null => {
    if (n === 0 || v < min || v > max) return null
    const iguales = puntos.filter((p) => Math.abs(p[0] - v) < 0.02)
    if (iguales.length > 0) return iguales.reduce((s, p) => s + p[1], 0) / iguales.length
    for (let i = 1; i < n; i++) {
      const [p0, u0] = puntos[i - 1]
      const [p1, u1] = puntos[i]
      if (p0 <= v && p1 >= v) return u0 + ((u1 - u0) * (v - p0)) / (p1 - p0 || 1)
    }
    return null
  }
  return { posicion, enEje }
}

export type Orden = 'ganar' | 'aciertos' | 'cae' | 'hechas'

/** Preguntas de un MIR de 200 que se te escapan ahí. Sin datos no se sabe: 0. */
export const porGanar = (it: Pick<ItemMapa, 'peso' | 'acierto'>) => (it.acierto === null ? 0 : it.peso * (1 - it.acierto / 100))

export function ordena(items: ItemMapa[], orden: Orden): ItemMapa[] {
  const valor: Record<Orden, (i: ItemMapa) => number> = {
    ganar: porGanar,
    aciertos: (i) => i.acierto ?? -1,
    cae: (i) => i.peso,
    hechas: (i) => i.suma.n,
  }
  return [...items].sort((a, b) => valor[orden](b) - valor[orden](a) || b.peso - a.peso || a.id - b.id)
}

/* ── ¿Y si…? y el examen de 200 ───────────────────────────────────────── */

export type Reparto = { ok: number; mal: number; bl: number }

/** Las partes (0 a 1) de aciertos, fallos y blancos si el acierto pasara a ser `nuevo` (0 a 100). */
export function repartoCon(s: Suma, nuevo: number | null = null): Reparto {
  if (s.n === 0) return { ok: 0, mal: 0, bl: 0 }
  const real = { ok: s.ok / s.n, mal: s.mal / s.n, bl: s.bl / s.n }
  if (nuevo === null) return real
  const ok = Math.min(1, Math.max(0, nuevo / 100))
  // Lo que se gana sale primero de los fallos; lo que se pierde se vuelve fallo. Los blancos, los últimos.
  const mal = Math.max(0, real.mal - (ok - real.ok))
  return { ok, mal, bl: Math.max(0, 1 - ok - mal) }
}

/** Qué cambia en un MIR de 200 si en algo que pesa `peso` pasaras a acertar `nuevo`. Un fallo resta un tercio. */
export function gana(peso: number, s: Suma, nuevo: number): { aciertos: number; netas: number } {
  const a = repartoCon(s)
  const b = repartoCon(s, nuevo)
  const aciertos = peso * (b.ok - a.ok)
  return { aciertos, netas: aciertos - (peso * (b.mal - a.mal)) / 3 }
}

/** Cuántas de las 200 son de cada asignatura (resto mayor: suman 200 justas), de la que más cae a la que menos. */
export function cuposDe200(asignaturas: AsignaturaPanel[]): { id: number; n: number }[] {
  const orden = [...asignaturas].sort((a, b) => b.peso - a.peso || a.id - b.id)
  const cupos = orden.map((a) => ({ id: a.id, n: Math.floor(a.peso), resto: a.peso - Math.floor(a.peso) }))
  let faltan = 200 - cupos.reduce((s, c) => s + c.n, 0)
  for (const c of [...cupos].sort((a, b) => b.resto - a.resto)) {
    if (faltan-- <= 0) break
    c.n += 1
  }
  return cupos.map(({ id, n }) => ({ id, n }))
}

export type QueSi = { clave: string; valor: number }

export type Examen = {
  /** Una letra por pregunta: 'o' bien, 'm' mal, 'b' en blanco, 'v' sin datos de esa asignatura. */
  casillas: string
  porAsignatura: Map<number, { n: number; bien: number; hay: boolean }>
  bien: number
  mal: number
  blanco: number
  netas: number
  sinDatos: number
}

export function examenDe200(cubo: Cubo, cupos: { id: number; n: number }[], { periodo, modo, corte, quesi }: { periodo: Periodo; modo: Modo; corte: number | null; quesi: QueSi | null }): Examen {
  const { ahora } = tramos(periodo, corte)
  const porAsig = cubo.agrupa(ahora, 'asig', { modo })
  const tema = quesi?.clave[0] === 't' ? cubo.temas.get(Number(quesi.clave.slice(1))) : undefined
  const deTema = tema ? acierto(cubo.total(ahora, { modo, tema: tema.id })) : null
  const r: Examen = { casillas: '', porAsignatura: new Map(), bien: 0, mal: 0, blanco: 0, netas: 0, sinDatos: 0 }
  for (const { id, n } of cupos) {
    const s = porAsig.get(id)
    if (!s) {
      r.casillas += 'v'.repeat(n)
      r.porAsignatura.set(id, { n, bien: 0, hay: false })
      r.sinDatos += 1
      continue
    }
    let nuevo: number | null = null
    if (quesi && quesi.clave === `a${id}`) nuevo = quesi.valor
    else if (quesi && tema && tema.asig === id) {
      const peso = cubo.asignaturas.get(id)?.peso || 1
      nuevo = (acierto(s) ?? 0) + (tema.peso / peso) * (quesi.valor - (deTema ?? 0))
    }
    const p = repartoCon(s, nuevo)
    const bien = Math.round(n * p.ok)
    const blanco = Math.min(n - bien, Math.round(n * p.bl))
    r.casillas += 'o'.repeat(bien) + 'm'.repeat(n - bien - blanco) + 'b'.repeat(blanco)
    r.porAsignatura.set(id, { n, bien, hay: true })
    r.bien += n * p.ok
    r.mal += n * p.mal
    r.blanco += n * p.bl
  }
  r.netas = r.bien - r.mal / 3
  return r
}

/* ── Evolución ────────────────────────────────────────────────────────── */

export type PuntoEvolucion = { u: number; valor: number; desde: number; hasta: number }

/** Los trozos en los que se parte el periodo: días, tramos de cinco días o meses. */
export function trozos(periodo: Periodo, inicio: number): Tramo[] {
  if (periodo === '7d') return [6, 5, 4, 3, 2, 1, 0].map((d) => ({ desde: d, hasta: d }))
  if (periodo === '30d') return [25, 20, 15, 10, 5, 0].map((d) => ({ desde: d + 4, hasta: d }))
  const n = Math.max(3, Math.min(12, Math.round(inicio / 30)))
  const paso = (inicio + 1) / n
  return Array.from({ length: n }, (_, i) => ({ desde: Math.round(inicio - i * paso), hasta: Math.max(0, Math.round(inicio - (i + 1) * paso) + 1) }))
}

const MIN_TROZO = 3

export function evolucion(cubo: Cubo, periodo: Periodo, filtro: Filtro): PuntoEvolucion[] {
  const ts = trozos(periodo, cubo.datos.inicio)
  return ts.flatMap((t, i) => {
    const s = cubo.total(t, filtro)
    const v = acierto(s)
    return v === null || s.n < MIN_TROZO ? [] : [{ u: i / (ts.length - 1), valor: v, desde: t.desde, hasta: t.hasta }]
  })
}

/* ── Lo que más se te escapa ──────────────────────────────────────────── */

export type OrdenTemas = 'caen' | 'fallos'
export type TemaEscapa = { tema: TemaPanel; suma: Suma; /** 0 a 1; los blancos cuentan como no sabidos. */ fallo: number }

/** Menos preguntas que estas y el porcentaje de un tema no dice nada. */
export const minimoPorTema = (periodo: Periodo) => ({ '7d': 3, '30d': 5, all: 10 })[periodo]

export function temasQueEscapan(cubo: Cubo, { periodo, modo, asig, orden, cuantos = 5 }: { periodo: Periodo; modo: Modo; asig: number | null; orden: OrdenTemas; cuantos?: number }) {
  const min = minimoPorTema(periodo)
  let fallosTotales = 0
  const todos: TemaEscapa[] = []
  for (const [id, suma] of cubo.agrupa(tramos(periodo).ahora, 'tema', { modo, asig })) {
    const mal = suma.mal + suma.bl
    fallosTotales += mal
    const tema = cubo.temas.get(id)
    if (tema && suma.n >= min && mal > 0) todos.push({ tema, suma, fallo: mal / suma.n })
  }
  const valor = (x: TemaEscapa) => (orden === 'caen' ? x.fallo * x.tema.peso : x.fallo)
  todos.sort((a, b) => valor(b) - valor(a) || b.suma.n - a.suma.n || a.tema.id - b.tema.id)
  const temas = todos.slice(0, cuantos)
  const suyos = temas.reduce((s, x) => s + x.suma.mal + x.suma.bl, 0)
  return { temas, parte: fallosTotales > 0 ? suyos / fallosTotales : 0 }
}

/* ── Textos ───────────────────────────────────────────────────────────── */

const FORMATO = new Intl.NumberFormat('es-ES', { useGrouping: 'always' } as Intl.NumberFormatOptions)
export const entero = (v: number) => FORMATO.format(Math.round(v))
export const decimal = (v: number, d = 1) => v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d })
export const porcentaje = (v: number) => `${Math.round(v)} %`
export const cuantas = (n: number, una: string, varias: string) => `${entero(n)} ${Math.round(n) === 1 ? una : varias}`

/** Corta por una palabra entera. */
export function recorta(texto: string, max: number) {
  if (texto.length <= max) return texto
  const trozo = texto.slice(0, max)
  const corte = trozo.lastIndexOf(' ')
  return `${trozo.slice(0, corte > max * 0.4 ? corte : max).replace(/[ ,:.(]+$/, '')}…`
}

/** «Hace n días» a texto, contado desde el hoy del servidor. */
export function fecha(hoy: string, hace: number, opciones: Intl.DateTimeFormatOptions) {
  const d = new Date(`${hoy}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - hace)
  return d.toLocaleDateString('es-ES', { timeZone: 'UTC', ...opciones })
}

/** Hay un MIR al año: 0,5 preguntas por examen es una cada dos años. */
export function frecuencia(peso: number) {
  if (peso >= 1.5) return `${Math.round(peso)} al año`
  if (peso >= 0.75) return '1 al año'
  return peso >= 0.05 ? `1 cada ${Math.round(1 / peso)} años` : 'casi nunca'
}

export function loQueCae(it: Pick<ItemMapa, 'peso' | 'esTema'>) {
  if (!it.esTema) return `${Math.round(it.peso)} de cada 200 preguntas del MIR`
  if (it.peso >= 1.5) return `Cae unas ${Math.round(it.peso)} veces al año`
  if (it.peso >= 0.75) return 'Cae una vez al año'
  return it.peso >= 0.05 ? `Cae una vez cada ${Math.round(1 / it.peso)} años` : 'No ha caído casi nunca'
}

export function duracion(segundos: number) {
  const min = Math.round(segundos / 60)
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export const EN_PERIODO: Record<Periodo, string> = { '7d': 'esta semana', '30d': 'este mes', all: 'todavía' }

/** Con menos preguntas en el periodo anterior, comparar sería ruido. */
const MIN_COMPARAR = 20

export type Comparacion = { tipo: 'sube' | 'baja' | 'igual' | 'sin-comparar' | 'sin-datos'; exacto: string | null; texto: string }

export function comparacion(ahora: Suma, antes: Suma, periodo: Periodo): Comparacion {
  const v = acierto(ahora)
  if (v === null) return { tipo: 'sin-datos', exacto: null, texto: `No has hecho ninguna ${EN_PERIODO[periodo]}.` }
  const exacto = porcentaje(v)
  const w = antes.n >= MIN_COMPARAR ? acierto(antes) : null
  if (w === null) return { tipo: 'sin-comparar', exacto, texto: periodo === 'all' ? 'Aún es pronto para comparar.' : 'Antes hay pocas para comparar.' }
  const d = Math.round(v) - Math.round(w)
  const con = { '7d': 'la anterior', '30d': 'el anterior', all: 'hace un mes' }[periodo]
  if (d === 0) return { tipo: 'igual', exacto, texto: `lo mismo que ${con}` }
  return { tipo: d > 0 ? 'sube' : 'baja', exacto, texto: `${Math.abs(d)} ${Math.abs(d) === 1 ? 'punto' : 'puntos'} ${d > 0 ? 'más' : 'menos'} que ${con}` }
}
