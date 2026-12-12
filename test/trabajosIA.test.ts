// IA en segundo plano, parte pura: lo que manda /api/ia/trabajos (nunca se da por bueno), los borradores de
// la cuenta convertidos en los que entiende la revisión, y qué avisos se enseñan.
import test from 'node:test'
import assert from 'node:assert/strict'
import { leerEvento } from '@/lib/mapas/ia/stream'
import {
  avisosDeTrabajos,
  desdeHace,
  leerTrabajoHecho,
  rutaBorrador,
  sanearBorradorEntero,
  sanearTrabajo,
  textoElementos,
  textoEnCurso,
  type Trabajo,
} from '@/lib/ia/trabajosDatos'
import * as fc from '@/lib/flashcards/ia/borrador'
import * as rs from '@/lib/resumenes/borrador'
import { borradorDeCuenta as flashcardsDeCuenta } from '@/lib/flashcards/ia/borradorCuenta'
import { borradorDeCuenta as resumenDeCuenta } from '@/lib/resumenes/borradorCuenta'

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e'
const OTRO = '7c9e6679-7425-40de-944b-e07fc1f90ae7'
const HASH = 'a'.repeat(64)
const U = 'usuario-1'
const fechas = { creado: '2026-12-12T10:00:00Z', actualizado: '2026-12-12T11:00:00Z', caduca: '2027-01-11T11:00:00Z' }
const entero = (x: object) => sanearBorradorEntero({ id: ID, titulo: 'Vasculitis', elementos: 2, ...fechas, ...x })!
const tarjeta = (pregunta: string) => ({ tema: 'ANCA', nivel: 1, pregunta, respuesta: 'r' })

test('evento «trabajo» del streaming: solo con un id de verdad', () => {
  assert.deepEqual(leerEvento(JSON.stringify({ tipo: 'trabajo', id: ID, x: 1 })), { tipo: 'trabajo', id: ID })
  assert.equal(leerEvento(JSON.stringify({ tipo: 'trabajo', id: 'x' })), null)
})

test('trabajo: campos conocidos, mapas sin id fuera, estado desconocido fuera', () => {
  const t = sanearTrabajo({
    id: ID, tipo: 'mapa', estado: 'listo', titulo: 'x'.repeat(300), creado: fechas.creado, error: null, usage_id: 7,
    resultado: { mapas: [{ id: OTRO, titulo: '', nodos: 12, i: 0 }, { id: 'javascript:alert(1)' }, null], fallidos: [{ titulo: 'Gota', motivo: 'm' }] },
  })!
  assert.equal(t.titulo.length, 200)
  assert.deepEqual(t.mapas, [{ id: OTRO, titulo: 'Mapa sin título', nodos: 12, i: 0 }])
  assert.deepEqual(t.fallidos, [{ titulo: 'Gota', motivo: 'm' }])
  assert.equal('usage_id' in t, false)
  assert.equal(sanearTrabajo({ id: ID, tipo: 'mapa', estado: 'volando' }), null)
  assert.equal(sanearTrabajo({ id: 'x', tipo: 'mapa', estado: 'listo' }), null)
  assert.equal(sanearTrabajo(null), null)
})

test('lo que ya guardó el servidor: mapas o borrador; si no, lo guarda el navegador', () => {
  assert.deepEqual(leerTrabajoHecho({ id: ID, mapas: [{ id: OTRO, titulo: 'a', nodos: 1 }] }), { id: ID, mapas: [{ id: OTRO, titulo: 'a', nodos: 1 }] })
  assert.deepEqual(leerTrabajoHecho({ id: ID, borrador: true }), { id: ID, borrador: true })
  for (const x of [undefined, null, { id: ID }, { id: ID, mapas: [] }, { borrador: true }, 'x']) assert.equal(leerTrabajoHecho(x), null)
})

test('flashcards de la cuenta sin tocar: salen de lo que generó la IA, con su documento y su carpeta', () => {
  const b = flashcardsDeCuenta(U, entero({
    tipo: 'flashcards', edicion: null,
    contexto: { documento: { nombre: 'a.pdf', hash: HASH, unidad: 'diapositiva' }, carpeta: { subjectId: 7, topicId: 70, origen: 'sugerencia' } },
    resultado: { titulo: 'Reuma', temas: [{ i: 0, titulo: 'Gota', tarjetas: [tarjeta('a')] }, { i: 2, titulo: 'Lupus', tarjetas: [tarjeta('b'), { mala: 1 }] }], fallidos: [{ i: 1, titulo: 'Still', motivo: 'no salió' }] },
  }))!
  assert.equal(b.servidor, ID)
  assert.equal(b.clave, fc.claveTrabajo(U, ID))
  assert.deepEqual(b.lista.map((t) => [t.key, t.grupo, t.pregunta, t.incluir]), [['t0-0', 'Gota', 'a', true], ['t2-0', 'Lupus', 'b', true]])
  assert.deepEqual(b.fallidos, ['Still: no salió'])
  assert.deepEqual(b.fuente, { nombre: 'a.pdf', unidad: 'diapositiva' })
  assert.deepEqual(b.documento, { hash: HASH, nombre: 'a.pdf' })
  assert.deepEqual(b.carpeta, { valor: { subjectId: 7, topicId: 70 }, origen: 'sugerencia' })
  assert.deepEqual(b.origen, { tipo: 'documento' })
  assert.equal(b.actualizado, Date.parse(fechas.actualizado))
})

