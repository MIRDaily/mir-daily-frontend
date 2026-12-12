// Guardado continuo del simulacro (lib/simulacro/guardado.ts): se apunta en el dispositivo al momento, viaja
// por lotes y, al continuar, se junta con lo que tiene el servidor sin perder ni pisar nada.
import { afterEach, beforeEach, describe, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { SimulacroApiError } from '../src/lib/simulacro/errores'
import {
  borrarBorradorLocal,
  esperaReintento,
  GuardadoSimulacro,
  juntar,
  leerBorradorLocal,
  LOTE_ESPERA_MS,
  type BorradorLocal,
  type EstadoGuardado,
} from '../src/lib/simulacro/guardado'
import type { SimulacroLote, SimulacroResult, SimulacroTiradaContinuada } from '../src/lib/simulacro/types'

const U = 'usuario-1'
const S = 'sesion-1'

function almacenFalso() {
  const datos = new Map<string, string>()
  return {
    datos,
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  }
}

/** Un servidor que contesta lo que se le diga y apunta los lotes. */
function montar(opciones: { turn?: number; almacen?: ReturnType<typeof almacenFalso> } = {}) {
  const almacen = opciones.almacen ?? almacenFalso()
  const lotes: SimulacroLote[] = []
  const alSalir: SimulacroLote[] = []
  const estados: EstadoGuardado[] = []
  const red: { error: unknown; antes?: () => void } = { error: null }
  const g = new GuardadoSimulacro({
    userId: U,
    sessionId: S,
    turn: opciones.turn ?? 1,
    reloj: () => 100,
    enviar: async (l) => {
      lotes.push(structuredClone(l))
      red.antes?.()
      if (red.error) throw red.error
    },
    enviarAlSalir: (l) => void alSalir.push(l),
    alCambiar: (e) => void estados.push(e),
    almacen,
  })
  const local = () => leerBorradorLocal(almacen, U)
  return { g, almacen, lotes, alSalir, estados, red, local }
}

const opcion = (n: number, t = 5) => ({ selectedIndex: n, timeSpent: t })
/** Deja correr los envíos ya lanzados (los temporizadores son falsos; las promesas, no). */
const respirar = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 }))
afterEach(() => mock.timers.reset())

