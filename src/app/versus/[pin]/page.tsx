import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import VersusRoom from '@/components/versus/VersusRoom'
import { debugRender } from '@/lib/debugRSC'

type VersusRoomPageProps = {
  params: Promise<{ pin: string }>
}

export const metadata: Metadata = { title: 'Versus · MIRDaily' }

const PIN_RE = /^[A-Z0-9]{6}$/

export default async function VersusRoomPage({ params }: VersusRoomPageProps) {
  debugRender('VersusRoomPage')

  const { pin } = await params
  const normalized = pin.toUpperCase()

  // Un PIN con forma inválida no llega ni a pedirse al backend.
  if (!PIN_RE.test(normalized)) notFound()

  return <VersusRoom pin={normalized} />
}
