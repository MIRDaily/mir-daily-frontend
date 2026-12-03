'use client'

import { useMemo } from 'react'
import { cargarArbol, cargarSinClasificar } from '@/lib/carpetas/api'
import { sugerenciaDe, type ElementoMaterial } from '@/lib/carpetas/biblioteca'
import type { AsignaturaCatalogo, Carpeta } from '@/lib/carpetas/sugerir'
import { useCargaRecordada } from '@/hooks/useMemoriaDePestana'

/** Clave de un elemento en listas y selecciones. */
export const claveElemento = (e: Pick<ElementoMaterial, 'tipo' | 'id'>) => `${e.tipo}:${e.id}`

// La sugerencia de cada elemento, recordada mientras viva la pestaña. Sin esto se recalculaba TODO lo sin
// clasificar al entrar en la portada, en cada asignatura y en «Sin clasificar», y otra vez al llegar el
// refresco: dos congelaciones de ~700 ms por pantalla (02/12/2026). La clave lleva lo que usa la
// sugerencia (título y textos): si el elemento cambia, se vuelve a calcular. Por árbol: es uno por pestaña.
const recordadas = new WeakMap<AsignaturaCatalogo[], Map<string, Carpeta | null>>()

function sugerenciaRecordada(arbol: AsignaturaCatalogo[], e: ElementoMaterial): Carpeta | null {
  let delArbol = recordadas.get(arbol)
  if (!delArbol) {
    delArbol = new Map()
    recordadas.set(arbol, delArbol)
  }
  const k = `${claveElemento(e)}\u0000${e.titulo}\u0000${JSON.stringify(e.textos ?? null)}`
  if (delArbol.has(k)) return delArbol.get(k) ?? null
  const s = sugerenciaDe(arbol, e)
  delArbol.set(k, s)
  return s
}

/**
 * Lo que no tiene carpeta y adónde parece ir cada cosa (§6). Lo comparten «Sin clasificar», la portada
 * de la Biblioteca y cada asignatura, con la misma memoria de pestaña: al pasar de una a otra no se vuelve
 * a esperar. La sugerencia se calcula en el navegador, sin red (lib/carpetas/sugerir.ts), una vez por
 * elemento y pestaña (`sugerenciaRecordada`); NUNCA mueve nada sola.
 */
export function useSinClasificar() {
  const carga = useCargaRecordada('biblioteca:sin-clasificar', () => Promise.all([cargarArbol(), cargarSinClasificar()]))
  const arbol = carga.datos?.[0] ?? null
  const elementos = carga.datos?.[1] ?? null

  const { sugerencias, porAsignatura } = useMemo(() => {
    const sugerencias = new Map<string, Carpeta>()
    const porAsignatura = new Map<number, number>()
    if (arbol && elementos) {
      for (const e of elementos) {
        const s = sugerenciaRecordada(arbol, e)
        if (!s || s.subjectId === null) continue
        sugerencias.set(claveElemento(e), s)
        porAsignatura.set(s.subjectId, (porAsignatura.get(s.subjectId) ?? 0) + 1)
      }
    }
    return { sugerencias, porAsignatura }
  }, [arbol, elementos])

  return {
    carga,
    arbol,
    /** null mientras llega. */
    elementos,
    /** Elemento (por `claveElemento`) → carpeta sugerida. */
    sugerencias,
    /** Asignatura → cuántos elementos sin carpeta parecen suyos. */
    porAsignatura,
  }
}
