// Sugerir la carpeta (asignatura y tema del catálogo) de un mapa o un grupo a partir de sus textos: el
// título del documento, su índice, el nombre del grupo, los temas de las tarjetas o los párrafos. Sin IA
// ni red. Es el mismo algoritmo de parecido que usa el backend para comparar temarios
// (scripts/temas/emparejar.js).
// Coste: cada texto se compara con todos los temas (~260) y asignaturas. Lo caro era normalizar (NFD y
// expresiones regulares) los dos textos en cada comparación: con 69 elementos sin clasificar (160 textos)
// eran 47.680 comparaciones y ~700 ms con la Biblioteca congelada (medido el 02/12/2026). Por eso cada
// texto se prepara una sola vez (`preparar`) y las comparaciones solo cruzan conjuntos: ~30 ms.
//
// Cada texto vota por el tema que más se le parece (si se parece lo bastante) y por su asignatura; el
// peso de cada texto lo pone quien llama (el título pesa más que cada etiqueta suelta). Con votos claros
// por un tema → ese tema; si solo destaca la asignatura → su «General»; si no → «Sin clasificar».

import { ALIAS_ASIGNATURA, ALIAS_TEMA } from './alias'

export type TemaCatalogo = { id: number; nombre: string }
export type AsignaturaCatalogo = {
  id: number
  nombre: string
  nombreCorto: string
  sigla: string | null
  subtitulo: string | null
  temas: TemaCatalogo[]
}

/** Dónde va: asignatura y tema; `subjectId` null = «Sin clasificar», `topicId` null = «General». */
export type Carpeta = { subjectId: number | null; topicId: number | null }
export const SIN_CLASIFICAR: Carpeta = { subjectId: null, topicId: null }

export type TextoPonderado = { texto: string; peso: number }
export type Sugerencia = {
  /** Lo que se preselecciona (SIN_CLASIFICAR si no hay nada claro). */
  carpeta: Carpeta
  confianza: 'alta' | 'media' | 'baja'
  /** Otras opciones razonables, de la más a la menos parecida (sin repetir la elegida). */
  candidatas: Carpeta[]
}

const STOP = new Set([
  'a', 'al', 'con', 'de', 'del', 'e', 'el', 'en', 'la', 'las', 'lo', 'los', 'o', 'para', 'por', 'su', 'sus',
  'u', 'un', 'una', 'y', 'otra', 'otras', 'otro', 'otros', 'tema',
])

export function normalizar(texto: string): string {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim()
}

function raiz(p: string): string {
  if (p.length > 5 && p.endsWith('es') && !/[aeiou]es$/.test(p)) return p.slice(0, -2)
  if (p.length > 4 && p.endsWith('s')) return p.slice(0, -1)
  return p
}

/** Lo que `parecido` usa de un texto: normalizado, sus palabras (raíces, sin las vacías) y sus trigramas. */
type Preparado = { norm: string; palabras: Set<string>; trigramas: Set<string> }

// Textos ya preparados, por texto tal cual. Los nombres del catálogo se repiten en cada comparación y los
// del material en cada visita a la Biblioteca. Con tope: al crear material también pasan por aquí los
// índices de documentos enteros, y no debe crecer sin límite en una pestaña abierta todo el día.
const preparados = new Map<string, Preparado>()
const TOPE_PREPARADOS = 5000

function preparar(texto: string): Preparado {
  const clave = texto ?? ''
  const hecho = preparados.get(clave)
  if (hecho) return hecho
  const norm = normalizar(clave)
  const palabras = [...new Set(norm.split(' ').filter((p) => p && !STOP.has(p)).map(raiz))]
  const t = ` ${palabras.join(' ')} `
  const trigramas = new Set<string>()
  for (let i = 0; i < t.length - 2; i++) trigramas.add(t.slice(i, i + 3))
  const p: Preparado = { norm, palabras: new Set(palabras), trigramas }
  if (preparados.size >= TOPE_PREPARADOS) preparados.clear()
  preparados.set(clave, p)
  return p
}

function dice(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0
  let comun = 0
  for (const x of a) if (b.has(x)) comun++
  return (2 * comun) / (a.size + b.size)
}

