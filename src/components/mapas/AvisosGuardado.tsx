'use client'

import { useEffect, useRef, useState } from 'react'
import { CopyPlus, Eye, Replace } from 'lucide-react'

// Lo que el editor de mapas cuenta sobre el guardado, aparte del texto de la barra:
//   · el diálogo cuando el mapa se guardó en otro sitio mientras aquí había cambios;
//   · una franja para lo que necesita al usuario (no cabe, hay una versión nueva, está en la papelera);
//   · un aviso corto cuando el mapa se ha puesto al día solo.

const TINTA = '#2C3E50'
const sombra = { border: `2px solid ${TINTA}`, boxShadow: `4px 4px 0 0 ${TINTA}`, background: '#FFFFFF', color: TINTA } as const

export type Eleccion = 'copia' | 'otro' | 'mio'

const OPCIONES: { id: Eleccion; icono: typeof Eye; titulo: string; detalle: string }[] = [
  { id: 'copia', icono: CopyPlus, titulo: 'Guardar lo mío en una copia', detalle: 'No se pierde nada: lo de aquí pasa a un mapa nuevo y el otro se queda como está.' },
  { id: 'otro', icono: Eye, titulo: 'Ver lo último guardado', detalle: 'Se descarta lo que has cambiado aquí desde el último «Guardado».' },
  { id: 'mio', icono: Replace, titulo: 'Quedarme con lo mío', detalle: 'Lo de aquí sustituye a lo que se guardó en el otro sitio.' },
]

export function DialogoConflicto({ existe, onElegir, onCerrar }: {
  /** false: el mapa ya no existe y solo se puede guardar como uno nuevo. */
  existe: boolean
  onElegir: (e: Eleccion) => Promise<void>
  onCerrar: () => void
}) {
  const [haciendo, setHaciendo] = useState<Eleccion | null>(null)
  const [error, setError] = useState<string | null>(null)
  const caja = useRef<HTMLDivElement>(null)

  // Las teclas del editor (Supr, Tab, Ctrl+Z…) no llegan mientras se elige.
  useEffect(() => {
    caja.current?.querySelector('button')?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
      if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') e.stopPropagation()
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [onCerrar])

  const elegir = async (id: Eleccion) => {
    setHaciendo(id)
    setError(null)
    try {
      await onElegir(id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar. Inténtalo otra vez.')
    } finally {
      setHaciendo(null)
    }
  }

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 1600, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(44,62,80,0.35)' }}>
      <div ref={caja} role="alertdialog" aria-modal="true" aria-labelledby="conflicto-titulo" aria-describedby="conflicto-texto" style={{ ...sombra, width: 'min(460px, 100%)', maxHeight: '100%', overflowY: 'auto', borderRadius: 20, padding: 22 }}>
        <h2 id="conflicto-titulo" style={{ fontSize: '1.15rem', fontWeight: 800, lineHeight: 1.25 }}>
          {existe ? 'Este mapa ha cambiado en otro sitio' : 'Este mapa ya no existe'}
        </h2>
        <p id="conflicto-texto" style={{ marginTop: 6, fontSize: '0.88rem', lineHeight: 1.45, color: '#5D6B78' }}>
          {existe
            ? 'Se ha guardado desde otra pestaña, otro dispositivo o la app mientras lo editabas aquí. No se ha perdido ninguna de las dos versiones. ¿Qué hacemos con tus cambios?'
            : 'Se ha borrado del todo mientras lo tenías abierto. Lo que ves aquí se puede guardar como un mapa nuevo.'}
        </p>
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {OPCIONES.filter((o) => existe || o.id === 'copia').map(({ id, icono: Icono, titulo, detalle }) => (
            <button
              key={id}
              type="button"
              disabled={haciendo !== null}
              onClick={() => void elegir(id)}
              style={{
                display: 'flex', gap: 10, alignItems: 'flex-start', textAlign: 'left', padding: '10px 12px', borderRadius: 14, fontFamily: 'inherit', color: TINTA,
                border: `2px solid ${id === 'copia' ? TINTA : '#D9DEE3'}`, background: id === 'copia' ? '#FCEFEC' : '#FFFFFF',
                cursor: haciendo ? 'default' : 'pointer', opacity: haciendo && haciendo !== id ? 0.5 : 1,
              }}
            >
              <Icono size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden />
              <span>
                <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 800 }}>{haciendo === id ? 'Un momento…' : titulo}</span>
                <span style={{ display: 'block', fontSize: '0.78rem', lineHeight: 1.4, color: '#5D6B78' }}>{detalle}</span>
              </span>
            </button>
          ))}
        </div>
        {error && <p role="alert" style={{ marginTop: 10, fontSize: '0.8rem', fontWeight: 700, color: '#B5483A' }}>{error}</p>}
        <button type="button" onClick={onCerrar} disabled={haciendo !== null} style={{ marginTop: 12, border: 'none', background: 'none', padding: 4, fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 700, color: '#7D8A96', cursor: 'pointer' }}>
          Decidirlo luego (si sales, lo tuyo va a una copia)
        </button>
      </div>
    </div>
  )
}

/** Franja bajo la cabecera: se queda hasta que se resuelve. */
export function FranjaGuardado({ texto, accion, onAccion }: { texto: string; accion?: string; onAccion?: () => void }) {
  return (
    <div role="status" style={{ ...sombra, position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 1300, maxWidth: 'min(560px, calc(100% - 24px))', display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', borderRadius: 14, fontSize: '0.82rem', fontWeight: 700, lineHeight: 1.35 }}>
      <span>{texto}</span>
      {accion && (
        <button type="button" onClick={onAccion} style={{ flexShrink: 0, border: 'none', borderRadius: 10, padding: '6px 12px', background: '#E8A598', color: '#FFFFFF', fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 800, cursor: 'pointer' }}>
          {accion}
        </button>
      )}
    </div>
  )
}

/** Aviso que se va solo. */
export function AvisoBreve({ texto }: { texto: string }) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setVisible(false), 6000)
    return () => clearTimeout(t)
  }, [])
  if (!visible) return null
  return (
    <div role="status" style={{ ...sombra, position: 'absolute', left: '50%', bottom: 28, transform: 'translateX(-50%)', zIndex: 1450, padding: '8px 14px', borderRadius: 12, fontSize: '0.82rem', fontWeight: 700, textAlign: 'center', maxWidth: 'calc(100% - 24px)' }}>
      {texto}
    </div>
  )
}
