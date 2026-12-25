import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { camara, enFila, escenasPara, guionAscensor, repertorio } from '@/components/versus/pista/ascensor.js'
import { CAIDAS, coloresDe, queToca, reparto } from '@/components/versus/pista/caidas'
import { CONJUNTAS, DESDE, HASTA, conjuntaDe } from '@/components/versus/pista/conjuntas'
import { Estadio, type JugadorPista } from '@/components/versus/pista/estadio.js'
import { Pelicula } from '@/components/versus/pista/lienzo.js'
import { ruidosDelFinal } from '@/components/versus/pista/ruidos'
import { CORTOS, FINAL, SALAS, guion as guionDeSonido } from '@/components/versus/pista/sonido'
import { lugarEtiqueta, rastroDelGorro, type Lugar } from '@/components/versus/pista/etiqueta'
import { EQUIPOS, aspectoDe, botDe } from '@/components/versus/pista/medico.js'
import '@/components/versus/pista/personajes.js'
import { matrizQR } from '@/lib/versus/qr'
import {
  aQuienSeEspera, avisoDeCaida, avisoDeCaidaConjunta, callesLibres, carreraTras, cifra, clasificacion, comoVas, conSigno, cuantoAguantas, desenlace, enSegundos, gruposDelPodio,
  leeBorrador, leeCodigo, masCercano, mientrasJugabas, minutosDePartida, enLista, novedadEnSala, modoDeSala, nombresDe, puntosDe, rondaDe, salvados, marcaInicial, unidad, valeAhora, vidasTras,
} from '@/lib/versus/reglas'
import type { VersusPlayer, VersusRevealEvent } from '@/lib/versus/types'

// El Versus nuevo: lo que se cuenta y cómo se dice. Las frases y las cuentas son las de la app
// (test/variantes/versus_cotton_test.dart): en una misma sala, web y móvil tienen que decir lo mismo.

const jugador = (id: string, o: Partial<VersusPlayer> = {}): VersusPlayer => ({
  id, nickname: id[0].toUpperCase() + id.slice(1), avatarId: 1, score: 0, isGuest: false, left: false, connected: true, lives: null, eliminatedAtIdx: null, ...o,
})
const revelado = (o: Partial<VersusRevealEvent>): VersusRevealEvent => ({
  event: 'reveal', idx: 0, total: 5, statement: '¿Cuál?', subject: 'Cardiología', topic: null, hasImage: false, imageUrl: null, options: ['a', 'b', 'c', 'd'],
  serverNow: 0, endsAt: 0, skipFrom: 0, eliminated: [], wounded: [], continueVotes: [], continueTotal: 2, correctIndex: 1, explanation: null, questionId: 7, results: [], scores: [], ...o,
})
const punto = (playerId: string, score: number, correct = 0) => ({ playerId, score, correct, answered: 0 })

test('las cifras van con coma, con su signo menos y sin decimales de más', () => {
  assert.deepEqual([0, 1, 1651, -1 / 3, 8 / 3, 2.5, 12345].map(cifra), ['0', '1', '1.651', '−0,33', '2,67', '2,5', '12.345'])
  assert.deepEqual([3, 0, -1 / 3].map(conSigno), ['+3', '0', '−0,33'])
  assert.equal(enSegundos(4230), '4,2\u00a0s')
})

test('Número de orden se enseña en netas: el servidor guarda +3 y −1', () => {
  assert.equal(puntosDe('mir_rank', 3), 1)
  assert.equal(cifra(puntosDe('mir_rank', -1)), '−0,33')
  assert.equal(puntosDe('classic', 873), 873)
  assert.deepEqual([unidad('mir_rank', 1), unidad('mir_rank', 8 / 3), unidad('classic', 1), unidad('classic', 990)], ['1 neta', '2,67 netas', '1 punto', '990 puntos'])
})

test('acertar en Clásico vale de 1.000 a 500 según se tarda, sea cual sea el tiempo por pregunta', () => {
  assert.deepEqual([valeAhora(-500, 30_000), valeAhora(15_000, 30_000), valeAhora(30_000, 60_000), valeAhora(99_000, 90_000)], [1000, 750, 750, 500])
})

test('el modo se sabe por las vidas aunque la sala todavía diga que es clásica', () => {
  assert.equal(modoDeSala('classic', [jugador('ana', { lives: 2 })]), 'survival')
  assert.equal(modoDeSala('mir_rank', [jugador('ana')]), 'mir_rank')
  assert.equal(modoDeSala('image', [jugador('ana')]), 'classic')
})

test('las vidas se explican por el fallo que te echa', () => {
  assert.equal(cuantoAguantas(1), 'Muerte súbita: al primer fallo, fuera')
  assert.equal(cuantoAguantas(3), 'Al tercer fallo, fuera')
  assert.equal(cuantoAguantas(5), 'Al quinto fallo, fuera')
})

