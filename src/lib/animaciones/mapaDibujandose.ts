/* ════════════════════════════════════════════════════════════════════════
   Un mapa mental que se dibuja solo, en bucle: la carga de los mapas. Copia
   del pintor de la app (mapa_dibujandose.dart).

   El nodo central no se va nunca (respira, y es lo que se ve desde el primer
   fotograma). De él salen cuatro ramas de colores, una a cada lado por turno;
   en la punta de cada una salta un nodo que «escribe» su texto, y de cada
   nodo nacen sus hijos. Con el mapa entero, los nodos dan un saltito en
   cadena, como si se repasaran, y luego todo se recoge hacia el centro en
   orden inverso. Al recogerse queda solo el nodo central, igual que al
   principio: por eso el bucle no salta.

   EL BUCLE DURA 5 SEGUNDOS:

     0,10 – 1,76 s  las cuatro ramas y sus nodos, cada 0,42 s
     0,85 – 2,76 s  los seis hijos
     3,10 – 3,77 s  repaso: un saltito por nodo, en cadena
     3,95 – 4,80 s  se recoge todo hacia el centro, primero los hijos

   Los colores de las ramas son los de las categorías del editor de mapas
   (Definición, Tratamiento, Diagnóstico, Etiología); el nodo central va en el
   coral de Mapas. El dibujo vive en una caja de 240 × 170.
═══════════════════════════════════════════════════════════════════════════ */
import { CORAL, TINTA, avance, curva, rellenarRrect, rrect, tenido, trazarRrect, type Ctx } from './lienzo'

export const BASE_MAPA = { w: 240, h: 170 }
export const VUELTA_MAPA = 5
/** Fotograma quieto con «reducir movimiento»: el mapa entero. */
export const FOTOGRAMA_QUIETO_MAPA = 3

const TEXTO_GRIS = '#C9D1D8'
const CENTRO = { x: 120, y: 85 }
const TAM_CENTRO = { w: 56, h: 26 }
const TAM_RAMA = { w: 44, h: 20 }
const TAM_HIJO = { w: 30, h: 13 }

const AZUL = '#6E9BC5' // Definición
const VERDE = '#8BA888' // Tratamiento
const MOSTAZA = '#D9A441' // Diagnóstico
const MORADO = '#9B86BD' // Etiología

type Nodo = {
  x: number
  y: number
  tam: { w: number; h: number }
  color: string
  /** Índice del padre en NODOS; -1 = el centro. */
  padre: number
  /** Cuándo empieza a crecer la rama que lleva a él. */
  sale: number
  /** Puesto al recogerse: 0 es el primero que se va. */
  recoge: number
}

const nodo = (x: number, y: number, tam: Nodo['tam'], color: string, padre: number, sale: number, recoge: number): Nodo => ({
  x,
  y,
  tam,
  color,
  padre,
  sale,
  recoge,
})

/* En orden de aparición. Las ramas alternan de lado, como cuando se dibuja a
   mano: arriba a la derecha, abajo a la izquierda, abajo a la derecha y
   arriba a la izquierda. */
const NODOS: Nodo[] = [
  nodo(170, 40, TAM_RAMA, AZUL, -1, 0.1, 9),
  nodo(70, 130, TAM_RAMA, VERDE, -1, 0.52, 8),
  nodo(170, 130, TAM_RAMA, MOSTAZA, -1, 0.94, 7),
  nodo(70, 40, TAM_RAMA, MORADO, -1, 1.36, 6),
  nodo(216, 24, TAM_HIJO, AZUL, 0, 0.85, 5),
  nodo(216, 56, TAM_HIJO, AZUL, 0, 1.1, 4),
  nodo(24, 116, TAM_HIJO, VERDE, 1, 1.27, 3),
  nodo(24, 146, TAM_HIJO, VERDE, 1, 1.52, 2),
  nodo(216, 130, TAM_HIJO, MOSTAZA, 2, 1.69, 1),
  nodo(24, 40, TAM_HIJO, MORADO, 3, 2.11, 0),
]

