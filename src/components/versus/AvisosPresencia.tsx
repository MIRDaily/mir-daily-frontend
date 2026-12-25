'use client'

/* Quién se cae, vuelve o se va durante la partida. Salen de comparar la plantilla nueva con la anterior. En la sala
   lo cuenta el marcador (MarcadorSala.tsx): de aquí solo sale que ahora mandas tú. */

import { useEffect, useRef, useState } from 'react'
import type { VersusPlayer } from '@/lib/versus/types'
import { Cara, Ms } from './piezas'

type Estado = 'esta' | 'fuera' | 'ido'
type Aviso = { clave: string; texto: string; avatar: number | null; gris: boolean; saliendo?: boolean }

const VISIBLE_MS = 2800
const SALIDA_MS = 260
const TEXTO: Record<Estado, string> = { esta: 'ha vuelto', fuera: 'se ha desconectado', ido: 'se ha ido' }
const estadoDe = (j: VersusPlayer): Estado => (j.left ? 'ido' : j.connected ? 'esta' : 'fuera')

export default function AvisosPresencia({ jugadores, yo, mando, enSala }: { jugadores: VersusPlayer[]; yo: string | null; mando: boolean; enSala: boolean }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  // Se ajusta al pintar y no en un efecto: encadenaría un render de más por cada plantilla que llega.
  const [visto, setVisto] = useState({ jugadores, mando, vez: 0 })

  if (visto.jugadores !== jugadores || visto.mando !== mando) {
    const vez = visto.vez + 1
    const nuevos: Aviso[] = []
    const antes = new Map(visto.jugadores.map((j) => [j.id, j]))
    if (!enSala) for (const j of jugadores) {
      const a = antes.get(j.id)
      antes.delete(j.id)
      if (!a || j.id === yo || estadoDe(a) === estadoDe(j)) continue
      nuevos.push({ clave: `${j.id}-${vez}`, texto: `${j.nickname} ${TEXTO[estadoDe(j)]}`, avatar: j.avatarId, gris: estadoDe(j) !== 'esta' })
    }
    if (mando && !visto.mando) nuevos.push({ clave: `mando-${vez}`, texto: 'Ahora mandas tú: eres el anfitrión', avatar: null, gris: false })
    setVisto({ jugadores, mando, vez })
    if (nuevos.length) setAvisos((l) => [...l, ...nuevos].slice(-3))
  }

  // Un temporizador por aviso, puesto una sola vez: si se reprogramaran todos con cada aviso nuevo, los que ya
  // llevaban rato volverían a empezar la cuenta.
  const relojes = useRef(new Map<string, number>())
  useEffect(() => {
    for (const { clave } of avisos) {
      if (relojes.current.has(clave)) continue
      relojes.current.set(
        clave,
        window.setTimeout(() => {
          setAvisos((l) => l.map((a) => (a.clave === clave ? { ...a, saliendo: true } : a)))
          relojes.current.set(
            clave,
            window.setTimeout(() => {
              relojes.current.delete(clave)
              setAvisos((l) => l.filter((a) => a.clave !== clave))
            }, SALIDA_MS),
          )
        }, VISIBLE_MS),
      )
    }
  }, [avisos])
  useEffect(() => {
    const pendientes = relojes.current
    return () => {
      pendientes.forEach((id) => window.clearTimeout(id))
      pendientes.clear()
    }
  }, [])

  return (
    <div className={`vs-toasts${enSala ? '' : ' vs-en-partida'}`} role="status" aria-live="polite">
      {avisos.map((a) => (
        <div key={a.clave} className={`vs-toast${a.saliendo ? ' vs-fuera' : ''}`}>
          {a.avatar === null ? <Ms>stars</Ms> : <Cara avatar={a.avatar} className={a.gris ? 'vs-g' : ''} />}
          <span>{a.texto}</span>
        </div>
      ))}
    </div>
  )
}
