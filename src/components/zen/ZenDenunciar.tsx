'use client'

import { useEffect, useState } from 'react'
import { MOTIVOS, type MotivoDenuncia } from '@/lib/zen/api'

const MAX_DETALLE = 300

type Props = {
  nombre: string
  usuario: string | null
  /** Lanza con un mensaje para el usuario si no se pudo. */
  onEnviar: (motivo: MotivoDenuncia, detalle: string) => Promise<void>
  onClose: () => void
}

/** Denunciar a alguien de la sala. Se pinta dentro de la página (sin portal) para que
 *  también se vea en pantalla completa. */
export default function ZenDenunciar({ nombre, usuario, onEnviar, onClose }: Props) {
  const [motivo, setMotivo] = useState<MotivoDenuncia | null>(null)
  const [detalle, setDetalle] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hecha, setHecha] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function enviar() {
    if (!motivo || enviando) return
    setEnviando(true)
    setError(null)
    try {
      await onEnviar(motivo, detalle)
      setHecha(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar la denuncia')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/25 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="zen-denunciar-titulo"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#EAE4E2] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {hecha ? (
          <div className="flex flex-col items-center gap-2 p-7 text-center">
            <span className="material-symbols-outlined text-4xl text-[#6a8a67]">task_alt</span>
            <p id="zen-denunciar-titulo" className="text-lg font-black text-[#2C3E50]">Denuncia enviada</p>
            <p className="text-sm leading-relaxed text-[#5f6c78]">
              Ya no verás a {nombre} ni lo que escriba. Lo revisará una persona del equipo.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-3 rounded-xl bg-[#8BA888] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#739970]"
            >
              Seguir estudiando
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 bg-[#FBEDEA] px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C4655A] text-white">
                <span className="material-symbols-outlined text-[22px]">flag</span>
              </span>
              <div className="min-w-0 flex-1">
                <p id="zen-denunciar-titulo" className="truncate text-base font-black text-[#2C3E50]">
                  Denunciar a {nombre}
                </p>
                {usuario ? <p className="truncate text-xs font-semibold text-[#A0524A]">@{usuario}</p> : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#7D8A96] transition-colors hover:bg-white/70"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-4 p-5">
              <fieldset>
                <legend className="mb-2 text-xs font-semibold text-[#5f6c78]">¿Qué ha pasado?</legend>
                <div className="flex flex-wrap gap-2">
                  {MOTIVOS.map((m) => (
                    <button
                      key={m.clave}
                      type="button"
                      onClick={() => setMotivo(m.clave)}
                      aria-pressed={motivo === m.clave}
                      className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                        motivo === m.clave
                          ? 'border-[#C4655A] bg-[#C4655A] text-white'
                          : 'border-[#EAE4E2] bg-white text-[#2C3E50] hover:border-[#E8A598] hover:bg-[#FBEDEA]'
                      }`}
                    >
                      {m.texto}
                    </button>
                  ))}
                </div>
              </fieldset>

              <label className="block text-xs font-semibold text-[#5f6c78]">
                Cuéntanos más <span className="font-normal">(opcional)</span>
                <textarea
                  value={detalle}
                  onChange={(e) => setDetalle(e.target.value.slice(0, MAX_DETALLE))}
                  rows={2}
                  className="mt-1.5 w-full resize-none rounded-xl border border-[#EAE4E2] bg-[#FAF7F4] px-3 py-2.5 text-sm font-normal text-[#2C3E50] outline-none transition-colors focus:border-[#E8A598] focus:bg-white"
                />
              </label>

              {error ? <p role="alert" className="text-sm font-medium text-[#C4655A]">{error}</p> : null}

              <div className="flex items-end justify-between gap-4">
                <p className="text-[11px] leading-snug text-[#5f6c78]">
                  Se envían sus últimos mensajes de esta sala (10 como mucho), no los tuyos. Esa persona no sabrá
                  quién la ha denunciado.
                </p>
                <button
                  type="button"
                  onClick={() => void enviar()}
                  disabled={!motivo || enviando}
                  className="shrink-0 rounded-xl bg-[#C4655A] px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {enviando ? 'Enviando…' : 'Denunciar'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
