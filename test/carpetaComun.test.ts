// La carpeta compartida entre las pestañas de «Crear desde un documento» (src/lib/carpetas/comun.ts):
// lo elegido en una pestaña vale en las demás mientras en ellas no se elija otra cosa.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolverCarpeta } from '@/lib/carpetas/comun'
import { SIN_CLASIFICAR } from '@/lib/carpetas/sugerir'

const REUMA = { subjectId: 3080, topicId: null }
const LUPUS = { subjectId: 3080, topicId: 12 }
const CARDIO = { subjectId: 2, topicId: null }

describe('resolverCarpeta', () => {
  it('sin nada elegido en ninguna pestaña manda la sugerencia (como siempre)', () => {
    assert.deepEqual(resolverCarpeta({ propia: null, tocada: false, comun: null, sugerida: REUMA }), { valor: REUMA, origen: 'sugerencia', heredada: false })
    assert.deepEqual(resolverCarpeta({ propia: null, tocada: false, comun: undefined, sugerida: null }), { valor: SIN_CLASIFICAR, origen: 'sugerencia', heredada: false })
  })

  it('lo elegido en otra pestaña pasa por delante de la sugerencia y cuenta como elección del usuario', () => {
    assert.deepEqual(resolverCarpeta({ propia: null, tocada: false, comun: CARDIO, sugerida: REUMA }), { valor: CARDIO, origen: 'usuario', heredada: true })
  })

  it('también se hereda «Sin clasificar» si eso es lo que se eligió', () => {
    assert.deepEqual(resolverCarpeta({ propia: null, tocada: false, comun: SIN_CLASIFICAR, sugerida: REUMA }), { valor: SIN_CLASIFICAR, origen: 'usuario', heredada: true })
  })

  it('lo elegido en esta pestaña no se mueve aunque luego se elija otra cosa en otra', () => {
    assert.deepEqual(resolverCarpeta({ propia: LUPUS, tocada: true, comun: CARDIO, sugerida: REUMA }), { valor: LUPUS, origen: 'usuario', heredada: false })
  })

  it('lo que vino sin tocar de los ajustes cede ante lo elegido en otra pestaña', () => {
    assert.deepEqual(resolverCarpeta({ propia: LUPUS, tocada: false, comun: CARDIO, sugerida: REUMA }), { valor: CARDIO, origen: 'usuario', heredada: true })
    // Sin nada en otra pestaña, se queda lo de los ajustes (no la sugerencia de la revisión).
    assert.deepEqual(resolverCarpeta({ propia: LUPUS, tocada: false, comun: null, sugerida: REUMA }), { valor: LUPUS, origen: 'sugerencia', heredada: false })
  })
})
