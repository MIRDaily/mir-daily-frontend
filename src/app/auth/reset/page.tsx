import { Suspense } from 'react'
import AuthCard from '@/components/auth/AuthCard'

/**
 * Llega desde el enlace del correo de «recuperar contraseña». El cliente de
 * Supabase canjea solo el ?code= al arrancar; si no hay sesión (enlace
 * caducado o ya usado), la tarjeta pasa a «Ese enlace ya no vale».
 */
export default function ResetPage() {
  return (
    <Suspense>
      <AuthCard initialMode="nueva" />
    </Suspense>
  )
}
