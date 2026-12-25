import type { GrupoPodio, GuionAscensor } from './ascensor'
import type { Aspecto } from './medico'
import type { Entrada } from './puertas'

export type JugadorPista = { id: string; nombre: string; avatar: number; conectado?: boolean; anfitrion?: boolean; bot?: boolean }

/** Alguien en su calle. */
type Corredor = { id: string; nombre: string; pos: number | null; desde: number; yendose: number | null; conectado: boolean; aspecto: Aspecto; gesto?: { tipo: string } | null }

type DatosEscena = {
  modo?: string
  /** Guardia: corazones sobre cada uno en la salida. */
  vidas?: number
  /** La línea bajo «preparados… listos… ¡ya!». */
  regla?: string
  grupos?: GrupoPodio[]
  guion?: GuionAscensor
  /** «Las puertas»: a quién se espera y a qué hora se sale. */
  entrada?: Entrada
  /** «Las puertas»: el reparto de monturas. Null, que se vuelva a hacer. */
  reparto?: null
  /** «Las puertas»: no hay pista detrás; nacen cerradas. */
  deGolpe?: boolean
}

export class Estadio {
  constructor(lienzo: HTMLCanvasElement, opciones?: { imagen?: (avatar: number) => HTMLImageElement | null; quieto?: boolean })
  quieto: boolean
  escena: 'calienta' | 'salida' | 'puertas' | 'ascensor' | 'ascensorDibujado'
  /** Segundos: la hora del último fotograma y la del principio de la escena. */
  t: number
  t0: number
  yo: string | null
  regla?: string
  vidas: number
  modo: string
  guion?: GuionAscensor
  /** «Las puertas»: lo que sabe de la partida, el segundo de la escena (se para mientras se espera) y quién se ha estampado ya. */
  entrada?: Entrada
  hora?: number
  reparto?: { lista: { r: { id: string }; x: number; falta: boolean; vivo: number }[] } | null
  /** 0, saltitos de espera; 1, agachados en los tacos. `tension` va hacia `tensionMeta`. */
  tension: number
  tensionMeta: number
  /** 0, la pista de la sala; 1, a pantalla completa, con las gradas. */
  abierto: number
  /** Dónde cae la línea de salida en la sala, de 0 a 1 a lo ancho. */
  lineaSala?: number
  /** El final: los píxeles que tapa la página por arriba (el titular) y por abajo (los mandos y los resultados que asoman). */
  encima: { arriba: number; abajo: number }
  /** Hasta dónde llega el marcador de la sala: la pista empieza debajo. Null: no hay marcador. */
  techo: number | null
  /** En qué calle libre hay un botón puesto encima, que no hay que rotular. −1, en ninguna. */
  boton: number
  /** Las vidas ya se veían en la sala: en la salida no vuelven a aparecer. */
  yaVidas: boolean
  vidasSala: number
  /** La calle iluminada. */
  mirada: number | null
  /** Se está moviendo alguien: lo pone `pinta`. */
  viva: boolean
  primeraLibre?: number
  geo: { calles: { x: number; y: number; alto: number; esc: number }[] } | null
  corredores: Corredor[]
  /** Lo que ocupa cada calle: crece y mengua al entrar y salir gente. */
  pesos: number[]
  /** Reparte la pista en calles. `dt`: los segundos desde la última vez. */
  pista(dt: number): unknown
  quienEn(x: number, y: number): Corredor | null
  /** Le pide un gesto a alguien (personajes.js). */
  haz(id: string, gesto: string, dentroDe?: number): void
  ponVidas(n: number): void
  /** El modo, pintado en el suelo. */
  escribe(texto: string): void
  /** Hay que volver a pintar el fondo (cambió la letra). */
  fondoClave: string
  tamano(w: number, h: number): void
  jugadores(lista: JugadorPista[], yo: string | null, opciones?: { libres?: number; deGolpe?: boolean }): void
  pon(escena: Estadio['escena'], datos?: DatosEscena): void
  pinta(t: number): void
}
