/* ════════════════════════════════════════════════════════════════════════
   El sonido de Versus. Las pistas (public/versus/sonido) se mezclan en LAB/versus
   (muertes/sonido y sonido/partida.py) y las trae LAB/versus/a-la-web.py.

   Se nombran por su carpeta: `partida/acierto`, `muertes/globo`, `conjuntas/bolera-5`.
   Hay que pedirlas antes de que hagan falta; si una no ha llegado, eso no suena y ya está.

   Tres maneras de sonar:
     toca    de una vez, ahora mismo
     pista   pegada a un dibujo: en cada fotograma se le dice por qué segundo va. Si para, frena o salta, va detrás
     guion   una lista de cosas que pasan. Si el tiempo salta, no las dispara todas de golpe
═══════════════════════════════════════════════════════════════════════════ */

const CLAVE = 'versus-sonido'
/** Para no dar chasquidos al cortar, y cuánto se deja que una pista se despegue de su dibujo (s). */
const CRUCE = 0.012
const DESFASE = 0.06

const datos = new Map<string, AudioBuffer>()
const crudos = new Map<string, ArrayBuffer>()
const pedidos = new Map<string, Promise<unknown>>()
const oyentes = new Set<() => void>()
/** Todo lo que se puede callar. */
const suenan = new Set<{ calla: (segundos?: number) => void }>()

let mesa: { ctx: AudioContext; salida: GainNode } | null = null
/** Cuántos sitios de la página lo necesitan ahora. */
let velas = 0
let activo: boolean | null = null

// ---- Si se quiere oír ------------------------------------------------------------------------------

/** Si el jugador quiere sonido. Se recuerda; de fábrica, sí. */
export function haySonido(): boolean {
  if (activo === null) {
    try {
      activo = localStorage.getItem(CLAVE) !== 'no'
    } catch {
      activo = true
    }
  }
  return activo
}

export function alCambiarSonido(fn: () => void) {
  oyentes.add(fn)
  return () => {
    oyentes.delete(fn)
  }
}

export function ponSonido(si: boolean) {
  if (si === haySonido()) return
  activo = si
  try {
    localStorage.setItem(CLAVE, si ? 'si' : 'no')
  } catch {
    // Sin poder guardarlo, vale para esta visita.
  }
  if (si) void despierta().then(muestra)
  else corta(0.1)
  oyentes.forEach((fn) => fn())
}

// ---- El audio del navegador ------------------------------------------------------------------------

function abre() {
  if (mesa || typeof window === 'undefined' || !window.AudioContext) return mesa
  // En el iPhone: que no corte la música de quien juega y que respete el interruptor de silencio.
  try {
    const sesion = (navigator as { audioSession?: { type: string } }).audioSession
    if (sesion) sesion.type = 'ambient'
  } catch {
    // No lo tiene.
  }
  const ctx = new AudioContext()
  const salida = ctx.createGain()
  salida.gain.value = 0.85
  // Con varias cosas a la vez (la ovación, los fuegos y la fanfarria), que no se pase de volumen.
  const tope = ctx.createDynamicsCompressor()
  tope.threshold.value = -5
  tope.knee.value = 4
  tope.ratio.value = 12
  tope.attack.value = 0.003
  tope.release.value = 0.12
  salida.connect(tope).connect(ctx.destination)
  // El navegador no deja sonar hasta que se toca algo. Con el dedo cuenta al levantarlo, no al apoyarlo.
  for (const ev of ['click', 'touchend', 'keydown']) {
    window.addEventListener(ev, () => {
      if (velas > 0 && haySonido() && ctx.state !== 'running') void despierta()
    }, true)
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) corta(0.05)
  })
  mesa = { ctx, salida }
  return mesa
}

async function despierta() {
  const m = abre()
  if (m && m.ctx.state !== 'running') await m.ctx.resume().catch(() => {})
}

/** El audio, si puede sonar ahora mismo. */
const lista = () => (haySonido() && mesa?.ctx.state === 'running' && !document.hidden ? mesa : null)

