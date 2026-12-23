'use client'

import Link from 'next/link'
import { Fragment } from 'react'
import { usePathname } from 'next/navigation'
import { pasosDe } from '@/components/cabecera/datos'
import type { HeaderBackAction } from '@/providers/HeaderUIProvider'

/**
 * La ruta, en la primera fila de la página: con «La línea» ya no va dentro de la cabecera. Al bajar pasa a
 * la barra (CabeceraLinea). En móvil no sale: allí la lleva siempre la barra.
 *
 * Aparte de CabeceraLinea, y con clases de Tailwind, para que ocupe su sitio desde el principio: la
 * cabecera se descarga después y, si la fila llegara con ella, empujaría la página.
 */
export default function RutaPagina({ volver }: { volver: HeaderBackAction }) {
  const { pasos, aqui } = pasosDe(volver, usePathname())
  const padre = pasos[pasos.length - 1]
  return (
    <nav aria-label="Dónde estás" className="mx-auto hidden h-[46px] max-w-[calc(80rem+48px)] items-center gap-[9px] px-6 pt-3.5 text-sm font-medium text-[#5B6874] min-[900px]:flex">
      <Link href={padre.href} aria-label={`Volver a ${padre.label}`} className="group -ml-1.5 grid size-8 shrink-0 place-items-center rounded-full text-[#2C3E50] transition-colors hover:bg-[#F2ECE7]">
        <span aria-hidden className="block leading-none transition-transform group-hover:-translate-x-0.5">
          <span className="material-symbols-outlined block" style={{ fontSize: 20 }}>arrow_back</span>
        </span>
      </Link>
      {pasos.map((p, i) => (
        <Fragment key={p.href}>
          <Link href={p.href} className="shrink-0 transition-colors hover:text-[#2C3E50]">{p.label}</Link>
          {(aqui || i < pasos.length - 1) && <span aria-hidden className="text-[#C3BAB3]">/</span>}
        </Fragment>
      ))}
      {aqui && <b aria-current="page" title={aqui} className="min-w-0 truncate font-semibold text-[#2C3E50]">{aqui}</b>}
    </nav>
  )
}
