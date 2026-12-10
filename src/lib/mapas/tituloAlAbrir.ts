/* ════════════════════════════════════════════════════════════════════════
   El título del mapa que se acaba de abrir desde la lista.

   La pantalla de carga de un mapa («Abriendo el mapa») enseña su título
   debajo, como en la app. Pero el título llega con el propio mapa, justo
   cuando la carga ya se va: por eso la tarjeta de la lista lo deja aquí al
   pulsarla, y la página del mapa lo lee al entrar.
═══════════════════════════════════════════════════════════════════════════ */
const CLAVE = 'mirdaily.mapa.tituloAlAbrir'

export function recordarTituloMapa(id: string, titulo: string) {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify({ id, titulo }))
  } catch {
    /* Sin sessionStorage, la carga sale sin título. */
  }
}

export function leerTituloMapaAbierto(id: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(CLAVE)
    if (!raw) return null
    const dato = JSON.parse(raw) as { id?: unknown; titulo?: unknown }
    if (dato.id !== id || typeof dato.titulo !== 'string') return null
    return dato.titulo.trim() || null
  } catch {
    return null
  }
}
