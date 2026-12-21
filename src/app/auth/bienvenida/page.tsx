'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseBrowser'
import Bienvenida from '@/components/auth/Bienvenida'
import '@/components/auth/acceso.css'

/**
 * Vuelta de Google o Apple (/auth/callback → aquí): la bienvenida con nombre y racha
 * aparece ya entera, porque la página es nueva y no hay tarjeta que crezca.
 * Adónde volver lo guardó la pantalla de acceso antes de salir hacia Google.
 */
export default function BienvenidaPage() {
  const router = useRouter()
  const [listo, setListo] = useState<{ siguiente: string | null; motivo: 'google' | 'apple' } | null>(null)

  useEffect(() => {
    let vivo = true
    void supabase.auth.getSession().then(({ data }) => {
      if (!vivo) return
      if (!data.session) {
        router.replace('/auth')
        return
      }
      let siguiente: string | null = null
      let motivo: 'google' | 'apple' = 'google'
      try {
        siguiente = window.sessionStorage.getItem('acceso.siguiente') || null
        if (window.sessionStorage.getItem('acceso.proveedor') === 'apple') motivo = 'apple'
        window.sessionStorage.removeItem('acceso.proveedor')
      } catch { /* sin almacenamiento */ }
      if (siguiente && (!/^\/(?!\/)/.test(siguiente) || siguiente.startsWith('/auth'))) siguiente = null
      setListo({ siguiente, motivo })
    })
    return () => { vivo = false }
  }, [router])

  return (
    <div className="ac">
      {listo && <Bienvenida motivo={listo.motivo} desde={null} siguiente={listo.siguiente} />}
    </div>
  )
}
