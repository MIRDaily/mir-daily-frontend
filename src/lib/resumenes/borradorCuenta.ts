// Un borrador de resúmenes de la cuenta (lib/ia/trabajosDatos.ts) → el borrador que entiende la vista
// previa. Puro (`npm test`). Si el usuario ya lo había empezado a revisar, sale de su edición; si no, de
// lo que generó la IA. Lo de fuera nunca se da por bueno: se sanea igual que la respuesta del servidor.

import type { BorradorServidorEntero } from '@/lib/ia/trabajosDatos'
import { claveTrabajo, DOCUMENTO_V1, sanearBorrador, type BorradorResumen } from './borrador'
import { leerResumenes } from './generados'

export function borradorDeCuenta(usuario: string, b: BorradorServidorEntero): BorradorResumen | null {
  const { documento, carpeta } = b.contexto
  const comun = { clave: claveTrabajo(usuario, b.id), usuario, servidor: b.id, creado: b.creado, actualizado: b.actualizado, caduca: b.caduca }
  if (b.edicion) {
    const e = sanearBorrador({ ...b.edicion, ...comun })
    if (e) return { ...e, ...(carpeta ? { carpeta } : {}) }
  }
  const r = leerResumenes(b.resultado, b.titulo)
  const lista = 'temas' in r ? r.temas.flatMap((t) => t.parrafos) : r.parrafos
  if (!lista.length) return null
  return {
    ...comun,
    documento: documento?.hash ?? DOCUMENTO_V1,
    titulo: r.titulo,
    nombreGrupo: r.titulo.slice(0, 80),
    modo: b.resultado.modo === 'literal' ? 'literal' : 'resumen',
    fuente: {
      ...(documento ? { nombre: documento.nombre } : {}),
      ...(documento?.unidad === 'diapositiva' ? { unidad: 'diapositiva' as const } : {}),
    },
    fuentes: r.fuentes,
    lista,
    fallidos: 'temas' in r ? r.fallidos.map((f) => `${f.titulo}: ${f.motivo}`) : [],
    ...(carpeta ? { carpeta } : {}),
  }
}
