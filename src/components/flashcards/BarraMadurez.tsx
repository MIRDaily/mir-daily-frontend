'use client'

// En qué punto están las tarjetas de un grupo o de un tema, en una barra: aprendiendo, en repaso y maduras; lo
// que queda en gris son las nuevas. Los números los da el servidor (campo `madurez`).

import { ESTADOS, porcentajeMaduras, textoReparto, type RepartoMadurez } from '@/lib/flashcards/madurez'

export function FranjasMadurez({ reparto, total, className = '' }: { reparto: RepartoMadurez; total: number; className?: string }) {
  return (
    <span className={`flex overflow-hidden rounded-full bg-[#EFEAE7] ${className}`}>
      {[...ESTADOS].reverse().map((e) =>
        e.id !== 'nueva' && reparto[e.id] > 0 ? (
          <span key={e.id} className="h-full" style={{ width: `${(reparto[e.id] / Math.max(1, total)) * 100}%`, background: e.fg }} />
        ) : null,
      )}
    </span>
  )
}

/** La barra de una fila, con qué parte está madura y cuántas tarjetas hay. */
export default function BarraMadurez({ reparto, total }: { reparto: RepartoMadurez; total: number }) {
  const pct = porcentajeMaduras(reparto, total)
  return (
    <span className="flex items-center gap-2" title={total > 0 ? textoReparto(reparto) : undefined}>
      <FranjasMadurez reparto={reparto} total={total} className="h-[3px] w-full max-w-[9rem]" />
      <span className="shrink-0 text-[10px] font-bold tabular-nums text-[#B0B8BF]">
        {pct > 0 ? `${pct}% maduras · ` : ''}
        {total}
      </span>
    </span>
  )
}
