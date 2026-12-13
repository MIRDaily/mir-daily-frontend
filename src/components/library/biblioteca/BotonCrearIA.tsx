'use client'

// «Crear con IA» dentro de la Biblioteca: el mismo popup que en Studio, con la carpeta ya puesta si se abre
// desde una asignatura o un tema (se puede cambiar). Un solo `useCrearIA` por pantalla: también recoge lo que
// se arrastra a la página, que va al destino de la pantalla.

import { useRef, useState, type ReactNode } from 'react'
import { FORMATOS_ACEPTADOS } from '@/lib/mapas/ia/extract'
import { CapaDocumentoIA, useDocumentoIA } from '@/components/studio/ia/DocumentoIAStudio'
import type { Carpeta } from '@/lib/carpetas/sugerir'

/** Dónde se guardará y cómo se dice: «Reumatología › Vasculitis». */
export type DestinoIA = { carpeta: Carpeta; desde: string }

export function useCrearIA(destino: DestinoIA | null = null, activo = true): { disponible: boolean; elegir: (d?: DestinoIA) => void; capa: ReactNode } {
  const ia = useDocumentoIA(activo)
  const input = useRef<HTMLInputElement>(null)
  const [otro, setOtro] = useState<DestinoIA | null>(null)
  const d = otro ?? destino
  return {
    disponible: ia.disponible,
    elegir: (x) => {
      setOtro(x ?? null)
      input.current?.click()
    },
    capa: ia.disponible ? (
      <>
        <input
          ref={input}
          type="file"
          accept={FORMATOS_ACEPTADOS}
          className="hidden"
          onChange={(e) => {
            ia.recibir(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <CapaDocumentoIA
          ia={{
            ...ia,
            setArchivo: (f) => {
              if (!f) setOtro(null)
              ia.setArchivo(f)
            },
          }}
          carpeta={d?.carpeta ?? null}
          desde={d?.desde ?? null}
        />
      </>
    ) : null,
  }
}

export function BotonIA({ onClick, children = 'Crear con IA', title, className = '' }: { onClick: () => void; children?: ReactNode; title?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#2c3e50] bg-[#E8A598] px-4 py-2 text-sm font-black text-[#2C3E50] shadow-[3px_3px_0_0_#2c3e50] transition-[translate,box-shadow] duration-150 hover:-translate-x-px hover:-translate-y-px hover:shadow-[4px_4px_0_0_#2c3e50] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_0_#2c3e50] motion-reduce:transition-none ${className}`}
    >
      <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
      {children}
    </button>
  )
}
