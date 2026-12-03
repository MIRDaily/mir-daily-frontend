import { notFound } from 'next/navigation'
import BibliotecaAsignatura from '@/components/library/biblioteca/BibliotecaAsignatura'
import { idDeSegmento } from '@/lib/carpetas/biblioteca'

type LibrarySubjectPageProps = {
  params: Promise<{ subjectId: string }>
}

// Estática (02/12/2026): esta página no tiene datos propios (los pide la asignatura desde el navegador),
// así que se genera la primera vez que alguien la pide y luego se sirve hecha. Así el enlace la precarga
// ENTERA y el clic cambia de pantalla al momento; como página dinámica, cada clic esperaba al servidor
// (170-350 ms). La lista vacía deja que se genere bajo demanda: no hace falta el catálogo en la build.
export function generateStaticParams() {
  return []
}

// /library/207: la asignatura del catálogo. Las URL de la maqueta (/library/cardiologia) las redirige
// next.config.ts antes de llegar aquí; lo que no es un id, 404. Si el id no existe o es una asignatura
// oculta, lo dice la propia página (el servidor responde 404 a /api/carpetas/asignatura/:id).
export default async function LibrarySubjectPage({ params }: LibrarySubjectPageProps) {
  const { subjectId } = await params
  const id = idDeSegmento(subjectId)
  if (id === null) notFound()
  return <BibliotecaAsignatura subjectId={id} />
}
