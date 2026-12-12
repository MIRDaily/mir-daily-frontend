import { useCallback, useEffect, useRef, useState } from 'react'
import { anotarReserva, cancelarGeneracion, nuevaGeneracion, type Generacion } from '@/lib/ia/creditos'
import { refrescarTrabajos } from '@/lib/ia/trabajos'

/**
 * La generación en marcha de un diálogo de «Crear con IA»: su cobro, su señal y «Cancelar».
 *
 * Con un trabajo del servidor (`trabajoId`), en cuanto el servidor dice que lo tiene (`enServidor`) el
 * diálogo se puede cerrar: la generación termina sola y sale en los avisos de Studio y de su lista. Sin él
 * (un servidor anterior, o apagado), cerrar sigue cortándola.
 */
export function useGeneracionIA() {
  const abortRef = useRef<AbortController | null>(null)
  const genRef = useRef<Generacion | null>(null)
  const [enServidor, setEnServidor] = useState(false)
  const [cancelando, setCancelando] = useState(false)

  useEffect(
    () => () => {
      abortRef.current?.abort()
      // Queda en marcha sin nadie mirando: que los avisos se enteren ya.
      if (genRef.current?.enServidor) setTimeout(() => void refrescarTrabajos(), 500)
    },
    [],
  )

  const empezar = useCallback((precio: number | null, trabajoId?: string | null) => {
    const ctl = new AbortController()
    const gen = nuevaGeneracion(precio, trabajoId ?? null)
    abortRef.current = ctl
    genRef.current = gen
    setEnServidor(false)
    setCancelando(false)
    return { ctl, gen }
  }, [])

  /** Para el `onEvento` del streaming (los eventos «reserva» y «trabajo»). */
  const anotar = useCallback((e: Parameters<typeof anotarReserva>[1]) => {
    anotarReserva(genRef.current, e)
    if (genRef.current?.enServidor) setEnServidor(true)
  }, [])

  /** Al acabar (bien o mal): ya no hay nada en marcha. */
  const terminar = useCallback(() => {
    abortRef.current = null
    genRef.current = null
    setEnServidor(false)
    setCancelando(false)
  }, [])

  const cancelar = useCallback(async () => {
    setCancelando(true)
    const r = await cancelarGeneracion(genRef.current, () => abortRef.current?.abort())
    setCancelando(false)
    return r
  }, [])

  return { enServidor, cancelando, empezar, anotar, terminar, cancelar }
}
