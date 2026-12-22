'use client'

import { forwardRef, useCallback, useImperativeHandle, useRef } from 'react'

/** Lo que la pantalla de acceso le puede pedir al logo. */
export type LogoCosidoRef = {
  /** Niega con la cabeza: algo ha salido mal. */
  niega: () => void
  /** Ola de letras, como al pasar el ratón. */
  ola: () => void
  /** Lo que tocan las visitas (visitas/): el fago pincha las letras y tira de la costura. */
  piezas: () => { logo: HTMLElement; letras: HTMLElement[]; costura: SVGPathElement } | null
}

const LETRAS = [...'MirDaily']
const PILDORA = 'M116 8H193A31 31 0 0 1 193 70H39A31 31 0 0 1 39 8Z'

const sinMovimiento = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * El logo de la pegatina, redibujado para poder animarlo: la costura se cose
 * al entrar (máscara sobre el trazo punteado), las letras saltan una a una,
 * hacen una ola al pasar el ratón o tocarlo y el conjunto niega con la cabeza
 * cuando el acceso falla. Las animaciones de entrada son CSS (`.ac-entra`).
 */
const LogoCosido = forwardRef<LogoCosidoRef>(function LogoCosido(_props, ref) {
  const logoRef = useRef<HTMLDivElement>(null)
  const letrasRef = useRef<HTMLSpanElement>(null)
  const costuraRef = useRef<SVGPathElement>(null)
  const olaHasta = useRef(0)

  const ola = useCallback(() => {
    if (sinMovimiento() || performance.now() < olaHasta.current) return
    olaHasta.current = performance.now() + 760
    letrasRef.current?.querySelectorAll('span').forEach((l, i) =>
      l.animate(
        [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-26%) scale(1.06)', offset: 0.4 }, { transform: 'translateY(0) scale(1)' }],
        { duration: 440, delay: i * 38, easing: 'cubic-bezier(.3,.7,.4,1)' },
      ),
    )
  }, [])

  const niega = useCallback(() => {
    if (sinMovimiento()) return
    logoRef.current?.animate(
      [{ transform: 'rotate(0)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(3.5deg)' }, { transform: 'rotate(-2deg)' }, { transform: 'rotate(1deg)' }, { transform: 'rotate(0)' }],
      { duration: 520, easing: 'ease-out' },
    )
  }, [])

  const piezas = useCallback(() => {
    const logo = logoRef.current, letras = letrasRef.current, costura = costuraRef.current
    return logo && letras && costura ? { logo, letras: [...letras.querySelectorAll('span')], costura } : null
  }, [])

  useImperativeHandle(ref, () => ({ niega, ola, piezas }), [niega, ola, piezas])

  return (
    <div className="ac-logo-flota">
      <div className="ac-logo" ref={logoRef} role="img" aria-label="MirDaily" onPointerEnter={ola} onPointerDown={ola}>
        <svg viewBox="0 0 232 78" aria-hidden="true">
          <defs>
            <mask id="ac-m-cose" maskUnits="userSpaceOnUse" x="-10" y="-10" width="252" height="98">
              <path className="ac-cose" pathLength={100} d={PILDORA} />
            </mask>
          </defs>
          <path className="ac-puntada" ref={costuraRef} mask="url(#ac-m-cose)" d={PILDORA} />
        </svg>
        <span className="ac-letras" ref={letrasRef} aria-hidden="true">
          {LETRAS.map((l, i) => (
            <span key={i} style={{ '--i': i } as React.CSSProperties}>{l}</span>
          ))}
        </span>
      </div>
    </div>
  )
})

export default LogoCosido
