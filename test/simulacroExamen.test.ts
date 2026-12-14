// Modo examen y nota (lib/simulacro/examen.ts): la cuenta atrás que va restando lo que dice el servidor, y cómo
// se escriben las netas, la nota y el tiempo que queda.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { formatoNetas, formatoNota, formatoQueda, horaDeFin, RelojExamen, SEGUNDOS_EXAMEN } from '../src/lib/simulacro/examen'

describe('cuenta atrás', () => {
  /** Un reloj monótono que se mueve a mano. */
  function montar(restantes: number) {
    let ms = 5_000_000
    const reloj = new RelojExamen(restantes, () => ms)
    return { reloj, pasan: (s: number) => void (ms += s * 1000) }
  }

  test('resta los segundos que pasan y se queda en cero', () => {
    const { reloj, pasan } = montar(SEGUNDOS_EXAMEN)
    assert.equal(reloj.restantes(), 16200)
    pasan(0.4)
    assert.equal(reloj.restantes(), 16200, 'no baja hasta que pasa el segundo entero')
    pasan(60)
    assert.equal(reloj.restantes(), 16140)
    pasan(99_999)
    assert.equal(reloj.restantes(), 0)
  })

  test('el servidor manda: si dice otra cosa, se corrige', () => {
    const { reloj, pasan } = montar(1000)
    pasan(10)
    reloj.poner(400) // el equipo estuvo suspendido y aquí no se contó
    assert.equal(reloj.restantes(), 400)
    pasan(400)
    assert.equal(reloj.restantes(), 0)
  })

  test('una diferencia como la de un viaje de red no hace saltar el reloj', () => {
    const { reloj, pasan } = montar(1000)
    pasan(10)
    reloj.poner(991)
    assert.equal(reloj.restantes(), 990)
    reloj.poner(989)
    assert.equal(reloj.restantes(), 990)
  })
})

describe('cómo se escribe', () => {
  test('netas: coma, sin decimales de más y con el signo menos de verdad', () => {
    assert.equal(formatoNetas(23.33), '23,33')
    assert.equal(formatoNetas(60), '60')
    assert.equal(formatoNetas(4.5), '4,5')
    assert.equal(formatoNetas(-20), '−20')
    assert.equal(formatoNetas(-0.33), '−0,33')
    assert.equal(formatoNetas(0), '0')
  })

  test('nota: siempre con dos decimales', () => {
    assert.equal(formatoNota(3.89), '3,89')
    assert.equal(formatoNota(10), '10,00')
    assert.equal(formatoNota(0), '0,00')
  })

  test('lo que queda', () => {
    assert.equal(formatoQueda(16200), '4 h 30 min')
    assert.equal(formatoQueda(7200), '2 h')
    assert.equal(formatoQueda(2759), '45 min')
    assert.equal(formatoQueda(59), 'menos de 1 min')
    assert.equal(formatoQueda(0), 'menos de 1 min')
  })

  test('a qué hora se acaba, también pasada la medianoche', () => {
    assert.equal(horaDeFin(SEGUNDOS_EXAMEN, new Date(2026, 11, 14, 14, 2)), '18:32')
    assert.equal(horaDeFin(SEGUNDOS_EXAMEN, new Date(2026, 11, 14, 22, 0)), '02:30')
  })
})