/** Va a hacer falta: se despierta en cuanto el navegador deje. Devuelve cómo decir que ya no. */
export function vigilaSonido(): () => void {
  velas++
  if (haySonido()) void despierta()
  let soltada = false
  return () => {
    if (soltada) return
    soltada = true
    velas--
    window.setTimeout(() => {
      if (velas === 0 && suenan.size === 0) void mesa?.ctx.suspend()
    }, 1200)
  }
}

export function corta(segundos = 0.12) {
  for (const x of [...suenan]) x.calla(segundos)
}

// ---- Ficheros --------------------------------------------------------------------------------------

/** Una petición por fichero, aunque lo pidan varios a la vez. */
function una(clave: string, haz: () => Promise<unknown>) {
  let p = pedidos.get(clave)
  if (!p) {
    p = haz().finally(() => pedidos.delete(clave))
    pedidos.set(clave, p)
  }
  return p
}

function descarga(id: string): Promise<unknown> {
  if (crudos.has(id) || datos.has(id)) return Promise.resolve()
  return una(`t:${id}`, async () => {
    const r = await fetch(`/versus/sonido/${id}.mp3`)
    if (!r.ok) throw new Error(id)
    crudos.set(id, await r.arrayBuffer())
  })
}

/** Los descarga, sin descomprimir: descomprimido, un segundo ocupa 0,4 MB. */
export function traeSonidos(ids: readonly string[]) {
  if (haySonido()) for (const id of ids) void descarga(id).catch(() => {})
}

/** Los deja listos para sonar. */
export function preparaSonidos(ids: readonly string[]) {
  if (!haySonido()) return
  const m = abre()
  if (!m) return
  for (const id of ids) {
    if (datos.has(id)) continue
    void una(`p:${id}`, async () => {
      await descarga(id)
      const b = await m.ctx.decodeAudioData((crudos.get(id) as ArrayBuffer).slice(0))
      datos.set(id, b)
      if (b.duration < 2) crudos.delete(id)
    }).catch(() => {})
  }
}

/** Libera la memoria. */
export function olvidaSonido(id: string) {
  datos.delete(id)
  crudos.delete(id)
}

// ---- Que suene -------------------------------------------------------------------------------------

/** Baja a cero en esos segundos y se para. */
function apaga(ctx: AudioContext, n: AudioBufferSourceNode, g: GainNode, segundos: number) {
  const t = ctx.currentTime
  g.gain.cancelScheduledValues(t)
  g.gain.setValueAtTime(g.gain.value, t)
  g.gain.linearRampToValueAtTime(0, t + segundos)
  n.stop(t + segundos + 0.01)
}

/** `lado`: de −1 a 1. `tono`: 2, una octava arriba. `dura`: se corta a los tantos segundos. */
export function toca(id: string, { vol = 1, lado = 0, tono = 1, dura }: { vol?: number; lado?: number; tono?: number; dura?: number } = {}) {
  const b = datos.get(id)
  const m = lista()
  if (!b || !m) return
  const { ctx, salida } = m
  const t = ctx.currentTime
  const n = ctx.createBufferSource()
  const g = ctx.createGain()
  n.buffer = b
  n.playbackRate.value = tono
  g.gain.value = vol
  if (lado) {
    const p = ctx.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, lado))
    n.connect(g).connect(p).connect(salida)
  } else n.connect(g).connect(salida)
  n.start(t)
  const yo = {
    calla(segundos = 0.08) {
      if (suenan.delete(yo)) apaga(ctx, n, g, segundos)
    },
  }
  if (dura !== undefined && dura < b.duration / tono) {
    g.gain.setValueAtTime(vol, t + Math.max(0, dura - 0.05))
    g.gain.linearRampToValueAtTime(0, t + dura)
    n.stop(t + dura + 0.01)
  }
  n.onended = () => suenan.delete(yo)
  suenan.add(yo)
}

export type Pista = { pon: (segundo: number, ritmo?: number) => void; calla: (segundos?: number) => void }

