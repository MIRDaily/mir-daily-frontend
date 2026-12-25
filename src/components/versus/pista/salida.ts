/* ════════════════════════════════════════════════════════════════════════
   La salida de una partida: la pista, la espera a quien falte y las puertas.

   El servidor abre un paso «preparando» (`preparing`) mientras alguien esté
   cargando, y al terminar pone la hora de la primera pregunta. Esto traduce
   las dos cosas a lo que entiende la escena (puertas.js): cuándo se cierran
   las puertas, quién ha llegado y a qué hora toca «¡Listos!».

   Todas las horas son de este navegador (Date.now()), en milisegundos.
═══════════════════════════════════════════════════════════════════════════ */
import { aQuienSeEspera } from '@/lib/versus/reglas'
import type { VersusPlayer } from '@/lib/versus/types'
import { Ascensor } from './ascensor'
import { preparaCaidas, type Caida } from './caidas'
import type { Escenario } from './escenario'
import { Puertas, type Entrada } from './puertas'

/** La cuenta de la primera pregunta. La marca el servidor. */
export const CUENTA_MS = 3000
/** Cuánto antes de la pregunta queda todo tapado y se puede quitar el lienzo. */
export const DESTAPA_MS = CUENTA_MS - Puertas.FIN * 1000
/** Lo que dura la pista delante de las puertas: lo que se le pide al servidor que espere como poco. */
export const PISTA_MS = Puertas.PREVIA
/** A estas alturas ya se han estampado todos: si aún falta alguien, se dice. */
const SE_DICE_MS = 1350

let completo = false
/** Ya está todo lo que se trae antes de jugar. En la revancha, siempre. */
export const juegoTraido = () => completo

/** Trae el juego por orden de falta que hace. Nunca falla: lo que no llegue tiene recambio.
    El final se va trayendo detrás y no se espera a nadie por él: hasta entonces hay una partida entera. */
export async function traeJuego(caidas: readonly Caida[]): Promise<void> {
  await Puertas.prepara().catch(() => {})
  await Promise.allSettled([Puertas.esperas(), caidas.length ? preparaCaidas(caidas) : null])
  completo = Puertas.lista
  void Ascensor.prepara().catch(() => {})
}

type Opciones = {
  yo: string | null
  /** Cuándo se cierran las puertas. */
  cierra: number
  /** Hasta cuándo se espera como mucho. Null: no hay espera. */
  tope: number | null
  /** Con la pista delante. En la revancha, no. */
  delante: boolean
  /** Para quien no ve el lienzo. */
  dice: (msj: string) => void
}

export class Salida {
  private readonly g: Entrada
  private readonly cuando = new Map<string, number>()
  private readonly relojes = new Set<number>()
  private readonly alArrancar: (() => void)[] = []
  private cierra: number
  private quienes: { cargando: readonly string[]; jugadores: readonly VersusPlayer[] } = { cargando: [], jugadores: [] }
  /** Los muñecos llegaron con la salida ya en marcha. */
  private tarde = false
  /** No van a llegar: se espera a los demás y sale la cuenta de siempre. */
  private sinMunecos = false

  constructor(
    private readonly escenario: Escenario,
    private readonly o: Opciones,
  ) {
    // Sin muñecos no hay puertas: agachados en la pista hasta que lleguen.
    const parada = !Puertas.lista
    this.cierra = o.cierra
    this.g = { delante: o.delante || parada, parada, suelta: null, sabe: 0, llegan: {}, msj: '', espera: null }
    escenario.tensa(parada || o.delante ? 1 : 0)
    escenario.ajusta({ yaVidas: escenario.estadio.vidasSala > 0 })
    escenario.pon('puertas', { entrada: this.g, reparto: null, deGolpe: false }, this.lleva())
    escenario.viaja('llena', { dur: 520, abierto: 1 })
    if (parada) {
      this.tarde = true
      void Puertas.prepara().then(
        () => this.arranca(),
        () => {
          this.sinMunecos = true
          this.llegan(this.quienes.cargando, this.quienes.jugadores)
          this.suena()
        },
      )
    } else this.citaEspera()
  }

