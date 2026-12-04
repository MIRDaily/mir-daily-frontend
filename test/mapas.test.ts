// Árbol del mapa mental: operaciones puras y layout.
//
//   npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computeLayout } from '@/lib/mapas/layout'
import type { MapDoc } from '@/lib/mapas/types'
import { MapFileError, parseMapFile, serializeMap } from '@/lib/mapas/json'
import {
  addChild,
  addSibling,
  childrenOf,
  createDoc,
  getRoot,
  moveNode,
  removeSubtree,
  reorderSibling,
  sanitizeDoc,
  setCategory,
} from '@/lib/mapas/tree'

test('addChild hereda la categoría del padre y cuelga de él', () => {
  let doc = createDoc('Raíz')
  const root = getRoot(doc)
  doc = setCategory(doc, root.id, 'clinica')
  const a = addChild(doc, root.id)
  assert.equal(a.doc.nodes.find((n) => n.id === a.id)?.category, 'clinica')
  assert.equal(childrenOf(a.doc, root.id).length, 1)
})

test('addChild despliega al padre plegado', () => {
  const doc = createDoc()
  const r = getRoot(doc).id
  const folded = { ...doc, nodes: doc.nodes.map((n) => ({ ...n, collapsed: true })) }
  assert.equal(addChild(folded, r).doc.nodes[0].collapsed, false)
})

test('addSibling coloca el hermano tras el subárbol del nodo', () => {
  const doc = createDoc()
  const r = getRoot(doc).id
  const a = addChild(doc, r)
  const g = addChild(a.doc, a.id)
  const s = addSibling(g.doc, a.id)
  assert.deepEqual(
    s.doc.nodes.map((n) => n.id),
    [r, a.id, g.id, s.id],
  )
  assert.equal(s.doc.nodes.find((n) => n.id === s.id)?.parentId, r)
})

test('removeSubtree borra la rama y nunca la raíz', () => {
  const doc = createDoc()
  const r = getRoot(doc).id
  const a = addChild(doc, r)
  const g = addChild(a.doc, a.id)
  assert.equal(removeSubtree(g.doc, a.id).nodes.length, 1)
  assert.equal(removeSubtree(g.doc, r).nodes.length, 3)
})

test('moveNode no permite ciclos y reparenta con su rama', () => {
  const doc = createDoc()
  const r = getRoot(doc).id
  const a = addChild(doc, r)
  const g = addChild(a.doc, a.id)
  assert.equal(moveNode(g.doc, a.id, g.id), g.doc)
  const b = addChild(g.doc, r)
  const moved = moveNode(b.doc, a.id, b.id)
  assert.equal(moved.nodes.find((n) => n.id === a.id)?.parentId, b.id)
  assert.equal(moved.nodes.find((n) => n.id === g.id)?.parentId, a.id)
})

test('reorderSibling intercambia ramas enteras', () => {
  const doc = createDoc()
  const r = getRoot(doc).id
  const a = addChild(doc, r)
  const ag = addChild(a.doc, a.id)
  const b = addChild(ag.doc, r)
  const up = reorderSibling(b.doc, b.id, -1)
  assert.deepEqual(
    childrenOf(up, r).map((n) => n.id),
    [b.id, a.id],
  )
  assert.deepEqual(
    up.nodes.map((n) => n.id),
    [r, b.id, a.id, ag.id],
  )
  const down = reorderSibling(up, b.id, 1)
  assert.deepEqual(
    down.nodes.map((n) => n.id),
    [r, a.id, ag.id, b.id],
  )
})

test('sanitizeDoc repara huérfanos, ciclos, ids repetidos y categorías raras', () => {
  const doc = sanitizeDoc({
    nodes: [
      { id: 'r', parentId: null, text: 'R', category: 'clinica' },
      { id: 'x', parentId: 'nope', text: 'huérfano', category: 'zzz' },
      { id: 'c1', parentId: 'c2', text: 'ciclo' },
      { id: 'c2', parentId: 'c1', text: 'ciclo' },
      { id: 'r', parentId: null, text: 'duplicado' },
    ],
  })
  assert.equal(doc.nodes.length, 4)
  assert.equal(doc.nodes.filter((n) => n.parentId === null).length, 1)
  assert.equal(doc.nodes.find((n) => n.id === 'x')?.category, 'general')
  const ids = new Set(doc.nodes.map((n) => n.id))
  assert.ok(doc.nodes.every((n) => n.parentId === null || ids.has(n.parentId)))
  assert.equal(sanitizeDoc(null).nodes.length, 1)
})

test('computeLayout: hijos a la derecha, sin solaparse y padre centrado', () => {
  let doc = createDoc('Raíz')
  const r = getRoot(doc).id
  for (let i = 0; i < 3; i++) doc = addChild(doc, r).doc
  doc = addChild(doc, childrenOf(doc, r)[0].id).doc
  const box = computeLayout(doc)
  const kids = childrenOf(doc, r).map((k) => box.get(k.id)!)
  const root = box.get(r)!
  assert.ok(kids.every((k) => k.x > root.x + root.w))
  const sorted = kids.slice().sort((a, b) => a.y - b.y)
  for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i].y >= sorted[i - 1].y + sorted[i - 1].h)
  const last = sorted[sorted.length - 1]
  assert.ok(Math.abs(root.y + root.h / 2 - (sorted[0].y + last.y + last.h) / 2) < 1)
})

test('computeLayout oculta los descendientes de un nodo plegado', () => {
  const doc = createDoc()
  const r = getRoot(doc).id
  const a = addChild(doc, r)
  const g = addChild(a.doc, a.id)
  const folded = { ...g.doc, nodes: g.doc.nodes.map((n) => (n.id === a.id ? { ...n, collapsed: true } : n)) }
  const box = computeLayout(folded)
  assert.ok(box.has(a.id))
  assert.ok(!box.has(g.id))
})

test('JSON: exportar e importar conserva el mapa', () => {
  let doc = createDoc('Raíz')
  const a = addChild(doc, getRoot(doc).id)
  doc = setCategory(a.doc, a.id, 'perla')
  const back = parseMapFile(serializeMap('Mi mapa', doc))
  assert.equal(back.title, 'Mi mapa')
  assert.deepEqual(back.doc, doc)
})

test('JSON: acepta un documento suelto y saca el título de la raíz', () => {
  const back = parseMapFile(JSON.stringify({ nodes: [{ id: 'r', parentId: null, text: 'Neumonía', category: 'clinica' }] }))
  assert.equal(back.title, 'Neumonía')
  assert.equal((back.doc as MapDoc).nodes[0].category, 'clinica')
})

test('JSON: rechaza basura, otros formatos y mapas vacíos', () => {
  assert.throws(() => parseMapFile('no es json'), MapFileError)
  assert.throws(() => parseMapFile('[1,2]'), MapFileError)
  assert.throws(() => parseMapFile(JSON.stringify({ format: 'otra-cosa', nodes: [] })), MapFileError)
  assert.throws(() => parseMapFile(JSON.stringify({ nodes: [] })), MapFileError)
})

test('JSON: sanea nodos rotos del archivo importado', () => {
  const back = parseMapFile(
    JSON.stringify({ nodes: [{ id: 'r', parentId: null, text: 'R' }, { id: 'x', parentId: 'no-existe', text: 'X', category: 'zzz' }] }),
  )
  const fixed = (back.doc as MapDoc).nodes.find((n) => n.id === 'x')
  assert.equal(fixed?.parentId, 'r')
  assert.equal(fixed?.category, 'general')
})

// ---- Formato grafo (el del prototipo) ------------------------------------

import {
  autoLayoutGraph,
  categoryAccent,
  categoryLabel,
  sanitizeCategoryStyles,
  styleForNode,
  naturalShape,
  newGraphDoc,
  sanitizeGraph,
  styleForCategory,
  toGraphDoc,
  treeToGraph,
} from '@/lib/mapas/graph'

function sampleTree() {
  let doc = createDoc('Neumonía')
  const r = getRoot(doc).id
  const a = addChild(doc, r)
  doc = setCategory(a.doc, a.id, 'clinica')
  const b = addChild(doc, a.id)
  const c = addChild(b.doc, r)
  return { doc: setCategory(c.doc, c.id, 'tratamiento'), r, a: a.id, b: b.id, c: c.id }
}

test('treeToGraph: un nodo y una arista por relación, con estilo por nivel', () => {
  const { doc, r, a, b } = sampleTree()
  const g = treeToGraph(doc)
  assert.equal(g.version, 2)
  assert.equal(g.nodes.length, 4)
  assert.equal(g.edges.length, 3)
  const byId = new Map(g.nodes.map((n) => [n.id, n]))
  assert.equal(byId.get(r)?.data.style.shape, 'circle')
  assert.equal(byId.get(a)?.data.style.shape, 'pill')
  assert.equal(byId.get(a)?.data.style.color, '#E8A598')
  assert.equal(byId.get(b)?.data.style.shape, 'rectangle')
  assert.equal(byId.get(b)?.data.parentId, a)
  assert.ok(g.edges.every((e) => e.type === 'animated' && e.sourceHandle === 'right' && e.targetHandle === 'left'))
})

test('treeToGraph: raíz con título largo es píldora, no círculo', () => {
  const g = treeToGraph(createDoc('Insuficiencia cardiaca crónica'))
  assert.equal(g.nodes[0].data.style.shape, 'pill')
})

test('toGraphDoc distingue árbol (posiciones provisionales) de grafo', () => {
  const { doc } = sampleTree()
  const fromTree = toGraphDoc(doc)
  assert.equal(fromTree.fromTree, true)
  const again = toGraphDoc(fromTree.doc)
  assert.equal(again.fromTree, false)
  assert.equal(again.doc.nodes.length, 4)
  assert.equal(toGraphDoc(null).doc.nodes.length, 1)
})

