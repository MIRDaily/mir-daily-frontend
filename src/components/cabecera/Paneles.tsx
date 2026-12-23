'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { bolsaDelMes, diasHasta, fechaCorta, type Bolsa, type SaldoIA } from '@/lib/ia/creditosTexto'
import { rankForLevel } from '@/lib/levels'
import { getOnboardingDeferredFlag } from '@/lib/onboarding'
import { supabase } from '@/lib/supabaseBrowser'
import { useNotificationsFeed } from '@/hooks/useNotificationsFeed'
import { useNotificationsContext } from '@/providers/NotificationsProvider'
import { formatNotificationTime, resolveNotificationIcon } from '@/service/api/notifications'
import { fetchXpHistory, type Challenge, type ProgressResponse } from '@/services/progressService'
import { diasDeLaSemana, siguienteLlama } from '@/components/cabecera/datos'

/* Los cuatro paneles de la cabecera, con los datos de la cuenta. No llevan caja: la línea los rodea. */

const fmt = (n: number) => n.toLocaleString('es-ES')
const Icono = ({ n }: { n: string }) => <span className="material-symbols-outlined" aria-hidden>{n}</span>
const Barra = ({ de, color }: { de: number; color?: string }) => (
  <div className="cl-barra" style={color ? ({ '--c': color } as CSSProperties) : undefined}>
    <i style={{ width: `${Math.max(0, Math.min(100, de * 100))}%` }} />
  </div>
)

const NOMBRE_BOLSA: Record<Bolsa['tipo'], string> = { periodo: 'Del mes', regalo: 'Regalo del primer mes', prueba: 'Prueba', recarga: 'Recarga', ajuste: 'Regalo del equipo' }
const NOMBRE_PLAN: Record<string, string> = { prueba: 'Prueba', mensual: 'Mensual', anual: 'Anual', admin: 'Equipo' }

export function PanelCreditos({ saldo, cierra }: { saldo: SaldoIA; cierra: () => void }) {
  const mes = bolsaDelMes(saldo)
  const otras = saldo.bolsas.filter((b) => b.tipo !== 'periodo' && b.saldo > 0)
  const quedan = saldo.cancelaciones_gratis_restantes
  return (
    <>
      <div className="cl-par">
        <h2>Créditos de IA</h2>
        <small>
          Plan {NOMBRE_PLAN[saldo.plan ?? ''] ?? saldo.plan}
          {saldo.plan === 'prueba' && saldo.puede_usar ? `, quedan ${diasHasta(saldo.periodo_fin)} días` : ''}
          {!saldo.puede_usar ? ', no activo' : ''}
        </small>
      </div>
      <div className="cl-grande">{saldo.ilimitado ? 'Sin límite' : fmt(saldo.total)}</div>
      {mes && !saldo.ilimitado && (
        <>
          <div style={{ margin: '14px 0 8px' }}>
            <Barra de={mes.iniciales > 0 ? mes.saldo / mes.iniciales : 0} color="#E2A52A" />
          </div>
          <div className="cl-par">
            <span>{fmt(mes.saldo)} de {fmt(mes.iniciales)}</span>
            <small>Se renuevan el {fechaCorta(mes.caduca_at)}</small>
          </div>
        </>
      )}
      {otras.map((b) => (
        <div key={b.id} className="cl-par" style={{ marginTop: 8 }}>
          <span>
            {NOMBRE_BOLSA[b.tipo]}
            <small style={{ display: 'block' }}>{b.congelada ? 'Congelados' : `Hasta el ${fechaCorta(b.caduca_at)}`}</small>
          </span>
          <span className="cl-lat">{fmt(b.saldo)}</span>
        </div>
      ))}
      <hr className="cl-sep" />
      <p style={{ marginBottom: 12 }}>
        Estudiar nunca gasta créditos.
        {!saldo.ilimitado && ` Este mes te ${quedan === 1 ? 'queda 1 cancelación gratis' : `quedan ${fmt(quedan)} cancelaciones gratis`}.`}
      </p>
      <Link className="cl-enl" href="/profile/creditos" onClick={cierra}>Historial y precios<Icono n="arrow_forward" /></Link>
    </>
  )
}

