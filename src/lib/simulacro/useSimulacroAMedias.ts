'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { discardSimulacro, fetchSimulacroAMedias } from './queries'
import { examenVisto, marcarExamenVisto } from './examen'
import { borrarBorradorLocal, leerBorradorLocal } from './guardado'
import type { ExamenSinTiempo, SimulacroAMediasResumen } from './types'

/** Studio deja aquí el simulacro que hay que continuar y la página lo abre al entrar. */
export const CONTINUAR_STORAGE_KEY = 'mirdaily:simulacro:continuar'

/**
 * El simulacro a medias del usuario: el que sabe el servidor, así que vale en cualquier dispositivo.
 * `terminado`: aquí ya se pulsó «Finalizar» y solo falta que el servidor lo corrija.
 * `sinTiempo`: un examen que se cerró solo al acabarse el tiempo y cuya corrección aún no ha visto.
 */
export function useSimulacroAMedias(userId: string | null) {
  const [resumen, setResumen] = useState<SimulacroAMediasResumen | null>(null)
  const [terminado, setTerminado] = useState(false)
  const [descartando, setDescartando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sinTiempo, setSinTiempo] = useState<ExamenSinTiempo | null>(null)
  const [vuelta, setVuelta] = useState(0)

  // Si la pantalla ya ha dicho otra cosa (lo ha continuado, lo ha terminado), la
  // consulta de la entrada llega tarde y no cuenta.
  const tocadoRef = useRef(false)
  const poner = useCallback(
    (r: SimulacroAMediasResumen | null) => {
      tocadoRef.current = true
      const local = userId ? leerBorradorLocal(localStorage, userId) : null
      setResumen(r)
      setTerminado(r != null && local?.sessionId === r.sessionId && local.terminando)
      setError(null)
    },
    [userId],
  )

  useEffect(() => {
    if (!userId) return
    let vivo = true
    fetchSimulacroAMedias()
      .then(({ active: r, timedOut }) => {
        if (!vivo) return
        setSinTiempo(timedOut && !examenVisto(timedOut.sessionId) ? timedOut : null)
        if (tocadoRef.current) return
        // Lo apuntado aquí de otro simulacro ya cerrado no sirve para nada.
        const local = leerBorradorLocal(localStorage, userId)
        if (local && local.sessionId !== r?.sessionId) borrarBorradorLocal(localStorage, userId)
        poner(r)
      })
      .catch(() => {
        /* el aviso es un extra: sin él la página sigue igual */
      })
    return () => {
      vivo = false
    }
  }, [userId, poner, vuelta])

  /** Vuelve a preguntar al servidor (un examen que se acaba de quedar sin tiempo). */
  const recargar = useCallback(() => {
    tocadoRef.current = false
    setVuelta((v) => v + 1)
  }, [])

  const cerrarSinTiempo = useCallback(() => {
    if (sinTiempo) marcarExamenVisto(sinTiempo.sessionId)
    setSinTiempo(null)
  }, [sinTiempo])

  const descartar = useCallback(async () => {
    if (!resumen) return
    setDescartando(true)
    setError(null)
    try {
      await discardSimulacro(resumen.sessionId)
      if (userId) borrarBorradorLocal(localStorage, userId, resumen.sessionId)
      setResumen(null)
      // Si era un examen y justo se acabó el tiempo, no se ha descartado: se ha corregido.
      if (resumen.exam) recargar()
    } catch {
      setError('No se pudo descartar. Inténtalo otra vez.')
    } finally {
      setDescartando(false)
    }
  }, [resumen, userId, recargar])

  return { resumen, terminado, descartando, error, poner, descartar, sinTiempo, cerrarSinTiempo, recargar }
}
