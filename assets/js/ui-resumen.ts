// ══════════════════════════════════════════════
// "La red en números": totales públicos (sql/018 · resumen_red)
// ══════════════════════════════════════════════
// Se usa en la página principal (sin sesión) y al pie de "Inicio". Solo
// muestra totales: la función de la base nunca devuelve nombres, CUIT ni
// ubicaciones exactas, y agrupa las zonas con menos de 3 empresas.
import type * as LeafletTypes from 'leaflet';
import { getSupabase } from './supabaseClient.ts';
import { esc } from './utils.ts';

export interface ZonaResumen {
  nombre: string; provincia: string | null; provincia_id: string | null;
  tipo: 'partido' | 'provincia'; n: number; lat?: number; lng?: number;
}
export interface ResumenRed {
  empresas: number; graduados: number; vinculaciones: number;
  zonas: ZonaResumen[]; otras_zonas: number;
  rubros: { nombre: string; n: number }[]; sin_rubro: number;
  necesidades: number; necesidades_con_oferta: number; necesidades_otros: number;
  necesidades_cat: { nombre: string; n: number; con_oferta: number }[];
}

// Centro aproximado de cada provincia (para las zonas que se agrupan por
// provincia; las de partido traen su propio punto redondeado).
const CENTRO_PROVINCIA: Record<string, [number, number]> = {
  '02': [-34.61, -58.44], '06': [-36.3, -60.0], '10': [-27.3, -66.9], '14': [-31.4, -64.2], '18': [-28.8, -57.8],
  '22': [-26.4, -60.8], '26': [-43.8, -68.5], '30': [-32.0, -59.2], '34': [-24.9, -59.9], '38': [-23.3, -65.8],
  '42': [-37.1, -65.4], '46': [-29.7, -67.2], '50': [-34.6, -68.6], '54': [-27.0, -54.7], '58': [-38.6, -70.1],
  '62': [-40.4, -67.2], '66': [-24.3, -64.8], '70': [-30.9, -68.9], '74': [-33.8, -66.0], '78': [-48.8, -69.9],
  '82': [-30.7, -60.9], '86': [-27.8, -63.3], '90': [-26.9, -65.4], '94': [-54.3, -67.7],
};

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

// Página principal: frases, fichas, mapa, rubros y "lo que más se busca".
// `idMapa`: dónde dibujar el mapa de zonas (se pinta con pintarMapaZonas).
export function resumenHtml(r: ResumenRed, idMapa: string): string {
  if (!r.empresas) {
    return '<p class="rr-vacio">Todavía no hay empresas cargadas. ¡La tuya puede ser la primera!</p>';
  }
  const zonas = r.zonas.map(z => ({ nombre: z.nombre, n: z.n }));
  if (r.otras_zonas) zonas.push({ nombre: 'Otras zonas', n: r.otras_zonas });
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
    <div class="rz">
      <div class="rz-mapa" id="${idMapa}"></div>
      <div class="rz-txt">
        <h3>¿Dónde están?</h3>
        <ol class="rz-lista">${zonas.map(z => `<li><span>${esc(z.nombre)}</span><b>${num(z.n)} ${plural(z.n, 'empresa', 'empresas')}</b></li>`).join('')}</ol>
        <p class="rr-nota">Mostramos zonas, nunca direcciones. Un partido aparece cuando tiene 3 empresas o más.</p>
      </div>
    </div>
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

// Mapa de zonas: una burbuja por zona con su cantidad adentro. Sin
// marcadores de empresas: no hay ubicaciones exactas.
const mapas = new Map<string, LeafletTypes.Map>();
export async function pintarMapaZonas(idMapa: string, r: ResumenRed, cargarLeaflet: () => Promise<typeof LeafletTypes>): Promise<void> {
  const el = document.getElementById(idMapa);
  if (!el) return;
  const puntos = r.zonas.map(z => {
    const p: [number, number] | undefined = z.lat != null && z.lng != null ? [z.lat, z.lng] : (z.provincia_id ? CENTRO_PROVINCIA[z.provincia_id] : undefined);
    return { z, p };
  });
  // Con 2 partidos o más, el mapa se acerca a ellos y el resto (provincias
  // agrupadas, "Otras zonas") va en un recuadro dentro del mapa, así las
  // burbujas no se pisan. Si no, van todas las zonas al mapa.
  const partidos = puntos.filter(x => x.z.tipo === 'partido' && x.p);
  const enMapa = (partidos.length >= 2 ? partidos : puntos.filter(x => x.p)) as { z: ZonaResumen; p: [number, number] }[];
  const aparte = puntos.filter(x => !enMapa.includes(x as { z: ZonaResumen; p: [number, number] })).map(x => ({ nombre: x.z.nombre, n: x.z.n }));
  if (r.otras_zonas) aparte.push({ nombre: 'Otras zonas', n: r.otras_zonas });
  if (!enMapa.length) { el.remove(); return; }
  const L = await cargarLeaflet();
  mapas.get(idMapa)?.remove();
  const angosto = el.clientWidth < 520; // celular: burbujas más chicas y "Además" debajo del mapa
  // Zoom con botones + / − y con dos dedos; la rueda del mouse queda
  // apagada para que la página no haga zoom sin querer al bajar.
  const mapa = L.map(el, { scrollWheelZoom: false, keyboard: false, zoomControl: false, attributionControl: true, zoomSnap: 0.25, minZoom: 4 });
  L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);
  mapas.set(idMapa, mapa);
  mapa.attributionControl.setPrefix(false);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 13, attribution: '&copy; OpenStreetMap',
  }).addTo(mapa);
  const max = Math.max(...puntos.map(x => x.z.n), r.otras_zonas || 0);
  const tam = (n: number) => Math.round(angosto ? 28 + 18 * Math.sqrt(n / max) : 34 + 30 * Math.sqrt(n / max));
  const capa = L.featureGroup(enMapa.map(({ z, p }) => {
    const d = tam(z.n);
    return L.marker(p, {
      keyboard: false,
      icon: L.divIcon({
        className: 'rz-marca', iconSize: [d, d],
        html: `<span class="rz-burbuja" style="width:${d}px;height:${d}px">${num(z.n)}</span><span class="rz-nom">${esc(z.nombre)}</span>`,
      }),
    }).bindTooltip(`${esc(z.nombre)}: ${num(z.n)} ${plural(z.n, 'empresa', 'empresas')}`, { direction: 'top', offset: [0, -d / 2] });
  })).addTo(mapa);
  el.parentElement?.querySelector('.rz-aparte--fuera')?.remove();
  if (aparte.length) {
    const html = `<span class="rz-aparte-tit">Además</span>${aparte.map(a => `<span class="rz-aparte-item">
          <span class="rz-burbuja rz-burbuja--chica">${num(a.n)}</span>${esc(a.nombre)}</span>`).join('')}`;
    if (angosto) {
      const div = document.createElement('div');
      div.className = 'rz-aparte rz-aparte--fuera';
      div.innerHTML = html;
      el.after(div);
    } else {
      const Recuadro = L.Control.extend({
        onAdd() { const div = L.DomUtil.create('div', 'rz-aparte'); div.innerHTML = html; return div; },
      });
      new Recuadro({ position: 'bottomleft' }).addTo(mapa);
    }
  }
  // Lugar abajo para el recuadro de "Además", así no tapa ninguna burbuja.
  const abajo = aparte.length && !angosto ? 50 + aparte.length * 40 : 50;
  const lado = angosto ? 36 : 60;
  mapa.fitBounds(capa.getBounds(), { paddingTopLeft: [lado, 40], paddingBottomRight: [lado, abajo], maxZoom: 12 });
}