  /** Quién sigue cargando, según el servidor. Los demás que estén delante, han llegado. */
  llegan(cargando: readonly string[], jugadores: readonly VersusPlayer[]) {
    this.quienes = { cargando, jugadores }
    const primera = this.cuando.size === 0
    const delante = jugadores.filter((j) => j.connected && !j.left)
    for (const j of delante) {
      if (!cargando.includes(j.id) && !this.cuando.has(j.id)) this.cuando.set(j.id, primera ? 0 : Date.now())
    }
    const faltan = delante.filter((j) => !this.cuando.has(j.id))
    const yo = this.sinMunecos ? false : this.g.parada || faltan.some((j) => j.id === this.o.yo)
    const otros = faltan.filter((j) => j.id !== this.o.yo).map((j) => j.nickname)
    this.g.msj = this.sinMunecos && otros.length === 0 ? '' : aQuienSeEspera(otros, yo)
    this.coloca()
    if (this.g.espera !== null) this.o.dice(this.g.msj)
  }

  /** Ya hay hora. Devuelve false si no hay muñecos con los que salir: toca la cuenta de siempre, en la pista. */
  suelta(empieza: number): boolean {
    this.limpia()
    if (this.g.parada) return false
    this.g.sabe = Math.max(0, this.lleva())
    this.g.suelta = (empieza - this.cierra) / 1000 - (CUENTA_MS / 1000 - Puertas.LIS)
    if (this.g.espera !== null) {
      // Con el último que llega no se avisa aparte: se sale. Solo falta alguien si se ha agotado el plazo.
      const plazo = this.o.tope !== null && Date.now() > this.o.tope - 200
      this.g.msj = plazo ? '¡Salimos ya!' : '¡Ya estamos todos!'
      this.o.dice(this.g.msj)
    }
    this.escenario.despierta()
    return true
  }

  /** Para avisar de que este navegador lo tiene todo. Quien ha llegado tarde avisa al cerrarse las puertas: así se le ve entrar. */
  cuandoSeVea(fn: () => void) {
    if (!this.tarde) fn()
    else if (this.g.parada) this.alArrancar.push(fn)
    else this.en(this.cierra - Date.now(), fn)
  }

  limpia() {
    for (const id of this.relojes) window.clearTimeout(id)
    this.relojes.clear()
  }

  /** Han llegado los muñecos y todos esperan agachados: ahora sí, a correr. */
  private arranca() {
    if (!this.g.parada || this.g.suelta !== null) return
    this.g.parada = false
    this.cierra = Math.max(this.cierra, Date.now() + Puertas.SALTA)
    this.escenario.enHora(this.lleva())
    this.coloca()
    this.citaEspera()
    this.en(this.cierra - Date.now(), () => this.suena())
  }

  private suena() {
    for (const fn of this.alArrancar.splice(0)) fn()
  }

  /** Segundos desde que se cerraron las puertas (negativo, lo que falta). */
  private lleva() {
    return (Date.now() - this.cierra) / 1000
  }

  private coloca() {
    this.g.llegan = Object.fromEntries([...this.cuando].map(([id, t]) => [id, Math.max(0, (t - this.cierra) / 1000)]))
    this.escenario.despierta()
  }

  private citaEspera() {
    this.en(this.cierra + SE_DICE_MS - Date.now(), () => {
      if (this.g.suelta !== null) return
      this.g.espera = this.lleva()
      this.o.dice(this.g.msj)
    })
  }

  private en(ms: number, fn: () => void) {
    const id = window.setTimeout(() => {
      this.relojes.delete(id)
      fn()
    }, Math.max(0, ms))
    this.relojes.add(id)
  }
}
