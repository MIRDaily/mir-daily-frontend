/**
 * Sala Zen compartida, con dos cuentas de prueba y un intruso: se ven, se hablan, nadie puede usar el nombre
 * de otro, sin sesión no se entra y quien denuncia deja de ver a la otra persona.
 *
 *   npx playwright test -c e2e zen
 *
 * El intruso es un cliente de Supabase en Node con una sesión buena: puede mandar al canal lo que quiera, que es
 * justo lo que haría quien se saltase la web.
 */
import path from 'node:path'
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js'
import type { BrowserContext, Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { cookiesDe, EMAIL } from './entorno'

const OTRA = 'test-e2e-api-b@mirdaily.test'
const INTRUSO = 'test-e2e-api-a@mirdaily.test'
const NOMBRE = EMAIL.split('@')[0]
const NOMBRE_OTRA = OTRA.split('@')[0].slice(0, 16)
const CAPTURAS = process.env.E2E_CAPTURAS
const foto = async (page: Page, nombre: string) => {
  if (CAPTURAS) await page.screenshot({ path: path.join(CAPTURAS, `${nombre}.png`) })
}

const cliente = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })

/** Cómo acaba el intento de entrar en un canal. */
const entrar = (canal: RealtimeChannel) =>
  new Promise<string>((listo) => canal.subscribe((estado) => listo(estado)))

const chat = (page: Page) => page.locator('aside').filter({ hasText: 'Chat de la sala' })
/** Escribe en el chat. Si va demasiado seguido, el chat no lo deja salir: se insiste, como una persona. */
async function decir(page: Page, texto: string) {
  const casilla = page.getByLabel('Mensaje para la sala')
  await casilla.fill(texto)
  await expect(async () => {
    await casilla.press('Enter')
    await expect(casilla).toHaveValue('', { timeout: 300 })
  }).toPass({ timeout: 10_000 })
}

test.describe.configure({ mode: 'serial' })

let otroNavegador: BrowserContext
let ana: Page
let borja: Page
let codigo: string
let intruso: SupabaseClient

test.beforeAll(async ({ browser, baseURL }) => {
  const base = new URL(baseURL!)
  const contexto = async (email: string) =>
    browser.newContext({
      storageState: {
        cookies: await cookiesDe(email, base),
        origins: [{ origin: base.origin, localStorage: [{ name: 'onboarding.deferred', value: '1' }] }],
      },
    })
  ana = await (await contexto(EMAIL)).newPage()
  otroNavegador = await contexto(OTRA)
  borja = await otroNavegador.newPage()
  intruso = cliente()
  const { error } = await intruso.auth.signInWithPassword({ email: INTRUSO, password: process.env.E2E_PASSWORD! })
  if (error) throw error
})

test.afterAll(async () => {
  await intruso?.removeAllChannels()
  await ana?.context().close()
  await otroNavegador?.close()
})

test('dos cuentas comparten sala y chat, cada una con su nombre', async () => {
  await ana.goto('/zen?accion=crear')
  await expect(ana.getByRole('button', { name: 'Crear sala privada' })).toBeFocused()
  await ana.getByRole('button', { name: 'Crear sala privada' }).click()
  await expect(ana.getByText('1 en la sala')).toBeVisible({ timeout: 30_000 })
  codigo = new URL(ana.url()).searchParams.get('code')!

  await borja.goto('/zen?accion=unirme')
  await expect(borja.getByLabel('Código de sala')).toBeFocused()
  await borja.getByLabel('Código de sala').fill(codigo)
  await borja.getByRole('button', { name: 'Unirme' }).click()
  await expect(borja.getByText('2 en la sala')).toBeVisible({ timeout: 30_000 })
  await expect(ana.getByText('2 en la sala')).toBeVisible()

  await ana.getByRole('button', { name: 'Chat' }).click()
  await borja.getByRole('button', { name: 'Chat' }).click()
  await decir(ana, 'hola, soy Ana')
  await expect(chat(borja).getByText('hola, soy Ana')).toBeVisible()
  await expect(chat(borja).getByText(NOMBRE, { exact: true }).first()).toBeVisible()
  await decir(borja, 'buenas')
  await expect(chat(ana).getByText('buenas')).toBeVisible()
  await foto(ana, 'zen-1-dos-cuentas')
})

test('una nota fijada la ve quien llega después, con su autor', async () => {
  await chat(ana).getByTitle('Fijar este mensaje para toda la sala').first().click()
  await expect(chat(borja).getByText(`Fijado por ${NOMBRE}`)).toBeVisible()
  await borja.reload()
  await borja.getByRole('button', { name: 'Chat' }).click()
  await expect(chat(borja).getByText(`Fijado por ${NOMBRE}`)).toBeVisible({ timeout: 30_000 })
  await expect(ana.getByText('2 en la sala')).toBeVisible()
  await chat(ana).getByTitle('Quitar el mensaje fijado').click()
  await expect(chat(borja).getByText(`Fijado por ${NOMBRE}`)).toBeHidden()
})

