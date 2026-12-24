/* ════════════════════════════════════════════════════════════════════════
   Sombreadores (GLSL) de los sobres del Daily en dibujo animado. Los usa
   motor.ts.

   La forma de cada sobre se calcula una vez por imagen (V_FORMA, con
   transform feedback) y se guarda; de ahí la leen la lámina (V_LAMINA) y las
   doce copias que hacen de contorno (V_TINTA). Si se toca, que las copias no
   vuelvan a deformar la malla: era casi todo el gasto.
═══════════════════════════════════════════════════════════════════════════ */
import { NX, NY } from './mallas'

export const V_FORMA = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 aIJ;
uniform sampler2D uForma; uniform mat4 uModelo; uniform ivec4 uFotos; uniform float uT; uniform int uLado;
uniform vec4 uDedo;   // x, y, hondura, giro de los pliegues
uniform vec4 uCombo;  // aire, comba en x, torsión, comba en y
out vec3 oP, oN;
vec3 foto(ivec2 ij, int f){ return texelFetch(uForma, ivec2(ij.x + uLado * ${NX}, f * ${NY} + ij.y), 0).xyz; }
vec3 P(ivec2 ij){
  ij = clamp(ij, ivec2(0), ivec2(${NX - 1}, ${NY - 1}));
  vec3 b = foto(ij, uFotos.y), p = b;
  if (uT > 0.) { vec3 a = foto(ij, uFotos.x), c = foto(ij, uFotos.z), d = foto(ij, uFotos.w); float t = uT;
    p = b + .5 * t * (c - a + t * (2. * a - 5. * b + 4. * c - d + t * (3. * (b - c) + d - a))); }
  float cuerpo = smoothstep(2., 1.5, abs(p.y));
  p.z *= 1. + uCombo.x * cuerpo;
  if (uDedo.z != 0.) {
    vec2 d = p.xy - uDedo.xy; float r = length(d), an = atan(d.y, d.x) + uDedo.w;
    float hoyo = exp(-r * r / .16), corona = exp(-(r - .52) * (r - .52) / .05);
    float pliegue = pow(abs(sin(an * 2.5 + .6 * sin(an * 2.))), 3.) * exp(-(r - .5) * (r - .5) / .14) * smoothstep(.05, .35, r);
    float h = uDedo.z * (hoyo * .26 - corona * .05 + pliegue * .09) * cuerpo;
    p.z = uLado == 0 ? max(p.z - h, p.z * .3) : min(p.z + h * .35, p.z * .4);
  }
  if (uLado == 1) p.z -= .012; // que las dos láminas no se pisen en el cierre
  p.z += uCombo.y * p.x * p.x + uCombo.z * p.x * p.y + uCombo.w * p.y * p.y;
  p.x *= 1. + .085 * smoothstep(1.85, .3, abs(p.y)); // algo más rollizo que el film de verdad
  return p;
}
void main(){ // la normal se mide a lo ancho, para que las manchas de luz salgan limpias
  ivec2 ij = ivec2(aIJ); oP = P(ij);
  vec3 du = P(ij + ivec2(4,0)) - P(ij - ivec2(4,0)), dv = P(ij + ivec2(0,4)) - P(ij - ivec2(0,4));
  oN = mat3(uModelo) * cross(du, dv) * 10.; gl_Position = vec4(0.);
}`

export const F_NADA = `#version 300 es
precision mediump float; out vec4 color; void main(){ color = vec4(0.); }`

export const V_LAMINA = `#version 300 es
precision highp float; in vec2 aIJ; layout(location = 1) in vec3 aP; layout(location = 2) in vec3 aN;
uniform mat4 uVista, uModelo; out vec2 vUV, vLoc; out vec3 vN;
void main(){ vLoc = aP.xy; vN = aN; vUV = aIJ / vec2(${NX - 1}., ${NY - 1}.); gl_Position = uVista * uModelo * vec4(aP, 1.); }`

export const V_TINTA = `#version 300 es
precision highp float; in vec2 aIJ; layout(location = 1) in vec3 aP; uniform mat4 uVista, uModelo; uniform vec2 uDesvio; out vec2 vUV;
void main(){ vUV = aIJ / vec2(${NX - 1}., ${NY - 1}.); gl_Position = uVista * uModelo * vec4(aP, 1.); gl_Position.xy += uDesvio * gl_Position.w; }`

// Corte en zigzag de los cierres
const DIENTES = `float borde = min(vUV.y, 1. - vUV.y) * 4., diente = abs(fract(vUV.x * 17.) - .5) * 2. * .088, corte = borde - diente, pc = corte / paso(corte);
  float alfa = clamp(pc + .5, 0., 1.); if (alfa < .02) discard;`

export const F_TINTA = `#version 300 es
precision highp float; in vec2 vUV; out vec4 color; uniform vec3 uColTinta;
float paso(float x){ return length(vec2(dFdx(x), dFdy(x))) + 1e-6; }
void main(){ ${DIENTES} color = vec4(uColTinta, 1.) * alfa; }`

export const F_LAMINA = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vUV, vLoc; in vec3 vN; out vec4 color;
uniform sampler2D uImpreso; uniform int uLado; uniform float uNiebla, uGrosor, uHundido, uBarrido;
uniform vec3 uColTinta, uColCierre, uColSombra, uFoco; uniform vec4 uDedo; uniform vec2 uLuz;
float paso(float x){ return length(vec2(dFdx(x), dFdy(x))) + 1e-6; }
float bajo(float x, float u){ float w = fwidth(x) * .7 + 1e-5; return 1. - smoothstep(u - w, u + w, x); }
float capsula(vec2 p, vec2 a, vec2 b, float r){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
void main(){
  ${DIENTES}
  bool fuera = gl_FrontFacing == (uLado == 0); vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  float l = dot(N, uFoco), sello = bajo(borde, .186), oscuro = bajo(l, .47), claro = 1. - bajo(l, .955), tinta = 0.;
  vec3 c;
  if (fuera) {
    vec2 uv = vec2(uLado == 0 ? vUV.x : (vUV.x < .5 ? .012 : .988), 1. - vUV.y); c = texture(uImpreso, uv, uNiebla * .4).rgb;
    // estrías del cierre: rayas de rotulador
    float f = abs(fract(vUV.x * 25.5) - .5), raya = bajo(f, .13) * (1. - bajo(borde, .062)) * bajo(borde, .163);
    c = mix(c, mix(uColCierre, uColCierre * .68, raya), sello);
    float lb = abs(borde - .186) / paso(borde); tinta = max(tinta, 1. - smoothstep(uGrosor * .36 - .6, uGrosor * .36 + .6, lb));
    c = mix(c, c * uColSombra, oscuro * (1. - tinta)); c = mix(c, mix(c, vec3(1.), .20), claro * (1. - sello * .6));
    // brillos de tebeo: una pincelada en el lomo y dos bandas que cruzan el envoltorio al girarlo
    vec2 b = vLoc - vec2(-1.20 + uLuz.x * .22, .02 + uLuz.y * .5); float pin = min(capsula(b, vec2(0., -.42), vec2(.0, .30), .062), length(b - vec2(.0, -.70)) - .062);
    float dg = vLoc.x * .86 + vLoc.y * .5 - uBarrido, ban = max(bajo(abs(dg), .20), bajo(abs(dg + .38), .055));
    c = mix(c, vec3(1.), max(bajo(pin, 0.) * .92, ban * .30) * (uLado == 0 ? 1. - sello : 0.));
    if (uLado == 0 && uDedo.z > .02) { // pliegues de tinta alrededor del dedo
      vec2 d = vLoc - uDedo.xy; float R = length(d), an = atan(d.y, d.x) + uDedo.w, a = an * 2.5 + .6 * sin(an * 2.), dis = abs(cos(a)) * R / 2.6, fin = smoothstep(.27, .36, R) * smoothstep(.62, .40, R);
      tinta = max(tinta, bajo(dis, .021 * fin * min(1., uDedo.z)) * step(.01, fin) * (1. - sello));
      float hoyo = length(d * vec2(1., 1.18)), media = smoothstep(.10, .75, -(d.x * -.45 + d.y * .9) / max(R, .001)); // el hoyo: fondo en sombra y su labio de tinta
      c = mix(c, c * uColSombra, bajo(hoyo, .20 * min(1., uDedo.z))); tinta = max(tinta, bajo(abs(hoyo - .215), .020 * media * min(1., uDedo.z)) * step(.01, media)); }
  } else { // por dentro, aluminio visto en sombra
    c = mix(vec3(.90, .92, .945), vec3(.60, .66, .735), max(bajo(vUV.y, .885), oscuro * .55));
    float f = abs(fract(vUV.x * 25.5) - .5); c = mix(c, vec3(.74, .78, .835), bajo(f, .13) * (1. - bajo(borde, .08)) * bajo(borde, .16));
    float lb = abs(borde - .186) / paso(borde); tinta = max(tinta, (1. - smoothstep(uGrosor * .22 - .6, uGrosor * .22 + .6, lb)) * .75);
  }
  tinta = max(tinta, 1. - smoothstep(uGrosor * .42 - .6, uGrosor * .42 + .6, pc));
  c = mix(c, c * vec3(.95, .91, .93), uHundido); c = mix(c, uColTinta, tinta);
  c = mix(c, vec3(.985, .955, .935), uNiebla * .42); color = vec4(c * alfa, alfa);
}`

