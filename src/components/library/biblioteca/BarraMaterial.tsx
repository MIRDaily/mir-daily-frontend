'use client'

// La misma barra en las páginas de mapas, flashcards, resúmenes y mazos: se salta de una a otra, o a todo junto (la lista
// única de la Biblioteca), sin volver a Studio. Solo con la Biblioteca ampliada (Ajustes › «Pantallas en prueba»).

import Link from 'next/link'
import { useMaterial } from '@/components/library/biblioteca/useMaterial'
import { NumeroAnimado } from '@/components/ui/movimiento'
import { contarTipos, ETIQUETA_FILTRO, FILTROS_TIPO, TIPO_DE_FILTRO, TIPOS, type FiltroTipo } from '@/lib/material/tipos'
import { usePantallaNueva } from '@/lib/variantes'

const rutaDe = (f: FiltroTipo) => (f === 'todo' ? '/library/lista' : TIPOS[TIPO_DE_FILTRO[f]].pagina)

export function BarraMaterial({ actual, className = '' }: { actual: Exclude<FiltroTipo, 'todo'>; className?: string }) {
  const nueva = usePantallaNueva('biblioteca')
  const { datos } = useMaterial(nueva)
  if (!nueva) return null
  const n = datos ? contarTipos(datos.elementos) : null
  return (
    <nav aria-label="Tu material" className={`no-scrollbar flex gap-2 overflow-x-auto pb-1 ${className}`}>
      {FILTROS_TIPO.map((f) => {
        const aqui = f === actual
        return (
          <Link
            key={f}
            href={rutaDe(f)}
            aria-current={aqui ? 'page' : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 px-4 py-1.5 text-sm font-extrabold transition-colors duration-200 ${
              aqui ? 'border-[#2C3E50] bg-[#2C3E50] text-white' : 'border-[#EAE4E2] bg-white text-[#5F6C78] hover:border-[#2c3e50] hover:text-[#2C3E50]'
            }`}
          >
            {ETIQUETA_FILTRO[f]}
            <span className={`inline-flex min-w-[2.2em] justify-center rounded-full px-1.5 text-[11px] leading-[1.15rem] font-black ${aqui ? 'bg-white/20' : 'bg-[#F5F1EE]'}`}>
              {n ? <NumeroAnimado valor={n[f]} /> : '–'}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
