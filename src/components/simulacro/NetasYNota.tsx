import { formatoNetas, formatoNota } from '@/lib/simulacro/examen'
import type { SimulacroNota } from '@/lib/simulacro/types'

/** Netas y nota de un simulacro corregido, con su explicación. Las calcula el servidor. */
export default function NetasYNota({ resumen, puntuables }: { resumen: SimulacroNota; puntuables: number }) {
  const { netas, nota } = resumen
  if (netas == null) return null
  return (
    <section
      aria-label="Netas y nota"
      className="mb-6 rounded-3xl border-2 border-[#2c3e50] bg-white px-6 py-5"
      style={{ boxShadow: '5px 5px 0 0 #2c3e50' }}
    >
      <div className="grid grid-cols-2 divide-x-2 divide-[#F0EAE6] text-center">
        <div>
          <p className="text-4xl font-black tabular-nums leading-none text-[#2c3e50]">{formatoNetas(netas)}</p>
          <p className="mt-1.5 text-[11px] font-black uppercase tracking-wide text-[#7D8A96]">Netas</p>
        </div>
        <div>
          <p className="text-4xl font-black tabular-nums leading-none text-[#2c3e50]">
            {nota == null ? '—' : formatoNota(nota)}
            {nota == null ? null : <span className="ml-1 text-lg font-bold leading-none text-[#7D8A96]">/ 10</span>}
          </p>
          <p className="mt-1.5 text-[11px] font-black uppercase tracking-wide text-[#7D8A96]">Nota</p>
        </div>
      </div>
      <p className="mt-4 text-center text-xs leading-relaxed text-[#5F6C78]">
        Netas = aciertos − fallos/3; los blancos no restan.{' '}
        {nota == null
          ? 'Sin preguntas que puntúen no hay nota.'
          : `Nota = netas entre ${puntuables === 1 ? 'la pregunta que puntúa' : `las ${puntuables} preguntas que puntúan`}, sobre 10.`}
      </p>
    </section>
  )
}
