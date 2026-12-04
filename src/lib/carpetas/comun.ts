import { SIN_CLASIFICAR, type Carpeta } from './sugerir'

// «Crear desde un documento» (Studio) abre mapa, flashcards y resumen como pestañas de un mismo popup.
// La carpeta que el usuario elige en una vale para las demás: las pestañas en las que no ha elegido nada
// la siguen (no hay que elegirla otra vez en cada una), y en cualquiera se puede cambiar; lo elegido en
// una pestaña es suyo y ya no se mueve aunque luego se elija otra cosa en otra.

/**
 * La carpeta elegida en otra pestaña del popup. `de`: para qué se eligió («el mapa conceptual»), para
 * decirlo bajo la carpeta. Fuera del popup no hay (null/undefined) y todo funciona como siempre.
 */
export type CarpetaComun = { valor: Carpeta | null; de: string | null; elegir: (c: Carpeta) => void }

export type Resuelta = { valor: Carpeta; origen: 'usuario' | 'sugerencia'; heredada: boolean }

/**
 * Qué carpeta se enseña (y se guarda), por orden: lo elegido en esta pestaña; lo elegido en otra; lo
 * que vino sin tocar de un paso anterior (de los ajustes a la revisión); la sugerencia; «Sin clasificar».
 * Lo heredado de otra pestaña es una elección del usuario: se guarda con origen 'usuario'.
 */
export function resolverCarpeta({
  propia,
  tocada,
  comun,
  sugerida,
}: {
  /** Lo elegido aquí, o lo que llegó del paso anterior. */
  propia: Carpeta | null
  /** Si `propia` la eligió el usuario en esta pestaña (en este paso o en el anterior). */
  tocada: boolean
  comun: Carpeta | null | undefined
  sugerida: Carpeta | null | undefined
}): Resuelta {
  if (tocada && propia) return { valor: propia, origen: 'usuario', heredada: false }
  if (comun) return { valor: comun, origen: 'usuario', heredada: true }
  return { valor: propia ?? sugerida ?? SIN_CLASIFICAR, origen: 'sugerencia', heredada: false }
}
