// Guardado continuo del simulacro en marcha.
//
// Cada respuesta se apunta EN EL DISPOSITIVO al momento (localStorage) y se manda al servidor por lotes:
// a las 5 respuestas, a los 45 s de la primera, al esconder la pestaña o al volver la red. Recargar no pierde
// nada (está en el dispositivo) y otro dispositivo sigue por donde iba el último lote.
//
// Sin React ni red propia: el envío, el almacén y los temporizadores entran por parámetro (test/guardado…).

import { codigoDe } from './errores'
import type { SimulacroAnswer, SimulacroLote, SimulacroResult, SimulacroSavedHighlights, SimulacroTiradaContinuada } from './types'

export const LOTE_RESPUESTAS = 5
export const LOTE_ESPERA_MS = 45_000
const VERSION = 1

/** Espera antes del reintento n (0, 1, 2…): 2 s, 4 s, 8 s… hasta 30 s. */
export function esperaReintento(n: number): number {
  return Math.min(30_000, 2_000 * 2 ** Math.max(0, Math.min(n, 10)))
}

/* ─── Lo que se apunta en el dispositivo ─────────────────────────────────── */

export interface BorradorLocal {
  v: typeof VERSION
  sessionId: string
  turn: number
  /** Respuestas que el servidor aún no ha confirmado, por id de pregunta. */
  respuestas: Record<string, SimulacroAnswer>
  position: number
  elapsedSeconds: number
  /** Ids marcados para revisar y subrayado; null = el servidor ya los tiene. */
  flagged: number[] | null
  highlights: SimulacroSavedHighlights | null
  /** Se pulsó «Finalizar» y el servidor no lo ha confirmado. */
  terminando: boolean
}

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const claveDe = (userId: string) => `mirdaily:simulacro:${userId}`

export function leerBorradorLocal(almacen: Almacen, userId: string): BorradorLocal | null {
  try {
    const b = JSON.parse(almacen.getItem(claveDe(userId)) ?? 'null') as BorradorLocal | null
    return b && b.v === VERSION && typeof b.sessionId === 'string' && b.respuestas && typeof b.respuestas === 'object' ? b : null
  } catch {
    return null
  }
}

export function borrarBorradorLocal(almacen: Almacen, userId: string, sessionId?: string): void {
  try {
    if (sessionId && leerBorradorLocal(almacen, userId)?.sessionId !== sessionId) return
    almacen.removeItem(claveDe(userId))
  } catch {
    /* sin almacenamiento no hay nada que borrar */
  }
}

/* ─── Juntar lo del servidor con lo del dispositivo al continuar ─────────── */

export interface PuntoDePartida {
  respuestas: Map<number, SimulacroAnswer>
  resultados: Map<number, SimulacroResult>
  /** Las que hay que mandar (estaban solo en este dispositivo). */
  sinEnviar: number[]
  flagged: number[]
  highlights: SimulacroSavedHighlights
  marcasSinEnviar: boolean
  subrayadoSinEnviar: boolean
  position: number
  elapsedSeconds: number
  /** Ya se había pulsado «Finalizar» aquí: solo falta que el servidor lo confirme. */
  terminando: boolean
}

const respondida = (a: SimulacroAnswer | undefined) => a != null && (a.selectedIndex != null || a.blank === true)

/**
 * Si nadie lo ha continuado en otro sitio desde que se apuntó (el turno es el siguiente al nuestro), lo del
 * dispositivo es lo último y manda. Si alguien lo continuó entre medias, lo del dispositivo solo rellena lo
 * que el servidor no tenga respondido. Lo ya corregido no lo cambia nadie.
 */
