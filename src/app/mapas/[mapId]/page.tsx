'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { getMap, type MapRecord } from '@/lib/mapas/api'
import LienzoBucle from '@/components/animaciones/LienzoBucle'
import PantallaDeCarga from '@/components/animaciones/PantallaDeCarga'
import { BASE_MAPA, FOTOGRAMA_QUIETO_MAPA, VUELTA_MAPA, pintarMapa } from '@/lib/animaciones/mapaDibujandose'
import { useAnimacionesNuevas } from '@/lib/animaciones/preferencia'
import { leerTituloMapaAbierto } from '@/lib/mapas/tituloAlAbrir'

const sinSuscripcion = () => () => {}

// El editor (React Flow + su CSS) solo se descarga al abrir un mapa, no en la lista.
const cargarEditor = () => import('@/components/mapas/MapEditor')
const MapEditor = dynamic(cargarEditor, {
  ssr: false,
  loading: () => <Centered>Cargando editor…</Centered>,
})

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center text-sm font-medium text-[#7D8A96]">{children}</div>
  )
}

export default function MapaPage() {
  const params = useParams<{ mapId: string }>()
  const mapId = params.mapId
  const [state, setState] = useState<
    | { kind: 'loading' }
    | { kind: 'missing' }
    | { kind: 'error'; message: string }
    /** `vez`: cuántas veces se ha puesto al día sin salir (el mapa cambió en otro sitio). */
    | { kind: 'ready'; map: MapRecord; vez: number; aviso?: string }
  >({ kind: 'loading' })

  /* Con el ajuste «Animaciones nuevas de Studio», mientras llegan el mapa y
     el editor sale el mapa que se dibuja (como en la app), tapándolo todo
     hasta que los dos están: así no se ven los dos «Cargando…» seguidos.
     Apagado, todo queda como siempre. Las dos lecturas van por
     useSyncExternalStore porque el servidor no ve ni el ajuste ni el título. */
  const conCarga = useAnimacionesNuevas()
  const [editorListo, setEditorListo] = useState(false)
  const [cargaFuera, setCargaFuera] = useState(false)
  const tituloAlAbrir = useSyncExternalStore(
    sinSuscripcion,
    () => leerTituloMapaAbierto(mapId),
    () => null,
  )

  useEffect(() => {
    let cancelled = false
    getMap(mapId)
      .then((map) => {
        if (cancelled) return
        setState(map ? { kind: 'ready', map, vez: 0 } : { kind: 'missing' })
      })
      .catch((e: unknown) => {
        if (!cancelled) setState({ kind: 'error', message: e instanceof Error ? e.message : 'Error desconocido' })
      })
    return () => {
      cancelled = true
    }
  }, [mapId])

  // El editor se pide a la vez que el mapa (es el mismo trozo que carga
  // `dynamic`), para saber cuándo está y no levantar la carga antes.
  useEffect(() => {
    if (!conCarga) return
    let cancelled = false
    cargarEditor()
      .catch(() => null)
      .then(() => {
        if (!cancelled) setEditorListo(true)
      })
    return () => {
      cancelled = true
    }
  }, [conCarga])

  // Si no hay mapa que abrir, no hace falta esperar al editor.
  const cargaLista = state.kind !== 'loading' && (editorListo || state.kind !== 'ready')

  return (
    <main className="relative w-full bg-[#FAF7F4]" style={{ height: "100dvh" }}>
      {state.kind === 'loading' && !conCarga && <Centered>Cargando mapa…</Centered>}
      {state.kind === 'missing' && (
        <Centered>
          <div className="text-center">
            <p className="mb-3 text-lg font-bold text-[#2C3E50]">No encontramos este mapa</p>
            <Link href="/mapas" className="font-bold text-[#E8A598]">
              Volver a mis mapas
            </Link>
          </div>
        </Centered>
      )}
      {state.kind === 'error' && <Centered>No se pudo cargar el mapa: {state.message}</Centered>}
      {state.kind === 'ready' && (
        <MapEditor
          key={`${state.map.id}:${state.vez}`}
          mapId={state.map.id}
          initialTitle={state.map.title}
          rawDoc={state.map.doc}
          updatedAt={state.map.updated_at}
          onRecargar={({ title, doc, updated_at }, aviso) => setState({ kind: 'ready', map: { ...state.map, title, doc, updated_at }, vez: state.vez + 1, aviso })}
          aviso={state.aviso}
          sinEntrada={state.vez > 0}
        />
      )}
      {conCarga && !cargaFuera ? (
        <PantallaDeCarga
          className="absolute inset-0 z-[60]"
          listo={cargaLista}
          alTerminar={() => setCargaFuera(true)}
          titulo="Abriendo el mapa"
          detalle={state.kind === 'ready' ? state.map.title || tituloAlAbrir : tituloAlAbrir}
          animacion={
            <LienzoBucle
              pintar={pintarMapa}
              base={BASE_MAPA}
              vuelta={VUELTA_MAPA}
              quieto={FOTOGRAMA_QUIETO_MAPA}
              etiqueta="Un mapa mental se dibuja rama a rama"
            />
          }
        />
      ) : null}
    </main>
  )
}
