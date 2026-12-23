/**
 * Registro central de variantes de landing.
 *
 * Para añadir una landing nueva:
 *   1. Crea el componente en src/components/landing/<Nombre>.tsx
 *   2. Crea la ruta en src/app/<slug>/page.tsx que lo renderice
 *   3. Añade una entrada a este array
 *
 * La galería (/landings) y el selector flotante se actualizan solos.
 */

export type LandingVariant = {
  slug: string
  path: string
  name: string
  emoji: string
  description: string
  /** Colores para la mini-preview de la galería y el selector */
  preview: {
    bg: string
    accent: string
    text: string
  }
}

export const LANDING_VARIANTS: LandingVariant[] = [
  {
    slug: 'clasica',
    path: '/',
    name: 'Clásica · Modo día',
    emoji: '☀️',
    description:
      'Crema y coral, pregunta MIR interactiva con confeti, marquee de especialidades y tarjetas con micro-animaciones.',
    preview: {
      bg: '#FAF7F4',
      accent: '#D4978C',
      text: '#171312',
    },
  },
  {
    slug: 'nocturna',
    path: '/landing-v2',
    name: 'Guardia nocturna',
    emoji: '🌙',
    description:
      'Tema oscuro con ECG latiendo, cuenta atrás real hasta la próxima Daily, bento grid con spotlight y timeline luminosa.',
    preview: {
      bg: '#211D1A',
      accent: '#E2A99E',
      text: '#F5F1EC',
    },
  },
  {
    slug: 'atlas',
    path: '/atlas',
    name: 'Atlas vivo',
    emoji: '🔬',
    description:
      'Fondo de cuaderno de anatomía con células flotando (leucocito, eritrocito, virus) y un visor de especímenes interactivo que revela su asignatura MIR.',
    preview: {
      bg: '#FAF7F4',
      accent: '#7C3AED',
      text: '#171312',
    },
  },
  {
    slug: 'recta-final',
    path: '/recta-final',
    name: 'Recta final MIR',
    emoji: '🎯',
    description:
      'Centrada en el examen: cuenta atrás real al día del MIR y un simulador de percentil interactivo (aciertos → nota neta, percentil y puesto sobre la campana).',
    preview: {
      bg: '#FAF7F4',
      accent: '#D4978C',
      text: '#171312',
    },
  },
  {
    slug: 'bienvenida',
    path: '/bienvenida',
    name: 'Bienvenida parallax',
    emoji: '🚪',
    description:
      'Basada en la pantalla de inicio de sesión: logo grande, lluvia de células en 3 profundidades con parallax de scroll y ratón, y tarjeta con slider de píldora como la de /auth.',
    preview: {
      bg: '#FAF7F4',
      accent: '#E2A99E',
      text: '#171312',
    },
  },
  {
    slug: 'editorial',
    path: '/editorial',
    name: 'Editorial (IA)',
    emoji: '🎨',
    description:
      'Construida con los recursos ilustrados generados por IA: hero fotográfico con parallax, pregunta interactiva, features con ilustraciones editoriales y mockup del ranking. Verde petróleo + coral.',
    preview: {
      bg: '#FAF7F4',
      accent: '#2F5D5A',
      text: '#171312',
    },
  },
  {
    slug: 'cozy',
    path: '/cozy',
    name: 'Cozy (IA)',
    emoji: '🧸',
    description:
      'Recursos cartoony cozy fieles a la app (sobre, mascota pebble, ranking, Sala Zen) con vídeo hero cozy, más una sección de microscopía real (sangre, Gram, histología). Coral primario.',
    preview: {
      bg: '#FAF7F4',
      accent: '#D4978C',
      text: '#171312',
    },
  },
  {
    slug: 'sinapsis',
    path: '/sinapsis',
    name: 'Sinapsis',
    emoji: '🧠',
    description:
      'La clásica con un scrollytelling bajo las features: una neurona crece con tu scroll, ramifica dendritas y conecta tarjetas sobre cómo la rutina diaria consolida el conocimiento.',
    preview: {
      bg: '#FAF7F4',
      accent: '#B87A6F',
      text: '#171312',
    },
  },
  {
    slug: 'goo',
    path: '/goo',
    name: 'Goo neuronal 3D',
    emoji: '🫧',
    description:
      'La clásica con un organismo neuronal 3D (WebGL) bajo las features: materia blanda que crece con el scroll y que puedes deformar, agarrar, estirar y romper — las conexiones vuelven a fusionarse solas.',
    preview: {
      bg: '#FAF7F4',
      accent: '#D4978C',
      text: '#171312',
    },
  },
  {
    slug: 'falla-aqui',
    path: '/falla-aqui',
    name: 'Falla aquí',
    emoji: '🔁',
    description:
      'Para vender claro qué es y cómo funciona: respondes una pregunta de 2020, ves que volvió a caer en 2024 y la sigues por el Daily, el Panel, el repaso y el examen. 2.257 puntos, uno por pregunta del banco, dibujan toda la página. Con planes, precio y dudas.',
    preview: {
      bg: '#FAF7F4',
      accent: '#D9644F',
      text: '#2C3E50',
    },
  },
  {
    slug: 'una-vuelta',
    path: '/una-vuelta',
    name: 'Una vuelta completa',
    emoji: '🫀',
    description:
      'La página es una circulación: la sangre sale del corazón y pasa por una sinapsis, un ribosoma, un glomérulo y unos pulmones antes de volver. Cada órgano, animado en Lottie, explica una herramienta con su mecanismo real. Con una taquicardia ventricular que se resuelve contestando una pregunta del MIR.',
    preview: {
      bg: '#F7CFC4',
      accent: '#C2372C',
      text: '#22313F',
    },
  },
]
