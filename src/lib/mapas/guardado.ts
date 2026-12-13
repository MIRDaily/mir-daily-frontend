import type { GraphDoc } from '@/lib/mapas/graph'

// El guardado de un mapa abierto en el editor, sin React ni Supabase (se prueba entero en
// test/mapasGuardado.test.ts). Tres reglas:
//
// 1. Nada se queda pendiente. Antes, lo que se cambiaba mientras un guardado estaba en marcha se
//    quedaba sin guardar si ese guardado tardaba más que el autoguardado (900 ms), y la barra decía
//    «Guardado» con cambios por guardar. Ahora, al terminar cada guardado se mira si hay algo nuevo.
// 2. Nada se pisa. Solo se escribe si el mapa sigue como se leyó (su `updated_at`, que lo pone la base
//    de datos). Si no, alguien guardó antes: otra pestaña, otro dispositivo o la app.
// 3. Nada se pierde. Ante un choque se pregunta; si se sale sin contestar, lo de aquí va a una copia.

export type ContenidoMapa = { title: string; doc: GraphDoc }

/** El mapa tal como está en la base de datos. */
export type MapaEnLaBase = { title: string; doc: unknown; updated_at: string; deleted_at: string | null }

export type MarcaMapa = { updated_at: string; deleted_at: string | null }

export type AlmacenMapa = {
  /** Escribe solo si `updated_at` sigue siendo `desde`. null: ya no lo es (o el mapa no existe). */
  guardar(c: ContenidoMapa, desde: string): Promise<MarcaMapa | null>
  leer(): Promise<MapaEnLaBase | null>
  marca(): Promise<MarcaMapa | null>
  /** Crea otro mapa con este contenido y devuelve su id. */
  copiar(c: ContenidoMapa): Promise<string>
}

export type EstadoGuardado =
  | { tipo: 'guardado' | 'pendiente' | 'guardando' }
  /** `definitivo`: reintentarlo igual no sirve (no cabe, es demasiado grande…). */
  | { tipo: 'error'; mensaje: string; definitivo: boolean }
  /** Se guardó en otro sitio. `otro` es lo que hay ahora; null, si el mapa ya no existe. */
  | { tipo: 'conflicto'; otro: MapaEnLaBase | null }

/** Un fallo al guardar que no se arregla repitiendo: el mensaje se enseña tal cual. */
export class ErrorMapa extends Error {
  readonly definitivo: boolean
  constructor(mensaje: string, definitivo = false) {
    super(mensaje)
    this.name = 'ErrorMapa'
    this.definitivo = definitivo
  }
}

type Opciones = {
  /** Lo que se leyó al abrirlo. */
  base: { title: string; doc: unknown; updated_at: string }
  /** La foto de lo ya guardado (`fotoDe`), o '' si lo abierto aún hay que guardarlo (un árbol recién convertido). */
  guardada: string
  /** Lo que hay ahora en el editor. null: nada que guardar (un mapa sin nodos es un estado roto). */
  contenido: () => ContenidoMapa | null
  almacen: AlmacenMapa
  alCambiar: (e: EstadoGuardado) => void
  /** Alguien lo renombró fuera y aquí no se había tocado el título: se adopta el nuevo. */
  alTitulo: (title: string) => void
  /** Hay una versión más nueva y aquí no hay nada que perder. */
  alHaberOtra: (otro: MapaEnLaBase) => void
  /** Está (o ya no está) en la papelera. */
  alPapelera?: (en: boolean) => void
  /** Se ha guardado: para avisar a las demás pestañas. */
  alGuardar?: (updated_at: string) => void
  /** Lo que hay por guardar lo ha puesto el editor al abrir (convertir el árbol), no el usuario. */
  soloAutomatico?: () => boolean
  esperaMs?: number
  reintentoMs?: number
}

/** Lo que se compara para saber si hay algo nuevo. */
export const fotoDe = (c: ContenidoMapa) => JSON.stringify({ ...c.doc, title: c.title })

/** El mismo texto para el mismo contenido: la base de datos (jsonb) devuelve las claves en otro orden. */
export function canonico(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map((x) => canonico(x ?? null)).join(',')}]`
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonico(o[k])}`).join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}
const igualDoc = (a: unknown, b: unknown) => canonico(a) === canonico(b)

export const tituloDeCopia = (title: string) => `${(title.trim() || 'Mapa sin título').slice(0, 170)} (copia con tus cambios)`

