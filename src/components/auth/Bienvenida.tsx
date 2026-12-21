'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseBrowser'
import { useAuth } from '@/hooks/useAuth'
import type { AuthUser } from '@/providers/AuthProvider'
import { fetchProgress, type ProgressResponse } from '@/services/progressService'
import { getOnboardingDeferredFlag } from '@/lib/onboarding'

export type MotivoEntrada = 'login' | 'google' | 'apple' | 'nueva' | 'registro'

type Props = {
  motivo: MotivoEntrada
  /** Rectángulo de la tarjeta desde la que crece la pantalla. null: aparece ya entera (vuelta de Google). */
  desde: DOMRect | null
  /** Ruta propia a la que volver, ya validada. */
  siguiente: string | null
  /** Lo de debajo ya no se ve: la pantalla de acceso puede parar la lluvia. */
  onTapado?: () => void
}

type Datos = {
  nombre: string
  kicker: string
  destino: string
  cta: string
  frase: React.ReactNode
  racha: number | null
  dias: { etiqueta: string; hecho: boolean; hoy: boolean }[] | null
}

/** Cuánto se espera al perfil y a la racha antes de entrar con lo que haya. */
const ESPERA_DATOS_MS = 1500
const SECCIONES: Record<string, string> = {
  '/dashboard': 'Daily', '/studio': 'Studio', '/library': 'Biblioteca', '/panel': 'Panel', '/versus': 'Versus', '/medguess': 'MedGuess',
}
const DIAS = ['D', 'L', 'M', 'X', 'J', 'V', 'S']

const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** Fecha de Madrid como YYYY-MM-DD: la misma que usa el backend para la racha. */
const hoyEnMadrid = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())
const sumaDias = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const diaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay()

function nombreVisible(user: AuthUser | null, meta: string | null, email: string) {
  const crudo = user?.display_name?.trim() || meta?.trim() || email.split('@')[0] || ''
  const primera = crudo.split(/\s+/)[0].slice(0, 24)
  return primera ? primera.charAt(0).toUpperCase() + primera.slice(1) : 'de nuevo'
}

