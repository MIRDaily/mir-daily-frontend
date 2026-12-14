'use client'

import Image from 'next/image'
import Link from 'next/link'
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion'
import { Fragment, useEffect, useRef, useState } from 'react'
import { useProfile } from '@/hooks/useProfile'
import { getAvatarUrl } from '@/lib/avatar'
import { getOnboardingDeferredFlag } from '@/lib/onboarding'
import { supabase } from '@/lib/supabaseBrowser'
import NotificationsPopup from '@/components/NotificationsPopup'
import HeaderStreakButton from '@/components/progress/HeaderStreakButton'
import HeaderCreditos from '@/components/ia/HeaderCreditos'
import AvatarLevelRing from '@/components/progress/AvatarLevelRing'
import { useNotificationsContext } from '@/providers/NotificationsProvider'
import type { HeaderBackAction } from '@/providers/HeaderUIProvider'
import { headerPopIn } from '@/lib/headerEntrance'

type HeaderTab = 'studio' | 'library' | 'daily' | 'dashboard' | 'versus' | 'medguess' | null

type AppHeaderProps = {
  activeTab?: HeaderTab
  blurred?: boolean
  className?: string
  backAction?: HeaderBackAction | null
}

function getNavClass(activeTab: HeaderTab, tab: Exclude<HeaderTab, null>) {
  if (activeTab === tab) {
    return 'relative text-[#E8A598] font-bold transition-colors pb-1'
  }
  return 'relative text-[#7D8A96] hover:text-[#E8A598] font-medium transition-colors pb-1'
}

// En móvil y tableta (por debajo de 1024 px, desde que la cabecera lleva los créditos de IA) las pestañas de arriba no caben, así que van en una fila propia bajo
// la cabecera, desplazable. Sin esto no había NINGUNA forma de cambiar de
// sección desde el móvil, que es justo desde donde se entra a una sala.
const MOBILE_TABS: { tab: Exclude<HeaderTab, null>; href: string; label: string }[] = [
  { tab: 'studio', href: '/studio', label: 'Studio' },
  { tab: 'library', href: '/library', label: 'Biblioteca' },
  { tab: 'daily', href: '/dashboard', label: 'Daily' },
  { tab: 'dashboard', href: '/panel', label: 'Panel' },
  { tab: 'versus', href: '/versus', label: 'Versus' },
  { tab: 'medguess', href: '/medguess', label: 'MedGuess' },
]

