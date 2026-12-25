/* El QR de la sala, sin librerías. Versión 3 (29 × 29), corrección M, modo byte: caben 42 caracteres, de
   sobra para https://mirdaily.com/versus/K7Q2MX. Comprobado con jsQR en LAB/versus/qr.js. */
const N = 29, DATOS = 44, EC = 26
const EXP: number[] = []
const LOG: number[] = []
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d }
const por = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0)

function correccion(datos: number[]): number[] {
  let g = [1]
  for (let i = 0; i < EC; i++) { const n: number[] = Array(g.length + 1).fill(0); g.forEach((c, j) => { n[j] ^= c; n[j + 1] ^= por(c, EXP[i]) }); g = n }
  const r = [...datos, ...Array(EC).fill(0)]
  for (let i = 0; i < datos.length; i++) { const f = r[i]; if (f) for (let j = 0; j < g.length; j++) r[i + j] ^= por(g[j], f) }
  return r.slice(datos.length)
}
const MASCARAS: ((f: number, c: number) => boolean)[] = [
  (f, c) => (f + c) % 2 === 0, (f) => f % 2 === 0, (f, c) => c % 3 === 0, (f, c) => (f + c) % 3 === 0,
  (f, c) => (Math.floor(f / 2) + Math.floor(c / 3)) % 2 === 0, (f, c) => ((f * c) % 2) + ((f * c) % 3) === 0,
  (f, c) => (((f * c) % 2) + ((f * c) % 3)) % 2 === 0, (f, c) => (((f + c) % 2) + ((f * c) % 3)) % 2 === 0,
]

/** Una matriz de 29 × 29 de ceros y unos. Lanza si el texto no cabe (más de 42 bytes). */
export function matrizQR(texto: string): number[][] {
  const bytes = [...new TextEncoder().encode(texto)]
  if (bytes.length > 42) throw new Error('Demasiado largo para este QR')
  let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join('') + '0000'
  while (bits.length % 8) bits += '0'
  const datos = (bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2))
  for (let i = 0; datos.length < DATOS; i++) datos.push(i % 2 ? 17 : 236)
  const tira = [...datos, ...correccion(datos)].map((b) => b.toString(2).padStart(8, '0')).join('') + '0000000'

  const m: number[][] = Array.from({ length: N }, () => Array(N).fill(0))
  const fijo: boolean[][] = Array.from({ length: N }, () => Array(N).fill(false))
  const pon = (f: number, c: number, v: boolean | number) => { if (f >= 0 && c >= 0 && f < N && c < N) { m[f][c] = v ? 1 : 0; fijo[f][c] = true } }
  for (const [F, K] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) {
    const borde = i === 0 || i === 6 || j === 0 || j === 6, dentro = i >= 0 && i <= 6 && j >= 0 && j <= 6
    pon(F + i, K + j, dentro && (borde || (i >= 2 && i <= 4 && j >= 2 && j <= 4)))
  }
  for (let i = 8; i < N - 8; i++) { pon(6, i, i % 2 === 0); pon(i, 6, i % 2 === 0) }
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) pon(22 + i, 22 + j, Math.max(Math.abs(i), Math.abs(j)) !== 1)
  const formato = (mask: number, q: (f: number, c: number, v: number) => void) => {
    let d = mask << 10 // nivel M = 00
    for (let i = 14; i >= 10; i--) if (d & (1 << i)) d ^= 0x537 << (i - 10)
    const v = ((mask << 10) | d) ^ 0x5412, bit = (i: number) => (v >> i) & 1
    for (let i = 0; i < 6; i++) q(i, 8, bit(i))
    q(7, 8, bit(6)); q(8, 8, bit(7)); q(8, 7, bit(8))
    for (let i = 9; i < 15; i++) q(8, 14 - i, bit(i))
    for (let i = 0; i < 8; i++) q(8, N - 1 - i, bit(i))
    for (let i = 8; i < 15; i++) q(N - 15 + i, 8, bit(i))
    q(N - 8, 8, 1)
  }
  formato(0, pon)

  let k = 0
  for (let c = N - 1; c > 0; c -= 2) {
    if (c === 6) c--
    const sube = ((c + 1) & 2) === 0
    for (let v = 0; v < N; v++) for (let j = 0; j < 2; j++) {
      const f = sube ? N - 1 - v : v, cc = c - j
      if (!fijo[f][cc]) m[f][cc] = +(tira[k++] || 0)
    }
  }

  let mejor: { nota: number; p: number[][] } | null = null
  for (let mask = 0; mask < 8; mask++) {
    const p = m.map((f, i) => f.map((v, j) => (fijo[i][j] ? v : v ^ (MASCARAS[mask](i, j) ? 1 : 0))))
    formato(mask, (f, c, v) => { p[f][c] = v ? 1 : 0 })
    let nota = 0
    const lineas = [...p, ...p[0].map((_, j) => p.map((f) => f[j]))].map((l) => l.join(''))
    for (const l of lineas) {
      for (const r of l.match(/0{5,}|1{5,}/g) || []) nota += r.length - 2
      nota += 40 * ((l.match(/(?=10111010000|00001011101)/g) || []).length)
    }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) if (p[i][j] === p[i][j + 1] && p[i][j] === p[i + 1][j] && p[i][j] === p[i + 1][j + 1]) nota += 3
    nota += 10 * Math.floor(Math.abs((p.flat().filter(Boolean).length * 100) / (N * N) - 50) / 5)
    if (!mejor || nota < mejor.nota) mejor = { nota, p }
  }
  return mejor!.p
}