export function juntar(servidor: SimulacroTiradaContinuada, local: BorradorLocal | null): PuntoDePartida {
  const ids = new Set(servidor.questions.map((q) => q.id))
  const respuestas = new Map<number, SimulacroAnswer>()
  for (const { questionId, ...a } of servidor.answers) if (ids.has(questionId)) respuestas.set(questionId, a)
  const resultados = new Map(servidor.results.map((r) => [r.questionId, r]))

  const mio = local?.sessionId === servidor.sessionId ? local : null
  const soyElUltimo = mio != null && mio.turn === servidor.turn - 1

  const sinEnviar: number[] = []
  for (const [clave, a] of Object.entries(mio?.respuestas ?? {})) {
    const id = Number(clave)
    if (!ids.has(id) || resultados.has(id)) continue
    if (!soyElUltimo && respondida(respuestas.get(id))) continue
    respuestas.set(id, a)
    sinEnviar.push(id)
  }
  for (const [id, r] of resultados) respuestas.set(id, respuestaDeResultado(r))

  const marcas = soyElUltimo && mio.flagged ? mio.flagged.filter((id) => ids.has(id)) : null
  const subrayado = soyElUltimo ? mio.highlights : null
  return {
    respuestas,
    resultados,
    sinEnviar,
    flagged: marcas ?? servidor.flaggedQuestionIds,
    highlights: subrayado ?? servidor.highlights,
    marcasSinEnviar: marcas != null,
    subrayadoSinEnviar: subrayado != null,
    position: Math.min(Math.max(0, soyElUltimo ? mio.position : servidor.position), servidor.questions.length - 1),
    elapsedSeconds: Math.max(servidor.elapsedSeconds, soyElUltimo ? mio.elapsedSeconds : 0),
    terminando: soyElUltimo && mio.terminando,
  }
}

/** Lo que consta en el servidor que se respondió. */
export function respuestaDeResultado(r: SimulacroResult): SimulacroAnswer {
  return { selectedIndex: r.selectedIndex ?? null, blank: r.result === 'blank', timeSpent: r.timeSpent }
}

/* ─── El guardado ────────────────────────────────────────────────────────── */

/**
 * al-dia       el servidor lo tiene todo
 * pendiente    hay respuestas por mandar (lo normal entre lote y lote)
 * sin-conexion el último envío falló; se reintenta solo
 * otro-sitio   se ha continuado en otro dispositivo o pestaña: aquí ya no se guarda
 * cerrado      ese simulacro ya no está en marcha
 */
export type EstadoGuardado = 'al-dia' | 'pendiente' | 'sin-conexion' | 'otro-sitio' | 'cerrado'

export interface OpcionesGuardado {
  userId: string
  sessionId: string
  turn: number
  /** Segundos de reloj de la sesión, ahora. */
  reloj: () => number
  enviar: (lote: SimulacroLote) => Promise<unknown>
  enviarAlSalir: (lote: SimulacroLote) => void
  alCambiar?: (estado: EstadoGuardado) => void
  almacen: Almacen
  inicio?: PuntoDePartida
}

export class GuardadoSimulacro {
  private readonly o: OpcionesGuardado
  private respuestas = new Map<number, SimulacroAnswer>()
  private sucias = new Set<number>()
  private flagged: number[] = []
  private flaggedSucio = false
  private highlights: SimulacroSavedHighlights = {}
  private highlightsSucio = false
  private position = 0
  private positionSucia = false
  private terminando = false
  private temporizador: ReturnType<typeof setTimeout> | null = null
  private vence = Infinity
  private enVuelo: Promise<boolean> | null = null
  private fallos = 0
  private parado = false
  private ultimaSalida = 0
  private estado: EstadoGuardado = 'al-dia'

  constructor(opciones: OpcionesGuardado) {
    this.o = opciones
    const i = opciones.inicio
    if (i) {
      this.respuestas = new Map(i.respuestas)
      this.sucias = new Set(i.sinEnviar)
      this.flagged = i.flagged
      this.flaggedSucio = i.marcasSinEnviar
      this.highlights = i.highlights
      this.highlightsSucio = i.subrayadoSinEnviar
      this.position = i.position
    }
    this.apuntar()
    if (this.hayAlgo()) this.programar(this.sucias.size > 0 ? 0 : LOTE_ESPERA_MS)
  }

