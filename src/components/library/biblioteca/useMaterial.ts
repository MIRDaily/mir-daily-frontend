'use client'

import { useCargaRecordada } from '@/hooks/useMemoriaDePestana'
import { cargarMaterial, type Material } from '@/lib/material/api'
import type { AsignaturaCatalogo } from '@/lib/carpetas/sugerir'
import { rutaCarpeta } from '@/lib/carpetas/biblioteca'

const NADA = { elementos: [] as Material[], papelera: 0 }

/**
 * Todo el material (con los mazos), recordado en la pestaña: lo comparten la portada y la lista única.
 * `activo` false (la Biblioteca de siempre no lo enseña): no se pide nada.
 */
export const useMaterial = (activo = true) =>
  useCargaRecordada(activo ? 'biblioteca:material' : 'biblioteca:material:no', () => (activo ? cargarMaterial() : Promise.resolve(NADA)))

/** Dónde está un elemento, para su etiqueta. Un mazo mezcla asignaturas: no tiene carpeta. */
export function carpetaParaFila(arbol: AsignaturaCatalogo[] | null, e: Material): { nombre: string | null; href: string } | undefined {
  if (e.tipo === 'mazo' || !arbol) return undefined
  const { subjectId, topicId } = e.carpeta
  const a = subjectId === null ? null : arbol.find((x) => x.id === subjectId)
  if (!a) return { nombre: null, href: '/library/sin-clasificar' }
  const t = a.temas.find((x) => x.id === topicId)
  return { nombre: `${a.nombreCorto} › ${t?.nombre ?? 'General'}`, href: rutaCarpeta(a.id, t ? t.id : null) }
}
