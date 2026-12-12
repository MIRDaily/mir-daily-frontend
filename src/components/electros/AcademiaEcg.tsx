'use client'

/* ════════════════════════════════════════════════════════════════════════
   Academia ECG

   La Academia es la misma de la app (Seda): su motor vive en
   src/lib/electros/academia-ecg, en JavaScript de navegador, y pinta el
   mapa en sendero y las lecciones con sus lienzos. Aquí solo se monta en un
   contenedor y se le dan las piezas de la web: dónde guardar el progreso,
   el explorador como destino de la meta y lottie-web para el corazón.

   El motor se carga en el navegador (import dinámico): toca window,
   localStorage y el historial desde el primer momento.
═══════════════════════════════════════════════════════════════════════════ */

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import '@/lib/electros/academia-ecg/academia-ecg.css'

/** El progreso, en la misma clave que la Academia anterior de la web: nadie lo pierde. */
const CLAVE_PROGRESO = 'mirdaily_electros_academia_v1'
const CLAVE_VISTO = 'mirdaily_electros_academia_mapa_v1'

export default function AcademiaEcg() {
  const raiz = useRef<HTMLDivElement>(null)
  const router = useRouter()

  useEffect(() => {
    const el = raiz.current
    if (!el) return
    let vivo = true
    let montada: { destruir: () => void } | null = null

    // La Academia ocupa el alto que deja la cabecera de la web (la lección es de pantalla fija y
    // la cabecera del mapa se queda pegada debajo). La cabecera cambia de alto con las migas.
    const cabecera = document.querySelector<HTMLElement>('[data-cabecera-web]')
    const medir = () => {
      const alto = cabecera ? Math.round(cabecera.getBoundingClientRect().height) : 0
      el.style.setProperty('--ae-top', `${alto}px`)
    }
    medir()
    const vigia = cabecera && 'ResizeObserver' in window ? new ResizeObserver(medir) : null
    if (cabecera) vigia?.observe(cabecera)

    Promise.all([
      import('@/lib/electros/academia-ecg/academia.js'),
      import('lottie-web/build/player/lottie_light_canvas'),
    ])
      .then(([motor, lottie]) => {
        if (!vivo) return
        montada = motor.montarAcademia(el, {
          clave: CLAVE_PROGRESO,
          claveVisto: CLAVE_VISTO,
          abrirSimulador: () => router.push('/studio/electros/explorador'),
          textoSimulador: 'Practicar en el explorador',
          lottie: lottie.default,
          corazonUrl: '/electros/corazon-lubdub.json',
        })
      })
      .catch((error) => {
        console.error('No se pudo cargar la Academia ECG', error)
      })

    return () => {
      vivo = false
      vigia?.disconnect()
      montada?.destruir()
    }
  }, [router])

  return <div ref={raiz} className="academia-ecg" />
}