const esHijo = (n: Nodo) => n.padre >= 0
/** Lo que tarda la rama en dibujarse. */
const dibujo = (n: Nodo) => (esHijo(n) ? 0.28 : 0.35)
/** Cuándo salta el nodo (la rama va por la mitad larga). */
const salta = (n: Nodo) => n.sale + (esHijo(n) ? 0.2 : 0.28)
/** Cuándo empieza a encogerse al recogerse. */
const seVa = (n: Nodo) => 3.95 + n.recoge * 0.05

/* La curva de cada rama, muestreada una vez con su longitud acumulada, para
   poder dibujar solo un trozo (lo que en Flutter hace `extractPath`). */
type Muestra = { x: number; y: number; d: number }
const MUESTRAS = 40
const CAMINOS: Muestra[][] = NODOS.map((n) => {
  const padre = esHijo(n) ? NODOS[n.padre] : null
  const px = padre ? padre.x : CENTRO.x
  const py = padre ? padre.y : CENTRO.y
  const anchoPadre = padre ? TAM_RAMA.w : TAM_CENTRO.w - 16
  const lado = n.x > px ? 1 : -1
  const ax = px + (lado * anchoPadre) / 2
  const ay = py
  const bx = n.x - (lado * n.tam.w) / 2
  const by = n.y
  const medio = (bx - ax) * 0.55
  const c1x = ax + medio
  const c2x = bx - medio
  const puntos: Muestra[] = []
  let d = 0
  for (let i = 0; i <= MUESTRAS; i++) {
    const s = i / MUESTRAS
    const u = 1 - s
    const x = u * u * u * ax + 3 * u * u * s * c1x + 3 * u * s * s * c2x + s * s * s * bx
    const y = u * u * u * ay + 3 * u * u * s * ay + 3 * u * s * s * by + s * s * s * by
    if (i > 0) d += Math.hypot(x - puntos[i - 1].x, y - puntos[i - 1].y)
    puntos.push({ x, y, d })
  }
  return puntos
})

/** Pinta el fotograma del segundo `t` del bucle, en unidades del dibujo (240 × 170). */
export function pintarMapa(c: Ctx, t: number, fondo = true) {
  if (fondo) pintarFondo(c)
  // Primero todas las ramas, para que pasen por debajo de los nodos.
  NODOS.forEach((n, i) => rama(c, t, n, i))
  // Los hijos antes que los de la primera fila, y el centro encima de todo.
  for (let i = NODOS.length - 1; i >= 0; i--) pintarNodo(c, t, NODOS[i], i)
  nodoCentral(c, t)
}

function pintarFondo(c: Ctx) {
  const cx = 120
  const cy = 86
  const radio = 76
  c.beginPath()
  c.arc(cx, cy, radio, 0, Math.PI * 2)
  c.fillStyle = tenido(CORAL, 0.2)
  c.fill()
  // La rejilla de puntos del lienzo del editor, solo dentro del círculo.
  c.save()
  c.beginPath()
  c.arc(cx, cy, radio, 0, Math.PI * 2)
  c.clip()
  c.fillStyle = tenido(CORAL, 0.55)
  c.beginPath()
  for (let x = 48; x <= 192; x += 12) {
    for (let y = 14; y <= 158; y += 12) {
      c.moveTo(x + 0.9, y)
      c.arc(x, y, 0.9, 0, Math.PI * 2)
    }
  }
  c.fill()
  c.restore()
}

function rama(c: Ctx, t: number, n: Nodo, i: number) {
  const crece = curva.easeOut(avance(t, n.sale, dibujo(n)))
  const recoge = curva.easeInOut(avance(t, seVa(n) + 0.12, 0.28))
  const fraccion = crece * (1 - recoge)
  if (fraccion <= 0) return
  const puntos = CAMINOS[i]
  const hasta = puntos[puntos.length - 1].d * fraccion
  c.beginPath()
  c.moveTo(puntos[0].x, puntos[0].y)
  for (let k = 1; k < puntos.length; k++) {
    const p = puntos[k]
    if (p.d >= hasta) {
      const q = puntos[k - 1]
      const f = (hasta - q.d) / (p.d - q.d || 1)
      c.lineTo(q.x + (p.x - q.x) * f, q.y + (p.y - q.y) * f)
      break
    }
    c.lineTo(p.x, p.y)
  }
  c.strokeStyle = n.color
  c.lineWidth = esHijo(n) ? 2 : 2.8
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke()
}

