'use client'

// Cabecera de una asignatura: en qué punto está cada tarjeta (nueva, aprendiendo, en repaso o madura) y
// cuántas se fallaron la última vez, que es otra pregunta: una fallada está aprendiéndose otra vez.

import { STATUS_TONE } from '@/components/studio/deckUi'
import { FranjasMadurez } from '@/components/flashcards/BarraMadurez'
import { ESTADOS, porcentajeMaduras, type RepartoMadurez } from '@/lib/flashcards/madurez'

export default function SubjectSummary({
  madurez,
  falladas,
  total,
}: {
  madurez: RepartoMadurez
  /** Las que no te sabías en el último repaso. */
  falladas: number
  total: number
}) {
  const pct = porcentajeMaduras(madurez, total)

  return (
    <section aria-label="Estado de las tarjetas" className="flex flex-col gap-3 rounded-3xl border-2 border-[#E4DCD8] bg-white px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[11px] font-black uppercase tracking-[0.16em] text-[#7D8A96]/70">Tus tarjetas</span>
        <FranjasMadurez reparto={madurez} total={total} className="h-1.5 min-w-[6rem] flex-1" />
        <span className="text-xs font-bold tabular-nums text-[#7D8A96]">{pct}% maduras</span>
        {falladas > 0 ? (
          <span
            className="rounded-lg border px-2 py-0.5 text-[11px] font-black tabular-nums"
            style={{ color: STATUS_TONE.failed.fg, background: STATUS_TONE.failed.bg, borderColor: STATUS_TONE.failed.border }}
            title="No te las sabías la última vez"
          >
            {falladas} {falladas === 1 ? 'fallada' : 'falladas'}
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ESTADOS.map((e) => (
          <div
            key={e.id}
            className="flex items-center gap-1.5 rounded-2xl border px-2.5 py-2 sm:gap-2 sm:px-3"
            style={{ background: e.bg, borderColor: e.border }}
            title={e.explicacion}
          >
            <span className="material-symbols-outlined text-lg" style={{ color: e.fg }} aria-hidden>
              {e.icon}
            </span>
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="text-base font-black tabular-nums" style={{ color: e.fg }}>
                {madurez[e.id]}
              </span>
              <span className="truncate text-[10px] font-bold uppercase text-[#7D8A96]/80 sm:tracking-wide">{e.plural}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
