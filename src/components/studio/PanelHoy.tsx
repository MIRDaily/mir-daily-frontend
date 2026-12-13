'use client'

// «Hoy», arriba del todo en Studio (tanda 11): lo que toca repasar de flashcards, resúmenes y mazos en un
// solo sitio, en vez de un aviso por cada cosa. Cada fila empieza por el grupo que más tiene y deja elegir
// otro: cada grupo se repasa en su propia sesión. Si no hay nada, lo dice en una línea. Si falla, no sale.

import Link from 'next/link'
import { StickerCard } from '@/components/ui/sticker'
import { Esqueleto, NumeroAnimado } from '@/components/ui/movimiento'
import { useCargaRecordada } from '@/hooks/useMemoriaDePestana'
import { cargarHoy, type GrupoDeHoy, type HoyDe, type HoyMaterial, type TipoMaterial } from '@/lib/material/api'
import { cuantos, rutasMaterial, TIPOS } from '@/lib/material/tipos'

const FILAS: { tipo: Exclude<TipoMaterial, 'mapa'>; clave: keyof HoyMaterial; unidad: [string, string]; alDia: string }[] = [
  { tipo: 'flashcards', clave: 'flashcards', unidad: ['flashcard', 'flashcards'], alDia: 'Flashcards al día' },
  { tipo: 'resumenes', clave: 'resumenes', unidad: ['párrafo de resumen', 'párrafos de resumen'], alDia: 'Resúmenes al día' },
  { tipo: 'mazo', clave: 'mazos', unidad: ['pregunta de tus mazos', 'preguntas de tus mazos'], alDia: 'Mazos al día' },
]
/** Los demás están a un clic, en la Biblioteca. */
const MAX_GRUPOS = 3

const rutaHoy = (tipo: TipoMaterial, g: GrupoDeHoy) => rutasMaterial({ tipo, id: g.id, elementos: 1, hoy: g.hoy }).estudiar ?? '/library/lista'

/** La hoja del calendario: mes arriba y día grande. */
function HojaDelDia() {
  const d = new Date()
  return (
    <span className="flex h-16 w-16 shrink-0 -rotate-3 flex-col overflow-hidden rounded-2xl border-2 border-[#2c3e50] bg-white text-center shadow-[3px_3px_0_0_#2c3e50]" aria-hidden suppressHydrationWarning>
      <span className="border-b-2 border-[#2c3e50] bg-[#E8A598] py-0.5 text-[10px] leading-none font-black tracking-widest text-[#2c3e50] uppercase" suppressHydrationWarning>
        {d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}
      </span>
      <span className="flex flex-1 items-center justify-center text-[1.7rem] leading-none font-black text-[#2C3E50] tabular-nums" suppressHydrationWarning>
        {d.getDate()}
      </span>
    </span>
  )
}

