'use client'

import { useEffect, useMemo, useState } from 'react'
import { buscarDentro, type Hallado, type Material } from '@/lib/material/api'
import { coincide } from '@/lib/material/tipos'
import { normalizar } from '@/lib/carpetas/sugerir'

const MIN = 3
const ESPERA_MS = 300
const NADA: Map<string, Hallado> = new Map()

/**
 * Dónde aparece lo buscado DENTRO de tu material (el texto de los mapas, las tarjetas, los párrafos y las preguntas
 * de tus mazos): id → en cuántas piezas y un trozo. Lo busca el servidor, un momento después de dejar de escribir.
 * Si falla, vacío: se sigue encontrando por el nombre.
 */
export function useBuscarDentro(q: string, activo = true): Map<string, Hallado> {
  const pedida = activo && q.length >= MIN ? q : ''
  const [r, setR] = useState<{ q: string; m: Map<string, Hallado> }>({ q: '', m: NADA })
  useEffect(() => {
    if (!pedida) return
    const corte = new AbortController()
    const t = setTimeout(() => {
      buscarDentro(pedida, corte.signal).then(
        (l) => setR({ q: pedida, m: new Map(l.map((h) => [h.id, h])) }),
        () => {},
      )
    }, ESPERA_MS)
    return () => {
      clearTimeout(t)
      corte.abort()
    }
  }, [pedida])
  // Mientras llega lo de la búsqueda nueva, nada de la anterior.
  return pedida && r.q === pedida ? r.m : NADA
}

/** Lo que coincide: por su nombre (y lo que diga `tambien`) primero; después, lo que solo coincide por dentro. */
export function useMaterialBuscado(elementos: Material[], q: string, dentro: Map<string, Hallado>, tambien?: (e: Material) => string): Material[] {
  return useMemo(() => {
    if (!q) return elementos
    const porNombre: Material[] = []
    const porDentro: Material[] = []
    for (const e of elementos) {
      if (coincide(normalizar(`${e.titulo} ${tambien?.(e) ?? ''}`), q)) porNombre.push(e)
      else if (dentro.has(e.id)) porDentro.push(e)
    }
    return [...porNombre, ...porDentro]
  }, [elementos, q, dentro, tambien])
}
