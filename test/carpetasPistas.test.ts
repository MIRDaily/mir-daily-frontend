// De dónde sale la carpeta sugerida al crear desde un PDF (tanda 11): el título de la portada, la cabecera de página y
// los otros nombres de asignaturas y temas (src/lib/carpetas/alias.ts). El caso que lo motivó: los seis PDF de
// Anestesia de AMIR caían en «Sin clasificar».
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pistasDePdf, type TrozoPdf } from '@/lib/mapas/ia/extract/encabezados'
import { ALIAS_ASIGNATURA, ALIAS_TEMA } from '@/lib/carpetas/alias'
import { carpetaDeParte, nombreCarpeta, normalizar, sugerirCarpeta, textosDocumento, type AsignaturaCatalogo } from '@/lib/carpetas/sugerir'

const ARBOL = JSON.parse(readFileSync(path.join(import.meta.dirname, 'fixtures', 'catalogo-2026-10-16.json'), 'utf8')) as AsignaturaCatalogo[]
const destino = (titulo: string, portada: string[] = [], cabecera: string[] = [], indice: string[] = []) =>
  nombreCarpeta(ARBOL, sugerirCarpeta(ARBOL, textosDocumento(titulo, indice, portada, cabecera)).carpeta)

const l = (str: string, alto: number, y: number, fuente = 'f'): TrozoPdf => ({ str, alto, fuente, y })
const cuerpo = (y: number) => l('Texto corrido de la página, con su explicación larga y sus datos, que es lo que más abunda.', 9, y)
const pagina = (n: number, ...mas: TrozoPdf[]) => [l('Manual AMIR · Miscelánea y Ciencias Básicas', 8, 800, 'cab'), ...mas, cuerpo(600), cuerpo(580), cuerpo(560), l(String(n), 8, 20, 'pie')]

describe('pistasDePdf', () => {
  it('el título partido de la portada, entero y sin «Tema 2», y la cabecera por trozos', () => {
    const p = pistasDePdf([
      pagina(1, l('Tema 2. Fundamentos de', 25, 760), l('anestesiología', 25, 732), l('2.1. Tipos de anestesia', 11, 700)),
      pagina(2, l('2.2. Fármacos', 11, 700)),
      pagina(3, l('2.3. Monitorización', 11, 700)),
    ])
    assert.deepEqual(p.portada, ['Fundamentos de anestesiología'])
    assert.deepEqual(p.cabecera, ['Manual AMIR', 'Miscelánea y Ciencias Básicas'])
  })

  it('sin texto, o con un documento plano, no se inventa nada', () => {
    assert.deepEqual(pistasDePdf([]), { portada: [], cabecera: [] })
    assert.deepEqual(pistasDePdf([[cuerpo(700), cuerpo(680)]]), { portada: [], cabecera: [] })
  })
})

