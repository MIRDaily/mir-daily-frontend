/**
 * Studio con «Hoy» y la Biblioteca ampliada (tanda 11): las pantallas en prueba que se encienden en Ajustes. Con la
 * cuenta test-e2e-web; global-teardown borra todo lo que deja.
 */
import { test, expect } from './fixtures'
import { api, PREGUNTAS_PRUEBA } from './entorno'

const REUMA = 3080
const marca = Date.now().toString(36)
type Arbol = { asignaturas: { id: number; nombre: string; temas: { id: number; nombre: string }[] }[] }

/** Un grupo de flashcards con sus tarjetas, en Reumatología › Vasculitis. */
async function grupoEnVasculitis(token: string, nombre: string, cards: { front: string; back: string }[]) {
  const { deck } = await api<{ deck: { id: string } }>(token, 'POST', '/api/studio/flashcard-decks', { name: nombre })
  await api(token, 'POST', `/api/studio/flashcard-decks/${deck.id}/cards/bulk`, { cards })
  const { asignaturas } = await api<Arbol>(token, 'GET', '/api/carpetas/arbol')
  const tema = asignaturas.find((a) => a.id === REUMA)!.temas.find((t) => t.nombre === 'Vasculitis')!.id
  await api(token, 'PATCH', '/api/carpetas', { tipo: 'flashcards', ids: [deck.id], subjectId: REUMA, topicId: tema })
  return { id: deck.id, tema }
}
const encender = (page: import('@playwright/test').Page, ...pantallas: ('studio' | 'biblioteca')[]) =>
  page.addInitScript((ps) => ps.forEach((p) => localStorage.setItem(`mirdaily.pantallaNueva.${p}`, 'true')), pantallas)