test('la carrera: el primero avanza con las preguntas y el resto en proporción; en negativo, en la salida', () => {
  const l = [jugador('ana'), jugador('luis'), jugador('eva')]
  const m = carreraTras(revelado({ idx: 1, scores: [punto('ana', 6), punto('luis', 3), punto('eva', -2)] }), l, 'mir_rank')
  assert.deepEqual([m.ana.x, m.luis.x, m.eva.x], [0.4, 0.2, 0])
  assert.deepEqual([m.ana.puesto, m.luis.puesto, m.eva.puesto], [1, 2, 3])
  assert.equal(comoVas(m, l, 'ana', 'mir_rank'), 'Vas en cabeza por 1 neta')
  assert.equal(comoVas(m, l, 'eva', 'mir_rank'), 'Vas 3.º, a 2,67 netas de Ana')
})

test('la carrera en Guardia: quien cae se queda donde cayó, aunque su plantilla llegue tarde', () => {
  const l = [jugador('ana', { lives: 2 }), jugador('luis', { lives: 1 })]
  const m = carreraTras(revelado({ idx: 2, eliminated: ['luis'] }), l, 'survival')
  assert.equal(m.luis.caeEn, 2)
  assert.equal(m.luis.vidas, 0)
  assert.equal(m.luis.x, 0.4)
  assert.equal(m.ana.x, 0.6)
  assert.equal(comoVas(m, l, 'ana', 'survival'), 'Queda 1 en pie')
})

test('las vidas nuevas se saben antes de que llegue la plantilla, y no se descuentan dos veces', () => {
  const f = revelado({ wounded: ['ana'] })
  assert.equal(vidasTras(f, jugador('ana', { lives: 3 }), 3), 2)
  assert.equal(vidasTras(f, jugador('ana', { lives: 2 }), 3), 2)
  assert.equal(vidasTras(f, jugador('ana', { lives: 2 }), null), 2)
  assert.equal(vidasTras(f, jugador('luis', { lives: 3 }), 3), 3)
})

test('muerte súbita: si fallan todos no cae nadie, y nadie se queda a cero', () => {
  const l = [jugador('ana', { lives: 1 }), jugador('luis', { lives: 1 })]
  const f = revelado({ wounded: ['ana', 'luis'] })
  const antes = marcaInicial(l)
  assert.deepEqual(salvados(f, antes, 1), ['ana', 'luis'])
  const m = carreraTras(f, l, 'survival', antes)
  assert.deepEqual([m.ana.vidas, m.luis.vidas, m.ana.caeEn], [1, 1, null])
  // Recargando con la solución puesta no se sabe cuántas tenían: con una sola vida en juego, es lo mismo.
  assert.deepEqual(salvados(f, {}, 1), ['ana', 'luis'])
  assert.deepEqual(salvados(f, {}, 3), [])
})

test('perder una vida de verdad no es salvarse', () => {
  const l = [jugador('ana', { lives: 2 }), jugador('luis', { lives: 1 })]
  // Ana baja de dos a una y Luis, que tenía una, cae.
  const f = revelado({ wounded: ['ana'], eliminated: ['luis'] })
  assert.deepEqual(salvados(f, marcaInicial(l), 2), [])
  assert.equal(carreraTras(f, l, 'survival', marcaInicial(l)).ana.vidas, 1)
})

test('la clasificación: empates en el mismo puesto y tú delante; en Guardia manda aguantar', () => {
  const l = [jugador('ana'), jugador('luis'), jugador('eva')]
  const f = clasificacion([punto('ana', 900), punto('luis', 900), punto('eva', 1200)], l, 'classic', 'luis')
  assert.deepEqual(f.map((p) => [p.jugador.id, p.puesto, p.orden]), [['eva', 1, 2], ['luis', 2, 1], ['ana', 2, 0]])
  assert.deepEqual(gruposDelPodio(f).map((g) => [g.puesto, g.gente.map((j) => j.id)]), [[2, ['luis', 'ana']], [1, ['eva']]], 'en el ascensor también vas tú delante')

  const g = [jugador('ana', { lives: 0, eliminatedAtIdx: 3 }), jugador('luis', { lives: 1 }), jugador('eva', { lives: 0, eliminatedAtIdx: 1 })]
  assert.deepEqual(clasificacion([punto('ana', 3), punto('luis', 1), punto('eva', 1)], g, 'survival', 'ana').map((p) => p.jugador.id), ['luis', 'ana', 'eva'])
})

