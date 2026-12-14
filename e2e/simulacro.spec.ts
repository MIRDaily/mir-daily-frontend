/**
 * El simulacro no se pierde (tanda 3): recargar a mitad, seguirlo en otro dispositivo, quedarse sin red al
 * terminar y descartarlo. Y el modo examen (tanda 10): su cuenta atrás y qué pasa al llegar a cero. Con la cuenta test-e2e-web; global-teardown borra lo que deja.
 */
import path from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { api, limpiar } from './entorno'

type Tirada = { sessionId: string; questions: { id: number }[] }
type Activo = { active: { sessionId: string; answered: number; total: number } | null }

/** Empieza uno por la API (lo que se prueba aquí no es el creador; eso está en studio.spec.ts). */
const empezar = (token: string, count: number, mode: 'immediate' | 'deferred' = 'deferred') =>
  api<Tirada>(token, 'POST', '/api/simulacro/start', { mode, subjectIds: [2, 3, 4, 5, 6, 7, 8], topicIds: [], count, replace: true })

const activo = async (token: string) => (await api<Activo>(token, 'GET', '/api/simulacro/active')).active

// Recoge lo suyo: studio.spec.ts espera el historial vacío y ningún simulacro a medias.
test.afterAll(() => {
  limpiar()
})

const aviso = (page: Page) => page.getByRole('region', { name: 'Simulacro a medias' })
const contador = (page: Page, i: number, total: number) => page.getByText(`${i} / ${total}`, { exact: true })
const opcion = (page: Page, letra: string) => page.getByRole('button', { name: new RegExp(`^${letra}\\)`) })
const siguiente = (page: Page) => page.getByRole('button', { name: /^Siguiente/ })

async function irA(page: Page, n: number) {
  await page.getByRole('button', { name: /^grid_view Mapa/ }).hover()
  await page.getByRole('button', { name: `Ir a la pregunta ${n}`, exact: true }).click()
  // Fuera de la barra, para que el mapa se cierre y no tape la pregunta.
  await page.mouse.move(5, 600)
}

async function continuar(page: Page) {
  await page.goto('/studio/simulacro')
  await aviso(page).getByRole('button', { name: 'Continuar' }).click()
}

/** La opción elegida de la pregunta en pantalla: lleva la sombra dura. */
const elegida = (page: Page, letra: string) => expect(opcion(page, letra)).toHaveCSS('box-shadow', /44, 62, 80/)

test('recargar a mitad de 200 preguntas: sigue en la misma, con todo', async ({ page, token }) => {
  await empezar(token, 200)
  await continuar(page)
  await expect(contador(page, 1, 200)).toBeVisible()
  await opcion(page, 'B').click()
  await siguiente(page).click()
  await page.getByRole('button', { name: /Dejar en blanco/ }).click()
  await irA(page, 101)
  await expect(contador(page, 101, 200)).toBeVisible()
  await opcion(page, 'C').click()
  await page.getByRole('button', { name: 'Marcar para revisar' }).click()

  // Sin esperar a ningún lote: lo último está solo en el dispositivo. Y sin aviso del navegador.
  let pregunto = false
  page.on('dialog', (d) => { pregunto = true; void d.accept() })
  await page.reload()
  expect(pregunto).toBe(false)
  await expect(aviso(page)).toContainText('3 de 200 respondidas')
  await aviso(page).getByRole('button', { name: 'Continuar' }).click()
  await expect(contador(page, 101, 200)).toBeVisible()
  await elegida(page, 'C')
  await expect(page.getByRole('button', { name: 'Quitar marca de revisar' })).toBeVisible()
  await irA(page, 1)
  await elegida(page, 'B')
  await irA(page, 2)
  await expect(page.getByRole('button', { name: /Pregunta en blanco/ })).toBeVisible()
})

