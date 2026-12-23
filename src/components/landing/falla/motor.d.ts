/** Las secciones a las que lleva el menú. */
export type SeccionFalla = 'inicio' | 'funciona' | 'dia' | 'planes' | 'dudas'

export type MotorFalla = {
  /** Baja hasta una sección. Con `foco`, deja ahí el foco del teclado. */
  va: (seccion: SeccionFalla, foco?: boolean) => void
  /** El telón: el punto del botón se come la pantalla. Termina cuando está cubierta. */
  sale: (evento: { currentTarget: Element; clientX: number; clientY: number }) => Promise<void>
  /** Lo para todo y suelta los oyentes. */
  quita: () => void
}

export function monta(caja: HTMLElement, telon: HTMLElement): MotorFalla
