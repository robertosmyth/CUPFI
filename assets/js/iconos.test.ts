// Los íconos se recortan a los que usa la página (scripts/iconos.py). Esta
// prueba falla si el código usa un ícono que no quedó en el recorte: en ese
// caso, correr `python3 scripts/iconos.py` y volver a probar.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const raiz = join(__dirname, '..', '..');
const fuentes = [
  ...readdirSync(join(raiz, 'assets/js')).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts')).map(f => join(raiz, 'assets/js', f)),
  join(raiz, 'index.html'),
  join(raiz, 'assets/css/style.css'),
];
const NOMBRE = /(?<![\w-])ti-[a-z0-9]+(?:-[a-z0-9]+)*/g;

describe('íconos recortados', () => {
  it('cada ícono usado en el código está en assets/css/iconos.css', () => {
    const css = readFileSync(join(raiz, 'assets/css/iconos.css'), 'utf8');
    const disponibles = new Set([...css.matchAll(/\.(ti-[a-z0-9-]+):before/g)].map(m => m[1]));
    const usados = new Set(fuentes.flatMap(f => readFileSync(f, 'utf8').match(NOMBRE) || []));
    const faltan = [...usados].filter(n => !disponibles.has(n)).sort();
    expect(faltan).toEqual([]);
  });
});
