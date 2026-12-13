// En qué punto está una flashcard: Nueva, Aprendiendo, En repaso o Madura. Es la ÚNICA respuesta a «¿me la
// sé?» (etapa D2 del plan de flashcards). La calcula el servidor con el planificador (flashcard_madurez, en
// SQL) y llega en el campo `madurez` de cada tarjeta y de cada grupo; aquí solo están los nombres.
//
// No confundir con «superada», que es la regla de la escalera de dificultad (te la sabías la última vez), ni
// con «fallada», que es lo que pasó en el último repaso.

export type Madurez = 'nueva' | 'aprendiendo' | 'repaso' | 'madura'
export type RepartoMadurez = Record<Madurez, number>

/** Días que tiene que aguantar una tarjeta para ser madura (los mismos que en el servidor). */
export const DIAS_MADURA = 21

/** En el orden en que avanza una tarjeta. Los colores siguen a los de estado (STATUS_TONE). */
export const ESTADOS: { id: Madurez; nombre: string; plural: string; explicacion: string; icon: string; fg: string; bg: string; border: string }[] = [
  { id: 'nueva', nombre: 'Nueva', plural: 'Nuevas', explicacion: 'Aún no la has estudiado.', icon: 'fiber_new', fg: '#5D7A93', bg: '#EAF0F5', border: '#CBD9E3' },
  { id: 'aprendiendo', nombre: 'Aprendiendo', plural: 'Aprendiendo', explicacion: 'Recién empezada o fallada: vuelve en minutos.', icon: 'trending_up', fg: '#B4831F', bg: '#FBF3E1', border: '#EBD6A3' },
  { id: 'repaso', nombre: 'En repaso', plural: 'En repaso', explicacion: 'Ya vuelve cada varios días.', icon: 'event_repeat', fg: '#3F7EA6', bg: '#E3EEF5', border: '#BFD8E7' },
  { id: 'madura', nombre: 'Madura', plural: 'Maduras', explicacion: `Te aguanta ${DIAS_MADURA} días o más.`, icon: 'verified', fg: '#5C7A59', bg: '#EAF2E8', border: '#CFE0CC' },
]

export const sinTarjetas = (): RepartoMadurez => ({ nueva: 0, aprendiendo: 0, repaso: 0, madura: 0 })

const entero = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)

/** Lo que manda el servidor → reparto válido (sin el campo, ceros). */
export function sanearMadurez(raw: unknown): RepartoMadurez {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return { nueva: entero(r.nueva), aprendiendo: entero(r.aprendiendo), repaso: entero(r.repaso), madura: entero(r.madura) }
}

/** Qué parte de las tarjetas están maduras, en % redondo. */
export function porcentajeMaduras(r: RepartoMadurez, total: number): number {
  return total > 0 ? Math.round((r.madura / total) * 100) : 0
}

/** «12 nuevas · 3 aprendiendo · 5 en repaso · 2 maduras» (sin los ceros). */
export function textoReparto(r: RepartoMadurez): string {
  return ESTADOS.filter((e) => r[e.id] > 0)
    .map((e) => `${r[e.id]} ${(r[e.id] === 1 ? e.nombre : e.plural).toLowerCase()}`)
    .join(' · ')
}