function Reto({ c }: { c: Challenge }) {
  return (
    <div className="cl-reto" data-si={c.completed ? '' : undefined}>
      <b>{c.title}</b>
      <small>{c.completed ? 'Hecho' : `${c.target > 1 ? `${fmt(c.progress)} de ${fmt(c.target)} · ` : ''}${fmt(c.xpReward)} XP`}</small>
      {!c.completed && <p>{c.description}</p>}
      {!c.completed && c.target > 1 && <Barra de={c.progress / c.target} />}
    </div>
  )
}

export function PanelRacha({ data, hecho, cierra }: { data: ProgressResponse; hecho: boolean; cierra: () => void }) {
  const { currentStreak: racha, streakMultiplier: mult } = data.progress
  // Los días con Daily de esta semana salen del historial de XP; mientras llega, los que cubre la racha.
  const [conDaily, setConDaily] = useState<string[]>([])
  useEffect(() => {
    const c = new AbortController()
    fetchXpHistory(c.signal)
      .then((d) => setConDaily(d.filter((x) => (x.by_source?.daily_complete ?? 0) > 0).map((x) => x.day)))
      .catch(() => {})
    return () => c.abort()
  }, [])
  const semana = diasDeLaSemana(racha, data.progress.lastActiveDay, conDaily, hecho)
  const sig = siguienteLlama(racha)
  // «Día redondo» es el premio por completar los otros, no un desafío más.
  const reales = data.daily.filter((c) => c.metric !== 'all_daily')
  const frase = hecho
    ? sig ? `En ${sig} ${sig === 1 ? 'día' : 'días'} tu llama cambia de color.` : 'Tu llama ya está al máximo.'
    : racha > 0 ? 'Haz el Daily para no perder la racha.' : 'Haz el Daily para encender la llama.'
  return (
    <>
      <div className="cl-par">
        <h2>{racha > 0 ? `${fmt(racha)} ${racha === 1 ? 'día' : 'días seguidos'}` : 'Sin racha todavía'}</h2>
        {mult > 1 && <small>×{mult.toLocaleString('es-ES', { maximumFractionDigits: 2 })} de XP</small>}
      </div>
      <p>{frase}</p>
      <div className="cl-semana" role="img" aria-label={`Esta semana has hecho el Daily ${semana.filter((d) => d.si).length} días`}>
        {semana.map((d) => (
          <span key={d.letra} data-si={d.si ? '' : undefined} data-hoy={d.hoy ? '' : undefined}>
            <i><svg viewBox="0 0 12 12"><path d="m2.5 6.500 2.500 2.500 4.500-5.500" /></svg></i>
            {d.letra}
          </span>
        ))}
      </div>
      <hr className="cl-sep" />
      {data.daily.length + data.weekly.length === 0 && <p>Empieza a estudiar y aquí aparecerán tus desafíos.</p>}
      {data.daily.length > 0 && (
        <div>
          <div className="cl-par"><span className="cl-lat">Hoy</span><small>{reales.filter((c) => c.completed).length} de {reales.length}</small></div>
          {data.daily.map((c) => <Reto key={c.code} c={c} />)}
        </div>
      )}
      {data.weekly.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div className="cl-lat">Esta semana</div>
          {data.weekly.map((c) => <Reto key={c.code} c={c} />)}
        </div>
      )}
      <Link className="cl-enl" style={{ marginTop: 10 }} href="/profile" onClick={cierra}>Ver tu progreso<Icono n="arrow_forward" /></Link>
    </>
  )
}