function FilaHoy({ tipo, unidad, alDia, hoy }: { tipo: Exclude<TipoMaterial, 'mapa'>; unidad: [string, string]; alDia: string; hoy: HoyDe }) {
  const t = TIPOS[tipo]
  const hay = hoy.total > 0 && hoy.grupos.length > 0
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t-2 border-dashed border-[#EAE4E2] py-4 sm:flex-nowrap" data-hoy={tipo}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#2c3e50] text-[#2C3E50]" style={{ background: hay ? t.fondo : '#F5F1EE' }} aria-hidden>
        <span className="material-symbols-outlined text-[24px]">{hay ? t.icono : 'check'}</span>
      </span>
      <div className="min-w-[12rem] flex-1 sm:min-w-0">
        <p className={`text-base leading-tight font-black ${hay ? 'text-[#2C3E50]' : 'text-[#5F6C78]'}`}>{hay ? cuantos(hoy.total, unidad) : alDia}</p>
        {hay ? (
          <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Empezar por un grupo">
            {hoy.grupos.slice(0, MAX_GRUPOS).map((g) => (
              <li key={g.id} className="max-w-full">
                <Link
                  href={rutaHoy(tipo, g)}
                  className="flex max-w-full items-center gap-1.5 rounded-full border-2 border-[#EAE4E2] bg-white py-1 pr-1.5 pl-3 text-xs font-bold text-[#5F6C78] transition-colors hover:border-[#2c3e50] hover:text-[#2C3E50]"
                  title={`Repasar solo «${g.titulo}»`}
                >
                  <span className="truncate">{g.titulo}</span>
                  <span className="shrink-0 rounded-full px-1.5 text-[11px] leading-5 font-black text-[#2C3E50] tabular-nums" style={{ background: t.fondo }}>
                    {g.hoy}
                  </span>
                </Link>
              </li>
            ))}
            {hoy.grupos.length > MAX_GRUPOS ? (
              <li className="self-center text-xs font-bold text-[#5F6C78]">
                <Link href="/library/lista" className="underline">
                  y {hoy.grupos.length - MAX_GRUPOS} más
                </Link>
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>
      {hay ? (
        <Link
          href={rutaHoy(tipo, hoy.grupos[0])}
          title={`Empieza por «${hoy.grupos[0].titulo}»`}
          aria-label={`Empezar con ${cuantos(hoy.total, unidad)}`}
          className="ml-auto inline-flex min-h-11 w-[calc(100%-3.75rem)] shrink-0 items-center justify-center gap-1 rounded-xl sm:w-auto border-2 border-[#2c3e50] bg-[#E8A598] py-2 pr-4 pl-3 text-sm font-black text-[#2C3E50] shadow-[3px_3px_0_0_#2c3e50] transition-[translate,box-shadow] duration-150 hover:-translate-x-px hover:-translate-y-px hover:shadow-[4px_4px_0_0_#2c3e50] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_0_#2c3e50] motion-reduce:transition-none"
        >
          <span className="material-symbols-outlined text-[20px]">play_arrow</span>
          Empezar
        </Link>
      ) : null}
    </li>
  )
}

export function PanelHoy({ className = '' }: { className?: string }) {
  const { datos, error } = useCargaRecordada('studio:hoy', cargarHoy)
  if (error && !datos) return null
  const total = datos ? datos.flashcards.total + datos.resumenes.total + datos.mazos.total : 0
  return (
    <StickerCard as="section" className={`flex flex-col px-5 pt-5 pb-1 sm:px-6 ${className}`} depth={5}>
      <div className="flex items-center gap-4 pb-5">
        <HojaDelDia />
        <div className="min-w-0">
          <h2 className="text-2xl leading-tight font-black tracking-tight text-[#2C3E50]">Hoy</h2>
          <p className="text-sm text-[#5F6C78]" aria-live="polite">
            {!datos ? (
              'Mirando qué te toca…'
            ) : total > 0 ? (
              <>
                Te {total === 1 ? 'toca' : 'tocan'} <NumeroAnimado valor={total} className="align-bottom font-black text-[#2C3E50]" /> {total === 1 ? 'repaso' : 'repasos'}. Empieza por donde quieras.
              </>
            ) : (
              'Estás al día: no te queda nada por repasar.'
            )}
          </p>
        </div>
      </div>
      <ul className="flex flex-1 flex-col justify-around" aria-label="Lo que toca hoy">
        {FILAS.map((f) =>
          datos ? (
            <FilaHoy key={f.tipo} tipo={f.tipo} unidad={f.unidad} alDia={f.alDia} hoy={datos[f.clave]} />
          ) : (
            <li key={f.tipo} className="flex items-center gap-4 border-t-2 border-dashed border-[#EAE4E2] py-4" aria-hidden>
              <Esqueleto className="h-11 w-11 shrink-0 rounded-xl" />
              <span className="flex flex-1 flex-col gap-2">
                <Esqueleto className="h-4 w-40" />
                <Esqueleto className="h-5 w-3/4" />
              </span>
            </li>
          ),
        )}
      </ul>
    </StickerCard>
  )
}
