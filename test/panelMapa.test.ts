// Panel con mapa: las cuentas (src/components/panel/mapa/calculo.ts). La pantalla se prueba a mano.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  acierto, comparacion, crearCubo, cuposDe200, duracion, evolucion, examenDe200, fecha, frecuencia, gana, itemsDelMapa,
  ordena, porGanar, recorta, repartoCon, repartoHorizontal, temasQueEscapan, tramos, trozos, zonaDe,
} from '@/components/panel/mapa/calculo'
import type { DatosPanel, FilaPanel } from '@/services/panelService'

const datos = (filas: FilaPanel[], inicio = 100): DatosPanel => ({
  hoy: '2026-12-22',
  inicio,
  asignaturas: [
    { id: 1, nombre: 'Cardiología y Cirugía Cardiovascular', corto: 'Cardiología', peso: 120.4 },
    { id: 2, nombre: 'Urología', corto: 'Urología', peso: 79.6 },
  ],
  temas: [
    { id: 10, asig: 1, nombre: 'Arritmias', peso: 90.4 },
    { id: 11, asig: 1, nombre: 'Valvulopatías', peso: 30 },
    { id: 20, asig: 2, nombre: 'Litiasis', peso: 79.6 },
  ],
  filas,
  totalDailys: 0,
  dailys: [],
  accesos: [],
  racha: { actual: 0, mejor: 0 },
})
const todo = { periodo: '30d', modo: 'all', asig: null, corte: null } as const

test('el acierto cuenta las que quedaron en blanco, como en el resto de la web', () => {
  assert.equal(acierto({ ok: 5, mal: 3, bl: 2, n: 10, seg: 0 }), 50)
  assert.equal(acierto({ ok: 0, mal: 0, bl: 0, n: 0, seg: 0 }), null)
  // 104 de 181 son 57,46 %: la base da 57,5 y por eso el Panel de siempre enseña 58. Aquí, lo mismo.
  assert.equal(acierto({ ok: 104, mal: 77, bl: 0, n: 181, seg: 0 }), 57.5)
})

test('los periodos son los del servidor: 7 y 30 días contando hoy, sin solaparse con los de antes', () => {
  for (const [p, n] of [['7d', 7], ['30d', 30]] as const) {
    const { ahora, antes } = tramos(p)
    assert.equal(ahora.desde - ahora.hasta + 1, n)
    assert.equal(antes.hasta, ahora.desde + 1)
    assert.equal(antes.desde - antes.hasta + 1, n)
  }
  assert.equal(tramos('all').antes.hasta, 30)
  assert.equal(tramos('7d', 50).ahora.hasta, 50, 'con el recorrido manda el corte')
})

test('suma por asignatura, tema y modo, con los bordes del periodo dentro', () => {
  const c = crearCubo(datos([[0, 10, 0, 1, 0, 0, 30], [29, 11, 1, 2, 1, 1, 200], [30, 10, 0, 50, 0, 0, 9], [5, 20, 2, 0, 4, 0, 80]]))
  const { ahora } = tramos('30d')
  assert.deepEqual(c.total(ahora), { ok: 3, mal: 5, bl: 1, n: 9, seg: 310 })
  assert.deepEqual(c.agrupa(ahora, 'asig').get(1), { ok: 3, mal: 1, bl: 1, n: 5, seg: 230 })
  assert.equal(c.total(ahora, { modo: 1 }).n, 4)
  assert.equal(c.total(ahora, { asig: 1, modo: 2 }).n, 0)
  assert.equal(c.total(ahora, { tema: 20 }).mal, 4)
})

test('una fila de un tema que ya no está en el catálogo no rompe ni cuenta', () => {
  assert.equal(crearCubo(datos([[0, 999, 0, 5, 0, 0, 0]])).total(tramos('all').ahora).n, 0)
})

test('el mapa: todas las asignaturas, también las que no se han tocado, y sus temas al entrar', () => {
  const c = crearCubo(datos([[0, 10, 0, 3, 1, 0, 0], [40, 10, 0, 1, 4, 0, 0], [40, 20, 0, 1, 1, 0, 0]]))
  const [cardio, uro] = itemsDelMapa(c, todo)
  assert.deepEqual([cardio.clave, cardio.acierto, cardio.antes], ['a1', 75, 20])
  assert.deepEqual([uro.acierto, uro.antes], [null, null], 'dos preguntas antes no bastan para una estela')
  assert.deepEqual(itemsDelMapa(c, { ...todo, asig: 1 }).map((i) => i.clave), ['t10', 't11'])
})

test('de izquierda a derecha manda lo que cae, y el eje dice la verdad', () => {
  const items = [5, 1, 1, 1, 9, 2].map((peso, i) => ({ clave: `t${i}`, id: i, peso }))
  const { posicion, enEje } = repartoHorizontal(items)
  const us = [...items].sort((a, b) => a.peso - b.peso || a.id - b.id).map((i) => posicion.get(i.clave)!)
  assert.deepEqual(us, [...us].sort((a, b) => a - b))
  assert.equal(new Set(us).size, us.length, 'ni dos en el mismo sitio')
  assert.deepEqual([us[0], us.at(-1)], [0, 1])
  assert.equal(enEje(9), 1)
  assert.equal(enEje(12), null)
  assert.ok(enEje(3)! > posicion.get('t5')! && enEje(3)! < posicion.get('t0')!)
  assert.equal(repartoHorizontal([]).enEje(1), null)
})

