// Las URL de la Biblioteca de antes de las carpetas y adónde llevan hoy. La maqueta usaba claves de texto
// (/library/cardiologia) y las guías también (/library/reumatologia/guia: así enlazan todavía los
// reportes). Las redirige next.config.ts antes de llegar a las páginas, que así pueden ser estáticas y
// precargarse enteras (un `redirect()` dentro de una página estática no es de fiar). Por eso este módulo
// solo importa datos y con ruta relativa: next.config.ts no entiende los alias `@/`.
import { ASIGNATURA_DE_GUIA } from '../studyGuides/asignaturas'

/**
 * Las URL de la maqueta usaban ids de texto (/library/cardiologia). Se redirigen a la asignatura del
 * catálogo en la que quedaron (tabla de §3.1 de la especificación); «Repasos MIR» no existe: a /library.
 */
export const ASIGNATURA_DE_SLUG: Readonly<Record<string, number | null>> = {
  'repasos-mir': null,
  bioestadistica: 816,
  bioetica: 1224,
  cardiologia: 2,
  'cirugia-general': 3,
  trauma: 4,
  'cirugia-plastica': 3,
  dermatologia: 1425,
  endocrino: 6,
  farmacologia: 1224,
  ginecologia: 4342,
  hematologia: 591,
  inmunologia: 4344,
  nefrologia: 670,
  neurologia: 1478,
  pediatria: 5,
  reumatologia: 3080,
}

export type Redireccion = { source: string; destination: string; permanent: false }

/** Las redirecciones de las URL viejas, para `redirects()` de next.config.ts. Temporales (307), como antes. */
export function redireccionesBiblioteca(): Redireccion[] {
  return [
    ...Object.entries(ASIGNATURA_DE_SLUG).map(([slug, id]): Redireccion => ({
      source: `/library/${slug}`,
      destination: id === null ? '/library' : `/library/${id}`,
      permanent: false,
    })),
    ...Object.entries(ASIGNATURA_DE_GUIA).map(([clave, id]): Redireccion => ({
      source: `/library/${clave}/guia`,
      destination: `/library/${id}/guia`,
      permanent: false,
    })),
  ]
}
