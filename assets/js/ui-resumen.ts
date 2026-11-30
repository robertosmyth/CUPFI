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
const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

// Lista de barras horizontales (una sola serie, un solo color): el texto
// lleva el número, así no depende del color ni del largo de la barra.
function barras(filas: { nombre: string; n: number; detalle?: string }[], total: number, unidad: string): string {
  const max = Math.max(1, ...filas.map(f => f.n));
  return `<ul class="rr-barras">${filas.map(f => `
    <li class="rr-fila">
      <span class="rr-nom">${esc(f.nombre)}</span>
      <span class="rr-val">${num(f.n)}${total ? ` <span class="rr-pct">· ${pct(f.n, total)}%</span>` : ''}</span>
      <span class="rr-barra" aria-hidden="true"><span style="width:${Math.max(2, Math.round((f.n / max) * 100))}%"></span></span>
      ${f.detalle ? `<span class="rr-det">${f.detalle}</span>` : ''}
      <span class="sr-only">${num(f.n)} ${unidad}</span>
    </li>`).join('')}</ul>`;
}

function kpi(icono: string, valor: number, texto: string, sub = ''): string {
  return `<div class="rr-kpi"><i class="ti ${icono}" aria-hidden="true"></i><div><b>${num(valor)}</b><span>${texto}</span>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
}

// `idMapa`: dónde dibujar el mapa de zonas (se pinta después con pintarMapaZonas).
export function resumenHtml(r: ResumenRed, idMapa: string): string {
  if (!r.empresas) {
    return '<p class="rr-vacio">Todavía no hay empresas cargadas en la red.</p>';
  }
  // Rubros: los 6 primeros y el resto juntos.
  const TOP_RUBROS = 6;
  const rubros = r.rubros.slice(0, TOP_RUBROS).map(x => ({ nombre: x.nombre, n: x.n }));
  const resto = r.rubros.slice(TOP_RUBROS).reduce((a, x) => a + x.n, 0) + (r.sin_rubro || 0);
  if (resto) rubros.push({ nombre: r.rubros.length > TOP_RUBROS ? 'Otros rubros' : 'Sin rubro indicado', n: resto });
  const zonas = r.zonas.map(z => ({ nombre: z.nombre, n: z.n }));
  if (r.otras_zonas) zonas.push({ nombre: 'Otras zonas', n: r.otras_zonas });
  const conProv = pct(r.necesidades_con_oferta, r.necesidades);
  return `
    <div class="rr-kpis">
      ${kpi('ti-building', r.empresas, r.empresas === 1 ? 'empresa' : 'empresas')}
      ${kpi('ti-users', r.graduados, r.graduados === 1 ? 'graduado/a' : 'graduados')}
      ${kpi('ti-arrows-exchange', r.vinculaciones, r.vinculaciones === 1 ? 'vinculación' : 'vinculaciones', 'concretadas')}
      ${kpi('ti-clipboard-list', r.necesidades, r.necesidades === 1 ? 'necesidad' : 'necesidades',
        r.necesidades ? `${conProv}% con proveedor` : '')}
    </div>
    <div class="rr-grid">
      <section class="rr-card rr-card--zonas" aria-labelledby="${idMapa}-t1">
        <h3 id="${idMapa}-t1"><i class="ti ti-map-pin" aria-hidden="true"></i> Dónde están</h3>
        <div class="rr-mapa" id="${idMapa}"></div>
        ${barras(zonas, r.empresas, 'empresas')}
        <p class="rr-nota">Por partido. Las zonas con menos de 3 empresas se suman a su provincia o a "Otras zonas".</p>
      </section>
      <section class="rr-card" aria-labelledby="${idMapa}-t2">
        <h3 id="${idMapa}-t2"><i class="ti ti-category" aria-hidden="true"></i> Rubros</h3>
        ${rubros.length ? barras(rubros, r.empresas, 'empresas') : '<p class="rr-vacio">Sin rubros cargados.</p>'}
      </section>
      <section class="rr-card rr-card--nec" aria-labelledby="${idMapa}-t3">
        <h3 id="${idMapa}-t3"><i class="ti ti-clipboard-list" aria-hidden="true"></i> Necesidades más pedidas</h3>
        ${r.necesidades_cat.length
          ? barras(r.necesidades_cat.map(c => ({
              nombre: c.nombre, n: c.n,
              detalle: c.con_oferta >= c.n ? 'Hay empresas en la red que lo ofrecen'
                : c.con_oferta ? `${c.con_oferta} de ${c.n} con proveedor en la red`
                : '<b>Sin proveedor en la red todavía</b>',
            })), 0, 'necesidades')
          : '<p class="rr-vacio">Todavía no hay necesidades cargadas.</p>'}
        ${r.necesidades_otros ? `<p class="rr-nota">Además, ${num(r.necesidades_otros)} ${r.necesidades_otros === 1 ? 'necesidad descripta' : 'necesidades descriptas'} en "Otros".</p>` : ''}
      </section>
    </div>`;
}

// Mapa de zonas: un círculo por zona, del tamaño de su cantidad. Sin
// marcadores de empresas: no hay ubicaciones exactas.
const mapas = new Map<string, LeafletTypes.Map>();
export async function pintarMapaZonas(idMapa: string, r: ResumenRed, cargarLeaflet: () => Promise<typeof LeafletTypes>): Promise<void> {
  const el = document.getElementById(idMapa);
  if (!el) return;
  const puntos = r.zonas.map(z => {
    const p: [number, number] | undefined = z.lat != null && z.lng != null ? [z.lat, z.lng] : (z.provincia_id ? CENTRO_PROVINCIA[z.provincia_id] : undefined);
    return p ? { z, p } : null;
  }).filter((x): x is { z: ZonaResumen; p: [number, number] } => !!x);
  if (!puntos.length) { el.remove(); return; }
  const L = await cargarLeaflet();
  mapas.get(idMapa)?.remove();
  const mapa = L.map(el, { scrollWheelZoom: false, attributionControl: true, zoomControl: true });
  mapas.set(idMapa, mapa);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 12, attribution: '&copy; OpenStreetMap',
  }).addTo(mapa);
  const max = Math.max(...puntos.map(x => x.z.n));
  const capa = L.featureGroup(puntos.map(({ z, p }) => L.circleMarker(p, {
    radius: 8 + 16 * Math.sqrt(z.n / max),
    color: '#ffffff', weight: 2, fillColor: '#3B24C8', fillOpacity: 0.75,
  }).bindTooltip(`${esc(z.nombre)}: ${num(z.n)} ${z.n === 1 ? 'empresa' : 'empresas'}`))).addTo(mapa);
  mapa.fitBounds(capa.getBounds(), { padding: [30, 30], maxZoom: 9 });
}