describe('la carpeta sugerida con esas pistas', () => {
  const ANESTESIA = 'Mosaico › Anestesiología y cuidados críticos'
  it('los seis temas de Anestesia de AMIR van a su tema', () => {
    const cab = ['Manual AMIR', 'Miscelánea y Ciencias Básicas']
    assert.equal(destino('Tema 1 Valoracion preoperatoria', ['Anestesiología y cuidados críticos', 'Valoración preoperatoria', 'BLOQUE 1'], cab), ANESTESIA)
    assert.equal(destino('Tema 2 Fundamentos de anestesiologia', ['Fundamentos de anestesiología']), ANESTESIA)
    assert.equal(destino('Tema 3 Anestesia en paciente especial', ['Anestesia en paciente especial', 'ENFOQUE MIR']), ANESTESIA)
    assert.equal(destino('Tema 4 Hipertermia maligna', ['Hipertermia maligna (HM)']), ANESTESIA)
    assert.equal(destino('Tema 5 Cuidados intensivos', ['Cuidados intensivos']), ANESTESIA)
    assert.equal(destino('Tema 6 Patologias y accidentes por exposicion ambiental', ['Patologías y accidentes por exposición ambiental'], cab), ANESTESIA)
  })

  it('«Tema 3» no es una pista: un número suelto no vota', () => {
    assert.equal(destino('Tema 3'), 'Sin clasificar')
  })

  it('un archivo con un nombre que no dice nada se coloca por su portada o su cabecera', () => {
    assert.equal(destino('escaneo0042', ['Vasculitis']), 'Reumatología › Vasculitis')
    assert.equal(destino('apuntes martes', [], ['Manual AMIR', 'Miscelánea y Ciencias Básicas']), 'Mosaico › General')
    assert.equal(destino('apuntes martes', ['ENFOQUE MIR'], ['Manual AMIR']), 'Sin clasificar', '«Manual AMIR» no es una asignatura')
  })

  it('la cabecera del libro no se lleva un tema claro de la portada', () => {
    assert.equal(destino('Tema 3', ['Vasculitis'], ['Manual AMIR', 'Reumatología']), 'Reumatología › Vasculitis')
  })

  it('los capítulos de un libro de Mosaico se reparten en sus temas', () => {
    const mosaico = { subjectId: 1224, topicId: null }
    const parte = (t: string) => nombreCarpeta(ARBOL, carpetaDeParte(ARBOL, mosaico, t), { corto: true })
    assert.equal(parte('Tema 4. Hipertermia maligna'), ANESTESIA)
    assert.equal(parte('Consentimiento informado'), 'Mosaico › Medicina legal y bioética')
    assert.equal(parte('Valoración geriátrica integral'), 'Mosaico › Geriatría')
    assert.equal(parte('Otras cosas'), 'Mosaico › General')
  })
})

describe('los alias', () => {
  it('cada uno es de una asignatura y un tema que existen', () => {
    for (const sigla of [...Object.keys(ALIAS_ASIGNATURA), ...Object.keys(ALIAS_TEMA)]) {
      // Ginecología no tenía temas cuando se copió el catálogo.
      if (sigla !== 'GO') assert.ok(ARBOL.some((a) => a.sigla === sigla), sigla)
    }
    for (const [sigla, temas] of Object.entries(ALIAS_TEMA)) {
      const a = ARBOL.find((x) => x.sigla === sigla)!
      for (const [prefijo] of temas) assert.equal(a.temas.filter((t) => normalizar(t.nombre).startsWith(prefijo)).length, 1, `${sigla}: ${prefijo}`)
    }
  })

  it('ninguno le quita el nombre a un tema o una asignatura del catálogo', () => {
    const deCatalogo = new Map(ARBOL.flatMap((a) => [[normalizar(a.nombre), a.sigla] as const, ...a.temas.map((t) => [normalizar(t.nombre), a.sigla] as const)]))
    for (const [sigla, alias] of [...Object.entries(ALIAS_ASIGNATURA), ...Object.entries(ALIAS_TEMA).map(([s, ts]) => [s, ts.flatMap(([, l]) => l)] as [string, string[]])]) {
      for (const x of alias) {
        const dueno = deCatalogo.get(normalizar(x))
        assert.ok(dueno === undefined || dueno === sigla, `«${x}» (${sigla}) ya es de ${dueno}`)
      }
    }
  })

  it('cada tema del catálogo se sigue sugiriendo a sí mismo', () => {
    const mal = ARBOL.flatMap((a) =>
      a.temas
        .filter((t) => {
          const c = sugerirCarpeta(ARBOL, textosDocumento(t.nombre)).carpeta
          // Algunos nombres se repiten entre asignaturas («Introducción»): basta con que el nombre sea el mismo.
          const elegido = ARBOL.find((x) => x.id === c.subjectId)?.temas.find((x) => x.id === c.topicId)
          return normalizar(elegido?.nombre ?? '') !== normalizar(t.nombre)
        })
        .map((t) => `${a.nombreCorto} › ${t.nombre}`),
    )
    assert.deepEqual(mal, [])
  })
})
