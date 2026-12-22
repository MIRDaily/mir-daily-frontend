'use client'

import dynamic from 'next/dynamic'
import PanelDeSiempre from '@/components/panel/PanelDeSiempre'
import { usePantallaNueva } from '@/lib/variantes'

// Aparte: quien tenga el Panel de siempre no se descarga el otro.
const PanelMapa = dynamic(() => import('@/components/panel/mapa/PanelMapa'), {
  ssr: false,
  loading: () => <div className="min-h-screen bg-[#FAF7F4]" />,
})

/** Ajustes › «Pantallas en prueba»: el Panel con mapa. Por defecto, el de siempre. */
export default function PanelPage() {
  return usePantallaNueva('panel') ? <PanelMapa /> : <PanelDeSiempre />
}
