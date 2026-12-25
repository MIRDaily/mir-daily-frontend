export type JugadorPodio = { id: string; orden: number; nombre: string; avatar: number; bot?: boolean }
/** Un puesto y quienes lo comparten. */
export type GrupoPodio = { puesto: number; gente: JugadorPodio[] }
export type PlantaAscensor = {
  /** Qué sala es. Sin ella, la azotea (o el ascensor dibujado). */
  sala?: string
  /** Cuándo arranca la cabina hacia ella, llega, abre y cierra. */
  sale?: number
  llega?: number
  abre: number
  cierra?: number
  /** La flecha: cuándo empieza a girar y cuándo se para en alguien. */
  gira?: number
  toca?: number
  /** Cuándo empieza su escena, cuándo se va la cámara, y a qué velocidad va. */
  echa: number
  deja?: number
  vel?: number
}
export type GuionAscensor = {
  plantas: PlantaAscensor[]
  /** Quién va en la cabina y en qué planta se queda. */
  dentro?: { i: number }[]
  vel?: number
  /** Cuándo empieza a verse el edificio entero. */
  lejos: number
  /** Segundo en el que ya se sabe quién gana. */
  titulo: number
  /** Lo que mide la planta más ancha: en los empates se ensanchan. */
  ancho: number
  /** Segundo en el que se ve el edificio entero. */
  fin: number
}

export const Ascensor: {
  /** Están las escenas que hacen falta con esa gente. */
  tiene(cuantos: number): boolean
  /** Las trae. */
  prepara(cuantos: number): Promise<unknown>
}
/** Las escenas que pueden salir con esa gente, acabe como acabe. */
export function escenasPara(cuantos: number): string[]
/** Las que salen en este final: clave, fichero, quién va vestido y su puesto. */
export function repertorio(g: GuionAscensor, grupos: GrupoPodio[]): [string, string, JugadorPodio, number?][]

/** Por dónde mira la cámara en el segundo `ts` de un edificio de `m` pisos: el punto (cx, cy) del mundo cae en (ax, ay) de la pantalla, a escala `s`. `techo`: hasta dónde llega el titular, si va encima. */
export function camara(e: { w: number; h: number; quieto: boolean; encima: { arriba: number; abajo: number }; grupos: GrupoPodio[] }, g: GuionAscensor, ts: number, m: number): { cx: number; cy: number; ax: number; ay: number; s: number; techo: number }

/** Pone en fila placas de ancho `W`, cada una lo más cerca que pueda de su `x` y sin pisarse, entre `a` y `b`. Deja en `en` su centro. */
export function enFila<T extends { x: number; W: number }>(l: T[], hueco: number, a: number, b: number): (T & { en: number })[]

/** `grupos` va del último al primero; los empatados bajan juntos. */
export function guionAscensor(grupos: GrupoPodio[]): GuionAscensor
