/* ════════════════════════════════════════════════════════════════════════
   Quién viene de visita al acceso, y cuándo.

   Hay dos números (el fago que intenta inocular el logo y el macrófago que
   persigue a una bacteria) y nunca coinciden: se turnan. Quien abrió la última
   vez cede el sitio en la siguiente, así que quien entra deprisa todos los días
   los va viendo a los dos.

   Son un guiño, no un fondo: uno al poco de llegar y después pausas de cerca de
   un minuto que se van alargando. Si alguien escribe, el que esté acaba deprisa
   y no viene nadie hasta un rato después de la última tecla.

   Sin DOM: los números se los da visitas/index.ts. Probado en
   test/accesoVisitas.test.ts.
═══════════════════════════════════════════════════════════════════════════ */

export type Visitante = 'fago' | 'caza'

export type Numero = {
  /** ¿Puede venir ahora? */
  puede: () => boolean
  /** Se le llama un poco antes de su turno, para que se vaya bajando lo que necesite. */
  prepara?: () => void
  /** Sale. `alAcabar` se llama siempre, y una vez: `true` si se ha llegado a ver. */
  sale: (alAcabar: (vista: boolean) => void) => void
  /** Que termine deprisa. */
  apura: () => void
  /** Que termine ya. */
  corta: () => void
}

/** En segundos. Para que canse menos (o se vea más), aquí. */
export const AGENDA = {
  /** Desde que la tarjeta está quieta. */
  primera: [1.8, 3.4],
  pausa: [45, 80],
  /** Cada pausa, más larga que la anterior. */
  crece: 1.4,
  tope: 240,
  /** Si no es buen momento, cuánto se espera para volver a mirar. */
  reintento: 4,
  /** Sin visitas tras la última tecla. */
  calma: 12,
  antelacion: 8,
} as const

type Entorno = {
  /** Quién abrió la última vez, o null. */
  ultimo: Visitante | null
  /** Se ha visto el primer número: quien abrió. */
  recuerda: (v: Visitante) => void
  /** La pestaña no se ve, o la persona no quiere movimiento. */
  ausente: () => boolean
  azar?: () => number
  ahora?: () => number
}

const otro = (v: Visitante): Visitante => (v === 'fago' ? 'caza' : 'fago')

export class Turnos {
  private toca: Visitante
  private dentro: Visitante | null = null
  private vistas = 0
  private parado = false
  private calmaHasta = 0
  private relojes: ReturnType<typeof setTimeout>[] = []
  private readonly numeros: Record<Visitante, Numero>
  private readonly entorno: Entorno
  private readonly azar: () => number
  private readonly ahora: () => number

  constructor(numeros: Record<Visitante, Numero>, entorno: Entorno) {
    this.numeros = numeros
    this.entorno = entorno
    this.azar = entorno.azar ?? Math.random
    this.ahora = entorno.ahora ?? (() => performance.now())
    this.toca = entorno.ultimo ? otro(entorno.ultimo) : 'fago'
  }

  empieza() {
    this.programa(this.entre(AGENDA.primera))
  }

  /** Alguien está escribiendo. */
  escribe() {
    this.calmaHasta = this.ahora() + AGENDA.calma * 1000
    if (this.dentro) this.numeros[this.dentro].apura()
  }

  /** Se ha enviado el formulario: el logo y la tarjeta tienen que quedar libres. */
  corta() {
    this.escribe()
    if (this.dentro) this.numeros[this.dentro].corta()
  }

  /** Se acabó: ni una visita más, y quien esté se va. */
  quita() {
    this.parado = true
    this.relojes.forEach(clearTimeout)
    if (this.dentro) this.numeros[this.dentro].corta()
  }

  private entre([a, b]: readonly [number, number]) {
    return a + (b - a) * this.azar()
  }

  private programa(segundos: number) {
    if (this.parado) return
    this.relojes.forEach(clearTimeout)
    this.relojes = [
      setTimeout(() => this.numeros[this.toca].prepara?.(), Math.max(0, segundos - AGENDA.antelacion) * 1000),
      setTimeout(() => this.turno(), segundos * 1000),
    ]
  }

  private turno() {
    if (this.parado) return
    if (this.entorno.ausente() || this.ahora() < this.calmaHasta) return this.programa(AGENDA.reintento)
    // Si a quien le toca no puede, pasa el otro; si tampoco, ya se verá.
    const quien = [this.toca, otro(this.toca)].find((v) => this.numeros[v].puede())
    if (!quien) return this.programa(AGENDA.reintento)
    this.dentro = quien
    this.numeros[quien].sale((vista) => {
      this.dentro = null
      this.toca = otro(quien)
      if (!vista) return this.programa(AGENDA.reintento)
      if (this.vistas === 0) this.entorno.recuerda(quien)
      this.programa(Math.min(AGENDA.tope, this.entre(AGENDA.pausa) * AGENDA.crece ** this.vistas))
      this.vistas += 1
    })
  }
}
