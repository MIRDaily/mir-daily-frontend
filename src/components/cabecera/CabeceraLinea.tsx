'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import '@/components/cabecera/cabecera.css'
import { creaMotor, type Motor, type PanelId, type Recado } from '@/components/cabecera/motor'
import { colorLlama, dailyHecho, pasosDe } from '@/components/cabecera/datos'
import { PanelAvisos, PanelCreditos, PanelCuenta, PanelRacha } from '@/components/cabecera/Paneles'
import { useCreditosIA } from '@/hooks/useCreditosIA'
import { useProfile } from '@/hooks/useProfile'
import { getAvatarUrl } from '@/lib/avatar'
import { bolsaDelMes } from '@/lib/ia/creditosTexto'
import { rankForLevel } from '@/lib/levels'
import type { HeaderBackAction } from '@/providers/HeaderUIProvider'
import { useNotificationsContext } from '@/providers/NotificationsProvider'
import { useProgressContext } from '@/providers/ProgressProvider'

/* ════════════════════════════════════════════════════════════════════════
   Cabecera «La línea»: el mismo orden que AppHeader (logo, pestañas, créditos,
   racha, avisos, cuenta) y los mismos datos, sin cápsulas ni sombras. El borde
   de abajo es una línea viva que dibuja motor.ts.
═══════════════════════════════════════════════════════════════════════════ */

const PESTANAS = [
  { k: 'studio', href: '/studio', t: 'Studio', i: 'auto_awesome' },
  { k: 'library', href: '/library', t: 'Biblioteca', i: 'local_library' },
  { k: 'daily', href: '/dashboard', t: 'Daily', i: 'today' },
  { k: 'dashboard', href: '/panel', t: 'Panel', i: 'monitoring' },
  { k: 'versus', href: '/versus', t: 'Versus', i: 'swords' },
  { k: 'medguess', href: '/medguess', t: 'MedGuess', i: 'psychology_alt' },
] as const

const fmt = (n: number) => n.toLocaleString('es-ES')
const COLOR = { daily: '#EE9A4D', aviso: '#C4655A', gasto: '#E2A52A' }
let yaEntro = false

/** Cifra que rueda al cambiar. Los dígitos los lleva a mano: React solo pone el hueco. */
function Rueda({ valor }: { valor: number | null }) {
  const ref = useRef<HTMLSpanElement>(null)
  const previo = useRef<number | null | undefined>(undefined)
  useLayoutEffect(() => {
    const n = ref.current
    if (!n || previo.current === valor) return
    const era = previo.current
    previo.current = valor
    const t = valor === null ? '∞' : fmt(valor)
    const antes = typeof era === 'number' ? fmt(era) : ''
    n.replaceChildren(
      ...[...t].map((c, i) => {
        const s = document.createElement('span')
        s.textContent = c
        const viejo = antes[antes.length - t.length + i]
        if (viejo && viejo !== c) {
          const q = document.createElement('s')
          q.textContent = viejo
          s.append(q)
        }
        return s
      }),
    )
    if (!antes || valor === null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      n.querySelectorAll('s').forEach((q) => q.remove())
      return
    }
    const d = valor > (era as number) ? 110 : -110
    n.querySelectorAll('s').forEach((q, i) => {
      q.style.transform = `translateY(${-d}%)`
      const a = q.parentElement!.animate([{ transform: `translateY(${d}%)` }, { transform: 'none' }], { duration: 480, delay: i * 40, easing: 'cubic-bezier(.3,1.2,.4,1)', fill: 'backwards' })
      a.finished.then(() => q.remove()).catch(() => {})
    })
  }, [valor])
  return <span ref={ref} className="cl-num" aria-hidden />
}

/** Lo que se ve en la barra. Va un paso por detrás del dato real mientras el recado viaja por la línea. */
type Vista = { racha: number; hecho: boolean }

