/* Los dibujos de Versus que se traen aparte (public/lottie/versus). Salen de LAB/versus: los corredores de la
   salida, de puertas/*.py; las escenas del ascensor y los trajes de los bots, de ascensor/*.py. */

/** Un fichero, como texto: se lee entero cuando hace falta, una vez por personaje. */
export async function trae(ruta) {
  const r = await fetch(`/lottie/versus/${ruta}.json`)
  if (!r.ok) throw new Error(ruta)
  return r.text()
}

let pidiendo = null, trajes = null
/** Las cabezas de los bots, para la salida y para el ascensor. */
export function traeTrajes() {
  return (pidiendo ??= trae('trajes').then((t) => { trajes = JSON.parse(t) }).catch((e) => { pidiendo = null; throw e }))
}
export const hayTrajes = () => trajes !== null
/** El de un personaje (botDe). Null si es una persona. */
export const trajeDe = (bot) => (bot && trajes?.[bot]) || null
