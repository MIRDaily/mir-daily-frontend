/* Colores de gravedad de los diagnósticos del explorador y su leyenda. Vivían con las escenas de
   la Academia anterior; la Academia de ahora trae su propio motor (src/lib/electros/academia-ecg). */

export const SEV_COLOR: Record<'normal' | 'warn' | 'crit', string> = {
  normal: '#8BA888',
  warn: '#C9A24A',
  crit: '#C4655A',
}

/** Qué significa cada color de los puntos de gravedad. */
export const SEV_LEGEND: ReadonlyArray<{ sev: 'normal' | 'warn' | 'crit'; label: string }> = [
  { sev: 'normal', label: 'Benigno' },
  { sev: 'warn', label: 'Requiere manejo' },
  { sev: 'crit', label: 'Grave / urgente' },
]

/** Leyenda compacta de los colores; sin ella los puntos no dicen nada. */
export function SeverityLegend({ className = '' }: { className?: string }) {
  return (
    <ul className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${className}`}>
      {SEV_LEGEND.map((item) => (
        <li key={item.sev} className="flex items-center gap-1.5 text-[10px] font-semibold text-[#7D8A96]">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: SEV_COLOR[item.sev] }}
            aria-hidden
          />
          {item.label}
        </li>
      ))}
    </ul>
  )
}