export default function AppHeader({
  activeTab = null,
  blurred = false,
  className = '',
  backAction = null,
}: AppHeaderProps) {
  const { profile, loading: profileLoading } = useProfile()
  const reduceMotion = useReducedMotion()
  const { unreadCount, refreshUnreadCount } = useNotificationsContext()
  const [isNotificationOpen, setIsNotificationOpen] = useState(false)
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const [isChallengesOpen, setIsChallengesOpen] = useState(false)
  const [isCreditosOpen, setIsCreditosOpen] = useState(false)
  const notificationRef = useRef<HTMLDivElement | null>(null)
  const profileMenuRef = useRef<HTMLDivElement | null>(null)
  const challengesRef = useRef<HTMLDivElement | null>(null)
  const creditosRef = useRef<HTMLDivElement | null>(null)
  const profileHref = getOnboardingDeferredFlag() ? '/onboarding' : '/profile'

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target as Node)
      ) {
        setIsNotificationOpen(false)
      }
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setIsProfileMenuOpen(false)
      }
      if (
        challengesRef.current &&
        !challengesRef.current.contains(event.target as Node)
      ) {
        setIsChallengesOpen(false)
      }
      if (creditosRef.current && !creditosRef.current.contains(event.target as Node)) {
        setIsCreditosOpen(false)
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsNotificationOpen(false)
        setIsProfileMenuOpen(false)
        setIsChallengesOpen(false)
        setIsCreditosOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [])

  useEffect(() => {
    if (!isNotificationOpen) return
    refreshUnreadCount({ debounced: true })
  }, [isNotificationOpen, refreshUnreadCount])

  return (
    <nav
      // Lo usan las pantallas que ocupan el alto que queda debajo (la Academia ECG).
      data-cabecera-web=""
      className={`sticky top-0 z-50 w-full bg-white/90 backdrop-blur-md border-b border-[#7D8A96]/10 px-6 py-4 transition-[filter] duration-500 ${
        blurred ? 'blur-[6px] pointer-events-none' : 'blur-0'
      } ${className}`.trim()}
    >
      <div className="relative max-w-7xl mx-auto flex items-center justify-between">
        <Link className="flex items-center gap-3 group" href="/dashboard">
          <div className="size-8 text-[#E8A598] flex items-center justify-center transition-transform group-hover:scale-105">
            <svg
              className="size-8"
              fill="currentColor"
              viewBox="0 0 48 48"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path d="M42.4379 44C42.4379 44 36.0744 33.9038 41.1692 24C46.8624 12.9336 42.2078 4 42.2078 4L7.01134 4C7.01134 4 11.6577 12.932 5.96912 23.9969C0.876273 33.9029 7.27094 44 7.27094 44L42.4379 44Z" />
            </svg>
          </div>
          {/* Por debajo de 420 px solo el icono: la fila (créditos, campana y perfil) no cabe con el nombre. */}
          <h1 className="hidden text-2xl font-bold tracking-tight text-[#7D8A96] transition-colors group-hover:text-[#E8A598] min-[420px]:block">
            MIR<span className="text-[#E8A598]">Daily</span>
          </h1>
        </Link>
        <LayoutGroup id="header-tabs">
          {/* La nav va en el flujo normal: justify-between la deja en medio del hueco libre, con el
              mismo margen a cada lado. Antes, desde 1150px, iba centrada en absoluto; con la píldora de
              créditos de IA el grupo de la derecha creció y la pisaba (a 1280px el contenedor ya no
              crece, así que el centrado absoluto siempre se quedaba sin sitio). */}
          <div
            data-tutorial="nav-pestanas"
            className="hidden lg:flex items-center gap-4 min-[1150px]:gap-8"
          >
            <Link className={getNavClass(activeTab, 'studio')} href="/studio">
              {activeTab === 'studio' && (
                <motion.span
                  initial={false}
                  layoutId="header-active-tab-indicator"
                  className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-[#E8A598]"
                  transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                />
              )}
              Studio
            </Link>
            <Link className={getNavClass(activeTab, 'library')} href="/library">
              {activeTab === 'library' && (
                <motion.span
                  initial={false}
                  layoutId="header-active-tab-indicator"
                  className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-[#E8A598]"
                  transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                />
              )}
              Biblioteca
            </Link>
            <Link className={getNavClass(activeTab, 'daily')} href="/dashboard">
              {activeTab === 'daily' && (
                <motion.span
                  initial={false}
                  layoutId="header-active-tab-indicator"
                  className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-[#E8A598]"
                  transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                />
              )}
              Daily
            </Link>
            <Link className={getNavClass(activeTab, 'dashboard')} href="/panel">
              {activeTab === 'dashboard' && (
                <motion.span
                  initial={false}
                  layoutId="header-active-tab-indicator"
                  className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-[#E8A598]"
                  transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                />
              )}
              Panel
            </Link>
            <Link className={getNavClass(activeTab, 'versus')} href="/versus">
              {activeTab === 'versus' && (
                <motion.span
                  initial={false}
                  layoutId="header-active-tab-indicator"
                  className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-[#E8A598]"
                  transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                />
              )}
              Versus
            </Link>
            <Link className={getNavClass(activeTab, 'medguess')} href="/medguess">
              {activeTab === 'medguess' && (
                <motion.span
                  initial={false}
                  layoutId="header-active-tab-indicator"
                  className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-[#E8A598]"
                  transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                />
              )}
              MedGuess
            </Link>
          </div>
        </LayoutGroup>
        <div className="flex items-center gap-2 sm:gap-4">
          {/* Los créditos de IA, siempre a mano (solo con créditos encendidos y plan). */}
          <HeaderCreditos
            open={isCreditosOpen}
            containerRef={creditosRef}
            onToggle={() => {
              setIsNotificationOpen(false)
              setIsProfileMenuOpen(false)
              setIsChallengesOpen(false)
              setIsCreditosOpen((prev) => !prev)
            }}
            onClose={() => setIsCreditosOpen(false)}
          />
          <HeaderStreakButton
            open={isChallengesOpen}
            containerRef={challengesRef}
            onToggle={() => {
              setIsNotificationOpen(false)
              setIsProfileMenuOpen(false)
              setIsCreditosOpen(false)
              setIsChallengesOpen((prev) => !prev)
            }}
            onClose={() => setIsChallengesOpen(false)}
          />
          <motion.div
            className="relative"
            ref={notificationRef}
            {...headerPopIn(reduceMotion, 0.06)}
          >
            <button
              type="button"
              aria-label="Notificaciones"
              aria-expanded={isNotificationOpen}
              onClick={() => {
                setIsProfileMenuOpen(false)
                setIsChallengesOpen(false)
                setIsCreditosOpen(false)
                setIsNotificationOpen((prev) => !prev)
              }}
              className={`relative size-10 rounded-full border-2 border-white shadow-[0_10px_22px_rgba(125,138,150,0.2),inset_0_1px_0_rgba(255,255,255,0.9)] flex items-center justify-center transition-all duration-150 active:scale-95 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-[#E8A598]/30 ${
                isNotificationOpen
                  ? 'text-[#E8A598] bg-[#FAF7F4] ring-2 ring-[#E8A598]/20'
                  : 'text-[#7D8A96] bg-white/90 hover:text-[#E8A598] hover:bg-[#FAF7F4] hover:ring-2 hover:ring-[#E8A598]/20 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_rgba(125,138,150,0.24),inset_0_1px_0_rgba(255,255,255,0.92)]'
              }`}
            >
              <span className="material-symbols-outlined text-[21px] leading-none">notifications</span>
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-[#C4655A] rounded-full border border-white text-[10px] text-white font-bold leading-3 flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            <NotificationsPopup
              open={isNotificationOpen}
              onClose={() => setIsNotificationOpen(false)}
            />
          </motion.div>
          <motion.div
            className="relative ml-1"
            ref={profileMenuRef}
            {...headerPopIn(reduceMotion, 0.12)}
          >
            {/* El nombre solo desde xl: entre 640 y 1280 px la fila (logo, pestañas, racha,
                campana y perfil con nombre) no cabía y la página desbordaba (832 px a 768). */}
            <button
              type="button"
              aria-label="Perfil"
              aria-expanded={isProfileMenuOpen}
              onClick={() => {
                setIsNotificationOpen(false)
                setIsCreditosOpen(false)
                setIsProfileMenuOpen((prev) => !prev)
              }}
              className="flex w-auto items-center gap-2 rounded-full border-2 border-white xl:w-[176px] shadow-[0_12px_26px_rgba(125,138,150,0.2),inset_0_1px_0_rgba(255,255,255,0.9)] cursor-pointer hover:ring-2 hover:ring-[#E8A598]/20 transition-all duration-150 active:scale-[0.98] active:translate-y-0 pl-1 pr-2 py-1 focus:outline-none focus:ring-2 focus:ring-[#E8A598]/30 bg-white/90 hover:-translate-y-0.5 hover:shadow-[0_16px_30px_rgba(125,138,150,0.24),inset_0_1px_0_rgba(255,255,255,0.95)]"
            >
              {profileLoading ? (
                <div className="size-10 shrink-0 animate-pulse rounded-full bg-gray-200" />
              ) : (
                <motion.div {...headerPopIn(reduceMotion)}>
                  <AvatarLevelRing>
                    <Image
                      src={getAvatarUrl(profile?.avatar_id ?? 1)}
                      alt="Mi avatar"
                      title={profile?.display_name ?? 'Mi avatar'}
                      width={40}
                      height={40}
                      className="size-full rounded-full object-cover"
                    />
                  </AvatarLevelRing>
                </motion.div>
              )}
              {profileLoading ? (
                <span className="hidden xl:inline-block h-3 w-[108px] rounded-full bg-gray-200 animate-pulse" />
              ) : (
                <motion.span
                  {...headerPopIn(reduceMotion)}
                  className="hidden xl:inline-block w-[108px] truncate text-sm font-semibold text-[#4B5563]"
                >
                  {profile?.display_name ?? 'Mi perfil'}
                </motion.span>
              )}
            </button>
            <div className={`absolute right-0 top-full mt-2 w-48 bg-white rounded-xl shadow-soft border border-[#7D8A96]/10 transition-all duration-200 transform origin-top-right z-50 ${isProfileMenuOpen ? 'opacity-100 visible' : 'opacity-0 invisible'}`}>
              <div className="py-1">
                <Link className="block px-4 py-2 text-sm text-[#7D8A96] hover:bg-[#FAF7F4] hover:text-[#E8A598]" href={profileHref} onClick={() => setIsProfileMenuOpen(false)}>
                  Mi Perfil
                </Link>
                <Link className="block px-4 py-2 text-sm text-[#7D8A96] hover:bg-[#FAF7F4] hover:text-[#E8A598]" href="/configuracion" onClick={() => setIsProfileMenuOpen(false)}>
                  Configuración
                </Link>
                {profile?.is_admin ? (
                  <Link className="flex items-center gap-2 px-4 py-2 text-sm text-[#7D8A96] hover:bg-[#FAF7F4] hover:text-[#E8A598]" href="/admin/reportes" onClick={() => setIsProfileMenuOpen(false)}>
                    <span className="material-symbols-outlined text-[16px]">report</span>
                    Reportes
                  </Link>
                ) : null}
                {profile?.is_admin ? (
                  <Link className="flex items-center gap-2 px-4 py-2 text-sm text-[#7D8A96] hover:bg-[#FAF7F4] hover:text-[#E8A598]" href="/admin/creditos" onClick={() => setIsProfileMenuOpen(false)}>
                    <span className="material-symbols-outlined text-[16px]">toll</span>
                    Créditos de IA
                  </Link>
                ) : null}
                <div className="border-t border-[#7D8A96]/10 my-1"></div>
                <button
                  onClick={async () => {
                    setIsProfileMenuOpen(false)
                    await supabase.auth.signOut()
                    // Navegacion dura: fuerza una peticion nueva con las cookies ya
                    // borradas, evitando que el middleware rebote /auth -> /dashboard
                    // (condicion de carrera de la navegacion de cliente).
                    window.location.replace('/auth')
                  }}
                  className="block w-full text-left px-4 py-2 text-sm text-[#C4655A] hover:bg-red-50 hover:text-[#B6544A] cursor-pointer transition-colors"
                >
                  Cerrar Sesión
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      <div
        data-tutorial="nav-pestanas"
        className="lg:hidden -mx-6 mt-3 overflow-x-auto border-t border-[#7D8A96]/10 px-6 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className="flex w-max items-center gap-6">
          {MOBILE_TABS.map(({ tab, href, label }) => (
            <Link
              key={tab}
              href={href}
              className={`whitespace-nowrap text-sm ${
                activeTab === tab
                  ? 'font-bold text-[#E8A598]'
                  : 'font-medium text-[#7D8A96]'
              }`}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>

      {backAction && (
        // flex-wrap: en móvil la ruta pasa a otra línea antes que recortarse («Guía de…»)
        <div className="max-w-7xl mx-auto mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[#7D8A96]/10 pt-3">
          <Link
            className="flex shrink-0 items-center gap-2 text-xs font-bold tracking-wider text-[#E8A598] uppercase transition-colors hover:text-[#D4978C]"
            href={backAction.href}
          >
            <span className="material-symbols-outlined text-base">arrow_back</span>
            {backAction.label}
          </Link>
          {backAction.trail?.map((crumb) => (
            <Fragment key={crumb.href}>
              <span className="text-[#7D8A96]/30">/</span>
              <Link
                className="shrink-0 text-sm font-semibold text-[#7D8A96] transition-colors hover:text-[#E8A598]"
                href={crumb.href}
              >
                {crumb.label}
              </Link>
            </Fragment>
          ))}
          {backAction.current && (
            <>
              <span className="text-[#7D8A96]/30">/</span>
              {/* min-w-0 + truncate: un nombre largo («Lupus eritematoso sistémico») se recorta en vez de
                  desbordar la página en móvil. */}
              <span className="min-w-0 truncate text-sm font-semibold text-[#2C3E50]" title={backAction.current}>
                {backAction.current}
              </span>
            </>
          )}
        </div>
      )}
    </nav>
  )
}
