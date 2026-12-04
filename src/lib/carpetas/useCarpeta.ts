import { useMemo, useState } from 'react'
import { useArbolCarpetas } from '@/lib/carpetas/api'
import { sugerirCarpeta, type Carpeta, type Sugerencia, type TextoPonderado } from '@/lib/carpetas/sugerir'
import { resolverCarpeta, type CarpetaComun } from '@/lib/carpetas/comun'

export type { CarpetaComun } from '@/lib/carpetas/comun'

/**
 * Una carpeta ya decidida en un paso anterior (los ajustes) y si era la sugerida o la eligió el usuario.
 * `heredada`: la eligió en otra pestaña del popup de Studio; se sigue mientras no se elija otra aquí.
 */
export type CarpetaElegida = { valor: Carpeta; origen: 'usuario' | 'sugerencia'; heredada?: boolean }

/**
 * La carpeta de algo que se va a guardar: la sugerida (de sus textos) hasta que el usuario elige otra.
 * `origen` dice si se guarda la propuesta tal cual ('sugerencia') o una elección suya ('usuario').
 * `inicial`: lo decidido en un paso anterior (de los ajustes a la revisión), que manda sobre la sugerencia.
 * `comun`: lo elegido en otra pestaña del popup de Studio (ver lib/carpetas/comun.ts), que manda sobre
 * la sugerencia mientras aquí no se elija nada.
 * `arbol` null = el catálogo no ha llegado (o no se pudo pedir): no se enseña selector y no se archiva.
 */
export function useCarpeta(textos: TextoPonderado[], activo = true, inicial?: CarpetaElegida | null, comun?: CarpetaComun | null) {
  const arbol = useArbolCarpetas(activo)
  const clave = JSON.stringify(textos)
  const sugerencia: Sugerencia | null = useMemo(
    () => (arbol ? sugerirCarpeta(arbol, JSON.parse(clave) as TextoPonderado[]) : null),
    [arbol, clave],
  )
  const [elegida, setElegida] = useState<Carpeta | null>(inicial?.valor ?? null)
  const [tocada, setTocada] = useState(inicial?.origen === 'usuario' && !inicial.heredada)
  const { valor, origen, heredada } = resolverCarpeta({ propia: elegida, tocada, comun: comun?.valor, sugerida: sugerencia?.carpeta })
  return {
    arbol,
    sugerencia,
    /** La propuesta que se explica como «sugerida» (la de los ajustes, si vino de ahí sin tocar). */
    sugerida: inicial?.origen === 'sugerencia' ? inicial.valor : (sugerencia?.carpeta ?? null),
    valor,
    origen,
    /** Viene de otra pestaña: para qué se eligió allí («el mapa conceptual»). Si no, null. */
    heredadaDe: heredada ? (comun?.de ?? 'otra pestaña') : null,
    /** Lo que pasa a la revisión (el paso siguiente). */
    paraSiguiente: { valor, origen, heredada } as CarpetaElegida,
    elegir: (c: Carpeta) => {
      setElegida(c)
      setTocada(true)
      comun?.elegir(c)
    },
  }
}
