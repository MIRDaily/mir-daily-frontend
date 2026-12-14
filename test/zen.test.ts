/**
 * Sala Zen: que nadie se haga pasar por otro (lib/zen/protocolo.ts). El «servidor» de aquí firma como el de
 * verdad (src/services/zen/firma.js del backend).
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { textoSuspension } from '@/lib/zen/suspension'
import { aB64, anfitrionDe, crearLlaves, firmarMensaje, FRESCO_MS, leerPase, llaveDelServidor, Portero, type DatosPase, type MisLlaves } from '@/lib/zen/protocolo'

const SALA = 'zen:public:classic'
const HORA = 1_800_000_000_000
const FIRMA = { name: 'ECDSA', hash: 'SHA-256' } as const

async function servidor() {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const { x, y } = await crypto.subtle.exportKey('jwk', par.publicKey)
  const firmar = async (d: Partial<DatosPase>) => {
    const cuerpo = aB64(new TextEncoder().encode(JSON.stringify(d)))
    return `${cuerpo}.${aB64(await crypto.subtle.sign(FIRMA, par.privateKey, new TextEncoder().encode(`zen-pase-1.${cuerpo}`)))}`
  }
  return { publica: await llaveDelServidor({ x: x!, y: y! }), firmar }
}

type Servidor = Awaited<ReturnType<typeof servidor>>

/** Alguien con su pase bueno. `habla` firma un mensaje suyo. */
async function alguien(srv: Servidor, quien: string, nombre: string, extra: Partial<DatosPase> = {}) {
  const llaves: MisLlaves = await crearLlaves()
  const datos: DatosPase = { v: 1, s: SALA, i: `tab${quien}.${quien}`, p: quien, n: nombre, k: llaves.publica, e: HORA, iat: HORA, exp: HORA + 600_000, ...extra }
  const pase = await srv.firmar(datos)
  let n = 0
  const habla = (evento: string, cuerpo: unknown, { t = HORA, i = datos.i, s = datos.s }: { t?: number; i?: string; s?: string } = {}) =>
    firmarMensaje(llaves, { s, i }, { evento, t, n: ++n, datos: cuerpo })
  return { datos, pase, llaves, habla }
}

async function sala() {
  const srv = await servidor()
  let hora = HORA
  const portero = new Portero(SALA, srv.publica, 'tabyo.yo', () => hora)
  return { srv, portero, pasan: (ms: number) => { hora += ms } }
}

test('quien se presenta con su pase habla con el nombre del pase, diga lo que diga', async () => {
  const { srv, portero } = await sala()
  const ana = await alguien(srv, 'ana', 'Ana')
  assert.equal((await portero.abrir(await ana.habla('hola', { pase: ana.pase, n: 'Marta', name: 'Marta' })))?.de.n, 'Ana')
  const m = await portero.abrir(await ana.habla('chat', { texto: 'hola', name: 'Marta' }))
  assert.equal(m?.de.n, 'Ana')
  assert.equal(m?.datos.texto, 'hola')
})

test('sin presentarse no se oye a nadie', async () => {
  const { srv, portero } = await sala()
  const ana = await alguien(srv, 'ana', 'Ana')
  assert.equal(await portero.abrir(await ana.habla('chat', { texto: 'hola' })), null)
})

test('un pase firmado por uno mismo, de otra sala o caducado no vale', async () => {
  const { srv, portero } = await sala()
  const falso = await servidor()
  const impostor = await alguien(falso, 'ana', 'Ana')
  assert.equal(await portero.abrir(await impostor.habla('hola', { pase: impostor.pase })), null)
  const deOtra = await alguien(srv, 'ana', 'Ana', { s: 'zen:public:deep' })
  assert.equal(await portero.abrir(await deOtra.habla('hola', { pase: deOtra.pase }, { s: SALA })), null)
  assert.equal(await leerPase((await alguien(srv, 'ana', 'Ana', { exp: HORA - 1 })).pase, srv.publica, SALA, HORA), null)
  assert.equal(portero.personas.size, 0)
})

test('copiar el pase de otro no sirve sin su llave', async () => {
  const { srv, portero } = await sala()
  const ana = await alguien(srv, 'ana', 'Ana')
  const malo = await alguien(srv, 'malo', 'Malo')
  // Se presenta con el pase y el id de Ana, pero solo puede firmar con su propia llave.
  assert.equal(await portero.abrir(await malo.habla('hola', { pase: ana.pase }, { i: ana.datos.i })), null)
  // Con su id y el pase de Ana, tampoco.
  assert.equal(await portero.abrir(await malo.habla('hola', { pase: ana.pase })), null)
  // Y con Ana ya dentro, no puede hablar en su nombre.
  await portero.abrir(await ana.habla('hola', { pase: ana.pase }))
  assert.equal(await portero.abrir(await malo.habla('chat', { texto: 'soy Ana' }, { i: ana.datos.i })), null)
})

