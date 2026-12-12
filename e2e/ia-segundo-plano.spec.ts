/**
 * IA en segundo plano, de punta a punta y CON LA IA DE VERDAD (gasta unos céntimos): cerrar la pestaña a
 * mitad no pierde nada, se puede seguir desde otro dispositivo, cancelar devuelve y un corte de red no es un
 * fallo. Por eso no corre con los demás: hay que pedirlo.
 *
 *   E2E_IA=1 npx playwright test -c e2e ia-segundo-plano
 *
 * La cuenta de prueba recibe un plan mensual para esto; la limpieza final lo borra con todo lo demás.
 * Necesita DATABASE_URL (la del .env del backend) para dar ese plan.
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { api, BACKEND_DIR } from './entorno'

const DOC = path.join(__dirname, 'fixtures', 'vasculitis.docx')
const CAPTURAS = process.env.E2E_CAPTURAS
const foto = async (page: Page, nombre: string) => {
  if (CAPTURAS) await page.screenshot({ path: path.join(CAPTURAS, `${nombre}.png`) })
}
type Lista = { trabajos: { id: string; tipo: string; estado: string; resultado: { mapas?: { id: string }[] } | null }[]; borradores: { id: string; tipo: string; titulo: string; elementos: number }[] }
const lista = (token: string) => api<Lista>(token, 'GET', '/api/ia/trabajos')
const saldo = async (token: string) => (await api<{ total: number }>(token, 'GET', '/api/ia/saldo')).total

const darPlan = () =>
  execFileSync(process.execPath, ['-e', `
    require('dotenv').config({ quiet: true });
    const { Client } = require('pg');
    (async () => {
      const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
      await c.connect();
      await c.query("select public.ia_asignar_plan(id, 'mensual') from auth.users where email = 'test-e2e-web@mirdaily.test'");
      await c.end();
    })().catch((e) => { console.error(e.message); process.exit(1) })`], { cwd: BACKEND_DIR, stdio: 'inherit' })

/** Suelta el documento en «Crear con IA» de una lista y deja el diálogo en los ajustes. */
async function abrirCrear(page: Page, ruta: string) {
  await page.goto(ruta)
  await page.getByRole('button', { name: 'Crear con IA' }).first().click()
  const dialogo = page.getByRole('dialog').filter({ has: page.locator('input[type=file]') })
  await dialogo.locator('input[type=file]').first().setInputFiles(DOC)
  return page.getByRole('dialog').last()
}

test.describe.configure({ mode: 'serial' })
test.skip(!process.env.E2E_IA, 'gasta IA de verdad: E2E_IA=1 para correrlo')
test.setTimeout(240_000)

test.beforeAll(() => darPlan())

test('mapa: cerrar la pestaña a mitad; en Studio sale en marcha y luego listo, en su carpeta', async ({ page, context, token }) => {
  const d = await abrirCrear(page, '/mapas')
  await d.getByRole('button', { name: 'Generar mapa' }).click()
  await expect(d.getByText('Puedes cerrar esta ventana')).toBeVisible()
  await expect(d.getByRole('button', { name: 'Cancelar' })).toBeVisible()
  await foto(page, '1-mapa-generando')
  await page.close()

  const otra = await context.newPage()
  await otra.goto('/studio')
  await expect(otra.getByText(/Creando el mapa de/)).toBeVisible()
  await foto(otra, '2-studio-en-marcha')
  await expect(otra.getByText(/Tu mapa .* está listo/)).toBeVisible({ timeout: 120_000 })
  await foto(otra, '3-studio-mapa-listo')
  const mapa = (await lista(token)).trabajos.find((t) => t.tipo === 'mapa')!
  const avisos = await api<{ notifications?: { title: string; actionUrl?: string }[] }>(token, 'GET', '/api/notifications')
  expect(JSON.stringify(avisos)).toContain('Tu mapa está listo')
  await otra.getByRole('link', { name: 'Abrir', exact: true }).click()
  await otra.waitForURL(/\/mapas\/[0-9a-f-]{36}/)
  expect(otra.url()).toContain(mapa.resultado!.mapas![0].id)
  expect((await lista(token)).trabajos).toHaveLength(0)
})