test('sanitizeGraph descarta aristas rotas, estilos raros y padres inexistentes', () => {
  const g = sanitizeGraph({
    version: 2,
    nodes: [
      { id: 'a', position: { x: 'no', y: 5 }, data: { label: 'A', style: { shape: 'triangulo', fontSize: 9999, color: 7 } } },
      { id: 'b', position: { x: 1, y: 2 }, data: { label: 'B', parentId: 'fantasma', category: 'perla' } },
      { id: 'a', data: { label: 'duplicado' } },
    ],
    edges: [
      { id: 'e1', source: 'a', target: 'b', data: { variant: 'zigzag', strokeWidth: 500 } },
      { id: 'e2', source: 'a', target: 'nada' },
      { id: 'e3', source: 'b', target: 'b' },
    ],
    settings: { theme: 'neon', bgStyle: 'dots' },
  })
  assert.equal(g.nodes.length, 2)
  assert.equal(g.nodes[0].position.x, 0)
  assert.equal(g.nodes[0].data.style.shape, 'rectangle')
  assert.equal(g.nodes[0].data.style.fontSize, 72)
  assert.equal(g.nodes[0].data.style.color, '#FFFFFF')
  assert.equal(g.nodes[1].data.parentId, undefined)
  assert.equal(g.nodes[1].data.category, 'perla')
  assert.equal(g.edges.length, 1)
  assert.equal(g.edges[0].data.variant, undefined)
  assert.equal(g.edges[0].data.strokeWidth, 12)
  assert.deepEqual(g.settings, { bgStyle: 'dots' })
  assert.equal(sanitizeGraph({ nodes: [] }).nodes.length, 1)
})

test('autoLayoutGraph: ordena por jerarquía, apila árboles sueltos y respeta los tamaños reales', () => {
  const g = treeToGraph(sampleTree().doc)
  const extra = newGraphDoc('Suelto')
  extra.nodes[0].id = 'suelto'
  const nodes = [...g.nodes, ...extra.nodes]
  const sizes = new Map(nodes.map((n) => [n.id, { w: 200, h: 100 }]))
  const pos = autoLayoutGraph(nodes, g.edges, (id) => sizes.get(id))
  assert.equal(pos.size, 5)
  const root = g.nodes[0].id
  const kids = g.nodes.filter((n) => n.data.parentId === root).map((n) => pos.get(n.id)!)
  assert.ok(kids.every((k) => k.x >= pos.get(root)!.x + 200))
  const ys = kids.map((k) => k.y).sort((x, y) => x - y)
  assert.ok(ys[1] - ys[0] >= 100)
  // El árbol suelto queda por debajo de todo el otro.
  const bottom = Math.max(...g.nodes.map((n) => pos.get(n.id)!.y + 100))
  assert.ok(pos.get('suelto')!.y >= bottom)
})

test('autoLayoutGraph rompe ciclos de parentId sin colgarse', () => {
  const nodes = [
    { id: 'x', data: { label: 'X', parentId: 'y' } },
    { id: 'y', data: { label: 'Y', parentId: 'x' } },
  ]
  assert.equal(autoLayoutGraph(nodes, []).size, 2)
})

test('JSON: un grafo exportado se importa igual', () => {
  const g = treeToGraph(sampleTree().doc)
  const back = parseMapFile(serializeMap('Grafo', g))
  assert.equal(back.title, 'Grafo')
  assert.equal((back.doc as typeof g).version, 2)
  assert.equal(back.doc.nodes.length, 4)
  assert.equal((back.doc as typeof g).edges.length, 3)
})

test('estilos de categoría: el color y la forma del usuario mandan sobre los de serie', () => {
  const base = treeToGraph(sampleTree().doc).nodes.find((n) => n.data.style.shape === 'pill')!.data.style
  // Macizo (píldora de nivel 1): el color va al relleno y la forma se sustituye.
  const filled = styleForCategory(base, 'diagnostico', { diagnostico: { color: '#112233', shape: 'diamond' } })
  assert.equal(filled.color, '#112233')
  assert.equal(filled.shape, 'diamond')
  assert.equal(filled.glowColor, '#112233')
  assert.equal(filled.textColor, '#FFFFFF')
  // Sin forma fijada la del nodo se respeta; de contorno: el color va al borde.
  const outlined = { ...base, borderWidth: 2, color: '#FFFFFF', textColor: '#2A2420' }
  const kept = styleForCategory(outlined, 'clinica', { clinica: { color: '#445566' } })
  assert.equal(kept.shape, 'pill')
  assert.equal(kept.borderColor, '#445566')
  assert.equal(kept.color, '#FFFFFF')
  assert.equal(kept.fontSize, base.fontSize)
  assert.equal(categoryAccent('perla'), '#D4667A')
  assert.equal(categoryAccent('perla', { perla: { color: '#000000' } }), '#000000')
})

test('sanitizeGraph limpia los estilos de categoría del usuario', () => {
  const g = sanitizeGraph({
    nodes: [{ id: 'a', data: { label: 'A' } }],
    settings: {
      categoryStyles: {
        clinica: { color: '#abc123', shape: 'circle' },
        perla: { color: 'rojo', shape: 'triangulo' },
        inventada: { color: '#ffffff' },
        general: { shape: 'pill', color: '#12345' },
      },
    },
  })
  assert.deepEqual(g.settings?.categoryStyles, {
    clinica: { color: '#abc123', shape: 'circle' },
    general: { shape: 'pill' },
  })
})

test('naturalShape: la forma de serie depende del nivel y del largo del título', () => {
  assert.equal(naturalShape(0, 'Neumonía'), 'circle')
  assert.equal(naturalShape(0, 'Insuficiencia cardiaca crónica'), 'pill')
  assert.equal(naturalShape(1, 'Clínica'), 'pill')
  assert.equal(naturalShape(3, 'Disnea'), 'rectangle')
})

test('atajos 1–7: cada dígito es una categoría, en el orden del panel', async () => {
  const { categoryForKey, categoryNumber, MAP_CATEGORY_LIST } = await import('@/lib/mapas/types')
  assert.equal(categoryForKey('1'), 'general')
  assert.equal(categoryForKey('4'), 'clinica')
  assert.equal(categoryForKey('7'), 'perla')
  assert.equal(categoryForKey('8'), null)
  assert.equal(categoryForKey('0'), null)
  assert.equal(categoryForKey('a'), null)
  assert.equal(categoryForKey('12'), null)
  for (const c of MAP_CATEGORY_LIST) assert.equal(categoryForKey(String(categoryNumber(c.id))), c.id)
})