test('por defecto, las de siempre; se encienden y se apagan en Ajustes', async ({ page, token }) => {
  // La cuenta de prueba se salta la bienvenida, y así no se entra en Ajustes: aquí, como si la hubiera hecho.
  await page.addInitScript(() => localStorage.removeItem('onboarding.deferred'))
  const perfil = await api<Record<string, unknown>>(token, 'GET', '/api/profile')
  const hecho = 'profile' in perfil ? { ...perfil, profile: { ...(perfil.profile as object), onboarding_completed: true } } : { ...perfil, onboarding_completed: true }
  await page.route('**/api/profile', (r) => r.fulfill({ json: hecho, headers: { 'access-control-allow-origin': '*' } }))

  await page.goto('/studio')
  await expect(page.getByRole('heading', { name: 'Visión General del Estudio' })).toBeVisible()
  await page.goto('/library')
  await expect(page.getByRole('button', { name: /^Médicas/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Tu material/ })).toHaveCount(0)

  await page.goto('/configuracion')
  await page.getByRole('switch', { name: /Studio con «Hoy»/ }).click()
  await page.getByRole('switch', { name: /Biblioteca ampliada/ }).click()
  await page.getByRole('link', { name: 'Ver Studio' }).click()
  await expect(page.getByRole('heading', { name: 'Hoy', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Visión General del Estudio' })).toHaveCount(0)
  for (const t of ['Mapas mentales', 'Resúmenes activos', 'Biblioteca']) await expect(page.getByRole('heading', { name: t, level: 3 })).toBeVisible()
  await page.goto('/library')
  await expect(page.getByRole('button', { name: /^Tu material/ })).toBeVisible()

  await page.goto('/configuracion')
  await page.getByRole('switch', { name: /Studio con «Hoy»/ }).click()
  await page.goto('/studio')
  await expect(page.getByRole('heading', { name: 'Visión General del Estudio' })).toBeVisible()
})

test('«Hoy» dice lo que toca y lo empieza: flashcards y un mazo', async ({ page, token }) => {
  await encender(page, 'studio')
  const g = await grupoEnVasculitis(token, `e2e hoy ${marca}`, [{ front: '¿Vaso pequeño?', back: 'ANCA' }, { front: '¿Vaso grande?', back: 'Células gigantes' }])
  // Un mazo con una pregunta ya hecha y fallada: toca hoy. Las demás, sin hacer, no cuentan.
  const { deck } = await api<{ deck: { id: string } }>(token, 'POST', '/api/studio/decks', { name: `e2e mazo hoy ${marca}` })
  await api(token, 'POST', `/api/studio/decks/${deck.id}/items`, { questionIds: PREGUNTAS_PRUEBA })
  const hoy = await api<{ flashcards: { grupos: { id: string; hoy: number }[] }; mazos: { grupos: { id: string }[] } }>(token, 'GET', '/api/material/hoy')
  expect(hoy.flashcards.grupos.find((x) => x.id === g.id)?.hoy).toBe(2)
  expect(hoy.mazos.grupos.find((x) => x.id === deck.id), 'un mazo recién llenado no es una tarea de hoy').toBeUndefined()

  await page.goto('/studio')
  const panel = page.locator('[data-hoy="flashcards"]')
  await expect(panel.getByRole('link', { name: /^Empezar con/ })).toBeVisible()
  const suyo = page.locator(`[data-hoy="flashcards"] a[href="/flashcards/${g.id}?hoy=1"]`).first()
  await expect(suyo).toBeVisible()
  await suyo.click()
  await expect(page.getByText('Lo de hoy', { exact: true })).toBeVisible()
  await expect(page.getByText(/¿Vaso (pequeño|grande)\?/)).toBeVisible()

  // El enlace de un mazo con repasos abre los ajustes con Smart Review y ese número puesto.
  await page.goto(`/decks/${deck.id}?repasar=3`)
  await expect(page.getByRole('textbox', { name: 'Número de preguntas' })).toHaveValue('3')
  await expect(page.getByText('El motor decide qué repasar primero')).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/decks/${deck.id}$`))
})

test('Biblioteca: el tema, el buscador, la lista y la papelera común', async ({ page, token }) => {
  await encender(page, 'biblioteca')
  const nombre = `e2e púrpura ${marca}`
  const g = await grupoEnVasculitis(token, nombre, [{ front: '¿Qué vasculitis cursa con crioglobulinemia?', back: 'La crioglobulinémica' }])

  // El tema: su grupo, con lo que toca hoy.
  await page.goto(`/library/${REUMA}/${g.tema}`)
  const fila = page.getByRole('listitem').filter({ hasText: nombre })
  await expect(fila.getByRole('link', { name: /Repasar 1/ })).toHaveAttribute('href', `/flashcards/${g.id}?hoy=1`)

  // El buscador de la portada: por el nombre sin tilde, con las asignaturas aparte.
  await page.goto('/library')
  const campo = page.getByRole('textbox', { name: /Buscar una asignatura/ })
  await campo.fill(`purpura ${marca}`)
  await expect(page.getByRole('listitem').filter({ hasText: nombre })).toBeVisible()
  // Y por lo que pone dentro de la tarjeta.
  await campo.fill('crioglobulinemia')
  const dentro = page.getByRole('listitem').filter({ hasText: nombre })
  await expect(dentro).toContainText('crioglobulinemia')
  // Una asignatura nunca queda por debajo de tu material.
  await campo.fill('reuma')
  await expect(page.getByRole('link', { name: /Reumatología/ }).first()).toBeVisible()

  // La lista: filtro por tipo; borrar, deshacer, borrar otra vez y recuperar de la papelera.
  await page.goto('/library/lista?tipo=mapas')
  await expect(page.getByRole('listitem').filter({ hasText: nombre })).toHaveCount(0)
  await page.getByRole('button', { name: /^Flashcards/ }).click()
  await expect(page).toHaveURL(/tipo=flashcards/)
  const enLista = page.getByRole('listitem').filter({ hasText: nombre })
  await expect(enLista).toContainText('Reumatología › Vasculitis')
  const borrar = page.getByRole('button', { name: `Enviar «${nombre}» a la papelera` })
  await borrar.click()
  await expect(enLista).toHaveCount(0)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(enLista).toBeVisible()
  await borrar.click()
  await expect(page.getByText(`«${nombre}» está en la papelera`)).toBeVisible()

  await page.goto('/library/papelera')
  const borrado = page.getByRole('listitem').filter({ hasText: nombre })
  await expect(borrado).toContainText(/Se borra en 2[34] horas/)
  await borrado.getByRole('button', { name: 'Recuperar' }).click()
  await expect(borrado).toHaveCount(0)
  await page.goto('/library/lista')
  await expect(enLista).toBeVisible()
})

test('la barra lleva de una herramienta a otra', async ({ page }) => {
  await encender(page, 'biblioteca')
  await page.goto('/mapas')
  const barra = page.getByRole('navigation', { name: 'Tu material' })
  await expect(barra.getByRole('link', { name: /^Mapas/ })).toHaveAttribute('aria-current', 'page')
  await barra.getByRole('link', { name: /^Resúmenes/ }).click()
  await expect(page).toHaveURL(/\/resumenes$/)
  await page.getByRole('navigation', { name: 'Tu material' }).getByRole('link', { name: /^Mazos/ }).click()
  await expect(page).toHaveURL(/\/decks$/)
  await page.getByRole('navigation', { name: 'Tu material' }).getByRole('link', { name: /^Todo/ }).click()
  await expect(page).toHaveURL(/\/library\/lista$/)
})
