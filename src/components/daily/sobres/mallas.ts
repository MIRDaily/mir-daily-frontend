/* ════════════════════════════════════════════════════════════════════════
   Las mallas de los sobres (public/img/sobres/mallas.bin): las arrugas y la
   apertura, sacadas de una simulación de dos láminas de film con aire y
   cartas dentro. Los guiones que las generan están en LAB/daily-sobres/taller.

   Cada cuadro son dos caras de 65 × 87 puntos. Van en enteros de 16 bits,
   como la diferencia con los puntos vecinos y con el cuadro anterior, y con
   los bytes bajos y altos separados: así gzip las deja en 256 KB.
═══════════════════════════════════════════════════════════════════════════ */
export const NX = 65
export const NY = 87
const CARA = NX * NY
/** Valores de un cuadro: dos caras, tres coordenadas por punto. */
const T = 2 * CARA * 3

export interface Mallas {
  /** Cuadros en total: los de la apertura del Daily y, detrás, los otros dos sobres. */
  cuadros: number
  /** Cuántos de esos son la apertura. */
  abiertos: number
  /** RGBA en coma flotante, para subirla tal cual como textura de NX·2 × NY·cuadros. */
  forma: Float32Array
}

export function descifraMallas(b: ArrayBuffer): Mallas {
  const [cuadros, abiertos] = new Uint32Array(b, 0, 2)
  const n = cuadros * T
  const u = new Uint8Array(b, 8)
  const dv = new Int16Array(n)
  const dw = new Uint8Array(dv.buffer)
  for (let a = 0; a < n; a++) {
    dw[a * 2] = u[a]
    dw[a * 2 + 1] = u[n + a]
  }
  const forma = new Float32Array(cuadros * CARA * 2 * 4)
  const ant = new Int32Array(T)
  const q = new Int32Array(T)
  const y = NX * 3
  for (let f = 0, o = 0; f < cuadros; f++) {
    if (f >= abiertos) ant.fill(0)
    for (let a = 0; a < T; a++, o++) {
      const p = Math.floor(a / 3)
      const enCara = p % CARA
      const i = enCara % NX
      const j = Math.floor(enCara / NX)
      let v = dv[o] + ant[a]
      if (i) v += q[a - 3] - ant[a - 3]
      if (j) v += q[a - y] - ant[a - y] - (i ? q[a - y - 3] - ant[a - y - 3] : 0)
      q[a] = v
      const cara = p >= CARA ? 1 : 0
      forma[((f * NY + j) * NX * 2 + cara * NX + i) * 4 + (a % 3)] = v / 8000
    }
    ant.set(q)
  }
  return { cuadros, abiertos, forma }
}

export async function leeMallas(r: Response): Promise<Mallas> {
  if (!r.ok || !r.body) throw new Error(`Sin mallas de los sobres: ${r.status}`)
  return descifraMallas(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