const pausa = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export class GuardadorMapa {
  private base: { title: string; doc: unknown; updated_at: string }
  private guardada: string
  /** Se mandó y no se supo si llegó (falló la red): si está en la base, es nuestro y no un choque. */
  private enDuda: ContenidoMapa | null = null
  private enCurso: Promise<void> | null = null
  private temporizador: ReturnType<typeof setTimeout> | null = null
  private estado: EstadoGuardado = { tipo: 'guardado' }
  private choque: { otro: MapaEnLaBase | null } | null = null
  private cerrado = false
  private comprobando = false

  private readonly o: Opciones

  constructor(o: Opciones) {
    this.o = o
    this.base = { ...o.base }
    this.guardada = o.guardada
  }

  /** ¿Está guardado todo lo que se ve? */
  limpio(): boolean {
    const c = this.o.contenido()
    return !c || fotoDe(c) === this.guardada
  }

  get fecha(): string {
    return this.base.updated_at
  }

  /** Ha cambiado algo en el editor: se guarda cuando pare un momento. */
  cambiado() {
    if (this.cerrado || this.choque) return
    if (this.estado.tipo === 'guardado') this.decir({ tipo: 'pendiente' })
    this.programar(this.o.esperaMs ?? 900)
  }

  /** Guarda lo que haya, ya. Si hay un guardado en marcha, lo nuevo va detrás en el mismo viaje. */
  async guardarAhora(): Promise<void> {
    this.quitarTemporizador()
    if (this.enCurso) return this.enCurso
    const p = this.vaciar()
    this.enCurso = p
    try {
      await p
    } finally {
      if (this.enCurso === p) this.enCurso = null
    }
  }

  /** Al volver a la pestaña: ¿lo ha cambiado alguien mientras tanto? Solo si aquí no hay nada sin guardar. */
  async comprobar(): Promise<void> {
    const ocupado = () => this.cerrado || !!this.choque || !!this.enCurso || !this.limpio()
    if (this.comprobando || ocupado()) return
    this.comprobando = true
    const m = await this.o.almacen.marca().catch(() => null)
    const otro = m && m.updated_at !== this.base.updated_at ? await this.o.almacen.leer().catch(() => null) : null
    this.comprobando = false
    if (!m || ocupado()) return
    this.o.alPapelera?.(m.deleted_at !== null)
    if (!otro || otro.updated_at === this.base.updated_at) return
    if (!igualDoc(otro.doc, this.base.doc)) return this.o.alHaberOtra(otro)
    // Como mucho, otro título: se cambia sin recargar el mapa.
    if (otro.title !== this.base.title) this.o.alTitulo(otro.title)
    this.base = { title: otro.title, doc: otro.doc, updated_at: otro.updated_at }
    const c = this.o.contenido()
    if (c) this.guardada = fotoDe(c)
  }

  // ---- El usuario decide ante un choque ---------------------------------------------------------

  /** Lo de aquí sustituye a lo otro. */
  async quedarmeLoMio(): Promise<void> {
    const otro = this.choque?.otro
    if (!otro) return
    this.base = { title: otro.title, doc: otro.doc, updated_at: otro.updated_at }
    this.choque = null
    await this.guardarAhora()
  }

  /** Lo de aquí va a un mapa nuevo; el otro se queda como está. Devuelve el id de la copia. */
  async guardarEnCopia(): Promise<string | null> {
    const c = this.o.contenido()
    if (!c) return null
    const id = await this.o.almacen.copiar({ title: tituloDeCopia(c.title), doc: c.doc })
    this.guardada = fotoDe(c)
    return id
  }

  /** Se deja lo de aquí y se abre lo otro (recién leído). */
  async verLoOtro(): Promise<MapaEnLaBase | null> {
    const otro = await this.o.almacen.leer()
    const c = this.o.contenido()
    if (otro && c) this.guardada = fotoDe(c)
    return otro
  }

  // ---- Abrir y cerrar el editor -----------------------------------------------------------------

  /** React monta dos veces en desarrollo: tras un `cerrar`, se puede volver a abrir. */
  abrir() {
    this.cerrado = false
  }

  /**
   * Se sale del editor: se guarda lo pendiente detrás de lo que esté en marcha. Si choca (o había un
   * choque sin resolver), va a una copia. Se reintenta un poco si falla la red.
   */
  async cerrar(): Promise<void> {
    this.cerrado = true
    this.quitarTemporizador()
    for (let i = 0; i < 4 && this.cerrado; i++) {
      if (this.enCurso) await this.enCurso.catch(() => {})
      if (this.limpio() || !this.cerrado) return
      await this.guardarAhora()
      if (this.limpio() || !this.cerrado) return
      if (this.estado.tipo === 'error' && this.estado.definitivo) return
      await pausa(this.o.reintentoMs ?? 4000)
    }
  }

  // ---- Por dentro -------------------------------------------------------------------------------

  private decir(e: EstadoGuardado) {
    this.estado = e
    if (!this.cerrado) this.o.alCambiar(e)
  }

  private programar(ms: number) {
    this.quitarTemporizador()
    this.temporizador = setTimeout(() => {
      this.temporizador = null
      void this.guardarAhora()
    }, ms)
  }

  private quitarTemporizador() {
    if (this.temporizador) clearTimeout(this.temporizador)
    this.temporizador = null
  }

  private async vaciar(): Promise<void> {
    for (let vuelta = 0; ; vuelta++) {
      const c = this.o.contenido()
      if (!c) return
      const foto = fotoDe(c)
      if (foto === this.guardada) return this.decir({ tipo: 'guardado' })
      if (this.choque) return this.cerrado ? this.aUnaCopia() : undefined
      this.decir({ tipo: 'guardando' })
      let marca: MarcaMapa | null
      try {
        marca = await this.o.almacen.guardar(c, this.base.updated_at)
      } catch (e) {
        if (!(e instanceof ErrorMapa && e.definitivo)) this.enDuda = c
        return this.fallo(e)
      }
      if (!marca) {
        if (vuelta > 20) return this.fallo(new ErrorMapa('No se pudo guardar'))
        if (await this.alguienGuardoAntes(c)) continue
        return
      }
      this.anotar(c, marca)
      // ¿Se ha tocado algo mientras se guardaba? Si el autoguardado está por saltar, lo hará él; si ya
      // saltó (este guardado tardó más), nadie más lo va a guardar: se sigue aquí.
      if (this.limpio()) return this.decir({ tipo: 'guardado' })
      if (this.temporizador) return this.decir({ tipo: 'pendiente' })
    }
  }

  private anotar(c: ContenidoMapa, marca: MarcaMapa) {
    this.base = { title: c.title, doc: c.doc, updated_at: marca.updated_at }
    this.guardada = fotoDe(c)
    this.enDuda = null
    if (!this.cerrado) this.o.alPapelera?.(marca.deleted_at !== null)
    this.o.alGuardar?.(marca.updated_at)
  }

  /** El mapa ya no está como se leyó. true: no era un choque y se puede volver a guardar. */
  private async alguienGuardoAntes(c: ContenidoMapa): Promise<boolean> {
    let otro: MapaEnLaBase | null
    try {
      otro = await this.o.almacen.leer()
    } catch (e) {
      this.fallo(e)
      return false
    }
    if (otro) {
      // Lo guardamos nosotros y la respuesta se perdió por el camino.
      for (const mio of [this.enDuda, c]) {
        if (mio && mio.title === otro.title && igualDoc(mio.doc, otro.doc)) {
          this.anotar(mio, otro)
          return true
        }
      }
      // Solo le cambiaron el título: no hay nada que elegir si aquí no se tocó.
      if (igualDoc(otro.doc, this.base.doc) && (otro.title === this.base.title || c.title === this.base.title)) {
        if (otro.title !== this.base.title) this.o.alTitulo(otro.title)
        this.base = { title: otro.title, doc: otro.doc, updated_at: otro.updated_at }
        return true
      }
      if (this.o.soloAutomatico?.()) {
        this.guardada = fotoDe(c)
        this.decir({ tipo: 'guardado' })
        if (!this.cerrado) this.o.alHaberOtra(otro)
        return false
      }
    }
    if (this.cerrado) {
      await this.aUnaCopia()
      return false
    }
    this.choque = { otro }
    this.quitarTemporizador()
    this.decir({ tipo: 'conflicto', otro })
    return false
  }

  private async aUnaCopia() {
    try {
      await this.guardarEnCopia()
    } catch (e) {
      this.fallo(e)
    }
  }

  private fallo(e: unknown) {
    const definitivo = e instanceof ErrorMapa && e.definitivo
    this.decir({ tipo: 'error', mensaje: e instanceof Error ? e.message : 'No se pudo guardar', definitivo })
    if (!definitivo && !this.cerrado && !this.temporizador) this.programar(this.o.reintentoMs ?? 4000)
  }
}

// ---- Guardados que siguen después de salir del editor ---------------------------------------------
// Volver a abrir el mapa (o la lista) antes de que termine el último guardado enseñaba lo de antes.

const saliendo = new Map<string, Promise<void>>()

export function seguirGuardado(mapId: string, p: Promise<void>) {
  const limpia = p.catch(() => {}).then(() => {
    if (saliendo.get(mapId) === limpia) saliendo.delete(mapId)
  })
  saliendo.set(mapId, limpia)
}

/** Espera (como mucho `topeMs`) a lo que se esté guardando de un mapa, o de todos. */
export async function esperarGuardados(mapId?: string, topeMs = 4000): Promise<void> {
  const p = mapId ? [saliendo.get(mapId)] : [...saliendo.values()]
  if (p.some(Boolean)) await Promise.race([Promise.all(p), pausa(topeMs)])
}
