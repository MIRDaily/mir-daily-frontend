/** Un Lottie de los de LAB/versus, para pintarlo dentro de otro lienzo. */
export class Pelicula {
  /** `colores`: por los que se cambian los de muestra. `traje`: las capas de otra cabeza (los bots). */
  constructor(fichero: unknown, opciones?: { colores?: Record<string, string>; traje?: unknown; medalla?: unknown })
  /** Segundos que dura, y desde cuál se repite. */
  dura: number
  desde: number
  /** Cuándo tiembla la cámara, y con cuánta fuerza. */
  golpes: { t: number; f: number }[]
  /** `c` ya colocado: (0, 0) es la esquina del dibujo. `escala`: píxeles de verdad por unidad. */
  pinta(c: CanvasRenderingContext2D, segundo: number, escala?: number): void
}
