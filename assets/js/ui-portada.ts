// ══════════════════════════════════════════════
// Página principal: la escena animada de la red
// ══════════════════════════════════════════════
// Cuenta, sin palabras de más, lo que hace el sistema: una empresa
// necesita algo, otra de la red lo ofrece, la red las vincula y las dos
// aceptan. Se repite con distintas categorías (las más pedidas en la red,
// si están disponibles).
//
// Accesibilidad: el SVG tiene título; hay botón para pausar (WCAG 2.2.2);
// con "reducir movimiento" se muestra una sola escena quieta; se detiene
// cuando no está a la vista o la pestaña está oculta.

const NS = 'http://www.w3.org/2000/svg';
const NODOS: [number, number][] = [
  [70, 92], [196, 58], [326, 96], [102, 226], [222, 186], [338, 236], [176, 292],
];
// Vecinos cercanos: las líneas tenues de fondo (la red).
const RED: [number, number][] = [[0, 1], [1, 2], [0, 3], [0, 4], [1, 4], [2, 4], [2, 5], [3, 4], [4, 5], [3, 6], [4, 6], [5, 6]];
// Pares que se vinculan (lejanos entre sí, para que la línea se vea).
const PARES: [number, number][] = [[0, 5], [3, 2], [6, 1], [5, 0], [2, 3], [1, 6]];
const BASE = ['Soldadura TIG', 'Mecanizado CNC', 'Ensayos de materiales', 'Mantenimiento eléctrico', 'Metrología', 'Tratamientos superficiales'];

let categorias = [...BASE];
let svg: SVGSVGElement | null = null;
let capa: SVGGElement | null = null;
let timers: number[] = [];
let ciclo = 0;
let pausada = false;
let visible = true;
let corriendo = false;
const reducir = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, padre?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (padre) padre.appendChild(e);
  return e;
}

function dibujarFondo(s: SVGSVGElement): void {
  const fondo = el('g', { class: 'pt-fondo', 'aria-hidden': 'true' }, s);
  for (const [a, b] of RED) {
    el('line', { x1: NODOS[a][0], y1: NODOS[a][1], x2: NODOS[b][0], y2: NODOS[b][1], class: 'pt-hilo' }, fondo);
  }
  NODOS.forEach(([x, y], i) => {
    const g = el('g', { class: 'pt-nodo', id: `pt-n${i}`, transform: `translate(${x} ${y})` }, fondo);
    el('circle', { r: 21, class: 'pt-nodo-c' }, g);
    // Edificio simple
    el('path', { d: 'M-8 9 V-7 L0 -11 L8 -7 V9 Z', class: 'pt-edif' }, g);
    for (const [dx, dy] of [[-4, -4], [2, -4], [-4, 1], [2, 1]]) el('rect', { x: dx, y: dy, width: 2.6, height: 2.6, class: 'pt-vent' }, g);
  });
  capa = el('g', { class: 'pt-capa', 'aria-hidden': 'true' }, s);
}

// Globo con texto: "Necesita" (ámbar) u "Ofrece" (claro).
function globo(x: number, y: number, titulo: string, texto: string, tipo: 'nec' | 'ofe'): SVGGElement {
  const g = el('g', { class: `pt-globo pt-globo--${tipo}` }, capa!);
  const t1 = el('text', { x: 0, y: -2, class: 'pt-globo-t1' }, g); t1.textContent = titulo;
  const t2 = el('text', { x: 0, y: 15, class: 'pt-globo-t2' }, g); t2.textContent = texto;
  const ancho = Math.max(t1.getComputedTextLength(), t2.getComputedTextLength()) + 22;
  const alto = 40;
  // Que no se salga del dibujo
  const cx = Math.min(400 - ancho / 2 - 4, Math.max(ancho / 2 + 4, x));
  const arriba = y > 80;
  const cy = arriba ? y - 30 - alto / 2 : y + 30 + alto / 2;
  const r = el('rect', { x: -ancho / 2, y: -alto / 2 - 4, width: ancho, height: alto, rx: 9 }, g);
  g.insertBefore(r, t1);
  t1.setAttribute('y', '-6'); t2.setAttribute('y', '11');
  g.setAttribute('transform', `translate(${cx} ${cy})`);
  return g;
}

function limpiar(): void {
  timers.forEach(t => clearTimeout(t));
  timers = [];
  if (capa) capa.innerHTML = '';
  svg?.querySelectorAll('.pt-nodo').forEach(n => n.classList.remove('pt-nodo--nec', 'pt-nodo--ofe', 'pt-nodo--ok'));
}

