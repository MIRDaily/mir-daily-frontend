import { useCallback, useEffect, useRef, type MouseEvent as ReactMouseEvent } from 'react'
import type { OnNodeDrag, SelectionDragHandler } from '@xyflow/react'
import { setDragFollower, useMindMapStore } from '@/components/mapas/proto/store/mindmap.store'
import { useHistoryStore } from '@/components/mapas/proto/store/history.store'
import { useUIStore } from '@/components/mapas/proto/store/ui.store'
import { settleNodes } from '@/components/mapas/proto/hooks/usePhysics'
import { childrenMap, descendantsOf, parentMap } from '@/components/mapas/proto/utils/tree'
import { outermost, reparentNodes } from '@/components/mapas/proto/utils/branches'
import { getFlow } from '@/components/mapas/proto/utils/keyboard'
import type { MindMapNode } from '@/components/mapas/proto/types/node.types'
import type { MindMapEdge } from '@/components/mapas/proto/types/edge.types'

/** Arrastre de un nodo (MouseEvent/TouchEvent) o del recuadro de una selección (de React). */
type DragEvent = MouseEvent | TouchEvent | ReactMouseEvent

type DragState = {
  anchorId: string
  start: { x: number; y: number }
  /** Descendientes que siguen al arrastre, con su posición al empezar. */
  followers: Map<string, { x: number; y: number }>
}

/** El mapa tal como estaba al empezar a arrastrar (referencias: la store es inmutable). */
type Before = { nodes: MindMapNode[]; edges: MindMapEdge[] }

const DROP_CLASS = 'drop-target'
/** En el destino, cuántas ramas van a pasar a él (si son varias): el aviso lo dice. */
const DROP_COUNT_ATTR = 'data-drop-varios'

/** Marca de arrastre en el editor: el CSS oculta las barras de los nodos (+, paleta, papelera) y
 *  los botones de plegar, que si no tapaban el nodo destino y su aviso. */
function setDragFlag(on: boolean) {
  document.querySelector('.mapa-root')?.toggleAttribute('data-dragging', on)
}

const nodeEl = (id: string) => document.querySelector(`.react-flow__node[data-id="${id}"]`)
/** El aviso lo dibuja un ::after de la caja interior, y attr() solo lee los atributos de esa caja. */
const labelEl = (id: string) => nodeEl(id)?.querySelector('.mindmap-node-root')

function markDropTarget(id: string | null, prev: string | null, count: number) {
  if (id === prev) return
  if (prev) {
    nodeEl(prev)?.classList.remove(DROP_CLASS)
    labelEl(prev)?.removeAttribute(DROP_COUNT_ATTR)
  }
  if (id) {
    nodeEl(id)?.classList.add(DROP_CLASS)
    if (count > 1) labelEl(id)?.setAttribute(DROP_COUNT_ATTR, String(count))
  }
}

/**
 * Arrastrar un nodo arrastra su rama entera (todos sus descendientes, también los de ramas
 * plegadas). Con Alt pulsado al empezar se mueve solo el nodo, como antes. Lo mismo con una
 * selección de varios: cada uno lleva su rama, se arrastre desde un nodo o desde el recuadro de la
 * selección (React Flow avisa de lo segundo con otros eventos, onSelectionDrag*).
 *
 * Con Ctrl pulsado mientras se arrastra, el nodo bajo el puntero se resalta y, al soltar, lo
 * arrastrado pasa a colgar de él (cambiar de rama); con varios, todos a la vez (`reparentNodes`).
 * Hace falta Ctrl a propósito: soltar un nodo cerca de otro es lo normal al recolocar y no debe
 * cambiar la jerarquía sin querer.
 *
 * Cada arrastre es un paso de deshacer (incluido el cambio de rama y lo que la física aparte al
 * soltar). La copia para el historial se hace una sola vez al soltar: al empezar basta con
 * guardar la referencia al estado, que la store no muta.
 */
