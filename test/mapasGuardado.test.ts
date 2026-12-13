// El guardado del editor de mapas (lib/mapas/guardado.ts) contra una base de datos falsa que se comporta
// como la de verdad: pone la fecha ella, escribe solo si la fecha coincide y devuelve las claves del
// documento en otro orden.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canonico, ErrorMapa, esperarGuardados, fotoDe, GuardadorMapa, seguirGuardado, type ContenidoMapa, type EstadoGuardado, type MapaEnLaBase } from '@/lib/mapas/guardado'
import type { GraphDoc } from '@/lib/mapas/graph'

const doc = (...ids: string[]) => ({ version: 2, nodes: ids.map((id) => ({ id })), edges: [] }) as unknown as GraphDoc
const ids = (d: unknown) => (d as { nodes: { id: string }[] }).nodes.map((n) => n.id).join('')
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Como jsonb: las claves vuelven en otro orden. */
const comoJsonb = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(comoJsonb) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, comoJsonb(x)])) : v

function base(inicial: GraphDoc = doc('a'), title = 'Mapa') {
  let reloj = 0
  const b = {
    fila: { title, doc: comoJsonb(inicial), updated_at: 't0', deleted_at: null } as MapaEnLaBase | null,
    copias: [] as ContenidoMapa[],
    guardados: 0,
    espera: 0,
    fallar: null as null | 'antes' | 'despues' | ErrorMapa,
  }
  return Object.assign(b, {
    /** Lo que guarda otra pestaña, otro móvil… */
    otroGuarda(d: GraphDoc, t = b.fila?.title ?? '') {
      b.fila = { title: t, doc: comoJsonb(d), updated_at: `otro${++reloj}`, deleted_at: null }
    },
    almacen: {
      async guardar(c: ContenidoMapa, desde: string) {
        const enviado = JSON.parse(JSON.stringify(c)) as ContenidoMapa
        const fallo = b.fallar
        if (b.espera) await pausa(b.espera)
        if (fallo instanceof ErrorMapa) throw fallo
        if (fallo === 'antes') throw new Error('sin red')
        if (!b.fila || b.fila.updated_at !== desde) return null
        b.guardados++
        b.fila = { ...b.fila, title: enviado.title, doc: comoJsonb(enviado.doc), updated_at: `t${++reloj}` }
        if (fallo === 'despues') throw new Error('la respuesta se perdió')
        return { updated_at: b.fila.updated_at, deleted_at: b.fila.deleted_at }
      },
      leer: async () => (b.fila ? { ...b.fila } : null),
      marca: async () => b.fila && { updated_at: b.fila.updated_at, deleted_at: b.fila.deleted_at },
      copiar: async (c: ContenidoMapa) => {
        b.copias.push(c)
        return `copia${b.copias.length}`
      },
    },
  })
}

function pestana(b: ReturnType<typeof base>, extra: { arbol?: boolean } = {}) {
  const p = {
    title: b.fila!.title,
    doc: JSON.parse(JSON.stringify({ version: 2, nodes: (b.fila!.doc as GraphDoc).nodes, edges: [] })) as GraphDoc,
    estados: [] as EstadoGuardado['tipo'][],
    ultimo: null as EstadoGuardado | null,
    otras: [] as MapaEnLaBase[],
    papelera: false,
    automatico: !!extra.arbol,
  }
  const contenido = () => ({ title: p.title, doc: p.doc })
  const g = new GuardadorMapa({
    base: { title: b.fila!.title, doc: b.fila!.doc, updated_at: b.fila!.updated_at },
    guardada: extra.arbol ? '' : fotoDe(contenido()),
    contenido,
    almacen: b.almacen,
    alCambiar: (e) => { p.ultimo = e; p.estados.push(e.tipo) },
    alTitulo: (t) => { p.title = t },
    alHaberOtra: (o) => { p.otras.push(o) },
    alPapelera: (en) => { p.papelera = en },
    soloAutomatico: () => p.automatico,
    esperaMs: 20,
    reintentoMs: 30,
  })
  return { ...p, p, g, editar: (d: GraphDoc) => { p.doc = d; g.cambiado() } }
}

test('editar guarda al parar un momento', async () => {
  const b = base()
  const t = pestana(b)
  t.editar(doc('a', 'b'))
  assert.equal(t.p.ultimo?.tipo, 'pendiente')
  await pausa(60)
  assert.equal(ids(b.fila!.doc), 'ab')
  assert.equal(t.p.ultimo?.tipo, 'guardado')
  assert.equal(t.g.limpio(), true)
})

