// ══════════════════════════════════════════════
// "La red en números": totales públicos (sql/018 · resumen_red)
// ══════════════════════════════════════════════
// Se usa en la página principal (sin sesión) y al pie de "Inicio". Solo
// muestra totales: la función de la base nunca devuelve nombres, CUIT ni
// direcciones (sql/018 y 019).
import { getSupabase } from './supabaseClient.ts';
import { esc } from './utils.ts';

export interface ZonaResumen {
  nombre: string; provincia: string | null; provincia_id: string | null;
  tipo: 'partido' | 'provincia'; n: number;
}
export interface ResumenRed {
  empresas: number; graduados: number; vinculaciones: number;
  zonas: ZonaResumen[]; otras_zonas: number;
  rubros: { nombre: string; n: number }[]; sin_rubro: number;
  necesidades: number; necesidades_con_oferta: number; necesidades_otros: number;
  necesidades_cat: { nombre: string; n: number; con_oferta: number }[];
}

let cache: { r: ResumenRed; t: number } | null = null;
let pedido: Promise<ResumenRed> | null = null;

export async function traerResumen(forzar = false): Promise<ResumenRed> {
  if (!forzar && cache && Date.now() - cache.t < 60_000) return cache.r;
  if (pedido) return pedido;
  pedido = (async () => {
    const supabase = await getSupabase();
    const { data, error } = await supabase.rpc('resumen_red');
    if (error) throw error;
    const r = data as unknown as ResumenRed;
    cache = { r, t: Date.now() };
    return r;
  })().finally(() => { pedido = null; });
  return pedido;
}

const num = (n: number) => n.toLocaleString('es-AR');

// Ficha de color: número grande + qué es, en palabras simples.
function ficha(color: string, icono: string, valor: number, texto: string): string {
  return `<div class="rf rf--${color}">
    <span class="rf-ico"><i class="ti ${icono}" aria-hidden="true"></i></span>
    <b class="rf-num" data-num="${valor}">${num(valor)}</b>
    <span class="rf-txt">${texto}</span>
  </div>`;
}

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

// Necesidades más pedidas: primero las que todavía no tienen proveedor.
function buscadas(r: ResumenRed) {
  return [...r.necesidades_cat].sort((a, b) => (Number(a.con_oferta >= a.n) - Number(b.con_oferta >= b.n)) || b.n - a.n);
}

