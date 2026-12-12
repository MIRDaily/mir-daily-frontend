import { leerBorradorServidor } from '@/lib/ia/trabajos'
import { borrarCopia, leerCopia, type BorradorResumen } from './borrador'
import { borradorDeCuenta } from './borradorCuenta'

/**
 * Un borrador de la cuenta, listo para revisar. Si este navegador tiene una copia más reciente (se cerró
 * antes de que subiera el último cambio), manda esa. null: ya se guardó o se descartó en otro sitio.
 */
export async function abrirBorradorDeCuenta(usuario: string, id: string): Promise<BorradorResumen | null> {
  const b = await leerBorradorServidor(id)
  if (!b) {
    await borrarCopia(usuario, id)
    return null
  }
  const copia = await leerCopia(usuario, id)
  if (copia && copia.actualizado > b.actualizado) return { ...copia, servidor: id, ...(b.contexto.carpeta ? { carpeta: b.contexto.carpeta } : {}) }
  return borradorDeCuenta(usuario, b)
}
