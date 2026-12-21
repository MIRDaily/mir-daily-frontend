import { Suspense } from 'react'
import AuthCard from '@/components/auth/AuthCard'

export default function RecoverPage() {
  return (
    <Suspense>
      <AuthCard initialMode="recuperar" />
    </Suspense>
  )
}
