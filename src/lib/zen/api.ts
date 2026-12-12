import { supabase } from '@/lib/supabaseBrowser'

// Lo que la Sala Zen pide al servidor: el pase para entrar, los bloqueos y las denuncias. Los mensajes de la
// sala no pasan por él (ver protocolo.ts).

export type MotivoDenuncia = 'acoso' | 'odio' | 'sexual' | 'spam' | 'nombre' | 'otro'

export const MOTIVOS: ReadonlyArray<{ clave: MotivoDenuncia; texto: string }> = [
  { clave: 'acoso', texto: 'Insultos o acoso' },
  { clave: 'odio', texto: 'Odio o discriminación' },
  { clave: 'sexual', texto: 'Contenido sexual' },
  { clave: 'spam', texto: 'Publicidad o spam' },
  { clave: 'nombre', texto: 'Nombre ofensivo' },
  { clave: 'otro', texto: 'Otra cosa' },
]

export class ErrorZen extends Error {
  constructor(
    message: string,
    public estado: number,
    public code: string | null = null,
    public extra: { hasta?: string | null; enRevision?: boolean } = {},
  ) {
    super(message)
  }
}

async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) throw new ErrorZen('Inicia sesión para entrar en una sala compartida', 401)

  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/zen${ruta}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
  })
  const cuerpo = await res.json().catch(() => ({}))
  if (!res.ok) throw new ErrorZen(cuerpo?.error || 'Error del servidor', res.status, cuerpo?.code ?? null, cuerpo)
  return cuerpo as T
}

const enviar = (cuerpo: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(cuerpo) })

export type RespuestaPase = {
  pase: string
  id: string
  /** La hora del servidor: todos los de la sala miden con ella, no con la de su ordenador. */
  ahora: number
  servidor: { x: string; y: string }
  bloqueados: string[]
}

export type Bloqueo = { persona: string; nombre: string; usuario: string | null }

export const zenApi = {
  pase: (cuerpo: { sala: string; pestana: string; llave: string; anterior?: string }) =>
    pedir<RespuestaPase>('/pase', enviar(cuerpo)),
  bloqueos: () => pedir<{ bloqueos: Bloqueo[] }>('/bloqueos').then((r) => r.bloqueos),
  bloquear: (persona: string) => pedir<{ ok: true }>('/bloqueos', enviar({ persona })),
  desbloquear: (persona: string) => pedir<{ ok: true }>(`/bloqueos/${persona}`, { method: 'DELETE' }),
  denunciar: (cuerpo: { pase: string; miPase: string; motivo: MotivoDenuncia; detalle: string; mensajes: unknown[] }) =>
    pedir<{ ok: true; repetida: boolean }>('/denuncias', enviar(cuerpo)),
}