test('el desenlace se cuenta desde quien mira', () => {
  const l = [jugador('ana'), jugador('luis')]
  const de = (yo: string, a: number, b: number) => desenlace(clasificacion([punto('ana', a), punto('luis', b)], l, 'mir_rank', yo), yo, 'mir_rank')
  assert.deepEqual(de('ana', 9, 5), { titulo: '¡Has ganado!', detalle: 'Le sacas 1,33 netas a Luis.' })
  assert.deepEqual(de('luis', 9, 5), { titulo: 'Quedas 2.º', detalle: 'A 1,33 netas de Ana.' })
  assert.equal(de('luis', 5, 5).titulo, 'Empate en cabeza')
  assert.equal(de('nadie', 9, 5).titulo, 'Gana Ana')

  const g = [jugador('ana', { lives: 2 }), jugador('luis', { lives: 0, eliminatedAtIdx: 3 })]
  const enGuardia = (yo: string) => desenlace(clasificacion([punto('ana', 4), punto('luis', 2)], g, 'survival', yo), yo, 'survival')
  assert.deepEqual(enGuardia('ana'), { titulo: '¡El último en pie!', detalle: 'Luis aguantó hasta la 4.' })
  assert.deepEqual(enGuardia('luis'), { titulo: 'Quedas 2.º', detalle: 'Caes en la 4. Ana aguanta más que nadie.' })
})

test('el aviso de quién cae', () => {
  assert.deepEqual(avisoDeCaida({ caigoYo: false, caen: ['Luis'], idx: 2, vivos: 1, frase: 'Era aire.' }), { titulo: 'Cae Luis', detalle: 'Era aire. Solo queda uno en pie.' })
  assert.deepEqual(avisoDeCaida({ caigoYo: true, caen: ['Luis'], idx: 2, vivos: 2, frase: 'Era aire.' }), { titulo: 'Se acabó tu guardia', detalle: 'Llegas hasta la 3. Contigo cae Luis. Ahora miras cómo sigue.' })
  assert.equal(avisoDeCaida({ caigoYo: false, caen: ['Luis', 'Eva'], idx: 2, vivos: 3 }).titulo, 'Caen Luis y Eva')
  assert.equal(avisoDeCaida({ caigoYo: false, caen: ['Luis', 'Eva'], idx: 0, vivos: 1, soloYo: true }).detalle, 'Solo quedas tú en pie.')
})

test('el repaso: lo que dejaste en blanco no es lo mismo que fallar, y no cuenta lo de después de caer', () => {
  const r = (idx: number, selected: number | null) =>
    rondaDe(revelado({ idx, results: selected === null ? [] : [{ playerId: 'ana', selected, isCorrect: selected === 1, msTaken: 900, points: 0 }] }), 'ana')!
  assert.deepEqual([r(0, 1), r(1, 2), r(2, null)].map((x) => [x.acertada, x.elegida, x.tardaste]), [[true, 1, 900], [false, 2, 900], [false, null, null]])
  assert.deepEqual(mientrasJugabas([r(0, 2), r(1, 2), r(2, null)], jugador('ana', { eliminatedAtIdx: 1 })).map((x) => x.idx), [0, 1])
  assert.equal(rondaDe({ ...revelado({}), options: undefined, statement: undefined }, 'ana'), null)
})

test('el borrador del anfitrión se lee venga de la web o de la app, y con desconfianza', () => {
  const datos = { mode: 'survival', lives: 2, count: 15, subjects: ['Cardiología'], all: false, seconds: 60 }
  assert.deepEqual(leeBorrador({ type: 'broadcast', event: 'app_lobby_config', payload: datos }), datos)
  assert.deepEqual(leeBorrador({ type: 'broadcast', event: 'app_lobby_config', ...datos }), datos)
  assert.deepEqual(leeBorrador({ payload: { mode: 'trampa', lives: 99, count: 'x', subjects: [3, 'Nefrología', null], seconds: 1e9 } }), { mode: null, lives: 5, count: 10, subjects: ['Nefrología'], all: false, seconds: 120 })
  assert.equal(leeBorrador(null), null)
  // La app anterior no manda ni el tiempo ni si están todas.
  assert.deepEqual(leeBorrador({ mode: 'classic', lives: 1, count: 10, subjects: [] }), { mode: 'classic', lives: 1, count: 10, subjects: [], all: false, seconds: null })
})

test('el código se lee escrito, pegado con ruido o dentro del enlace', () => {
  assert.equal(leeCodigo('k7q 2mx'), 'K7Q2MX')
  assert.equal(leeCodigo('https://mirdaily.com/versus/K7Q2MX?ref=1'), 'K7Q2MX')
  assert.equal(leeCodigo('O0I1L'), '')
  assert.equal(leeCodigo('K7Q2MXABC'), 'K7Q2MX')
})

test('la mesa: cuánto dura, qué asignaturas y cuántas calles', () => {
  assert.deepEqual([minutosDePartida(10, 30), minutosDePartida(10, 60), minutosDePartida(1, 30)], [7, 10, 1])
  assert.deepEqual([nombresDe([], false), nombresDe(['A', 'B'], false), nombresDe(['A', 'B', 'C', 'D'], false), nombresDe(['A'], true)], ['Ninguna', 'A y B', 'A, B y 2 más', 'Todas'])
  assert.deepEqual([1, 3, 4, 7, 8].map((n) => callesLibres(n)), [3, 1, 1, 1, 0])
  assert.equal(masCercano([30, 60, 90], 50), 60)
})

