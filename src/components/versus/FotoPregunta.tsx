'use client'

/* La imagen de una pregunta. Su sitio está reservado desde el principio: si las opciones se movieran al
   cargar, se pulsaría la que no era. Como se pide ya en la cuenta atrás, casi siempre se conoce su forma al
   aparecer y el hueco es justo el suyo; si no, uno fijo que ya no cambia. Se ve entera, sin recortar. */

import { useState } from 'react'
import { ZoomableImage } from '@/components/simulacro/QuestionImage'
import { Ms } from './piezas'

const formas = new Map<string, number>()

export function pideFoto(url: string) {
  if (formas.has(url)) return
  const im = new Image()
  im.onload = () => {
    if (im.naturalWidth && im.naturalHeight) formas.set(url, im.naturalWidth / im.naturalHeight)
  }
  im.src = url
}

export default function FotoPregunta({ url }: { url: string }) {
  const [forma] = useState(() => formas.get(url))
  const [rota, setRota] = useState(false)
  return (
    <div className="vs-foto" data-medida={forma ? '' : undefined} style={forma ? { aspectRatio: String(Math.max(0.4, forma)) } : undefined}>
      {rota ? (
        <p>
          <Ms>broken_image</Ms>No se ha podido cargar la imagen
        </p>
      ) : (
        <div onErrorCapture={() => setRota(true)}>
          <ZoomableImage url={url} />
          <Ms>zoom_in</Ms>
        </div>
      )}
    </div>
  )
}