function calculaDatos(
  motivo: MotivoEntrada,
  siguiente: string | null,
  user: AuthUser | null,
  sesion: { email: string; meta: string | null },
  progreso: ProgressResponse | null,
): Datos {
  const nuevo = !!user && !user.onboarding_completed && !getOnboardingDeferredFlag()
  const destino = nuevo ? '/onboarding' : siguiente || '/dashboard'
  const seccion = SECCIONES[destino.split(/[?#]/)[0]] ?? null
  const fecha = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' })
    .format(new Date())
    .replace(',', '')
  const que =
    motivo === 'nueva' ? 'Contraseña cambiada'
    : nuevo || motivo === 'registro' ? 'Tu cuenta está lista'
    : motivo === 'google' ? 'Sesión iniciada con Google'
    : motivo === 'apple' ? 'Sesión iniciada con Apple'
    : 'Sesión iniciada'

  const p = progreso?.progress
  const hoy = hoyEnMadrid()
  const ultimo = p?.lastActiveDay ? p.lastActiveDay.slice(0, 10) : null
  const racha = p ? Math.max(0, p.currentStreak ?? 0) : null
  const hechoHoy = !!p && ultimo === hoy

  let dias: Datos['dias'] = null
  if (!nuevo && p) {
    dias = []
    for (let k = 6; k >= 0; k--) {
      const iso = sumaDias(hoy, -k)
      // Días de la racha: los `racha` días que acaban en el último día activo.
      const hecho = !!ultimo && racha! > 0 && iso <= ultimo && iso > sumaDias(ultimo, -racha!)
      dias.push({ etiqueta: k === 0 ? 'hoy' : DIAS[diaSemana(iso)], hecho, hoy: k === 0 })
    }
  }

  let frase: React.ReactNode
  if (nuevo) frase = <>Antes de tu primer Daily, completa tu perfil. <b>Es un minuto.</b></>
  else if (racha === null) frase = seccion === 'Daily' ? 'Tu Daily de hoy ya está listo.' : 'Todo listo para seguir.'
  else if (hechoHoy) frase = racha <= 1
    ? <>Hoy ya has hecho el Daily: <b>primer día de tu racha</b>.</>
    : <>Llevas <b><span data-cuenta={racha}>{racha}</span> días</b> seguidos y <b>hoy ya has hecho el Daily</b>.</>
  else if (racha === 0) frase = <>Hoy empieza tu racha. <b>A por el primer día.</b></>
  else if (racha === 1) frase = <>Llevas <b>1 día</b>. Hoy, el <b>2</b>.</>
  else frase = <>Llevas <b><span data-cuenta={racha}>{racha}</span> días</b> seguidos. Hoy, el <b>{racha + 1}</b>.</>

  const cta =
    nuevo ? 'Completar mi perfil'
    : seccion === 'Daily' ? (hechoHoy ? 'Ver mi Daily' : 'Empezar el Daily')
    : seccion ? `Seguir en ${seccion}`
    : 'Seguir donde estabas'

  return {
    nombre: nombreVisible(user, sesion.meta, sesion.email),
    kicker: `${que} · ${fecha}`,
    destino, cta, frase, racha, dias,
  }
}

/**
 * Bienvenida tras entrar: la tarjeta crece hasta ser la pantalla, «Hola,» y el
 * nombre subiendo letra a letra con su costura, la racha de los últimos 7 días
 * y un botón que invita a seguir y se llena solo. Al seguir, el contenido se
 * apaga y se navega al destino (ya precargado), que pinta sobre el mismo crema.
 */
export default function Bienvenida({ motivo, desde, siguiente, onTapado }: Props) {
  const router = useRouter()
  const { user, loading } = useAuth()
  const [progreso, setProgreso] = useState<ProgressResponse | null | undefined>(undefined)
  const [sesion, setSesion] = useState<{ email: string; meta: string | null } | null>(null)
  const [plazo, setPlazo] = useState(false)
  const [crecido, setCrecido] = useState(!desde)
  const [datos, setDatos] = useState<Datos | null>(null)
  const [saliendo, setSaliendo] = useState(false)
  const fondoRef = useRef<HTMLDivElement>(null)
  const ctaRef = useRef<HTMLButtonElement>(null)
  const fraseRef = useRef<HTMLParagraphElement>(null)
  const saliendoRef = useRef(false)

  // La racha, con tope de tiempo.
  useEffect(() => {
    let vivo = true
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), ESPERA_DATOS_MS)
    fetchProgress(ctl.signal)
      .then(r => { if (vivo) setProgreso(r) })
      .catch(() => { if (vivo) setProgreso(null) })
      .finally(() => clearTimeout(t))
    return () => { vivo = false; clearTimeout(t); ctl.abort() }
  }, [])

  // Email y nombre de Google, por si el perfil no llega.
  useEffect(() => {
    let vivo = true
    void supabase.auth.getSession().then(({ data }) => {
      if (!vivo) return
      const u = data.session?.user
      const m = (u?.user_metadata ?? {}) as Record<string, unknown>
      const meta = [m.given_name, m.full_name, m.name].find((x): x is string => typeof x === 'string' && !!x.trim()) ?? null
      setSesion({ email: u?.email ?? '', meta })
    })
    const t = setTimeout(() => setPlazo(true), ESPERA_DATOS_MS)
    return () => { vivo = false; clearTimeout(t) }
  }, [])

  // La tarjeta (blanca) crece hasta ser la pantalla (crema).
  useLayoutEffect(() => {
    const fondo = fondoRef.current
    if (!desde || !fondo || sinMovimiento()) {
      onTapado?.()
      const t = setTimeout(() => setCrecido(true), 0)
      return () => clearTimeout(t)
    }
    const r = desde
    const de = `inset(${r.top.toFixed(1)}px ${(window.innerWidth - r.right).toFixed(1)}px ${(window.innerHeight - r.bottom).toFixed(1)}px ${r.left.toFixed(1)}px round 26px)`
    fondo.animate(
      [{ clipPath: de, backgroundColor: '#ffffff' }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', backgroundColor: '#FAF7F4' }],
      { duration: 720, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'backwards' },
    )
    const t1 = setTimeout(() => setCrecido(true), 450)
    const t2 = setTimeout(() => onTapado?.(), 740)
    return () => { clearTimeout(t1); clearTimeout(t2) }
    // Solo al montar: la tarjeta crece una vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Se congela lo que se enseña en cuanto está todo (o se acaba la espera).
  const perfilListo = (!!user && !loading) || plazo
  const progresoListo = progreso !== undefined || plazo
  useEffect(() => {
    if (datos || !crecido || !sesion || !perfilListo || !progresoListo) return
    const t = setTimeout(() => setDatos(calculaDatos(motivo, siguiente, user, sesion, progreso ?? null)), 0)
    return () => clearTimeout(t)
  }, [datos, crecido, sesion, perfilListo, progresoListo, motivo, siguiente, user, progreso])

  const continuar = useCallback(() => {
    if (!datos || saliendoRef.current) return
    saliendoRef.current = true
    setSaliendo(true)
    try { window.sessionStorage.removeItem('acceso.siguiente') } catch { /* sin almacenamiento */ }
    setTimeout(() => router.replace(datos.destino), sinMovimiento() ? 0 : 380)
  }, [datos, router])

  // Con los datos: precargar el destino, el número de la racha que sube, el
  // foco en el botón y, con «reducir movimiento», la entrada sin barra.
  useEffect(() => {
    if (!datos) return
    router.prefetch(datos.destino)
    const quieto = sinMovimiento()
    const timers: ReturnType<typeof setTimeout>[] = []
    let raf = 0
    timers.push(setTimeout(() => ctaRef.current?.focus({ preventScroll: true }), quieto ? 0 : 1300))
    const num = fraseRef.current?.querySelector<HTMLElement>('[data-cuenta]')
    if (num && !quieto) {
      const n = Number(num.dataset.cuenta)
      num.textContent = '0'
      timers.push(setTimeout(() => {
        const t0 = performance.now()
        const paso = (ahora: number) => {
          const p = Math.min(1, (ahora - t0) / 700)
          num.textContent = String(Math.round(n * (1 - Math.pow(1 - p, 3))))
          if (p < 1) raf = requestAnimationFrame(paso)
        }
        raf = requestAnimationFrame(paso)
      }, 900))
    }
    if (quieto) timers.push(setTimeout(continuar, 4500))
    return () => { timers.forEach(clearTimeout); cancelAnimationFrame(raf) }
  }, [datos, router, continuar])

  return (
    <div className={`ac-bv${datos ? ' ac-bv-vivo' : ''}${saliendo ? ' ac-saliendo' : ''}`} role="dialog" aria-modal="true" aria-labelledby="ac-bv-h1" aria-busy={!datos}>
      <div className="ac-bv-fondo" ref={fondoRef} />
      {datos && (
        <div className="ac-bv-dentro">
          <p className="ac-bv-kicker">{datos.kicker}</p>
          <h1 className="ac-bv-h1" id="ac-bv-h1" aria-label={`Hola, ${datos.nombre}`}>
            <span className="ac-bv-hola">Hola,</span>
            <span className="ac-bv-nombre">
              <span className="ac-bv-mascara" aria-hidden="true">
                {[...datos.nombre].map((c, i) => (
                  <span key={i} style={{ '--i': i } as React.CSSProperties}>{c === ' ' ? '\u00a0' : c}</span>
                ))}
              </span>
              <span className="ac-bv-costura" aria-hidden="true" />
              <svg className="ac-bv-nudo" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" /></svg>
            </span>
          </h1>
          <div className="ac-bv-racha">
            {datos.dias && (
              <ol className="ac-bv-dias" aria-hidden="true">
                {datos.dias.map((d, i) => (
                  <li key={i} className={`${d.hecho ? 'ac-hecho-dia' : ''}${d.hoy ? ' ac-hoy' : ''}`} style={{ '--i': i } as React.CSSProperties}>
                    <i /><span>{d.etiqueta}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="ac-bv-frase" ref={fraseRef}>{datos.frase}</p>
          </div>
          <button type="button" className="ac-bv-cta" ref={ctaRef} onClick={continuar} disabled={saliendo}>
            <span>{datos.cta}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            <i className="ac-bv-cuenta" onAnimationEnd={e => { if (e.animationName === 'ac-cuenta') continuar() }} />
          </button>
        </div>
      )}
    </div>
  )
}