// El fallo que se quedaba «pendiente»: guardado lento (60 ms) y autoguardado rápido (20 ms).
test('lo que se cambia durante un guardado lento también se guarda, sin tocar nada más', async () => {
  const b = base()
  b.espera = 60
  const t = pestana(b)
  t.editar(doc('a', 'b'))
  await pausa(30) // el primer guardado está en marcha
  t.editar(doc('a', 'b', 'c')) // su autoguardado salta a los 20 ms, con el primero aún sin acabar
  await pausa(200)
  assert.equal(ids(b.fila!.doc), 'abc')
  assert.equal(b.guardados, 2)
  assert.equal(t.p.ultimo?.tipo, 'guardado')
})

test('la barra no dice «Guardado» con algo por guardar', async () => {
  const b = base()
  b.espera = 25
  const t = pestana(b)
  t.p.title = 'e2e mapa'
  t.g.cambiado()
  await pausa(35) // guardando el título
  t.editar(doc('a', 'b')) // y se añade una idea justo antes de que acabe
  t.p.estados.length = 0
  while (!t.p.estados.includes('guardado')) await pausa(2)
  assert.equal(ids(b.fila!.doc), 'ab', 'al leer «Guardado», la idea ya está en la base')
})

test('dos pestañas: la segunda no pisa, avisa, y las dos versiones siguen ahí', async () => {
  const b = base()
  const una = pestana(b)
  const dos = pestana(b)
  una.editar(doc('a', 'x'))
  await pausa(50)
  dos.editar(doc('a', 'y'))
  await pausa(50)
  assert.equal(ids(b.fila!.doc), 'ax', 'lo de la primera sigue guardado')
  assert.equal(dos.p.ultimo?.tipo, 'conflicto')
  assert.equal(dos.g.limpio(), false)
  // Mientras no se elija, no se guarda nada más.
  dos.editar(doc('a', 'y', 'z'))
  await pausa(60)
  assert.equal(ids(b.fila!.doc), 'ax')

  assert.equal(await dos.g.guardarEnCopia(), 'copia1')
  assert.equal(ids(b.copias[0].doc), 'ayz')
  assert.equal(b.copias[0].title, 'Mapa (copia con tus cambios)')
  await dos.g.cerrar()
  assert.equal(b.copias.length, 1, 'al salir no hace otra copia')
  assert.equal(ids(b.fila!.doc), 'ax')
})

test('ante el choque se puede elegir la de aquí o la de allí', async () => {
  const b = base()
  const t = pestana(b)
  b.otroGuarda(doc('a', 'x'))
  t.editar(doc('a', 'y'))
  await pausa(50)
  assert.equal(t.p.ultimo?.tipo, 'conflicto')
  await t.g.quedarmeLoMio()
  assert.equal(ids(b.fila!.doc), 'ay')
  assert.equal(t.p.ultimo?.tipo, 'guardado')

  b.otroGuarda(doc('a', 'w'))
  t.editar(doc('a', 'y', 'v'))
  await pausa(50)
  assert.equal(ids((await t.g.verLoOtro())!.doc), 'aw')
  await t.g.cerrar()
  assert.equal(ids(b.fila!.doc), 'aw')
  assert.equal(b.copias.length, 0)
})

test('si se sale sin elegir (o el choque sale al salir), lo de aquí va a una copia', async () => {
  const b = base()
  const t = pestana(b)
  b.otroGuarda(doc('a', 'x'))
  t.p.doc = doc('a', 'y')
  await t.g.cerrar()
  assert.equal(ids(b.fila!.doc), 'ax')
  assert.equal(ids(b.copias[0].doc), 'ay')

  const u = pestana(b)
  b.otroGuarda(doc('a', 'x', 'x'))
  u.editar(doc('a', 'u'))
  await pausa(50)
  assert.equal(u.p.ultimo?.tipo, 'conflicto')
  await u.g.cerrar()
  assert.equal(ids(b.copias[1].doc), 'au')
})

test('salir con un guardado en marcha: lo último también llega, y no choca consigo mismo', async () => {
  const b = base()
  b.espera = 40
  const t = pestana(b)
  t.editar(doc('a', 'b'))
  await pausa(30)
  t.p.doc = doc('a', 'b', 'c')
  seguirGuardado('m', t.g.cerrar())
  await esperarGuardados('m')
  assert.equal(ids(b.fila!.doc), 'abc')
  assert.equal(b.copias.length, 0)
})

