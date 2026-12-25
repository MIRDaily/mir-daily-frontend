/* Lo que suena con las dos escenas grandes de la pista, la salida y el final. Van con el reloj de la escena
   (Escenario.alPaso), así que si se para a esperar a alguien o se salta, el sonido va detrás. */
import type { GuionAscensor } from './ascensor'
import type { Escenario } from './escenario'
import { lim, ruido } from './medico.js'
import { Puertas } from './puertas.js'
import { SALAS, corta, dePartida, guion, olvidaSonido, pista, preparaSonidos, suena, type Pista } from './sonido'

/** La salida: la cuenta entera en la pista, o la pista y las puertas. */
export function ruidosDeSalida(escenario: Escenario): (ts: number) => void {
  const est = escenario.estadio
  let dicho = false
  const preparados = () => {
    if (!dicho) suena('preparados')
    dicho = true
  }
  const cuenta = guion([[0.28, preparados], [1.3, () => suena('listos', { dura: 0.98 })], [2.28, () => suena('pistoletazo')]])
  const antes = guion([[-1.45, preparados], [-0.6, () => suena('pistoletazo', { vol: 0.8 })], [0, () => suena('portazo')]])
  // Desde «¡Listos!» manda la hora de la escena, que se para mientras se espera a alguien.
  const luego = guion([[Puertas.LIS, () => suena('listos', { dura: 0.72, tono: 1.25 })], [1.92, () => suena('estampida')], [2.58, () => suena('bata')]])
  const estampados = new Set<string>()
  return (ts) => {
    if (est.escena === 'salida') return void cuenta(ts)
    if (est.escena !== 'puertas') return
    // Sin muñecos todavía: siguen agachados.
    const parada = est.entrada?.parada === true
    antes(parada ? Math.min(ts, -0.76) : ts)
    if (parada || ts < 0 || est.hora === undefined) return
    luego(est.hora)
    // Cada uno se estampa cuando llega, también quien entra tarde.
    for (const q of est.reparto?.lista ?? []) {
      if (q.falta || q.vivo < 0.46 || q.vivo > 0.9 || estampados.has(q.r.id)) continue
      estampados.add(q.r.id)
      const i = estampados.size
      suena('estampa', { lado: lim(q.x / 700, -0.8, 0.8), tono: 0.88 + 0.07 * (i % 5), vol: 0.95 - 0.06 * i })
    }
  }
}

/** Las notas de cada planta, en semitonos: suben con el ascensor. */
const NOTAS = [0, 0, 2, 5, 7, 9, 12, 14]

/** El final. `conEscenas`: cada sala tiene su pista; el ascensor dibujado solo lleva los golpes. */
export function ruidosDelFinal(g: GuionAscensor, gana: boolean, conEscenas: boolean) {
  const cosas: [number, () => void][] = []
  const pistas: { id: string; p: Pista; de: number; hasta: number; vel: number; callada: boolean }[] = []
  const pon = (t: number, ...a: Parameters<typeof suena>) => cosas.push([t, () => suena(...a)])
  const relojes: number[] = []
  let hecha = false
  const fiesta = () => {
    if (hecha) return
    hecha = true
    suena(gana ? 'fanfarria' : 'cierre')
    relojes.push(window.setTimeout(() => suena('aplauso', { vol: 0.85 }), 260))
  }

  g.plantas.forEach((p, i) => {
    if (p.sale !== undefined && p.llega !== undefined) {
      pon(p.sale, 'motor', { dura: p.llega - p.sale, tono: 1 + 0.04 * i })
      pon(p.llega, 'planta', { tono: 2 ** (NOTAS[i] / 12) })
    }
    if (p.abre > 0) pon(p.abre, 'puerta_abre', { vol: 0.8 })
    // La de abajo va en su propia pista: es la que se come.
    if (i && p.cierra !== undefined) pon(p.cierra, 'puerta_cierra', { vol: 0.8 })
    if (p.toca !== undefined && p.gira !== undefined) {
      // La flecha salta de cabeza en cabeza y va frenando: las mismas cuentas que en ascensor.js.
      const q = (g.dentro ?? []).filter((d) => d.i >= i).length
      const v = Math.max(q * 2, 5)
      const n = v + (((-v % q) + q) % q)
      for (let k = 0; k < n; k++) pon(p.gira + (1 - (1 - k / n) ** (1 / 2.1)) * (p.toca - p.gira), 'tic', { tono: 0.8 + 0.3 * (k % 2), vol: 0.55 })
      pon(p.toca, 'elegido', { vol: 0.8 })
      pon(p.echa - 0.05, 'guante')
    }
    if (conEscenas) {
      const id = `partida/${p.sala ?? 'azotea'}`
      const vel = p.vel ?? g.vel ?? 1
      pistas.push({ id, p: pista(id, 0.9), de: p.echa, vel, hasta: p.deja ?? g.titulo + 1.6, callada: false })
    }
  })
  pon(g.lejos, 'aleja', { vol: 0.8 })
  // Los fuegos, los mismos que se pintan y donde se pintan, cada vez más lejos.
  const fuegos = [[0, 0, 0.6], [0.14, 1, 0.5], [0.28, 2, 0.5], ...Array.from({ length: 6 }, (_, k) => [0.8 * (k + 1), 11 + k, 0.42 - 0.06 * k])]
  for (const [t, s, vol] of fuegos) pon(g.titulo - 0.18 + t, 'fuego', { lado: 1.3 * (0.14 + 0.72 * ruido(s * 7 + 1) - 0.5), tono: 0.85 + 0.35 * ruido(s * 5 + 2), vol })
  cosas.push([g.titulo, fiesta])
  const va = guion(cosas)

  return {
    fiesta,
    prepara: () => preparaSonidos(pistas.map((q) => q.id)),
    paso(ts: number) {
      // «Saltar»: se calla todo y suena el final.
      if (va(ts)) {
        corta(0.15)
        if (ts >= g.titulo) fiesta()
      }
      for (const q of pistas) {
        if (ts >= q.de && ts < q.hasta) q.p.pon((ts - q.de) * q.vel, q.vel)
        else if (ts >= q.hasta && !q.callada) {
          q.callada = true
          q.p.calla(0.5)
        }
      }
    },
    quita() {
      for (const id of relojes) window.clearTimeout(id)
      for (const q of pistas) {
        q.p.calla(0.2)
        olvidaSonido(q.id)
      }
      corta(0.3)
    },
  }
}

/** Las salas que pueden salir. En cuáles caerán no se sabe aún: con cuatro o más, todas. */
export const salasPara = (jugadores: number) => dePartida(jugadores > 3 ? SALAS : SALAS.slice(0, Math.max(1, jugadores)))