function luego(ms: number, fn: () => void): void {
  timers.push(window.setTimeout(fn, ms));
}

function escena(i: number, quieta = false): void {
  if (!svg || !capa) return;
  limpiar();
  const [a, b] = PARES[i % PARES.length];
  const cat = categorias[i % categorias.length];
  const [ax, ay] = NODOS[a]; const [bx, by] = NODOS[b];
  const nA = svg.querySelector(`#pt-n${a}`)!; const nB = svg.querySelector(`#pt-n${b}`)!;
  // Curva entre las dos empresas
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  const cxp = mx + (ay - by) * 0.25, cyp = my + (bx - ax) * 0.25;
  const camino = el('path', { d: `M${ax} ${ay} Q${cxp} ${cyp} ${bx} ${by}`, class: 'pt-enlace' }, capa);
  const largo = camino.getTotalLength();
  camino.style.strokeDasharray = String(largo);
  camino.style.strokeDashoffset = String(largo);
  const medio = camino.getPointAtLength(largo / 2);

  const pasos: [number, () => void][] = [
    [0, () => { nA.classList.add('pt-nodo--nec'); globo(ax, ay, 'Necesita', cat, 'nec').classList.add('pt-ver'); }],
    [1000, () => { nB.classList.add('pt-nodo--ofe'); globo(bx, by, 'Ofrece', cat, 'ofe').classList.add('pt-ver'); }],
    [2000, () => { camino.style.strokeDashoffset = '0'; }],
    [3100, () => {
      const g = el('g', { class: 'pt-sello', transform: `translate(${medio.x} ${medio.y})` }, capa!);
      el('circle', { r: 15 }, g);
      el('path', { d: 'M-6 0 L-1.5 4.5 L6.5 -4', class: 'pt-tilde' }, g);
      nA.classList.add('pt-nodo--ok'); nB.classList.add('pt-nodo--ok');
      requestAnimationFrame(() => g.classList.add('pt-ver'));
    }],
  ];
  if (quieta) {
    camino.style.transition = 'none';
    pasos.forEach(([, fn]) => fn());
    capa.querySelectorAll('.pt-globo, .pt-sello').forEach(g => g.classList.add('pt-ver'));
    return;
  }
  pasos.forEach(([ms, fn]) => luego(ms, fn));
  luego(5600, () => { capa?.querySelectorAll('.pt-globo, .pt-sello, .pt-enlace').forEach(g => g.classList.add('pt-salir')); });
  luego(6200, () => { if (corriendo) { ciclo++; escena(ciclo); } });
}

function arrancar(): void {
  if (corriendo || pausada || !visible || document.hidden || reducir()) return;
  corriendo = true;
  escena(ciclo);
}
function detener(): void {
  corriendo = false;
  limpiar();
  escena(ciclo, true); // queda la escena completa, quieta
}

// Las necesidades más pedidas de la red, si llegaron.
export function usarCategorias(nombres: string[]): void {
  const reales = nombres.filter(Boolean).slice(0, 6);
  if (reales.length >= 3) categorias = reales;
}

export function iniciarEscena(): void {
  svg = document.getElementById('pt-svg') as SVGSVGElement | null;
  if (!svg || svg.dataset.lista) return;
  svg.dataset.lista = '1';
  dibujarFondo(svg);
  const btn = document.getElementById('pt-pausa');
  if (reducir()) {
    btn?.classList.add('hidden');
    escena(0, true);
    return;
  }
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) arrancar(); else if (corriendo) detener();
  }, { threshold: 0.2 }).observe(svg);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (corriendo) detener(); } else arrancar(); });
  arrancar();
}

export function pausarEscena(): void {
  pausada = !pausada;
  const btn = document.getElementById('pt-pausa');
  btn?.setAttribute('aria-pressed', String(pausada));
  const sp = btn?.querySelector('span'); const ic = btn?.querySelector('i');
  if (sp) sp.textContent = pausada ? 'Reanudar animación' : 'Pausar animación';
  if (ic) ic.className = `ti ${pausada ? 'ti-player-play' : 'ti-player-pause'}`;
  if (pausada) detener(); else arrancar();
}

// Al entrar a la app la escena deja de correr.
export function frenarEscena(): void {
  if (corriendo) { corriendo = false; limpiar(); }
}
