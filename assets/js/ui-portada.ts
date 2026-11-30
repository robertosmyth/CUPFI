// ══════════════════════════════════════════════
// Página principal: la escena animada de la red
// ══════════════════════════════════════════════
// Cuenta en tres momentos lo que hace el sistema:
//   1. Una empresa publica lo que necesita.
//   2. La red busca quién lo ofrece (una onda recorre las empresas).
//   3. La que lo ofrece se enciende, se conectan y conversan.
// Se repite con distintas categorías (las más pedidas en la red, si están).
//
// Accesibilidad: la escena tiene una descripción; hay botón para pausar
// (WCAG 2.2.2); con "reducir movimiento" se muestra el final, quieto; se
// detiene cuando no está a la vista o la pestaña está oculta.

const NS = 'http://www.w3.org/2000/svg';
const ANCHO = 420, ALTO = 400;

// Empresas de la red, en ronda: posición (en el dibujo de 420×400) e ícono
// de su rubro. Las de arriba muestran su tarjeta arriba y las de abajo,
// abajo; la conexión cruza el centro, que queda libre para "¡Vinculadas!".
const NODOS: { x: number; y: number; ico: string }[] = [
  { x: 64, y: 168, ico: 'ti-settings' },              // metalmecánica
  { x: 208, y: 120, ico: 'ti-flask' },                // laboratorio
  { x: 352, y: 162, ico: 'ti-bolt' },                 // electricidad
  { x: 70, y: 282, ico: 'ti-truck' },                 // logística
  { x: 212, y: 304, ico: 'ti-cpu' },                  // tecnología
  { x: 348, y: 278, ico: 'ti-helmet' },               // construcción
];
const ARRIBA = new Set([0, 1, 2]);
// Vecinos: las líneas tenues de fondo (la red).
const RED: [number, number][] = [[0, 1], [1, 2], [2, 5], [5, 4], [4, 3], [3, 0], [0, 4], [1, 3], [1, 5], [2, 4]];
// Pares que se vinculan: siempre una de arriba con una de abajo.
const PARES: [number, number][] = [[3, 2], [0, 5], [4, 1], [5, 0], [1, 4], [2, 3]];
const BASE = ['Ensayos de materiales', 'Mecanizado CNC', 'Soldadura TIG', 'Mantenimiento eléctrico', 'Metrología', 'Logística'];
const CHARLA = ['¡Hola! ¿Coordinamos una visita?', '¡Hola! Te paso una propuesta.', '¡Hola! ¿Cuándo lo necesitan?'];

let categorias = [...BASE];
let raiz: HTMLElement | null = null;
let lineas: SVGGElement | null = null;
let timers: number[] = [];
let animando = 0;
let ciclo = 0;
let pausada = false;
let visible = true;
let corriendo = false;
const reducir = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, padre?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (padre) padre.appendChild(e);
  return e;
}
const pct = (v: number, total: number) => `${(v / total) * 100}%`;

function dibujarBase(r: HTMLElement): void {
  const svg = svgEl('svg', { viewBox: `0 0 ${ANCHO} ${ALTO}`, class: 'pt-viva-svg', 'aria-hidden': 'true' }, r);
  const fondo = svgEl('g', { class: 'pt-fondo' }, svg);
  for (const [a, b] of RED) {
    svgEl('line', { x1: NODOS[a].x, y1: NODOS[a].y, x2: NODOS[b].x, y2: NODOS[b].y, class: 'pt-hilo' }, fondo);
  }
  lineas = svgEl('g', { class: 'pt-lineas' }, svg);
  NODOS.forEach((n, i) => {
    const d = document.createElement('span');
    d.className = 'pt-nodo';
    d.id = `pt-n${i}`;
    d.style.left = pct(n.x, ANCHO);
    d.style.top = pct(n.y, ALTO);
    d.innerHTML = `<i class="ti ${n.ico}" aria-hidden="true"></i>`;
    r.appendChild(d);
  });
}

