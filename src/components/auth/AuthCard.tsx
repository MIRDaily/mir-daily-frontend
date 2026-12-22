'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AuthError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabaseBrowser'
import FallingBackground from './FallingBackground'
import type { Visitas } from './visitas'
import LogoCosido, { type LogoCosidoRef } from './LogoCosido'
import Bienvenida, { type MotivoEntrada } from './Bienvenida'
import { validaSiguiente } from './siguiente'
import './acceso.css'

/* ═══════════════════════════════════════════════════════════════════════════
   Pantalla de acceso. Un solo formulario que se transforma entre entrar,
   crear cuenta, recuperar, elegir contraseña nueva (/auth/reset) y enlace
   caducado, sin perder lo escrito. Viene de LAB/login/login-variante-2.html.
   ═══════════════════════════════════════════════════════════════════════════ */

export type ModoAcceso = 'login' | 'registro' | 'recuperar' | 'nueva' | 'caducado'
type Bloque = 'pestanas' | 'email' | 'pass' | 'pass2' | 'fuerza' | 'olvido' | 'social' | 'legal'

type Config = {
  titulo: string
  sub: string | ((email: string) => string)
  boton: string
  cargando: string
  pie: [string, string, ModoAcceso]
  auto: 'current-password' | 'new-password'
  etiqueta: string
  ver: Record<Bloque, boolean>
}

const MODOS: Record<ModoAcceso, Config> = {
  login: {
    titulo: 'Hola de nuevo', sub: 'Entra para seguir con tu racha.', boton: 'Entrar', cargando: 'Entrando…',
    pie: ['¿No tienes cuenta?', 'Crea una', 'registro'], auto: 'current-password', etiqueta: 'Contraseña',
    ver: { pestanas: true, email: true, pass: true, pass2: false, fuerza: false, olvido: true, social: true, legal: true },
  },
  registro: {
    titulo: 'Crea tu cuenta', sub: 'Tu primer Daily te está esperando.', boton: 'Crear cuenta', cargando: 'Creando tu cuenta…',
    pie: ['¿Ya tienes cuenta?', 'Inicia sesión', 'login'], auto: 'new-password', etiqueta: 'Contraseña',
    ver: { pestanas: true, email: true, pass: true, pass2: true, fuerza: true, olvido: false, social: true, legal: true },
  },
  recuperar: {
    titulo: 'Recupera tu acceso', sub: 'Te enviaremos un enlace para elegir una contraseña nueva.', boton: 'Enviar enlace', cargando: 'Enviando…',
    pie: ['¿Ya la recuerdas?', 'Vuelve a entrar', 'login'], auto: 'current-password', etiqueta: 'Contraseña',
    ver: { pestanas: false, email: true, pass: false, pass2: false, fuerza: false, olvido: false, social: false, legal: false },
  },
  nueva: {
    titulo: 'Elige una contraseña nueva', sub: email => `Para ${email || 'tu cuenta'}. Después entrarás directamente.`,
    boton: 'Guardar y entrar', cargando: 'Guardando…',
    pie: ['¿La has recordado?', 'Vuelve a entrar', 'login'], auto: 'new-password', etiqueta: 'Contraseña nueva',
    ver: { pestanas: false, email: false, pass: true, pass2: true, fuerza: true, olvido: false, social: false, legal: false },
  },
  caducado: {
    titulo: 'Ese enlace ya no vale', sub: 'Los enlaces para cambiar la contraseña caducan y solo sirven una vez. Pide otro y ábrelo enseguida.',
    boton: 'Pedir otro enlace', cargando: 'Un momento…',
    pie: ['¿La has recordado?', 'Vuelve a entrar', 'login'], auto: 'current-password', etiqueta: 'Contraseña',
    ver: { pestanas: false, email: false, pass: false, pass2: false, fuerza: false, olvido: false, social: false, legal: false },
  },
}

type Campo = 'email' | 'pass' | 'pass2'
type Accion = 'reenviar' | 'ir-login' | 'ir-recuperar'
type Aviso = { msg: string; info?: boolean; campo?: Campo | null; acciones?: Accion[]; n: number }

