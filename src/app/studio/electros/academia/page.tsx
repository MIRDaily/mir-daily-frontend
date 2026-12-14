'use client'

import { useEffect } from 'react'
import { useHeaderUI } from '@/providers/HeaderUIProvider'
import AcademiaEcg from '@/components/electros/AcademiaEcg'

export default function AcademiaPage() {
  const { setBackAction } = useHeaderUI()

  useEffect(() => {
    setBackAction({ label: 'Electros', href: '/studio/electros' })
    return () => setBackAction(null)
  }, [setBackAction])

  // El papel liso de la Academia de la app: la Academia pinta su propio fondo y su cabecera.
  return (
    <main className="relative w-full bg-[#FAF7F4]">
      <AcademiaEcg />
    </main>
  )
}