describe('lotes', () => {
  test('cada respuesta queda en el dispositivo al momento, sin esperar al servidor', () => {
    const { g, lotes, local } = montar()
    g.responder(10, opcion(2))
    g.posicion(4)
    assert.deepEqual(local()?.respuestas, { 10: { selectedIndex: 2, timeSpent: 5 } })
    assert.equal(local()?.position, 4)
    assert.equal(lotes.length, 0)
  })

  test('van juntas: a los 45 s de la primera, o en cuanto hay 5', async () => {
    const { g, lotes, local, estados } = montar()
    g.responder(1, opcion(0))
    mock.timers.tick(LOTE_ESPERA_MS - 1)
    g.responder(2, opcion(1))
    assert.equal(lotes.length, 0)
    mock.timers.tick(1)
    await respirar()
    assert.deepEqual(lotes.map((l) => l.answers.map((a) => a.questionId)), [[1, 2]])
    assert.deepEqual(local()?.respuestas, {}, 'confirmadas: ya no hacen falta en el dispositivo')

    for (const id of [3, 4, 5, 6, 7]) g.responder(id, opcion(0))
    mock.timers.tick(0)
    await respirar()
    assert.equal(lotes.length, 2)
    assert.equal(lotes[1].answers.length, 5)
    assert.deepEqual(estados, ['pendiente', 'al-dia', 'pendiente', 'al-dia'])
  })

  test('el tiempo por pregunta viaja con el lote, pero no provoca ninguno', async () => {
    const { g, lotes } = montar()
    for (let s = 1; s <= 60; s++) g.tiempo(1, s)
    mock.timers.tick(10 * LOTE_ESPERA_MS)
    await respirar()
    assert.equal(lotes.length, 0)
    g.responder(2, { selectedIndex: null, blank: true })
    await g.vaciar()
    assert.deepEqual(lotes[0].answers, [
      { questionId: 1, selectedIndex: null, timeSpent: 60 },
      { questionId: 2, selectedIndex: null, blank: true, timeSpent: undefined },
    ])
  })

  test('lo que cambia mientras el lote viaja no se da por guardado', async () => {
    const { g, lotes, red, local } = montar()
    g.responder(1, opcion(0))
    red.antes = () => {
      red.antes = undefined
      g.responder(1, opcion(3))
    }
    assert.equal(await g.vaciar(), false)
    assert.equal(local()?.respuestas[1].selectedIndex, 3)
    mock.timers.tick(LOTE_ESPERA_MS)
    await respirar()
    assert.equal(lotes[1].answers[0].selectedIndex, 3)
  })

  test('marcas y subrayado solo van cuando cambian', async () => {
    const { g, lotes } = montar()
    g.responder(1, opcion(0))
    await g.vaciar()
    assert.equal('flaggedQuestionIds' in lotes[0], false)
    g.marcas([1])
    g.subrayado({ 1: { w: 4, r: [[0, 1]] } })
    await g.vaciar()
    assert.deepEqual([lotes[1].flaggedQuestionIds, lotes[1].highlights], [[1], { 1: { w: 4, r: [[0, 1]] } }])
    g.posicion(3)
    await g.vaciar()
    assert.equal('highlights' in lotes[2], false)
  })

  test('una pregunta ya corregida no se vuelve a mandar', async () => {
    const { g, lotes, local } = montar()
    g.responder(1, opcion(0))
    g.corregida(1)
    assert.deepEqual(local()?.respuestas, {})
    g.responder(2, opcion(0))
    await g.vaciar()
    assert.deepEqual(lotes[0].answers.map((a) => a.questionId), [2])
  })
})

describe('sin conexión', () => {
  test('reintenta cada vez más espaciado, no pierde nada y no acelera con cada respuesta', async () => {
    const { g, lotes, red, estados, local } = montar()
    red.error = new TypeError('Failed to fetch')
    g.responder(1, opcion(0))
    await g.vaciar()
    assert.deepEqual(estados, ['pendiente', 'sin-conexion'])
    for (const id of [2, 3, 4, 5, 6, 7]) g.responder(id, opcion(0))
    mock.timers.tick(1999)
    await respirar()
    assert.equal(lotes.length, 1)
    mock.timers.tick(1)
    await respirar()
    assert.equal(lotes.length, 2)
    mock.timers.tick(3999)
    await respirar()
    assert.equal(lotes.length, 2, 'el segundo reintento espera el doble')
    red.error = null
    mock.timers.tick(1)
    await respirar()
    assert.equal(lotes.length, 3)
    assert.equal(lotes[2].answers.length, 7)
    assert.deepEqual(local()?.respuestas, {})
    assert.equal(estados.at(-1), 'al-dia')
  })

  test('espera entre reintentos: 2, 4, 8, 16 y 30 s de tope', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 50].map(esperaReintento), [2000, 4000, 8000, 16000, 30000, 30000])
  })

  test('un 500 se reintenta igual que un corte', async () => {
    const { g, red, estados } = montar()
    red.error = new SimulacroApiError('Error', 500)
    g.responder(1, opcion(0))
    await g.vaciar()
    assert.equal(estados.at(-1), 'sin-conexion')
  })
})

