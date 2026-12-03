// Rutas de la Biblioteca (02/12/2026): la asignatura, la carpeta y la guía son páginas estáticas, para que
// el enlace las precargue enteras y el clic no espere al servidor. Por eso las URL viejas (/library/cardiologia,
// /library/reumatologia/guia, que es como enlazan los reportes) ya no las redirigen las páginas sino
// next.config.ts. Que no se pierda ninguna y que ninguna pise una ruta de verdad.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import nextConfig from '../next.config'
import { ASIGNATURA_DE_SLUG, redireccionesBiblioteca } from '@/lib/carpetas/rutasViejas'
import { ASIGNATURA_DE_GUIA } from '@/lib/studyGuides/asignaturas'
import { getStudyGuide, guiaDeAsignatura } from '@/lib/studyGuides/index'
import { idDeSegmento } from '@/lib/carpetas/biblioteca'

describe('redirecciones de la Biblioteca en next.config.ts', async () => {
  const redirecciones = (await nextConfig.redirects?.()) ?? []
  const destinoDe = (source: string) => redirecciones.find((r) => r.source === source)

  it('cada URL de la maqueta lleva a su asignatura (o a /library), temporal como antes', () => {
    for (const [slug, id] of Object.entries(ASIGNATURA_DE_SLUG)) {
      const r = destinoDe(`/library/${slug}`)
      assert.ok(r, `falta /library/${slug}`)
      assert.equal(r.destination, id === null ? '/library' : `/library/${id}`)
      assert.equal(r.permanent, false)
    }
    assert.equal(destinoDe('/library/cardiologia')?.destination, '/library/2')
    assert.equal(destinoDe('/library/repasos-mir')?.destination, '/library')
  })

  it('cada guía con su clave de texto (la de los reportes) lleva a la guía de su asignatura', () => {
    for (const [clave, id] of Object.entries(ASIGNATURA_DE_GUIA)) {
      assert.equal(destinoDe(`/library/${clave}/guia`)?.destination, `/library/${id}/guia`, clave)
      assert.equal(getStudyGuide(clave)?.subjectId, clave)
      // La guía se genera en la build con ese id: tiene que encontrarse por él.
      assert.equal(guiaDeAsignatura(id)?.subjectId, clave)
    }
    assert.equal(destinoDe('/library/reumatologia/guia')?.destination, '/library/3080/guia')
  })

  it('ninguna redirección pisa una ruta de verdad (un id, «sin-clasificar»)', () => {
    for (const { source } of redireccionesBiblioteca()) {
      const segmento = source.split('/')[2]
      assert.equal(idDeSegmento(segmento), null, source)
      assert.notEqual(segmento, 'sin-clasificar', source)
    }
  })

  it('se conserva la de los recursos de la Biblioteca antigua', () => {
    assert.equal(destinoDe('/library/resources/:id*')?.destination, '/library')
  })
})