test('las caídas salen siempre en el mismo orden para la misma sala, y dan la vuelta', () => {
  const orden = ['plana', 'ambulancia', 'fuera', 'takotsubo', 'manual', 'macrofago', 'globo', 'complemento', 'amanita', 'valsalva', 'resonancia', 'lobulo', 'efervescente', 'azucar', 'tension', 'guardia24', 'ojo', 'pajara']
  assert.deepEqual(reparto('K7Q2MX').map((c) => c.id), orden)
  assert.deepEqual(queToca('K7Q2MX', 17, 3).map((c) => c.id), [orden[17], orden[0], orden[1]])
  // Si caen siete de golpe, cada uno con la suya.
  assert.equal(new Set(queToca('K7Q2MX', 0, 7).map((c) => c.id)).size, 7)
})

test('todas las caídas existen y se tiñen con los colores de quien cae', () => {
  const quien = aspectoDe('00000000-0000-4000-8000-000000000001', 1)
  assert.equal(quien.equipo, EQUIPOS[1][0])
  const [r, g, b] = [1, 3, 5].map((i) => +(parseInt(quien.equipo.slice(i, i + 2), 16) / 255).toFixed(3))
  for (const { id, foto } of CAIDAS) {
    const d = JSON.parse(readFileSync(`public/lottie/versus/${id}.json`, 'utf8'))
    assert.ok(d.op / d.fr > foto, `${id}: la foto cae fuera`)
    new Pelicula(d, { colores: coloresDe(quien) })
    assert.ok(JSON.stringify(d.layers).includes(`"k":[${r},${g},${b},1]`), `${id}: sin su color`)
  }
})

// Los mismos casos que test/versusConjuntas.test.js del backend, que espera lo que dura cada una.
test('caen cuatro o más: la escena de la sala es la que espera el servidor', () => {
  assert.deepEqual(['K7Q2MX', 'ZX9TRP', 'AAAAAA', 'H4M8WN', 'B2C3D4'].map((p) => conjuntaDe(p).id), ['bolera', 'rusa', 'foto', 'bolera', 'torrente'])
  // Segundos con los que cuenta el servidor (src/game/conjuntas.js).
  const cuenta: Record<string, number> = { bolera: 7.02, foto: 7.02, centrifuga: 7.02, rusa: 7.32, blister: 7.22, paracaidas: 7.22, piramide: 7.12, torrente: 7.22, titan: 12.02 }
  for (const { id } of CONJUNTAS) {
    for (let n = DESDE; n <= HASTA; n++) {
      const d = JSON.parse(readFileSync(`public/lottie/versus/conjuntas/${id}-${n}.json`, 'utf8')) as { op: number; fr: number; meta: { foto: number; anclas: unknown[]; colores: Record<string, string>; papeles?: { aguanta?: number } } }
      assert.ok(Math.abs(d.op / d.fr - cuenta[id]) < 0.02, `${id}-${n} dura ${d.op / d.fr}`)
      assert.ok(d.meta.foto < d.op / d.fr && d.meta.anclas.length === n && (d.meta.papeles?.aguanta ?? 0) < n, `${id}-${n}`)
      for (let i = 0; i < n; i++) assert.ok(d.meta.colores[`equipo#${i}`], `${id}-${n}: hueco ${i}`)
    }
  }
})

test('el aviso cuando caen cuatro o más no repite los nombres', () => {
  assert.deepEqual(avisoDeCaidaConjunta({ caigoYo: false, cuantos: 5, idx: 1, vivos: 2, frase: 'Fin.' }), { titulo: 'Caen cinco de golpe', detalle: 'Fin. Quedan 2\u00a0en\u00a0pie.' })
  assert.deepEqual(avisoDeCaidaConjunta({ caigoYo: true, cuantos: 4, idx: 1, vivos: 2, frase: 'Fin.' }), { titulo: 'Se acabó tu guardia', detalle: 'Fin. Llegas hasta la 2 y contigo caen tres más.' })
  assert.equal(avisoDeCaidaConjunta({ caigoYo: false, cuantos: 7, idx: 0, vivos: 1, frase: 'Fin.', soloYo: true }).detalle, 'Fin. Solo quedas tú en pie.')
})

test('están todos los sonidos que se piden', () => {
  const ids = [...[...CORTOS, ...FINAL, ...SALAS].map((x) => `partida/${x}`), ...CAIDAS.map((c) => `muertes/${c.id}`), ...CONJUNTAS.flatMap((c) => [4, 5, 6, 7].map((n) => `conjuntas/${c.id}-${n}`))]
  for (const id of ids) assert.ok(existsSync(`public/versus/sonido/${id}.mp3`), id)
})

test('el guion de sonidos dispara cada cosa una vez y, si el tiempo salta, no las suelta todas', () => {
  const dicho: string[] = []
  const va = guionDeSonido([[1, () => dicho.push('a')], [2, () => dicho.push('b')], [3, () => dicho.push('c')]])
  assert.equal(va(0.9), false)
  va(1.02)
  va(1.04)
  assert.deepEqual(dicho, ['a'])
  assert.equal(va(2.6), true, 'una pestaña dormida')
  assert.deepEqual(dicho, ['a'])
  va(3.01)
  assert.deepEqual(dicho, ['a', 'c'])
})

