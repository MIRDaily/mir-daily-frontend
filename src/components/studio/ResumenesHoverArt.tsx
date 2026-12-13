'use client'

import { motion } from 'framer-motion'

// Arte de la tarjeta «Resúmenes activos»: una hoja con párrafos y tres huecos que se van rellenando.

const INK = '#2c3e50'
const bounce = { type: 'spring', stiffness: 340, damping: 20, mass: 0.9 } as const
const LINEAS = [
  [[18, 92]],
  [[18, 34], [102, 24]],
  [[18, 108]],
  [[18, 22], [86, 40]],
  [[18, 96]],
  [[18, 48], [112, 14]],
] as const
const HUECOS = [
  { x: 58, y: 50, w: 38 },
  { x: 46, y: 86, w: 34 },
  { x: 72, y: 122, w: 34 },
]

export function ClozeSheetArt({ hovered }: { hovered: boolean }) {
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute top-[41%] right-10 z-0 hidden w-32 -translate-y-1/2 sm:block"
      initial="rest"
      animate={hovered ? 'hover' : 'rest'}
      variants={{ rest: { opacity: 0, x: '130%', rotate: 10 }, hover: { opacity: 1, x: '0%', rotate: 3 } }}
      transition={bounce}
    >
      <svg viewBox="0 0 150 160" className="w-full overflow-visible">
        <rect x="9" y="11" width="136" height="146" rx="14" fill={INK} />
        <rect x="4" y="6" width="136" height="146" rx="14" fill="#fff" stroke={INK} strokeWidth="3" />
        {LINEAS.map((trozos, i) =>
          trozos.map(([x, w]) => <rect key={`${i}-${x}`} x={x} y={36 + i * 18} width={w} height="6" rx="3" fill="#DDD5D0" />),
        )}
        <rect x="18" y="20" width="52" height="8" rx="4" fill="#8BA888" />
        {HUECOS.map((h, i) => (
          <g key={h.x}>
            <rect x={h.x} y={h.y} width={h.w} height="14" rx="5" fill="#F5F1EE" stroke={INK} strokeWidth="2" strokeDasharray="4 3" />
            <motion.g variants={{ rest: { opacity: 0 }, hover: { opacity: 1 } }} transition={{ duration: 0.22, delay: hovered ? 0.45 + i * 0.28 : 0 }}>
              <rect x={h.x} y={h.y} width={h.w} height="14" rx="5" fill="#8BA888" stroke={INK} strokeWidth="2" />
              <rect x={h.x + 7} y={h.y + 5} width={h.w - 14} height="4" rx="2" fill="#fff" />
            </motion.g>
          </g>
        ))}
      </svg>
    </motion.div>
  )
}