export function pista(id: string, vol = 1): Pista {
  let va: { n: AudioBufferSourceNode; g: GainNode; ctx: AudioContext; t0: number; de: number; ritmo: number } | null = null
  const yo: Pista = {
    calla(segundos = 0.07) {
      if (!va) return
      const { n, g, ctx } = va
      va = null
      suenan.delete(yo)
      apaga(ctx, n, g, segundos)
    },
    pon(s, ritmo = 1) {
      const b = datos.get(id)
      if (!haySonido()) return yo.calla()
      const m = lista()
      if (!b || !m) return
      const { ctx, salida } = m
      const t = ctx.currentTime
      // Lo que hay que mandar ya para que se oiga cuando se vea.
      const de = s + Math.min(0.25, (ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * ritmo
      if (va && va.ritmo === ritmo && Math.abs(va.de + (t - va.t0) * ritmo - de) < DESFASE) return
      yo.calla(CRUCE)
      if (de >= b.duration) return
      const n = ctx.createBufferSource()
      const g = ctx.createGain()
      n.buffer = b
      n.playbackRate.value = ritmo
      n.connect(g).connect(salida)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(vol, t + (de < 0.1 ? 0.002 : CRUCE))
      n.start(t, Math.max(0, de))
      n.onended = () => {
        if (va?.n !== n) return
        va = null
        suenan.delete(yo)
      }
      va = { n, g, ctx, t0: t, de, ritmo }
      suenan.add(yo)
    },
  }
  return yo
}

/** Se le dice por qué segundo va y dispara lo que toque. Devuelve true si el tiempo ha saltado (una pestaña
    dormida, «Saltar»): lo que quedaba por medio ya no cuenta. */
export function guion(cosas: readonly (readonly [number, () => void])[]) {
  const l = [...cosas].sort((a, b) => a[0] - b[0])
  let i = 0
  let antes: number | null = null
  return (ts: number): boolean => {
    const salto = antes !== null && (ts < antes - 0.05 || ts > antes + 0.5)
    antes = ts
    if (salto) {
      const q = l.findIndex((x) => x[0] > ts)
      i = q < 0 ? l.length : q
      return true
    }
    while (i < l.length && l[i][0] <= ts) {
      const [t, fn] = l[i++]
      if (ts - t < 0.5) fn()
    }
    return false
  }
}

/** Dos notas: para que quien lo enciende sepa a qué volumen lo tiene. */
function muestra() {
  const m = lista()
  if (!m) return
  const { ctx, salida } = m
  ;[587.33, 880].forEach((hz, i) => {
    const t = ctx.currentTime + 0.02 + i * 0.09
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'triangle'
    o.frequency.value = hz
    o.connect(g).connect(salida)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.16, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26)
    o.start(t)
    o.stop(t + 0.28)
  })
}

// ---- Lo de la partida ------------------------------------------------------------------------------

/** Los cortos: se piden en la sala y se quedan. */
export const CORTOS = ['entra', 'sale', 'preparados', 'listos', 'pistoletazo', 'portazo', 'estampa', 'estampida', 'bata', 'pregunta', 'elige', 'tic', 'cierra', 'cara', 'acierto', 'fallo', 'blanco', 'puntos', 'corre', 'lider', 'sube', 'vida', 'cuenta'] as const
/** Los del podio, y lo que suena en cada sala del ascensor. */
export const FINAL = ['fanfarria', 'cierre', 'aplauso', 'fuego', 'motor', 'planta', 'puerta_abre', 'puerta_cierra', 'elegido', 'guante', 'aleja'] as const
export const SALAS = ['azotea', 'urgencias', 'quirofano', 'radiologia', 'laboratorio', 'biblioteca', 'cafeteria', 'archivo'] as const
type DePartida = (typeof CORTOS)[number] | (typeof FINAL)[number]

export const suena = (id: DePartida, o?: Parameters<typeof toca>[1]) => toca(`partida/${id}`, o)
export const dePartida = (ids: readonly string[]) => ids.map((id) => `partida/${id}`)