describe('salir, terminar y otros sitios', () => {
  test('al esconder la pestaña sale en el acto, una vez aunque avisen dos eventos', () => {
    const { g, alSalir } = montar()
    g.responder(1, opcion(2))
    g.alSalir()
    g.alSalir()
    assert.equal(alSalir.length, 1)
    assert.equal(alSalir[0].answers[0].selectedIndex, 2)
    mock.timers.tick(5000)
    g.alSalir()
    assert.equal(alSalir.length, 2, 'sin confirmación, se vuelve a mandar')
  })

  test('terminar devuelve lo que falta, lo deja apuntado y se puede repetir', async () => {
    const { g, lotes, local } = montar()
    g.responder(1, opcion(0))
    await g.vaciar()
    g.responder(2, opcion(1))
    g.marcas([2])
    const a = g.terminar()
    assert.deepEqual(a.answers.map((x) => x.questionId), [2])
    assert.deepEqual([a.flaggedQuestionIds, a.highlights], [[2], {}])
    assert.equal(local()?.terminando, true)
    assert.deepEqual(g.terminar(), a)
    mock.timers.tick(10 * LOTE_ESPERA_MS)
    await respirar()
    assert.equal(lotes.length, 1, 'ya no manda lotes')
    g.cerrar()
    assert.equal(local(), null)
    g.alSalir()
    assert.equal(local(), null, 'ni al irse vuelve a apuntarlo')
  })

  test('si se continuó en otro dispositivo, se para y no insiste', async () => {
    const { g, lotes, red, estados } = montar()
    red.error = new SimulacroApiError('En otro sitio', 409, 'stale_turn')
    g.responder(1, opcion(0))
    await g.vaciar()
    assert.equal(estados.at(-1), 'otro-sitio')
    g.responder(2, opcion(0))
    mock.timers.tick(10 * LOTE_ESPERA_MS)
    await respirar()
    assert.equal(lotes.length, 1)
  })

  test('otra pestaña del mismo navegador lo continúa: esta se entera sin red y no pisa lo suyo', () => {
    const almacen = almacenFalso()
    const vieja = montar({ almacen, turn: 1 })
    const nueva = montar({ almacen, turn: 2 })
    nueva.g.responder(1, opcion(3))
    vieja.g.responder(1, opcion(0))
    assert.equal(vieja.estados.at(-1), 'otro-sitio')
    assert.deepEqual([nueva.local()?.turn, nueva.local()?.respuestas[1].selectedIndex], [2, 3])
  })

  test('un envío viejo que contesta tarde no cambia el estado de un guardado ya parado', async () => {
    const { g, red, estados } = montar()
    g.responder(1, opcion(0))
    red.error = new SimulacroApiError('En otro sitio', 409, 'stale_turn')
    red.antes = () => g.parar()
    await g.vaciar()
    assert.deepEqual(estados, ['pendiente'])
  })

  test('lo apuntado es de cada usuario y se borra solo el simulacro que toca', () => {
    const { g, almacen } = montar()
    g.responder(1, opcion(0))
    assert.equal(leerBorradorLocal(almacen, 'otra-persona'), null)
    borrarBorradorLocal(almacen, U, 'otro-simulacro')
    assert.ok(leerBorradorLocal(almacen, U))
    borrarBorradorLocal(almacen, U, S)
    assert.equal(leerBorradorLocal(almacen, U), null)
  })

  test('un apunte estropeado o de otra versión no rompe nada', () => {
    const almacen = almacenFalso()
    for (const malo of ['{', 'null', '[]', '{"v":0}', '{"v":1,"sessionId":"x"}']) {
      almacen.datos.set(`mirdaily:simulacro:${U}`, malo)
      assert.equal(leerBorradorLocal(almacen, U), null, malo)
    }
  })
})