export function useBranchDrag() {
  const drag = useRef<DragState | null>(null)
  const before = useRef<Before | null>(null)
  /** Nodos que no pueden ser el nuevo padre: lo arrastrado y sus ramas (están bajo el puntero). */
  const excluded = useRef<Set<string>>(new Set())
  /** Padre de cada rama de fuera de lo arrastrado: un destino vale si alguna cambiaría de padre. */
  const topParents = useRef<(string | undefined)[]>([])
  const dropTarget = useRef<string | null>(null)
  const draggedIds = useRef<string[]>([])

  const setDropTarget = useCallback((id: string | null) => {
    if (id === dropTarget.current) return
    markDropTarget(id, dropTarget.current, topParents.current.length)
    // Con destino, lo arrastrado se vuelve translúcido para que se vea lo que hay debajo.
    for (const d of draggedIds.current) nodeEl(d)?.classList.toggle('reparenting', !!id)
    dropTarget.current = id
  }, [])

  const start = useCallback((e: DragEvent, node: MindMapNode, dragged: MindMapNode[]) => {
    useUIStore.getState().setDragging(true)
    setDragFlag(true)
    const { nodes, edges } = useMindMapStore.getState()
    before.current = { nodes, edges }
    drag.current = null
    setDragFollower(null)
    const ids = new Set(dragged.map((n) => n.id))
    draggedIds.current = [...ids]
    const parents = parentMap(nodes, edges)
    const desc = descendantsOf(ids, childrenMap(parents))
    excluded.current = new Set([...ids, ...desc])
    topParents.current = outermost(ids, parents).map((id) => parents.get(id))
    if (e.altKey || desc.size === 0) return
    const followers = new Map<string, { x: number; y: number }>()
    for (const n of nodes) if (desc.has(n.id)) followers.set(n.id, { ...n.position })
    const d: DragState = { anchorId: node.id, start: { ...node.position }, followers }
    drag.current = d
    // Los descendientes se mueven dentro de la misma actualización que mueve el nodo (la de
    // React Flow): un solo render por fotograma.
    setDragFollower((draft) => {
      const anchor = draft.find((n) => n.id === d.anchorId)
      if (!anchor) return
      const dx = anchor.position.x - d.start.x
      const dy = anchor.position.y - d.start.y
      for (const n of draft) {
        const p = d.followers.get(n.id)
        if (p && (n.position.x !== p.x + dx || n.position.y !== p.y + dy)) n.position = { x: p.x + dx, y: p.y + dy }
      }
    })
  }, [])

  // Solo busca un destino con Ctrl; no toca la store (el resaltado es una clase en el DOM), así
  // que no cuesta nada a la fluidez del arrastre.
  const move = useCallback((e: DragEvent) => {
    const flow = getFlow()
    if (!(e.ctrlKey || e.metaKey) || !flow) {
      setDropTarget(null)
      return
    }
    const pt = 'touches' in e ? e.touches[0] : e
    if (!pt) {
      setDropTarget(null)
      return
    }
    const p = flow.screenToFlowPosition({ x: pt.clientX, y: pt.clientY })
    let hit: string | null = null
    for (const n of useMindMapStore.getState().nodes) {
      if (n.hidden || excluded.current.has(n.id)) continue
      const w = n.measured?.width ?? 160
      const h = n.measured?.height ?? 50
      if (p.x >= n.position.x && p.x <= n.position.x + w && p.y >= n.position.y && p.y <= n.position.y + h) {
        hit = n.id
        break
      }
    }
    // Lo arrastrado y sus ramas ya están excluidos (no hay ciclo posible): vale si algo cambiaría
    // de padre. Soltar sobre el padre que ya tienen todos no es un cambio de rama.
    setDropTarget(hit && topParents.current.some((parent) => parent !== hit) ? hit : null)
  }, [setDropTarget])

  const stop = useCallback((e: DragEvent, dragged: MindMapNode[]) => {
    useUIStore.getState().setDragging(false)
    setDragFlag(false)
    setDragFollower(null)
    let moved = [...dragged.map((n) => n.id), ...(drag.current?.followers.keys() ?? [])]
    drag.current = null

    // Cambio de rama: Ctrl todavía pulsado al soltar y un destino válido resaltado.
    const target = dropTarget.current
    setDropTarget(null)
    draggedIds.current = []
    topParents.current = []
    let reparented = false
    if (target && (e.ctrlKey || e.metaKey)) {
      const branches = reparentNodes(dragged.map((n) => n.id), target)
      if (branches) {
        reparented = true
        moved = branches
      }
    }

    const prev = before.current
    before.current = null
    if (prev) {
      const was = new Map(prev.nodes.map((n) => [n.id, n.position]))
      const now = useMindMapStore.getState().nodes
      const changed =
        reparented ||
        now.some((n) => {
          const p = was.get(n.id)
          return p && (p.x !== n.position.x || p.y !== n.position.y)
        })
      if (changed) useHistoryStore.getState().pushSnapshot(prev.nodes, prev.edges)
    }

    // Al cambiar de lado respecto a sus hijos, el botón de plegar debe cambiar de lado.
    useMindMapStore.getState().syncCollapse()
    // Con la física activa, lo que quede pisado se aparta. Lo soltado no se mueve; una rama que
    // acaba de cambiar de padre sí cede (se ha colocado sola en la columna de su nuevo padre).
    if (useUIStore.getState().physicsEnabled) {
      settleNodes(reparented ? { movers: moved } : { pinned: moved })
    }
  }, [setDropTarget])

  const onNodeDragStart: OnNodeDrag<MindMapNode> = useCallback((e, node, dragged) => start(e, node, dragged), [start])
  const onNodeDrag: OnNodeDrag<MindMapNode> = useCallback((e) => move(e), [move])
  const onNodeDragStop: OnNodeDrag<MindMapNode> = useCallback((e, _node, dragged) => stop(e, dragged), [stop])
  // Arrastrar el recuadro de una selección hecha arrastrando en vacío: no hay nodo agarrado; el de
  // referencia para mover las ramas puede ser cualquiera (todos se mueven lo mismo).
  const onSelectionDragStart: SelectionDragHandler<MindMapNode> = useCallback(
    (e, nodes) => {
      if (nodes[0]) start(e, nodes[0], nodes)
    },
    [start],
  )
  const onSelectionDrag: SelectionDragHandler<MindMapNode> = useCallback((e) => move(e), [move])
  const onSelectionDragStop: SelectionDragHandler<MindMapNode> = useCallback((e, nodes) => stop(e, nodes), [stop])

  // Si el editor se desmonta a mitad de un arrastre, que no quede nada colgado.
  useEffect(
    () => () => {
      setDragFollower(null)
      markDropTarget(null, dropTarget.current, 0)
      setDragFlag(false)
    },
    [],
  )

  return { onNodeDragStart, onNodeDrag, onNodeDragStop, onSelectionDragStart, onSelectionDrag, onSelectionDragStop }
}