test('el final tiene su música con cualquier número de puestos', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  Object.assign(globalThis, { window: globalThis, localStorage: { getItem: () => null } })
  t.after(() => Object.assign(globalThis, { window: undefined, localStorage: undefined }))
  for (let n = 1; n <= 8; n++) {
    const g = guionAscensor(Array.from({ length: n }, (_, i) => ({ puesto: n - i, gente: [{ id: String(i), orden: i, nombre: 'X', avatar: 1 }] })))
    const b = ruidosDelFinal(g, true, true)
    for (let t = -0.5; t < g.fin + 1; t += 0.05) b.paso(t)
    assert.ok(g.plantas.every((p) => !p.sala || (SALAS as readonly string[]).includes(p.sala)))
  }
})

test('la etiqueta de quien cae: dentro de su viñeta, sin saltos, y casi siempre a la vista', () => {
  for (const { id, foto, pasos } of CAIDAS) {
    const d = JSON.parse(readFileSync(`public/lottie/versus/${id}.json`, 'utf8'))
    const dura = d.op / d.fr
    const r = rastroDelGorro(d)
    assert.ok(Math.abs(r.x.length * r.cada - dura) < 0.05, `${id}: el gorro se sigue hasta el final`)
    // La viñeta de una sola caída, la de dos y la pequeña de tres en el móvil; con un nombre corto y uno largo.
    for (const m of [
      { ancho: 592, alto: 444, placa: 100, h: 34, cola: 12.2 },
      { ancho: 592, alto: 444, placa: 200, h: 34, cola: 12.2 },
      { ancho: 343, alto: 257, placa: 80, h: 27.4, cola: 9.9 },
      { ancho: 343, alto: 257, placa: 158, h: 27.4, cola: 9.9 },
      { ancho: 170, alto: 127.5, placa: 42, h: 19, cola: 6 },
      { ancho: 170, alto: 127.5, placa: 116, h: 19, cola: 6 },
    ]) {
      const como = `${id} en ${m.ancho} con una placa de ${m.placa}`
      const en = (s: number, quieto = false) => lugarEtiqueta(pasos, r, s, m, quieto)
      let antes: Lugar | null = null
      let vista = 0
      let n = 0
      for (let s = 0; s < dura; s += 1 / 60, n++) {
        const l = en(s)
        if (l) {
          assert.ok(l.x - m.placa / 2 > 5.9 && l.x + m.placa / 2 < m.ancho - 5.9 && l.y - m.h / 2 > 5.9 && l.y + m.h / 2 < m.alto - 5.9, `${como}: se sale a los ${s}`)
          if (l.escala > 0.9) vista++
          // Del gorro a su sitio de abajo va en 0,3 s: en mitad del viaje, una décima parte del ancho por fotograma.
          if (antes) assert.ok(Math.hypot(l.x - antes.x, l.y - antes.y) < m.ancho * 0.105, `${como}: salta a los ${s}`)
        }
        antes = l
      }
      assert.ok(vista / n > 0.44, `${como}: se ve poco`)
      assert.ok(en(0.7) || en(1.35), `${como}: antes de que le pase nada se sabe quién es`)
      assert.equal(en(dura - 0.05) !== null, id !== 'manual', `${como}: al final señala lo que queda, menos cuando se pasa su página`)
      assert.equal(en(foto, true)?.escala, 1, `${como}: en la foto fija, siempre`)
    }
  }
})

// La pista es la misma pieza de una sala a otra, y el servidor da identificadores nuevos en cada una.
const NOMBRES = ['Alejandro', 'Marta', 'Hipócrates', 'Marie Curie', 'Avicena', 'Fleming', 'Ramón y Cajal', 'Florence']
const enPista = (sala: string, nombres = NOMBRES): JugadorPista[] => nombres.map((nombre) => ({ id: `${sala}-${nombre}`, nombre, avatar: 1, bot: NOMBRES.indexOf(nombre) > 1 }))
function unaPista() {
  const lienzo = { getContext: () => ({}) } as unknown as HTMLCanvasElement
  const antes = globalThis.document
  globalThis.document = { createElement: () => lienzo } as unknown as Document
  const e = new Estadio(lienzo)
  globalThis.document = antes
  const cuenta = () => {
    e.pista(0.016)
    return { calles: e.pesos.length, estan: e.corredores.filter((r) => !r.yendose).map((r) => r.nombre), seVan: e.corredores.filter((r) => r.yendose).map((r) => r.nombre), llegan: e.corredores.filter((r) => !r.yendose && e.t - r.desde < 1.2).map((r) => r.nombre) }
  }
  return { e, cuenta }
}