test('sanitizeGraph conserva solo collapsed === true', () => {
  const g = sanitizeGraph({
    version: 2,
    nodes: [
      { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A', collapsed: true } },
      { id: 'b', position: { x: 0, y: 0 }, data: { label: 'B', collapsed: 'sí' } },
    ],
    edges: [],
  })
  assert.equal(g.nodes[0].data.collapsed, true)
  assert.equal('collapsed' in g.nodes[1].data, false)
})

// ---------------------------------------------------------------------------
// Ramas del editor: plegar y descendientes
// ---------------------------------------------------------------------------

import { childrenMap, descendantsOf, parentMap, syncCollapse } from '@/components/mapas/proto/utils/tree'
import type { MindMapNode } from '@/components/mapas/proto/types/node.types'
import type { MindMapEdge } from '@/components/mapas/proto/types/edge.types'

function engineNode(id: string, x: number, parentId?: string, collapsed?: boolean): MindMapNode {
  return {
    id,
    type: 'mindmap',
    position: { x, y: 0 },
    data: {
      label: id,
      style: {} as MindMapNode['data']['style'],
      isEditing: false,
      isFocused: false,
      isNew: false,
      isRemoving: false,
      ...(parentId ? { parentId } : {}),
      ...(collapsed ? { collapsed } : {}),
    },
  }
}
const engineEdge = (s: string, t: string): MindMapEdge => ({ id: `${s}-${t}`, source: s, target: t, type: 'animated' })

test('parentMap usa parentId y, si falta, la primera arista entrante', () => {
  const nodes = [engineNode('r', 0), engineNode('a', 200, 'r'), engineNode('b', 200)]
  const edges = [engineEdge('r', 'a'), engineEdge('a', 'b')]
  const p = parentMap(nodes, edges)
  assert.equal(p.get('a'), 'r')
  assert.equal(p.get('b'), 'a')
  assert.equal(p.has('r'), false)
})

test('descendantsOf no se cuelga con ciclos', () => {
  const children = new Map([['a', ['b']], ['b', ['a', 'c']]])
  assert.deepEqual([...descendantsOf(['a'], children)].sort(), ['b', 'c'])
  assert.deepEqual([...descendantsOf(['x'], childrenMap(new Map()))], [])
})

test('syncCollapse oculta la rama plegada, sus líneas y cuenta lo oculto', () => {
  const nodes = [
    engineNode('r', 0),
    engineNode('a', 300, 'r', true),
    engineNode('a1', 600, 'a'),
    engineNode('a2', 600, 'a'),
    engineNode('a11', 900, 'a1'),
    engineNode('izq', -400, 'r'),
  ]
  const edges = [engineEdge('r', 'a'), engineEdge('a', 'a1'), engineEdge('a', 'a2'), engineEdge('a1', 'a11'), engineEdge('r', 'izq')]
  syncCollapse(nodes, edges)
  const by = new Map(nodes.map((n) => [n.id, n]))
  assert.deepEqual(nodes.filter((n) => n.hidden).map((n) => n.id).sort(), ['a1', 'a11', 'a2'])
  assert.equal(!!by.get('a')!.hidden, false)
  assert.equal(by.get('a')!.data.hiddenCount, 3)
  assert.equal(by.get('a')!.data.childCount, 2)
  assert.equal(by.get('a')!.data.childSide, 'right')
  assert.equal(edges.filter((e) => e.hidden).length, 3)
  // Desplegar lo vuelve a mostrar todo.
  by.get('a')!.data.collapsed = false
  syncCollapse(nodes, edges)
  assert.equal(nodes.some((n) => n.hidden), false)
  assert.equal(by.get('a')!.data.hiddenCount, 0)
})

// ---------------------------------------------------------------------------
// Cambiar de rama varios nodos a la vez (Ctrl + arrastrar una selección)
// ---------------------------------------------------------------------------

import { outermost, reparentNodes } from '@/components/mapas/proto/utils/branches'
import { useMindMapStore } from '@/components/mapas/proto/store/mindmap.store'

/** r con cuatro hijos a la derecha (a, b, c, t, de arriba abajo); a lleva a1 → a11 y t lleva t1. */
function ramaDePrueba() {
  const at = (n: MindMapNode, y: number) => ({ ...n, position: { ...n.position, y } })
  const nodes = [
    engineNode('r', 0),
    at(engineNode('a', 300, 'r'), 0),
    at(engineNode('a1', 600, 'a'), 0),
    at(engineNode('a11', 900, 'a1'), 0),
    at(engineNode('b', 300, 'r'), 100),
    at(engineNode('c', 300, 'r'), 200),
    at(engineNode('t', 300, 'r'), 300),
    at(engineNode('t1', 600, 't'), 300),
  ]
  const edges = [
    engineEdge('r', 'a'),
    engineEdge('a', 'a1'),
    engineEdge('a1', 'a11'),
    engineEdge('r', 'b'),
    engineEdge('r', 'c'),
    engineEdge('r', 't'),
    engineEdge('t', 't1'),
  ]
  useMindMapStore.getState().load(nodes, edges)
}

test('outermost deja fuera lo seleccionado dentro de otra rama seleccionada', () => {
  const parents = new Map([['a', 'r'], ['a1', 'a'], ['a11', 'a1'], ['b', 'r']])
  assert.deepEqual(outermost(['a11', 'b', 'a'], parents).sort(), ['a', 'b'])
  assert.deepEqual(outermost(['a1', 'a11'], parents), ['a1'])
})

test('reparentNodes cuelga varias ramas a la vez, en su orden y con lo de dentro en su sitio', () => {
  ramaDePrueba()
  // c, a y a1 (que está dentro de a): cambian de padre c y a; a1 viaja con a.
  const moved = reparentNodes(['c', 'a', 'a1'], 't')
  assert.deepEqual(moved?.slice().sort(), ['a', 'a1', 'a11', 'c'])
  const { nodes, edges } = useMindMapStore.getState()
  const p = parentMap(nodes, edges)
  assert.equal(p.get('a'), 't')
  assert.equal(p.get('c'), 't')
  assert.equal(p.get('a1'), 'a')
  assert.equal(p.get('b'), 'r')
  // Una sola línea entrante por nodo: se reaprovecha la del padre anterior.
  for (const id of ['a', 'c']) assert.equal(edges.filter((e) => e.target === id).length, 1)
  // En la columna de t, debajo de t1 y en el orden que tenían (a encima de c).
  const pos = (id: string) => nodes.find((n) => n.id === id)!.position
  assert.equal(pos('a').x, pos('t1').x)
  assert.equal(pos('c').x, pos('t1').x)
  assert.ok(pos('t1').y < pos('a').y && pos('a').y < pos('c').y)
  // La rama de a se mueve entera con él.
  assert.equal(pos('a1').x - pos('a').x, 300)
  assert.equal(pos('a11').x - pos('a').x, 600)
  assert.equal(pos('a11').y, pos('a').y)
})

test('reparentNodes no hace nada si el destino está dentro de lo que se mueve o nada cambia de padre', () => {
  ramaDePrueba()
  assert.equal(reparentNodes(['b', 'a'], 'a11'), null)
  assert.equal(reparentNodes(['t1'], 't'), null)
  assert.equal(reparentNodes(['b'], 'no-existe'), null)
  const p = parentMap(useMindMapStore.getState().nodes, useMindMapStore.getState().edges)
  assert.equal(p.get('a'), 'r')
  assert.equal(p.get('b'), 'r')
})

test('reparentNodes recoloca con el grupo lo que ya colgaba del destino', () => {
  ramaDePrueba()
  // t1 ya es de t; b no: pasa b y t1 se coloca con él, sin duplicar su línea.
  const moved = reparentNodes(['t1', 'b'], 't')
  assert.deepEqual(moved?.slice().sort(), ['b', 't1'])
  const { nodes, edges } = useMindMapStore.getState()
  assert.equal(parentMap(nodes, edges).get('b'), 't')
  assert.equal(edges.filter((e) => e.target === 't1').length, 1)
})

// ---------------------------------------------------------------------------
// Tutorial interactivo
// ---------------------------------------------------------------------------

import { LESSONS } from '@/components/mapas/tutorial/lessons'
import { LESSON_IDS, TOTAL_LESSONS } from '@/components/mapas/tutorial/progress'
import { PRACTICE_IDS, PRACTICE_MAP } from '@/lib/mapas/tutorial/practiceMap'

test('el tutorial: total de lecciones al día, ids únicos y mapa de práctica válido', () => {
  assert.equal(TOTAL_LESSONS, LESSONS.length)
  assert.deepEqual([...LESSON_IDS], LESSONS.map((l) => l.id))
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length)
  for (const l of LESSONS) {
    assert.ok(l.intro.length > 0, `${l.id} sin introducción`)
    assert.equal(new Set(l.tasks.map((t) => t.id)).size, l.tasks.length, `${l.id}: tareas repetidas`)
  }
  // Las demostraciones señalan nodos por id: tienen que existir en el mapa de práctica.
  const ids = new Set(PRACTICE_MAP.nodes.map((n) => n.id))
  for (const id of [...Object.values(PRACTICE_IDS), 'eti-2', 'cli-1']) assert.ok(ids.has(id), `falta ${id}`)
  assert.equal(sanitizeDoc(PRACTICE_MAP).nodes.length, PRACTICE_MAP.nodes.length)
})

// ---------------------------------------------------------------------------
// Categorías editables por completo
// ---------------------------------------------------------------------------

test('categorías: se sanean todos los ajustes y se descarta lo inválido', () => {
  const out = sanitizeCategoryStyles({
    clinica: {
      label: '  Cuadro clínico  ',
      fill: '#112233',
      border: 'rojo',
      borderWidth: 99,
      textColor: '#FFF',
      fontFamily: 'Caveat',
      fontSize: 3,
      shape: 'diamond',
    },
    inventada: { color: '#000000' },
    perla: { color: 'no' },
  })
  assert.deepEqual(out.clinica, {
    label: 'Cuadro clínico',
    fill: '#112233',
    borderWidth: 8,
    textColor: '#FFF',
    fontFamily: 'Caveat',
    fontSize: 8,
    shape: 'diamond',
  })
  assert.equal(out.perla, undefined)
  assert.equal(categoryLabel('clinica', out), 'Cuadro clínico')
  assert.equal(categoryLabel('perla', out), 'Perla MIR')
})

test('categorías: relleno, borde y fuente se aplican y, al quitarlos, vuelven a lo natural', () => {
  const natural = styleForNode(2, 'clinica', 'Disnea')
  const prev = { fill: '#112233', border: '#445566', borderWidth: 4, fontFamily: 'Caveat', fontSize: 20 }
  const styled = styleForCategory(natural, 'clinica', { clinica: prev })
  assert.equal(styled.color, '#112233')
  assert.equal(styled.borderColor, '#445566')
  assert.equal(styled.borderWidth, 4)
  assert.equal(styled.fontFamily, 'Caveat')
  assert.equal(styled.fontSize, 20)
  // Se quita todo: cada campo vuelve al del estilo natural del nodo.
  const back = styleForCategory(styled, 'clinica', {}, { prev, natural })
  assert.equal(back.color, natural.color)
  assert.equal(back.borderWidth, natural.borderWidth)
  assert.equal(back.fontFamily, natural.fontFamily)
  assert.equal(back.fontSize, natural.fontSize)
})

// ---------------------------------------------------------------------------
// Exportación (PDF vectorial / PNG): texto, rutas y reparto en hojas
// ---------------------------------------------------------------------------

import { parseLabel, plainText } from '@/lib/mapas/export/richtext'
import { wrapParagraphs } from '@/lib/mapas/export/layout'
import { parsePath, type Section, type SceneNode } from '@/lib/mapas/export/scene'
import { planPages } from '@/lib/mapas/export/pages'
import { parseColor } from '@/lib/mapas/export/color'
import { applyInk } from '@/lib/mapas/export/print'

test('export: el texto con formato se separa en tramos y párrafos', () => {
  const p = parseLabel('Hola <b>mundo <i>feliz</i></b><br>segunda &amp; línea<div>tercera</div>')
  assert.equal(p.length, 3)
  assert.deepEqual(p[0].map((r) => [r.text, !!r.bold, !!r.italic]), [['Hola ', false, false], ['mundo ', true, false], ['feliz', true, true]])
  assert.equal(p[1][0].text, 'segunda & línea')
  assert.equal(plainText('<b>a</b> <i>b</i>'), 'a b')
})

test('export: el texto se parte por palabras según el ancho', () => {
  const measure = (t: string) => t.length * 10
  const lines = wrapParagraphs(parseLabel('uno dos tres cuatro'), 90, { family: 'Lexend', size: 10 }, measure)
  assert.deepEqual(lines.map((l) => l.runs.map((r) => r.text).join('')), ['uno dos', 'tres', 'cuatro'])
  // Una palabra más larga que la línea se parte por letras en vez de salirse.
  const long = wrapParagraphs(parseLabel('abcdefghijkl'), 50, { family: 'Lexend', size: 10 }, measure)
  assert.ok(long.length >= 2 && long.every((l) => l.width <= 50))
})

test('export: la ruta SVG se lee en absoluto (M, L, C, Q y relativos)', () => {
  assert.deepEqual(parsePath('M 183 270 C 263.5 270, 212.5 22, 293 22'), [['M', 183, 270], ['C', 263.5, 270, 212.5, 22, 293, 22]])
  assert.deepEqual(parsePath('M10 10 l5 5 h5 v-5'), [['M', 10, 10], ['L', 15, 15], ['L', 20, 15], ['L', 20, 10]])
  assert.deepEqual(parseColor('rgb(110, 155, 197)'), { r: 110, g: 155, b: 197, a: 1 })
  assert.equal(parseColor('#FFF').g, 255)
})