// Página principal: frases, fichas, zonas, rubros y "lo que más se busca".
export function resumenHtml(r: ResumenRed, idZonas: string): string {
  if (!r.empresas) {
    return '<p class="rr-vacio">Todavía no hay empresas cargadas. ¡La tuya puede ser la primera!</p>';
  }
  const sinProv = r.necesidades_cat.filter(c => c.con_oferta < c.n);
  return `
    <p class="rr-frase"><b>${num(r.empresas)} ${plural(r.empresas, 'empresa ya forma', 'empresas ya forman')} parte de la red</b>
      y ${num(r.graduados)} ${plural(r.graduados, 'graduado de la facultad las conecta', 'graduados de la facultad las conectan')}.</p>
    <div class="rf-fila">
      ${ficha('violeta', 'ti-building', r.empresas, plural(r.empresas, 'empresa en la red', 'empresas en la red'))}
      ${ficha('verde', 'ti-school', r.graduados, plural(r.graduados, 'graduado conectando', 'graduados conectando'))}
      ${ficha('ambar', 'ti-clipboard-list', r.necesidades, plural(r.necesidades, 'necesidad publicada', 'necesidades publicadas'))}
      ${ficha('celeste', 'ti-heart-handshake', r.vinculaciones, plural(r.vinculaciones, 'vinculación concretada', 'vinculaciones concretadas'))}
    </div>
    ${r.zonas.length ? `<div class="rz" id="${idZonas}">
      <h3>¿Dónde están?</h3>
      <ol class="rz-lista">${r.zonas.map(z => `<li>
        <span class="rz-n">${num(z.n)}</span>
        <span class="rz-nom">${esc(z.nombre)}${z.provincia && z.provincia !== z.nombre && z.provincia_id !== '02' ? `<small>${esc(z.provincia)}</small>` : ''}</span>
        <span class="sr-only">${plural(z.n, 'empresa', 'empresas')}</span>
      </li>`).join('')}</ol>
      ${r.otras_zonas ? `<p class="rz-otras">Y ${num(r.otras_zonas)} ${plural(r.otras_zonas, 'empresa', 'empresas')} en otras zonas.</p>` : ''}
      <p class="rr-nota">Las zonas con más empresas, por partido. Mostramos zonas, nunca direcciones.</p>
    </div>` : ''}
    ${r.rubros.length ? `<div class="rrub">
      <h3>Rubros que ya están</h3>
      <ul class="rrub-lista">${r.rubros.map(x => `<li>${esc(x.nombre)} <b>${num(x.n)}</b></li>`).join('')}</ul>
    </div>` : ''}
    ${r.necesidades_cat.length ? `<div class="rbus">
      <h3>Lo que más se busca ahora</h3>
      <ul class="rbus-lista">${buscadas(r).map(c => `<li class="${c.con_oferta < c.n ? 'rbus-falta' : ''}">
        ${esc(c.nombre)}${c.con_oferta < c.n ? ' <small>sin proveedor todavía</small>' : ''}</li>`).join('')}</ul>
      <p class="rbus-cta-txt">${sinProv.length
        ? '¿Tu empresa lo hace? Hay empresas de la red esperando un proveedor.'
        : '¿Tu empresa lo hace? Sumala y aparecé en las sugerencias.'}</p>
      <button type="button" class="rbus-cta" onclick="irAlAcceso('registro')">Sumar mi empresa</button>
    </div>` : ''}`;
}

// Inicio (con sesión): una línea simple y lo que más se busca, marcando lo
// que ya ofrece alguna de mis empresas.
export function resumenCortoHtml(r: ResumenRed, ofrezco: Set<string>): string {
  if (!r.empresas) return '';
  const lista = buscadas(r);
  return `
    <p class="rc-linea">En la red hay <b>${num(r.empresas)} ${plural(r.empresas, 'empresa', 'empresas')}</b>,
      <b>${num(r.graduados)} ${plural(r.graduados, 'graduado', 'graduados')}</b> y
      <b>${num(r.necesidades)} ${plural(r.necesidades, 'necesidad publicada', 'necesidades publicadas')}</b>.</p>
    ${lista.length ? `<div class="rbus rbus--claro">
      <h3>Lo que más se busca ahora</h3>
      <ul class="rbus-lista">${lista.map(c => `<li class="${ofrezco.has(c.nombre) ? 'rbus-mio' : c.con_oferta < c.n ? 'rbus-falta' : ''}">
        ${esc(c.nombre)}${ofrezco.has(c.nombre) ? ' <small>tu empresa lo ofrece</small>' : c.con_oferta < c.n ? ' <small>sin proveedor todavía</small>' : ''}</li>`).join('')}</ul>
    </div>` : ''}`;
}

// Los números de las fichas cuentan desde 0 la primera vez que se ven.
export function animarNumeros(raiz: HTMLElement): void {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const nums = [...raiz.querySelectorAll<HTMLElement>('.rf-num')];
  if (!nums.length) return;
  const obs = new IntersectionObserver(entradas => {
    if (!entradas.some(e => e.isIntersecting)) return;
    obs.disconnect();
    const t0 = performance.now();
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      const f = 1 - Math.pow(1 - k, 3);
      nums.forEach(n => { n.textContent = num(Math.round(Number(n.dataset.num) * f)); });
      if (k < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }, { threshold: 0.4 });
  obs.observe(nums[0].closest('.rf-fila')!);
}
