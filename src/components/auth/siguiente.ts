/**
 * Adónde volver tras entrar (`?next=`). Solo rutas propias: empieza por una
 * barra que no va seguida de otra ni de una contrabarra (los navegadores
 * leen `/\otra-web.com` como `//otra-web.com`), sin contrabarras ni espacios
 * en ninguna parte, y nunca de vuelta a /auth.
 */
export function validaSiguiente(next: string | null | undefined): string | null {
  if (!next) return null
  if (!/^\/(?![/\\])/.test(next)) return null
  if (/[\\\s]/.test(next)) return null
  if (next === '/auth' || next.startsWith('/auth/') || next.startsWith('/auth?')) return null
  return next
}
