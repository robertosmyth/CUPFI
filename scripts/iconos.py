#!/usr/bin/env python3
"""Genera una versión liviana de los íconos Tabler con solo los que usa la página.

La colección completa pesa ~460 KB (woff2) más ~250 KB de estilos; la página
usa unas decenas. Este script busca los nombres `ti-…` en el código, recorta
la fuente a esos íconos y escribe:

  assets/fonts/tabler-iconos.woff2   (la fuente recortada)
  assets/css/iconos.css              (@font-face + clases usadas)

Uso:  python3 scripts/iconos.py        (después de agregar un ícono nuevo)
Requiere: fonttools y brotli  (pip install fonttools brotli)
Una prueba (iconos.test.ts) avisa si el código usa un ícono que no está.
"""
import re
import sys
from pathlib import Path

from fontTools import subset

RAIZ = Path(__file__).resolve().parent.parent
TABLER = RAIZ / 'node_modules/@tabler/icons-webfont/dist'
FUENTES = [*RAIZ.glob('assets/js/*.ts'), RAIZ / 'index.html', RAIZ / 'assets/css/style.css']
NOMBRE = re.compile(r'(?<![\w-])ti-[a-z0-9]+(?:-[a-z0-9]+)*')


def usados() -> set[str]:
    nombres: set[str] = set()
    for f in FUENTES:
        if f.name.endswith('.test.ts'):
            continue
        nombres |= set(NOMBRE.findall(f.read_text(encoding='utf-8')))
    return nombres


def main() -> int:
    css = (TABLER / 'tabler-icons.css').read_text(encoding='utf-8')
    codigos = dict(re.findall(r'\.(ti-[a-z0-9-]+):before\s*\{\s*content:\s*"\\([0-9a-f]+)"', css))
    nombres = usados()
    faltan = sorted(n for n in nombres if n not in codigos)
    elegidos = sorted(n for n in nombres if n in codigos)
    if faltan:
        print('Aviso: no son íconos de Tabler (se ignoran):', ', '.join(faltan))

    salida_fuente = RAIZ / 'assets/fonts/tabler-iconos.woff2'
    salida_fuente.parent.mkdir(parents=True, exist_ok=True)
    opciones = subset.Options()
    opciones.flavor = 'woff2'
    opciones.layout_features = []
    opciones.name_IDs = ['*']
    opciones.notdef_outline = True
    recorte = subset.Subsetter(opciones)
    fuente = subset.load_font(str(TABLER / 'fonts/tabler-icons.ttf'), opciones)
    recorte.populate(unicodes=[int(codigos[n], 16) for n in elegidos])
    recorte.subset(fuente)
    subset.save_font(fuente, str(salida_fuente), opciones)

    lineas = [
        '/* Generado por scripts/iconos.py — no editar a mano.',
        ' * Tabler Icons (MIT, https://tabler.io): solo los íconos que usa la página. */',
        '@font-face{font-family:"tabler-iconos";font-style:normal;font-weight:400;font-display:block;'
        'src:url("../fonts/tabler-iconos.woff2") format("woff2");}',
        '.ti{font-family:"tabler-iconos"!important;speak:none;font-style:normal;font-weight:normal;'
        'font-variant:normal;text-transform:none;line-height:1;-webkit-font-smoothing:antialiased;'
        '-moz-osx-font-smoothing:grayscale;}',
    ]
    lineas += [f'.{n}:before{{content:"\\{codigos[n]}";}}' for n in elegidos]
    (RAIZ / 'assets/css/iconos.css').write_text('\n'.join(lineas) + '\n', encoding='utf-8')
    print(f'{len(elegidos)} íconos → {salida_fuente.stat().st_size / 1024:.1f} KB')
    return 0


if __name__ == '__main__':
    sys.exit(main())
