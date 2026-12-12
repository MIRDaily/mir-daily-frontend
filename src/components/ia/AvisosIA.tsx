'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { cancelarTrabajo, marcarVisto, useTrabajosIA } from '@/lib/ia/trabajos'
import { refrescarCreditos } from '@/lib/ia/creditos'
import { avisosDeTrabajos, desdeHace, rutaBorrador, textoElementos, textoEnCurso, type TipoTrabajo, type Trabajo } from '@/lib/ia/trabajosDatos'
import { INK } from '@/components/ia/crear/Kit'

// Lo que la IA tiene entre manos, aunque se cerrara la pestaña que lo pidió: en marcha (con «Cancelar»),
// terminado sin ver, por revisar y lo que falló. En Studio, todo; en cada lista, lo suyo. No pinta nada si
// no hay nada que decir, ni sin sesión, ni si falla (un aviso no rompe la página).

const ICONO: Record<TipoTrabajo, string> = { mapa: 'account_tree', flashcards: 'style', resumenes: 'text_snippet' }
const FONDO: Record<TipoTrabajo, string> = { mapa: '#E1EDF5', flashcards: '#FBE7E2', resumenes: '#E5F0E3' }
/** En Studio no se llena la portada: los demás están en su lista. */
const MAX_BORRADORES = 3

function Fila({ tipo, icono, fondo, titulo, detalle, children, animado = false }: {
  tipo: TipoTrabajo
  icono?: string
  fondo?: string
  titulo: React.ReactNode
  detalle: React.ReactNode
  children?: React.ReactNode
  animado?: boolean
}) {
  return (
    <li
      className="flex min-h-[64px] flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-white px-4 py-3"
      style={{ border: `2px solid ${INK}`, boxShadow: `3px 3px 0 0 ${INK}` }}
      data-aviso-ia={tipo}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#2C3E50]" style={{ border: `2px solid ${INK}`, background: fondo ?? FONDO[tipo] }} aria-hidden>
        <span className={`material-symbols-outlined text-[24px] ${animado ? 'motion-safe:animate-pulse' : ''}`}>{icono ?? ICONO[tipo]}</span>
      </span>
      <span className="min-w-[12rem] flex-1">
        <span className="block break-words text-base font-black leading-tight text-[#2C3E50]">{titulo}</span>
        <span className="block text-xs text-[#5F6C78]">{detalle}</span>
      </span>
      {children && <span className="ml-auto flex shrink-0 items-center gap-2">{children}</span>}
    </li>
  )
}

const BOTON = 'inline-flex min-h-10 items-center rounded-xl px-3.5 py-2 text-sm font-extrabold transition-transform hover:-translate-y-px disabled:opacity-60'
const principal = { border: `2px solid ${INK}`, background: '#E8A598', boxShadow: `2px 2px 0 0 ${INK}`, color: INK }
const secundario = { border: `2px solid ${INK}`, background: '#fff', color: INK }

function EnCurso({ t }: { t: Trabajo }) {
  const [ahora, setAhora] = useState(() => Date.now())
  const [cancelando, setCancelando] = useState(false)
  useEffect(() => {
    const r = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(r)
  }, [])
  return (
    <Fila tipo={t.tipo} titulo={textoEnCurso(t)} detalle={`Desde hace ${desdeHace(t.creado, ahora)} · puedes seguir a lo tuyo`} animado>
      <button
        type="button"
        className={BOTON}
        style={secundario}
        disabled={cancelando}
        onClick={() => {
          if (!window.confirm(`¿Cancelar «${t.titulo}»? No se guardará nada.`)) return
          setCancelando(true)
          void cancelarTrabajo(t.id)
            .catch(() => {})
            .finally(() => {
              setCancelando(false)
              void refrescarCreditos()
            })
        }}
      >
        {cancelando ? 'Cancelando…' : 'Cancelar'}
      </button>
    </Fila>
  )
}

export function AvisosIA({ tipos, borradores: conBorradores = false, onTerminado, className = '' }: {
  /** Solo lo de estas herramientas (por defecto, todas). */
  tipos?: readonly TipoTrabajo[]
  /** También los borradores por revisar (en su lista ya salen aparte). */
  borradores?: boolean
  /** Algo que estaba en marcha ha terminado: la lista de la página debe recargarse. */
  onTerminado?: () => void
  className?: string
}) {
  const { trabajos, borradores } = useTrabajosIA()
  const { enCurso, mapas, fallos } = avisosDeTrabajos(trabajos, tipos)

  // De «en marcha» a no estarlo: ha terminado (o se ha cancelado).
  const antes = useRef<string[]>([])
  const avisar = useRef(onTerminado)
  useEffect(() => {
    avisar.current = onTerminado
  })
  const clave = enCurso.map((t) => t.id).join(' ')
  useEffect(() => {
    const hoy = clave ? clave.split(' ') : []
    const acabados = antes.current.some((id) => !hoy.includes(id))
    antes.current = hoy
    if (acabados) avisar.current?.()
  }, [clave])

  const porRevisar = conBorradores ? borradores.filter((b) => !tipos || tipos.includes(b.tipo)) : []
  if (!enCurso.length && !mapas.length && !fallos.length && !porRevisar.length) return null

  return (
    <ul className={`flex flex-col gap-3 ${className}`} aria-label="Creaciones con IA" aria-live="polite">
      {enCurso.map((t) => (
        <EnCurso key={t.id} t={t} />
      ))}
      {mapas.map((t) => (
        <Fila
          key={t.id}
          tipo="mapa"
          titulo={t.mapas.length === 1 ? `Tu mapa «${t.mapas[0].titulo}» está listo` : `${t.mapas.length} mapas de «${t.titulo}» están listos`}
          detalle={t.fallidos.length ? `No salieron: ${t.fallidos.map((f) => f.titulo).join(', ')}` : 'Ya está guardado en tu cuenta'}
        >
          <button type="button" className={BOTON} style={secundario} onClick={() => marcarVisto(t.id)}>
            Vale
          </button>
          <Link href={t.mapas.length === 1 ? `/mapas/${t.mapas[0].id}?ia=1` : '/mapas'} className={BOTON} style={principal} onClick={() => marcarVisto(t.id)}>
            {t.mapas.length === 1 ? 'Abrir' : 'Verlos'}
          </Link>
        </Fila>
      ))}
      {porRevisar.slice(0, MAX_BORRADORES).map((b) => (
        <Fila key={b.id} tipo={b.tipo} titulo={`${textoElementos(b)} por revisar`} detalle={`De «${b.titulo}» · las hizo la IA y aún no están en ningún grupo`}>
          <Link href={rutaBorrador(b)} className={BOTON} style={principal}>
            Revisar
          </Link>
        </Fila>
      ))}
      {porRevisar.length > MAX_BORRADORES && (
        <li className="px-1 text-sm font-semibold text-[#5F6C78]">
          Y {porRevisar.length - MAX_BORRADORES} más por revisar en <Link href="/flashcards" className="underline">Flashcards</Link> y{' '}
          <Link href="/resumenes" className="underline">Resúmenes activos</Link>.
        </li>
      )}
      {fallos.map((t) => (
        <Fila key={t.id} tipo={t.tipo} icono="error" fondo="#FAEAED" titulo={`No se pudo terminar «${t.titulo}»`} detalle={t.error ?? 'La IA se interrumpió.'}>
          <button type="button" className={BOTON} style={secundario} onClick={() => marcarVisto(t.id)}>
            Entendido
          </button>
        </Fila>
      ))}
    </ul>
  )
}
