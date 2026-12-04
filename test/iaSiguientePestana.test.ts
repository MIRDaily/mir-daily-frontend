// «Crear desde un documento» (Studio): a qué pestaña se pasa sola la vista cuando la que se mira
// termina (src/lib/ia/embebido.ts, siguientePestana).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { siguientePestana, type EstadoEmbebido } from '@/lib/ia/embebido'

type Id = 'mapa' | 'flashcards' | 'resumenes'
type Fase = EstadoEmbebido['fase']
const TODAS: Id[] = ['mapa', 'flashcards', 'resumenes']
const con = (fases: Partial<Record<Id, Fase>>) => (id: Id): Fase => fases[id] ?? 'ajustes'

describe('siguientePestana', () => {
  it('mapa creado y las flashcards en cola (aún sin empezar): pasa a las flashcards', () => {
    assert.equal(siguientePestana<Id>('mapa', TODAS, con({ mapa: 'hecho' }), TODAS), 'flashcards')
  })

  it('mapa creado y las flashcards ya generándose: pasa a las flashcards', () => {
    assert.equal(siguientePestana<Id>('mapa', TODAS, con({ mapa: 'hecho', flashcards: 'generando' }), TODAS), 'flashcards')
  })

  it('si solo se pidieron mapa y resumen, tras el mapa va al resumen', () => {
    const elegidas: Id[] = ['mapa', 'resumenes']
    assert.equal(siguientePestana<Id>('mapa', elegidas, con({ mapa: 'hecho' }), elegidas), 'resumenes')
  })

  it('flashcards guardadas: antes lo que espera revisión que lo que se está creando', () => {
    assert.equal(siguientePestana<Id>('flashcards', TODAS, con({ mapa: 'generando', flashcards: 'hecho', resumenes: 'vista' }), TODAS), 'resumenes')
    assert.equal(siguientePestana<Id>('flashcards', TODAS, con({ mapa: 'hecho', flashcards: 'hecho', resumenes: 'generando' }), TODAS), 'resumenes')
  })

  it('no salta a una pestaña con ajustes pendientes que no está en la cola («Solo …»)', () => {
    assert.equal(siguientePestana<Id>('mapa', TODAS, con({ mapa: 'hecho' }), ['mapa']), null)
  })

  it('no vuelve a una que va antes en la cola ni a una ya terminada o cerrada', () => {
    assert.equal(siguientePestana<Id>('resumenes', TODAS, con({ mapa: 'hecho', flashcards: 'hecho', resumenes: 'hecho' }), TODAS), null)
    // Las flashcards se cerraron (no están entre las abiertas): de la cola no queda nada más.
    assert.equal(siguientePestana<Id>('mapa', ['mapa'], con({ mapa: 'hecho' }), TODAS), null)
  })
})
