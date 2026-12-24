/* ════════════════════════════════════════════════════════════════════════
   Variantes de pantalla (Ajustes › «Pantallas en prueba»).

   Studio, la Biblioteca, el Panel, la cabecera y los sobres del Daily tienen su
   diseño de siempre (lo de por defecto) y uno nuevo que se enciende desde Ajustes:
   Studio con «Hoy» arriba, la Biblioteca ampliada (accesos por tipo, crear y
   repasar desde el tema, tu material en el buscador), el Panel con mapa (tus asignaturas según lo que
   caen en el MIR y lo que aciertas, con un solo filtro), la cabecera «La
   línea» (más baja, con un borde vivo que se abre en los paneles) y los sobres
   en dibujo animado.

   Vive en localStorage, como las animaciones de Studio y el cursor, así que
   es de este navegador y se lee con useSyncExternalStore.
═══════════════════════════════════════════════════════════════════════════ */
import { useSyncExternalStore } from 'react'

export type PantallaConVariante = 'studio' | 'biblioteca' | 'panel' | 'cabecera' | 'sobres'

const clave = (p: PantallaConVariante) => `mirdaily.pantallaNueva.${p}`
const EVENTO = 'mirdaily:pantalla-nueva'

// Sin localStorage (modo privado) la elección dura lo que la pestaña.
const enMemoria: Record<PantallaConVariante, boolean> = { studio: false, biblioteca: false, panel: false, cabecera: false, sobres: false }

export function pantallaNuevaActiva(p: PantallaConVariante): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(clave(p)) === 'true'
  } catch {
    return enMemoria[p]
  }
}

export function setPantallaNueva(p: PantallaConVariante, valor: boolean) {
  if (typeof window === 'undefined') return
  enMemoria[p] = valor
  try {
    window.localStorage.setItem(clave(p), String(valor))
  } catch {
    /* ver arriba */
  }
  window.dispatchEvent(new Event(EVENTO))
}

function suscribir(alCambiar: () => void): () => void {
  window.addEventListener(EVENTO, alCambiar)
  // `storage` cubre el caso de tenerlo abierto en dos pestañas.
  window.addEventListener('storage', alCambiar)
  return () => {
    window.removeEventListener(EVENTO, alCambiar)
    window.removeEventListener('storage', alCambiar)
  }
}

/** ¿Esta pantalla se enseña con su diseño nuevo? Por defecto, no. */
export function usePantallaNueva(p: PantallaConVariante): boolean {
  return useSyncExternalStore(suscribir, () => pantallaNuevaActiva(p), () => false)
}
