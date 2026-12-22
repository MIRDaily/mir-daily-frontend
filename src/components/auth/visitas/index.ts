/* Las visitas del acceso, montadas sobre la página: junta los dos números con sus turnos. Se carga aparte y cuando la
   pantalla ya está quieta; si algo falla, el acceso funciona igual y nadie lo nota. */
import type { LottiePlayer } from 'lottie-web'
import { Caza } from './caza'
import { Visita } from './fago'
import { Turnos, type Visitante } from './turnos'

export type PiezasLogo = { logo: HTMLElement; letras: HTMLElement[]; costura: SVGPathElement }

export type Visitas = {
  /** Alguien está escribiendo. */
  escribe: () => void
  /** Se ha enviado el formulario o se va a Google. */
  corta: () => void
  /** El fago solo viene en «Iniciar sesión» y si nadie ha empezado a escribir. */
  conFago: (si: boolean) => void
  /** Se ha entrado: no viene nadie más y quien esté se va. */
  acaba: () => void
  /** Fuera del todo. */
  quita: () => void
}

const MEMORIA = 'mirdaily.visitas.abre'
const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Con «ahorro de datos» no se baja el fago (unos 80 KB); la caza no pesa. */
const ahorraDatos = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true

function ultimoEnAbrir(): Visitante | null {
  try {
    const v = window.localStorage.getItem(MEMORIA)
    return v === 'fago' || v === 'caza' ? v : null
  } catch {
    return null
  }
}

export async function creaVisitas({ lluvia, tarjeta, logo: { logo, letras, costura }, ola }: { lluvia: HTMLElement; tarjeta: HTMLElement; logo: PiezasLogo; ola: () => void }): Promise<Visitas> {
  // El mismo reproductor que mueve las bacterias de la lluvia: ya está bajado.
  const { default: lottie } = (await import('lottie-web/build/player/lottie_light')) as { default: LottiePlayer }
  let fagoPuede = true
  let escrito = false
  let acabaFago: ((vista: boolean) => void) | null = null
  let acabaCaza: ((vista: boolean) => void) | null = null

  const fago = new Visita({
    lottie, logo, letras, costura, tarjeta,
    alAcabar: () => {
      const acaba = acabaFago
      acabaFago = null
      acaba?.(true)
    },
  })
  const caza = new Caza(lluvia, {
    alLogo: ola,
    alTerminar: () => {
      const acaba = acabaCaza
      acabaCaza = null
      acaba?.(true)
    },
    obstaculo: () => {
      const f = lluvia.getBoundingClientRect()
      const t = tarjeta.getBoundingClientRect()
      const l = logo.getBoundingClientRect()
      const suyo = { x0: l.left - f.left, x1: l.right - f.left, y0: l.top - f.top, y1: l.bottom - f.top }
      return { x0: t.left - f.left, x1: t.right - f.left, y0: suyo.y0, yt: t.top - f.top, y1: t.bottom - f.top, logo: suyo }
    },
  })
  caza.empieza()

  const turnos = new Turnos(
    {
      fago: {
        puede: () => fagoPuede && !escrito && !ahorraDatos(),
        prepara: () => { if (fagoPuede && !escrito && !ahorraDatos()) fago.prepara().catch(() => {}) },
        sale: (alAcabar) => {
          acabaFago = alAcabar
          void fago.empieza().then((ha) => {
            if (ha || !acabaFago) return
            acabaFago = null
            alAcabar(false)
          })
        },
        apura: () => fago.apura(),
        corta: () => fago.quita(),
      },
      caza: {
        puede: () => true,
        sale: (alAcabar) => {
          acabaCaza = alAcabar
          if (caza.llega()) return
          acabaCaza = null
          alAcabar(false)
        },
        apura: () => caza.apura(),
        // Va por detrás de la tarjeta y del logo: no estorba, solo se da prisa.
        corta: () => caza.apura(),
      },
    },
    {
      ultimo: ultimoEnAbrir(),
      recuerda: (v) => { try { window.localStorage.setItem(MEMORIA, v) } catch { /* sin memoria: empieza siempre el mismo */ } },
      ausente: () => document.hidden || sinMovimiento(),
    },
  )
  turnos.empieza()

  return {
    escribe: () => { escrito = true; turnos.escribe() },
    corta: () => turnos.corta(),
    conFago: (si) => {
      fagoPuede = si
      if (!si) fago.apura()
    },
    acaba: () => turnos.quita(),
    quita: () => {
      turnos.quita()
      caza.quita()
    },
  }
}
