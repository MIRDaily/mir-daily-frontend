/**
 * Flashcards, etapa D: lo borrado se puede recuperar de verdad, y el aviso de Studio dice lo que luego sale.
 * Los datos se preparan por la API; lo que se prueba es borrar, deshacer, la papelera y el aviso.
 */
import { test, expect } from './fixtures'
import { api } from './entorno'

type Alta = { deck: { id: string } }

async function grupo(token: string, name: string, anversos: string[]) {
  const { deck } = await api<Alta>(token, 'POST', '/api/studio/flashcard-decks', { name })
  const items: Record<string, number> = {}
  for (let i = 0; i < anversos.length; i += 250) {
    const { cards } = await api<{ cards: { front: string; itemId: number }[] }>(token, 'POST', `/api/studio/flashcard-decks/${deck.id}/cards/bulk`, {
      cards: anversos.slice(i, i + 250).map((front) => ({ front, back: `Reverso de ${front}` })),
    })
    for (const c of cards) items[c.front] = c.itemId
  }
  return { id: deck.id, items }
}
const serie = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p} ${i + 1}`)
const aviso = (page: import('@playwright/test').Page) => page.locator('[data-aviso-papelera]')

test('borrar una tarjeta y deshacer', async ({ page, token }) => {
  const g = await grupo(token, 'e2e deshacer', ['Tarjeta uno', 'Tarjeta dos', 'Tarjeta tres'])

  // Desde la lista del grupo.
  await page.goto(`/flashcards/${g.id}`)
  await expect(page.getByText('Tarjeta dos', { exact: true })).toBeVisible()
  const fila = page.getByRole('listitem').filter({ hasText: 'Reverso de Tarjeta dos' })
  await fila.getByRole('button', { name: 'Acciones de la tarjeta' }).click()
  await page.getByRole('menuitem', { name: 'Eliminar' }).click()
  await expect(page.getByText('Tarjeta dos', { exact: true })).toHaveCount(0)
  await aviso(page).getByRole('button', { name: 'Deshacer' }).click()
  await expect(aviso(page)).toContainText('Tarjeta recuperada')
  await expect(page.getByText('Tarjeta dos', { exact: true })).toBeVisible()

  // Una selección, desde la rejilla de la asignatura.
  await page.goto(`/flashcards?asignatura=${g.id}`)
  await page.getByRole('button', { name: 'Seleccionar' }).click()
  await page.getByRole('button', { name: 'Todo', exact: true }).click()
  await page.getByRole('button', { name: 'Eliminar' }).click()
  await expect(page.getByText('No hay tarjetas aquí todavía.')).toBeVisible()
  await aviso(page).getByRole('button', { name: 'Deshacer' }).click()
  await expect(aviso(page)).toContainText('3 tarjetas recuperadas')
  await expect(page.getByRole('button', { name: /Tarjeta tres/ })).toBeVisible()
})

test('borrar mientras se estudia y deshacer: la tarjeta vuelve a salir en la sesión', async ({ page, token }) => {
  const g = await grupo(token, 'e2e estudiando', ['Primera', 'Segunda'])
  await page.goto(`/flashcards/${g.id}?hoy=1`)
  const carta = page.getByRole('button', { name: /^(Mostrar|Ocultar) respuesta$/ }).first()
  await expect(carta).toContainText(/Primera|Segunda/)
  const borrada = (await carta.textContent())!.includes('Primera') ? 'Primera' : 'Segunda'
  const otra = borrada === 'Primera' ? 'Segunda' : 'Primera'

  await page.getByRole('button', { name: 'Borrar' }).click()
  await expect(carta).toContainText(otra)
  await aviso(page).getByRole('button', { name: 'Deshacer' }).click()
  await expect(aviso(page)).toContainText('Tarjeta recuperada')
  await expect(carta).toContainText(otra)

  for (const toca of [otra, borrada]) {
    await expect(carta).toContainText(toca)
    await page.getByRole('button', { name: 'Mostrar respuesta' }).last().click()
    await page.getByRole('button', { name: /^Me la sabía/ }).click()
  }
  await expect(page.getByText('¡Lo de hoy, hecho!')).toBeVisible()
})

test('borrar y recuperar desde la papelera: una tarjeta y una asignatura', async ({ page, token }) => {
  const g = await grupo(token, 'e2e papelera', ['Sale de la papelera', 'Se queda'])
  await api(token, 'DELETE', `/api/studio/flashcard-decks/${g.id}/cards/${g.items['Sale de la papelera']}`)

  await page.goto('/flashcards')
  await page.getByRole('button', { name: /Papelera/ }).click()
  await expect(page).toHaveURL(/\/flashcards\/papelera$/)
  const seccion = page.getByRole('region', { name: 'Tarjetas borradas de e2e papelera' })
  await expect(seccion).toContainText('Sale de la papelera')
  await expect(seccion).toContainText(/Expira en (23h \d+m|24h 0m)/)
  await page.getByRole('button', { name: 'Recuperar «Sale de la papelera»' }).click()
  await expect(aviso(page)).toContainText('Tarjeta recuperada en «e2e papelera»')
  await expect(page.getByText('La papelera está vacía')).toBeVisible()

  // La asignatura entera: se borra desde la lista, se deja pasar el aviso y se recupera desde la papelera.
  await page.goto('/flashcards')
  await page.getByRole('button', { name: 'Acciones de e2e papelera' }).click()
  await page.getByRole('menuitem', { name: 'Eliminar' }).click()
  await expect(aviso(page)).toContainText('«e2e papelera» enviada a la papelera (24 h)')
  await page.goto('/flashcards/papelera')
  const borradas = page.getByRole('region', { name: 'Asignaturas borradas' })
  await expect(borradas).toContainText('Vuelve con 2 tarjetas')
  await borradas.getByRole('button', { name: 'Recuperar' }).click()
  await expect(aviso(page)).toContainText('«e2e papelera» recuperada')
  await page.goto(`/flashcards/${g.id}`)
  await expect(page.getByText('Sale de la papelera', { exact: true })).toBeVisible()
  await expect(page.getByText('Se queda', { exact: true })).toBeVisible()
})

test('recuperar con el grupo lleno: avisa y no la recupera', async ({ page, token }) => {
  const g = await grupo(token, 'e2e lleno', serie('Llena', 500))
  await api(token, 'DELETE', `/api/studio/flashcard-decks/${g.id}/cards/${g.items['Llena 1']}`)
  await api(token, 'POST', `/api/studio/flashcard-decks/${g.id}/cards`, { front: 'La que ocupa su sitio', back: 'R' })

  await page.goto('/flashcards/papelera')
  const recuperar = page.getByRole('button', { name: 'Recuperar «Llena 1»' })
  await recuperar.click()
  await expect(aviso(page)).toContainText('«e2e lleno» está lleno (500 tarjetas)')
  await expect(recuperar).toBeVisible()
})

test('el aviso de Studio dice cuántas tocan y abre «Lo de hoy» con ellas', async ({ page, token }) => {
  // Un grupo aparte con algo que hacer. Los de las pruebas anteriores también cuentan: se mira su fila.
  const g = await grupo(token, 'e2e aviso', serie('Hoy', 3))
  const hoy = await api<{ total: number; grupos: { id: string; total: number }[] }>(token, 'GET', '/api/studio/flashcards/hoy')
  expect(hoy.grupos.find((x) => x.id === g.id)?.total).toBe(3)
  for (const d of hoy.grupos) if (d.id !== g.id) await api(token, 'POST', `/api/studio/decks/${d.id}/delete`)

  await page.goto('/studio')
  const tarjeta = page.getByRole('region', { name: 'Flashcards de hoy' })
  await expect(tarjeta).toContainText('Hoy te tocan 3 flashcards')
  await tarjeta.getByRole('link', { name: /e2e aviso/ }).click()

  // Empieza solo, sin pasar por los ajustes, y salen justo esas tres.
  await expect(page.getByText('Lo de hoy', { exact: true })).toBeVisible()
  for (let i = 1; i <= 3; i++) {
    await page.getByRole('button', { name: 'Mostrar respuesta' }).last().click()
    const repaso = page.waitForResponse((r) => r.url().endsWith('/answer') && r.request().method() === 'POST')
    await page.getByRole('button', { name: /^Me la sabía/ }).click()
    expect((await repaso).status()).toBe(200)
    await expect(page.getByText(i < 3 ? `${i} repasadas` : '¡Lo de hoy, hecho!')).toBeVisible()
  }
  await page.goto('/studio')
  await expect(page.getByRole('heading', { name: 'Studio', level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Flashcards de hoy' })).toHaveCount(0)
})
