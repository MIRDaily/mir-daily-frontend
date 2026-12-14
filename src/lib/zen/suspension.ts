/** Lo que se le dice a quien no puede entrar en las salas compartidas. `enRevision`: pausa automática por varias
 *  denuncias, que dura un día (o hasta que se revise; las de antes del 14/12/2026 no tenían plazo). */
export function textoSuspension({ hasta, enRevision }: { hasta: string | null; enRevision: boolean }): string {
  const dia = hasta
    ? new Date(hasta).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
    : null
  if (!enRevision) return dia ? `No puedes entrar en las salas compartidas hasta el ${dia}.` : 'No puedes entrar en las salas compartidas.'
  return dia
    ? `Varias personas te han denunciado. No puedes entrar en las salas compartidas hasta el ${dia}, o antes si lo revisamos.`
    : 'Varias personas te han denunciado. Hasta que lo revisemos no puedes entrar en las salas compartidas.'
}