test('otro dispositivo lo continúa y el primero se entera', async ({ page, token, browser }) => {
  const t = await empezar(token, 60)
  await continuar(page)
  for (let i = 1; i <= 5; i++) {
    await opcion(page, 'A').click()
    await siguiente(page).click()
  }
  await expect(contador(page, 6, 60)).toBeVisible()
  await expect.poll(async () => (await activo(token))?.answered, { message: 'a las 5 respuestas viaja el lote' }).toBe(5)

  // El otro dispositivo: la misma cuenta, sin nada apuntado. Entra por Studio.
  const otro = await browser.newContext({ storageState: path.join(__dirname, '.auth', 'web.json') })
  const movil = await otro.newPage()
  await movil.addLocatorHandler(movil.getByRole('dialog').getByRole('button', { name: 'Saltar', exact: true }), (b) => b.click())
  await movil.goto('/studio')
  await expect(aviso(movil)).toContainText('5 de 60 respondidas')
  await aviso(movil).getByRole('button', { name: 'Continuar' }).click()
  await expect(movil.getByText(/\d+ \/ 60/)).toBeVisible()
  await irA(movil, 3)
  await elegida(movil, 'A')
  await irA(movil, 7)
  await opcion(movil, 'D').click()
  await movil.evaluate(() => window.dispatchEvent(new Event('online'))) // manda el lote ya
  await expect.poll(async () => (await activo(token))?.answered).toBe(6)

  // El primero sigue respondiendo sin saberlo: al guardar, se entera.
  await opcion(page, 'B').click()
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  const enOtroSitio = page.getByRole('dialog', { name: 'Has seguido este simulacro en otro sitio' })
  await expect(enOtroSitio).toBeVisible()
  await enOtroSitio.getByRole('button', { name: 'Seguir aquí' }).click()
  await expect(enOtroSitio).toBeHidden()
  // Con lo que se respondió en el otro, y sin perder lo que solo estaba aquí.
  await irA(page, 7)
  await elegida(page, 'D')
  await irA(page, 6)
  await elegida(page, 'B')
  expect((await activo(token))?.sessionId).toBe(t.sessionId)
  await otro.close()
})

test('sin red al terminar: nada sale como fallo y se guarda al volver', async ({ page, token, context }) => {
  const t = await empezar(token, 50)
  await continuar(page)
  for (let i = 1; i <= 3; i++) {
    await opcion(page, 'A').click()
    await siguiente(page).click()
  }
  await context.setOffline(true)
  await opcion(page, 'B').click()
  await page.getByRole('button', { name: /^grid_view Mapa/ }).hover()
  await page.getByRole('button', { name: /Finalizar simulacro/ }).click()
  await page.getByRole('button', { name: /Finalizar igualmente/ }).click()

  await expect(page.getByRole('heading', { name: 'Corrección pendiente' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Fallos/ })).toHaveText('Fallos0')
  await expect(page.getByRole('button', { name: /^Pendientes/ })).toHaveText('Pendientes50')
  await page.getByRole('button', { name: 'Pregunta 4', exact: true }).click()
  await expect(page.getByText('La verás, con la respuesta correcta, cuando se corrija.')).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click()

  await context.setOffline(false)
  await expect(page.getByRole('heading', { name: 'Corrección pendiente' })).toBeHidden()
  await expect(page.getByRole('button', { name: /^Pendientes/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: /^\d+ \/ \d+$/ })).toBeVisible()
  const { sessions } = await api<{ sessions: { id: string }[] }>(token, 'GET', '/api/simulacro/history')
  expect(sessions.map((s) => s.id)).toContain(t.sessionId)
  expect(await activo(token)).toBeNull()
})