/** Parecido de 0 a 1 entre dos nombres (palabras + trigramas; contener entero al otro suma con techo). */
export function parecido(a: string, b: string): number {
  const A = preparar(a)
  const B = preparar(b)
  if (A.norm === B.norm) return 1
  const pa = A.palabras
  const pb = B.palabras
  const porPalabras = dice(pa, pb)
  const porLetras = dice(A.trigramas, B.trigramas)
  let comun = 0
  for (const x of pa) if (pb.has(x)) comun++
  const menor = Math.min(pa.size, pb.size)
  const contenido = menor > 0 && comun === menor ? 0.75 : 0
  return Math.max(0.6 * porPalabras + 0.4 * porLetras, contenido * Math.max(porLetras, 0.8))
}

/** Un texto vota por un tema si se le parece al menos esto. */
const VOTA_TEMA = 0.45
/** Y por una asignatura si se parece a su nombre al menos esto («Reumatología - repaso»). */
const VOTA_ASIGNATURA = 0.6
/** Fracción del peso que ha votado que debe llevarse el ganador para preseleccionarlo. */
const MAYORIA = 0.4
/** Y votos mínimos en absoluto: una etiqueta suelta entre cincuenta no decide (el título vale 3). */
const MINIMO = 0.5

/** Los nombres de cada tema y asignatura del árbol, con sus alias. Una vez por árbol: es el mismo toda la pestaña. */
const nombresDeArbol = new WeakMap<AsignaturaCatalogo[], { temas: { id: number; subjectId: number; nombres: string[] }[]; asignaturas: { id: number; nombres: string[] }[] }>()

function nombresDe(arbol: AsignaturaCatalogo[]) {
  const hecho = nombresDeArbol.get(arbol)
  if (hecho) return hecho
  const r = {
    temas: arbol.flatMap((a) => {
      const alias = ALIAS_TEMA[a.sigla ?? ''] ?? []
      return a.temas.map((t) => ({ id: t.id, subjectId: a.id, nombres: [t.nombre, ...(alias.find(([p]) => normalizar(t.nombre).startsWith(p))?.[1] ?? [])] }))
    }),
    asignaturas: arbol.map((a) => ({ id: a.id, nombres: [a.nombre, a.nombreCorto, ...(ALIAS_ASIGNATURA[a.sigla ?? ''] ?? [])] })),
  }
  nombresDeArbol.set(arbol, r)
  return r
}
const elMasParecido = (texto: string, nombres: string[]) => nombres.reduce((m, n) => Math.max(m, parecido(texto, n)), 0)

export function sugerirCarpeta(arbol: AsignaturaCatalogo[], textos: TextoPonderado[]): Sugerencia {
  // «Tema 3» se queda en un número suelto, y un número no dice de qué trata (se iba a «Enfermedades intersticiales 3»).
  const validos = textos.filter((t) => t.peso > 0 && [...preparar(t.texto).palabras].some((p) => /[a-zñ]{2}/.test(p)))
  // Solo cuenta el peso de los textos que se parecen a algo: un título como «JIJI» no aporta nada y no
  // debe diluir lo que dicen las etiquetas.
  let total = 0
  const votosTema = new Map<number, { subjectId: number; votos: number }>()
  const votosAsig = new Map<number, number>()
  const { temas, asignaturas } = nombresDe(arbol)

  for (const { texto, peso } of validos) {
    let mejor: { id: number; subjectId: number; p: number } | null = null
    for (const t of temas) {
      const p = elMasParecido(texto, t.nombres)
      if (!mejor || p > mejor.p) mejor = { id: t.id, subjectId: t.subjectId, p }
    }
    let vota = false
    if (mejor && mejor.p >= VOTA_TEMA) {
      vota = true
      const v = votosTema.get(mejor.id) ?? { subjectId: mejor.subjectId, votos: 0 }
      v.votos += peso * mejor.p
      votosTema.set(mejor.id, v)
      votosAsig.set(mejor.subjectId, (votosAsig.get(mejor.subjectId) ?? 0) + peso * mejor.p)
    }
    for (const a of asignaturas) {
      const p = elMasParecido(texto, a.nombres)
      if (p >= VOTA_ASIGNATURA) {
        vota = true
        votosAsig.set(a.id, (votosAsig.get(a.id) ?? 0) + peso * p)
      }
    }
    if (vota) total += peso
  }

  const rankingTemas = [...votosTema.entries()].sort((x, y) => y[1].votos - x[1].votos)
  const rankingAsig = [...votosAsig.entries()].sort((x, y) => y[1] - x[1])
  const temaTop = rankingTemas[0]
  const asigTop = rankingAsig[0]

  let carpeta: Carpeta = SIN_CLASIFICAR
  let confianza: Sugerencia['confianza'] = 'baja'
  if (temaTop && temaTop[1].votos >= Math.max(MINIMO, MAYORIA * total) && (!asigTop || asigTop[0] === temaTop[1].subjectId)) {
    carpeta = { subjectId: temaTop[1].subjectId, topicId: temaTop[0] }
    confianza = 'alta'
  } else if (asigTop && asigTop[1] >= Math.max(MINIMO, MAYORIA * total)) {
    carpeta = { subjectId: asigTop[0], topicId: null }
    confianza = 'media'
  }

  // Candidatas: los temas votados (de la asignatura elegida primero) y las asignaturas votadas.
  const mismas = (a: Carpeta, b: Carpeta) => a.subjectId === b.subjectId && a.topicId === b.topicId
  const candidatas: Carpeta[] = []
  const meter = (c: Carpeta) => {
    if (!mismas(c, carpeta) && !candidatas.some((x) => mismas(x, c))) candidatas.push(c)
  }
  const temasOrdenados = carpeta.subjectId === null
    ? rankingTemas
    : [...rankingTemas.filter(([, v]) => v.subjectId === carpeta.subjectId), ...rankingTemas.filter(([, v]) => v.subjectId !== carpeta.subjectId)]
  for (const [id, v] of temasOrdenados) meter({ subjectId: v.subjectId, topicId: id })
  for (const [id] of rankingAsig) meter({ subjectId: id, topicId: null })
  return { carpeta, confianza, candidatas: candidatas.slice(0, 3) }
}

