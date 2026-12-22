// Visitas del acceso: quién viene y cuándo (src/components/auth/visitas/turnos.ts). Los dibujos se prueban a mano.
import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { AGENDA, Turnos, type Visitante } from '@/components/auth/visitas/turnos'

/** Un acceso de mentira: cada número dura 12 s, o 2 s más si le meten prisa. Con `azar: 0`, las pausas mínimas. */
function monta(t: TestContext, { ultimo = null, puedeFago = () => true, falla = () => false, ausente = () => false }: { ultimo?: Visitante | null; puedeFago?: () => boolean; falla?: () => boolean; ausente?: () => boolean } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let reloj = 0
  const salidas: [Visitante, number][] = []
  const diario: string[] = []
  const recordados: Visitante[] = []
  let dentro = 0
  const numero = (v: Visitante, puede: () => boolean) => {
    let acabar: (() => void) | null = null
    let fin: ReturnType<typeof setTimeout>
    const acaba = () => { dentro -= 1; const a = acabar; acabar = null; a?.() }
    return {
      puede,
      prepara: () => { diario.push(`prepara ${v} ${reloj}`) },
      sale: (alAcabar: (vista: boolean) => void) => {
        if (v === 'fago' && falla()) return alAcabar(false)
        dentro += 1
        assert.equal(dentro, 1, 'nunca dos a la vez')
        salidas.push([v, reloj])
        acabar = () => alAcabar(true)
        fin = setTimeout(acaba, 12_000)
      },
      apura: () => { diario.push(`apura ${v}`); if (acabar) { clearTimeout(fin); fin = setTimeout(acaba, 2000) } },
      corta: () => { diario.push(`corta ${v}`); if (acabar) { clearTimeout(fin); acaba() } },
    }
  }
  const turnos = new Turnos({ fago: numero('fago', puedeFago), caza: numero('caza', () => true) }, { ultimo, recuerda: (v) => recordados.push(v), ausente, azar: () => 0, ahora: () => reloj })
  const pasa = (segundos: number) => { for (let i = 0; i < segundos * 10; i++) { reloj += 100; t.mock.timers.tick(100) } }
  turnos.empieza()
  return { turnos, salidas, diario, recordados, pasa }
}

test('abre uno, luego el otro, y las pausas se van alargando', (t) => {
  const { salidas, pasa } = monta(t)
  pasa(600)
  assert.deepEqual(salidas.slice(0, 4).map(([v]) => v), ['fago', 'caza', 'fago', 'caza'])
  const pausas = salidas.slice(1, 5).map(([, ini], i) => (ini - salidas[i][1]) / 1000 - 12)
  const quieren = [0, 1, 2, 3].map((n) => AGENDA.pausa[0] * AGENDA.crece ** n)
  pausas.forEach((p, i) => assert.ok(Math.abs(p - quieren[i]) < 0.4, `pausa ${i}: ${p} y no ${quieren[i]}`))
})

test('quien abrió la última vez cede el sitio, y se apunta solo a quien se ha visto', (t) => {
  const { salidas, recordados, pasa } = monta(t, { ultimo: 'fago' })
  assert.deepEqual(recordados, [])
  pasa(20)
  assert.deepEqual(salidas.map(([v]) => v), ['caza'])
  assert.deepEqual(recordados, ['caza'])
  pasa(120)
  assert.deepEqual(recordados, ['caza'], 'solo cuenta quien abre')
})

test('si el fago no puede, pasa la caza; si no baja su fichero, también, y enseguida', (t) => {
  const a = monta(t, { puedeFago: () => false })
  a.pasa(5)
  assert.deepEqual(a.salidas.map(([v]) => v), ['caza'])
  t.mock.timers.reset()
  const b = monta(t, { falla: () => true })
  b.pasa(8)
  assert.deepEqual(b.salidas.map(([v]) => v), ['caza'])
})

test('mientras se escribe no viene nadie, y hasta un rato después tampoco', (t) => {
  const { turnos, salidas, pasa } = monta(t)
  for (let i = 0; i < 20; i++) { turnos.escribe(); pasa(1) }
  assert.deepEqual(salidas, [])
  pasa(AGENDA.calma - 2)
  assert.deepEqual(salidas, [])
  pasa(7)
  assert.equal(salidas.length, 1)
})

test('si están y alguien escribe, se dan prisa; si envía, se cortan', (t) => {
  const { turnos, diario, salidas, pasa } = monta(t)
  pasa(4)
  turnos.escribe()
  assert.ok(diario.includes('apura fago'))
  turnos.corta()
  assert.ok(diario.includes('corta fago'))
  pasa(30)
  assert.equal(salidas.length, 1, 'cortado cuenta como visto: toca pausa')
})

test('con la pestaña oculta se espera a que vuelva', (t) => {
  let oculta = true
  const { salidas, pasa } = monta(t, { ausente: () => oculta })
  pasa(300)
  assert.deepEqual(salidas, [])
  oculta = false
  pasa(5)
  assert.equal(salidas.length, 1)
})

test('al entrar se acabó: se corta a quien esté y no vuelve nadie', (t) => {
  const { turnos, diario, salidas, pasa } = monta(t)
  pasa(4)
  turnos.quita()
  pasa(1000)
  assert.ok(diario.includes('corta fago'))
  assert.equal(salidas.length, 1)
})

test('lo que haga falta se baja unos segundos antes, no al cargar', (t) => {
  const { diario, pasa } = monta(t, { ultimo: 'caza' })
  pasa(1)
  assert.deepEqual(diario, ['prepara fago 100'], 'el que abre, cuanto antes')
  pasa(40)
  assert.ok(!diario.some((d) => d.startsWith('prepara caza')))
  pasa(15)
  assert.ok(diario.some((d) => d.startsWith('prepara caza')))
})
