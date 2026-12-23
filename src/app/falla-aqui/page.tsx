import type { Metadata } from 'next'
import LandingV10 from '@/components/landing/LandingV10'

export const metadata: Metadata = {
  title: 'MirDaily · Falla aquí, no en el MIR',
  description: 'Cinco preguntas oficiales del MIR cada día y un repaso que insiste en las que fallas. Gratis y sin tarjeta.',
}

export default function FallaAquiPage() {
  return <LandingV10 />
}
