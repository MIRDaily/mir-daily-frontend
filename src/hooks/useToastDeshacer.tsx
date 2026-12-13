'use client'

// Aviso de abajo con «Deshacer» durante unos segundos, tras borrar algo que va a la papelera. Se ofrece cuando
// el borrado ya está hecho en el servidor, así que deshacer nunca compite con él.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import UndoDeleteToast from '@/components/studio/UndoDeleteToast'

type Tono = 'neutral' | 'success' | 'error'
type Aviso = { message: string; tone: Tono; visible: boolean; deshacer?: () => Promise<string> }

const MS_DESHACER = 8000
const MS_BIEN = 3000
/** Un error hay que poder leerlo entero («está lleno: borra o mueve alguna…»). */
const MS_ERROR = 7000
const MS_SALIDA = 300

export function useToastDeshacer(): {
  avisar: (message: string, tone?: Tono) => void
  /** `deshacer` hace la vuelta atrás y devuelve lo que se dice después; si lanza, se enseña su mensaje. */
  ofrecerDeshacer: (message: string, deshacer: () => Promise<string>) => void
  toast: ReactNode
} {
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null)
  const parar = () => {
    if (reloj.current) clearTimeout(reloj.current)
    reloj.current = null
  }
  useEffect(() => parar, [])

  const ensenar = useCallback((a: Omit<Aviso, 'visible'>, ms: number) => {
    parar()
    setAviso({ ...a, visible: false })
    requestAnimationFrame(() => setAviso((x) => (x ? { ...x, visible: true } : x)))
    reloj.current = setTimeout(() => {
      setAviso((x) => (x ? { ...x, visible: false } : x))
      reloj.current = setTimeout(() => setAviso(null), MS_SALIDA)
    }, ms)
  }, [])

  const avisar = useCallback((message: string, tone: Tono = 'success') => ensenar({ message, tone }, tone === 'error' ? MS_ERROR : MS_BIEN), [ensenar])
  const ofrecerDeshacer = useCallback(
    (message: string, deshacer: () => Promise<string>) => ensenar({ message, tone: 'neutral', deshacer }, MS_DESHACER),
    [ensenar],
  )

  const alDeshacer = async () => {
    if (!aviso?.deshacer || ocupado) return
    parar()
    setOcupado(true)
    try {
      avisar(await aviso.deshacer())
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo deshacer.', 'error')
    } finally {
      setOcupado(false)
    }
  }

  return {
    avisar,
    ofrecerDeshacer,
    toast: (
      <div role="status" aria-live="polite" data-aviso-papelera>
        {aviso ? (
          <UndoDeleteToast
            message={aviso.message}
            tone={aviso.tone}
            isVisible={aviso.visible}
            {...(aviso.deshacer ? { actionLabel: ocupado ? 'Deshaciendo…' : 'Deshacer', onAction: () => void alDeshacer(), actionDisabled: ocupado } : {})}
          />
        ) : null}
      </div>
    ),
  }
}
