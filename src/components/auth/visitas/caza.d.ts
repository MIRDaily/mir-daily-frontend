type Rect = { x0: number; x1: number; y0: number; y1: number }

export type OpcionesCaza = {
  /** La tarjeta y el logo, en px de la lluvia: por detrás se cruza y se esconden. `yt`, borde de arriba de la tarjeta. */
  obstaculo: () => (Rect & { yt: number; logo: Rect }) | null
  /** Le acaban de pasar por detrás al logo. */
  alLogo?: () => void
  /** Se han ido los dos de la pantalla. */
  alTerminar?: () => void
  /** Para repetir la misma caza. */
  semilla?: number
  zIndex?: number
}

export class Caza {
  constructor(contenedor: HTMLElement, opciones: OpcionesCaza)
  empieza(): void
  /** Vienen ahora. false si no pueden (ya están, o la pantalla no tiene tamaño). */
  llega(): boolean
  pausa(si: boolean): void
  apura(): void
  quita(): void
}
