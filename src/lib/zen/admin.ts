import { adminFetch } from '@/lib/admin/reports'
import { MOTIVOS, type MotivoDenuncia } from '@/lib/zen/api'

// Revisión de las denuncias de la Sala Zen (/api/admin/zen). El permiso lo valida el servidor.

export type DenunciaZen = {
  id: number
  motivo: MotivoDenuncia
  detalle: string | null
  mensajes: { texto: string; at: string; fijado?: boolean }[]
  nombre_visto: string
  created_at: string
  denunciante: string
  denunciante_usuario: string | null
  /** Con menos de 7 días o casi sin usar: no cuenta para la pausa automática. */
  cuenta_nueva?: boolean
  /** De las que ha puesto esa cuenta antes, cuántas se descartaron y cuántas no. */
  descartadas: number
  aceptadas: number
}

export type PersonaDenunciada = {
  /** Id de la cuenta. El @ va en `arroba`. */
  usuario: string
  nombre: string
  arroba: string | null
  n: number
  hoy: number
  ultima: string
  en_pausa: boolean
  suspendida: boolean
  hasta: string | null
  avisos: number
  suspensiones: number
  denuncias: DenunciaZen[]
}

export type Suspendida = {
  usuario: string
  nombre: string
  arroba: string | null
  origen: 'automatica' | 'admin'
  hasta: string | null
  desde: string
}

export type Resuelta = {
  id: number
  denunciado_id: string
  nombre_visto: string
  motivo: MotivoDenuncia
  estado: 'descartada' | 'avisada' | 'suspendida'
  nota: string | null
  resuelta_at: string
}

export type Accion =
  | { accion: 'descartar' }
  | { accion: 'avisar'; nota: string }
  | { accion: 'suspender'; duracion: '24h' | '7d' | 'indefinida'; nota: string }

const post = (cuerpo: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(cuerpo) })

export const zenAdminApi = {
  cola: () => adminFetch<{ personas: PersonaDenunciada[]; suspendidas: Suspendida[] }>('/zen/denuncias'),
  historial: () => adminFetch<{ denuncias: Resuelta[] }>('/zen/historial').then((r) => r.denuncias),
  resolver: (usuario: string, accion: Accion) => adminFetch<{ ok: true }>('/zen/resolver', post({ usuario, ...accion })),
  levantar: (usuario: string) => adminFetch<{ ok: true }>('/zen/levantar', post({ usuario })),
}

export const textoMotivo = (m: MotivoDenuncia) => MOTIVOS.find((x) => x.clave === m)?.texto ?? m