  get sessionId() {
    return this.o.sessionId
  }
  get turn() {
    return this.o.turn
  }

  /** El usuario ha elegido, cambiado o dejado en blanco una pregunta. */
  responder(id: number, respuesta: SimulacroAnswer): void {
    this.respuestas.set(id, { ...respuesta, timeSpent: respuesta.timeSpent ?? this.respuestas.get(id)?.timeSpent })
    this.sucias.add(id)
    this.tocado(this.respondidasSinEnviar() >= LOTE_RESPUESTAS ? 0 : LOTE_ESPERA_MS)
  }

  /** Segundos acumulados en una pregunta. Viaja con el siguiente lote: por sí solo no provoca ninguno. */
  tiempo(id: number, segundos: number): void {
    const antes = this.respuestas.get(id)
    if (this.parado || antes?.timeSpent === segundos || segundos <= 0) return
    this.respuestas.set(id, { selectedIndex: null, ...antes, timeSpent: segundos })
    this.sucias.add(id)
    if (segundos % 5 === 0) this.apuntar()
  }

  /** Ya corregida en el servidor: no hay nada que mandar de ella. */
  corregida(id: number): void {
    this.sucias.delete(id)
    this.tocado(LOTE_ESPERA_MS)
  }

  posicion(i: number): void {
    if (i === this.position) return
    this.position = i
    this.positionSucia = true
    this.tocado(LOTE_ESPERA_MS)
  }

  marcas(ids: number[]): void {
    this.flagged = ids
    this.flaggedSucio = true
    this.tocado(LOTE_ESPERA_MS)
  }

  subrayado(h: SimulacroSavedHighlights): void {
    this.highlights = h
    this.highlightsSucio = true
    this.tocado(LOTE_ESPERA_MS)
  }

  /** Manda ya lo que haya. true = el servidor lo tiene todo. */
  async vaciar(): Promise<boolean> {
    if (this.enVuelo) await this.enVuelo
    if (this.parado) return false
    if (!this.hayAlgo()) return true
    this.enVuelo = this.mandar().finally(() => {
      this.enVuelo = null
    })
    return this.enVuelo
  }

  /** La pestaña se esconde o se cierra: sale en el acto, sin esperar respuesta. */
  alSalir(): void {
    if (this.parado) return
    this.apuntar()
    // Al recargar avisan dos eventos seguidos (pagehide y visibilitychange): con un envío basta.
    if (this.parado || !this.hayAlgo() || Date.now() - this.ultimaSalida < 1000) return
    this.ultimaSalida = Date.now()
    this.o.enviarAlSalir(this.lote())
  }

  /** «Finalizar»: deja de mandar lotes y devuelve lo que falta, para que viaje con el cierre. */
  terminar(): SimulacroLote {
    this.terminando = true
    this.parar()
    this.apuntar()
    // En el cierre van siempre las marcas y el subrayado: es la última vez.
    return { ...this.lote(), flaggedQuestionIds: this.flagged, highlights: this.highlights }
  }

  /** Confirmado por el servidor (o descartado): fuera del dispositivo. */
  cerrar(): void {
    this.parar()
    borrarBorradorLocal(this.o.almacen, this.o.userId, this.o.sessionId)
  }

  parar(): void {
    this.parado = true
    if (this.temporizador) clearTimeout(this.temporizador)
    this.temporizador = null
    this.vence = Infinity
  }

  /* ── Por dentro ── */

  private hayAlgo() {
    return this.sucias.size > 0 || this.flaggedSucio || this.highlightsSucio || this.positionSucia
  }

  private respondidasSinEnviar() {
    let n = 0
    for (const id of this.sucias) if (respondida(this.respuestas.get(id))) n++
    return n
  }