export function PanelAvisos({ cierra }: { cierra: () => void }) {
  const router = useRouter()
  const { items, loading, error, refresh, markOneAsRead, markAllAsRead } = useNotificationsFeed({ filter: 'all', limit: 10, enabled: true })
  const { unreadCount, refreshUnreadCount, decrementUnread, clearUnread } = useNotificationsContext()
  useEffect(() => { refreshUnreadCount({ debounced: true }) }, [refreshUnreadCount])
  const abreAviso = async (item: (typeof items)[number]) => {
    cierra()
    if (item.actionUrl) router.push(item.actionUrl)
    if (!item.unread) return
    if (await markOneAsRead(item.id)) decrementUnread()
    else refreshUnreadCount({ debounced: true })
  }
  let cuerpo: ReactNode
  if (loading || (!items.length && !error && unreadCount > 0)) cuerpo = <div>{[0, 1, 2].map((i) => <div key={i} className="cl-espera" />)}</div>
  else if (error) cuerpo = <p style={{ marginTop: 10 }}>{error} <button type="button" className="cl-enl" onClick={() => void refresh()}>Reintentar</button></p>
  else if (!items.length) cuerpo = <p style={{ marginTop: 10 }}>No tienes avisos por ahora.</p>
  else {
    cuerpo = (
      <ul className="cl-avs">
        {items.slice(0, 5).map((a) => (
          <li key={a.id}>
            <button type="button" data-nuevo={a.unread ? '' : undefined} onClick={() => void abreAviso(a)}>
              <span className="cl-ico"><Icono n={resolveNotificationIcon(a)} /></span>
              <span><b>{a.title}</b><span className="cl-aviso">{a.body}</span><small>{formatNotificationTime(a.createdAt)}</small></span>
            </button>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <>
      <div className="cl-par">
        <h2>Avisos</h2>
        {items.some((i) => i.unread) && (
          <button type="button" className="cl-enl" style={{ fontSize: '.8125rem' }} onClick={async () => { if (await markAllAsRead()) clearUnread() }}>
            Marcar como leídos
          </button>
        )}
      </div>
      {cuerpo}
      <hr className="cl-sep" style={{ marginTop: 10 }} />
      <Link className="cl-enl" href="/notifications" onClick={cierra}>Ver todos<Icono n="arrow_forward" /></Link>
    </>
  )
}

export function PanelCuenta({ nombre, avatar, admin, data, cierra }: { nombre: string; avatar: string; admin: boolean; data: ProgressResponse | null; cierra: () => void }) {
  const p = data?.progress
  const rango = p ? rankForLevel(p.level) : null
  return (
    <>
      <div className="cl-quien">
        {/* eslint-disable-next-line @next/next/no-img-element -- la misma imagen que ya está cargada en la barra */}
        <img src={avatar} alt="" />
        <div><b>{nombre}</b>{p && rango ? `${rango.name}, nivel ${p.level}` : null}</div>
      </div>
      {p && rango && (
        <div>
          <div style={{ margin: '16px 0 7px' }}><Barra de={p.xpIntoLevel / Math.max(1, p.xpForNext)} color={rango.color} /></div>
          <small>{p.level >= p.maxLevel ? 'Has llegado al nivel máximo' : `Te faltan ${fmt(Math.max(0, p.xpForNext - p.xpIntoLevel))} XP para el nivel ${p.level + 1}`}</small>
        </div>
      )}
      <hr className="cl-sep" style={{ marginBottom: 6 }} />
      <div className="cl-menu">
        <Link href={getOnboardingDeferredFlag() ? '/onboarding' : '/profile'} onClick={cierra}><Icono n="person" />Mi perfil</Link>
        <Link href="/configuracion" onClick={cierra}><Icono n="settings" />Configuración</Link>
        {admin && <Link href="/admin/reportes" onClick={cierra}><Icono n="report" />Reportes</Link>}
        {admin && <Link href="/admin/creditos" onClick={cierra}><Icono n="toll" />Créditos de IA</Link>}
      </div>
      <hr className="cl-sep" style={{ margin: '6px 0' }} />
      <div className="cl-menu">
        <button
          type="button"
          className="cl-sal"
          onClick={async () => {
            cierra()
            await supabase.auth.signOut()
            // Navegación dura, como en AppHeader: si no, el middleware rebota /auth -> /dashboard.
            window.location.replace('/auth')
          }}
        >
          <Icono n="logout" />Cerrar sesión
        </button>
      </div>
    </>
  )
}