export default function CabeceraLinea({ seccion, borrosa, volver }: { seccion: string | null; borrosa: boolean; volver: HeaderBackAction | null }) {
  const ruta = usePathname()
  const cab = useRef<HTMLElement>(null)
  const pie = useRef<HTMLDivElement>(null)
  const motor = useRef<Motor | null>(null)
  const teclado = useRef(false)

  const { profile, loading: cargandoPerfil } = useProfile()
  const { data } = useProgressContext()
  const { unreadCount, unreadLoading } = useNotificationsContext()
  const { activo, saldo, refrescar } = useCreditosIA()

  // El panel abierto es de la página en la que se abrió: al cambiar de página, se cierra solo.
  const [panelAbierto, setPanelAbierto] = useState<{ id: PanelId; ruta: string } | null>(null)
  const abierto = panelAbierto?.ruta === ruta ? panelAbierto.id : null
  // Los paneles se montan al abrirse y siguen ahí hasta que la línea termina de cerrarse.
  const [montados, setMontados] = useState<PanelId[]>([])
  const cierra = useCallback(() => setPanelAbierto(null), [])

  /* ── motor ── */
  useLayoutEffect(() => {
    if (!cab.current || !pie.current) return
    const m = creaMotor(cab.current, pie.current, {
      quieto: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      entrada: !yaEntro,
      alCerrarse: () => setMontados([]),
    })
    yaEntro = true
    motor.current = m
    document.documentElement.classList.add('cl-con-pie')
    return () => {
      motor.current = null
      m.destruye()
      document.documentElement.classList.remove('cl-con-pie')
    }
  }, [])

  const mio: PanelId | null = ruta.startsWith('/profile/creditos') ? 'cred' : ruta.startsWith('/notifications') ? 'avisos' : /^\/(profile|configuracion|admin)/.test(ruta) ? 'cuenta' : null
  const interior = volver !== null
  const primera = useRef(true)
  useLayoutEffect(() => {
    motor.current?.situa({ seccion, mio, interior }, primera.current)
    primera.current = false
  }, [seccion, mio, interior, ruta])
  useLayoutEffect(() => {
    const m = motor.current
    if (!m) return
    if (abierto) m.abre(abierto, teclado.current)
    else m.cierra()
    teclado.current = false
  }, [abierto])
  // El contenido de un panel puede llegar después (avisos): la línea se ajusta a él.
  useEffect(() => {
    if (!abierto) return
    const dentro = cab.current?.querySelector(`[data-pn="${abierto}"] > div`)
    if (!dentro) return
    const o = new ResizeObserver(() => motor.current?.ajusta(abierto))
    o.observe(dentro)
    return () => o.disconnect()
  }, [abierto])

  const pulsa = (id: PanelId) => (e: React.MouseEvent) => {
    teclado.current = e.detail === 0
    if (id === 'cred' && abierto !== 'cred') void refrescar()
    setMontados((m) => (m.includes(id) ? m : [...m, id]))
    setPanelAbierto(abierto === id ? null : { id, ruta })
  }
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.('[data-pn],[data-p]')) setPanelAbierto(null)
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setPanelAbierto(null)
      cab.current?.querySelector<HTMLElement>(`[data-p="${abierto}"]`)?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', tecla)
    }
  }, [abierto])

  /* ── lo que pasa viaja por la línea, y el número cambia cuando llega ── */
  const gesto = useCallback((id: PanelId, clase: string) => {
    const b = cab.current?.querySelector<HTMLElement>(`[data-p="${id}"]`)
    if (!b) return
    b.classList.remove(clase)
    void b.offsetWidth
    b.classList.add(clase)
    setTimeout(() => b.classList.remove(clase), 1000)
  }, [])
  const manda = useCallback((r: Recado) => {
    if (motor.current) motor.current.manda(r)
    else r.alLlegar()
  }, [])
  const prende = useCallback(() => {
    gesto('racha', 'cl-aviva')
    const b = cab.current?.querySelector('[data-p="racha"]')
    if (!b || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (let i = 0; i < 6; i++) {
      const s = document.createElement('i')
      const a = -Math.PI * (0.15 + i * 0.14)
      s.className = 'cl-chispa'
      s.style.setProperty('--dx', `${Math.cos(a) * 22}px`)
      s.style.setProperty('--dy', `${Math.sin(a) * 24}px`)
      b.append(s)
      setTimeout(() => s.remove(), 800)
    }
  }, [gesto])

  const progreso = data?.progress ?? null
  const real = useMemo<Vista | null>(() => (data ? { racha: data.progress.currentStreak, hecho: dailyHecho(data) } : null), [data])
  // Mientras el recado viaja se sigue viendo lo de antes: el número cambia cuando llega.
  const [visto, setVisto] = useState(real)
  const [retenida, setRetenida] = useState<Vista | null>(null)
  if (real !== visto) {
    setVisto(real)
    setRetenida(visto && !visto.hecho && real?.hecho ? visto : null)
  }
  const vista = retenida ?? real
  useEffect(() => {
    if (!retenida) return
    manda({ desde: 'daily', hasta: 'racha', color: COLOR.daily, alLlegar: () => { setRetenida(null); prende() } })
  }, [retenida, manda, prende])

  // Avisos: el primer recuento se pinta tal cual; los que llegan después, viajan. Un cero antes de la
  // primera respuesta no es un dato: es que aún no se ha preguntado.
  const [preguntado, setPreguntado] = useState(false)
  const [contados, setContados] = useState<number | null>(null)
  const [retenidos, setRetenidos] = useState<number | null>(null)
  if (unreadLoading && !preguntado) setPreguntado(true)
  if (!unreadLoading && (preguntado || unreadCount > 0) && contados !== unreadCount) {
    setContados(unreadCount)
    setRetenidos(contados !== null && unreadCount > contados ? contados : null)
  }
  const avisos = retenidos ?? unreadCount
  useEffect(() => {
    if (retenidos === null) return
    manda({ desde: 'fuera', hasta: 'avisos', color: COLOR.aviso, alLlegar: () => { setRetenidos(null); gesto('avisos', 'cl-suena') } })
  }, [retenidos, manda, gesto])

  // Créditos: al gastar, la cifra baja y una moneda va hasta la sección en la que estás.
  const hayCreditos = activo && !!saldo && !!saldo.plan
  const total = hayCreditos && !saldo.ilimitado ? saldo.total : null
  const totalRef = useRef<number | null>(null)
  const gasta = useCallback(() => {
    gesto('cred', 'cl-gira')
    manda({ desde: 'cred', hasta: 'seccion', color: COLOR.gasto, alLlegar: () => {} })
  }, [gesto, manda])
  useEffect(() => {
    const antes = totalRef.current
    totalRef.current = total
    if (antes !== null && total !== null && total < antes) gasta()
  }, [total, gasta])

  /* ── textos ── */
  const nombre = profile?.display_name ?? 'Mi cuenta'
  const avatar = getAvatarUrl(profile?.avatar_id ?? 1)
  const rango = progreso ? rankForLevel(progreso.level) : null
  const xp = progreso ? Math.min(100, (progreso.xpIntoLevel / Math.max(1, progreso.xpForNext)) * 100) : 0
  const llama = colorLlama(vista?.racha ?? 0)
  const faltan = (data?.daily ?? []).filter((c) => c.metric !== 'all_daily' && !c.completed).length
  const mes = saldo ? bolsaDelMes(saldo) : null
  const pocos = !!saldo && !saldo.ilimitado && saldo.puede_usar && !!mes && mes.iniciales > 0 && mes.saldo / mes.iniciales < 0.2
  const pendiente = !!vista && !vista.hecho && !retenida

  const { pasos: migas, aqui } = volver ? pasosDe(volver, ruta) : { pasos: [], aqui: null }
  const rutaMigas = (corta: boolean): ReactNode => {
    const padre = migas.at(-1)
    if (!padre) return null
    return (
      <div className="cl-ruta">
        <Link className="cl-atras" href={padre.href} aria-label={`Volver a ${padre.label}`}><span className="material-symbols-outlined" aria-hidden>arrow_back</span></Link>
        {!corta && migas.map((m, i) => (
          <span key={m.href} style={{ display: 'contents' }}>
            <Link href={m.href}>{m.label}</Link>
            {(aqui || i < migas.length - 1) && <i aria-hidden>/</i>}
          </span>
        ))}
        {(aqui || corta) && <b aria-current="page" title={aqui ?? padre.label}>{aqui ?? padre.label}</b>}
      </div>
    )
  }
  const boton = (id: PanelId, etiqueta: string) => ({
    type: 'button' as const,
    'data-p': id,
    className: `cl-ac cl-ac-${id}${id === 'cred' && pocos ? ' cl-bajo' : ''}`,
    'aria-expanded': abierto === id,
    'aria-label': etiqueta,
    title: etiqueta,
    onClick: pulsa(id),
  })
  const panel = (id: PanelId, etiqueta: string, ancho: number, hijo: ReactNode) => (
    <section key={id} data-pn={id} data-w={ancho} className="cl-pn" aria-label={etiqueta}>
      {montados.includes(id) ? <div>{hijo}</div> : null}
    </section>
  )

  return (
    <>
      {/* `sticky top-0` y data-cabecera: el índice de la guía y el Panel miden la cabecera por ahí. */}
      <nav
        ref={cab}
        data-cabecera
        aria-label="Cabecera"
        className={`cl-cab sticky top-0${borrosa ? ' cl-borrosa' : ''}`}
        style={{ '--cl-rango': rango?.color ?? '#7D8A96', '--cl-f1': llama.cuerpo, '--cl-f2': llama.corazon } as CSSProperties}
      >
        <div className="cl-sombra" data-cl="sombra" />
        <svg className="cl-piel" aria-hidden>
          <path data-cl="fondo" /><path data-cl="linea" /><path data-cl="marca" /><ellipse data-cl="carga" rx="0" ry="0" />
        </svg>
        <div className="cl-fila" data-cl="fila">
          <div className="cl-izq">
            <Link className="cl-logo" data-cl="logo" href="/dashboard" aria-label="MIRDaily, ir al Daily">
              <svg viewBox="0 0 48 48" aria-hidden><path data-cl="figura" d="M42.4 44C42.4 44 36.1 33.9 41.2 24C46.86 12.93 42.2 4 42.2 4L7 4C7 4 11.65 12.93 6 24C.9 33.9 7.27 44 7.27 44Z" /></svg>
              <b data-cl="nombre">MIR<span>Daily</span></b>
            </Link>
            <div className="cl-ruta-barra" data-cl="ruta">
              <span className="contents max-[899px]:hidden">{rutaMigas(false)}</span>
              <span className="hidden max-[899px]:contents">{rutaMigas(true)}</span>
            </div>
          </div>
          <div className="cl-tabs" data-cl="tabs" data-tutorial="nav-pestanas">
            {PESTANAS.map(({ k, href, t }) => (
              <Link key={k} data-k={k} className="cl-tab" href={href} aria-current={seccion === k ? 'page' : undefined} aria-label={k === 'daily' && pendiente ? 'Daily, sin hacer hoy' : undefined}>
                <span className="cl-fina">{t}</span>
                <span className="cl-fuerte" data-cl="fuerte" aria-hidden>{t}</span>
                {k === 'daily' && <i className="cl-pend" data-cl="pend" data-si={pendiente ? '' : undefined} />}
              </Link>
            ))}
          </div>
          <div className="cl-acc" data-cl="acc">
            {hayCreditos && (
              <button {...boton('cred', saldo.ilimitado ? 'Créditos de IA: sin límite' : `${fmt(saldo.total)} créditos de IA`)}>
                <span className="cl-dib" data-cl="dib">
                  <svg viewBox="0 0 64 64" aria-hidden>
                    <circle cx="32" cy="32" r="30" fill="#D9961F" /><circle cx="32" cy="32" r="25.4" fill="#F6C64B" />
                    <path fill="#FFE99E" d="M32 16.5 19 24l11.5 6z" /><path fill="#FFD866" d="m32 16.5 13 7.5-14.5 6z" /><path fill="#F1B53A" d="M45 24v15l-14.5-9z" />
                    <path fill="#D8961F" d="m45 39-13 7.5L30.5 30z" /><path fill="#E6A82D" d="M32 46.5 19 39l11.5-9z" /><path fill="#FBCF63" d="M19 39V24l11.5 6z" />
                    <path fill="none" stroke="#8A5B0A" strokeWidth="2.6" strokeLinejoin="round" d="m32 16.5 13 7.5v15l-13 7.5L19 39V24z" />
                  </svg>
                </span>
                <Rueda valor={total} />
              </button>
            )}
            {vista && (
              <button {...boton('racha', `${vista.racha > 0 ? `${fmt(vista.racha)} ${vista.racha === 1 ? 'día' : 'días'} de racha` : 'Sin racha'}. ${faltan ? `Te ${faltan === 1 ? 'queda un desafío' : `quedan ${faltan} desafíos`} hoy` : 'Desafíos de hoy hechos'}`)}>
                <span className="cl-dib" data-cl="dib">
                  <svg viewBox="3 0 18 25" aria-hidden>
                    <g className="cl-fuego" data-viva={vista.hecho && vista.racha > 0 ? '' : undefined}>
                      <path className="cl-c1" d="M12 1.5c.6 3.9 3.2 5.7 5.1 8.4 1.5 2.1 2.4 4.2 2.4 6.5a7.5 7.5 0 0 1-15 0c0-2.8 1.2-4.8 2.7-6.5.3 1.7 1.1 2.8 2.3 3.3C9 9 9.6 4.6 12 1.5Z" />
                      <path className="cl-c2" d="M12.2 13.7c.4 1.7 3.1 2.7 3.1 5.2a3.3 3.3 0 0 1-6.6 0c0-2.1 1.5-2.6 2.2-3.7.4-.5.9-1 1.3-1.5Z" />
                    </g>
                  </svg>
                </span>
                <Rueda valor={vista.racha} />
              </button>
            )}
            <button {...boton('avisos', avisos ? `Avisos, ${avisos} sin leer` : 'Avisos')}>
              <span className="cl-dib" data-cl="dib">
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path className="cl-badajo" d="M10 20.3a2.2 2.2 0 0 0 4 0" />
                  <path className="cl-cuerpo" d="M12 3.2a5.7 5.7 0 0 0-5.7 5.7c0 4.5-1.2 6.2-2.1 7.3-.4.5-.1 1.1.5 1.1h14.6c.6 0 .9-.6.5-1.1-.9-1.1-2.1-2.8-2.1-7.3A5.7 5.7 0 0 0 12 3.2Z" />
                </svg>
              </span>
              <Cuantos n={avisos} />
            </button>
            <button {...boton('cuenta', progreso ? `Tu cuenta, nivel ${progreso.level}` : 'Tu cuenta')}>
              <span className="cl-aro">
                {progreso && (
                  <svg viewBox="0 0 38 38" aria-hidden>
                    <circle className="cl-via" cx="19" cy="19" r="18" />
                    <circle className="cl-xp" cx="19" cy="19" r="18" pathLength="100" strokeDasharray="100" style={{ strokeDashoffset: 100 - xp }} />
                  </svg>
                )}
                {cargandoPerfil && !profile ? <span className="cl-hueco" /> : <Image src={avatar} alt="" width={46} height={46} />}
                {progreso && <em aria-hidden>{progreso.level}</em>}
              </span>
            </button>
          </div>
        </div>
        <div className="cl-vent" data-cl="vent">
          {panel('cred', 'Créditos de IA', 328, saldo && <PanelCreditos saldo={saldo} cierra={cierra} />)}
          {panel('racha', 'Racha y desafíos', 360, data && vista && <PanelRacha data={data} hecho={vista.hecho} cierra={cierra} />)}
          {panel('avisos', 'Avisos', 380, <PanelAvisos cierra={cierra} />)}
          {panel('cuenta', 'Tu cuenta', 292, <PanelCuenta nombre={nombre} avatar={avatar} admin={!!profile?.is_admin} data={data} cierra={cierra} />)}
        </div>
      </nav>

      <div ref={pie} className="cl-pie">
        <svg aria-hidden><path data-cl="b-fondo" /><path data-cl="b-linea" /><path data-cl="b-marca" /></svg>
        <nav aria-label="Secciones" data-tutorial="nav-pestanas">
          {PESTANAS.map(({ k, href, t, i }) => (
            <Link key={k} data-k={k} href={href} aria-current={seccion === k ? 'page' : undefined}>
              <span className="material-symbols-outlined" aria-hidden>{i}</span>
              <span>{t}</span>
              {k === 'daily' && <i className="cl-pend" data-si={pendiente ? '' : undefined} />}
            </Link>
          ))}
        </nav>
      </div>
    </>
  )
}

/** El número de avisos. Al quedarse a cero se encoge con su última cifra, no con un «0». */
function Cuantos({ n }: { n: number }) {
  const [ultimo, setUltimo] = useState(n)
  if (n > 0 && n !== ultimo) setUltimo(n)
  return <span className="cl-cuantos" data-si={n > 0 ? '' : undefined} aria-hidden>{ultimo > 99 ? '99+' : ultimo}</span>
}
