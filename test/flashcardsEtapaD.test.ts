// Etapa D de flashcards: los nombres de los estados (lib/flashcards/madurez.ts), el aviso de lo de hoy
// (lib/flashcards/hoy.ts) y la papelera (lib/flashcards/papelera.ts).
//
//   npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ESTADOS, porcentajeMaduras, sanearMadurez, sinTarjetas, textoReparto } from '@/lib/flashcards/madurez'
import { cupoCompartido, rutaLoDeHoy, sanearHoy, textoGrupoHoy, textoHoy, type Hoy } from '@/lib/flashcards/hoy'
import { grupoRecuperado, porGrupo, sanearPapelera } from '@/lib/flashcards/papelera'

test('los cuatro estados, con los nombres acordados y en el orden en que avanza una tarjeta', () => {
  assert.deepEqual(ESTADOS.map((e) => e.nombre), ['Nueva', 'Aprendiendo', 'En repaso', 'Madura'])
})

test('madurez: lo raro o lo que falta (un servidor anterior) son ceros', () => {
  assert.deepEqual(sanearMadurez(undefined), sinTarjetas())
  assert.deepEqual(sanearMadurez({ nueva: 3, aprendiendo: '2', repaso: -1, madura: 1.5 }), { ...sinTarjetas(), nueva: 3 })
})

test('madurez: porcentaje y reparto en texto, sin los ceros', () => {
  assert.equal(porcentajeMaduras({ nueva: 5, aprendiendo: 0, repaso: 1, madura: 3 }, 9), 33)
  assert.equal(porcentajeMaduras(sinTarjetas(), 0), 0)
  assert.equal(textoReparto({ nueva: 1, aprendiendo: 3, repaso: 5, madura: 2 }), '1 nueva · 3 aprendiendo · 5 en repaso · 2 maduras')
  assert.equal(textoReparto({ nueva: 0, aprendiendo: 0, repaso: 0, madura: 1 }), '1 madura')
})

const g = (id: string, repasos: number, nuevas: number) => ({ id, name: `Grupo ${id}`, color: null, icon: null, repasos, nuevas, total: repasos + nuevas })
const hoy = (repasos: number, nuevas: number, grupos: ReturnType<typeof g>[]): Hoy => ({ repasos, nuevas, total: repasos + nuevas, grupos })

test('aviso: sin nada que hacer, no sale', () => {
  assert.equal(textoHoy(hoy(0, 0, [])), null)
})

test('aviso: título y detalle, en singular y en plural', () => {
  assert.deepEqual(textoHoy(hoy(1, 0, [g('a', 1, 0)])), { titulo: 'Hoy te toca 1 flashcard', detalle: '1 repaso' })
  assert.deepEqual(textoHoy(hoy(12, 5, [g('a', 12, 1), g('b', 0, 4)])), { titulo: 'Hoy te tocan 17 flashcards', detalle: '12 repasos y 5 nuevas, en 2 grupos' })
})

test('aviso: con el cupo justo, cada grupo dice «hasta» y se explica', () => {
  const h = hoy(3, 20, [g('a', 3, 20), g('b', 0, 20)])
  assert.equal(cupoCompartido(h), true)
  assert.equal(textoHoy(h)?.detalle, '3 repasos y 20 nuevas, en 2 grupos (las nuevas se reparten entre todos)')
  assert.equal(textoGrupoHoy(h.grupos[0], true), '3 repasos y hasta 20 nuevas')
  assert.equal(textoGrupoHoy(h.grupos[1], true), 'hasta 20 nuevas')
  const holgado = hoy(3, 5, [g('a', 3, 5)])
  assert.equal(cupoCompartido(holgado), false)
  assert.equal(textoGrupoHoy(holgado.grupos[0], false), '3 repasos y 5 nuevas')
})

test('aviso: la respuesta del servidor se valida', () => {
  assert.equal(sanearHoy(null), null)
  assert.equal(sanearHoy({ error: 'x' }), null)
  const h = sanearHoy({ total: 4, repasos: 3, nuevas: 1, cupo: {}, grupos: [{ id: 'a', name: 'A', color: 'sage', icon: null, total: 4, repasos: 3, nuevas: 1 }, { name: 'sin id' }, 7] })
  assert.deepEqual(h, { total: 4, repasos: 3, nuevas: 1, grupos: [{ id: 'a', name: 'A', color: 'sage', icon: null, total: 4, repasos: 3, nuevas: 1 }] })
  assert.equal(rutaLoDeHoy('abc'), '/flashcards/abc?hoy=1')
})

test('papelera: se valida y las tarjetas se juntan por grupo, en el orden en que vienen', () => {
  const t = (itemId: number, deckId: string) => ({ itemId, deckId, deckName: `G ${deckId}`, front: `P${itemId}`, back: 'R', topic: null, color: null, icon: null, deletedAt: 'd', purgeAt: 'p' })
  const p = sanearPapelera({ grupos: [{ id: 'x', name: 'Neuro', tarjetas: 3, borradas: 1, deletedAt: 'd', purgeAt: 'p' }, {}], tarjetas: [t(3, 'b'), t(1, 'a'), t(2, 'b'), { itemId: 'z' }] })
  assert.deepEqual(p.grupos, [{ id: 'x', name: 'Neuro', tarjetas: 3, borradas: 1, color: null, icon: null, deletedAt: 'd', purgeAt: 'p' }])
  assert.deepEqual(porGrupo(p.tarjetas).map((x) => [x.name, x.tarjetas.map((y) => y.itemId)]), [['G b', [3, 2]], ['G a', [1]]])
  assert.deepEqual(sanearPapelera(null), { grupos: [], tarjetas: [] })
})

test('papelera: si el nombre estaba cogido, se dice con cuál vuelve', () => {
  assert.equal(grupoRecuperado({ name: 'Cardio', renamed: false }), '«Cardio» recuperada')
  assert.match(grupoRecuperado({ name: 'Cardio (restaurado)', renamed: true }), /«Cardio \(restaurado\)»/)
})