test('flashcards de un mapa: el borrador recuerda de qué mapa y nodo', () => {
  const b = flashcardsDeCuenta(U, entero({ tipo: 'flashcards', contexto: { mapa: { mapId: OTRO, nodeId: 'n7' } }, resultado: { titulo: 'x', tarjetas: [tarjeta('a')] } }))!
  assert.deepEqual(b.origen, { tipo: 'mapa', mapId: OTRO, nodeId: 'n7' })
  assert.deepEqual(b.fuente, { mapId: OTRO, nodeId: 'n7' })
})

test('con una revisión a medias manda la edición; si está rota, lo generado', () => {
  const resultado = { titulo: 'x', tarjetas: [tarjeta('a'), tarjeta('b')] }
  const edicion = { usuario: 'OTRO', clave: 'otra', origen: { tipo: 'documento' }, titulo: 'Editado', nombreGrupo: 'Mi grupo', fuente: {}, lista: [{ ...tarjeta('a editada'), key: 't0', incluir: false }] }
  const b = flashcardsDeCuenta(U, entero({ tipo: 'flashcards', contexto: {}, resultado, edicion }))!
  assert.equal(b.usuario, U, 'el usuario es el de la sesión, no el de la edición')
  assert.deepEqual([b.titulo, b.nombreGrupo, b.lista.length, b.lista[0].pregunta, b.lista[0].incluir, b.servidor], ['Editado', 'Mi grupo', 1, 'a editada', false, ID])
  const rota = flashcardsDeCuenta(U, entero({ tipo: 'flashcards', contexto: {}, resultado, edicion: { lista: 'no' } }))!
  assert.equal(rota.lista.length, 2)
  assert.equal(flashcardsDeCuenta(U, entero({ tipo: 'flashcards', contexto: {}, resultado: { tarjetas: [] } })), null)
})

test('resumen de la cuenta: párrafos con su fuente firmada y su modo', () => {
  const texto = 'La granulomatosis con poliangeítis se asocia a c-ANCA con especificidad PR3 en la mayoría de los casos.'
  const inicio = texto.indexOf('c-ANCA')
  const parrafo = { tema: 'ANCA', texto, huecos: [{ i: inicio, f: inicio + 6, n: 1 }] }
  const fuente = { hash: HASH, caracteres: 900, firma: 'b'.repeat(64) }
  const b = resumenDeCuenta(U, entero({ tipo: 'resumenes', contexto: { documento: { nombre: 'a.pdf', hash: HASH } }, resultado: { titulo: 'x', modo: 'literal', parrafos: [parrafo], fuente } }))
  assert.ok(b, 'el párrafo es válido')
  assert.deepEqual([b.modo, b.documento, b.servidor, b.lista.length, b.lista[0].doc], ['literal', HASH, ID, 1, HASH])
  assert.deepEqual(b.fuentes, [fuente])
})

test('claves: cada borrador de la cuenta, la suya; y su texto no se borra por no tener copia', () => {
  assert.equal(fc.claveBorrador(U, { tipo: 'documento' }), `${U}:documento`)
  assert.equal(fc.claveBorrador(U, { tipo: 'mapa', mapId: OTRO }, ID), `${U}:trabajo:${ID}`)
  assert.deepEqual(rs.documentosHuerfanos([`${U}:${HASH}`, rs.claveTrabajo(U, ID), 'otro:x'], U, []), [`${U}:${HASH}`])
})

test('qué avisos se enseñan, por herramienta', () => {
  const t = (id: string, tipo: Trabajo['tipo'], estado: Trabajo['estado'], mapas: Trabajo['mapas'] = []): Trabajo => ({ id, tipo, estado, titulo: 'x', mapas, fallidos: [], error: null, creado: 0 })
  const todos = [
    t('1', 'mapa', 'en_curso'), t('2', 'mapa', 'listo', [{ id: OTRO, titulo: 'm', nodos: 1 }]), t('3', 'flashcards', 'listo'),
    t('4', 'resumenes', 'error'), t('5', 'mapa', 'interrumpido'), t('6', 'mapa', 'cancelado'),
  ]
  const ids = (r: ReturnType<typeof avisosDeTrabajos>) => [r.enCurso, r.mapas, r.fallos].map((l) => l.map((x) => x.id).join())
  assert.deepEqual(ids(avisosDeTrabajos(todos)), ['1', '2', '4,5'])
  assert.deepEqual(ids(avisosDeTrabajos(todos, ['resumenes'])), ['', '', '4'])
})

test('textos', () => {
  assert.equal(textoEnCurso({ tipo: 'flashcards', titulo: 'Gota' }), 'Creando las flashcards de «Gota»…')
  assert.equal(textoElementos({ tipo: 'flashcards', elementos: 1 }), '1 tarjeta')
  assert.equal(textoElementos({ tipo: 'resumenes', elementos: 12 }), '12 párrafos')
  assert.equal(rutaBorrador({ tipo: 'resumenes', id: ID }), `/resumenes?borrador=${ID}`)
  assert.equal(desdeHace(0, 8000), '8 s')
  assert.equal(desdeHace(0, 150_000), '2 min')
})