/**
 * Para repartir un documento por temas (mapas tema a tema, un grupo por tema) dentro de la carpeta que
 * el usuario ha elegido para el conjunto: si eligió un tema, todo a ese tema; si eligió una asignatura,
 * cada parte al tema de esa asignatura que más se le parezca (o a su «General»); si «Sin clasificar», ahí.
 */
/** La carpeta de partida para repartir varias partes: una sugerencia de tema concreto sube a su asignatura
 *  (lo sugerido miraba el documento entero); lo que eligió el usuario se respeta tal cual. */
export function baseParaPartes(c: Carpeta, origen: 'usuario' | 'sugerencia'): Carpeta {
  return origen === 'sugerencia' && c.topicId !== null ? { subjectId: c.subjectId, topicId: null } : c
}

export function carpetaDeParte(arbol: AsignaturaCatalogo[], elegida: Carpeta, tituloParte: string): Carpeta {
  if (elegida.subjectId === null || elegida.topicId !== null) return elegida
  const asig = arbol.find((a) => a.id === elegida.subjectId)
  if (!asig) return elegida
  let mejor: { id: number; p: number } | null = null
  for (const t of nombresDe(arbol).temas.filter((x) => x.subjectId === asig.id)) {
    const p = elMasParecido(tituloParte, t.nombres)
    if (!mejor || p > mejor.p) mejor = { id: t.id, p }
  }
  return mejor && mejor.p >= 0.6 ? { subjectId: asig.id, topicId: mejor.id } : elegida
}

/** «Reumatología › Lupus eritematoso sistémico», «Reumatología › General» o «Sin clasificar». */
export function nombreCarpeta(arbol: AsignaturaCatalogo[] | null, c: Carpeta, { corto = false } = {}): string {
  if (c.subjectId === null) return 'Sin clasificar'
  const a = arbol?.find((x) => x.id === c.subjectId)
  if (!a) return 'Carpeta'
  const asig = corto ? a.nombreCorto : a.nombre
  if (c.topicId === null) return `${asig} › General`
  const t = a.temas.find((x) => x.id === c.topicId)
  return t ? `${asig} › ${t.nombre}` : `${asig} › General`
}

/** Los textos de un documento con sus pesos: el título pesa 3; las demás listas, 2 en total cada una. */
export function textosDocumento(titulo: string, ...listas: (string | null | undefined)[][]): TextoPonderado[] {
  const out: TextoPonderado[] = [{ texto: titulo, peso: 3 }]
  for (const lista of listas) {
    const limpias = lista.filter((x): x is string => !!x && x.trim().length > 1)
    for (const texto of limpias) out.push({ texto, peso: 2 / limpias.length })
  }
  return out
}
