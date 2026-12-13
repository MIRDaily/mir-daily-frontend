'use client'

// «Crear con IA» en Studio: el único botón para sacar material de un documento, al lado de «Hoy». Se pulsa
// para elegir el archivo o se arrastra a cualquier parte de la página. Solo sale si la cuenta tiene IA.

import { useRef } from 'react'
import { FORMATOS_ACEPTADOS } from '@/lib/mapas/ia/extract'
import type { DocumentoIA } from '@/components/studio/ia/DocumentoIAStudio'
import { TIPOS } from '@/lib/material/tipos'

const SALIDAS = [
  { t: TIPOS.mapa, texto: 'Mapa mental' },
  { t: TIPOS.flashcards, texto: 'Flashcards' },
  { t: TIPOS.resumenes, texto: 'Resumen activo' },
]

export function TarjetaCrearIA({ ia, className = '' }: { ia: DocumentoIA; className?: string }) {
  const input = useRef<HTMLInputElement>(null)
  if (!ia.disponible) return null
  return (
    <section className={`flex flex-1 flex-col rounded-3xl border-2 border-[#2c3e50] bg-[#F3C2B8] p-5 shadow-[5px_5px_0_0_#2c3e50] sm:p-6 ${className}`} aria-labelledby="crear-ia-titulo">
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
      <h2 id="crear-ia-titulo" className="flex items-center gap-2 text-2xl leading-tight font-black tracking-tight text-[#2C3E50]">
        <span className="inline-flex" aria-hidden>
          <span className="material-symbols-outlined text-[26px]">auto_awesome</span>
        </span>
        Crear con IA
      </h2>
      <p className="mt-1 text-sm text-[#2C3E50]">De un PDF, un Word o un PowerPoint, lo que elijas:</p>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {SALIDAS.map(({ t, texto }) => (
          <li key={texto} className="inline-flex items-center gap-1 rounded-full bg-white/80 py-1 pr-2.5 pl-2 text-xs font-bold text-[#2C3E50]">
            <span className="inline-flex" aria-hidden>
              <span className="material-symbols-outlined text-[15px]">{t.icono}</span>
            </span>
            {texto}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="mt-4 flex w-full flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-dashed border-[#2c3e50] bg-white px-4 py-3.5 text-[#2C3E50] transition-colors hover:bg-[#FFF8F6]"
      >
        <span className="inline-flex items-center gap-1.5 text-sm font-black">
          <span className="material-symbols-outlined text-[20px]">upload_file</span>
          Elegir un documento
        </span>
        <span className="hidden text-xs text-[#5F6C78] md:inline">o arrástralo a esta página</span>
      </button>
    </section>
  )
}
