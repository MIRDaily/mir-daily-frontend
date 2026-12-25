import test from 'node:test'
import assert from 'node:assert/strict'
import { conReintento, fueLaRed } from '@/lib/versus/reintento'
import { VersusError } from '@/lib/versus/types'

const falla = (veces: number, err: unknown) => {
  let n = 0
  return { hacer: async () => { if (n++ < veces) throw err; return 'bien' }, veces: () => n }
}

test('sin red o con el servidor cambiándose, se repite hasta que entra', async () => {
  for (const err of [new TypeError('Failed to fetch'), new VersusError('x', undefined, 502)]) {
    const p = falla(2, err)
    assert.equal(await conReintento(p.hacer, [0, 0, 0]), 'bien')
    assert.equal(p.veces(), 3)
  }
})

test('si el servidor dice que no, no se insiste', async () => {
  for (const estado of [401, 403, 409, 429]) {
    const err = new VersusError('Se acabó el tiempo.', undefined, estado)
    const p = falla(1, err)
    await assert.rejects(conReintento(p.hacer, [0, 0]), err)
    assert.equal(p.veces(), 1)
    assert.equal(fueLaRed(err), false)
  }
})

test('y se rinde', async () => {
  const p = falla(9, new TypeError('sin red'))
  await assert.rejects(conReintento(p.hacer, [0, 0]), /sin red/)
  assert.equal(p.veces(), 3)
})
