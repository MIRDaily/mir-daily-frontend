import type { Metadata } from 'next'
import PortadaVersus from '@/components/versus/PortadaVersus'
import { debugRender } from '@/lib/debugRSC'

export const metadata: Metadata = { title: 'Versus · MIRDaily' }

export default function VersusPage() {
  debugRender('VersusPage')
  return <PortadaVersus />
}