function momento(m: number): void {
  document.querySelectorAll('.pt-momentos li').forEach(li => li.classList.toggle('activo', Number((li as HTMLElement).dataset.m) <= m && m > 0));
  document.querySelectorAll('.pt-momentos li').forEach(li => li.classList.toggle('actual', Number((li as HTMLElement).dataset.m) === m));
}

// Tarjeta junto a una empresa ("Necesita" / "Ofrece"), sin salirse del dibujo.
function tarjeta(i: number, tipo: 'nec' | 'ofe', titulo: string, texto: string): HTMLElement {
  const n = NODOS[i];
  const t = document.createElement('div');
  t.className = `pt-globo pt-globo--${tipo}`;
  t.innerHTML = `<span class="pt-globo-t1"><i class="ti ${tipo === 'nec' ? 'ti-clipboard-list' : 'ti-tool'}" aria-hidden="true"></i> ${titulo}</span><span class="pt-globo-t2"></span>`;
  t.querySelector('.pt-globo-t2')!.textContent = texto;
  raiz!.appendChild(t);
  const w = raiz!.clientWidth, h = raiz!.clientHeight;
  const cx = (n.x / ANCHO) * w, cy = (n.y / ALTO) * h;
  const tw = t.offsetWidth, th = t.offsetHeight;
  const arriba = ARRIBA.has(i);
  const left = Math.min(w - tw - 2, Math.max(2, cx - tw / 2));
  const r = (w * 0.13) / 2 + 8; // radio del círculo + aire
  const top = arriba ? cy - r - th : cy + r;
  t.style.left = `${left}px`;
  t.style.top = `${Math.max(0, Math.min(h - th, top))}px`;
  return t;
}

function limpiar(): void {
  timers.forEach(t => clearTimeout(t));
  timers = [];
  cancelAnimationFrame(animando);
  raiz?.querySelectorAll('.pt-globo, .pt-sello, .pt-charla').forEach(e => e.remove());
  if (lineas) lineas.innerHTML = '';
  raiz?.querySelectorAll('.pt-nodo').forEach(n => n.classList.remove('pt-nodo--nec', 'pt-nodo--ofe', 'pt-nodo--ok', 'pt-nodo--scan'));
  momento(0);
}

function luego(ms: number, fn: () => void): void {
  timers.push(window.setTimeout(fn, ms));
}