function boxNode(id: string, x: number, y: number): SceneNode {
  return { id, parentId: null, x, y, w: 160, h: 50, shape: 'rectangle', fill: '#fff', stroke: '#000', strokeWidth: 1, textColor: '#000', fontFamily: 'Lexend', fontSize: 14, align: 'center', paragraphs: [[{ text: id }]] }
}

test('export: reparto en hojas (una hoja, mosaico a tamaño real y una por parte)', () => {
  const small: Section = { title: '', nodes: [boxNode('a', 0, 0), boxNode('b', 300, 200)], edges: [] }
  // Un mapa grande y denso: una fila de nodos cada 150 px en diagonal.
  const big: Section = { title: '', nodes: Array.from({ length: 21 }, (_, i) => boxNode('n' + i, i * 150, i * 100)), edges: [] }
  const base = { paper: 'a4' as const, orientation: 'auto' as const, withTitle: true }
  const one = planPages([small], { ...base, distribution: 'fit' })
  assert.equal(one.length, 1)
  assert.ok(one[0].scale <= 1.4 + 1e-9)
  const tiles = planPages([big], { ...base, distribution: 'tiles' })
  assert.ok(tiles.length > 4)
  assert.ok(tiles.every((p) => p.scale === 0.75 && p.tile))
  // Las hojas contiguas se solapan (para poder pegarlas) y cubren todo el mapa.
  const xs = tiles.filter((p) => p.tile!.row === 0).map((p) => p.region.x)
  const reach = tiles.filter((p) => p.tile!.row === 0).at(-1)!.region
  assert.ok(xs[1] < xs[0] + tiles[0].region.w)
  void reach
  assert.ok(Math.max(...tiles.map((p) => p.region.x + p.region.w)) >= 3000 + 160 - 1)
  const parts = planPages([small, { ...small, title: 'Rama' }], { ...base, distribution: 'fit' })
  assert.equal(parts.length, 2)
})

// ---------------------------------------------------------------------------
// Lista de mapas: miniatura y texto buscable
// ---------------------------------------------------------------------------

import { searchable, summarizeDoc } from '@/lib/mapas/summary'

test('lista: la miniatura y el texto salen del propio documento', () => {
  const s = summarizeDoc(PRACTICE_MAP)
  assert.ok(s.thumb && s.thumb.nodes.length === PRACTICE_MAP.nodes.length)
  assert.equal(s.thumb!.edges.length, PRACTICE_MAP.nodes.length - 1)
  assert.ok(s.text.includes('insuficiencia cardiaca') && s.text.includes('peptidos natriureticos'))
  assert.ok(summarizeDoc({ nope: true }).thumb!.nodes.length >= 1) // un documento ilegible se repara, no rompe la lista
  assert.equal(searchable('<b>Diagnóstico</b>&nbsp;ÓPTICO'), 'diagnostico optico')
})

