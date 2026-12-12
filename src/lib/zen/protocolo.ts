/**
 * Con quién hablas en la Sala Zen, comprobado.
 *
 * Los mensajes de la sala van de navegador a navegador por Supabase Realtime. El permiso del canal decide
 * quién entra, pero no mira lo que dice cada mensaje: sin esto, cualquiera podría firmar como otro. Hay dos
 * firmas:
 *
 *   1. El PASE, del servidor (POST /api/zen/pase): sala, persona, nombre sacado de la cuenta, la llave
 *      pública de este navegador y cuándo caduca.
 *   2. Cada MENSAJE, de este navegador, con la llave privada de ese pase. No se puede exportar.
 *
 * Quien recibe comprueba las dos y usa el nombre del pase; el que venga en el mensaje da igual. Copiar el pase
 * de otro no sirve sin su llave, y repetir un mensaje suyo tampoco: llevan hora y número.
 *
 * El otro lado es src/services/zen/firma.js del backend: los textos que se firman van iguales.
 * Lógica pura (solo WebCrypto): se prueba en test/zen.test.ts.
 */

/** Lo que dice un pase. Viaja tal cual lo firma el servidor. */
export type DatosPase = {
  v: 1
  /** Canal: `zen:public:<ritmo>` o `zen:code:<código>`. */
  s: string
  /** Esta pestaña en la sala: `<pestaña>.<persona>`. */
  i: string
  /** La persona: siempre el mismo para la misma cuenta, sin decir cuál es. */
  p: string
  /** Nombre público. Puede repetirse entre cuentas; el usuario (`a`), no. */
  n: string
  a?: string
  k: string
  /** Cuándo entró en la sala, según el servidor. De aquí sale quién lleva el reloj. */
  e: number
  iat: number
  exp: number
}

/** Lo que viaja por el canal: quién, qué (texto ya serializado) y su firma. */
export type Sobre = { i: string; d: string; s: string }

export type Persona = DatosPase & { pase: string; llave: CryptoKey; ultimo: number; visto: number }

export type Abierto = { de: Persona; evento: string; t: number; datos: Record<string, unknown>; sobre: Sobre }

const CURVA = { name: 'ECDSA', namedCurve: 'P-256' } as const
const FIRMA = { name: 'ECDSA', hash: 'SHA-256' } as const
/** Un mensaje de hace más de esto no es de ahora: alguien lo está repitiendo. */
export const FRESCO_MS = 30_000
const MAX_DATOS = 4000
const MAX_PERSONAS = 200

const codificador = new TextEncoder()
const bytes = (s: string) => codificador.encode(s)

export function aB64(b: ArrayBuffer | Uint8Array): string {
  let s = ''
  for (const x of b instanceof Uint8Array ? b : new Uint8Array(b)) s += String.fromCharCode(x)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function deB64(s: string): Uint8Array<ArrayBuffer> {
  const crudo = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  const b = new Uint8Array(crudo.length)
  for (let i = 0; i < crudo.length; i++) b[i] = crudo.charCodeAt(i)
  return b
}

// ─── Mi lado ──────────────────────────────────────────────────────────────────

export type MisLlaves = { privada: CryptoKey; publica: string }

/** El par de llaves de esta pestaña. La privada no se puede sacar ni desde la propia página. */
export async function crearLlaves(): Promise<MisLlaves> {
  const par = await crypto.subtle.generateKey(CURVA, false, ['sign', 'verify'])
  return { privada: par.privateKey, publica: aB64(await crypto.subtle.exportKey('raw', par.publicKey)) }
}

const textoDe = (sala: string, i: string, d: string) => bytes(`zen-msg-1\n${sala}\n${i}\n${d}`)

export async function firmarMensaje(
  llaves: MisLlaves,
  yo: { s: string; i: string },
  { evento, t, n, datos }: { evento: string; t: number; n: number; datos: unknown },
): Promise<Sobre> {
  const d = JSON.stringify([evento, t, n, datos])
  return { i: yo.i, d, s: aB64(await crypto.subtle.sign(FIRMA, llaves.privada, textoDe(yo.s, yo.i, d))) }
}

// ─── El lado de quien recibe ──────────────────────────────────────────────────

export function llaveDelServidor({ x, y }: { x: string; y: string }): Promise<CryptoKey> {
  return crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y }, CURVA, false, ['verify'])
}

/** Los datos de un pase firmado por el servidor para esta sala y sin caducar; si no, null. */
export async function leerPase(pase: unknown, servidor: CryptoKey, sala: string, ahora: number): Promise<DatosPase | null> {
  if (typeof pase !== 'string' || pase.length > 1500) return null
  const [cuerpo, firma, ...resto] = pase.split('.')
  if (!cuerpo || !firma || resto.length) return null
  try {
    if (!(await crypto.subtle.verify(FIRMA, servidor, deB64(firma), bytes(`zen-pase-1.${cuerpo}`)))) return null
    const d = JSON.parse(new TextDecoder().decode(deB64(cuerpo))) as DatosPase
    return d.v === 1 && d.s === sala && d.exp > ahora ? d : null
  } catch {
    return null
  }
}

