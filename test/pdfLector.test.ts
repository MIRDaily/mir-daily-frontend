// El lector de PDF con pdf.js DE VERDAD, sobre un PDF hecho aquí mismo. Las tablas salen de lo que pdf.js dice que
// ha dibujado (su lista de operaciones, que no es una interfaz estable): si una versión nueva la cambia, las tablas
// dejarían de leerse sin dar ningún error. Esta prueba lo nota.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { jsPDF } from 'jspdf'
import { extraerPdf } from '@/lib/mapas/ia/extract/pdf'

// En Node no hay Worker: pdf.js usa el que encuentre aquí.
// @ts-expect-error: pdf.js no publica los tipos de este fichero.
;(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs')

const FILAS = [
  ['Cristal', 'Forma', 'Birrefringencia'],
  ['Urato', 'Aguja', 'Negativa'],
  ['Pirofosfato', 'Romboidal', 'Positiva'],
]

/** Como las tablas de AMIR: sin líneas, cada celda un rectángulo de fondo con un hueco blanco alrededor. */
function pdfDePrueba(): File {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  doc.setProperties({ title: 'Artritis por microcristales' })
  doc.setFontSize(20).text('Tema 2. Microcristales', 60, 70)
  doc.setFontSize(11).text('La gota es la artritis inflamatoria más frecuente en el varón adulto.', 60, 110)
  FILAS.forEach((fila, f) =>
    fila.forEach((celda, c) => {
      const [x, y] = [60 + c * 152, 140 + f * 32]
      if (f === 0) doc.setFillColor(200, 200, 200)
      else doc.setFillColor(253, 245, 225)
      doc.rect(x, y, 150, 30, 'F')
      doc.text(celda, x + 8, y + 19)
    }),
  )
  doc.addPage()
  doc.setFontSize(11).text('El tratamiento de la crisis es con colchicina o antiinflamatorios. 2 < 3 & 5 > 4.', 60, 80)
  doc.outline.add(null, 'Clínica y diagnóstico', { pageNumber: 1 })
  doc.outline.add(null, 'Tratamiento', { pageNumber: 2 })
  return new File([doc.output('arraybuffer')], 'microcristales.pdf', { type: 'application/pdf' })
}

test('un PDF de verdad: texto, tabla por celdas, páginas e índice', async () => {
  const avance: string[] = []
  const r = await extraerPdf(pdfDePrueba(), { maxChars: 10000, onProgreso: (n, total) => avance.push(`${n}/${total}`) })
  assert.equal(r.titulo, 'Artritis por microcristales')
  assert.equal(r.paginas, 2)
  assert.deepEqual(avance, ['1/2', '2/2'])
  assert.equal(r.tablas, 1)
  for (const fila of FILAS) assert.ok(r.secciones[0].texto.includes(fila.join(' | ')), r.secciones[0].texto)
  assert.match(r.secciones[0].texto, /artritis inflamatoria más frecuente/)
  assert.match(r.secciones[1].texto, /colchicina o antiinflamatorios\. 2 < 3 & 5 > 4/)
  assert.deepEqual(r.marcadores, [
    { titulo: 'Clínica y diagnóstico', pagina: 1, nivel: 1 },
    { titulo: 'Tratamiento', pagina: 2, nivel: 1 },
  ])
})

test('un fichero que no es un PDF da un error que se entiende', async () => {
  await assert.rejects(extraerPdf(new File(['esto no es un PDF'], 'a.pdf'), { maxChars: 100 }), /No se pudo leer el PDF/)
})