test('sin red al terminar y cierras: al volver a entrar se corrige solo', async ({ page, token, context }) => {
  await empezar(token, 8)
  await continuar(page)
  await opcion(page, 'A').click()
  await context.setOffline(true)
  await page.getByRole('button', { name: /^grid_view Mapa/ }).hover()
  await page.getByRole('button', { name: /Finalizar simulacro/ }).click()
  await page.getByRole('button', { name: /Finalizar igualmente/ }).click()
  await expect(page.getByRole('heading', { name: 'Corrección pendiente' })).toBeVisible()
  await page.close()

  await context.setOffline(false)
  const nueva = await context.newPage()
  await nueva.goto('/studio/simulacro')
  await expect(nueva.getByText('Simulacro completado')).toBeVisible()
  await expect(nueva.getByRole('heading', { name: /^\d+ \/ \d+$/ })).toBeVisible()
  expect(await activo(token)).toBeNull()
})

test('finalizar con la página bajada: los resultados salen desde arriba', async ({ page, token }) => {
  await page.setViewportSize({ width: 1366, height: 480 })
  await empezar(token, 2)
  await continuar(page)
  await opcion(page, 'A').click()
  await siguiente(page).click()
  await opcion(page, 'A').click()
  const finalizar = page.getByRole('button', { name: /^Finalizar/ })
  await finalizar.scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => window.scrollY), 'la prueba necesita la página bajada').toBeGreaterThan(0)
  await finalizar.click()
  await expect(page.getByText('Simulacro completado')).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('con uno a medias: salir lo guarda, empezar otro pregunta y descartar lo quita', async ({ page, token }) => {
  await empezar(token, 10, 'immediate')
  await continuar(page)
  await opcion(page, 'A').click()
  await page.getByRole('button', { name: /^Comprobar/ }).click()
  await expect(page.getByText('Explicación')).toBeVisible()

  // Salir: avisa de que se guarda y el creador lo recuerda.
  await page.getByRole('button', { name: 'Salir del simulacro' }).click()
  const salir = page.getByRole('dialog', { name: 'Salir del simulacro' })
  await expect(salir).toContainText('Tienes 7 días para continuarlo')
  await salir.getByRole('button', { name: 'Salir', exact: true }).click()
  await expect(aviso(page)).toContainText('1 de 10 respondidas')

  // Empezar otro: no lo pisa sin preguntar. Al continuar, la ya corregida sigue corregida.
  await page.getByRole('button', { name: 'ZZZ · Pruebas (no estudiar)' }).click()
  await page.getByRole('button', { name: /Generar simulacro/ }).click()
  const choque = page.getByRole('dialog', { name: 'Tienes un simulacro a medias' })
  await expect(choque).toContainText('Llevas 1 de 10')
  await choque.getByRole('button', { name: 'Continuar el que tengo' }).click()
  await expect(contador(page, 1, 10)).toBeVisible()
  await expect(page.getByText('Explicación')).toBeVisible()

  // Descartarlo desde el aviso, con su confirmación.
  await page.reload()
  await aviso(page).getByRole('button', { name: 'Descartar' }).click()
  await aviso(page).getByRole('button', { name: 'Sí, descartar' }).click()
  await expect(aviso(page)).toHaveCount(0)
  expect(await activo(token)).toBeNull()
})

/** Los segundos que marca la cuenta atrás. */
async function quedan(page: Page): Promise<number> {
  const texto = await page.getByRole('timer').getAttribute('aria-label')
  const [h, m, s] = /Tiempo restante (\d+):(\d\d):(\d\d)/.exec(texto ?? '')!.slice(1).map(Number)
  return h * 3600 + m * 60 + s
}

