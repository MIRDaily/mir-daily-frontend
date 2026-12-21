'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseBrowser'
import Bienvenida from '@/components/auth/Bienvenida'
import { validaSiguiente } from '@/components/auth/siguiente'
import '@/components/auth/acceso.css'

/**
 * Vuelta de Google, de Apple o del enlace de confirmación del email (/auth/callback → aquí): la bienvenida con nombre y racha
 * aparece ya entera, porque la página es nueva y no hay tarjeta que crezca.
 * Adónde volver lo guardó la pantalla de acceso antes de salir hacia Google.
 */
export default function BienvenidaPage() {
  const router = useRouter()
  const [listo, setListo] = useState<{ siguiente: string | null; motivo: 'google' | 'apple' | 'registro' } | null>(null)

  useEffect(() => {
    let vivo = true
    void supabase.auth.getSession().then(({ data }) => {
      if (!vivo) return
      if (!data.session) {
        router.replace('/auth')
        return
      }
      let siguiente: string | null = null
      // Google y Apple dejan apuntado el proveedor en esta pestaña antes de
      // salir; sin él, se llega desde el enlace de confirmación del email.
      let motivo: 'google' | 'apple' | 'registro' = 'registro'
      try {
        siguiente = validaSiguiente(window.sessionStorage.getItem('acceso.siguiente'))
        const proveedor = window.sessionStorage.getItem('acceso.proveedor')
        if (proveedor === 'apple' || proveedor === 'google') motivo = proveedor
        window.sessionStorage.removeItem('acceso.proveedor')
      } catch { /* sin almacenamiento */ }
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