test('repetir un mensaje de otro no lo vuelve a decir', async () => {
  const { srv, portero, pasan } = await sala()
  const ana = await alguien(srv, 'ana', 'Ana')
  const hola = await ana.habla('hola', { pase: ana.pase })
  const chat = await ana.habla('chat', { texto: 'hola' })
  assert.ok(await portero.abrir(hola))
  assert.ok(await portero.abrir(chat))
  assert.equal(await portero.abrir(chat), null)
  assert.equal(await portero.abrir(hola), null)
  // A quien acaba de entrar (y no los vio) tampoco se le cuelan pasado un rato.
  pasan(FRESCO_MS + 1)
  const nuevo = new Portero(SALA, srv.publica, 'tabyo.yo', () => HORA + FRESCO_MS + 1)
  assert.equal(await nuevo.abrir(hola), null)
})

test('un mensaje cambiado por el camino se descarta', async () => {
  const { srv, portero } = await sala()
  const ana = await alguien(srv, 'ana', 'Ana')
  await portero.abrir(await ana.habla('hola', { pase: ana.pase }))
  const chat = await ana.habla('chat', { texto: 'hola' })
  assert.equal(await portero.abrir({ ...chat, d: chat.d.replace('hola', 'adiós') }), null)
  for (const raro of [null, 'x', {}, { i: 1, d: 2, s: 3 }, { i: ana.datos.i, d: 'no es json', s: 'x' }, { i: ana.datos.i, d: '[]', s: '@@' }]) {
    assert.equal(await portero.abrir(raro), null)
  }
  assert.ok(await portero.abrir(chat), 'y los raros no estropean los siguientes')
})

test('con el pase caducado se deja de oír, y renovarlo lo arregla sin volver a empezar', async () => {
  const { srv, portero, pasan } = await sala()
  const ana = await alguien(srv, 'ana', 'Ana')
  await portero.abrir(await ana.habla('hola', { pase: ana.pase }))
  pasan(600_001)
  const t = HORA + 600_001
  assert.equal(await portero.abrir(await ana.habla('chat', { texto: 'sigo aquí' }, { t })), null)
  const renovado = await srv.firmar({ ...ana.datos, iat: t, exp: t + 600_000 })
  assert.ok(await portero.abrir(await ana.habla('hola', { pase: renovado }, { t })))
  assert.ok(await portero.abrir(await ana.habla('chat', { texto: 'ahora sí' }, { t })))
})

test('una nota fijada reenviada conserva a su autor; una inventada, no pasa', async () => {
  const { srv, portero } = await sala()
  const ana = await alguien(srv, 'ana', 'Ana')
  const malo = await alguien(srv, 'malo', 'Malo')
  const nota = await ana.habla('pin', { texto: 'examen el lunes' })
  assert.equal((await portero.abrirReenviado(nota, ana.pase, 'pin'))?.autor.n, 'Ana')
  assert.equal(await portero.abrirReenviado(await malo.habla('pin', { texto: 'mentira' }, { i: ana.datos.i }), ana.pase, 'pin'), null)
  assert.equal(await portero.abrirReenviado(await ana.habla('chat', { texto: 'hola' }), ana.pase, 'pin'), null)
})

test('el anfitrión es quien antes entró, igual en todas las pantallas', () => {
  const a = { i: 'a', e: 2 }, b = { i: 'b', e: 1 }, c = { i: 'c', e: 1 }
  assert.equal(anfitrionDe([a, c, b]), 'b')
  assert.equal(anfitrionDe([b, a, c]), 'b')
  assert.equal(anfitrionDe([]), null)
})

test('a quien está fuera se le dice hasta cuándo', () => {
  const hasta = '2026-12-15T17:30:00Z'
  assert.match(textoSuspension({ hasta, enRevision: true }), /te han denunciado.* hasta el 15 de diciembre.*, o antes si lo revisamos\.$/)
  assert.match(textoSuspension({ hasta, enRevision: false }), /^No puedes entrar en las salas compartidas hasta el 15 de diciembre/)
  assert.match(textoSuspension({ hasta: null, enRevision: true }), /Hasta que lo revisemos/)
  assert.equal(textoSuspension({ hasta: null, enRevision: false }), 'No puedes entrar en las salas compartidas.')
})