  private lote(): SimulacroLote {
    return {
      sessionId: this.o.sessionId,
      turn: this.o.turn,
      answers: [...this.sucias].map((id) => ({ questionId: id, ...this.respuestas.get(id)! })),
      position: this.position,
      elapsedSeconds: this.o.reloj(),
      ...(this.flaggedSucio ? { flaggedQuestionIds: this.flagged } : {}),
      ...(this.highlightsSucio ? { highlights: this.highlights } : {}),
    }
  }

  private async mandar(): Promise<boolean> {
    if (this.temporizador) clearTimeout(this.temporizador)
    this.temporizador = null
    this.vence = Infinity

    const enviadas = new Map([...this.sucias].map((id) => [id, this.respuestas.get(id)]))
    const { flagged, highlights, position, flaggedSucio, highlightsSucio } = this
    try {
      await this.o.enviar(this.lote())
    } catch (error) {
      return this.falla(error)
    }
    // Confirmado, salvo lo que haya cambiado mientras viajaba.
    for (const [id, a] of enviadas) if (this.respuestas.get(id) === a) this.sucias.delete(id)
    if (flaggedSucio && this.flagged === flagged) this.flaggedSucio = false
    if (highlightsSucio && this.highlights === highlights) this.highlightsSucio = false
    if (this.position === position) this.positionSucia = false
    this.fallos = 0
    if (this.parado) return true
    this.apuntar()
    if (this.respondidasSinEnviar() > 0) {
      this.programar(LOTE_ESPERA_MS)
      this.cambiar('pendiente')
      return false
    }
    this.cambiar('al-dia')
    return true
  }

  private falla(error: unknown): boolean {
    // Ya se paró (se terminó, o se continuó y hay otro guardado): lo que conteste un envío viejo no cuenta.
    if (this.parado) return false
    const codigo = codigoDe(error)
    if (codigo === 'stale_turn') {
      this.parar()
      this.cambiar('otro-sitio')
    } else if (codigo === 'closed' || codigo === 'not_found') {
      this.parar()
      this.cambiar('cerrado')
    } else {
      this.cambiar('sin-conexion')
      this.programar(esperaReintento(this.fallos++))
    }
    return false
  }

  private tocado(espera: number): void {
    if (this.parado) return
    this.apuntar()
    if (this.parado) return
    if (this.estado === 'al-dia') this.cambiar('pendiente')
    // Sin conexión manda el reintento: no se adelanta con cada respuesta.
    if (this.estado !== 'sin-conexion') this.programar(espera)
  }

  private programar(ms: number): void {
    const vence = Date.now() + ms
    if (this.parado || (this.temporizador && vence >= this.vence)) return
    if (this.temporizador) clearTimeout(this.temporizador)
    this.vence = vence
    this.temporizador = setTimeout(() => {
      this.temporizador = null
      this.vence = Infinity
      void this.vaciar()
    }, ms)
  }

  private cambiar(estado: EstadoGuardado): void {
    if (estado === this.estado) return
    this.estado = estado
    this.o.alCambiar?.(estado)
  }

  private apuntar(): void {
    const { almacen, userId, sessionId, turn } = this.o
    // Otra pestaña de este navegador lo ha continuado: lo suyo manda y no se pisa.
    const previo = leerBorradorLocal(almacen, userId)
    if (previo && previo.sessionId === sessionId && previo.turn > turn) {
      this.parar()
      this.cambiar('otro-sitio')
      return
    }
    const b: BorradorLocal = {
      v: VERSION,
      sessionId,
      turn,
      respuestas: Object.fromEntries([...this.sucias].map((id) => [id, this.respuestas.get(id)!])),
      position: this.position,
      elapsedSeconds: this.o.reloj(),
      flagged: this.flaggedSucio ? this.flagged : null,
      highlights: this.highlightsSucio ? this.highlights : null,
      terminando: this.terminando,
    }
    try {
      almacen.setItem(claveDe(userId), JSON.stringify(b))
    } catch {
      /* almacenamiento lleno o bloqueado: quedan los lotes */
    }
  }
}
