"""Acota las hojas de la Academia de la app (style.css + mapa.css) a `.academia-ecg`.

Uso: python acotar_css.py style.css mapa.css salida.css
- Cada selector va precedido de `.academia-ecg ` (`:root` y `#app` pasan a ser el propio
  `.academia-ecg`).
- Los @keyframes se renombran con el prefijo `ae-` (y sus usos en animation/animation-name),
  para no pisar los de la web (`pop`, `shake`...).
- Se quitan las reglas que solo tienen sentido en la app o en el marco de móvil del navegador
  (`.device`, html/body, el marco de 520 px, la barra de scroll de la página).
"""
import re
import sys

RAIZ = '.academia-ecg'


def trocear(css):
    """Devuelve una lista de nodos: ('com', txt) | ('at', cabecera, cuerpo|None) | ('regla', sel, decl)."""
    nodos = []
    i = 0
    n = len(css)
    while i < n:
        if css.startswith('/*', i):
            j = css.index('*/', i) + 2
            nodos.append(('com', css[i:j]))
            i = j
            continue
        if css[i].isspace():
            j = i
            while j < n and css[j].isspace():
                j += 1
            nodos.append(('esp', css[i:j]))
            i = j
            continue
        # cabecera hasta { o ;
        j = i
        while j < n and css[j] not in '{;':
            j += 1
        cab = css[i:j].strip()
        if j < n and css[j] == ';':
            nodos.append(('at', cab, None))
            i = j + 1
            continue
        # cuerpo con llaves anidadas
        prof = 0
        k = j
        while k < n:
            if css.startswith('/*', k):
                k = css.index('*/', k) + 2
                continue
            if css[k] == '{':
                prof += 1
            elif css[k] == '}':
                prof -= 1
                if prof == 0:
                    break
            k += 1
        cuerpo = css[j + 1:k]
        if cab.startswith('@'):
            nodos.append(('at', cab, cuerpo))
        else:
            nodos.append(('regla', cab, cuerpo))
        i = k + 1
    return nodos


def partir_selectores(sel):
    partes, prof, ini = [], 0, 0
    for i, c in enumerate(sel):
        if c in '([':
            prof += 1
        elif c in ')]':
            prof -= 1
        elif c == ',' and prof == 0:
            partes.append(sel[ini:i])
            ini = i + 1
    partes.append(sel[ini:])
    return [p.strip() for p in partes if p.strip()]


def acotar(s):
    if s.startswith(':root'):
        return RAIZ + s[len(':root'):]
    if s.startswith('#app'):
        return RAIZ + s[len('#app'):]
    return f'{RAIZ} {s}'


QUITAR = re.compile(r'^(\.device|html|body)\b|^#app\.con-mapa\s*,\s*html|^#app\.con-mapa::-webkit-scrollbar')


def procesar(nodos, nombres, dentro_media=False):
    salida = []
    for nd in nodos:
        if nd[0] in ('com', 'esp'):
            salida.append(nd[1])
            continue
        if nd[0] == 'at':
            cab, cuerpo = nd[1], nd[2]
            if cuerpo is None:
                salida.append(cab + ';')
                continue
            if cab.startswith('@keyframes'):
                nombre = cab.split()[1]
                salida.append(f'@keyframes ae-{nombre}{{{cuerpo}}}')
                continue
            if cab.startswith('@media'):
                limpio = cab.replace(' ', '')
                # El marco de móvil del navegador y la pantalla fija del móvil de la app.
                if limpio in ('@media(min-width:520px)', '@media(max-width:519px)'):
                    continue
                dentro = procesar(trocear(cuerpo), nombres, True)
                salida.append(f'{cab}{{{dentro}}}')
                continue
            salida.append(f'{cab}{{{cuerpo}}}')
            continue
        sel, decl = nd[1], nd[2]
        if QUITAR.search(sel):
            continue
        sels = [acotar(p) for p in partir_selectores(sel)]
        decl = renombrar_animaciones(decl, nombres)
        salida.append(','.join(sels) + '{' + decl + '}')
    return ''.join(salida)


def renombrar_animaciones(decl, nombres):
    def cambia(m):
        prop, valor = m.group(1), m.group(2)
        for nombre in nombres:
            valor = re.sub(rf'(?<![\w-]){re.escape(nombre)}(?![\w-])', f'ae-{nombre}', valor)
        return f'{prop}:{valor}'
    return re.sub(r'(animation(?:-name)?)\s*:([^;}]*)', cambia, decl)


def main():
    *entradas, destino = sys.argv[1:]
    css = '\n'.join(open(e, encoding='utf-8').read() for e in entradas)
    nombres = re.findall(r'@keyframes\s+([\w-]+)', css)
    salida = procesar(trocear(css), nombres)
    open(destino, 'w', encoding='utf-8', newline='\n').write(salida)
    print('keyframes:', nombres)


main()
