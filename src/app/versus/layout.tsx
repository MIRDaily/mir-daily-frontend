import type { ReactNode } from 'react'
import EscenaVersus from '@/components/versus/EscenaVersus'

export default function VersusLayout({ children }: { children: ReactNode }) {
  return <EscenaVersus>{children}</EscenaVersus>
}
