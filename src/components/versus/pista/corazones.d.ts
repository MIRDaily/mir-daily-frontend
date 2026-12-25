export class Corazones {
  constructor(lienzo: HTMLCanvasElement)
  /** Hay algo volando. */
  readonly vivo: boolean
  /**
   * Un corazón que sale de (x, y), en píxeles de pantalla. `mio`: se estampa contra el cristal y avisa con `alGolpe`.
   * Con `sitio` no se pierde: se agrieta, se cierra y vuelve al hueco que diga `sitio` en ese momento; al llegar, `alVolver`.
   */
  lanza(o: { x: number; y: number; r?: number; espera?: number; mio?: boolean; alGolpe?: () => void; sitio?: () => { x: number; y: number; r: number } | null; alVolver?: () => void }): void
  /** Avanza `dt` segundos y pinta. */
  paso(dt: number): void
  limpia(): void
}