test('modo examen: cuenta atrás que no se para al salir ni al recargar', async ({ page, token }) => {
  await page.goto('/studio/simulacro')
  await page.getByRole('button', { name: /Empezar examen$/ }).click()
  const aviso210 = page.getByRole('dialog', { name: '¿Empezar el examen?' })
  await expect(aviso210).toContainText(/Tienes hasta las \d\d:\d\d/)
  await aviso210.getByRole('button', { name: 'Empezar ya' }).click()
  await expect(contador(page, 1, 210)).toBeVisible({ timeout: 20_000 })
  const alEmpezar = await quedan(page)
  expect(alEmpezar).toBeGreaterThan(16_100)
  await opcion(page, 'A').click()
  // Sin corrección sobre la marcha: el botón avanza, no comprueba.
  await expect(page.getByRole('button', { name: /^Comprobar/ })).toHaveCount(0)
  await siguiente(page).click()

  await page.getByRole('button', { name: 'Salir del simulacro' }).click()
  const salir = page.getByRole('dialog', { name: 'Salir del examen' })
  await expect(salir).toContainText('El reloj no se para: quedan 4 h')
  await salir.getByRole('button', { name: 'Salir', exact: true }).click()
  const enMarcha = page.getByRole('region', { name: 'Examen en marcha' })
  await expect(enMarcha).toContainText('1 de 210 respondidas')
  await page.reload()
  await page.waitForTimeout(3000)
  await enMarcha.getByRole('button', { name: 'Continuar' }).click()
  await expect(contador(page, 2, 210)).toBeVisible()
  expect(await quedan(page)).toBeLessThan(alEmpezar - 3)

  await page.getByRole('button', { name: /^grid_view Mapa/ }).hover()
  await page.getByRole('button', { name: /Finalizar examen/ }).click()
  await page.getByRole('button', { name: /Finalizar igualmente/ }).click()
  await expect(page.getByText('Examen completado')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Netas y nota' })).toContainText('/ 10')
  expect(await activo(token)).toBeNull()
  await page.goto('/studio/simulacro/historial')
  await page.getByRole('button', { name: 'Exámenes' }).click()
  await expect(page.getByRole('button', { name: /\d+ preguntas · \d+% de aciertos/ })).toHaveCount(1)
})

test('modo examen: al llegar a cero se termina solo, con lo contestado', async ({ page, token }) => {
  await api(token, 'POST', '/api/simulacro/start', { exam: true, replace: true })
  // El servidor dice que quedan 6 segundos: lo demás (terminar y corregir) va de verdad.
  await page.route('**/api/simulacro/resume', async (ruta) => {
    const r = await ruta.fetch()
    await ruta.fulfill({ response: r, json: { ...(await r.json()), remainingSeconds: 6 } })
  })
  await page.route('**/api/simulacro/answers', async (ruta) => {
    const r = await ruta.fetch()
    await ruta.fulfill({ response: r, json: { ...(await r.json()), remainingSeconds: undefined } })
  })
  await page.goto('/studio/simulacro')
  await page.getByRole('region', { name: 'Examen en marcha' }).getByRole('button', { name: 'Continuar' }).click()
  await opcion(page, 'A').click()
  await expect(page.getByText('Examen completado')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: /^En blanco\d/ })).toBeVisible()
  expect(await activo(token)).toBeNull()
})

test('a tu medida: empieza con su tirada y también se puede continuar', async ({ page, token }) => {
  // Hacen falta fallos de los que tirar: un simulacro grande entero en blanco.
  const t = await api<Tirada>(token, 'POST', '/api/simulacro/start', { mode: 'deferred', subjectIds: [2], topicIds: [], count: 150, replace: true })
  await api(token, 'POST', '/api/simulacro/finish', { sessionId: t.sessionId, turn: 1 })

  await page.goto('/studio')
  await page.getByRole('button', { name: /^Simulacro a tu medida:/ }).click()
  const popup = page.getByRole('dialog', { name: 'Simulacro a tu medida' })
  await popup.getByRole('button', { name: /Empezar$/ }).click()
  await expect(contador(page, 1, 30)).toBeVisible({ timeout: 20_000 })
  await opcion(page, 'C').click()
  await page.reload()
  await expect(aviso(page)).toContainText('1 de 30 respondidas')
  await aviso(page).getByRole('button', { name: 'Continuar' }).click()
  await expect(contador(page, 1, 30)).toBeVisible()
  await elegida(page, 'C')
})