test('ordenar: por ganar es lo que cae por lo que fallas', () => {
  const c = crearCubo(datos([[0, 10, 0, 9, 1, 0, 0], [0, 20, 0, 1, 9, 0, 0]]))
  const items = itemsDelMapa(c, todo)
  assert.ok(Math.abs(porGanar(items[0]) - 12.04) < 1e-9)
  assert.deepEqual(ordena(items, 'ganar').map((i) => i.clave), ['a2', 'a1'])
  assert.deepEqual(ordena(items, 'aciertos').map((i) => i.clave), ['a1', 'a2'])
  assert.deepEqual(ordena(items, 'cae').map((i) => i.clave), ['a1', 'a2'])
})

test('¿y si…? sale primero de los fallos (4/3 de neta) y luego de los blancos (1 neta)', () => {
  const s = { ok: 5, mal: 3, bl: 2, n: 10, seg: 0 }
  const cerca = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`)
  let g = gana(10, s, 80)
  cerca(g.aciertos, 3)
  cerca(g.netas, 4)
  g = gana(10, s, 100)
  cerca(g.aciertos, 5)
  cerca(g.netas, 6)
  g = gana(10, s, 20)
  cerca(g.aciertos, -3)
  cerca(g.netas, -4)
  cerca(gana(10, s, 50).netas, 0)
  for (const v of [0, 13, 50, 99, 100]) {
    const p = repartoCon(s, v)
    cerca(p.ok + p.mal + p.bl, 1)
  }
})

test('el examen: 200 casillas justas, netas del MIR y las asignaturas sin datos aparte', () => {
  const d = datos([[0, 10, 0, 6, 3, 1, 0]])
  const c = crearCubo(d)
  const cupos = cuposDe200(d.asignaturas)
  assert.deepEqual(cupos, [{ id: 1, n: 120 }, { id: 2, n: 80 }])
  const e = examenDe200(c, cupos, { ...todo, quesi: null })
  assert.equal(e.casillas.length, 200)
  assert.equal(e.casillas, 'o'.repeat(72) + 'm'.repeat(36) + 'b'.repeat(12) + 'v'.repeat(80))
  assert.equal(Math.round(e.netas), 60)
  assert.equal(e.sinDatos, 1)
  const q = examenDe200(c, cupos, { ...todo, quesi: { clave: 'a1', valor: 100 } })
  assert.equal(q.porAsignatura.get(1)!.bien, 120)
})

test('los trozos de la evolución cubren el periodo entero sin dejar huecos ni repetir días', () => {
  for (const [p, inicio] of [['7d', 300], ['30d', 300], ['all', 322], ['all', 40], ['all', 5], ['all', 1000]] as const) {
    const ts = trozos(p, inicio)
    assert.equal(ts.at(-1)!.hasta, 0)
    assert.equal(ts[0].desde, p === '7d' ? 6 : p === '30d' ? 29 : inicio)
    for (let i = 1; i < ts.length; i++) assert.equal(ts[i].desde, ts[i - 1].hasta - 1, `${p} ${inicio}`)
  }
})

test('la evolución se salta los trozos con menos de tres preguntas', () => {
  const c = crearCubo(datos([[0, 10, 0, 2, 2, 0, 0], [3, 10, 0, 1, 0, 0, 0], [6, 10, 0, 3, 0, 0, 0]]))
  assert.deepEqual(evolucion(c, '7d', {}).map((p) => [p.desde, p.valor]), [[6, 100], [0, 50]])
})

test('los temas que se escapan: pesa lo que caen, con un mínimo de preguntas y los blancos como fallos', () => {
  const c = crearCubo(datos([[0, 10, 0, 5, 5, 0, 0], [0, 11, 0, 1, 3, 1, 0], [0, 20, 0, 0, 4, 0, 0]]))
  const caen = temasQueEscapan(c, { ...todo, orden: 'caen' })
  assert.deepEqual(caen.temas.map((t) => t.tema.id), [10, 11], 'Litiasis tiene cuatro: no llega')
  assert.equal(caen.temas[1].fallo, 0.8)
  assert.equal(caen.parte, 9 / 13)
  assert.deepEqual(temasQueEscapan(c, { ...todo, orden: 'fallos' }).temas.map((t) => t.tema.id), [11, 10])
})

test('comparar: puntos redondeados como se enseñan y nada de comparar con cuatro preguntas', () => {
  const s = (ok: number, n: number) => ({ ok, mal: n - ok, bl: 0, n, seg: 0 })
  assert.equal(comparacion(s(65, 100), s(60, 100), '7d').texto, '5 puntos más que la anterior')
  assert.equal(comparacion(s(59, 100), s(60, 100), '30d').texto, '1 punto menos que el anterior')
  assert.equal(comparacion(s(60, 100), s(60, 100), 'all').texto, 'lo mismo que hace un mes')
  assert.equal(comparacion(s(60, 100), s(3, 4), '30d').tipo, 'sin-comparar')
  assert.equal(comparacion(s(0, 0), s(60, 100), '30d').tipo, 'sin-datos')
})

test('textos', () => {
  assert.equal(recorta('Microangiopatía trombótica: síndrome hemolítico-urémico', 28), 'Microangiopatía trombótica…')
  assert.equal(recorta('Síncope', 28), 'Síncope')
  assert.equal(frecuencia(2.4), '2 al año')
  assert.equal(frecuencia(0.8), '1 al año')
  assert.equal(frecuencia(0.24), '1 cada 4 años')
  assert.equal(frecuencia(0), 'casi nunca')
  assert.equal(duracion(3 * 3600 + 59 * 60 + 45), '4 h')
  assert.equal(duracion(125), '2 min')
  assert.equal(fecha('2026-03-30', 2, { day: 'numeric', month: 'long' }), '28 de marzo')
  assert.deepEqual([49.9, 50, 64.9, 65].map(zonaDe), ['baja', 'media', 'media', 'galactica'])
})