/**
 * Quién hay en la sala, por sus pases, y el único sitio por donde entra un mensaje: `abrir` devuelve lo que
 * dice y quién lo dice de verdad, o null si hay algo que no cuadra.
 *
 * Los mensajes se abren de uno en uno y en orden (el número tiene que ir subiendo).
 */
export class Portero {
  readonly personas = new Map<string, Persona>()
  private cola: Promise<unknown> = Promise.resolve()
  private readonly sala: string
  private readonly servidor: CryptoKey
  private readonly miId: string
  private readonly ahora: () => number

  constructor(sala: string, servidor: CryptoKey, miId: string, ahora: () => number) {
    this.sala = sala
    this.servidor = servidor
    this.miId = miId
    this.ahora = ahora
  }

  abrir(crudo: unknown): Promise<Abierto | null> {
    const r = this.cola.then(() => this.comprobar(crudo)).catch(() => null)
    this.cola = r
    return r
  }

  private async comprobar(crudo: unknown): Promise<Abierto | null> {
    const { i, d, s } = (crudo ?? {}) as Partial<Sobre>
    if (typeof i !== 'string' || typeof d !== 'string' || typeof s !== 'string') return null
    if (i.length > 60 || d.length > MAX_DATOS || s.length > 100 || i === this.miId) return null
    const [evento, t, n, datos] = JSON.parse(d) as [unknown, unknown, unknown, unknown]
    if (typeof evento !== 'string' || typeof t !== 'number' || typeof n !== 'number') return null
    if (!datos || typeof datos !== 'object') return null
    const ahora = this.ahora()
    if (!(Math.abs(ahora - t) < FRESCO_MS)) return null

    let de = this.personas.get(i) ?? null
    if (evento === 'hola') {
      const pase = (datos as { pase?: unknown }).pase
      if (pase !== de?.pase) {
        const nuevo = await leerPase(pase, this.servidor, this.sala, ahora)
        if (!nuevo || nuevo.i !== i || (!de && this.personas.size >= MAX_PERSONAS)) return null
        // Misma llave: es su pase renovado y la cuenta de mensajes sigue.
        de = {
          ...nuevo,
          pase: pase as string,
          llave: de?.k === nuevo.k ? de.llave : await crypto.subtle.importKey('raw', deB64(nuevo.k), CURVA, false, ['verify']),
          ultimo: de?.k === nuevo.k ? de.ultimo : 0,
          visto: ahora,
        }
      }
    }
    if (!de || de.exp <= ahora || n <= de.ultimo) return null
    if (!(await crypto.subtle.verify(FIRMA, de.llave, deB64(s), textoDe(this.sala, i, d)))) return null

    de = { ...de, ultimo: n, visto: ahora }
    this.personas.set(i, de)
    return { de, evento, t, datos: datos as Record<string, unknown>, sobre: { i, d, s } }
  }

  /**
   * Un mensaje de otra persona que reenvía alguien (la nota fijada, para quien llega después). Vale lo que
   * firmó su autor, sea quien sea el que lo trae y aunque ya se haya ido.
   */
  async abrirReenviado(sobre: unknown, pase: unknown, eventoEsperado: string): Promise<{ autor: DatosPase; t: number; datos: Record<string, unknown> } | null> {
    try {
      const { i, d, s } = (sobre ?? {}) as Sobre
      // Con margen: el pase de quien la fijó puede haber caducado con él fuera.
      const autor = await leerPase(pase, this.servidor, this.sala, this.ahora() - 24 * 60 * 60 * 1000)
      if (!autor || autor.i !== i || typeof d !== 'string' || d.length > MAX_DATOS) return null
      const llave = await crypto.subtle.importKey('raw', deB64(autor.k), CURVA, false, ['verify'])
      if (!(await crypto.subtle.verify(FIRMA, llave, deB64(s), textoDe(this.sala, i, d)))) return null
      const [evento, t, , datos] = JSON.parse(d) as [string, number, number, Record<string, unknown>]
      return evento === eventoEsperado ? { autor, t, datos } : null
    } catch {
      return null
    }
  }

  olvidar(i: string) {
    this.personas.delete(i)
  }
}

/** Quién lleva el reloj y el gato: quien antes entró, según el servidor. Igual en todas las pantallas. */
export function anfitrionDe(gente: ReadonlyArray<{ i: string; e: number }>): string | null {
  let mejor: { i: string; e: number } | null = null
  for (const g of gente) if (!mejor || g.e < mejor.e || (g.e === mejor.e && g.i < mejor.i)) mejor = g
  return mejor?.i ?? null
}
