'use client'

import type { ReactNode } from 'react'

export interface AccionDialogo {
  texto: string
  onClick: () => void
  /** La de color: hacia donde se quiere llevar (o, en rojo, la que no tiene vuelta). */
  tono?: 'principal' | 'peligro'
  ocupada?: boolean
}

/** Los avisos del simulacro (salir, otro a medias, seguido en otro sitio). Tocar fuera = `onFuera`. */
export default function DialogoSimulacro({
  icono,
  colorIcono = '#C4655A',
  titulo,
  children,
  acciones,
  onFuera,
}: {
  icono: string
  colorIcono?: string
  titulo: string
  children: ReactNode
  acciones: AccionDialogo[]
  onFuera?: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#2c3e50]/45 p-4 backdrop-blur-sm"
      onClick={onFuera}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="w-full max-w-md rounded-3xl border-2 border-[#2c3e50] bg-white p-6"
        style={{ boxShadow: '7px 7px 0 0 #2c3e50' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-center gap-2">
          <span className="material-symbols-outlined text-2xl" style={{ color: colorIcono }}>
            {icono}
          </span>
          <p className="text-base font-black text-[#2C3E50]">{titulo}</p>
        </div>
        <div className="text-sm leading-relaxed text-[#5F6C78]">{children}</div>
        <div className="mt-5 flex flex-col gap-3 empty:hidden sm:flex-row">
          {acciones.map((a) => (
            <button
              key={a.texto}
              type="button"
              onClick={a.onClick}
              disabled={a.ocupada}
              className={`flex-1 rounded-2xl border-2 px-4 py-3 text-sm transition-transform disabled:opacity-60 ${
                a.tono
                  ? `border-[#2c3e50] font-black text-white hover:-translate-y-0.5 ${a.tono === 'peligro' ? 'bg-[#C4655A]' : 'bg-[#E8A598]'}`
                  : 'border-[#EAE4E2] bg-white font-bold text-[#7D8A96] hover:border-[#2c3e50] hover:text-[#2C3E50]'
              }`}
              style={a.tono ? { boxShadow: '4px 4px 0 0 #2c3e50' } : undefined}
            >
              {a.texto}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