test('en la revancha nadie se va ni vuelve a entrar: son los mismos con otro identificador', () => {
  const { e, cuenta } = unaPista()
  e.jugadores(enPista('a'), 'a-Alejandro')
  e.t = 60
  assert.deepEqual(cuenta(), { calles: 8, estan: NOMBRES, seVan: [], llegan: [] })
  const orden = ['Marta', 'Alejandro', ...NOMBRES.slice(2)]
  e.jugadores(enPista('b', orden), 'b-Alejandro')
  assert.deepEqual(cuenta(), { calles: 8, estan: orden, seVan: [], llegan: [] })
  assert.deepEqual(e.corredores.map((r) => r.id), orden.map((n) => `b-${n}`))
  assert.ok(e.corredores.every((r) => !r.gesto), 'ni se saludan')
})

test('quien no se apunta a la revancha ya no está, y quien llega después entra corriendo', () => {
  const { e, cuenta } = unaPista()
  e.jugadores(enPista('a'), 'a-Alejandro')
  e.t = 60
  const siguen = NOMBRES.slice(0, 5)
  e.jugadores(enPista('b', siguen), 'b-Alejandro')
  assert.deepEqual([cuenta().estan, cuenta().seVan, cuenta().llegan], [siguen, [], []])
  e.t = 70
  e.jugadores([...enPista('b', siguen), { id: 'b-nueva', nombre: 'Lola', avatar: 2 }], 'b-Alejandro')
  assert.deepEqual([cuenta().seVan, cuenta().llegan], [[], ['Lola']])
  e.t = 80
  e.jugadores(enPista('b', siguen), 'b-Alejandro')
  assert.deepEqual([cuenta().estan, cuenta().seVan], [siguen, ['Lola']], 'dentro de la misma sala, quien sale sí se va corriendo')
})

test('de la portada a la sala no te duplicas, aunque allí aún no se sepa tu nombre', () => {
  for (const nombre of ['Alejandro', 'Tú']) {
    const { e, cuenta } = unaPista()
    e.jugadores([{ id: 'perfil', nombre, avatar: 1 }], 'perfil', { libres: 2 })
    e.t = 20
    e.jugadores(enPista('a', ['Marta', 'Alejandro']), 'a-Alejandro', { libres: 2 })
    assert.deepEqual([cuenta().calles, cuenta().estan, cuenta().seVan, cuenta().llegan], [4, ['Marta', 'Alejandro'], [], ['Marta']])
  }
})

test('el ascensor: de 1 a 8 puestos, el guion avanza y no se come la votación de la revancha', () => {
  for (let n = 1; n <= 8; n++) {
    const g = guionAscensor(Array.from({ length: n }, (_, i) => ({ puesto: n - i, gente: [{ id: String(i), orden: i, nombre: 'X', avatar: 1 }] })))
    assert.ok(g.titulo > 0 && g.fin > g.titulo, `${n} puestos`)
    // El servidor abre la votación 30 s, y 2,5 más por cada uno a partir del tercero (src/game/revancha.js).
    const seVota = 30 + 2.5 * Math.max(0, n - 2)
    assert.ok(seVota - g.titulo > 15, `${n} puestos: tiene que quedar rato para votar sabiendo quién ha ganado`)
  }
})

test('en los empates la planta se ensancha, y sigue quedando rato para votar', () => {
  const gente = (n: number, de: number) => Array.from({ length: n }, (_, i) => ({ id: `${de}-${i}`, orden: i, nombre: 'X', avatar: 1 }))
  const guion = (...tams: number[]) => guionAscensor(tams.map((n, i) => ({ puesto: tams.slice(i + 1).reduce((a, b) => a + b, 1), gente: gente(n, i) })))
  assert.equal(guion(1, 1, 1).ancho, guion(2, 1).ancho, 'con dos en una planta no hace falta')
  assert.ok(guion(7, 1).ancho > guion(4, 1).ancho && guion(4, 1).ancho > guion(2, 1).ancho)
  for (const reparto of [[7, 1], [1, 6, 1], [1, 7], [8], [3, 2, 3], [2, 2, 2, 2]]) {
    const g = guion(...reparto)
    const n = reparto.reduce((a, b) => a + b)
    assert.ok(30 + 2.5 * (n - 2) - g.titulo > 15, reparto.join('-'))
  }
})

