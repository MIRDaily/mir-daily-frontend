import type { Metadata } from 'next'
import LandingV11 from '@/components/landing/LandingV11'

export const metadata: Metadata = {
  title: 'MirDaily · Aprender también es fisiología',
  description: 'Cinco preguntas reales del MIR al día y herramientas para trabajar las que falles, contadas con la fisiología que ya conoces.',
}

export default function UnaVueltaPage() {
  return <LandingV11 />
}