test('flashcards: cerrar el diálogo, revisar, y seguir la revisión desde otro dispositivo', async ({ page, browser, token }) => {
  const d = await abrirCrear(page, '/flashcards')
  await d.getByRole('button', { name: 'Generar flashcards' }).click()
  await expect(d.getByText('Puedes cerrar esta ventana')).toBeVisible()
  await d.getByRole('button', { name: 'Cerrar' }).click()
  await expect(page.getByText(/Creando las flashcards de/)).toBeVisible()
  await foto(page, '4-flashcards-en-marcha')
  await expect(page.getByText(/tarjetas sin revisar/)).toBeVisible({ timeout: 120_000 })
  await foto(page, '5-flashcards-por-revisar')
  const b = (await lista(token)).borradores.find((x) => x.tipo === 'flashcards')!
  expect(b.elementos).toBeGreaterThan(3)

  await page.getByRole('button', { name: 'Revisar', exact: true }).click()
  const revision = page.getByRole('dialog').last()
  await expect(revision.getByText('Revisa las flashcards')).toBeVisible()
  await foto(page, '6-flashcards-revision')
  // Quitar una y cerrar enseguida: el cambio tiene que llegar a la cuenta.
  await revision.getByRole('checkbox').nth(1).click()
  await page.waitForTimeout(700)
  await revision.getByRole('button', { name: 'Cerrar' }).first().click()
  await expect.poll(async () => (await lista(token)).borradores[0]?.elementos, { timeout: 15_000 }).toBeLessThan(b.elementos)

  // Otro dispositivo: un navegador limpio, sin IndexedDB, por el enlace del aviso.
  const limpio = await browser.newContext({ storageState: path.join(__dirname, '.auth', 'web.json') })
  const movil = await limpio.newPage()
  await movil.goto(`/flashcards?borrador=${b.id}`)
  await expect(movil.getByRole('dialog').getByText('Revisa las flashcards')).toBeVisible()
  expect(movil.url()).not.toContain('borrador=')
  await foto(movil, '7-otro-dispositivo')
  await limpio.close()
})

test('resumen: perder la red a mitad no es un fallo; el resultado llega igual', async ({ page, context, token }) => {
  const d = await abrirCrear(page, '/resumenes')
  await d.locator('[data-resumen-derechos]').check()
  await d.getByRole('button', { name: 'Generar resumen' }).click()
  await expect(d.getByText('Puedes cerrar esta ventana')).toBeVisible()
  await context.setOffline(true)
  await page.waitForTimeout(4000)
  await expect(d.getByRole('alert')).toHaveCount(0)
  await context.setOffline(false)
  await expect(page.getByText(/Revisa /).first()).toBeVisible({ timeout: 120_000 })
  await foto(page, '8-resumen-tras-corte')
  const l = await lista(token)
  expect(l.borradores.filter((b) => b.tipo === 'resumenes')).toHaveLength(1)
  expect(l.trabajos.filter((t) => t.tipo === 'resumenes')).toHaveLength(0)
})

test('cancelar: devuelve los créditos y no guarda nada', async ({ page, token }) => {
  const antes = await saldo(token)
  const d = await abrirCrear(page, '/mapas')
  await d.getByRole('button', { name: 'Generar mapa' }).click()
  await d.getByRole('button', { name: 'Cancelar' }).click()
  await expect(d.getByText(/Cancelado/)).toBeVisible()
  await foto(page, '9-cancelado')
  await expect.poll(() => saldo(token)).toBe(antes)
  expect((await lista(token)).trabajos).toHaveLength(0)
})
