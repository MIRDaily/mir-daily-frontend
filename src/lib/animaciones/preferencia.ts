/* ════════════════════════════════════════════════════════════════════════
   Ajuste «Animaciones nuevas de Studio».

   Encendido (lo de por defecto): al generar un simulacro, al abrir un mapa y
   al empezar a estudiar un mazo salen las animaciones dibujadas que vienen
   de la app (hoja del MIR, mapa que se dibuja, baraja que se mezcla).
   Apagado: las pantallas de carga de siempre, que siguen en el código tal
   cual estaban (`SimulacroTransition`, el texto de los mapas y
   `GooFissionLoader`).

   Vive en localStorage, como el cursor de marca y los tutoriales, así que
   se lee con useSyncExternalStore.
═══════════════════════════════════════════════════════════════════════════ */
import { useSyncExternalStore } from 'react'

const CLAVE = 'mirdaily.animacionesNuevasStudio'
const EVENTO = 'mirdaily:animaciones-nuevas-studio'

// Sin localStorage (modo privado) la preferencia vive solo en memoria y dura
// lo que la pestaña.
let enMemoria = true

export function animacionesNuevasActivas(): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(CLAVE) !== 'false'
  } catch {
    return enMemoria
  }
}

export function setAnimacionesNuevas(valor: boolean) {
  if (typeof window === 'undefined') return
  enMemoria = valor
  try {
    window.localStorage.setItem(CLAVE, String(valor))
  } catch {
    /* ver arriba */
  }
  window.dispatchEvent(new Event(EVENTO))
}

export function subscribeAnimacionesNuevas(alCambiar: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(EVENTO, alCambiar)
  // `storage` cubre el caso de tenerlo abierto en dos pestañas.
  window.addEventListener('storage', alCambiar)
  return () => {
    window.removeEventListener(EVENTO, alCambiar)
    window.removeEventListener('storage', alCambiar)
  }
}

export function useAnimacionesNuevas(): boolean {
  return useSyncExternalStore(subscribeAnimacionesNuevas, animacionesNuevasActivas, () => true)
}

/** El sistema pide no animar («reducir movimiento»). */
export function prefiereQuieto(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