test('el final a pantalla completa: el edificio cabe entre el titular y los resultados que asoman', () => {
  const ALTURA = 950 // de cada piso, y lo que sube la azotea con el helicóptero fuera: la caseta y su antena
  const ANTENA = 1100
  for (const [w, h] of [[360, 640], [390, 844], [812, 375], [820, 1180], [1180, 820], [1440, 900], [1920, 1080]]) {
    for (const reparto of [[8], [1, 1], [1, 7], [1, 1, 1], [1, 6, 1], [1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1, 1]]) {
      const grupos = reparto.map((n, i) => ({ puesto: i + 1, gente: Array.from({ length: n }, (_, k) => ({ id: `${i}-${k}`, orden: k, nombre: 'X', avatar: 1 })) }))
      const g = guionAscensor(grupos)
      const m = Math.max(1, reparto.length - 1)
      const caso = `${w}×${h}, ${reparto.join('-')}`
      const encima = { arriba: w < 600 ? 110 : h * 0.1 + 125, abajo: 126 }
      const mira = (ts: number) => {
        const k = camara({ w, h, quieto: true, encima, grupos }, g, ts, m)
        return { ...k, X: (x: number) => k.ax + (x - k.cx) * k.s, Y: (y: number) => k.ay + (y - k.cy) * k.s }
      }
      const fin = mira(g.fin + 1)
      const antena = fin.Y(-m * ALTURA - ANTENA)
      // La punta de la antena puede asomar un par de píxeles en un móvil tumbado.
      assert.ok(fin.Y(0) <= h - encima.abajo && antena >= fin.techo - 3, `${caso}: cabe a lo alto`)
      assert.ok(fin.X(-712) >= 0 && fin.X(g.ancho + 72) <= w, `${caso}: cabe a lo ancho`)
      // En ancho, el titular (versus.css) va a la izquierda: el edificio, a su lado o debajo.
      if (w >= 600) assert.ok(fin.X(-712) >= Math.max(22.4, w * 0.036) + w * 0.38 || antena >= encima.arriba, `${caso}: no tapa el titular`)
      // Al alejarse, la azotea va derecha a su sitio: no se pasa por arriba, que es donde está el titular.
      const alturas = Array.from({ length: 21 }, (_, i) => mira(g.lejos + ((g.fin - g.lejos) * i) / 20).Y(-m * ALTURA))
      assert.ok(Math.min(...alturas) >= Math.min(alturas[0], alturas[20]) - 0.01, `${caso}: la azotea no sube de más`)
    }
  }
})

test('los nombres del ascensor: en fila, sin pisarse, sin salirse y cada uno cerca del suyo', () => {
  const fila = (...xs: number[]) => enFila(xs.map((x) => ({ x, W: 60 })), 4, 5, 385).map((q) => Math.round(q.en))
  assert.deepEqual(fila(100, 200, 300), [100, 200, 300], 'con sitio, encima de cada uno')
  assert.deepEqual(fila(190, 200, 210), [136, 200, 264], 'juntos, se abren hacia los dos lados')
  assert.deepEqual(fila(100, 110, 300), [73, 137, 300], 'solo se mueven los que se pisan')
  for (const xs of [[0, 5, 10], [380, 384, 390], [10, 12, 200, 380, 381]]) {
    const l = fila(...xs)
    assert.ok(l[0] >= 35 && l[l.length - 1] <= 355, `${xs}: dentro de la pantalla`)
    assert.ok(l.every((x, i) => i === 0 || x - l[i - 1] >= 64), `${xs}: sin pisarse`)
  }
})

test('el QR lleva las tres esquinas y cabe un enlace de sala', () => {
  const m = matrizQR('https://www.mirdaily.com/versus/K7Q2MX')
  assert.equal(m.length, 29)
  const esquina = [1, 1, 1, 1, 1, 1, 1]
  assert.deepEqual([m[0].slice(0, 7), m[0].slice(22), m[28].slice(0, 7)], [esquina, esquina, esquina])
  assert.throws(() => matrizQR('https://una-direccion-de-pruebas-muy-larga.vercel.app/versus/K7Q2MX'))
})

test('la espera dice a quién se espera, y si faltas tú, eso', () => {
  assert.equal(aQuienSeEspera(['Marcos'], false), 'Esperando a Marcos…')
  assert.equal(aQuienSeEspera(['Marcos', 'Inés'], false), 'Esperando a Marcos e Inés…')
  assert.equal(aQuienSeEspera(['Inés', 'Dani', 'Bea'], false), 'Esperando a 3 personas…')
  assert.equal(aQuienSeEspera(['Marcos'], true), 'Cargando lo que te falta…')
  assert.equal(aQuienSeEspera([], false), '¡Ya estamos todos!')
  assert.deepEqual([['Ana', 'Hilario'], ['Ana', 'Ian'], ['Ana', 'Hiedra'], ['Ana', 'Iago'], ['Ana', 'Yago']].map(enLista), ['Ana e Hilario', 'Ana y Ian', 'Ana y Hiedra', 'Ana y Iago', 'Ana y Yago'])
})

