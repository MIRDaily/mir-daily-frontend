import type { LottiePlayer } from 'lottie-web'

export type OpcionesVisita = {
  lottie: LottiePlayer
  logo: HTMLElement
  /** Las ocho letras de «MirDaily», una por elemento. */
  letras: HTMLElement[]
  /** El trazo punteado del logo. */
  costura: SVGPathElement
  tarjeta: HTMLElement
  /** `entera`: ha terminado sola; false si la han cortado. */
  alAcabar?: (entera: boolean) => void
}

export class Visita {
  constructor(opciones: OpcionesVisita)
  prepara(): Promise<unknown>
  /** true si ha salido: puede que no baje el fichero o que se corte antes. */
  empieza(nombre?: string): Promise<boolean>
  apura(): void
  quita(): void
}