export const V_CARTA = `#version 300 es
precision highp float; in vec2 aIJ; uniform mat4 uVista, uModelo; uniform vec4 uTam; // ancho, alto, comba
out vec2 vUV; out vec3 vN;
void main(){ vec2 q = aIJ - .5; float k = uTam.z; vec3 p = vec3(q * uTam.xy, k * (q.y * q.y - .08) * uTam.y);
  vN = mat3(uModelo) * vec3(0., -2. * k * q.y, 1.); vUV = aIJ; gl_Position = uVista * uModelo * vec4(p, 1.); }`

export const F_CARTA = `#version 300 es
precision highp float; in vec2 vUV; in vec3 vN; out vec4 color; uniform sampler2D uAtlas; uniform vec4 uCara, uDorso, uTono;
void main(){ bool f = gl_FrontFacing; vec4 z = f ? uCara : uDorso; vec2 q = vec2(f ? vUV.x : 1. - vUV.x, 1. - vUV.y); vec4 t = texture(uAtlas, z.xy + q * z.zw); if (t.a < .02) discard;
  vec3 c = mix(t.rgb, uTono.rgb * t.a, uTono.a); c *= 1. - .14 * (1. - uTono.a) * step(abs(normalize(vN).z), .72); color = vec4(c, t.a); }`
