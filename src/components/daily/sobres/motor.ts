/* ════════════════════════════════════════════════════════════════════════
   Los sobres del Daily en dibujo animado: contorno grueso de tinta, luz en
   tres tonos y sombra dura, como las pegatinas de la web. WebGL2 sin
   librerías.

   Solo gasta mientras algo se mueve o alguien mira: 30 imágenes por segundo
   flotando y ninguna tras 27 s sin tocar nada, con la pestaña oculta o con
   los sobres fuera de la pantalla. Si va lento, baja la resolución.

   No sabe nada de la página: SobresCartoon.tsx le dice cuánto miden las
   cosas, cuándo girar y cuándo abrir. El prototipo, con sus variantes, está
   en LAB/daily-sobres.
═══════════════════════════════════════════════════════════════════════════ */
import {
  DIARIO, ESPERA_CENTRAR, HORA, LEJOS, avance, cima, cuadroEn, lim, lleva, mez, reparto, repartoQuieto, sitio, sua,
  type Apertura, type Matriz, type Naipe,
} from './coreografia'
import { CARTA, COLOR, SOBRES, TINTA, atlas, cargaLetra, efectos, impreso, type Zona } from './dibujo'
import { NX, NY, leeMallas } from './mallas'
import { F_CARTA, F_LAMINA, F_NADA, F_TINTA, V_CARTA, V_FORMA, V_LAMINA, V_TINTA } from './sombreadores'

const TAU = Math.PI * 2
const PUNTOS = NX * NY
/** Milisegundos sin tocar nada hasta que los sobres se quedan quietos. */
const REPOSO = 24000

export interface Medidas {
  /** Ancho del sobre del centro. */
  sobre: number
  /** Alto de la sección. */
  seccion: number
  /** Del centro de un sobre al del vecino. */
  separacion: number
  /** El lienzo, y dónde cae en él el centro de la sección (puede no ser un píxel entero). */
  ancho: number
  alto: number
  izquierda: number
  arriba: number
}

interface Opciones {
  mallas: Response
  medidas: Medidas
  quieto: boolean
  /** Ha bajado la resolución: hay que volver a medir. */
  alMedir: () => void
  /** La gráfica ha tirado el contexto: el motor ya no sirve. */
  alPerder: () => void
}

type Modo = 'cerrado' | 'abriendo' | 'abierto' | 'cerrando'
type EnCurso = Apertura & { apretado: boolean; pum: number | null; botes: number; atraso: number }
interface Programa { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }

