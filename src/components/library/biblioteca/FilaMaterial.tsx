'use client'

// Una fila de tu material, de cualquier tipo, con una sola acción principal: «Repasar N» si hoy toca,
// «Estudiar» si no, «Abrir» en un mapa. El título abre siempre. Mover y papelera, en pequeño a la derecha.
// La usan los temas, la lista única, el buscador de la portada y la papelera.

import Link from 'next/link'
import type { ReactNode, Ref } from 'react'
import { ItemAnimado, Resaltado } from '@/components/ui/movimiento'
import type { Hallado, Material } from '@/lib/material/api'
import { cuantos, rutasMaterial, TIPOS } from '@/lib/material/tipos'

const fecha = (iso: string | null) => {
  const d = iso ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : null
}

const PRINCIPAL =
  'inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border-2 px-3 py-1.5 text-xs font-black transition-[translate,box-shadow,border-color,color] duration-150 motion-reduce:transition-none'
const CON_SOMBRA =
  'border-[#2c3e50] text-[#2C3E50] shadow-[2px_2px_0_0_#2c3e50] hover:-translate-x-px hover:-translate-y-px hover:shadow-[3px_3px_0_0_#2c3e50] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none'
const SUAVE = 'border-[#EAE4E2] bg-white text-[#5F6C78] hover:border-[#2c3e50] hover:text-[#2C3E50]'

export function BotonIcono({ icono, etiqueta, onClick, peligro = false }: { icono: string; etiqueta: string; onClick: () => void; peligro?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      title={etiqueta}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#7D8A96] transition-colors hover:bg-[#F5F1EE] ${peligro ? 'hover:text-[#B04A5E]' : 'hover:text-[#2C3E50]'}`}
    >
      <span className="material-symbols-outlined text-[19px]">{icono}</span>
    </button>
  )
}

const HuecoBoton = () => <span className="hidden w-9 sm:block" aria-hidden />

/** Por qué sale algo cuyo nombre no coincide: dónde aparece lo buscado, por dentro. */
export function EnElTexto({ h, q }: { h: Hallado; q: string }) {
  return (
    <p className="mt-0.5 line-clamp-1 text-[11px] text-[#5F6C78]" title={h.muestra}>
      {h.n > 1 ? <b className="font-black">En {h.n} sitios: </b> : null}
      <Resaltado texto={h.muestra} q={q.split(' ')[0]} />
    </p>
  )
}

export function FilaMaterial({ e, indice = 0, carpeta, q = '', extra, gestion = false, onMover, onPapelera, acciones, ref }: {
  ref?: Ref<HTMLElement>
  e: Material
  indice?: number
  /** Dónde está («Reumatología › Vasculitis»); fuera de su tema. `null`: «Sin clasificar». */
  carpeta?: { nombre: string | null; href: string } | undefined
  /** Lo buscado, ya normalizado, para marcarlo en el título. */
  q?: string
  extra?: ReactNode
  /** Con botones de mover y papelera (o su hueco). */
  gestion?: boolean
  onMover?: () => void
  onPapelera?: () => void
  /** En vez de las acciones de siempre (la papelera: «Recuperar»). */
  acciones?: ReactNode
}) {
  const t = TIPOS[e.tipo]
  const r = rutasMaterial(e)
  const toca = (e.hoy ?? 0) > 0
  return (
    <ItemAnimado
      ref={ref}
      as="li"
      variante="fila"
      indice={indice}
      className="flex flex-col gap-2 rounded-2xl border-2 border-[#EAE4E2] bg-white px-3 py-2.5 transition-colors hover:border-[#2c3e50]/40 sm:flex-row sm:items-center sm:gap-3"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#2c3e50] text-[#2C3E50]" style={{ background: t.fondo }} aria-hidden>
          <span className="material-symbols-outlined text-[21px]">{t.icono}</span>
        </span>
        <div className="min-w-0 flex-1">
          {acciones ? (
            <p className="truncate text-sm font-black text-[#2C3E50]" title={e.titulo}>
              {e.titulo}
            </p>
          ) : (
            <Link href={r.abrir} className="block truncate text-sm font-black text-[#2C3E50] hover:text-[#C97D6F]" title={e.titulo}>
              <Resaltado texto={e.titulo} q={q} />
            </Link>
          )}
          <p className="truncate text-[11px] font-semibold text-[#5F6C78]">
            {[t.nombre, e.elementos !== null ? cuantos(e.elementos, t.unidad) : null, fecha(e.actualizado)].filter(Boolean).join(' · ')}
          </p>
          {extra}
        </div>
      </div>
      {carpeta ? (
        <Link
          href={carpeta.href}
          className={`ml-13 inline-flex max-w-full shrink-0 items-center gap-1 self-start rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors sm:ml-0 sm:w-56 sm:self-center ${
            carpeta.nombre ? 'bg-[#F5F1EE] text-[#5F6C78] hover:text-[#2C3E50]' : 'border border-dashed border-[#C97D6F] bg-[#FCEFEC] text-[#A8574A]'
          }`}
        >
          <span className="inline-flex" aria-hidden>
            <span className="material-symbols-outlined text-[15px]">{carpeta.nombre ? 'folder' : 'inbox'}</span>
          </span>
          <span className="truncate">{carpeta.nombre ?? 'Sin clasificar'}</span>
        </Link>
      ) : null}
      <div className="flex shrink-0 items-center gap-1 pl-13 sm:justify-end sm:pl-0">
        {acciones ?? (
          <>
            {toca && r.estudiar ? (
              <Link href={r.estudiar} className={`${PRINCIPAL} ${CON_SOMBRA} w-[8rem] bg-[#E8A598]`}>
                <span className="material-symbols-outlined text-[17px]">play_arrow</span>
                Repasar {e.hoy}
              </Link>
            ) : (
              <Link href={r.estudiar ?? r.abrir} className={`${PRINCIPAL} ${SUAVE} w-[8rem]`}>
                <span className="material-symbols-outlined text-[17px]">{r.estudiar ? 'school' : 'open_in_new'}</span>
                {r.estudiar ? 'Estudiar' : 'Abrir'}
              </Link>
            )}
            {/* Donde se gestiona (la lista, el tema), el hueco de lo que no se puede: un mazo no tiene carpeta y el
                automático no se borra. Así los botones de todas las filas quedan en columna. */}
            {onMover ? <BotonIcono icono="drive_file_move" etiqueta={`Mover «${e.titulo}» a otra carpeta`} onClick={onMover} /> : gestion ? <HuecoBoton /> : null}
            {onPapelera ? <BotonIcono icono="delete" etiqueta={`Enviar «${e.titulo}» a la papelera`} onClick={onPapelera} peligro /> : gestion ? <HuecoBoton /> : null}
          </>
        )}
      </div>
    </ItemAnimado>
  )
}
