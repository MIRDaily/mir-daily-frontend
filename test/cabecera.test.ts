import test from 'node:test'
import assert from 'node:assert/strict'
import { colorLlama, dailyHecho, diasDeLaSemana, hoyEnMadrid, pasosDe, siguienteLlama } from '@/components/cabecera/datos'
import { GUION_CABECERA, MARCA_CABECERA } from '@/lib/cabeceraPrevia'
import type { Challenge, ProgressResponse } from '@/services/progressService'

// Cabecera «La línea»: las cuentas de la racha y el guion que evita el salto al cargar.

const hechos = (d: ReturnType<typeof diasDeLaSemana>) => d.filter((x) => x.si).map((x) => x.letra).join('')

test('la llama cambia de color en los mismos cortes que en la web', () => {
  assert.equal(colorLlama(0).cuerpo, '#C9C3BE')
  assert.equal(colorLlama(1).cuerpo, '#EDB53F')
  assert.equal(colorLlama(6).cuerpo, '#EDB53F')
  assert.equal(colorLlama(7).cuerpo, '#EA8600')
  assert.equal(colorLlama(30).cuerpo, colorLlama(400).cuerpo)
  assert.equal(siguienteLlama(12), 3)
  assert.equal(siguienteLlama(29), 1)
  assert.equal(siguienteLlama(30), 0)
})

test('el día es el de Madrid, no el del aparato', () => {
  assert.equal(hoyEnMadrid(new Date('2026-12-22T23:30:00Z')), '2026-12-23')
  assert.equal(hoyEnMadrid(new Date('2026-07-01T21:59:00Z')), '2026-07-01')
})

test('la semana empieza en lunes y marca lo que cubre la racha', () => {
  // 24/12/2026 es jueves. Racha de 3 hasta el miércoles; hoy, sin hacer.
  const s = diasDeLaSemana(3, '2026-12-23', [], false, '2026-12-24')
  assert.equal(s.map((d) => d.letra).join(''), 'LMXJVSD')
  assert.equal(s.findIndex((d) => d.hoy), 3)
  assert.equal(hechos(s), 'LMX')
  assert.equal(hechos(diasDeLaSemana(4, '2026-12-24', [], true, '2026-12-24')), 'LMXJ')
})

test('una racha larga no marca los días que aún no han llegado', () => {
  assert.equal(hechos(diasDeLaSemana(40, '2026-12-22', [], true, '2026-12-22')), 'LM')
})

test('sin racha, salen los días que constan en el historial', () => {
  // Hizo el lunes, falló el martes; hoy es miércoles.
  assert.equal(hechos(diasDeLaSemana(0, '2026-12-21', ['2026-12-21', '2026-12-18'], false, '2026-12-23')), 'L')
  assert.equal(hechos(diasDeLaSemana(0, null, [], false, '2026-12-23')), '')
})

test('el domingo pertenece a la semana que acaba', () => {
  const s = diasDeLaSemana(7, '2026-12-27', [], true, '2026-12-27')
  assert.equal(s[6].hoy, true)
  assert.equal(hechos(s), 'LMXJVSD')
})

test('el Daily está hecho si lo dice su desafío; si no viene, por el último día activo', () => {
  const progreso = (daily: Partial<Challenge>[], lastActiveDay: string | null) => ({ daily, weekly: [], progress: { lastActiveDay } }) as unknown as ProgressResponse
  assert.equal(dailyHecho(progreso([{ metric: 'daily_complete', completed: true }], null)), true)
  assert.equal(dailyHecho(progreso([{ metric: 'daily_complete', completed: false }], hoyEnMadrid())), false)
  assert.equal(dailyHecho(progreso([], hoyEnMadrid())), true)
  assert.equal(dailyHecho(progreso([{ metric: 'questions', completed: true }], '2020-01-01')), false)
})

test('la ruta: lo que ponen las páginas, con el nombre de la pestaña y dónde estás', () => {
  assert.deepEqual(pasosDe({ label: 'Estudio', href: '/studio' }, '/decks'), { pasos: [{ label: 'Studio', href: '/studio' }], aqui: 'Mis mazos' })
  assert.deepEqual(pasosDe({ label: 'Biblioteca', href: '/library', trail: [{ label: 'Cardiología', href: '/library/2' }], current: 'Guía' }, '/library/2/guia'), {
    pasos: [{ label: 'Biblioteca', href: '/library' }, { label: 'Cardiología', href: '/library/2' }],
    aqui: 'Guía',
  })
  // Un mazo cuyo nombre aún no ha llegado: se puede volver, sin inventar dónde estás.
  assert.equal(pasosDe({ label: 'Mis mazos', href: '/decks' }, '/decks/abc').aqui, null)
})

test('el guion de <head> marca la página solo con la variante encendida y no rompe sin localStorage', () => {
  const corre = (localStorage: unknown) => {
    const puestos: string[] = []
    const document = { documentElement: { setAttribute: (n: string) => puestos.push(n) } }
    new Function('localStorage', 'document', GUION_CABECERA)(localStorage, document)
    return puestos
  }
  const con = (v: string | null) => ({ getItem: (k: string) => (k === 'mirdaily.pantallaNueva.cabecera' ? v : null) })
  assert.deepEqual(corre(con('true')), [MARCA_CABECERA])
  assert.deepEqual(corre(con('false')), [])
  assert.deepEqual(corre(con(null)), [])
  assert.deepEqual(corre({ getItem: () => { throw new Error('bloqueado') } }), [])
})