/** Un valor que persigue a su destino `a` como colgado de un muelle. */
class Muelle {
  v: number
  a: number
  d = 0
  constructor(v: number, private w: number, private z: number) { this.v = this.a = v }
  paso(dt: number) {
    this.d += (this.w * this.w * (this.a - this.v) - 2 * this.z * this.w * this.d) * dt
    this.v += this.d * dt
  }
  get vivo() { return Math.abs(this.a - this.v) + Math.abs(this.d) * 0.05 > 4e-4 }
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
const COL_TINTA = rgb(TINTA)
const COL_CIERRE = SOBRES.map((s) => rgb(COLOR[s.id].cierre))
const PAPEL = [0.985, 0.955, 0.935]
/** Suelta el hilo entre tarea y tarea, para no congelar la página al arrancar. */
const respira = () => new Promise((r) => setTimeout(r))
/** Distancia al centro dando la vuelta por el lado corto: de −1,5 a 1,5. */
const dentro = (d: number) => { const m = ((d % 3) + 3) % 3; return m > 1.5 ? m - 3 : m }

export type MotorSobres = NonNullable<Awaited<ReturnType<typeof crearMotor>>>

/** Prepara los sobres en `el`. Devuelve null si no hay WebGL2 con gráfica de verdad. */
export async function crearMotor(el: HTMLCanvasElement, op: Opciones) {
  // El tamaño, antes que el contexto: así no hay que rehacer el búfer
  const densidad = Math.min(devicePixelRatio || 1, 2)
  el.width = Math.round(op.medidas.ancho * densidad)
  el.height = Math.round(op.medidas.alto * densidad)
  const contexto = el.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
  if (!contexto) return null
  const gl = contexto

  /* ───── programas: los compila la gráfica, sin parar la página ───── */
  const programa = (v: string, f: string, salidas?: string[]) => {
    const p = gl.createProgram()
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) {
      const h = gl.createShader(t)
      if (!h) throw new Error('Sobres: sin sombreador')
      gl.shaderSource(h, s)
      gl.compileShader(h)
      gl.attachShader(p, h)
    }
    gl.bindAttribLocation(p, 0, 'aIJ')
    if (salidas) gl.transformFeedbackVaryings(p, salidas, gl.INTERLEAVED_ATTRIBS)
    gl.linkProgram(p)
    return p
  }
  const crudos = [programa(V_FORMA, F_NADA, ['oP', 'oN']), programa(V_LAMINA, F_LAMINA), programa(V_TINTA, F_TINTA), programa(V_CARTA, F_CARTA)]
  const [mallas] = await Promise.all([leeMallas(op.mallas), cargaLetra()])
  const paralelo = gl.getExtension('KHR_parallel_shader_compile')
  if (paralelo) {
    for (let i = 0; i < 300 && !gl.isContextLost() && !crudos.every((p) => gl.getProgramParameter(p, paralelo.COMPLETION_STATUS_KHR)); i++)
      await new Promise((r) => setTimeout(r, 16))
  }
  const [forma, lamina, tintero, carta] = crudos.map((p): Programa => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(`Sobres: ${(gl.getAttachedShaders(p) ?? []).map((h) => gl.getShaderInfoLog(h)).join('\n')}${gl.getProgramInfoLog(p)}`)
    const u: Programa['u'] = {}
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const a = gl.getActiveUniform(p, i)
      if (a) u[a.name] = gl.getUniformLocation(p, a.name)
    }
    return { p, u }
  })

  /* ───── texturas ───── */
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
  const textura = (pon: () => void, fina: boolean) => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    pon()
    if (fina) {
      gl.generateMipmap(gl.TEXTURE_2D)
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, fina ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, fina ? gl.LINEAR : gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  const deLienzo = (c: HTMLCanvasElement, conAlfa = false) => textura(() => {
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, conAlfa)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  }, true)
  const pon = (p: Programa, t: WebGLTexture, u: string) => {
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.uniform1i(p.u[u], 0)
  }
  const tForma = textura(() => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, NX * 2, NY * mallas.cuadros, 0, gl.RGBA, gl.FLOAT, mallas.forma), false)
  const impresos: WebGLTexture[] = []
  for (const s of SOBRES) {
    await respira()
    impresos.push(deLienzo(impreso(s)))
  }
  const ef = efectos()
  const tEfectos = deLienzo(ef.c, true)
  /** Primer cuadro de cada sobre en la textura de formas: los de los lados van detrás de la apertura. */
  const BASE = [mallas.abiertos, 0, mallas.abiertos + 1]
  const ABIERTO = mallas.abiertos - 1

  /* ───── rejillas: el sobre entero, solo la franja del borde y esa franja a media resolución ───── */
  const ij = new Float32Array(PUNTOS * 2)
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { ij[(j * NX + i) * 2] = i; ij[(j * NX + i) * 2 + 1] = j }
  const tri: number[] = []
  const tramo = (s: number, soloBorde: boolean) => {
    const desde = tri.length
    for (let j = 0; j < NY - 1; j += s) for (let i = 0; i < NX - 1; i += s) {
      if (soloBorde && i >= 14 && i < NX - 15 && j >= 8 && j < NY - 9) continue
      const a = j * NX + i, b = a + s, c = a + s * NX, d = c + s
      tri.push(a, b, c, b, d, c)
    }
    return { n: tri.length - desde, en: desde * 2 }
  }
  const TODA = tramo(1, false), FRANJA = tramo(1, true), CONTORNO = tramo(2, true)
  const bIJ = gl.createBuffer(), bTri = gl.createBuffer()
  gl.bindVertexArray(null)
  gl.bindBuffer(gl.ARRAY_BUFFER, bIJ)
  gl.bufferData(gl.ARRAY_BUFFER, ij, gl.STATIC_DRAW)
  const vaPuntos = gl.createVertexArray()
  gl.bindVertexArray(vaPuntos)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const molde = gl.createTransformFeedback()
  /** Por sobre: el búfer con su forma ya calculada (posición y normal) y cómo leer cada cara. */
  const formas = SOBRES.map((_, k) => {
    const b = gl.createBuffer()
    gl.bindVertexArray(null)
    gl.bindBuffer(gl.ARRAY_BUFFER, b)
    gl.bufferData(gl.ARRAY_BUFFER, PUNTOS * 48, gl.DYNAMIC_COPY)
    const caras = [0, 1].map((cara) => {
      const v = gl.createVertexArray()
      gl.bindVertexArray(v)
      gl.bindBuffer(gl.ARRAY_BUFFER, bIJ)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      for (const [a, o] of [[1, 0], [2, 12]]) {
        gl.enableVertexAttribArray(a)
        gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, cara * PUNTOS * 24 + o)
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bTri)
      if (!k && !cara) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(tri), gl.STATIC_DRAW)
      return v
    })
    return { b, caras }
  })
  // Una carta: 2 × 13 puntos, para que se pueda combar
  const vaCarta = gl.createVertexArray()
  const nCarta = 12 * 6
  gl.bindVertexArray(vaCarta)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(Array.from({ length: 13 }, (_, j) => [0, j / 12, 1, j / 12]).flat()), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(Array.from({ length: 12 }, (_, j) => [0, 1, 2, 1, 3, 2].map((v) => v + j * 2)).flat()), gl.STATIC_DRAW)
  gl.bindVertexArray(null)

  /* ───── medidas ───── */
  let quieto = op.quieto
  let W = 1, H = 1, A = 320, seccion = 420, sep = 304, calidad = 1, ratio = 1
  let vista: Matriz = new Float32Array(16)
  function mide(m: Medidas) {
    A = m.sobre
    seccion = m.seccion
    sep = m.separacion
    W = m.ancho
    H = m.alto
    ratio = Math.min(devicePixelRatio || 1, 2) * calidad
    const w = Math.round(W * ratio), h = Math.round(H * ratio)
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h }
    const n = LEJOS - 900, f = LEJOS + 900
    // El punto de fuga, en el centro de la sección
    const l = (2 * m.izquierda) / W - 1
    const o = 1 - (2 * m.arriba) / H
    vista = new Float32Array([
      (2 * LEJOS) / W, 0, 0, 0, 0, (2 * LEJOS) / H, 0, 0,
      -l, -o, -(f + n) / (f - n), -1, l * LEJOS, o * LEJOS, (LEJOS * (f + n)) / (f - n) - (2 * f * n) / (f - n), LEJOS,
    ])
    despierta()
  }

  /* ───── estado ───── */
  const giro = new Muelle(DIARIO, 9.5, 0.82)
  const px = new Muelle(0, 10, 0.55), py = new Muelle(0, 10, 0.55), lx = new Muelle(0, 5, 0.9), ly = new Muelle(0, 5, 0.9)
  const dedo = new Muelle(0, 34, 0.42), aire = new Muelle(0, 22, 0.32), comba = new Muelle(0, 15, 0.38), torsion = new Muelle(0, 13, 0.34)
  const cerca = new Muelle(0, 11, 0.6), estira = new Muelle(0, 19, 0.2)
  const muelles = [giro, px, py, lx, ly, dedo, aire, comba, torsion, cerca, estira]
  const toque = { x: 0, y: 0, g: 0 }
  let modo: Modo = 'cerrado'
  let ap: EnCurso | null = null
  let cartas: { t: WebGLTexture; z: Zona[] } | null = null
  let reloj = 0
  /** Cuánto flota: baja a 0 en reposo. */
  let vivo = 1
  /** Por qué cuadro de la apertura va. */
  let cuadro = 0
  /** De 0 a 1, cuánto se han apartado los otros dos sobres. */
  let velo = 0
  let cogido = 0

  /* ───── postura de cada sobre ───── */
  function pose(i: number) {
    const d = dentro(i - giro.v)
    const m = Math.abs(d)
    const lado = Math.sign(d) * (m <= 1 ? m * (1.25 - 0.25 * m ** 4) : Math.cos((m - 1) * Math.PI))
    const c = 1 - lim(m) // 1 en el centro, 0 a los lados
    // Arranca en la postura de las fotos y empieza a flotar poco a poco: así el relevo no se nota
    const v = quieto ? 0 : vivo * sua(0, 1.5, reloj)
    const nado = v * mez(0.35, 1, c)
    const f = i * 2.1
    const t = reloj
    const e = (mez(0.7, 1, sua(0, 1, c)) * A) / 3
    let z = -(1 - Math.cos((d * TAU) / 3)) * 165
    const x = lado * sep * ((LEJOS - z) / LEJOS) // que la perspectiva no los acerque al centro
    let y = Math.sin(t * 1.08 + f) * 5.5 * nado
    let rx = Math.sin(t * 0.62 + f) * 0.045 * nado - py.v * 0.22 * c
    let ry = -lado * 0.42 + Math.sin(t * 0.83 + f + 1) * 0.075 * nado + px.v * 0.3 * c
    let rz = -lado * 0.105 + Math.sin(t * 0.71 + f) * 0.01 * nado
    ry += lim(giro.d * 0.1, -0.6, 0.6) * c
    rz += lim(giro.d * 0.022, -0.12, 0.12)
    z += cerca.v * 70 * c
    // Cada pocos segundos, cerrado, da un brinco para que se le haga caso
    const r = (t + 2.6) % 5.4
    const brinco = modo === 'cerrado' ? Math.max(0, 1 - r / 0.55) * v * c : 0
    rz += Math.sin(r * 46) * 0.04 * brinco
    y += Math.abs(Math.sin(r * 11.5)) * 9 * brinco
    // Aplaste y estirón, con la base quieta
    const es = estira.v * c - dedo.v * 0.05 * c + Math.sin(t * 2.1 + i * 2) * 0.013 * v + Math.sin(r * 34) * 0.02 * brinco
    const corre = Math.min(0.16, Math.abs(giro.d) * 0.022) * c
    const ky = 1 + es - corre * 0.6
    const kx = 1 - es * 0.78 + corre
    y += (ky - 1) * 2 * e
    if (i === DIARIO && (modo === 'abierto' || modo === 'cerrando')) rx += 0.14 * (cuadro / ABIERTO)
    return { x, y, z, rx, ry, rz, e, kx, ky, d, c, niebla: sua(0.15, 0.95, m) }
  }

  /* ───── lo que pasa con el tiempo ───── */
  /** Se aplasta, tiembla, ¡pum! y acusa los dos golpes de las cartas. */
  function apertura(a: EnCurso) {
    const t = a.t
    if (quieto) { cuadro = t > 0 ? ABIERTO : 0; return }
    if (t > 0 && !a.apretado) { a.apretado = true; estira.a = -0.14; aire.a = 0.85; cerca.a = 1 }
    if (t > 0.25 && a.pum == null) { a.pum = t; estira.a = 0; estira.d = 5.6; aire.a = 0; aire.d = -9; torsion.d = 3 }
    if (t > 0.4 && !a.botes) { a.botes = 1; estira.d -= 3.2; torsion.d -= 2 }
    if (t > HORA.reparte + 0.05 && a.botes === 1) { a.botes = 2; estira.d -= 1.6; torsion.d += 1.6 }
    if (t > 1) cerca.a = -0.9
    cuadro = cuadroEn(t)
  }

  /** `real`: los segundos que han pasado desde la imagen anterior. */
  function avanza(real: number) {
    const dt = Math.min(0.05, real)
    reloj += dt * (0.25 + 0.75 * vivo)
    const n = Math.max(1, Math.ceil(dt * 240))
    for (let i = 0; i < n; i++) {
      const antes = giro.d
      for (const m of muelles) m.paso(dt / n)
      const tiron = giro.d - antes
      comba.d += lim(tiron * 0.55, -2, 2)
      torsion.d += lim(tiron * 0.22, -1, 1)
      estira.d += lim((Math.abs(giro.d) - Math.abs(antes)) * 0.1, -0.5, 0.5)
    }
    if (ap) {
      const paso = avance(real, ap.atraso)
      ap.atraso += real - paso
      ap.t += paso
      apertura(ap)
      velo = Math.min(1, sua(0, 0.45, ap.t)) * (1 - sua(ap.total, ap.total + 0.45, ap.t))
      if (ap.t > ap.total + 0.6) abierto()
    } else if (modo === 'cerrando') {
      velo = 0
      cerca.a = 0
      cuadro = Math.max(0, cuadro - dt * (8 + cuadro * 2))
      if (!cuadro) { modo = 'cerrado'; aire.d = 1.6; estira.d = -2.4 }
    }
  }

  /* ───── dibujo ───── */
  /** Una carta, una raya o una estrella: un rectángulo de textura por delante de todo. */
  function tarjeta(m: Matriz, tex: WebGLTexture, cara: Zona, dorso: Zona, w: number, h: number, dobla = 0, deTinta = false) {
    const { u } = carta
    gl.useProgram(carta.p)
    gl.bindVertexArray(vaCarta)
    gl.uniformMatrix4fv(u.uVista, false, vista)
    gl.uniformMatrix4fv(u.uModelo, false, m)
    gl.uniform4f(u.uTam, w, h, dobla, 0)
    gl.uniform4f(u.uCara, ...cara)
    gl.uniform4f(u.uDorso, ...dorso)
    gl.uniform4f(u.uTono, ...COL_TINTA, deTinta ? 1 : 0)
    pon(carta, tex, 'uAtlas')
    gl.disable(gl.DEPTH_TEST)
    gl.drawElements(gl.TRIANGLES, nCarta, gl.UNSIGNED_SHORT, 0)
  }
  function naipe(c: Naipe) {
    const e = c.e * Math.max(0, (1 - c.sal) * (1 + 1.1 * c.sal))
    if (e < 0.02 || !cartas) return
    const { t, z } = cartas
    const en = (dx: number, dy: number) => sitio(c.x + dx, c.y + dy, c.z, c.rx, c.ry, c.rz, e, c.kx, c.ky)
    if (c.delante && c.canto > 0.02) tarjeta(en(5.5 * c.canto, -6.5 * c.canto), t, z[0], z[c.i + 1], CARTA.ancho, CARTA.alto, c.comba, true) // sombra dura
    tarjeta(en(0, 0), t, z[0], z[c.i + 1], CARTA.ancho, CARTA.alto, c.comba)
  }
  /** Rayas que saltan del abanico al repartir. */
  function chasquido(t: number) {
    const k = (t - HORA.reparte - 0.03) / 0.3
    if (k < 0 || k > 1) return
    const av = 1 - Math.pow(1 - k, 3)
    const y = cima(A)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.31
      const d = 105 + 120 * av + (i % 2) * 14
      tarjeta(sitio(Math.cos(a) * d * 1.12, y + Math.sin(a) * d * 0.86, 60, 0, 0, a, (1 - av * 0.94) * (i % 2 ? 0.75 : 1)), tEfectos, ef.z.raya, ef.z.raya, 66, 66)
    }
  }
  /** ¡Pum!: una estrella de tebeo detrás de la boca, rayas y cuatro estrellas que saltan. `k`: segundos desde el pum. */
  function estalla(m: Matriz, k: number) {
    if (quieto || k < 0 || k > 0.95) return
    const s = A / 320
    const b = lleva(m, 0, 1.75, -0.5)
    const pone = (z: Zona, x: number, y: number, rz: number, lado: number, tam: number) => {
      if (tam > 0.01) tarjeta(sitio(x, y, b[2], 0, 0, rz, tam), tEfectos, z, z, lado * s, lado * s)
    }
    const crece = k < 0.09 ? sua(0, 0.09, k) * 1.12 : k < 0.17 ? mez(1.12, 1, (k - 0.09) / 0.08) : 1 - sua(0.3, 0.46, k)
    pone(ef.z.pum, b[0], b[1] - 6 * s, 0.12 + k * 0.5, 400, crece)
    if (k < 0.42) {
      const av = 1 - Math.pow(1 - k / 0.42, 3)
      for (let i = 0; i < 9; i++) {
        const a = mez(0.1, Math.PI - 0.1, i / 8)
        const d = (165 + 95 * av + (i % 2) * 16) * s
        pone(ef.z.raya, b[0] + Math.cos(a) * d, b[1] + Math.sin(a) * d * 0.92, a, 74, (1 - av * 0.92) * (i % 2 ? 0.8 : 1.05))
      }
    }
    for (const [i, [vx, vy]] of [[-300, 330], [285, 380], [-170, 520], [190, 470]].entries())
      pone(ef.z.estrella, b[0] + vx * s * k * 1.15, b[1] + vy * s * k - 1150 * s * k * k, (i % 2 ? -1 : 1) * k * 7, 46, sua(0, 0.06, k) * (1 - sua(0.6, 0.95, k)))
  }
  /** La luz acompaña casi del todo al sobre: así la mancha de sombra no se come el dibujo al inclinarlo. */
  function foco(m: Matriz, luz: number[]) {
    const L = [-0.42 + luz[0] * 0.8, 0.58 + luz[1] * 0.8, 0.72]
    const n = [0, 4, 8].map((k) => Math.hypot(m[k], m[k + 1], m[k + 2]))
    const v = [0, 1, 2].map((i) => mez(L[i], (m[i] / n[0]) * L[0] + (m[4 + i] / n[1]) * L[1] + (m[8 + i] / n[2]) * L[2], 0.8))
    const l = Math.hypot(...v)
    return v.map((x) => x / l) as [number, number, number]
  }

  function dibuja() {
    gl.viewport(0, 0, el.width, el.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthFunc(gl.LEQUAL)
    gl.disable(gl.CULL_FACE)
    const luz = [lx.v * 0.34 + (quieto ? 0 : Math.sin(reloj * 0.43) * 0.06 * vivo), ly.v * 0.22]
    const t = ap ? ap.t : 0
    const abriendo = ap
    let naipes: Naipe[] | null = null
    let capa = 0
    const pasos: (() => void)[] = []
    for (const { i, q } of SOBRES.map((_, i) => ({ i, q: pose(i) })).sort((a, b) => a.q.z - b.q.z)) {
      const es = i === DIARIO
      if (velo > 0 && !es) { // los otros dos se apartan
        const k = quieto ? 1 - velo : 1 - sua(0, 0.7, velo) * (1 + 0.5 * Math.sin(velo * Math.PI))
        if (k < 0.03) continue
        q.e *= k
      }
      if (W < 640 && Math.abs(q.d) > 0.92) continue // en el móvil solo cabe el del centro
      let hundido = 0
      if (es && abriendo) {
        if (quieto) hundido = 1
        else {
          const sale = sua(0.14, 0.34, t) * (1 - sua(0.95, 1.6, t))
          hundido = sua(0.8, 1.4, t)
          q.rx += 0.4 * sale + 0.16 * hundido
          q.y += -26 * sale - 34 * hundido
          q.z -= hundido * 60
          if (t > 0 && t < 0.26) { const k = sua(0, 0.2, t); q.rz += Math.sin(t * 92) * 0.022 * k; q.x += Math.sin(t * 110) * 2.6 * k }
        }
      }
      const m = sitio(q.x, q.y, q.z, q.rx, q.ry, q.rz, q.e, q.kx, q.ky)
      const grosor = (5.4 * q.e * 3) / 320
      const tinta = COL_TINTA.map((v, k) => mez(v, PAPEL[k], q.niebla * 0.42)) as [number, number, number]
      const suyas = es && abriendo && t > 0 ? (quieto ? repartoQuieto(abriendo) : reparto(abriendo, m, A)) : null
      const abierta = es && cuadro > 0.01
      const hondura = q.c > 0.5 ? dedo.v : 0

      // 1 · la forma, una sola vez (primero la de los tres sobres, para no hacer esperar a la gráfica entre uno y otro)
      const f0 = es ? Math.min(ABIERTO, Math.floor(cuadro)) : 0
      const tope = es ? ABIERTO : 0
      gl.useProgram(forma.p)
      gl.uniformMatrix4fv(forma.u.uModelo, false, m)
      gl.uniform4i(forma.u.uFotos, BASE[i] + Math.max(0, f0 - 1), BASE[i] + f0, BASE[i] + Math.min(tope, f0 + 1), BASE[i] + Math.min(tope, f0 + 2))
      gl.uniform1f(forma.u.uT, es ? Math.min(1, cuadro - f0) : 0)
      gl.uniform4f(forma.u.uDedo, toque.x, toque.y, hondura, toque.g)
      gl.uniform4f(forma.u.uCombo, 0.3 + aire.v * q.c, comba.v * 0.07, torsion.v * 0.05, -Math.abs(comba.v) * 0.004)
      pon(forma, tForma, 'uForma')
      gl.bindVertexArray(vaPuntos)
      gl.enable(gl.RASTERIZER_DISCARD)
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, molde)
      for (const cara of [0, 1]) {
        gl.uniform1i(forma.u.uLado, cara)
        gl.bindBufferRange(gl.TRANSFORM_FEEDBACK_BUFFER, 0, formas[i].b, cara * PUNTOS * 24, PUNTOS * 24)
        gl.beginTransformFeedback(gl.POINTS)
        gl.drawArrays(gl.POINTS, 0, PUNTOS)
        gl.endTransformFeedback()
      }
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null)
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
      gl.disable(gl.RASTERIZER_DISCARD)

      pasos.push(() => {
        if (es && abriendo?.pum != null) estalla(m, t - abriendo.pum)
        const { u } = lamina
        gl.useProgram(lamina.p)
        gl.uniformMatrix4fv(u.uVista, false, vista)
        gl.uniformMatrix4fv(u.uModelo, false, m)
        gl.uniform2f(u.uLuz, luz[0], luz[1])
        gl.uniform1f(u.uNiebla, q.niebla)
        gl.uniform1f(u.uHundido, hundido)
        gl.uniform3f(u.uFoco, ...foco(m, luz))
        gl.uniform1f(u.uGrosor, grosor * ratio)
        gl.uniform3f(u.uColTinta, ...tinta)
        gl.uniform3f(u.uColCierre, ...COL_CIERRE[i])
        gl.uniform3f(u.uColSombra, ...COLOR[SOBRES[i].id].sombra)
        gl.uniform1f(u.uBarrido, 2.35 - (q.ry + luz[0] * 0.4) * 5.5 - (luz[1] * 0.3 - q.rx) * 2.5)
        gl.uniform4f(u.uDedo, toque.x, toque.y, hondura, toque.g)
        gl.useProgram(tintero.p)
        gl.uniformMatrix4fv(tintero.u.uVista, false, vista)
        gl.uniformMatrix4fv(tintero.u.uModelo, false, m)
        gl.uniform3f(tintero.u.uColTinta, ...tinta)

        const pieza = (cara: number, que: typeof TODA) => { gl.bindVertexArray(formas[i].caras[cara]); gl.drawElements(gl.TRIANGLES, que.n, gl.UNSIGNED_SHORT, que.en) }
        const copia = (cara: number, dx: number, dy: number) => { gl.uniform2f(tintero.u.uDesvio, (2 * dx) / W, (2 * dy) / H); pieza(cara, CONTORNO) }
        // La tinta: copias del borde alrededor
        const contorno = (cara: number) => {
          gl.useProgram(tintero.p)
          gl.disable(gl.DEPTH_TEST)
          const vuelta = q.c > 0.3 ? 12 : 8
          for (let k = 0; k < vuelta; k++) copia(cara, Math.cos((k / vuelta) * TAU) * grosor * 0.72, Math.sin((k / vuelta) * TAU) * grosor * 0.72)
        }
        // Cada lámina, en su propia franja de profundidad: nada que limpiar entre una y otra
        const pintaLamina = (cara: number, que: typeof TODA) => {
          gl.useProgram(lamina.p)
          pon(lamina, impresos[i], 'uImpreso')
          gl.uniform1i(u.uLado, cara)
          gl.enable(gl.DEPTH_TEST)
          gl.depthRange(1 - (capa + 1) / 8, 1 - capa / 8)
          capa++
          pieza(cara, que)
        }
        gl.disable(gl.DEPTH_TEST)
        const s = grosor * 1.75 // sombra dura
        for (const k of [0.62, 1]) for (const cara of [1, 0]) copia(cara, s * k + grosor * 0.5, -s * k - grosor * 0.5)
        contorno(1)
        pintaLamina(1, abierta ? TODA : FRANJA) // cerrado, del dorso solo asoma el canto
        suyas?.forEach((c) => { if (!c.delante) naipe(c) })
        contorno(0)
        pintaLamina(0, TODA)
        if (suyas) naipes = suyas
      })
    }
    for (const f of pasos) f()
    gl.depthRange(0, 1)
    if (naipes) {
      if (!quieto) chasquido(t)
      for (const c of naipes as Naipe[]) if (c.delante) naipe(c)
    }
  }

  function ponCartas(asignaturas: string[]) {
    if (cartas) gl.deleteTexture(cartas.t)
    const a = atlas(asignaturas)
    cartas = { t: deLienzo(a.c, true), z: a.z }
  }

  /* ───── bucle ───── */
  let pedido = 0, ultimo = performance.now(), previo = 0, tocado = performance.now()
  let enPantalla = true, muerto = false
  let tiempos: number[] = []
  const seVe = () => enPantalla && !document.hidden && !muerto
  function despierta() {
    tocado = performance.now()
    if (!pedido && seVe()) { ultimo = performance.now(); pedido = requestAnimationFrame(bucle) }
  }
  function bucle(ahora: number) {
    pedido = 0
    if (!seVe()) return
    const activo = modo === 'abriendo' || modo === 'cerrando' || muelles.some((m) => m.vivo)
    if (!activo && ahora - previo < 30) { pedido = requestAnimationFrame(bucle); return } // flotando basta con 30 por segundo
    const real = Math.max(0, (ahora - ultimo) / 1000)
    ultimo = ahora
    vivo = quieto ? 0 : 1 - sua(REPOSO, REPOSO + 3000, ahora - tocado)
    if (!activo) tiempos = []
    else if (ahora - previo < 200) {
      tiempos.push(ahora - previo)
      if (tiempos.length >= 24) {
        const medio = tiempos.sort((a, b) => a - b)[12]
        tiempos = []
        if (medio > 26 && calidad > 0.5) { calidad = Math.max(0.5, calidad * 0.75); op.alMedir() }
      }
    }
    previo = ahora
    avanza(real)
    dibuja()
    if (activo || vivo > 0) pedido = requestAnimationFrame(bucle)
  }
  const vigia = new IntersectionObserver((e) => { enPantalla = e[e.length - 1].isIntersecting; despierta() })
  vigia.observe(el)
  document.addEventListener('visibilitychange', despierta)
  const pierde = (e: Event) => { e.preventDefault(); muerto = true; op.alPerder() }
  el.addEventListener('webglcontextlost', pierde)

  /* ───── lo que se le puede pedir ───── */
  const seGira = () => modo === 'cerrado' || modo === 'abierto'
  const cerrado = () => { modo = 'cerrado'; ap = null; cuadro = velo = 0; cerca.a = 0 }
  /** Deja el sobre abierto, sin cartas. */
  function abierto() { modo = 'abierto'; ap = null; cuadro = ABIERTO; velo = 0; cerca.a = 0; despierta() }

  // Un primer dibujo con cartas y efectos, que nadie ve, para que abrir no dé un tirón
  mide(op.medidas)
  ponCartas([' '])
  ap = { t: 1, n: 1, mostrar: false, total: 9, apretado: true, pum: 0.9, botes: 2, atraso: 0 }
  dibuja()
  ap = null
  dibuja()

  return {
    mide,
    abierto,
    /** Abre el sobre del Daily en `ms`; si hay otro delante, antes lo trae al centro. */
    abre({ asignaturas, mostrar, ms }: { asignaturas: string[]; mostrar: boolean; ms: number }) {
      if (modo !== 'cerrado') cerrado()
      ponCartas(asignaturas)
      const lejos = !quieto && Math.abs(dentro(DIARIO - giro.v)) > 0.02
      const antes = lejos ? ESPERA_CENTRAR / 1000 : 0
      giro.a = Math.round(giro.a) + dentro(DIARIO - Math.round(giro.a))
      px.a = py.a = dedo.a = 0
      modo = 'abriendo'
      ap = { t: -antes, n: asignaturas.length, mostrar, total: ms / 1000 - antes, apretado: false, pum: null, botes: 0, atraso: 0 }
      despierta()
    },
    cierra() { if (modo === 'cerrado') return; ap = null; modo = 'cerrando'; despierta() },
    /** Pone en el centro el sobre `i`, por el lado corto; con `ya`, sin recorrido. */
    centra(i: number, ya = false) {
      if (!seGira()) return
      giro.a = Math.round(giro.a) + dentro(i - Math.round(giro.a))
      if (ya) { giro.v = giro.a; giro.d = 0 }
      despierta()
    },
    /** El sobre que está, o va a quedar, en el centro. */
    get centro() { return ((Math.round(giro.a) % 3) + 3) % 3 },
    coge() { if (!seGira()) return false; cogido = giro.v; return true },
    arrastra(dx: number) { if (!seGira()) return; giro.v = giro.a = cogido - dx / sep; giro.d = 0; despierta() },
    suelta(vel: number) { if (!seGira()) return; const v = -vel / sep; giro.d = lim(v, -9, 9); giro.a = Math.round(giro.v + lim(v * 0.16, -0.75, 0.75)); despierta() },
    /** El sobre y la luz siguen al ratón. */
    apunta(x: number, y: number) {
      if (modo === 'abriendo') return
      px.a = lim(x / (A * 0.9), -1, 1)
      py.a = lim(y / (seccion * 0.6), -1, 1)
      lx.a = lim(x / 460, -1, 1)
      ly.a = lim(y / 260, -1, 1)
      despierta()
    },
    olvida() { px.a = py.a = lx.a = ly.a = 0; despierta() },
    /** Se hunde donde se pulsa. */
    aprieta(x: number, y: number) {
      if (modo !== 'cerrado') return
      toque.x = lim((x * 3) / A, -1.15, 1.15)
      toque.y = lim((y * 3) / A, -1.5, 1.5)
      toque.g = x * 0.07 + y * 0.05
      dedo.a = 0.9
      aire.a = 0.07
      despierta()
    },
    afloja() { if (modo === 'abriendo') return; dedo.a = aire.a = 0; despierta() },
    /** Qué sobre hay en ese punto, y a cuántos del centro (−1, 0 o 1). */
    que(x: number, y: number) {
      let hay: { i: number; d: number } | null = null
      let cercano = -Infinity
      for (let i = 0; i < 3; i++) {
        const q = pose(i)
        const pe = LEJOS / (LEJOS - q.z)
        if (W < 640 && Math.abs(q.d) >= 0.5) continue
        if (Math.abs(x - q.x * pe) < q.e * 1.5 * pe && Math.abs(y - q.y) < q.e * 2 * pe && q.z > cercano) { cercano = q.z; hay = { i, d: Math.round(q.d) } }
      }
      return hay as { i: number; d: number } | null
    },
    quieto(v: boolean) { quieto = v; despierta() },
    destruye() {
      muerto = true
      cancelAnimationFrame(pedido)
      vigia.disconnect()
      document.removeEventListener('visibilitychange', despierta)
      el.removeEventListener('webglcontextlost', pierde)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