/** Saltito del repaso, en cadena por orden de aparición. */
const repaso = (t: number, i: number) => 0.08 * Math.sin(Math.PI * avance(t, 3.1 + i * 0.05, 0.22))

function pintarNodo(c: Ctx, t: number, n: Nodo, i: number) {
  const hijo = esHijo(n)
  const sale = curva.easeOutBack(avance(t, salta(n), hijo ? 0.35 : 0.4))
  const va = curva.easeIn(avance(t, seVa(n), 0.25))
  const escala = sale * (1 - va) + repaso(t, i)
  if (escala <= 0.01) return

  c.save()
  c.translate(n.x, n.y)
  c.scale(escala, escala)
  const x = -n.tam.w / 2
  const y = -n.tam.h / 2
  const r = hijo ? 4 : 5.5
  const sombra = hijo ? [1.5, 2] : [2, 2.5]
  rellenarRrect(c, x + sombra[0], y + sombra[1], n.tam.w, n.tam.h, r, TINTA)
  rellenarRrect(c, x, y, n.tam.w, n.tam.h, r, '#ffffff')

  // Franja del color de la categoría, a la izquierda.
  c.save()
  c.beginPath()
  rrect(c, x, y, n.tam.w, n.tam.h, r)
  c.clip()
  c.fillStyle = n.color
  c.fillRect(x, y, hijo ? 4 : 5.5, n.tam.h)
  c.restore()

  // El texto se escribe de izquierda a derecha justo después del salto.
  const escrito = curva.easeOut(avance(t, salta(n) + 0.18, hijo ? 0.25 : 0.35))
  const x0 = x + (hijo ? 8 : 10)
  if (hijo) {
    lineaTexto(c, x0, 0, 14 * escrito, 2.8)
  } else {
    lineaTexto(c, x0, -3.2, 24 * escrito, 3.2)
    lineaTexto(c, x0, 3.6, 15 * avance(escrito, 0.4, 0.6), 3.2)
  }

  trazarRrect(c, x, y, n.tam.w, n.tam.h, r, TINTA, hijo ? 1.5 : 1.8)
  c.restore()
}

function lineaTexto(c: Ctx, x: number, y: number, largo: number, grosor: number) {
  if (largo <= 0.3) return
  rellenarRrect(c, x, y - grosor / 2, largo, grosor, grosor / 2, TEXTO_GRIS)
}

function nodoCentral(c: Ctx, t: number) {
  // Respira dos veces por vuelta, y da un empujón cada vez que nace una rama.
  let escala = 1 + 0.025 * Math.sin((2 * Math.PI * t) / 2.5)
  for (let i = 0; i < 4; i++) escala += 0.05 * Math.sin(Math.PI * avance(t, NODOS[i].sale - 0.05, 0.2))
  c.save()
  c.translate(CENTRO.x, CENTRO.y)
  c.scale(escala, escala)
  const x = -TAM_CENTRO.w / 2
  const y = -TAM_CENTRO.h / 2
  rellenarRrect(c, x + 2.5, y + 3, TAM_CENTRO.w, TAM_CENTRO.h, 8, TINTA)
  rellenarRrect(c, x, y, TAM_CENTRO.w, TAM_CENTRO.h, 8, CORAL)
  rellenarRrect(c, -17, -6.2, 34, 4, 2, '#ffffff')
  rellenarRrect(c, -11, 2.2, 22, 4, 2, '#ffffff')
  trazarRrect(c, x, y, TAM_CENTRO.w, TAM_CENTRO.h, 8, TINTA, 2)
  c.restore()
}
