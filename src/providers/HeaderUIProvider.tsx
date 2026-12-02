'use client'

import { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react'

export type HeaderBackAction = {
  /** Texto junto a la flecha, ej. "Minijuegos" */
  label: string
  href: string
  /** Niveles intermedios opcionales, enlazables, entre `label` y `current` */
  trail?: Array<{ label: string; href: string }>
  /** Segundo crumb opcional, ej. "GramSwipe" (la página actual) */
  current?: string
}

type HeaderUIContextValue = {
  blurred: boolean
  setBlurred: (value: boolean) => void
  backAction: HeaderBackAction | null
  setBackAction: (value: HeaderBackAction | null) => void
  /** Oculta la cabecera global entera (pantallas de responder preguntas). */
  hidden: boolean
  setHidden: (value: boolean) => void
}

const HeaderUIContext = createContext<HeaderUIContextValue | null>(null)

export function HeaderUIProvider({ children }: { children: React.ReactNode }) {
  const [blurred, setBlurred] = useState(false)
  const [backAction, setBackAction] = useState<HeaderBackAction | null>(null)
  const [hidden, setHidden] = useState(false)

  const value = useMemo(
    () => ({
      blurred,
      setBlurred,
      backAction,
      setBackAction,
      hidden,
      setHidden,
    }),
    [blurred, backAction, hidden],
  )

  return <HeaderUIContext.Provider value={value}>{children}</HeaderUIContext.Provider>
}

export function useHeaderUI() {
  const context = useContext(HeaderUIContext)
  if (!context) {
    throw new Error('useHeaderUI debe usarse dentro de HeaderUIProvider')
  }
  return context
}

/**
 * Las migas de la cabecera de una pantalla («← Biblioteca / Reumatología / Lupus»), puestas ANTES de pintar.
 * Con un useEffect (como aún hacen otras pantallas) la barra llegaba un fotograma después que la página y
 * la cabecera crecía 53 px empujándolo todo; al salir, lo mismo al revés (medido el 02/12/2026 en la
 * Biblioteca). Aquí la cabecera y la página cambian en el mismo fotograma.
 * `accion` puede ser un objeto nuevo en cada render: lo que cuenta es su contenido. null = sin migas.
 */
export function useMigas(accion: HeaderBackAction | null) {
  const { setBackAction } = useHeaderUI()
  const clave = accion ? JSON.stringify(accion) : null
  useLayoutEffect(() => {
    setBackAction(clave === null ? null : (JSON.parse(clave) as HeaderBackAction))
    return () => setBackAction(null)
  }, [clave, setBackAction])
}

