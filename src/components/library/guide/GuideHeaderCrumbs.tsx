'use client'

import { useMigas } from '@/providers/HeaderUIProvider'

type GuideHeaderCrumbsProps = {
  subjectId: string
  subjectName: string
  current: string
}

// Ruta en la cabecera global, como en los mazos: ← Biblioteca / Asignatura / Guía. Antes de pintar
// (useMigas), para que la cabecera no crezca después y empuje la guía.
export default function GuideHeaderCrumbs({ subjectId, subjectName, current }: GuideHeaderCrumbsProps) {
  useMigas({
    label: 'Biblioteca',
    href: '/library',
    trail: [{ label: subjectName, href: `/library/${subjectId}` }],
    current,
  })

  return null
}
