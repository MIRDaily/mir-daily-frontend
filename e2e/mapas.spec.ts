/**
 * Mapas robustos (tanda 6): nada se queda sin guardar, dos pestañas no se pisan, la lista no baja los
 * documentos y la base de datos no deja pasar del tope de mapas, aunque se escriba desde el navegador.
 */
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'

const lienzo = (p: Page) => p.getByRole('application')
const nodos = (p: Page) => lienzo(p).getByRole('group')
const guardado = (p: Page): Locator => p.getByText('Guardado', { exact: true })
const anadir = (p: Page) => p.getByRole('button', { name: 'Añadir', exact: true }).click()

/** Pregunta a la base de datos con la sesión de la prueba, como hace el navegador. */
async function tabla<T>(token: string, consulta: string, opciones: { metodo?: string; cuerpo?: unknown } = {}): Promise<{ status: number; datos: T }> {
  const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/mind_maps?${consulta}`, {
    method: opciones.metodo ?? 'GET',
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: opciones.cuerpo ? JSON.stringify(opciones.cuerpo) : undefined,
  })
  return { status: r.status, datos: (await r.json().catch(() => null)) as T }
}
const nodosEnLaBase = async (token: string, id: string) =>
  (await tabla<{ doc: { nodes: unknown[] } }[]>(token, `select=doc&id=eq.${id}`)).datos[0].doc.nodes.length

async function nuevoMapa(page: Page): Promise<string> {
  await page.goto('/mapas')
  await page.getByRole('button', { name: /Nuevo mapa/ }).click()
  await expect(page).toHaveURL(/\/mapas\/[0-9a-f-]{36}/)
  await expect(nodos(page)).toHaveCount(1)
  return page.url().match(/[0-9a-f-]{36}/)![0]
}

// El fallo que se vio una vez en producción contando nodos: con la red lenta, lo que se añadía durante un
// guardado no se guardaba nunca, y la barra decía «Guardado».
test('mapa: lo que se edita durante un guardado lento también se guarda', async ({ page, token }) => {
  const id = await nuevoMapa(page)
  await page.route(/\/rest\/v1\/mind_maps/, async (ruta) => {
    if (ruta.request().method() === 'PATCH') await new Promise((r) => setTimeout(r, 2500))
    await ruta.continue()
  })
  await page.getByRole('textbox', { name: 'Título del mapa' }).fill('e2e guardado lento')
  await expect(page.getByText('Guardando…')).toBeVisible()
  await anadir(page)
  await expect(nodos(page)).toHaveCount(2)
  await expect(guardado(page)).toBeVisible({ timeout: 20_000 })
  expect(await nodosEnLaBase(token, id)).toBe(2)
})

test('mapa en dos pestañas: se pone al día sola, y si las dos cambian a la vez avisa y no pierde nada', async ({ page, context, token }) => {
  const id = await nuevoMapa(page)
  await page.getByRole('textbox', { name: 'Título del mapa' }).fill('e2e dos pestañas')
  await expect(guardado(page)).toBeVisible()
  const otra = await context.newPage()
  await otra.goto(`/mapas/${id}`)
  await expect(nodos(otra)).toHaveCount(1)

  // 1. Se cambia en una; la otra, sin nada por guardar, enseña lo último y lo dice.
  await anadir(page)
  await expect(guardado(page)).toBeVisible()
  await otra.bringToFront()
  await expect(nodos(otra)).toHaveCount(2)
  await expect(otra.getByText('Ya ves lo último', { exact: false })).toBeVisible()

  // 2. Las dos a la vez: una guarda y la otra avisa en vez de pisarla.
  await otra.waitForTimeout(1500)
  await Promise.all([anadir(page), anadir(otra)])
  const aviso = (p: Page) => p.getByRole('alertdialog', { name: 'Este mapa ha cambiado en otro sitio' })
  await expect.poll(async () => (await aviso(page).count()) + (await aviso(otra).count())).toBe(1)
  const perdedora = (await aviso(page).isVisible()) ? page : otra
  await expect(aviso(perdedora)).toBeVisible()
  expect(await nodosEnLaBase(token, id)).toBe(3)

  // 3. Lo de la pestaña que avisa va a una copia; el original se queda como lo dejó la otra.
  await perdedora.getByRole('button', { name: /Guardar lo mío en una copia/ }).click()
  await expect(perdedora).not.toHaveURL(new RegExp(id))
  await expect(nodos(perdedora)).toHaveCount(3)
  const { datos } = await tabla<{ title: string }[]>(token, 'select=title&deleted_at=is.null&title=like.e2e dos pesta*&order=title')
  expect(datos.map((m) => m.title)).toEqual(['e2e dos pestañas', 'e2e dos pestañas (copia con tus cambios)'])
  expect(await nodosEnLaBase(token, id)).toBe(3)
})

test('la lista no baja los documentos, y busca dentro de los mapas', async ({ page, token }) => {
  const doc = { version: 2, nodes: [{ id: 'r', type: 'mindmap', position: { x: 0, y: 0 }, data: { label: 'Hiponatremia <b>SIADH</b>', style: {} } }], edges: [] }
  await tabla(token, 'select=id', { metodo: 'POST', cuerpo: [{ title: 'e2e con agujas', doc }, { title: 'e2e sin nada', doc: { version: 2, nodes: [], edges: [] } }] })
  const pedidas: string[] = []
  page.on('request', (r) => { if (r.url().includes('/rest/v1/mind_maps')) pedidas.push(new URL(r.url()).searchParams.get('select') ?? '') })
  await page.goto('/mapas')
  await expect(page.getByRole('heading', { name: 'e2e con agujas' })).toBeVisible()
  expect(pedidas.length).toBeGreaterThan(0)
  expect(pedidas.filter((s) => /\bdoc\b|search_text/.test(s))).toEqual([])

  await page.getByRole('searchbox', { name: 'Buscar mapas' }).fill('siadh')
  await expect(page.getByRole('heading', { name: 'e2e sin nada' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'e2e con agujas' })).toBeVisible()
  expect(pedidas.filter((s) => /\bdoc\b/.test(s))).toEqual([])
})

test.describe('tope', () => {
  // Deja sitio: con la cuenta llena, ninguna otra prueba podría crear mapas.
  test.afterEach(async ({ token }) => {
    await tabla(token, 'title=like.e2e relleno*', { metodo: 'DELETE' })
  })

  test('el tope de 300 mapas: lo dice la web y lo impone la base de datos', async ({ page, token }) => {
    const { datos } = await tabla<{ id: string }[]>(token, 'select=id&deleted_at=is.null')
    const vacio = { version: 2, nodes: [], edges: [] }
    const relleno = Array.from({ length: 300 - datos.length }, (_, i) => ({ title: `e2e relleno ${i}`, doc: vacio }))
    expect((await tabla(token, 'select=id', { metodo: 'POST', cuerpo: relleno })).status).toBe(201)
    // Saltándose la web.
    const directo = await tabla<{ message: string; details: string }>(token, 'select=id', { metodo: 'POST', cuerpo: { title: 'e2e de más', doc: vacio } })
    expect(directo.status).toBe(400)
    expect(directo.datos.details).toBe('mapas_tope')
    // Y con la web.
    await page.goto('/mapas')
    await page.getByRole('button', { name: /Nuevo mapa/ }).click()
    await expect(page.getByText('Has llegado al máximo de 300 mapas', { exact: false })).toBeVisible()
    await expect(page).toHaveURL(/\/mapas$/)
  })
})
