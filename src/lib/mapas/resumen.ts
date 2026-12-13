import { summarizeDoc, type Thumb } from '@/lib/mapas/summary'

// El resumen de un mapa que guarda la base de datos (columna `mind_maps.summary`, la calcula un
// disparador: sql/2026-12-mapas-robustos.sql del servidor). Trae lo justo para la lista: cuántos
// nodos y tablas hay y las medidas de cada nodo, sin sus textos. Con eso se rehace un documento «mudo»
// (mismas posiciones, estilos y largos de texto) y lo dibuja `summarizeDoc`, el de siempre: los
// colores y los tamaños siguen decidiéndose en un solo sitio.

/** Versión del formato. Si cambia, hay que cambiarla también en el disparador y rehacer los resúmenes. */
export const VERSION_RESUMEN = 1

/** Letras del título, de cada columna y de cada celda. */
type MedidasTabla = [number, number[], number[][]]
/** Grafo: x, y, ancho, alto, estilo, letras. */
type NodoGrafo = [number, number, number, number, number, number, MedidasTabla?]
/** Árbol: padre (−1 = la raíz), categoría, letras, plegado (1) y subgrupo (2). */
type NodoArbol = [number, number, number, number, MedidasTabla?]

type Resumen = {
  v: number
  g: 1 | 2
  n: number
  t: number
  s: unknown[]
  k: unknown[]
  c: string[]
  a: [number, number, number][]
}

export type ResumenMapa = { nodeCount: number; tableCount: number; thumb: Thumb | null }

/** Un texto cualquiera de `n` letras, con palabras de seis: solo importa cuánto ocupa. */
const relleno = (n: number) => 'xxxxxx '.repeat(Math.ceil(Math.max(0, n) / 7)).slice(0, Math.max(0, n))

const tablaMuda = ([titulo, columnas, filas]: MedidasTabla) => ({
  title: relleno(titulo),
  columns: columnas.map(relleno),
  rows: filas.map((f) => f.map(relleno)),
})

function documentoMudo(r: Resumen): unknown {
  if (r.g === 2) {
    return {
      version: 2,
      nodes: (r.k as NodoGrafo[]).map(([x, y, w, h, e, letras, tabla], i) => {
        const [color, borderColor, borderWidth, shape, fontSize] = (r.s[e] ?? []) as unknown[]
        return {
          id: `n${i}`,
          position: { x, y },
          ...(w ? { width: w } : {}),
          ...(h ? { height: h } : {}),
          data: { label: relleno(letras), style: { color, borderColor, borderWidth, shape, fontSize }, ...(tabla ? { table: tablaMuda(tabla) } : {}) },
        }
      }),
      edges: r.a.map(([de, a, color], i) => ({ id: `e${i}`, source: `n${de}`, target: `n${a}`, data: r.c[color] ? { color: r.c[color] } : {} })),
    }
  }
  return {
    version: 1,
    nodes: (r.k as NodoArbol[]).map(([padre, categoria, letras, marcas, tabla], i) => ({
      id: `n${i}`,
      parentId: padre === -1 ? null : `n${padre}`,
      category: r.s[categoria],
      text: relleno(letras),
      ...(marcas & 1 ? { collapsed: true } : {}),
      ...(marcas & 2 ? { ia: { subgrupo: true } } : {}),
      ...(tabla ? { table: tablaMuda(tabla) } : {}),
    })),
  }
}

/** Lo que enseña la lista, o null si no hay resumen (o es de otra versión) y hay que mirar el documento. */
export function leerResumen(raw: unknown): ResumenMapa | null {
  const r = raw as Resumen | null
  if (!r || typeof r !== 'object' || r.v !== VERSION_RESUMEN || !Array.isArray(r.k) || !Array.isArray(r.s) || !Array.isArray(r.a) || !Array.isArray(r.c)) return null
  try {
    return { nodeCount: r.n, tableCount: r.t, thumb: r.k.length ? summarizeDoc(documentoMudo(r)).thumb : null }
  } catch {
    return null
  }
}
