'use client'

/* Guardia: alguien se queda sin vidas. Una viñeta de dibujo animado por cada uno que cae, todas a la vez, con sus
   colores y una etiqueta con su nombre. De cuatro en adelante, una sola escena con todos dentro; si no ha llegado a
   tiempo, las viñetas que haya, como una página de cómic. Suena una sola: la primera, que es la tuya si caes.
   Se cierra sola al acabar, con un clic o al llegar la pregunta siguiente. */

import { useEffect, useRef } from 'react'
import { prefiereQuieto } from '@/lib/animaciones/preferencia'
import { hayCaida, montaCaida, type Caida, type CaidaMontada, type Caido } from './pista/caidas'
import { montaConjunta, type Conjunta, type Miembro } from './pista/conjuntas'
import { olvidaSonido, pista, preparaSonidos } from './pista/sonido'
import { BotonSonido, variables } from './piezas'

export type EscenaCaida = { titulo: string; detalle: string; caen: { caida: Caida; quien: Caido }[]; conjunta?: { escena: Conjunta; gente: Miembro[] } }

export default function CaidaVersus({ escena, alCerrar }: { escena: EscenaCaida; alCerrar: () => void }) {
  const vinetas = useRef<HTMLDivElement>(null)
  const cerrar = useRef(alCerrar)
  useEffect(() => {
    cerrar.current = alCerrar
  })

  useEffect(() => {
    const caja = vinetas.current
    if (!caja) return
    const quieto = prefiereQuieto()
    const marco = caja.parentElement
    const nueva = () => caja.appendChild(document.createElement('div'))
    // Se mide al montarla: el marco ya tiene que tener su tamaño.
    marco?.classList.toggle('vs-conjunta', Boolean(escena.conjunta))
    const cajaJunta = escena.conjunta && nueva()
    const junta = escena.conjunta && cajaJunta ? montaConjunta(cajaJunta, escena.conjunta.escena, escena.conjunta.gente) : null
    if (!junta) {
      cajaJunta?.remove()
      marco?.classList.remove('vs-conjunta')
    }
    // Si alguna no ha llegado a tiempo (mala conexión), se queda sin viñeta: el aviso se lee igual.
    const salen = junta ? [] : escena.caen.filter(({ caida }) => hayCaida(caida))
    const n = junta ? 1 : salen.length
    const cajas = salen.map(nueva)
    marco?.style.setProperty('--n', String(n || 1))
    marco?.classList.toggle('vs-varios', n === 2 || n === 3)
    marco?.classList.toggle('vs-trio', n === 3)
    caja.classList.toggle('vs-trio', n === 3)
    for (const k of [4, 5, 6, 7, 8]) marco?.classList.toggle(`vs-n${k}`, n === k)

    const loQueSuena = junta && escena.conjunta ? `conjuntas/${escena.conjunta.escena.id}-${escena.conjunta.gente.length}` : salen[0] ? `muertes/${salen[0].caida.id}` : null
    const son = loQueSuena && !quieto ? pista(loQueSuena) : null
    if (loQueSuena && son) preparaSonidos([loQueSuena])

    const montadas: CaidaMontada[] = junta ? [junta] : []
    const monta = () => {
      const i = montadas.length
      const m = montaCaida(cajas[i], salen[i].caida, salen[i].quien)
      if (m) montadas.push(m)
      return Boolean(m)
    }
    // Con muchas, cada una empieza un pelín después que la anterior: se lee mejor que siete golpes a la vez.
    const paso1 = n > 3 ? 0.09 : 0
    let fin = 0
    const cierraEn = (ms: number) => {
      fin = window.setTimeout(() => cerrar.current(), ms)
    }
    const loQueDura = () => (Math.max(...montadas.map((m) => m.dura)) + paso1 * (n - 1)) * 1000 + 550

    if (junta && !quieto) cierraEn(loQueDura() + 120)
    const t0 = performance.now() + 120
    let id = 0
    let antes = 0
    let media = 16
    let turno = 0
    let justo = false
    const paso = () => {
      const ahora = performance.now()
      // Se montan de una en una, para no parar la pantalla.
      if (montadas.length < n) {
        if (!monta()) return cierraEn(2600)
        if (montadas.length === n) cierraEn(loQueDura() - (ahora - t0))
        antes = 0
      } else {
        if (antes) media += (ahora - antes - media) * 0.12
        antes = ahora
      }
      turno++
      // Si el equipo va justo y hay varias, se turnan: cada fotograma dibuja la mitad.
      if (media > 24) justo = true
      montadas.forEach((m, i) => {
        const s = (ahora - t0) / 1000 - paso1 * i
        if (!justo || n < 2 || turno % 2 === i % 2 || s >= m.dura) m.pon(s)
      })
      const s = (ahora - t0) / 1000
      if (s >= 0 && montadas[0] && s < montadas[0].dura) son?.pon(s)
      id = requestAnimationFrame(paso)
    }
    if (!n) cierraEn(2600)
    else if (!quieto) paso()
    else {
      while (montadas.length < n && monta());
      montadas.forEach((m) => m.foto())
      cierraEn(montadas.length ? loQueDura() : 2600)
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      cerrar.current()
    }
    window.addEventListener('keydown', tecla, true)
    return () => {
      cancelAnimationFrame(id)
      window.clearTimeout(fin)
      window.removeEventListener('keydown', tecla, true)
      son?.calla(0.25)
      if (loQueSuena) olvidaSonido(loQueSuena)
      montadas.forEach((m) => m.quita())
      caja.textContent = ''
    }
  }, [escena])

  return (
    <div className="vs-caida" role="status" onClick={alCerrar}>
      <div className="vs-st vs-ca-caja" style={variables({ '--n': 1 })}>
        <div className="vs-ca-vin" ref={vinetas} aria-hidden="true" />
        <p>
          <b>{escena.titulo}</b>
          <span>{escena.detalle}</span>
        </p>
        <BotonSonido className="vs-cuad vs-ca-son" />
      </div>
    </div>
  )
}
