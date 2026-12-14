// Modo examen y nota: lo puro (test/simulacroExamen.test.ts).
//
// La cuenta atrás la lleva el SERVIDOR: cada respuesta suya dice cuántos segundos quedan. Aquí solo se van
// restando entre una y otra con el reloj monótono del navegador, que no se mueve aunque se cambie la hora del
// ordenador. Si esto se equivoca, el examen se cierra igual a su hora.

/** Lo que dura, para decirlo antes de empezar. Quien lo aplica es el servidor. */
export const SEGUNDOS_EXAMEN = 4.5 * 3600

/** Por debajo de esto, la diferencia con el servidor es el viaje de la petición: no se toca, o el reloj daría saltos. */
const DESFASE_TOLERADO_S = 1.5

export class RelojExamen {
  private readonly ahora: () => number
  private finMs: number

  constructor(restantes: number, ahora: () => number = () => performance.now()) {
    this.ahora = ahora
    this.finMs = ahora() + restantes * 1000
  }

  /** Lo que acaba de decir el servidor. */
  poner(restantes: number): void {
    const fin = this.ahora() + restantes * 1000
    if (Math.abs(fin - this.finMs) > DESFASE_TOLERADO_S * 1000) this.finMs = fin
  }

  /** Segundos que quedan, enteros y nunca negativos. */
  restantes(): number {
    return Math.max(0, Math.ceil((this.finMs - this.ahora()) / 1000))
  }
}

/** «3 h 12 min», «45 min», «menos de 1 min». */
export function formatoQueda(segundos: number): string {
  const min = Math.floor(segundos / 60)
  if (min < 1) return 'menos de 1 min'
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** A qué hora se acaba: «18:32». */
export function horaDeFin(segundos: number, ahora = new Date()): string {
  return new Date(ahora.getTime() + segundos * 1000).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
}

const conComa = (n: number, minimo: number) =>
  n.toLocaleString('es-ES', { minimumFractionDigits: minimo, maximumFractionDigits: 2 }).replace('-', '−')

/** 23.33 → «23,33»; 60 → «60»; -20 → «−20». */
export const formatoNetas = (netas: number) => conComa(netas, 0)
/** Sobre 10 y siempre con dos decimales: «3,89», «10,00». */
export const formatoNota = (nota: number) => conComa(nota, 2)

/* ─── El aviso de «se acabó el tiempo» ───────────────────────────────────── */

const CLAVE_VISTO = 'mirdaily:simulacro:examen-visto'

/** Ya ha visto la corrección de ese examen (o ha cerrado su aviso) en este dispositivo. */
export function examenVisto(sessionId: string): boolean {
  try {
    return localStorage.getItem(CLAVE_VISTO) === sessionId
  } catch {
    return false
  }
}

export function marcarExamenVisto(sessionId: string): void {
  try {
    localStorage.setItem(CLAVE_VISTO, sessionId)
  } catch {
    /* sin almacenamiento, el aviso vuelve a salir: dura 48 horas como mucho */
  }
}