test('una cuenta que manda otro nombre no consigue que se vea', async () => {
  const canal = intruso.channel(`zen:code:${codigo}`, { config: { private: true, presence: { key: 'intruso' } } })
  const oido: { i: string; d: string; s: string }[] = []
  canal.on('broadcast', { event: 'zen' }, ({ payload }) => void oido.push(payload as never))
  expect(await entrar(canal)).toBe('SUBSCRIBED')
  // Su presencia dice que es Ana, como se hacía antes. Al entrar, los demás se presentan: ya tiene sus pases.
  await canal.track({ id: 'intruso', name: NOMBRE, color: '#E8A598', mood: 'happy', joinedAt: 1 })
  await expect.poll(() => oido.filter((m) => m.d.startsWith('["hola"')).length, { timeout: 15_000 }).toBeGreaterThan(0)
  const hola = oido.find((m) => m.d.startsWith('["hola"'))!
  const pase = (JSON.parse(hola.d) as [string, number, number, { pase: string }])[3].pase

  const mandar = (event: string, payload: unknown) => canal.send({ type: 'broadcast', event, payload })
  const ahora = Date.now()
  // Como antes de este cambio: un mensaje con el nombre que quiera.
  await mandar('chat', { id: 'x', authorId: 'x', name: NOMBRE, text: 'IMPOSTOR uno', at: ahora })
  // Con el sobre nuevo, en nombre de otro y con una firma que no es la suya.
  await mandar('zen', { i: hola.i, d: JSON.stringify(['chat', ahora, 999_999, { texto: 'IMPOSTOR dos', name: NOMBRE }]), s: hola.s })
  // Con el pase copiado de otro y su propio id.
  await mandar('zen', { i: 'intruso', d: JSON.stringify(['hola', ahora, 1, { pase }]), s: hola.s })
  // Repitiendo tal cual lo que dijo otro.
  await mandar('zen', hola)

  // Tiempo de sobra para que llegue lo del intruso; y detrás, uno bueno, que sí se ve.
  await ana.waitForTimeout(1500)
  await decir(ana, 'sigo siendo yo')
  await expect(chat(borja).getByText('sigo siendo yo')).toBeVisible()
  for (const page of [ana, borja]) {
    await expect(page.getByText('IMPOSTOR')).toHaveCount(0)
    await expect(page.getByText('2 en la sala')).toBeVisible()
  }
  await intruso.removeChannel(canal)
})

test('sin sesión no se entra', async ({ browser }) => {
  const anonimo = cliente()
  expect(await entrar(anonimo.channel(`zen:code:${codigo}`, { config: { private: true } }))).toBe('CHANNEL_ERROR')
  // Por el canal público del mismo nombre se puede entrar, pero ahí no hay nadie ni se oye nada.
  // (Con otro cliente: supabase-js devuelve el mismo canal si el nombre se repite.)
  const otroAnonimo = cliente()
  const publico = otroAnonimo.channel(`zen:code:${codigo}`)
  let oido = 0
  publico.on('broadcast', { event: 'zen' }, () => void oido++)
  await entrar(publico)
  await decir(ana, 'esto no sale de aquí')
  await expect(chat(borja).getByText('esto no sale de aquí')).toBeVisible()
  expect(oido).toBe(0)
  expect(Object.keys(publico.presenceState())).toHaveLength(0)
  await anonimo.removeAllChannels()
  await otroAnonimo.removeAllChannels()

  const contexto = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const page = await contexto.newPage()
  await page.goto('/zen/room?preset=classic&mode=public')
  await expect(page.getByText('Inicia sesión para entrar en una sala compartida')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTitle('Estás estudiando en solitario')).toBeVisible()
  await foto(page, 'zen-2-sin-sesion')
  await contexto.close()
})

test('bloquear deja de enseñar a esa persona, y se puede deshacer', async () => {
  await chat(ana).getByTitle('Quién está dentro').click()
  await chat(ana).getByRole('button', { name: `Bloquear a ${NOMBRE_OTRA}` }).click()
  await expect(ana.getByText('1 en la sala')).toBeVisible()
  await expect(chat(ana).getByText('buenas')).toHaveCount(0)
  await decir(borja, 'me oyes?')
  await expect(chat(borja).getByText('me oyes?')).toBeVisible()
  await expect(ana.getByText('me oyes?')).toHaveCount(0)
  await foto(ana, 'zen-3-bloqueado')
  await chat(ana).getByRole('button', { name: 'Deshacer' }).click()
  await expect(ana.getByText('2 en la sala')).toBeVisible()
})

test('denunciar envía sus mensajes y deja de enseñarla, también al volver', async () => {
  await decir(borja, 'mensaje feo de prueba')
  await expect(chat(ana).getByText('mensaje feo de prueba')).toBeVisible()
  await chat(ana).getByRole('button', { name: `Denunciar a ${NOMBRE_OTRA}` }).first().click()
  const dialogo = ana.getByRole('dialog', { name: `Denunciar a ${NOMBRE_OTRA}` })
  await dialogo.getByRole('button', { name: 'Insultos o acoso' }).click()
  await dialogo.getByLabel('Cuéntanos más').fill('Es una prueba automática')
  await foto(ana, 'zen-4-denunciar')
  await dialogo.getByRole('button', { name: 'Denunciar', exact: true }).click()
  await expect(ana.getByText('Denuncia enviada')).toBeVisible()
  await ana.getByRole('button', { name: 'Seguir estudiando' }).click()
  await expect(ana.getByText('1 en la sala')).toBeVisible()

  await ana.reload()
  await expect(ana.getByText('1 en la sala')).toBeVisible({ timeout: 30_000 })
  await decir(borja, 'sigo aquí')
  await expect(chat(borja).getByText('sigo aquí')).toBeVisible()
  await expect(ana.getByText('1 en la sala')).toBeVisible()
})
