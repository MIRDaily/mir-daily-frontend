import { useEffect, useRef } from 'react'

/**
 * `?borrador=<id>` (el aviso de Studio o la notificación): llama una vez a `abrir` con el id en cuanto hay
 * usuario, y quita el parámetro para que recargar no lo vuelva a abrir.
 */
export function useBorradorDeURL(usuario: string | null, abrir: (id: string) => void) {
  const hecho = useRef(false)
  const f = useRef(abrir)
  useEffect(() => {
    f.current = abrir
  })
  useEffect(() => {
    if (!usuario || hecho.current) return
    hecho.current = true
    const url = new URL(window.location.href)
    const id = url.searchParams.get('borrador')
    if (!id) return
    url.searchParams.delete('borrador')
    window.history.replaceState(window.history.state, '', url)
    f.current(id)
  }, [usuario])
}