function escena(i: number, quieta = false): void {
  if (!raiz || !lineas) return;
  limpiar();
  const [a, b] = PARES[i % PARES.length];
  const cat = categorias[i % categorias.length];
  const A = NODOS[a], B = NODOS[b];
  const nA = raiz.querySelector<HTMLElement>(`#pt-n${a}`)!;
  const nB = raiz.querySelector<HTMLElement>(`#pt-n${b}`)!;
  // Curva entre las dos empresas
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
  const cx = mx + (A.y - B.y) * 0.22, cy = my + (B.x - A.x) * 0.22;
  const camino = svgEl('path', { d: `M${A.x} ${A.y} Q${cx} ${cy} ${B.x} ${B.y}`, class: 'pt-enlace' }, lineas);
  const largo = camino.getTotalLength();
  // Oculta hasta que se dibuja: si no, al empezar se veía la línea
  // "deshacerse" (la transición iba de 0 al largo).
  camino.style.transition = 'none';
  camino.style.visibility = 'hidden';
  camino.style.strokeDasharray = String(largo);
  camino.style.strokeDashoffset = String(largo);
  // Onda de búsqueda que sale de la empresa que necesita
  const onda = svgEl('circle', { cx: A.x, cy: A.y, r: 22, class: 'pt-onda' }, lineas);
  const chispa = svgEl('circle', { cx: A.x, cy: A.y, r: 6, class: 'pt-chispa' }, lineas);
  const medio = camino.getPointAtLength(largo / 2);
  // "¡Vinculadas!" va en el medio de la conexión (el centro queda libre).
  const sx = medio.x, sy = medio.y;

  const pasos: [number, () => void][] = [
    [0, () => { momento(1); nA.classList.add('pt-nodo--nec'); tarjeta(a, 'nec', 'Necesita', cat).classList.add('pt-ver'); }],
    [1300, () => {
      momento(2);
      onda.classList.add('pt-onda--sale');
      // Las empresas se encienden a medida que la onda las alcanza.
      NODOS.forEach((n, k) => {
        if (k === a) return;
        const dist = Math.hypot(n.x - A.x, n.y - A.y);
        luego(dist * 3.2, () => {
          const el = raiz?.querySelector(`#pt-n${k}`);
          el?.classList.add('pt-nodo--scan');
          luego(380, () => el?.classList.remove('pt-nodo--scan'));
        });
      });
    }],
    [2900, () => { momento(3); nB.classList.add('pt-nodo--ofe'); tarjeta(b, 'ofe', 'Ofrece', cat).classList.add('pt-ver'); }],
    [3500, () => {
      camino.style.visibility = 'visible';
      camino.style.transition = '';
      void camino.getBoundingClientRect(); // que arranque desde oculta
      camino.style.strokeDashoffset = '0';
      // Una luz viaja por la conexión
      const t0 = performance.now();
      const viaje = (t: number) => {
        const k = Math.min(1, (t - t0) / 1000);
        const p = camino.getPointAtLength(largo * k);
        chispa.setAttribute('cx', String(p.x)); chispa.setAttribute('cy', String(p.y));
        chispa.style.opacity = k < 1 ? '1' : '0';
        if (k < 1) animando = requestAnimationFrame(viaje);
      };
      animando = requestAnimationFrame(viaje);
    }],
    [4600, () => {
      nA.classList.add('pt-nodo--ok'); nB.classList.add('pt-nodo--ok');
      const s = document.createElement('div');
      s.className = 'pt-sello';
      s.innerHTML = '<i class="ti ti-circle-check" aria-hidden="true"></i> ¡Vinculadas!';
      s.style.left = pct(sx, ANCHO); s.style.top = pct(sy, ALTO);
      raiz!.appendChild(s);
      requestAnimationFrame(() => s.classList.add('pt-ver'));
    }],
    [5600, () => {
      // "¡Vinculadas!" deja lugar al primer mensaje del chat, en el mismo lugar.
      raiz!.querySelector('.pt-sello')?.classList.add('pt-salir');
      const c = document.createElement('div');
      c.className = 'pt-charla';
      c.innerHTML = '<i class="ti ti-message-circle" aria-hidden="true"></i> ';
      c.append(CHARLA[i % CHARLA.length]);
      raiz!.appendChild(c);
      const w = raiz!.clientWidth, h = raiz!.clientHeight;
      const cw = c.offsetWidth, ch = c.offsetHeight;
      c.style.left = `${Math.min(w - cw - 2, Math.max(2, (sx / ANCHO) * w - cw / 2))}px`;
      c.style.top = `${(sy / ALTO) * h - ch / 2}px`;
      requestAnimationFrame(() => c.classList.add('pt-ver'));
    }],
  ];
  if (quieta) {
    camino.style.visibility = 'visible';
    camino.style.strokeDashoffset = '0';
    pasos.filter((_, k) => k !== 1 && k !== 3 && k !== 5).forEach(([, fn]) => fn());
    raiz.querySelectorAll('.pt-globo, .pt-sello, .pt-charla').forEach(g => g.classList.add('pt-ver'));
    chispa.style.opacity = '0';
    document.querySelectorAll('.pt-momentos li').forEach(li => li.classList.add('activo'));
    return;
  }
  pasos.forEach(([ms, fn]) => luego(ms, fn));
  luego(7600, () => { raiz?.querySelectorAll('.pt-globo, .pt-sello, .pt-charla').forEach(g => g.classList.add('pt-salir')); camino.classList.add('pt-salir'); });
  luego(8200, () => { if (corriendo) { ciclo++; escena(ciclo); } });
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
  raiz = document.getElementById('pt-viva');
  if (!raiz || raiz.dataset.lista) return;
  raiz.dataset.lista = '1';
  dibujarBase(raiz);
  const btn = document.getElementById('pt-pausa');
  if (reducir()) {
    btn?.classList.add('hidden');
    escena(0, true);
    return;
  }
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) arrancar(); else if (corriendo) detener();
  }, { threshold: 0.2 }).observe(raiz);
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
