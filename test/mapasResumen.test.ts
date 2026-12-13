// El resumen que calcula la base de datos (sql/2026-12-mapas-robustos.sql, en el servidor) y la lista de
// mapas tienen que entenderse. Los resúmenes de test/fixtures/mapa-resumenes.json los hizo esa función de
// verdad: si cambia su formato, hay que rehacerlos.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { docNodeCount } from '@/lib/mapas/graph'
import { leerResumen } from '@/lib/mapas/resumen'
import { searchable, summarizeDoc } from '@/lib/mapas/summary'

type Caso = { nombre: string; doc: unknown; resumen: Record<string, unknown>; texto: string }
const casos = JSON.parse(fs.readFileSync(new URL('./fixtures/mapa-resumenes.json', import.meta.url), 'utf8')) as Caso[]

for (const { nombre, doc, resumen, texto } of casos) {
  test(`${nombre}: la miniatura del resumen es la del documento`, () => {
    const a = summarizeDoc(doc)
    const b = leerResumen(resumen)!
    assert.equal(b.nodeCount, docNodeCount(doc))
    assert.equal(b.tableCount, a.tables)
    assert.equal(b.thumb!.nodes.length, a.thumb!.nodes.length)
    assert.deepEqual(b.thumb!.edges.map((e) => e.color), a.thumb!.edges.map((e) => e.color))
    const lado = Math.max(a.thumb!.w, a.thumb!.h)
    a.thumb!.nodes.forEach((n, i) => {
      const m = b.thumb!.nodes[i]
      assert.equal(m.fill, n.fill)
      assert.equal(m.stroke, n.stroke)
      assert.equal(!!m.table, !!n.table)
      // Las posiciones van redondeadas y los textos son de relleno: a tamaño de miniatura no se nota.
      for (const k of ['x', 'y', 'w', 'h'] as const) assert.ok(Math.abs(m[k] - n[k]) / lado < 0.04, `${k} del nodo ${i}: ${n[k]} → ${m[k]}`)
    })
  })

  test(`${nombre}: se encuentra cualquier palabra de dentro`, () => {
    const palabras = summarizeDoc(doc).text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').split(' ').filter((p) => p !== '|')
    for (const p of palabras) assert.ok(texto.includes(searchable(p)), p)
  })
}

test('el resumen pesa mucho menos que el documento', () => {
  for (const { nombre, doc, resumen } of casos) {
    if (nombre.startsWith('grafo')) assert.ok(JSON.stringify(resumen).length * 6 < JSON.stringify(doc).length, nombre)
  }
})

test('sin resumen, de otra versión o estropeado: null, y la lista mira el documento', () => {
  for (const r of [null, undefined, 'x', {}, { ...casos[0].resumen, v: 99 }, { v: 1, g: 2, n: 1, t: 0 }]) assert.equal(leerResumen(r), null)
  // Un mapa vacío no tiene miniatura, pero sí recuento.
  assert.deepEqual(leerResumen({ v: 1, g: 2, n: 0, t: 0, s: [], k: [], c: [], a: [] }), { nodeCount: 0, tableCount: 0, thumb: null })
})
