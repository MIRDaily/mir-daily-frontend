import { Suspense } from 'react'
import AuthCard from '@/components/auth/AuthCard'

export default function AuthPage() {
  return (
    <Suspense>
      <AuthCard />
    </Suspense>
  )
}