test('se cae la red: reintenta; y si la respuesta se perdió, no lo toma por un choque', async () => {
  const b = base()
  const t = pestana(b)
  b.fallar = 'antes'
  t.editar(doc('a', 'b'))
  await pausa(30)
  assert.equal(t.p.ultimo?.tipo, 'error')
  b.fallar = 'despues'
  await pausa(40) // llegó a la base, pero aquí no se supo
  b.fallar = null
  t.editar(doc('a', 'b', 'c'))
  await pausa(80)
  assert.equal(t.p.estados.includes('conflicto'), false)
  assert.equal(ids(b.fila!.doc), 'abc')
  assert.equal(t.p.ultimo?.tipo, 'guardado')
})

test('lo que no se arregla repitiendo se dice y no se reintenta solo', async () => {
  const b = base()
  const t = pestana(b)
  b.fallar = new ErrorMapa('Tus mapas ocupan ya el máximo', true)
  t.editar(doc('a', 'b'))
  await pausa(40)
  assert.deepEqual(t.p.ultimo, { tipo: 'error', mensaje: 'Tus mapas ocupan ya el máximo', definitivo: true })
  const n = t.p.estados.length
  await pausa(80)
  assert.equal(t.p.estados.length, n)
})

test('solo le cambiaron el título en otro sitio: se adopta sin preguntar', async () => {
  const b = base()
  const t = pestana(b)
  b.otroGuarda(doc('a'), 'Nefrología')
  t.editar(doc('a', 'b'))
  await pausa(50)
  assert.equal(t.p.title, 'Nefrología')
  assert.equal(b.fila!.title, 'Nefrología')
  assert.equal(ids(b.fila!.doc), 'ab')
  assert.equal(t.p.estados.includes('conflicto'), false)
})

test('al volver a la pestaña: si hay algo más nuevo y aquí no hay cambios, se pone al día', async () => {
  const b = base()
  const t = pestana(b)
  await t.g.comprobar()
  assert.equal(t.p.otras.length, 0)
  b.otroGuarda(doc('a', 'x'))
  await Promise.all([t.g.comprobar(), t.g.comprobar()]) // foco y visibilidad a la vez
  assert.deepEqual(t.p.otras.map((o) => ids(o.doc)), ['ax'])
  // Con cambios sin guardar no se toca nada: ya chocará al guardar.
  t.p.doc = doc('a', 'y')
  await t.g.comprobar()
  assert.equal(t.p.otras.length, 1)
  // Solo otro título: sin recargar.
  const u = pestana(b)
  b.otroGuarda(doc('a', 'x'), 'Otro título')
  await u.g.comprobar()
  assert.equal(u.p.otras.length, 0)
  assert.equal(u.p.title, 'Otro título')
  assert.equal(u.g.limpio(), true)
})

test('un mapa de IA abierto en dos pestañas a la vez no pregunta: nadie ha tocado nada', async () => {
  const b = base()
  const una = pestana(b, { arbol: true })
  const dos = pestana(b, { arbol: true })
  una.editar(doc('a', '1'))
  dos.editar(doc('a', '2'))
  await pausa(60)
  assert.equal(b.guardados, 1)
  assert.equal(una.p.estados.concat(dos.p.estados).includes('conflicto'), false)
  assert.equal(una.p.otras.length + dos.p.otras.length, 1)
})

test('el mapa se borró del todo: lo de aquí se puede guardar como uno nuevo', async () => {
  const b = base()
  const t = pestana(b)
  b.fila = null
  t.editar(doc('a', 'b'))
  await pausa(50)
  assert.deepEqual(t.p.ultimo, { tipo: 'conflicto', otro: null })
  await t.g.guardarEnCopia()
  assert.equal(ids(b.copias[0].doc), 'ab')
})

test('guardar en un mapa que está en la papelera lo dice', async () => {
  const b = base()
  const t = pestana(b)
  b.fila = { ...b.fila!, deleted_at: 'ayer' }
  t.editar(doc('a', 'b'))
  await pausa(50)
  assert.equal(t.p.papelera, true)
})

test('canonico: el orden de las claves no cuenta; el de las listas, sí', () => {
  assert.equal(canonico({ a: 1, b: { d: undefined, c: [1, null] } }), canonico({ b: { c: [1, null] }, a: 1 }))
  assert.notEqual(canonico([1, 2]), canonico([2, 1]))
})
