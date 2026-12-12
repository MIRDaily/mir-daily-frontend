'use client'

// «Tienes un simulacro a medias: continuar / descartar». Sale en el creador y en Studio, también en un
// dispositivo distinto del que lo empezó (lo dice el servidor).

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { haceCuanto } from '@/lib/carpetas/dominio'
import { CONTINUAR_STORAGE_KEY, useSimulacroAMedias } from '@/lib/simulacro/useSimulacroAMedias'
import type { SimulacroAMediasResumen } from '@/lib/simulacro/types'

const INK = '#2c3e50'
const BOTON =
  'inline-flex min-h-10 items-center justify-center rounded-xl border-2 border-[#2c3e50] px-3.5 py-2 text-sm font-extrabold text-[#2c3e50] transition-transform hover:-translate-y-px disabled:opacity-60 disabled:hover:translate-y-0'

type Props = {
  resumen: SimulacroAMediasResumen | null
  terminado: boolean
  /** Abriéndolo o descartándolo. */
  ocupado?: boolean
  error?: string | null
  onContinuar: () => void
  onDescartar: () => void
  className?: string
}

export default function SimulacroAMedias({ resumen, className = '', ...resto }: Props) {
  return (
    // Entra abriendo su hueco, para no empujar de golpe lo que tiene debajo.
    <AnimatePresence>
      {resumen ? (
        <motion.div
          key={resumen.sessionId}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className={`overflow-hidden ${className}`}
        >
          <Tarjeta resumen={resumen} {...resto} />
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

function Tarjeta({ resumen, terminado, ocupado, error, onContinuar, onDescartar }: Props & { resumen: SimulacroAMediasResumen }) {
  const [confirmando, setConfirmando] = useState(false)
  const cuando = haceCuanto(resumen.updatedAt)
  const hasta = new Date(resumen.expiresAt).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    // El relleno deja sitio a la sombra dura, que el hueco animado recortaría.
    <div className="pb-1.5 pr-1">
      <section
        aria-label="Simulacro a medias"
        className="flex flex-wrap items-center gap-x-3 gap-y-3 rounded-2xl bg-white px-4 py-3"
        style={{ border: `2px solid ${INK}`, boxShadow: `3px 3px 0 0 ${INK}` }}
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FBE7E2]" style={{ border: `2px solid ${INK}` }} aria-hidden>
          <span className="material-symbols-outlined text-[24px] text-[#2c3e50]">{terminado ? 'task_alt' : 'pending_actions'}</span>
        </span>
        <div className="min-w-[14rem] flex-1">
          <p className="text-base font-black leading-tight text-[#2C3E50]">
            {confirmando
              ? '¿Descartar este simulacro?'
              : terminado
                ? 'Tienes un simulacro terminado sin corregir'
                : 'Tienes un simulacro a medias'}
          </p>
          <p className="text-xs text-[#5F6C78]">
            {confirmando
              ? 'Lo que respondiste cuenta en tus estadísticas, pero no podrás continuarlo ni entrará en el historial.'
              : terminado
                ? `${resumen.total} preguntas. No llegó a corregirse por la conexión: ábrelo y verás el resultado.`
                : `${resumen.answered} de ${resumen.total} respondidas · ${
                    resumen.mode === 'deferred' ? 'corrección al final' : 'corrección inmediata'
                  }${cuando ? ` · ${cuando}` : ''} · se guarda hasta el ${hasta}`}
          </p>
          {error ? (
            <p role="alert" className="mt-1 text-xs font-bold text-[#B5483C]">
              {error}
            </p>
          ) : null}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {confirmando ? (
            <>
              <button type="button" className={`${BOTON} bg-white`} onClick={() => setConfirmando(false)} disabled={ocupado}>
                No
              </button>
              <button type="button" className={`${BOTON} bg-[#C4655A] text-white`} onClick={onDescartar} disabled={ocupado}>
                {ocupado ? 'Descartando…' : 'Sí, descartar'}
              </button>
            </>
          ) : (
            <>
              {terminado ? null : (
                <button type="button" className={`${BOTON} bg-white`} onClick={() => setConfirmando(true)} disabled={ocupado}>
                  Descartar
                </button>
              )}
              <button
                type="button"
                className={`${BOTON} bg-[#E8A598]`}
                style={{ boxShadow: `2px 2px 0 0 ${INK}` }}
                onClick={onContinuar}
                disabled={ocupado}
              >
                {ocupado ? 'Abriendo…' : terminado ? 'Ver resultado' : 'Continuar'}
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  )
}

/** En Studio: continuar lleva a la página del simulacro, que lo abre sola. */
export function AvisoSimulacroAMedias({ userId, className = '' }: { userId: string | null; className?: string }) {
  const router = useRouter()
  const { resumen, terminado, descartando, error, descartar } = useSimulacroAMedias(userId)
  const [abriendo, setAbriendo] = useState(false)
  return (
    <SimulacroAMedias
      resumen={resumen}
      terminado={terminado}
      ocupado={descartando || abriendo}
      error={error}
      onDescartar={() => void descartar()}
      onContinuar={() => {
        if (!resumen) return
        setAbriendo(true)
        try {
          sessionStorage.setItem(CONTINUAR_STORAGE_KEY, resumen.sessionId)
        } catch {
          /* sin almacenamiento, la página enseña este mismo aviso */
        }
        router.push('/studio/simulacro')
      }}
      className={className}
    />
  )
}
