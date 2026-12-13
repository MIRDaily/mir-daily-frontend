import type { Material, TipoMaterial } from './api'

// Cómo se nombra, se pinta y se abre cada tipo de material. Puro.

export type FiltroTipo = 'todo' | 'mapas' | 'flashcards' | 'resumenes' | 'mazos'
export const FILTROS_TIPO: FiltroTipo[] = ['todo', 'mapas', 'flashcards', 'resumenes', 'mazos']
export const TIPO_DE_FILTRO: Record<Exclude<FiltroTipo, 'todo'>, TipoMaterial> = { mapas: 'mapa', flashcards: 'flashcards', resumenes: 'resumenes', mazos: 'mazo' }
export const ETIQUETA_FILTRO: Record<FiltroTipo, string> = { todo: 'Todo', mapas: 'Mapas', flashcards: 'Flashcards', resumenes: 'Resúmenes', mazos: 'Mazos' }

export const TIPOS: Record<TipoMaterial, { nombre: string; icono: string; color: string; fondo: string; unidad: [string, string]; pagina: string; paginaNombre: string }> = {
  mapa: { nombre: 'Mapa mental', icono: 'account_tree', color: '#7BA7C4', fondo: '#E1EDF5', unidad: ['', ''], pagina: '/mapas', paginaNombre: 'Mapas mentales' },
  flashcards: { nombre: 'Flashcards', icono: 'style', color: '#E8A598', fondo: '#FBE7E2', unidad: ['tarjeta', 'tarjetas'], pagina: '/flashcards', paginaNombre: 'Mis flashcards' },
  resumenes: { nombre: 'Resumen activo', icono: 'text_snippet', color: '#8BA888', fondo: '#E5F0E3', unidad: ['párrafo', 'párrafos'], pagina: '/resumenes', paginaNombre: 'Resúmenes activos' },
  mazo: { nombre: 'Mazo de preguntas', icono: 'layers', color: '#C99A3C', fondo: '#FBF3E1', unidad: ['pregunta', 'preguntas'], pagina: '/decks', paginaNombre: 'Tus mazos' },
}

export const cuantos = (n: number, [uno, varios]: [string, string]) => `${n} ${n === 1 ? uno : varios}`

/** Dónde se abre y dónde se repasa (o se estudia) cada cosa. */
export function rutasMaterial(e: Pick<Material, 'tipo' | 'id' | 'elementos' | 'hoy'>): { abrir: string; estudiar: string | null } {
  const lleno = !!e.elementos
  switch (e.tipo) {
    case 'mapa':
      return { abrir: `/mapas/${e.id}`, estudiar: null }
    case 'flashcards':
      return { abrir: `/flashcards/${e.id}`, estudiar: lleno ? `/flashcards/${e.id}?${e.hoy ? 'hoy' : 'study'}=1` : null }
    case 'resumenes':
      return { abrir: `/resumenes/${e.id}`, estudiar: lleno ? `/resumenes/${e.id}?estudiar=1` : null }
    case 'mazo':
      // Con algo para hoy, los ajustes del estudio se abren solos (Smart Review); si no, se elige en el mazo.
      return { abrir: `/decks/${e.id}`, estudiar: lleno ? `/decks/${e.id}${e.hoy ? `?repasar=${e.hoy}` : ''}` : null }
  }
}

/** Lo buscado, en palabras: para coincidir tienen que estar todas (como en el servidor). `q`, ya normalizada. */
export const coincide = (textoNormalizado: string, q: string) => q.split(' ').every((w) => textoNormalizado.includes(w))

/** Cuántos hay de cada tipo, para los contadores de los filtros. */
export function contarTipos(elementos: Pick<Material, 'tipo'>[]): Record<FiltroTipo, number> {
  const de = (t: TipoMaterial) => elementos.filter((e) => e.tipo === t).length
  return { todo: elementos.length, mapas: de('mapa'), flashcards: de('flashcards'), resumenes: de('resumenes'), mazos: de('mazo') }
}
