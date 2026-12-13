'use client'

// «Ver solo…» en la portada de la Biblioteca: tu material por tipo y la papelera. Son accesos a la lista única
// ya filtrada, con otra forma que las píldoras de las asignaturas para que no parezcan dos filtros seguidos.

import Link from 'next/link'
import { NumeroAnimado } from '@/components/ui/movimiento'
import type { Material } from '@/lib/material/api'
import { contarTipos, ETIQUETA_FILTRO, TIPO_DE_FILTRO, TIPOS } from '@/lib/material/tipos'

const ACCESO =
  'group flex min-h-13 items-center gap-1.5 rounded-2xl border-2 border-[#EAE4E2] bg-white px-2.5 py-2 sm:gap-2.5 sm:px-3 transition-[border-color,box-shadow,translate] duration-200 outline-none hover:-translate-x-px hover:-translate-y-px hover:border-[#2c3e50] hover:shadow-[3px_3px_0_0_#2c3e50] focus-visible:border-[#2c3e50] focus-visible:shadow-[3px_3px_0_0_#2c3e50] motion-reduce:transition-none'

function Cuenta({ n }: { n: number | null }) {
  return <span className="ml-auto text-sm font-black text-[#5F6C78] tabular-nums">{n === null ? '–' : <NumeroAnimado valor={n} />}</span>
}

export function AccesosTipo({ datos }: { datos: { elementos: Material[]; papelera: number } | null }) {
  const n = datos ? contarTipos(datos.elementos) : null
  return (
    <nav aria-label="Tu material por tipo" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      {(['mapas', 'flashcards', 'resumenes', 'mazos'] as const).map((f) => {
        const t = TIPOS[TIPO_DE_FILTRO[f]]
        return (
          <Link key={f} href={`/library/lista?tipo=${f}`} className={ACCESO}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#2C3E50]" style={{ background: t.fondo }} aria-hidden>
              <span className="material-symbols-outlined text-[19px]">{t.icono}</span>
            </span>
            <span className="truncate text-sm font-black text-[#2C3E50]">{ETIQUETA_FILTRO[f]}</span>
            <Cuenta n={n ? n[f] : null} />
          </Link>
        )
      })}
      <Link href="/library/papelera" className={ACCESO}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F1EE] text-[#5F6C78]" aria-hidden>
          <span className="material-symbols-outlined text-[19px]">delete</span>
        </span>
        <span className="truncate text-sm font-black text-[#2C3E50]">Papelera</span>
        <Cuenta n={datos?.papelera ?? null} />
      </Link>
    </nav>
  )
}
