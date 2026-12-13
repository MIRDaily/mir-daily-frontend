'use client'

// El pie de Studio en su diseño nuevo: la Biblioteca (la casa del material) a lo ancho y, al lado, los minijuegos.

import Link from 'next/link'
import { TEXTURA_LOMOS } from '@/components/library/biblioteca/ui'
import { EMPUJE_HOVER, GIRO_HOVER } from '@/components/ui/movimiento'

export function AccesosStudio() {
  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Link
          href="/library"
          className="group relative flex h-full flex-wrap items-center gap-5 overflow-hidden rounded-2xl border-2 border-[#EAE4E2] bg-white p-6 transition-[border-color,box-shadow] duration-200 hover:border-[#2c3e50] hover:shadow-[4px_4px_0_0_#2c3e50]"
        >
          <span className="pointer-events-none absolute inset-0" style={TEXTURA_LOMOS} aria-hidden />
          <span className={`relative inline-flex ${GIRO_HOVER}`} aria-hidden>
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#2c3e50] bg-[#E5F0E3] text-[#2c3e50] shadow-[3px_3px_0_0_#2c3e50]">
              <span className="material-symbols-outlined text-[30px]">local_library</span>
            </span>
          </span>
          <span className="relative min-w-[14rem] flex-1">
            <span role="heading" aria-level={3} className="block text-2xl font-bold text-[#2c3e50]">Biblioteca</span>
            <span className="block text-sm sm:text-base">Todo tu material por asignatura y tema, junto a las guías y las preguntas MIR.</span>
          </span>
          <span className="relative inline-flex items-center gap-1 text-sm font-black text-[#C97D6F]">
            Ir a la Biblioteca
            <span className={EMPUJE_HOVER}>
              <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
            </span>
          </span>
        </Link>
        <Link
          href="/studio/minijuegos"
          className="group flex h-full items-center gap-4 rounded-2xl border-2 border-[#EAE4E2] bg-white p-6 transition-[border-color,box-shadow] duration-200 hover:border-[#2c3e50] hover:shadow-[4px_4px_0_0_#2c3e50]"
        >
          <span className="rounded-xl bg-[#F2EFED] p-3 text-[#2c3e50]" aria-hidden>
            <span className="material-symbols-outlined text-3xl">sports_esports</span>
          </span>
          <span className="min-w-0">
            <span role="heading" aria-level={3} className="block text-xl font-bold text-[#2c3e50]">Minijuegos</span>
            <span className="block text-sm">Repasa jugando: GramSwipe y más</span>
          </span>
        </Link>
    </section>
  )
}