// Los corredores de la salida salen de LAB/versus/puertas/*.py. Quien espera en el cristal pasa del fichero normal al
// de la espera y vuelve: si no llevan las mismas piezas, se nota el cambio.
test('cada corredor de la salida tiene su espera, con las mismas piezas', () => {
  const lee = (n: string) => JSON.parse(readFileSync(`public/lottie/versus/puertas/${n}.json`, 'utf8')) as { op: number; fr: number; meta: { colores: Record<string, string> }; layers: { nm: string }[] }
  const trajes = JSON.parse(readFileSync('public/lottie/versus/trajes.json', 'utf8')) as Record<string, { capas: object }>
  assert.equal(Object.keys(trajes).length, 7)
  for (const n of ['corre', 'silla', 'gotero', 'camilla', 'cubo', 'muletas']) {
    const a = lee(n), b = lee(`${n}_espera`)
    // La cuenta entera cabe en el fichero: hasta que la bata lo tapa todo, 2,79 s.
    assert.ok(a.op / a.fr > 2.79, n)
    assert.ok(Math.abs(b.op / b.fr - 3) < 0.05, `${n}: la espera es un bucle de 3 s`)
    assert.deepEqual(a.meta.colores, b.meta.colores)
    const cara = (d: typeof a) => new Set(d.layers.map((l) => l.nm).filter((x) => /^(gorro|cabeza|tronco|brazo|mano)/.test(x)))
    assert.deepEqual(cara(a), cara(b), n)
  }
})

test('el marcador de la sala cuenta lo último que ha pasado', () => {
  const [ana, luis, bot] = [jugador('ana'), jugador('luis'), jugador('galeno', { isBot: true })]
  assert.equal(novedadEnSala([ana], [ana], 'ana'), null)
  assert.deepEqual(novedadEnSala([ana], [ana, luis], 'ana'), { quien: 'Luis', que: 'entra por la calle 2', llega: true })
  assert.deepEqual(novedadEnSala([ana, bot], [ana, luis], 'ana'), { quien: 'Luis', que: 'entra por la calle 2. Galeno le deja el sitio', llega: true })
  assert.deepEqual(novedadEnSala([ana, luis], [ana], 'ana'), { quien: 'Luis', que: 'ha salido', sale: true })
  assert.deepEqual(novedadEnSala([ana, luis], [ana, { ...luis, connected: false }], 'ana'), { quien: 'Luis', que: 'se ha desconectado' })
  assert.deepEqual(novedadEnSala([ana, { ...luis, connected: false }], [ana, luis], 'ana'), { quien: 'Luis', que: 'ha vuelto' })
  assert.equal(novedadEnSala([ana, luis], [{ ...ana, connected: false }, luis], 'ana'), null, 'de ti no se dice nada')
})

test('los bots van vestidos de quien son; una persona que se llame igual, no', () => {
  assert.equal(botDe({ bot: true, nombre: 'Ramón y Cajal' }), 'cajal')
  assert.equal(botDe({ bot: false, nombre: 'Galeno' }), undefined)
  assert.equal(aspectoDe('x', 0, 'cajal').traje?.firma, 'biceps')
  assert.equal(aspectoDe('x', 0).traje, undefined)
  // El color sigue siendo el de su calle.
  assert.equal(aspectoDe('x', 2, 'curie').equipo, EQUIPOS[2][0])
})

test('están todas las escenas del ascensor, y todos los trajes', () => {
  const trajes = JSON.parse(readFileSync('public/lottie/versus/trajes.json', 'utf8')) as Record<string, unknown>
  for (const n of ['Galeno', 'Ramón y Cajal', 'Fleming', 'Marie Curie', 'Hipócrates', 'Avicena', 'Vesalio']) assert.ok(trajes[botDe({ bot: true, nombre: n }) ?? ''], n)
  for (const n of ['urgencias', 'archivo', 'cafeteria', 'laboratorio', 'radiologia', 'biblioteca', 'quirofano', 'azotea', 'pasajero-1', 'pasajero-2', 'pasajero-3', 'elegido', 'ganador', 'graba', 'salta', 'guante', 'tarde-rodillas', 'tarde-pataleta', 'tarde-llora', 'tarde-ahogo', 'tarde-nube', 'tarde-reloj']) {
    const d = JSON.parse(readFileSync(`public/lottie/versus/ascensor/${n}.json`, 'utf8')) as { layers: unknown[]; op: number }
    assert.ok(d.layers.length > 0 && d.op > 0, n)
  }
})

test('el ascensor trae de antemano todo lo que puede salir, acabe como acabe', () => {
  const repartos = (n: number): number[][] => (n === 0 ? [[]] : Array.from({ length: n }, (_, i) => i + 1).flatMap((k) => repartos(n - k).map((r) => [k, ...r])))
  for (let n = 1; n <= 8; n++) {
    const hay = new Set(escenasPara(n))
    for (const tams of repartos(n)) {
      for (let semilla = 0; semilla < 6; semilla++) {
        let k = 0
        const grupos = tams.map((c, i) => ({ puesto: tams.length - i, gente: Array.from({ length: c }, () => ({ id: `${semilla}-${k++}`, orden: k, nombre: 'X', avatar: 1 })) }))
        for (const [, fichero] of repertorio(guionAscensor(grupos), grupos)) assert.ok(hay.has(fichero), `${n} jugadores, ${tams.join('-')}: falta ${fichero}`)
      }
    }
  }
  assert.ok(escenasPara(2).length < escenasPara(3).length && escenasPara(3).length < escenasPara(4).length)
})
