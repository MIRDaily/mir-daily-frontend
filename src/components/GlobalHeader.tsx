'use client'

import { useLayoutEffect, useMemo } from 'react'
import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import AppHeader from '@/components/AppHeader'
import RutaPagina from '@/components/cabecera/RutaPagina'
import { MARCA_CABECERA } from '@/lib/cabeceraPrevia'
import { pantallaNuevaActiva, usePantallaNueva } from '@/lib/variantes'
import { useHeaderUI } from '@/providers/HeaderUIProvider'

// Aparte: quien tenga la cabecera de siempre no se descarga la otra.
const CabeceraLinea = dynamic(() => import('@/components/cabecera/CabeceraLinea'), {
  ssr: false,
  loading: () => <nav data-cabecera aria-hidden className="sticky top-0 z-50 w-full border-b" />,
})

type HeaderTab = 'studio' | 'library' | 'daily' | 'dashboard' | 'versus' | 'medguess' | null

function shouldShowHeader(pathname: string): boolean {
  return (
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/panel') ||
    pathname.startsWith('/studio') ||
    pathname.startsWith('/decks') ||
    pathname.startsWith('/flashcards') ||
    // Resúmenes activos: la lista y cada grupo (antes no estaban y salían sin cabecera ni pestañas).
    pathname.startsWith('/resumenes') ||
    pathname.startsWith('/session') ||
    pathname.startsWith('/profile') ||
    pathname.startsWith('/configuracion') ||
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/zen') ||
    pathname.startsWith('/versus') ||
    pathname.startsWith('/library') ||
    // La lista de mapas conserva la cabecera; el editor (/mapas/<id>) no: es un lienzo a
    // pantalla completa y solo lleva el logo en una esquina.
    pathname === '/mapas' ||
    pathname === '/mapas/papelera' ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/medguess')
  )
}

function resolveActiveTab(pathname: string): HeaderTab {
  // Zen ya no tiene pestaña propia: se entra desde la tarjeta "Sala Zen" del
  // Studio, así que mantiene esa pestaña marcada en vez de dejar el header sin
  // ninguna activa.
  if (
    pathname.startsWith('/studio') ||
    pathname.startsWith('/decks') ||
    // Las flashcards se entran desde Studio, así que mantienen esa pestaña.
    pathname.startsWith('/flashcards') ||
    pathname.startsWith('/session') ||
    // Los mapas mentales y los resúmenes activos se entran desde Studio.
    pathname.startsWith('/mapas') ||
    pathname.startsWith('/resumenes') ||
    pathname.startsWith('/zen')
  ) return 'studio'
  if (pathname.startsWith('/library')) return 'library'
  if (pathname.startsWith('/panel')) return 'dashboard'
  if (pathname.startsWith('/dashboard')) return 'daily'
  if (pathname.startsWith('/versus')) return 'versus'
  if (pathname.startsWith('/medguess')) return 'medguess'
  return null
}

export default function GlobalHeader() {
  const pathname = usePathname()
  const { blurred, backAction, hidden } = useHeaderUI()
  /** Ajustes › «Pantallas en prueba»: la cabecera «La línea». Por defecto, la de siempre. */
  const linea = usePantallaNueva('cabecera')

  // La marca del guion de <head> solo vale con la variante encendida. Se mira el valor guardado y no
  // `linea`, que durante la hidratación todavía dice que no.
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute(MARCA_CABECERA, pantallaNuevaActiva('cabecera'))
  }, [linea])

  const visible = useMemo(() => shouldShowHeader(pathname), [pathname])
  const activeTab = useMemo(() => resolveActiveTab(pathname), [pathname])

  if (!visible || hidden) return null

  if (linea) {
    return (
      <>
        <CabeceraLinea seccion={activeTab} borrosa={blurred} volver={backAction} />
        {backAction && <RutaPagina volver={backAction} />}
      </>
    )
  }
  return <AppHeader activeTab={activeTab} blurred={blurred} backAction={backAction} />
}
