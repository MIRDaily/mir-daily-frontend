// Papelera de flashcards (etapa D1): lo borrado se puede recuperar durante 24 horas; después lo borra de
// verdad la purga nocturna del servidor. Puro: se prueba con `npm test`.

export type GrupoBorrado = {
  id: string
  name: string
  color: string | null
  icon: string | null
  /** Tarjetas que vuelven con él. */
  tarjetas: number
  /** Las que se borraron sueltas antes que él: salen en la papelera al recuperarlo. */
  borradas: number
  deletedAt: string | null
  purgeAt: string | null
}
export type TarjetaBorrada = {
  itemId: number
  deckId: string
  deckName: string
  color: string | null
  icon: string | null
  front: string
  back: string
  topic: string | null
  deletedAt: string | null
  purgeAt: string | null
}
export type Papelera = { grupos: GrupoBorrado[]; tarjetas: TarjetaBorrada[] }

const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const texto = (v: unknown) => (typeof v === 'string' && v ? v : null)
const entero = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
const lista = (v: unknown) => (Array.isArray(v) ? v.map(obj) : [])

/** Lo que manda el servidor → papelera válida (lo que no se reconoce se ignora). */
export function sanearPapelera(raw: unknown): Papelera {
  const r = obj(raw)
  const comun = (x: Record<string, unknown>) => ({ color: texto(x.color), icon: texto(x.icon), deletedAt: texto(x.deletedAt), purgeAt: texto(x.purgeAt) })
  return {
    grupos: lista(r.grupos).filter((g) => texto(g.id)).map((g) => ({
      id: g.id as string, name: texto(g.name) ?? 'Sin nombre', tarjetas: entero(g.tarjetas), borradas: entero(g.borradas), ...comun(g),
    })),
    tarjetas: lista(r.tarjetas).filter((t) => entero(t.itemId) > 0 && texto(t.deckId)).map((t) => ({
      itemId: t.itemId as number, deckId: t.deckId as string, deckName: texto(t.deckName) ?? 'Sin nombre',
      front: texto(t.front) ?? '', back: texto(t.back) ?? '', topic: texto(t.topic), ...comun(t),
    })),
  }
}

/** Las tarjetas borradas por grupo, en el orden en que vienen (lo último que se borró, primero). */
export function porGrupo(tarjetas: TarjetaBorrada[]): { id: string; name: string; color: string | null; icon: string | null; tarjetas: TarjetaBorrada[] }[] {
  const m = new Map<string, { id: string; name: string; color: string | null; icon: string | null; tarjetas: TarjetaBorrada[] }>()
  for (const t of tarjetas) {
    const g = m.get(t.deckId)
    if (g) g.tarjetas.push(t)
    else m.set(t.deckId, { id: t.deckId, name: t.deckName, color: t.color, icon: t.icon, tarjetas: [t] })
  }
  return [...m.values()]
}

export const tarjetasTexto = (n: number) => `${n} ${n === 1 ? 'tarjeta' : 'tarjetas'}`

/** Lo que se dice al recuperar un grupo: si otro vivo tenía ya su nombre, vuelve con otro. */
export const grupoRecuperado = (r: { name: string; renamed: boolean }) =>
  r.renamed ? `Recuperada como «${r.name}»: ya tenías otra con su nombre` : `«${r.name}» recuperada`