/** Errores de Supabase Auth (error.code) en español. */
const ERRORES: Record<string, { msg: string; campo?: Campo; acciones?: Accion[] }> = {
  invalid_credentials: { msg: 'El email o la contraseña no son correctos.', campo: 'pass' },
  email_address_invalid: { msg: 'Ese email no es válido. Revisa que esté bien escrito.', campo: 'email' },
  email_address_not_authorized: { msg: 'Ahora mismo no podemos enviar correos a esa dirección. Prueba con otra.', campo: 'email' },
  email_not_confirmed: { msg: 'Aún no has confirmado tu email: busca el correo que te enviamos al registrarte.', acciones: ['reenviar'] },
  over_request_rate_limit: { msg: 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.' },
  over_email_send_rate_limit: { msg: 'Te hemos enviado un correo hace muy poco. Espera un minuto antes de pedir otro.' },
  weak_password: { msg: 'Esa contraseña es demasiado fácil o ha salido en filtraciones. Prueba con otra más larga.', campo: 'pass' },
  same_password: { msg: 'La contraseña nueva tiene que ser distinta de la que tenías.', campo: 'pass' },
  signup_disabled: { msg: 'Ahora mismo no se pueden crear cuentas nuevas. Vuelve a probar más tarde.' },
  red: { msg: 'No hay conexión. Comprueba internet y vuelve a intentarlo.' },
}
const ERROR_DESCONOCIDO = 'Algo ha fallado. Vuelve a intentarlo en un momento.'

function codigoDe(error: AuthError): string {
  if (error.code) return error.code
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) return 'red'
  const m = error.message.toLowerCase()
  if (m.includes('invalid login')) return 'invalid_credentials'
  if (m.includes('email not confirmed')) return 'email_not_confirmed'
  if (error.status === 429 || m.includes('rate limit')) return 'over_request_rate_limit'
  if (m.includes('failed to fetch') || m.includes('network')) return 'red'
  return 'desconocido'
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const NIVELES = ['Mínimo 8 caracteres', 'Floja', 'Aceptable', 'Buena', 'Fuerte']
function puntua(p: string) {
  if (!p) return 0
  let s = 0
  if (p.length >= 8) s++
  if (/[a-zñ]/.test(p) && /[A-ZÑ]/.test(p)) s++
  if (/\d/.test(p)) s++
  if (/[^A-Za-z0-9ñÑ]/.test(p) || p.length >= 12) s++
  if (p.length < 8) s = Math.min(s, 1)
  return Math.max(1, s)
}

function buildOAuthRedirectUrl(): string {
  const envRedirect = process.env.NEXT_PUBLIC_AUTH_REDIRECT_URL?.trim()
  if (envRedirect) return envRedirect
  const { protocol, hostname, port, origin } = window.location
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0'
  if (!isLocal) return `${origin}/auth/callback`
  return `${protocol}//localhost:${port || '3000'}/auth/callback`
}

const sinMovimiento = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const EASE = 'cubic-bezier(.2,.8,.2,1)'

/* ── Apple, para el lanzamiento ──────────────────────────────────────────
   El botón solo se enseña con NEXT_PUBLIC_ACCESO_APPLE=1. Para encenderlo:
   1) Supabase → Authentication → Providers → Apple: activarlo con el
      Services ID, el Team ID, el Key ID y la clave .p8 de Apple Developer;
      el «Return URL» de Apple es el callback de Supabase que enseña esa misma
      pantalla.
   2) Vercel: NEXT_PUBLIC_ACCESO_APPLE=1 y volver a desplegar.
   Si el botón está a la vista pero Apple sigue apagado en Supabase, se avisa
   en la tarjeta en vez de mandar a la página de error de Supabase. */
const APPLE_VISIBLE = process.env.NEXT_PUBLIC_ACCESO_APPLE === '1'
type Proveedor = 'google' | 'apple'
const NOMBRE_PROVEEDOR: Record<Proveedor, string> = { google: 'Google', apple: 'Apple' }

/** ¿Está el proveedor activado en Supabase? Si no se puede saber, se intenta. */
async function proveedorActivo(p: Proveedor): Promise<boolean> {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!url || !key) return true
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
    if (!r.ok) return true
    const j = (await r.json()) as { external?: Record<string, boolean> }
    return j.external?.[p] !== false
  } catch {
    return true
  }
}
const EASE_PLIEGUE = 'cubic-bezier(.4,0,.2,1)'

/* ── Bloque que se pliega (grid-template-rows 1fr ⇄ 0fr) ───────────────── */
function Plegable({ abierto, c = '', children }: { abierto: boolean; c?: string; children: React.ReactNode }) {
  const [antes, setAntes] = useState(abierto)
  const [moviendo, setMoviendo] = useState(false)
  if (antes !== abierto) { setAntes(abierto); setMoviendo(true) }   // recorta desde el primer fotograma
  useEffect(() => {
    if (!moviendo) return
    const t = setTimeout(() => setMoviendo(false), 560)
    return () => clearTimeout(t)
  }, [moviendo, abierto])
  return (
    <div className={`ac-pl${abierto ? '' : ' ac-cerrado'}${moviendo ? ' ac-moviendo' : ''}`} inert={!abierto}>
      <div className="ac-pl-in"><div className={`ac-pl-c ${c}`}>{children}</div></div>
    </div>
  )
}

/* ── Texto que cambia con un fundido corto; con `alto`, la caja cambia de
      alto a la vez que la tarjeta se pliega, sin salto. ─────────────────── */
