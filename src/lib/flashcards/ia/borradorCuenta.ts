// Un borrador de flashcards de la cuenta (lib/ia/trabajosDatos.ts) → el borrador que entiende la vista
// previa. Puro (`npm test`). Si el usuario ya lo había empezado a revisar, sale de su edición; si no, de
// lo que generó la IA. Lo de fuera nunca se da por bueno: se sanea igual que la respuesta del servidor.

import type { BorradorServidorEntero } from '@/lib/ia/trabajosDatos'
import { claveTrabajo, sanearBorrador, type BorradorGuardado, type OrigenBorrador } from './borrador'
import { leerFlashcards } from './generadas'
import { borradores } from './tarjetas'

export function borradorDeCuenta(usuario: string, b: BorradorServidorEntero): BorradorGuardado | null {
  const { documento, mapa, carpeta } = b.contexto
  const comun = { clave: claveTrabajo(usuario, b.id), usuario, servidor: b.id, creado: b.creado, actualizado: b.actualizado, caduca: b.caduca }
  if (b.edicion) {
    const e = sanearBorrador({ ...b.edicion, ...comun })
    if (e) return { ...e, ...(carpeta ? { carpeta } : {}) }
  }
  const r = leerFlashcards(b.resultado, b.titulo)
  const lista = 'temas' in r ? r.temas.flatMap((t) => borradores(t.tarjetas, `t${t.i}-`, t.titulo)) : borradores(r.tarjetas)
  if (!lista.length) return null
  const origen: OrigenBorrador = mapa ? { tipo: 'mapa', ...mapa } : { tipo: 'documento' }
  return {
    ...comun,
    origen,
    titulo: r.titulo,
    nombreGrupo: r.titulo.slice(0, 80),
    fuente: {
      ...(documento ? { nombre: documento.nombre } : {}),
      ...(documento?.unidad === 'diapositiva' ? { unidad: 'diapositiva' as const } : {}),
      ...(mapa ?? {}),
    },
    lista,
    fallidos: 'temas' in r ? r.fallidos.map((f) => `${f.titulo}: ${f.motivo}`) : [],
    ...(documento?.hash ? { documento: { hash: documento.hash, nombre: documento.nombre } } : {}),
    ...(carpeta ? { carpeta } : {}),
  }
}
