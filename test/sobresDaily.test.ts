import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { HORA, LEJOS, avance, cuadroEn, ordenCon, reparto, repartoQuieto, sitio, sitioCarta, type Apertura } from '@/components/daily/sobres/coreografia'
import { NX, NY, leeMallas } from '@/components/daily/sobres/mallas'
import { pantallaNuevaActiva } from '@/lib/variantes'

// Los sobres del Daily en dibujo animado: las cuentas de la apertura y el fichero de mallas.

const SOBRE = 320
const matriz = sitio(0, 0, 0, 0, 0, 0, SOBRE / 3)
const apertura = (t: number, o: Partial<Apertura> = {}): Apertura => ({ t, n: 5, mostrar: false, total: 2.28, ...o })
const cerca = (a: number, b: number, margen: number) => assert.ok(Math.abs(a - b) <= margen, `${a} no está a ${margen} de ${b}`)

test('por defecto van los sobres de siempre', () => {
  assert.equal(pantallaNuevaActiva('sobres'), false)
})

test('el orden de los sobres deja en medio el que se pide', () => {
  assert.deepEqual(ordenCon(1), [0, 1, 2])
  assert.deepEqual(ordenCon(2), [1, 2, 0])
  assert.deepEqual(ordenCon(0), [2, 0, 1])
})

test('las cartas acaban en los mismos sitios que con los sobres de siempre', () => {
  // Cinco cartas: tres arriba y dos abajo, a 220 y 80 del centro
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => Math.round(sitioCarta(i, 5).x)), [-120, 0, 120, -80, 80])
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => Math.round(sitioCarta(i, 5).y)), [210, 236, 210, 40, 40])
  for (const n of [1, 2, 5, 6, 12]) {
    const total = 6
    for (const c of reparto(apertura(5, { n, total }), matriz, SOBRE)) {
      const f = sitioCarta(c.i, n)
      const enPantalla = LEJOS / (LEJOS - c.z) // la perspectiva las devuelve a su sitio
      cerca(c.x * enPantalla, f.x, 0.5)
      cerca(c.y * enPantalla, f.y, 0.5)
      cerca(c.rz, f.g, 0.01)
      assert.ok(c.delante)
      assert.equal(c.sal, 0)
    }
  }
})

test('antes de saltar, el mazo está escondido dentro del sobre', () => {
  for (const c of reparto(apertura(HORA.salta - 0.05), matriz, SOBRE)) {
    assert.equal(c.delante, false)
    assert.ok(Math.abs(c.x) < SOBRE / 2 && Math.abs(c.y) < SOBRE / 2)
  }
})

test('las cartas solo se dan la vuelta si se enseñan las asignaturas', () => {
  const total = 5.68
  assert.ok(reparto(apertura(4, { total }), matriz, SOBRE).every((c) => c.ry === 0))
  assert.ok(reparto(apertura(4, { total, mostrar: true }), matriz, SOBRE).every((c) => Math.abs(c.ry - Math.PI) < 1e-9))
})

test('ninguna cuenta se rompe en toda la apertura, con pocas cartas o con muchas', () => {
  for (const n of [0, 1, 2, 5, 13]) {
    for (let t = -0.55; t < 7; t += 0.05) {
      for (const c of [...reparto(apertura(t, { n }), matriz, SOBRE), ...repartoQuieto(apertura(t, { n }))])
        for (const [k, v] of Object.entries(c)) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k} con ${n} cartas en ${t}`)
    }
  }
})

test('el envoltorio empieza cerrado y se abre sin volver atrás', () => {
  assert.equal(cuadroEn(0), 0)
  let antes = 0
  for (let t = 0; t < 2.5; t += 0.01) {
    const c = cuadroEn(t)
    assert.ok(c >= antes - 1e-9, `retrocede en ${t}`)
    antes = c
  }
  assert.equal(cuadroEn(2.5), 11)
})

test('un parón no se salta la animación: la retrasa y luego alcanza al reloj', () => {
  let t = 0
  let atraso = 0
  const pasa = (real: number) => { const a = avance(real, atraso); atraso += real - a; t += a; return a }
  assert.equal(avance(1 / 60, 0), 1 / 60) // sin retraso, al paso del reloj
  assert.ok(pasa(0.7) < 0.07) // parada de 0,7 s al abrir
  let reloj = 0.7
  while (reloj < 2.28) { pasa(1 / 60); reloj += 1 / 60 }
  assert.ok(t > 1.9, `las cartas no llegan a su sitio: ${t}`)
  while (reloj < 5) { pasa(1 / 60); reloj += 1 / 60 }
  cerca(t, reloj, 1e-6)
})

test('el fichero de mallas trae la apertura y los otros dos sobres', async () => {
  const m = await leeMallas(new Response(readFileSync('public/img/sobres/mallas.bin')))
  assert.equal(m.abiertos, 12) // el último cuadro es el 11
  assert.equal(m.cuadros, 14)
  assert.equal(m.forma.length, 14 * NX * NY * 2 * 4)
  let mayor = 0
  for (const v of m.forma) mayor = Math.max(mayor, Math.abs(v))
  assert.ok(mayor > 1.8 && mayor < 4, `se sale de su tamaño: ${mayor}`) // el sobre mide 3 × 4
})

test('sin fichero de mallas, falla con un aviso (y se quedan las fotos)', async () => {
  await assert.rejects(leeMallas(new Response('', { status: 404 })), /404/)
})