test('export: ahorro de tinta quita los rellenos y deja contornos legibles', () => {
  const solid: SceneNode = { ...boxNode('a', 0, 0), fill: '#9B86BD', stroke: '#9B86BD', strokeWidth: 0, textColor: '#FFFFFF' }
  const outlined: SceneNode = { ...boxNode('b', 0, 0), fill: '#FFFFFF', stroke: '#E8A598', strokeWidth: 2, textColor: '#2A2420' }
  const section: Section = {
    title: '',
    nodes: [solid, outlined],
    edges: [{ id: 'e', source: 'a', target: 'b', cmds: [], color: '#F0F0F0', width: 1.8, dash: null }],
  }
  const save = applyInk(section, 'save')
  assert.equal(save.nodes[0].fill, '#FFFFFF')
  assert.equal(save.nodes[0].stroke, '#9B86BD')
  assert.ok(save.nodes[0].strokeWidth >= 1.6)
  assert.equal(save.nodes[0].textColor, '#2A2420') // la letra blanca sobre blanco no se leería
  assert.equal(save.nodes[1].stroke, '#E8A598')
  assert.equal(save.edges[0].color, '#7D8A96') // una línea casi blanca se oscurece
  const bw = applyInk(section, 'gray')
  assert.ok(/^#([0-9a-f]{2})\1\1$/.test(bw.nodes[0].stroke) && /^#([0-9a-f]{2})\1\1$/.test(bw.nodes[0].textColor))
  assert.equal(applyInk(section, 'color'), section)
})

// ---- Margen entre bloques y mapa en abanico (IA de mapas) ----

function mapaDeBloques(n: number): { doc: MapDoc; raiz: string } {
  let doc = createDoc('Tema')
  const raiz = getRoot(doc).id
  for (let i = 0; i < n; i++) {
    const b = addChild(doc, raiz)
    doc = b.doc
    doc = addChild(doc, b.id).doc
    doc = addChild(doc, b.id).doc
  }
  return { doc, raiz }
}

test('computeLayout: depthGaps separa más los hijos de la raíz que los del resto', () => {
  const { doc, raiz } = mapaDeBloques(4)
  const plano = computeLayout(doc)
  const aireado = computeLayout(doc, { depthGaps: [60, 22] })
  const huecoEntre = (box: Map<string, { y: number; h: number }>, ids: string[]) => {
    const s = ids.map((id) => box.get(id)!).sort((a, b) => a.y - b.y)
    return s[1].y - (s[0].y + s[0].h)
  }
  const bloques = childrenOf(doc, raiz).map((b) => b.id)
  assert.ok(huecoEntre(aireado, bloques) > huecoEntre(plano, bloques) + 40)
  // Los nietos (hijos de un bloque) también ganan algo, pero menos que los bloques.
  const nietos = childrenOf(doc, bloques[0]).map((b) => b.id)
  const extraNietos = huecoEntre(aireado, nietos) - huecoEntre(plano, nietos)
  assert.ok(extraNietos > 0 && extraNietos < 40)
})

test('computeLayout: twoSidedFrom abre el mapa a ambos lados, equilibrado y sin solapes', () => {
  const { doc, raiz } = mapaDeBloques(10)
  const caja = computeLayout(doc, { depthGaps: [60, 22], twoSidedFrom: 8 })
  const r = caja.get(raiz)!
  const bloques = childrenOf(doc, raiz).map((b) => caja.get(b.id)!)
  const derecha = bloques.filter((b) => b.x >= r.x + r.w)
  const izquierda = bloques.filter((b) => b.x + b.w <= r.x)
  assert.equal(derecha.length + izquierda.length, 10)
  assert.ok(derecha.length >= 3 && izquierda.length >= 3)
  // Orden de lectura: los primeros bloques a la derecha, el resto a la izquierda.
  const ids = childrenOf(doc, raiz).map((b) => b.id)
  assert.ok(ids.slice(0, derecha.length).every((id) => caja.get(id)!.x >= r.x + r.w))
  // Ninguna caja se pisa con otra.
  const todas = [...caja.values()]
  for (let i = 0; i < todas.length; i++) {
    for (let j = i + 1; j < todas.length; j++) {
      const a = todas[i]
      const b = todas[j]
      const solapa = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
      assert.ok(!solapa, `solape entre ${i} y ${j}`)
    }
  }
  // Los hijos de un bloque de la izquierda quedan aún más a la izquierda.
  const bi = childrenOf(doc, raiz).find((b) => caja.get(b.id)!.x + caja.get(b.id)!.w <= r.x)!
  const hijoDeIzquierda = caja.get(childrenOf(doc, bi.id)[0].id)!
  assert.ok(hijoDeIzquierda.x + hijoDeIzquierda.w <= caja.get(bi.id)!.x)
})

test('computeLayout: con pocos bloques, o sin la opción, todo sigue a la derecha', () => {
  const pocos = mapaDeBloques(5)
  const a = computeLayout(pocos.doc, { twoSidedFrom: 8 })
  const r = a.get(pocos.raiz)!
  assert.ok(childrenOf(pocos.doc, pocos.raiz).every((b) => a.get(b.id)!.x >= r.x + r.w))
  const muchos = mapaDeBloques(12)
  const b = computeLayout(muchos.doc)
  const rb = b.get(muchos.raiz)!
  assert.ok(childrenOf(muchos.doc, muchos.raiz).every((k) => b.get(k.id)!.x >= rb.x + rb.w))
})

// ---------------------------------------------------------------------------
// Saneado del HTML de los nodos (XSS al importar o abrir un mapa ajeno)
// ---------------------------------------------------------------------------

import { sanitizeLabelHtml } from '@/lib/mapas/labelHtml'

test('sanitizeLabelHtml: lo que deja el editor sale igual', () => {
  const tal = [
    'Neumonía',
    '<b>Negrita</b> y <i>cursiva</i>',
    '<u>sub</u><strike>tachado</strike><s>s</s><strong>f</strong><em>e</em>',
    'Línea 1<br>Línea 2',
    '<div>Uno</div><div><br></div><div>Dos</div>',
    'a&nbsp;b &amp; c &lt;d&gt;',
    '<span style="font-weight: normal">x</span>',
    '<b><i>anidado</i></b>',
  ]
  for (const html of tal) assert.equal(sanitizeLabelHtml(html), html)
  assert.equal(sanitizeLabelHtml(''), '')
})

test('sanitizeLabelHtml: fuera eventos, scripts, URLs y etiquetas peligrosas', () => {
  const ataques = [
    '<img src=x onerror=alert(1)>',
    '<script>alert(1)</script>',
    '<svg onload=alert(1)><circle/></svg>',
    '<iframe src="javascript:alert(1)"></iframe>',
    '<a href="javascript:alert(1)">pulsa</a>',
    '<b onclick="alert(1)">x</b>',
    '<b/onmouseover=alert(1)>x</b>',
    '<div style="background-image: url(javascript:alert(1))">x</div>',
    '<span style="width: expression(alert(1))">x</span>',
    '<span style="color: red; background: url(//evil)">x</span>',
    '<span style="position: fixed; top: 0">x</span>',
    '<<script>alert(1)//<</script>',
    '<!--<img src=x onerror=alert(1)>-->',
    '<b title="<img src=x onerror=alert(1)>">x</b>',
    '<style>*{background:url(//evil)}</style>',
    '<object data="x"></object><embed src="x"><form action="x"><input onfocus=alert(1) autofocus>',
    '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
    '<b style="color: &quot;red&quot;; behavior: url(x.htc)">x</b>',
  ]
  for (const html of ataques) {
    const out = sanitizeLabelHtml(html)
    assert.doesNotMatch(out, /<(?!\/?(b|i|u|s|em|strong|strike|del|span|sub|sup|div|p|br)[ >])/i, out)
    assert.doesNotMatch(out, /\son\w+\s*=|javascript:|url\(|expression|position/i, out)
    assert.equal(sanitizeLabelHtml(out), out, 'idempotente')
  }
  // Se queda el texto visible; el contenido de <script>/<style> no.
  assert.equal(sanitizeLabelHtml('<a href="javascript:x">pulsa</a>'), 'pulsa')
  assert.equal(sanitizeLabelHtml('a<script>alert(1)</script>b'), 'ab')
  assert.equal(sanitizeLabelHtml('<b onclick="alert(1)">x</b>'), '<b>x</b>')
  assert.equal(sanitizeLabelHtml('<span style="color: red; background: url(//evil)">x</span>'), '<span style="color: red">x</span>')
})

test('sanitizeLabelHtml: escapa el texto suelto y cierra lo que queda abierto', () => {
  assert.equal(sanitizeLabelHtml('FEVI < 40% y > 2'), 'FEVI &lt; 40% y &gt; 2')
  assert.equal(sanitizeLabelHtml('<b>sin cerrar'), '<b>sin cerrar</b>')
  assert.equal(sanitizeLabelHtml('x</b></div>'), 'x')
  assert.equal(sanitizeLabelHtml('<b><i>x</b>y'), '<b><i>x</i></b>y')
  assert.equal(sanitizeLabelHtml('R&D'), 'R&amp;D')
  // Lo pegado de otras webs: bloques a <div>, estilos de texto razonables, comillas a simples.
  assert.equal(sanitizeLabelHtml('<ul><li>a</li><li>b</li></ul>'), '<div>a</div><div>b</div>')
  assert.equal(
    sanitizeLabelHtml('<span style="font-family: &quot;Times New Roman&quot;; color: rgb(10, 20, 30);">t</span>'),
    `<span style="font-family: 'Times New Roman'; color: rgb(10, 20, 30)">t</span>`,
  )
})

test('sanitizeGraph, treeToGraph y la importación sanean los labels', () => {
  const evil = '<img src=x onerror=alert(1)><b>Hola</b>'
  const g = sanitizeGraph({
    version: 2,
    nodes: [{ id: 'a', position: { x: 0, y: 0 }, data: { label: evil } }],
    edges: [],
  })
  assert.equal(g.nodes[0].data.label, '<b>Hola</b>')

  const t = treeToGraph({ version: 1, nodes: [{ id: 'r', parentId: null, text: evil, category: 'general' }] })
  assert.equal(t.nodes[0].data.label, '<b>Hola</b>')

  const file = serializeMap('x', {
    version: 2,
    nodes: [{ id: 'a', type: 'mindmap', position: { x: 0, y: 0 }, data: { label: evil, style: newGraphDoc().nodes[0].data.style } }],
    edges: [],
  })
  const imported = parseMapFile(file).doc as { nodes: { data: { label: string } }[] }
  assert.equal(imported.nodes[0].data.label, '<b>Hola</b>')
  // Al abrir un árbol importado (o guardado) también.
  const tree = parseMapFile(JSON.stringify({ nodes: [{ id: 'r', parentId: null, text: evil }] })).doc
  assert.equal(toGraphDoc(tree).doc.nodes[0].data.label, '<b>Hola</b>')
})

// ---- Nodo tabla -----------------------------------------------------------

import {
  cleanCell,
  insertColumn,
  insertRow,
  moveColumn,
  moveRow,
  removeColumn,
  removeRow,
  sanitizeTable,
  setCell,
  tableGeometry,
  tableToLabel,
  TABLE_GEOMETRY,
  TABLE_LIMITS,
  type MapTable,
} from '@/lib/mapas/table'
import { estimateTableSize } from '@/lib/mapas/layout'

const TABLA: MapTable = {
  title: 'Gota frente a pseudogota',
  columns: ['', 'Gota', 'Pseudogota'],
  rows: [
    ['Cristal', 'Urato monosódico', 'Pirofosfato cálcico'],
    ['Birrefringencia', 'Negativa', 'Positiva débil'],
  ],
}

test('tabla: celdas en texto plano (sin HTML ni invisibles), acotadas y con pocos saltos', () => {
  assert.equal(cleanCell('<img src=x onerror=alert(1)>Urato <b>monosódico</b>'), 'Urato monosódico')
  assert.equal(cleanCell('a​b‮c\u{E0041}'), 'abc')
  assert.equal(cleanCell('a\tb   c'), 'a b c')
  assert.equal(cleanCell('1\n\n\n2\n3\n4\n5'), '1\n2\n3\n4 5')
  assert.equal(cleanCell(42), '42')
  assert.equal(cleanCell({ x: 1 }), '')
  assert.equal(cleanCell('x'.repeat(500)).length, TABLE_LIMITS.maxCell)
})

test('tabla: sanitizeTable arregla filas irregulares, acota y rechaza lo que no es tabla', () => {
  const t = sanitizeTable({
    title: '<script>x</script>Título',
    columns: ['A', 'B', 'C'],
    rows: [['1'], ['1', '2', '3', '4', '5'], 'basura', [{ o: 1 }, 7, null]],
  })!
  assert.equal(t.title, 'Título')
  assert.deepEqual(t.rows, [['1', '', ''], ['1', '2', '3 / 4 / 5'], ['', '', ''], ['', '7', '']])
  assert.equal(sanitizeTable(null), null)
  assert.equal(sanitizeTable({ columns: [] }), null)
  assert.equal(sanitizeTable({ columns: 'A|B' }), null)
  const grande = sanitizeTable({
    columns: Array.from({ length: 20 }, (_, i) => `C${i}`),
    rows: Array.from({ length: 100 }, () => Array.from({ length: 20 }, () => 'x'.repeat(100))),
  })!
  assert.equal(grande.columns.length, TABLE_LIMITS.maxColumns)
  assert.ok(grande.rows.length <= TABLE_LIMITS.maxRows)
  assert.ok(grande.rows.flat().join('').length <= TABLE_LIMITS.maxTotal)
})

test('tabla: el label es una copia segura en texto (título, cabecera y filas)', () => {
  const l = tableToLabel({ title: 'A <b> & C', columns: ['x', 'y'], rows: [['1 < 2', 'línea\notra']] })
  assert.equal(l, '<b>A &lt;b&gt; &amp; C</b><br>x | y<br>1 &lt; 2 | línea otra')
  assert.equal(sanitizeLabelHtml(l), l)
  const larga = tableToLabel({ title: 'T', columns: ['a'], rows: Array.from({ length: 40 }, () => ['z'.repeat(150)]) })
  assert.ok(larga.length <= 4000 && larga.endsWith('…'))
})

test('tabla: insertar, borrar y mover filas y columnas', () => {
  let t = insertRow(TABLA, 1)
  assert.deepEqual(t.rows[1], ['', '', ''])
  t = moveRow(t, 2, -1)
  assert.equal(t.rows[1][0], 'Birrefringencia')
  t = removeRow(t, 2)
  assert.equal(t.rows.length, 2)
  t = insertColumn(t, 1)
  assert.deepEqual(t.columns, ['', '', 'Gota', 'Pseudogota'])
  assert.ok(t.rows.every((r) => r.length === 4))
  t = moveColumn(removeColumn(t, 1), 2, -1)
  assert.deepEqual(t.columns, ['', 'Pseudogota', 'Gota'])
  assert.equal(t.rows[0][1], 'Pirofosfato cálcico')
  assert.equal(removeColumn({ title: '', columns: ['a'], rows: [] }, 0).columns.length, 1)
  assert.equal(setCell(t, -1, 0, '<i>Rasgo</i>').columns[0], 'Rasgo')
  // Los límites no se pasan.
  const llena = { title: '', columns: Array(TABLE_LIMITS.maxColumns).fill('c'), rows: [] }
  assert.equal(insertColumn(llena, 0), llena)
})

test('tabla: geometría con ancho máximo, columnas mínimas y filas que crecen con el texto', () => {
  const g = tableGeometry(TABLA)
  assert.equal(g.colW.length, 3)
  assert.equal(g.rowH.length, 3)
  assert.ok(g.width >= TABLE_GEOMETRY.minWidth && g.width <= TABLE_GEOMETRY.maxWidth)
  const ancha = tableGeometry({ title: 'T', columns: ['a', 'b', 'c', 'd', 'e', 'f'], rows: [Array(6).fill('palabra '.repeat(30))] })
  assert.ok(ancha.width <= TABLE_GEOMETRY.maxWidth + 0.5)
  assert.ok(ancha.colW.every((w) => w >= TABLE_GEOMETRY.minCol - 0.5))
  assert.ok(ancha.rowH[1] > ancha.rowH[0] * 3, 'la fila con mucho texto es más alta')
  const size = estimateTableSize(TABLA)
  assert.ok(size.w > 100 && size.h > 60)
})

test('tabla: árbol v1 → grafo (estilo de contorno, label de copia) y el layout la mide', () => {
  const tree = {
    version: 1 as const,
    nodes: [
      { id: 'r', parentId: null, text: 'Microcristales', category: 'general' as const },
      { id: 't', parentId: 'r', text: 'Gota frente a pseudogota', category: 'diagnostico' as const, table: { columns: TABLA.columns, rows: TABLA.rows } },
    ],
  }
  const doc = sanitizeDoc(tree)
  assert.equal(doc.nodes[1].table?.title, 'Gota frente a pseudogota')
  const g = treeToGraph(doc)
  const n = g.nodes.find((x) => x.id === 't')!
  assert.deepEqual(n.data.table?.rows, TABLA.rows)
  assert.equal(n.data.label, tableToLabel(n.data.table!))
  // Aunque cuelgue de la raíz (nivel 1), contorno del color de la categoría y no relleno macizo.
  assert.equal(n.data.style.borderWidth, 2)
  assert.equal(n.data.style.color, '#FFFFFF')
  const boxes = computeLayout(doc)
  assert.ok((boxes.get('t')?.w ?? 0) > 200, 'la caja de la tabla es la de la tabla, no la de su título')
  // La raíz nunca es una tabla.
  const raiz = sanitizeDoc({ nodes: [{ id: 'r', parentId: null, text: 'x', table: TABLA }] })
  assert.equal(raiz.nodes[0].table, undefined)
})

test('tabla: sanitizeGraph regenera el label desde la tabla y descarta tablas rotas', () => {
  const style = newGraphDoc().nodes[0].data.style
  const g = sanitizeGraph({
    version: 2,
    nodes: [
      { id: 'a', position: { x: 0, y: 0 }, data: { label: '<img src=x onerror=alert(1)>mentira', style, table: TABLA } },
      { id: 'b', position: { x: 0, y: 0 }, data: { label: 'Texto', style, table: { columns: 'roto' } } },
    ],
    edges: [],
  })
  assert.equal(g.nodes[0].data.label, tableToLabel(TABLA))
  assert.equal(g.nodes[1].data.table, undefined)
  assert.equal(g.nodes[1].data.label, 'Texto')
})

test('tabla: exportar e importar JSON la conserva; un mapa sin tablas no cambia', () => {
  const style = newGraphDoc().nodes[0].data.style
  const doc = {
    version: 2 as const,
    nodes: [
      { id: 'r', type: 'mindmap' as const, position: { x: 0, y: 0 }, data: { label: 'Raíz', style } },
      { id: 't', type: 'mindmap' as const, position: { x: 300, y: 0 }, data: { label: tableToLabel(TABLA), style, parentId: 'r', table: TABLA } },
    ],
    edges: [],
  }
  const back = parseMapFile(serializeMap('Mapa', doc)).doc as typeof doc
  assert.deepEqual(back.nodes[1].data.table, TABLA)
  // Un grafo sin tablas sale idéntico (no se re-guarda ningún mapa existente por esto).
  const sinTablas = { version: 2 as const, nodes: [doc.nodes[0]], edges: [] }
  assert.deepEqual(sanitizeGraph(sinTablas), sinTablas)
})

test('tabla: la lista la cuenta, la dibuja y encuentra el texto de sus celdas', () => {
  const style = newGraphDoc().nodes[0].data.style
  const s = summarizeDoc({
    version: 2,
    nodes: [
      { id: 'r', type: 'mindmap', position: { x: 0, y: 0 }, data: { label: 'Raíz', style } },
      { id: 't', type: 'mindmap', position: { x: 300, y: 0 }, data: { label: 'x', style, parentId: 'r', table: TABLA } },
    ],
    edges: [],
  })
  assert.equal(s.tables, 1)
  assert.ok(s.text.includes('pirofosfato calcico'))
  const thumb = s.thumb!.nodes.find((n) => n.table)!
  assert.equal(thumb.table!.lines.length, 3)
})

// ---- Exportar una tabla (PDF/PNG comparten drawPage) ------------------------

import { drawPage, type Painter } from '@/lib/mapas/export/draw'

function recordingPainter() {
  const texts: { str: string; x: number; y: number; color: string; bold?: boolean }[] = []
  const shapes: { fill: string | null; stroke: string | null }[] = []
  let paths = 0
  const p: Painter = {
    measure: (text, font) => text.length * font.size * 0.55,
    beginPage() {},
    save() {},
    restore() {},
    clipRect() {},
    shape(_k, _r, fill, stroke) {
      shapes.push({ fill, stroke })
    },
    path(cmds) {
      for (const c of cmds) for (const v of c.slice(1)) assert.ok(Number.isFinite(v as number))
      paths += 1
    },
    text(str, x, y, font) {
      texts.push({ str, x, y, color: font.color, bold: font.bold })
    },
  }
  return { p, texts, shapes, paths: () => paths }
}

function tableSection(): Section {
  const g = tableGeometry(TABLA)
  return {
    title: '',
    edges: [],
    nodes: [
      {
        id: 't',
        parentId: null,
        x: 100,
        y: 50,
        w: g.width,
        h: g.height,
        shape: 'rectangle',
        fill: '#FFFFFF',
        stroke: '#D9A441',
        strokeWidth: 2,
        textColor: '#2A2420',
        fontFamily: 'Lexend',
        fontSize: 14,
        align: 'center',
        paragraphs: [],
        table: { ...TABLA, solid: true },
      },
    ],
  }
}

const PAGE_OPTS = { background: null, mapTitle: 'M', withTitle: false, bare: true, dateLabel: '', pageNo: 1, pageCount: 1, ink: '#000', muted: '#999' }

test('exportar: la tabla sale con todas sus celdas, dentro de su caja, con rejilla y franja', () => {
  const section = tableSection()
  const n = section.nodes[0]
  const page = { section, region: { x: 0, y: 0, w: 1000, h: 1000 }, scale: 1, w: 1000, h: 1000, area: { x: 0, y: 0, w: 1000, h: 1000 }, clip: false }
  const rec = recordingPainter()
  drawPage(rec.p, page, PAGE_OPTS)
  const all = rec.texts.map((t) => t.str).join(' ')
  for (const cell of [TABLA.title, ...TABLA.columns, ...TABLA.rows.flat()].filter(Boolean)) {
    for (const word of cell.split(' ')) assert.ok(all.includes(word), `falta «${word}» en «${all}»`)
  }
  for (const t of rec.texts) {
    assert.ok(t.x >= n.x && t.x <= n.x + n.w, `x fuera de la caja: ${t.str}`)
    assert.ok(t.y >= n.y && t.y <= n.y + n.h, `y fuera de la caja: ${t.str}`)
  }
  // Franja del título con el color de la categoría y título legible sobre ella (sobre el amarillo
  // de «Diagnóstico», oscuro; como en pantalla); cabecera en negrita.
  assert.ok(rec.shapes.some((s) => s.fill === '#D9A441'))
  assert.equal(rec.texts.find((t) => t.str.startsWith('Gota'))?.color, '#2A2420')
  assert.ok(rec.texts.find((t) => t.str === 'Pseudogota')?.bold)
  assert.ok(rec.paths() >= 2 + 3, 'rayas entre filas y entre columnas')
})

test('exportar con ahorro de tinta: la tabla pierde la franja rellena y el título va en color', () => {
  const section = applyInk(tableSection(), 'save')
  assert.equal(section.nodes[0].table?.solid, false)
  const page = { section, region: { x: 0, y: 0, w: 1000, h: 1000 }, scale: 1, w: 1000, h: 1000, area: { x: 0, y: 0, w: 1000, h: 1000 }, clip: false }
  const rec = recordingPainter()
  drawPage(rec.p, page, PAGE_OPTS)
  assert.ok(!rec.shapes.some((s) => s.fill && s.fill !== '#FFFFFF'), 'sin rellenos de color')
  assert.equal(rec.texts.find((t) => t.str.startsWith('Gota'))?.color, '#D9A441')
})

test('tabla: cabecera sin la celda de la esquina → se añade y las columnas no se corren', () => {
  const t = sanitizeTable({
    columns: ['UMS', 'PPCD', 'HA', 'OXCA'],
    rows: [
      ['Forma del cristal', 'Aguja', 'Romboidal pequeño', 'Muy pequeños', 'Bipiramidal'],
      ['Birrefringencia', 'Muy negativa', 'Débil positiva', 'No', 'Muy positiva'],
    ],
  })!
  assert.deepEqual(t.columns, ['', 'UMS', 'PPCD', 'HA', 'OXCA'])
  assert.deepEqual(t.rows[1], ['Birrefringencia', 'Muy negativa', 'Débil positiva', 'No', 'Muy positiva'])
  // Con la esquina ya puesta (o una sola fila larga entre varias), no se toca.
  assert.deepEqual(sanitizeTable({ columns: ['', 'A'], rows: [['x', '1'], ['y', '2']] })!.columns, ['', 'A'])
})

// ---- Tablas de PDF leídas con su estructura (extract/tablasPdf.ts) ---------------------------

import { cajasDibujadas, componerTexto, detectarTablas, type CodigosPdf, type ItemTexto } from '@/lib/mapas/ia/extract/tablasPdf'

const OPS_PDF: CodigosPdf = {
  save: 10, restore: 11, transform: 12, constructPath: 91, paintFormXObjectBegin: 74, paintFormXObjectEnd: 75,
  setFillRGBColor: 59, fill: 22, eoFill: 23, fillStroke: 24, eoFillStroke: 25, closeFillStroke: 26, closeEOFillStroke: 27,
  stroke: 20, closeStroke: 21,
}

/** Ruta de pdf.js 5 con rectángulos (moveTo, 3 lineTo, closePath). */
function rutaDe(rects: [number, number, number, number][]): number[] {
  const out: number[] = []
  for (const [x, y, w, h] of rects) out.push(0, x, y, 1, x + w, y, 1, x + w, y + h, 1, x, y + h, 4)
  return out
}

/** Página con unos rectángulos rellenos (en un formulario desplazado, como en AMIR). */
function pagina(rects: [number, number, number, number][], color = '#e3e3e3') {
  return {
    fnArray: [OPS_PDF.paintFormXObjectBegin, OPS_PDF.save, OPS_PDF.transform, OPS_PDF.setFillRGBColor, OPS_PDF.constructPath, OPS_PDF.restore, OPS_PDF.paintFormXObjectEnd],
    argsArray: [[[1, 0, 0, 1, 0, 0], [0, 0, 600, 800]], null, [1, 0, 0, 1, 10, 20], [color], [OPS_PDF.fill, [rutaDe(rects)], null], null, null],
  }
}

const texto = (str: string, x: number, y: number, w = str.length * 4, h = 8): ItemTexto => ({ str, transform: [h, 0, 0, h, x, y], width: w, height: h })

// Rejilla 3×3 de celdas de 100×20 con hueco de 1 pt, desde (40, 500) en la página (30+10, 480+20).
const CELDAS: [number, number, number, number][] = []
for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) CELDAS.push([30 + c * 101, 480 + (2 - r) * 21, 100, 20])
const celda = (r: number, c: number): [number, number] => [40 + c * 101 + 5, 500 + (2 - r) * 21 + 6]

test('tablas de PDF: una rejilla de celdas rellenas sale como filas «celda | celda», cada texto en su columna', () => {
  const p = pagina(CELDAS)
  const cajas = cajasDibujadas(p.fnArray, p.argsArray, OPS_PDF)
  assert.equal(cajas.length, 9)
  const items: ItemTexto[] = [
    texto('Antes de la tabla', 40, 600),
    texto('Gota', ...celda(0, 1)),
    texto('Pseudogota', ...celda(0, 2)),
    texto('Cristal', ...celda(1, 0)),
    texto('Aguja', ...celda(1, 1)),
    texto('Romboidal', ...celda(1, 2)),
    texto('Birrefringencia', ...celda(2, 0)),
    texto('Negativa', ...celda(2, 1)),
    texto('Positiva débil', ...celda(2, 2)),
    texto('Tabla 1. Resumen', 40, 470),
  ]
  const { tablas, deTabla } = detectarTablas(cajas, items)
  assert.equal(tablas.length, 1)
  assert.deepEqual(tablas[0].filas, [
    ['', 'Gota', 'Pseudogota'],
    ['Cristal', 'Aguja', 'Romboidal'],
    ['Birrefringencia', 'Negativa', 'Positiva débil'],
  ])
  const t = componerTexto(items, tablas, deTabla)
  assert.equal(t, 'Antes de la tabla\n | Gota | Pseudogota\nCristal | Aguja | Romboidal\nBirrefringencia | Negativa | Positiva débil\nTabla 1. Resumen')
})

test('tablas de PDF: un diagrama de cajas sueltas o un recuadro con texto no son una tabla', () => {
  // Cajas de un esquema: no comparten bordes (no forman rejilla).
  const p = pagina([[30, 400, 80, 30], [200, 450, 120, 25], [90, 300, 60, 40], [260, 320, 70, 20]])
  const cajas = cajasDibujadas(p.fnArray, p.argsArray, OPS_PDF)
  const items = [texto('Artritis', 45, 425), texto('Colchicina', 215, 475), texto('AINE', 105, 330), texto('Corticoides', 275, 345)]
  assert.equal(detectarTablas(cajas, items).tablas.length, 0)
  // Un recuadro («Recuerda…») con texto: un solo rectángulo.
  const q = pagina([[30, 400, 300, 80]])
  assert.equal(detectarTablas(cajasDibujadas(q.fnArray, q.argsArray, OPS_PDF), [texto('Recuerda', 50, 450)]).tablas.length, 0)
})

test('tablas de PDF: celdas blancas, etiqueta girada y superíndices en su sitio', () => {
  const p = pagina(CELDAS, '#ffffff')
  const cajas = cajasDibujadas(p.fnArray, p.argsArray, OPS_PDF)
  // Etiqueta vertical (girada 90°) en la primera columna de la segunda fila; «3» de mm³ más alto.
  const [gx, gy] = celda(1, 0)
  const girada: ItemTexto = { str: 'GRUPO', transform: [0, 8, -8, 0, gx + 10, gy - 4], width: 12, height: 8 }
  const [ex, ey] = celda(2, 1)
  const items = [
    texto('A', ...celda(0, 1)), texto('B', ...celda(0, 2)),
    girada, texto('x', ...celda(1, 1)), texto('y', ...celda(1, 2)),
    texto('fila', ...celda(2, 0)), texto('≥1000/mm', ex, ey, 34), texto('3', ex + 34, ey + 3, 3, 5), texto('z', ...celda(2, 2)),
  ]
  const { tablas } = detectarTablas(cajas, items)
  assert.equal(tablas.length, 1)
  assert.equal(tablas[0].filas[1][0], 'GRUPO')
  assert.equal(tablas[0].filas[2][1], '≥1000/mm 3')
})

// ---- Estilo por fila y por columna ------------------------------------------------------------

import { cellStyleOf, setColStyle, setRowStyle } from '@/lib/mapas/table'

test('estilos de tabla: la fila manda sobre la columna y la cabecera va en negrita por defecto', () => {
  let t = setColStyle(TABLA, 1, { color: '#B04A5E', fill: '#FCEFEC' })
  t = setRowStyle(t, 0, { fill: '#EAF2F9', italic: true })
  assert.deepEqual(cellStyleOf(t, 0, 1), { color: '#B04A5E', fill: '#EAF2F9', italic: true })
  assert.deepEqual(cellStyleOf(t, 1, 1), { color: '#B04A5E', fill: '#FCEFEC' })
  assert.deepEqual(cellStyleOf(t, 1, 0), {})
  assert.equal(cellStyleOf(t, -1, 0).bold, true)
  assert.equal(cellStyleOf(setRowStyle(t, -1, { bold: false }), -1, 0).bold, false)
  // Quitar un campo (undefined) y quitar el estilo entero (null).
  assert.deepEqual(setRowStyle(t, 0, { italic: undefined }).rowStyles?.[0], { fill: '#EAF2F9' })
  const sinNada = setColStyle(setRowStyle(t, 0, null), 1, null)
  assert.equal(sinNada.rowStyles, undefined)
  assert.equal(sinNada.colStyles, undefined)
  assert.deepEqual(sinNada, TABLA)
})

test('estilos de tabla: siguen a su fila o columna al insertar, mover y borrar', () => {
  let t = setRowStyle(TABLA, 1, { bold: true })
  t = setColStyle(t, 2, { align: 'center' })
  t = insertRow(t, 0) // la fila con estilo pasa a ser la 2
  assert.deepEqual(t.rowStyles, [null, null, { bold: true }])
  t = moveRow(t, 2, -1)
  assert.deepEqual(t.rowStyles, [null, { bold: true }, null])
  assert.equal(t.rows[1][0], 'Birrefringencia')
  t = insertColumn(t, 0)
  assert.deepEqual(t.colStyles, [null, null, null, { align: 'center' }])
  t = moveColumn(t, 3, -1)
  assert.equal(t.colStyles?.[2]?.align, 'center')
  assert.equal(t.columns[2], 'Pseudogota')
  t = removeColumn(t, 2)
  assert.equal(t.colStyles, undefined)
  t = removeRow(t, 1)
  assert.equal(t.rowStyles, undefined)
})

test('estilos de tabla: se sanean al cargar o importar (colores raros, campos de más, largos distintos)', () => {
  const t = sanitizeTable({
    ...TABLA,
    headerStyle: { fill: 'red', color: '#FFFFFF', onclick: 'x' },
    rowStyles: [{ bold: 'sí', italic: true, align: 'justify' }, { fill: '#123' }, { color: '#D4667A' }],
    colStyles: 'nada',
  })!
  assert.deepEqual(t.headerStyle, { color: '#FFFFFF' })
  assert.deepEqual(t.rowStyles, [{ italic: true }, null])
  assert.equal(t.colStyles, undefined)
  // JSON de ida y vuelta.
  const style = newGraphDoc().nodes[0].data.style
  const conEstilo = setColStyle(setRowStyle(TABLA, 0, { fill: '#FBF3E1', bold: true }), 2, { color: '#3F6E9A', align: 'right' })
  const doc = { version: 2 as const, nodes: [{ id: 't', type: 'mindmap' as const, position: { x: 0, y: 0 }, data: { label: 'x', style, table: conEstilo } }], edges: [] }
  const back = parseMapFile(serializeMap('M', doc)).doc as typeof doc
  assert.deepEqual(back.nodes[0].data.table, conEstilo)
})

test('exportar: la tabla sale con el fondo, la letra y la alineación de cada fila y columna; sin fondos al ahorrar tinta', () => {
  const base = tableSection()
  const tabla = setColStyle(setRowStyle(TABLA, 1, { fill: '#FBF3E1', italic: true }), 2, { color: '#3F6E9A', align: 'right' })
  base.nodes[0].table = { ...tabla, solid: true }
  const page = { section: base, region: { x: 0, y: 0, w: 1000, h: 1000 }, scale: 1, w: 1000, h: 1000, area: { x: 0, y: 0, w: 1000, h: 1000 }, clip: false }
  const rec = recordingPainter()
  drawPage(rec.p, page, PAGE_OPTS)
  assert.ok(rec.shapes.some((s) => s.fill === '#FBF3E1'), 'fondo de la fila')
  const negativa = rec.texts.find((t) => t.str === 'Negativa')
  assert.ok(negativa)
  const positiva = rec.texts.find((t) => t.str.startsWith('Positiva'))
  assert.equal(positiva?.color, '#3F6E9A')
  // Alineada a la derecha: empieza más a la derecha que en la misma tabla sin estilo.
  const sinEstilo = recordingPainter()
  drawPage(sinEstilo.p, { ...page, section: tableSection() }, PAGE_OPTS)
  assert.ok(positiva!.x > sinEstilo.texts.find((t) => t.str.startsWith('Positiva'))!.x)
  // Ahorro de tinta: ningún fondo de color; la letra azul (oscura) se queda.
  const ink = applyInk(base, 'save')
  const rec2 = recordingPainter()
  drawPage(rec2.p, { ...page, section: ink }, PAGE_OPTS)
  assert.ok(!rec2.shapes.some((s) => s.fill === '#FBF3E1'))
  assert.equal(rec2.texts.find((t) => t.str.startsWith('Positiva'))?.color, '#3F6E9A')
})

// ---- Estilo de una sola celda -----------------------------------------------------------------

import { setCellStyle } from '@/lib/mapas/table'

test('estilo de celda: manda sobre el de su fila y su columna, y solo afecta a esa celda', () => {
  let t = setColStyle(TABLA, 1, { color: '#3F6E9A', align: 'center' })
  t = setRowStyle(t, 0, { fill: '#FBF3E1' })
  t = setCellStyle(t, 0, 1, { fill: '#E8A598', bold: true })
  assert.deepEqual(cellStyleOf(t, 0, 1), { color: '#3F6E9A', align: 'center', fill: '#E8A598', bold: true })
  assert.deepEqual(cellStyleOf(t, 0, 2), { fill: '#FBF3E1' })
  assert.deepEqual(cellStyleOf(t, 1, 1), { color: '#3F6E9A', align: 'center' })
  // La cabecera: su celda puede quitar la negrita de serie.
  t = setCellStyle(t, -1, 0, { bold: false })
  assert.equal(cellStyleOf(t, -1, 0).bold, false)
  assert.equal(cellStyleOf(t, -1, 1).bold, true)
  // Quitarlo todo deja la tabla como estaba.
  const limpia = setCellStyle(setCellStyle(t, 0, 1, null), -1, 0, null)
  assert.equal(limpia.cellStyles, undefined)
})

test('estilo de celda: viaja con su celda al insertar, mover y borrar filas y columnas', () => {
  let t = setCellStyle(TABLA, 1, 2, { color: '#B04A5E' }) // «Positiva débil»
  const donde = (x: MapTable) => {
    const out: string[] = []
    x.cellStyles?.forEach((f, i) => f.forEach((s, j) => s && out.push(i === 0 ? x.columns[j] : x.rows[i - 1][j])))
    return out
  }
  t = insertRow(t, 0)
  assert.deepEqual(donde(t), ['Positiva débil'])
  t = moveRow(t, 2, -1)
  assert.deepEqual(donde(t), ['Positiva débil'])
  t = insertColumn(t, 1)
  assert.deepEqual(donde(t), ['Positiva débil'])
  t = moveColumn(t, 3, -1)
  assert.deepEqual(donde(t), ['Positiva débil'])
  t = removeRow(t, 0)
  assert.deepEqual(donde(t), ['Positiva débil'])
  t = removeColumn(t, 2)
  assert.equal(t.cellStyles, undefined)
})

test('estilo de celda: se sanea al importar, sale en el PDF y el ahorro de tinta quita su fondo', () => {
  const t = sanitizeTable({ ...TABLA, cellStyles: [[null, { fill: '#zzzzzz' }], [{ color: '#B04A5E', x: 1 }], 'basura', [{ fill: '#FBF3E1' }]] })!
  assert.equal(t.cellStyles?.length, 3) // cabecera + 2 filas (la cuarta no existe)
  assert.deepEqual(t.cellStyles?.[1][0], { color: '#B04A5E' })
  assert.equal(t.cellStyles?.[0][1], null)
  const base = tableSection()
  base.nodes[0].table = { ...setCellStyle(TABLA, 0, 1, { fill: '#E8A598', color: '#FFFFFF' }), solid: true }
  const page = { section: base, region: { x: 0, y: 0, w: 1000, h: 1000 }, scale: 1, w: 1000, h: 1000, area: { x: 0, y: 0, w: 1000, h: 1000 }, clip: false }
  const rec = recordingPainter()
  drawPage(rec.p, page, PAGE_OPTS)
  assert.ok(rec.shapes.some((s) => s.fill === '#E8A598'))
  assert.equal(rec.texts.find((x) => x.str.startsWith('Urato'))?.color, '#FFFFFF')
  const rec2 = recordingPainter()
  drawPage(rec2.p, { ...page, section: applyInk(base, 'save') }, PAGE_OPTS)
  assert.ok(!rec2.shapes.some((s) => s.fill === '#E8A598'))
  // La letra blanca no se leería sobre papel: pasa a la de la tabla.
  assert.notEqual(rec2.texts.find((x) => x.str.startsWith('Urato'))?.color, '#FFFFFF')
})

// ---- Popup de la tabla: pegar desde Excel o Word y tope de caracteres --------------------------

import { parseClipboardGrid, pasteGrid, setTitle, tableChars } from '@/lib/mapas/table'

test('pegar: lee las celdas de Excel (tabuladores, comillas, salto final) y de Word', () => {
  assert.deepEqual(parseClipboardGrid('a\tb\r\nc\td\r\n'), [['a', 'b'], ['c', 'd']])
  // Excel entrecomilla la celda con saltos de línea o comillas ("" = una comilla).
  assert.deepEqual(parseClipboardGrid('BNP\t"125\n(edad)"\nx\t"dijo ""no"""\n'), [['BNP', '125\n(edad)'], ['x', 'dijo "no"']])
  // Una comilla que no abre una celda entrecomillada es texto normal.
  assert.deepEqual(parseClipboardGrid('"Gota" úrica\tsí'), [['"Gota" úrica', 'sí']])
  assert.deepEqual(parseClipboardGrid('"sin cerrar\tb'), [['"sin cerrar', 'b']])
  // Una sola columna (sin tabuladores) también es una tabla; las celdas vacías se conservan.
  assert.deepEqual(parseClipboardGrid('a\n\nc\n\n'), [['a'], [''], ['c']])
})

test('pegar: reparte desde la celda activa y la tabla crece hasta sus topes', () => {
  const { table, cut } = pasteGrid(TABLA, 1, 1, [['N', 'P', 'extra'], ['x', 'y', 'z']])
  assert.equal(cut, false)
  assert.deepEqual(table.columns, ['', 'Gota', 'Pseudogota', ''])
  assert.deepEqual(table.rows[1], ['Birrefringencia', 'N', 'P', 'extra'])
  assert.deepEqual(table.rows[2], ['', 'x', 'y', 'z'])
  // En la cabecera: la primera fila pegada es la cabecera.
  const cab = pasteGrid(TABLA, -1, 0, [['A', 'B', 'C'], ['1', '2', '3']]).table
  assert.deepEqual(cab.columns, ['A', 'B', 'C'])
  assert.deepEqual(cab.rows[0], ['1', '2', '3'])
  assert.equal(cab.rows.length, 2)
  // Lo que no cabe se avisa (columnas, filas, largo de celda).
  const ancho = pasteGrid(TABLA, 0, 0, [Array.from({ length: 12 }, (_, i) => `c${i}`)])
  assert.equal(ancho.cut, true)
  assert.equal(ancho.table.columns.length, TABLE_LIMITS.maxColumns)
  const largo = pasteGrid(TABLA, 0, 0, Array.from({ length: 60 }, (_, i) => [`f${i}`]))
  assert.equal(largo.cut, true)
  assert.equal(largo.table.rows.length, TABLE_LIMITS.maxRows)
  assert.equal(pasteGrid(TABLA, 0, 0, [['x'.repeat(400)]]).cut, true)
  // Lo pegado es texto plano.
  assert.equal(pasteGrid(TABLA, 0, 0, [['<b>Urato</b>']]).table.rows[0][0], 'Urato')
})

test('tope de caracteres: editar no deja pasar de él, así la tabla no pierde filas al recargar', () => {
  let t: MapTable = { title: '', columns: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], rows: [] }
  const grid = Array.from({ length: 40 }, () => Array.from({ length: 8 }, () => 'x'.repeat(150)))
  const pegado = pasteGrid(t, 0, 0, grid)
  assert.equal(pegado.cut, true)
  t = pegado.table
  assert.ok(tableChars(t) <= TABLE_LIMITS.maxTotal)
  // Escribir más en una celda tampoco pasa del tope.
  t = setCell(t, 39, 7, 'y'.repeat(150))
  t = setTitle(t, 'Un título largo')
  assert.ok(tableChars(t) <= TABLE_LIMITS.maxTotal)
  // Y al volver a cargarla no se pierde nada.
  assert.deepEqual(sanitizeTable(t), t)
})

