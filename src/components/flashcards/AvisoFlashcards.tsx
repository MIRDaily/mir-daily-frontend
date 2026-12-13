'use client'

// «Hoy te tocan N flashcards», en Studio (etapa D3): el total del día y los grupos con algo, cada uno con su
// botón para empezar «Lo de hoy». No sale si no hay nada que hacer, ni sin sesión, ni si falla (un aviso no
// rompe la página). Es de Studio y no del Panel, que es solo de estadísticas.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { supabase } from '@/lib/supabaseBrowser'
import { fetchFlashcardsHoy } from '@/lib/studioFlashcards'
import { resolveColor, resolveIcon } from '@/lib/flashcardTheme'
import { cupoCompartido, rutaLoDeHoy, textoGrupoHoy, textoHoy, type Hoy } from '@/lib/flashcards/hoy'
import { INK } from '@/components/flashcards/ui'

/** En Studio no se llena la portada: los demás están en /flashcards. */
const MAX_GRUPOS = 3

export function AvisoFlashcards({ className = '' }: { className?: string }) {
  const [hoy, setHoy] = useState<Hoy | null>(null)

  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const token = (await supabase.auth.getSession()).data.session?.access_token
        const h = token ? await fetchFlashcardsHoy(token) : null
        if (vivo) setHoy(h)
      } catch {
        /* el aviso es un extra: sin él la página sigue igual */
      }
    })()
    return () => {
      vivo = false
    }
  }, [])

  const aviso = hoy ? textoHoy(hoy) : null
  return (
    // Entra abriendo su hueco, para no empujar de golpe lo que tiene debajo.
    <AnimatePresence>
      {hoy && aviso ? (
        <motion.div
          key="hoy"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className={`overflow-hidden ${className}`}
        >
          {/* El relleno deja sitio a la sombra dura, que el hueco animado recortaría. */}
          <div className="pb-1.5 pr-1">
            <section
              aria-label="Flashcards de hoy"
              className="rounded-2xl bg-white px-4 py-3"
              style={{ border: `2px solid ${INK}`, boxShadow: `3px 3px 0 0 ${INK}` }}
              data-aviso-flashcards={hoy.total}
            >
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FBE7E2]" style={{ border: `2px solid ${INK}` }} aria-hidden>
                  <span className="material-symbols-outlined text-[24px] text-[#2c3e50]">style</span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-black leading-tight text-[#2C3E50]">{aviso.titulo}</p>
                  <p className="text-xs text-[#5F6C78]">{aviso.detalle}</p>
                </div>
              </div>
              <ul className="mt-3 flex flex-col gap-1.5">
                {hoy.grupos.slice(0, MAX_GRUPOS).map((g) => (
                  <li key={g.id}>
                    <Link
                      href={rutaLoDeHoy(g.id)}
                      className="group flex min-h-11 items-center gap-3 rounded-xl border-2 border-[#E4DCD8] px-2.5 py-1.5 transition-colors hover:border-[#2c3e50] focus-visible:border-[#2c3e50]"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: resolveColor(g.color).bg }} aria-hidden>
                        <span className="material-symbols-outlined text-[18px]">{resolveIcon(g.icon)}</span>
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:gap-2">
                        <span className="truncate text-sm font-extrabold text-[#2C3E50]">{g.name}</span>
                        <span className="shrink-0 text-xs text-[#5F6C78]">{textoGrupoHoy(g, cupoCompartido(hoy))}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-sm font-extrabold text-[#2C3E50]">
                        <span className="hidden sm:inline">Estudiar</span>
                        <span className="material-symbols-outlined text-[20px] transition-transform group-hover:translate-x-0.5" aria-hidden>
                          arrow_forward
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {hoy.grupos.length > MAX_GRUPOS ? (
                <p className="mt-2 text-xs font-semibold text-[#5F6C78]">
                  Y {hoy.grupos.length - MAX_GRUPOS} más en{' '}
                  <Link href="/flashcards" className="font-extrabold text-[#2C3E50] underline">
                    Mis flashcards
                  </Link>
                </p>
              ) : null}
            </section>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