function Cambiante({ texto, alto }: { texto: string; alto?: 'si' | 'recorta' }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(texto)
  const destino = useRef(texto)
  const primera = useRef(true)

  useEffect(() => {
    const el = ref.current
    if (!el || texto === destino.current) return
    destino.current = texto
    const quieto = sinMovimiento()
    const caja = el.parentElement
    if (alto && caja && !quieto) {
      const h0 = caja.offsetHeight
      // Altura con el texto nuevo, medida en una copia invisible del mismo ancho.
      const copia = caja.cloneNode(false) as HTMLElement
      copia.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;width:${caja.offsetWidth}px;height:auto;margin:0`
      const s = document.createElement('span'); s.className = 'ac-cambia'; s.textContent = texto
      copia.appendChild(s)
      caja.parentElement?.appendChild(copia)
      const h1 = copia.offsetHeight
      copia.remove()
      if (Math.abs(h1 - h0) >= 1) {
        caja.getAnimations().forEach(a => a.cancel())
        if (alto === 'recorta') caja.style.overflow = 'hidden'
        caja.animate([{ height: `${h0}px` }, { height: `${h1}px` }], { duration: 500, easing: EASE_PLIEGUE })
        setTimeout(() => { caja.style.overflow = '' }, 510)
      }
    }
    el.getAnimations().forEach(a => a.cancel())
    if (!quieto) el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-4px)' }], { duration: 130, easing: 'ease-in', fill: 'forwards' })
    const t = setTimeout(() => setVisible(destino.current), quieto ? 0 : 130)
    return () => clearTimeout(t)
  }, [texto, alto])

  useLayoutEffect(() => {
    const el = ref.current
    if (primera.current) { primera.current = false; return }
    if (!el) return
    el.getAnimations().forEach(a => a.cancel())
    if (!sinMovimiento()) el.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE })
  }, [visible])

  return <span className="ac-cambia" ref={ref}>{visible}</span>
}

const OJO = (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /><path className="ac-tacha" pathLength={1} d="M4 4l16 16" /></svg>
)
const VALIDO = <svg className="ac-valido" viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d="M5 12.5l4.2 4.2L19 7" /></svg>

/**
 * `next` y `error` llegan de la página (los lee el servidor): así la tarjeta
 * sale ya en el HTML y no hay pantalla vacía hasta que carga el JavaScript.
 */
export default function AuthCard({ initialMode = 'login', next = null, errorVuelta = null }: {
  initialMode?: ModoAcceso
  next?: string | null
  errorVuelta?: string | null
}) {
  const siguiente = validaSiguiente(next)

  const [modo, setModo] = useState<ModoAcceso>(initialMode)
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [verPass, setVerPass] = useState(false)
  const [verPass2, setVerPass2] = useState(false)
  const [mayus, setMayus] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [conectando, setConectando] = useState<Proveedor | null>(null)
  const [aviso, setAviso] = useState<Aviso | null>(() =>
    errorVuelta ? {
      n: 0, info: errorVuelta === 'access_denied',
      msg: errorVuelta === 'access_denied'
        ? 'Has cancelado el acceso. Puedes volver a intentarlo o entrar con tu email.'
        : errorVuelta === 'intercambio'
          ? 'No hemos podido abrir la sesión desde ese enlace. Si venías de confirmar tu email, ya está confirmado: entra con tu email y contraseña.'
          : 'No hemos podido completar el acceso. Vuelve a intentarlo en un momento.',
    } : null)
  const [ultimoAviso, setUltimoAviso] = useState<Aviso | null>(aviso)
  const [hecho, setHecho] = useState<{ tipo: 'registro' | 'recuperar'; email: string } | null>(null)
  const [entrada, setEntrada] = useState<{ motivo: MotivoEntrada; desde: DOMRect | null } | null>(null)
  const [lluviaParada, setLluviaParada] = useState(false)
  const [entra, setEntra] = useState(true)
  const [reenvioHasta, setReenvioHasta] = useState(0)
  const [ahora, setAhora] = useState(0)
  const [enviando, setEnviando] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const lluviaRef = useRef<HTMLDivElement>(null)
  const visitasRef = useRef<Visitas | null>(null)
  const tarjetaRef = useRef<HTMLDivElement>(null)
  const cuerpoRef = useRef<HTMLDivElement>(null)
  const logoRef = useRef<LogoCosidoRef>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const passRef = useRef<HTMLInputElement>(null)
  const pass2Ref = useRef<HTMLInputElement>(null)
  const enviarRef = useRef<HTMLButtonElement>(null)
  const accionesRef = useRef<HTMLDivElement>(null)
  const pestanasRef = useRef<HTMLDivElement>(null)
  const pildoraRef = useRef<HTMLSpanElement>(null)
  const tLoginRef = useRef<HTMLButtonElement>(null)
  const tRegistroRef = useRef<HTMLButtonElement>(null)
  const alturaAntes = useRef<number | null>(null)
  const enfocar = useRef<Campo | 'enviar' | null>(null)
  const muelle = useRef({ x: 0, v: 0, raf: 0, t: 0, iniciado: false })

  const cfg = MODOS[modo]
  // El aviso se queda pintado mientras se pliega, para no cerrarse vacío.
  if (aviso && aviso !== ultimoAviso) setUltimoAviso(aviso)
  const avisoPintado = aviso ?? ultimoAviso

  /* ── Arranque: animación de entrada, y en /auth/reset comprobar el enlace. */
  useEffect(() => {
    const t = setTimeout(() => setEntra(false), 2600)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => {
    if (initialMode !== 'nueva') return
    let vivo = true
    const enUrl = `${window.location.search}${window.location.hash}`
    const roto = /error(_code|_description)?=/.test(enUrl)
    // El cliente canjea solo el ?code= del enlace al arrancar (PKCE);
    // getSession espera a que termine.
    void supabase.auth.getSession().then(({ data }) => {
      if (!vivo) return
      const correo = data.session?.user.email
      if (roto || !correo) setModo('caducado')
      else setEmail(correo)
    })
    return () => { vivo = false }
  }, [initialMode])

  /* ── Visitas: el fago y el macrófago, por turnos (visitas/turnos.ts). Se
        cargan aparte, con la tarjeta ya quieta. En /auth/reset no vienen. */
  const conFago = modo === 'login' && !hecho
  const seVa = !!entrada
  const ahoraMismo = useRef({ conFago, seVa })
  useEffect(() => {
    ahoraMismo.current = { conFago, seVa }
    visitasRef.current?.conFago(conFago)
    if (seVa) visitasRef.current?.acaba()
  }, [conFago, seVa])
  // La bienvenida ya lo tapa todo: que no quede nada moviéndose debajo.
  useEffect(() => { if (lluviaParada) visitasRef.current?.quita() }, [lluviaParada])
  useEffect(() => {
    if (initialMode === 'nueva' || sinMovimiento()) return
    let vivo = true
    const t = setTimeout(() => {
      void import('./visitas').then(async ({ creaVisitas }) => {
        const lluvia = lluviaRef.current, tarjeta = tarjetaRef.current, logo = logoRef.current?.piezas()
        if (!vivo || !lluvia || !tarjeta || !logo) return
        const visitas = await creaVisitas({ lluvia, tarjeta, logo, ola: () => logoRef.current?.ola() })
        if (!vivo || ahoraMismo.current.seVa) return visitas.quita()
        visitas.conFago(ahoraMismo.current.conFago)
        visitasRef.current = visitas
      }).catch(() => { /* un adorno: sin él, el acceso funciona igual */ })
    }, 1100)
    return () => {
      vivo = false
      clearTimeout(t)
      visitasRef.current?.quita()
      visitasRef.current = null
    }
  }, [initialMode])

  /* ── Pestaña con muelle: se estira con la velocidad y rebota un poco. */
  useEffect(() => {
    const p = pildoraRef.current
    const tab = modo === 'registro' ? tRegistroRef.current : tLoginRef.current
    if (!p || !tab || (modo !== 'login' && modo !== 'registro')) return
    const M = muelle.current
    const obj = tab.offsetLeft - 4
    const pinta = (s: number) => { p.style.transform = `translateX(${M.x.toFixed(2)}px) scaleX(${s.toFixed(3)})` }
    if (!M.iniciado || sinMovimiento()) { M.iniciado = true; M.x = obj; M.v = 0; pinta(1); return }
    cancelAnimationFrame(M.raf)
    M.t = performance.now()
    const paso = (now: number) => {
      const dt = Math.min(0.034, (now - M.t) / 1000); M.t = now
      const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n
      for (let i = 0; i < n; i++) { const a = -460 * (M.x - obj) - 30 * M.v; M.v += a * h; M.x += M.v * h }
      if (Math.abs(M.x - obj) < 0.25 && Math.abs(M.v) < 4) { M.x = obj; M.v = 0; pinta(1); return }
      pinta(1 + Math.min(Math.abs(M.v) / 5000, 0.16))
      M.raf = requestAnimationFrame(paso)
    }
    M.raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(M.raf)
  }, [modo])

  /* ── Foco tras cambiar de pantalla o al salir un aviso. */
  useLayoutEffect(() => {
    const que = enfocar.current
    if (!que) return
    enfocar.current = null
    const el = que === 'email' ? emailRef.current : que === 'pass' ? passRef.current : que === 'pass2' ? pass2Ref.current : enviarRef.current
    el?.focus({ preventScroll: true })
  }, [modo, aviso])
  useEffect(() => {
    if (!aviso) return
    if (aviso.campo === 'pass' && aviso.msg === ERRORES.invalid_credentials.msg) { passRef.current?.focus({ preventScroll: true }); passRef.current?.select(); return }
    const el = aviso.campo === 'email' ? emailRef.current : aviso.campo === 'pass' ? passRef.current : aviso.campo === 'pass2' ? pass2Ref.current
      : accionesRef.current?.querySelector('button') ?? null
    el?.focus({ preventScroll: true })
  }, [aviso])

  /* ── Correo enviado: la tarjeta cambia de alto sin salto. */
  useLayoutEffect(() => {
    const cuerpo = cuerpoRef.current
    const antes = alturaAntes.current
    alturaAntes.current = null
    if (!cuerpo || antes === null || sinMovimiento()) return
    const despues = cuerpo.offsetHeight
    cuerpo.classList.add('ac-midiendo')
    cuerpo.animate([{ height: `${antes}px` }, { height: `${despues}px` }], { duration: 500, easing: EASE_PLIEGUE })
    const t = setTimeout(() => cuerpo.classList.remove('ac-midiendo'), 510)
    return () => clearTimeout(t)
  }, [hecho])

  /* ── Cuenta atrás de «reenviar». */
  useEffect(() => {
    if (!reenvioHasta) return
    const tic = () => setAhora(Date.now())
    const i = setInterval(tic, 1000)
    const t = setTimeout(tic, 0)
    return () => { clearInterval(i); clearTimeout(t) }
  }, [reenvioHasta])
  const segundosReenvio = Math.max(0, Math.ceil((reenvioHasta - ahora) / 1000))

  /* ── Si se vuelve atrás desde Google o Apple, la página sale de la caché del
        navegador tal cual: el botón no puede quedarse en «Conectando…». */
  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => { if (e.persisted) setConectando(null) }
    window.addEventListener('pageshow', alVolver)
    return () => window.removeEventListener('pageshow', alVolver)
  }, [])

  /* ── Toast. */
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(t)
  }, [toast])

  const sacude = useCallback(() => {
    if (sinMovimiento()) return
    tarjetaRef.current?.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }],
      { duration: 430, easing: 'ease-out' },
    )
    logoRef.current?.niega()
  }, [])

  const muestra = useCallback((a: Omit<Aviso, 'n'>) => {
    setAviso({ ...a, n: Date.now() })
    if (!a.info) sacude()
  }, [sacude])
  const errorDe = useCallback((cod: string) => {
    const e = ERRORES[cod]
    muestra({ msg: e?.msg ?? ERROR_DESCONOCIDO, campo: e?.campo ?? null, acciones: e?.acciones })
  }, [muestra])

  const ponModo = useCallback((m: ModoAcceso, foco: Campo | 'enviar' | null = null) => {
    if (hecho && cuerpoRef.current) alturaAntes.current = cuerpoRef.current.offsetHeight
    setHecho(null)
    setAviso(null)
    setMayus(false)
    setModo(m)
    enfocar.current = foco
  }, [hecho])

  const entrar = useCallback((motivo: MotivoEntrada) => {
    setEntrada({ motivo, desde: tarjetaRef.current?.getBoundingClientRect() ?? null })
  }, [])

  /* ── Enviar ─────────────────────────────────────────────────────────────── */
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (ocupado) return
    setAviso(null)
    if (modo === 'caducado') return ponModo('recuperar', 'email')
    visitasRef.current?.corta()
    // Se lee del propio campo: Chrome puede haber autorrellenado sin que el
    // estado se enterase.
    const em = (emailRef.current?.value ?? email).trim()
    const pw = passRef.current?.value ?? pass
    const pw2 = pass2Ref.current?.value ?? pass2
    if (em !== email) setEmail(em)
    if (pw !== pass) setPass(pw)
    if (modo !== 'nueva' && !EMAIL_RE.test(em)) return muestra({ msg: em ? 'Ese email no parece válido.' : 'Escribe tu email.', campo: 'email' })
    if (modo !== 'recuperar' && !pw) return muestra({ msg: modo === 'nueva' ? 'Escribe la contraseña nueva.' : 'Escribe tu contraseña.', campo: 'pass' })
    if (modo === 'registro' || modo === 'nueva') {
      if (pw.length < 8) return muestra({ msg: 'Usa al menos 8 caracteres.', campo: 'pass' })
      if (pw !== pw2) return muestra({ msg: 'Las contraseñas no coinciden.', campo: 'pass2' })
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) return errorDe('red')

    const m = modo
    setOcupado(true)
    try {
      if (m === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: em, password: pw })
        if (error) return errorDe(codigoDe(error))
        return entrar('login')
      }
      if (m === 'registro') {
        // El enlace de confirmación vuelve por /auth/callback: abre la sesión y
        // da la bienvenida (y de ahí a completar el perfil).
        const { data, error } = await supabase.auth.signUp({ email: em, password: pw, options: { emailRedirectTo: buildOAuthRedirectUrl() } })
        if (error) {
          const cod = codigoDe(error)
          if (cod === 'user_already_exists' || cod === 'email_exists') return yaExiste()
          return errorDe(cod)
        }
        // Con la confirmación de email activada, Supabase no da error si el
        // email ya tiene cuenta (para no revelarlo): devuelve un usuario sin
        // «identities».
        if (data.user && (data.user.identities?.length ?? 0) === 0) return yaExiste()
        if (data.session) return entrar('registro')
        alturaAntes.current = cuerpoRef.current?.offsetHeight ?? null
        setPass(''); setPass2('')
        return setHecho({ tipo: 'registro', email: em })
      }
      if (m === 'recuperar') {
        const { error } = await supabase.auth.resetPasswordForEmail(em, { redirectTo: `${window.location.origin}/auth/reset` })
        if (error) return errorDe(codigoDe(error))
        alturaAntes.current = cuerpoRef.current?.offsetHeight ?? null
        return setHecho({ tipo: 'recuperar', email: em })
      }
      if (m === 'nueva') {
        const { error } = await supabase.auth.updateUser({ password: pw })
        if (error) {
          const cod = codigoDe(error)
          if (cod === 'session_not_found' || error.status === 401 || error.status === 403) return ponModo('caducado', 'enviar')
          return errorDe(cod)
        }
        setToast('Contraseña cambiada.')
        return entrar('nueva')
      }
    } catch {
      errorDe('red')
    } finally {
      setOcupado(false)
    }
  }

  const yaExiste = () => muestra({ msg: 'Ya hay una cuenta con este email.', info: true, acciones: ['ir-login', 'ir-recuperar'] })

  /* ── Reenviar el correo (confirmación o recuperación). Supabase deja uno por minuto. */
  const reenviar = async (tipo: 'registro' | 'recuperar', em: string) => {
    if (Date.now() < reenvioHasta || enviando) return
    setEnviando(true)
    try {
      const { error } = tipo === 'registro'
        ? await supabase.auth.resend({ type: 'signup', email: em, options: { emailRedirectTo: buildOAuthRedirectUrl() } })
        : await supabase.auth.resetPasswordForEmail(em, { redirectTo: `${window.location.origin}/auth/reset` })
      const t = Date.now()
      if (error) {
        const cod = codigoDe(error)
        setToast(ERRORES[cod]?.msg ?? ERROR_DESCONOCIDO)
        if (cod.startsWith('over_')) { setAhora(t); setReenvioHasta(t + 60000) }
        return
      }
      setToast(`Te lo hemos vuelto a enviar a ${em}.`)
      setAhora(t)
      setReenvioHasta(t + 60000)
    } finally {
      setEnviando(false)
    }
  }
  const textoReenviar = (base: string) => enviando ? 'Enviando…' : segundosReenvio > 0 ? `Reenviar en ${segundosReenvio} s` : base

  /* ── Google y Apple: salen de la página y vuelven por /auth/callback →
        /auth/bienvenida, que lee de aquí adónde volver y con quién se entró. */
  const conProveedor = async (p: Proveedor) => {
    if (conectando) return
    visitasRef.current?.corta()
    setAviso(null)
    setConectando(p)
    if (p === 'apple' && !(await proveedorActivo('apple'))) {
      setConectando(null)
      return muestra({ msg: 'Entrar con Apple estará disponible muy pronto. Mientras tanto, usa tu email o Google.', info: true })
    }
    try {
      window.sessionStorage.setItem('acceso.siguiente', siguiente ?? '')
      window.sessionStorage.setItem('acceso.proveedor', p)
    } catch { /* sin almacenamiento */ }
    const { error } = await supabase.auth.signInWithOAuth({ provider: p, options: { redirectTo: buildOAuthRedirectUrl() } })
    if (error) {
      setConectando(null)
      muestra({ msg: `No hemos podido conectar con ${NOMBRE_PROVEEDOR[p]}. Vuelve a intentarlo en un momento.` })
    }
  }

  const alEscribir = (campo: Campo, valor: string) => {
    if (campo === 'email') setEmail(valor)
    else if (campo === 'pass') setPass(valor)
    else setPass2(valor)
    if (aviso) setAviso(null)
  }
  // Solo lo que se teclea: el autorrellenado de Chrome también avisa, pero no hay nadie escribiendo.
  const alTeclear = (e: React.FormEvent) => { if ((e.nativeEvent as InputEvent).inputType) visitasRef.current?.escribe() }
  const teclaMayus = (e: React.KeyboardEvent<HTMLInputElement>) => setMayus(e.getModifierState?.('CapsLock') ?? false)

  const pestanasTecla = (e: React.KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const sig: ModoAcceso = e.key === 'Home' ? 'login' : e.key === 'End' ? 'registro' : modo === 'login' ? 'registro' : 'login'
    ponModo(sig)
    ;(sig === 'login' ? tLoginRef : tRegistroRef).current?.focus()
  }

  const emailOk = EMAIL_RE.test(email.trim())
  const pass2Ok = !!pass2 && pass2 === pass
  const nFuerza = puntua(pass)
  const textoFuerza = nFuerza === 1 && pass.length < 8 ? 'Corta' : NIVELES[nFuerza]
  const marcado = (c: Campo) => aviso?.campo === c
  const sub = typeof cfg.sub === 'function' ? cfg.sub(email.trim()) : cfg.sub
  const ver = cfg.ver

  return (
    <div className={`ac${entra ? ' ac-entra' : ''}`}>
      <FallingBackground pausada={lluviaParada} cajaRef={lluviaRef} />

      <main className="ac-columna" inert={!!entrada}>
        <LogoCosido ref={logoRef} />

        <div className="ac-tarjeta" ref={tarjetaRef}>
          <header className="ac-cab">
            <h1><Cambiante texto={hecho ? (hecho.tipo === 'registro' ? 'Revisa tu correo' : 'Mira tu bandeja') : cfg.titulo} alto="si" /></h1>
            <p><Cambiante texto={hecho ? (hecho.tipo === 'registro' ? 'Solo falta confirmar tu email.' : 'Te hemos enviado un enlace.') : sub} alto="recorta" /></p>
          </header>

          <Plegable abierto={!hecho && ver.pestanas} c="ac-pestanas-margen">
            <div className="ac-pestanas" role="tablist" aria-label="Acceso" ref={pestanasRef} onKeyDown={pestanasTecla}>
              <span className="ac-pildora" ref={pildoraRef} />
              <button type="button" role="tab" ref={tLoginRef} aria-selected={modo === 'login'} tabIndex={modo === 'registro' ? -1 : 0} onClick={() => modo !== 'login' && ponModo('login')}>Iniciar sesión</button>
              <button type="button" role="tab" ref={tRegistroRef} aria-selected={modo === 'registro'} tabIndex={modo === 'registro' ? 0 : -1} onClick={() => modo !== 'registro' && ponModo('registro')}>Crear cuenta</button>
            </div>
          </Plegable>

          <div className="ac-cuerpo" ref={cuerpoRef}>
            {!hecho ? (
              <form method="post" noValidate onSubmit={enviar} onInput={alTeclear}>
                <Plegable abierto={ver.email} c="ac-sin-margen">
                  <div className={`ac-campo${emailOk ? ' ac-ok' : ''}${marcado('email') ? ' ac-mal' : ''}`}>
                    <input id="ac-email" ref={emailRef} name="email" type="email" value={email} onChange={e => alEscribir('email', e.target.value)}
                      autoComplete={modo === 'login' || modo === 'nueva' ? 'username' : 'email'} inputMode="email" autoCapitalize="none" spellCheck={false}
                      placeholder=" " aria-invalid={marcado('email') || undefined} aria-describedby="ac-error" />
                    <label htmlFor="ac-email">Email</label>
                    {VALIDO}
                  </div>
                </Plegable>

                <Plegable abierto={ver.pass}>
                  <div className={`ac-campo${marcado('pass') ? ' ac-mal' : ''}`}>
                    <input id="ac-pass" ref={passRef} name="password" type={verPass ? 'text' : 'password'} value={pass} onChange={e => alEscribir('pass', e.target.value)}
                      autoComplete={cfg.auto} placeholder=" " onKeyDown={teclaMayus} onKeyUp={teclaMayus} onBlur={() => setMayus(false)}
                      aria-invalid={marcado('pass') || undefined} aria-describedby="ac-error" />
                    <label htmlFor="ac-pass">{cfg.etiqueta}</label>
                    <button type="button" className="ac-ojo" aria-label="Mostrar contraseña" aria-pressed={verPass} onClick={() => setVerPass(v => !v)}>{OJO}</button>
                  </div>
                </Plegable>

                <Plegable abierto={mayus} c="ac-poco">
                  <p className="ac-mayus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l7 8h-4v4H9v-4H5z" /><path d="M9 19.5h6" /></svg>Bloq Mayús está activado</p>
                </Plegable>

                <Plegable abierto={ver.fuerza} c="ac-poco">
                  <div className="ac-fuerza" data-n={nFuerza}>
                    <div className="ac-barras" aria-hidden="true"><i /><i /><i /><i /></div>
                    <span className="ac-fuerza-txt" aria-live="polite">{textoFuerza}</span>
                  </div>
                </Plegable>

                <Plegable abierto={ver.pass2}>
                  <div className={`ac-campo ac-dos${pass2Ok ? ' ac-ok' : ''}${marcado('pass2') ? ' ac-mal' : ''}`}>
                    <input id="ac-pass2" ref={pass2Ref} name="password2" type={verPass2 ? 'text' : 'password'} value={pass2} onChange={e => alEscribir('pass2', e.target.value)}
                      autoComplete="new-password" placeholder=" " onKeyDown={teclaMayus} onKeyUp={teclaMayus} onBlur={() => setMayus(false)}
                      aria-invalid={marcado('pass2') || undefined} aria-describedby="ac-error" />
                    <label htmlFor="ac-pass2">Repite la contraseña</label>
                    <button type="button" className="ac-ojo" aria-label="Mostrar la contraseña repetida" aria-pressed={verPass2} onClick={() => setVerPass2(v => !v)}>{OJO}</button>
                    {VALIDO}
                  </div>
                </Plegable>

                <Plegable abierto={ver.olvido} c="ac-poco">
                  <div className="ac-fila-olvido"><button type="button" className="ac-enlace" onClick={() => ponModo('recuperar', 'email')}>¿Has olvidado tu contraseña?</button></div>
                </Plegable>

                <Plegable abierto={!!aviso}>
                  <div className={`ac-error${avisoPintado?.info ? ' ac-info' : ''}`}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.4v.1" /></svg>
                    <div className="ac-error-cuerpo">
                      <span id="ac-error" role="alert">{aviso?.msg ?? ''}</span>
                      {!!avisoPintado?.acciones?.length && (
                        <div className="ac-error-acciones" ref={accionesRef}>
                          {avisoPintado.acciones.map(a => a === 'reenviar' ? (
                            <button key={a} type="button" className="ac-error-accion" disabled={enviando || segundosReenvio > 0} onClick={() => reenviar('registro', email.trim())}>{textoReenviar('Reenviar el correo')}</button>
                          ) : a === 'ir-login' ? (
                            <button key={a} type="button" className="ac-error-accion" onClick={() => { setPass(''); setPass2(''); ponModo('login', 'pass') }}>Iniciar sesión</button>
                          ) : (
                            <button key={a} type="button" className="ac-error-accion" onClick={() => { setPass(''); setPass2(''); ponModo('recuperar', 'email') }}>He olvidado la contraseña</button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </Plegable>

                <button type="submit" ref={enviarRef} className={`ac-primario${ocupado ? ' ac-cargando' : ''}`} aria-busy={ocupado}>
                  <Cambiante texto={ocupado ? cfg.cargando : cfg.boton} />
                  <svg className="ac-flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                  <svg className="ac-mini-ecg" viewBox="0 0 40 16" aria-hidden="true"><path pathLength={1} d="M1 9H12l2-3 2 3h3l2-8 3 14 2-6H27q3-4 6 0H39" /></svg>
                </button>

                <Plegable abierto={ver.social} c="ac-social-margen">
                  <div className="ac-separa">o continúa con</div>
                  <button type="button" className={`ac-social${conectando === 'google' ? ' ac-conectando' : ''}`} onClick={() => conProveedor('google')} aria-busy={conectando === 'google'}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>
                    <Cambiante texto={conectando === 'google' ? 'Conectando con Google…' : 'Continuar con Google'} />
                  </button>
                  {APPLE_VISIBLE && (
                    <button type="button" className={`ac-social ac-apple${conectando === 'apple' ? ' ac-conectando' : ''}`} onClick={() => conProveedor('apple')} aria-busy={conectando === 'apple'}>
                      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.05 20.28c-.96 0-2.04-.68-3.32-.68-1.29 0-2.26.66-3.12.66-.96 0-1.87-.5-2.58-1.35-1.42-1.74-2.11-4.9-1.25-7.38.43-1.24 1.54-2.02 2.76-2.02.93 0 1.76.54 2.4.54.58 0 1.57-.65 2.7-.65 1.14 0 2.22.51 2.91 1.41-2.73 1.46-2.27 5.05.47 6.27-.61 1.41-1.45 2.87-2.61 3.2-.14.04-.26.06-.36.06zM13.23 6.94c0-2.31 1.88-4.22 4.19-4.22.18 0 .36.01.53.04-.12 2.38-1.92 4.26-4.24 4.26-.17 0-.34-.01-.48-.08z" /></svg>
                      <Cambiante texto={conectando === 'apple' ? 'Conectando con Apple…' : 'Continuar con Apple'} />
                    </button>
                  )}
                </Plegable>

                <p className="ac-pie">
                  <Cambiante texto={cfg.pie[0]} />{' '}
                  <button type="button" className="ac-enlace" onClick={() => ponModo(cfg.pie[2], cfg.pie[2] === 'recuperar' || !email ? 'email' : 'pass')}><Cambiante texto={cfg.pie[1]} /></button>
                </p>

                <Plegable abierto={ver.legal} c="ac-legal-margen">
                  <p className="ac-legal">
                    Al continuar, aceptas el <a href="/aviso-legal" target="_blank" rel="noopener">aviso legal</a> y confirmas haber leído la{' '}
                    <a href="/privacidad" target="_blank" rel="noopener">política de privacidad</a>.
                  </p>
                </Plegable>
              </form>
            ) : (
              <div className="ac-hecho">
                <svg className="ac-sobre" viewBox="0 0 96 80" aria-hidden="true">
                  <rect className="ac-sobre-cuerpo" x="8" y="20" width="72" height="50" rx="10" />
                  <path className="ac-sobre-solapa" d="M13 26l31 23 31-23" />
                  <circle className="ac-sobre-sello" cx="77" cy="22" r="15" />
                  <path className="ac-sobre-check" pathLength={1} d="M70 22.5l5 5 9-10" />
                </svg>
                <p>
                  {hecho.tipo === 'registro'
                    ? <>Te hemos enviado un enlace a <b>{hecho.email}</b>. Ábrelo para activar tu cuenta.</>
                    : <>Si <b>{hecho.email}</b> tiene cuenta en MIRDaily, te llegará un enlace para elegir una contraseña nueva.</>}
                </p>
                <button type="button" className="ac-primario" autoFocus onClick={() => ponModo('login', 'pass')}><span>Volver a iniciar sesión</span></button>
                <button type="button" className="ac-enlace" disabled={enviando || segundosReenvio > 0} onClick={() => reenviar(hecho.tipo, hecho.email)}>{textoReenviar('¿No te llega? Reenviar')}</button>
              </div>
            )}
          </div>
        </div>
      </main>

      {entrada && (
        <Bienvenida motivo={entrada.motivo} desde={entrada.desde} siguiente={siguiente} onTapado={() => setLluviaParada(true)} />
      )}

      <div className={`ac-toast${toast ? ' ac-ver' : ''}`} role="status" aria-live="polite">{toast}</div>
    </div>
  )
}