describe('juntar al continuar', () => {
  const pregunta = (id: number) => ({ id, statement: 's', subject: null, topic: null, options: ['a', 'b'] })
  const corregida = (id: number, sel: number | null): SimulacroResult => ({
    questionId: id, correctIndex: 1, explanation: null, isCorrect: sel === 1, selectedIndex: sel, timeSpent: 9,
    result: sel == null ? 'blank' : sel === 1 ? 'correct' : 'wrong',
  })
  const servidor = (p: Partial<SimulacroTiradaContinuada> = {}): SimulacroTiradaContinuada => ({
    sessionId: S, turn: 2, source: 'builder', mode: 'deferred', showSubject: false, showOrigin: false, expiresAt: '',
    questions: [1, 2, 3, 4].map(pregunta), answers: [{ questionId: 1, selectedIndex: 0, timeSpent: 4 }], position: 1,
    elapsedSeconds: 50, flaggedQuestionIds: [1], highlights: {}, results: [], ...p,
  })
  const local = (p: Partial<BorradorLocal> = {}): BorradorLocal => ({
    v: 1, sessionId: S, turn: 1, respuestas: { 1: opcion(1), 2: opcion(0) }, position: 3, elapsedSeconds: 80,
    flagged: [2, 999], highlights: null, terminando: false, ...p,
  })

  test('recargar: lo del dispositivo es lo último y manda', () => {
    const r = juntar(servidor(), local())
    assert.equal(r.respuestas.get(1)?.selectedIndex, 1)
    assert.equal(r.respuestas.get(2)?.selectedIndex, 0)
    assert.deepEqual([r.sinEnviar, r.position, r.elapsedSeconds, r.flagged], [[1, 2], 3, 80, [2]])
    assert.equal(r.terminando, false)
  })

  test('en otro dispositivo, sin nada apuntado: lo del servidor', () => {
    const r = juntar(servidor(), null)
    assert.deepEqual([r.respuestas.get(1)?.selectedIndex, r.position, r.elapsedSeconds, r.flagged, r.sinEnviar], [0, 1, 50, [1], []])
  })

  test('si se continuó en otro sitio entre medias, lo viejo de aquí solo rellena huecos', () => {
    const r = juntar(servidor({ turn: 5 }), local({ terminando: true }))
    assert.equal(r.respuestas.get(1)?.selectedIndex, 0, 'no pisa lo respondido después')
    assert.equal(r.respuestas.get(2)?.selectedIndex, 0, 'pero no se pierde lo que nadie respondió')
    assert.deepEqual([r.sinEnviar, r.position, r.flagged, r.terminando], [[2], 1, [1], false])
  })

  test('lo ya corregido no lo cambia nadie', () => {
    const r = juntar(servidor({ results: [corregida(1, 0), corregida(3, null)] }), local())
    assert.deepEqual(r.respuestas.get(1), { selectedIndex: 0, blank: false, timeSpent: 9 })
    assert.deepEqual(r.respuestas.get(3), { selectedIndex: null, blank: true, timeSpent: 9 })
    assert.deepEqual(r.sinEnviar, [2])
    assert.equal(r.resultados.size, 2)
  })

  test('apuntes de otro simulacro o de preguntas que no son de este: fuera', () => {
    assert.deepEqual(juntar(servidor(), local({ sessionId: 'otro' })).sinEnviar, [])
    assert.deepEqual(juntar(servidor(), local({ respuestas: { 77: opcion(0) } })).sinEnviar, [])
  })

  test('con «Finalizar» ya pulsado aquí, se sabe', () => {
    assert.equal(juntar(servidor(), local({ terminando: true })).terminando, true)
  })

  test('la posición nunca se sale del simulacro', () => {
    assert.equal(juntar(servidor(), local({ position: 900 })).position, 3)
  })

  test('lo rescatado del dispositivo sale en el primer lote, sin esperar', async () => {
    const almacen = almacenFalso()
    const lotes: SimulacroLote[] = []
    const g = new GuardadoSimulacro({
      userId: U, sessionId: S, turn: 2, reloj: () => 80, almacen, enviar: async (l) => void lotes.push(l), enviarAlSalir: () => {},
      inicio: juntar(servidor(), local()),
    })
    assert.equal(leerBorradorLocal(almacen, U)?.turn, 2, 'apuntado ya con el turno nuevo')
    mock.timers.tick(0)
    await respirar()
    assert.deepEqual(lotes[0].answers.map((a) => a.questionId), [1, 2])
    assert.deepEqual(lotes[0].flaggedQuestionIds, [2])
    g.parar()
  })
})