// ---- Popup de la tabla: bloque de varias celdas ------------------------------------------------

import { cellRange, fillRange, gridToHtml, gridToTsv, rangeCells } from '@/lib/mapas/table'

test('bloque: esquinas en cualquier orden, su texto, vaciarlo y rellenarlo', () => {
  const g = cellRange([1, 2], [-1, 1])
  assert.deepEqual(g, { r1: -1, c1: 1, r2: 1, c2: 2 })
  assert.deepEqual(rangeCells(TABLA, g), [['Gota', 'Pseudogota'], ['Urato monosódico', 'Pirofosfato cálcico'], ['Negativa', 'Positiva débil']])
  const vacia = fillRange(TABLA, cellRange([0, 1], [1, 2]))
  assert.deepEqual(vacia.rows, [['Cristal', '', ''], ['Birrefringencia', '', '']])
  assert.deepEqual(vacia.columns, TABLA.columns)
  assert.deepEqual(fillRange(TABLA, cellRange([0, 0], [1, 0]), '<b>x</b>').rows.map((r) => r[0]), ['x', 'x'])
})

test('copiar un bloque: lo que entienden Excel y Word, y se vuelve a pegar igual', () => {
  const celdas = [['BNP', '125\n(edad)'], ['"Gota" úrica', 'a\tb'], ['<b>', '']]
  const tsv = gridToTsv(celdas)
  assert.equal(tsv, 'BNP\t"125\n(edad)"\n"""Gota"" úrica"\t"a\tb"\n<b>\t')
  assert.deepEqual(parseClipboardGrid(tsv), celdas)
  assert.equal(gridToHtml([['<b>', 'a\nb']]), '<table><tr><td>&lt;b&gt;</td><td>a<br>b</td></tr></table>')
})
