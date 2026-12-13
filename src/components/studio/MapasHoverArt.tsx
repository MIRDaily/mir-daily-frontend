'use client'

import { motion } from 'framer-motion'

// Arte de la tarjeta «Mapas mentales»: entra el nodo central y brotan sus ramas. Toda la geometría está en el
// centro del viewBox, porque framer pivota los SVG en el 50 % (memoria studio-hover-art-system).

const INK = '#2c3e50'
const bounce = { type: 'spring', stiffness: 340, damping: 20, mass: 0.9 } as const
const RAMAS = [
  { d: 'M110 80 C 80 80, 78 34, 52 34', x: 8, y: 20, w: 46, color: '#E8A598' },
  { d: 'M110 80 C 80 80, 78 126, 52 126', x: 8, y: 112, w: 46, color: '#8BA888' },
  { d: 'M110 80 C 140 80, 142 30, 168 30', x: 166, y: 16, w: 46, color: '#7BA7C4' },
  { d: 'M110 80 C 140 80, 142 80, 170 80', x: 168, y: 66, w: 46, color: '#F2CB78' },
  { d: 'M110 80 C 140 80, 142 130, 168 130', x: 166, y: 116, w: 46, color: '#E8A598' },
]

export function MindMapArt({ hovered }: { hovered: boolean }) {
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute top-[44%] right-5 z-0 hidden w-48 -translate-y-1/2 sm:block"
      initial="rest"
      animate={hovered ? 'hover' : 'rest'}
      variants={{ rest: { opacity: 0, x: '130%', rotate: 8 }, hover: { opacity: 1, x: '0%', rotate: -3 } }}
      transition={bounce}
    >
      <svg viewBox="0 0 220 160" className="w-full overflow-visible">
        {RAMAS.map((r, i) => (
          <g key={r.d}>
            <motion.path
              d={r.d}
              fill="none"
              stroke={INK}
              strokeWidth="3"
              strokeLinecap="round"
              variants={{ rest: { pathLength: 0 }, hover: { pathLength: 1 } }}
              transition={{ duration: 0.35, delay: hovered ? 0.2 + i * 0.07 : 0, ease: 'easeOut' }}
            />
            <motion.g variants={{ rest: { opacity: 0 }, hover: { opacity: 1 } }} transition={{ duration: 0.2, delay: hovered ? 0.42 + i * 0.07 : 0 }}>
              <rect x={r.x} y={r.y} width={r.w} height="28" rx="9" fill="#fff" stroke={INK} strokeWidth="3" />
              <rect x={r.x + 8} y={r.y + 11} width={r.w - 16} height="6" rx="3" fill={r.color} />
            </motion.g>
          </g>
        ))}
        <rect x="76" y="61" width="72" height="42" rx="13" fill={INK} opacity="0.95" />
        <rect x="73" y="58" width="72" height="42" rx="13" fill="#E8A598" stroke={INK} strokeWidth="3" />
        <rect x="87" y="71" width="44" height="6" rx="3" fill="#fff" />
        <rect x="94" y="82" width="30" height="6" rx="3" fill="#fff" opacity="0.8" />
      </svg>
    </motion.div>
  )
}
