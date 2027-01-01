/* Parte 3, la mesa con código QR: lo del negocio (25 a 27). Se dibuja sobre la tanda 2. */
export const BASE = 2;
export const titulo = 'Comida: la mesa, en el panel';
export const resumen = "Dibujo para aprobar del panel de un restaurante en To'Latino: las mesas con su código, las mesas abiertas ahora y la cuenta de una mesa. Con datos de ejemplo, en español e inglés.";
const si = (v, h) => `<sc-if value="{{ ${v} }}">${h}</sc-if>`, por = (l, as, h) => `<sc-for list="{{ ${l} }}" as="${as}">${h}</sc-for>`;
const chips = (l) => `<div class="ch">${por(l, 'h', '<button class="{{ h.c }}" onClick="{{ h.usar }}">{{ h.l }}</button>')}</div>`;
const svg = (d, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`, der = svg('M9 5l7 7-7 7');
const cu2 = (l) => `<div class="cu2">${por(l, 'c', '<div class="{{ c.c }}"><p>{{ c.l }}</p><p>{{ c.v }}</p></div>')}</div>`;
const vac = (i, t, d, x = '') => `<div class="vac"><img src="img/${i}.svg" alt=""><b>${t}</b><p>${d}</p>${x}</div>`;
const V = '<sc-if value="{{ ', F = ' }}" hint-placeholder-val="{{ false }}">';
/* 25 · mesas y códigos */
const mesas = (d) => si(`${d}.esMs`, `<div class="pg rueda"><div class="an"><div class="cb"><h1>{{ ${d}.tit }}</h1></div>${chips(d + '.mTabs')}
${si(d + '.msPro', `<div class="plan"><h2>{{ ${d}.proT }}</h2><p>{{ ${d}.proD }}</p><button class="b1 g" onClick="{{ ${d}.proV }}">Ver Pro</button></div>`)}
${si(d + '.msVe', `<div class="aj"><div class="tx"><b>Pedir y pagar desde la mesa</b><p>Cada mesa tiene su código. La gente lo escanea, pide y paga al final.</p></div><button class="sw {{ ${d}.msC }}" role="switch" aria-checked="{{ ${d}.msO }}" aria-label="Pedir y pagar desde la mesa" onClick="{{ ${d}.msT }}"><i></i></button></div>${si(d + '.msMal', `<p class="mal">{{ ${d}.msMalT }}</p><button class="lk" onClick="{{ ${d}.msIr }}">Ir a Cobros</button>`)}${si(d + '.msPau', `<div class="nt">{{ ${d}.msPauT }}</div>`)}<p class="in">To’Latino cobra 5% de la comida de cada cuenta, mínimo $1.00. La propina va entera para ti.</p>
<div class="cb" style="margin-top:22px"><h2 class="st" style="margin:0">Tus mesas</h2><button class="b1" onClick="{{ ${d}.msMas }}">${svg('M12 5v14M5 12h14')} Agregar</button></div>
${si(d + '.msVac', vac('n-rsv', 'Agrega tu primera mesa', 'Ponle su número o su nombre y sale su código para imprimir.'))}<div class="ls">${por(d + '.msL', 'm', `<button class="es {{ m.c }}" onClick="{{ m.ir }}"><div class="tx"><b>{{ m.n }}</b><p>{{ m.s }}</p></div>${der}</button>`)}</div>`)}</div></div>`);
/* 26 y 27 · mesas ahora y la cuenta */
const filaM = `<button class="or {{ o.c }}" data-o="{{ o.id }}" onClick="{{ o.abrir }}"><div class="fl"><b>{{ o.n }}</b><b>{{ o.t }}</b></div><p>{{ o.sub }}</p><p>{{ o.li }}</p>${si('o.al', '<p class="al">{{ o.alT }}</p>')}</button>`;
const ahora = (d) => si(`${d}.esMa`, `<div class="dos {{ ${d}.pvc }}"><div class="iz"><div class="cb"><h1>{{ ${d}.tit }}</h1></div><div style="padding:0 20px">${chips(d + '.viss')}</div><div class="rueda">${si(d + '.maVac', vac('n-rsv', 'No hay mesas abiertas', 'Cuando alguien pida desde su mesa, sale aquí.'))}${por(d + '.maG', 'g', `<h2 class="gp">{{ g.l }} <em>{{ g.n }}</em></h2>${por('g.lista', 'o', filaM)}`)}</div></div>
<div class="de">${si(d + '.hayQ', `<button class="vol" onClick="{{ ${d}.atras }}">${svg('M15 5l-7 7 7 7', 20)} Mesas</button><div class="rueda dt"><div class="fl"><h1>{{ ${d}.q.n }}</h1><h1>{{ ${d}.q.t }}</h1></div><p class="sb">{{ ${d}.q.sub }}</p>${si(d + '.q.hayF', `<div class="nt gr">{{ ${d}.q.finT }}</div>`)}${si(d + '.q.mal', `<p class="mal">{{ ${d}.q.malT }}</p>`)}
${por(d + '.q.R', 'r', `<div class="qui mqr {{ r.c }}"><div class="fl"><div class="tx"><b>{{ r.t }}</b><p>{{ r.s }}</p></div><b class="mqe">{{ r.e }}</b></div>${si('r.hayA', '<div class="nt">{{ r.ale }}</div>')}${por('r.li', 'p', `<div class="li {{ p.c }}"><div class="tx"><p>{{ p.t }}<span class="nx">{{ p.o }}</span><span class="nx no">{{ p.n }}</span></p></div>${si('p.q', '<button class="lk ro" onClick="{{ p.qui }}">Quitar</button>')}<p>{{ p.v }}</p></div>`)}${si('r.hayB', `<div class="mqb">${si('r.nue', '<button class="b2" onClick="{{ r.no }}">No aceptar</button>')}<button class="b1" onClick="{{ r.si }}">{{ r.b }}</button></div>`)}</div>`)}
${si(d + '.q.hayC', cu2(d + '.q.cu'))}${si(d + '.q.hayP', `<h2 class="st">Pagos en la app</h2><div class="ls">${por(d + '.q.P', 'p', `<button class="es" onClick="{{ p.ir }}"><div class="tx"><b>{{ p.t }}</b><p>{{ p.s }}</p></div><b class="mn">{{ p.v }}</b>${der}</button>`)}</div>`)}</div>${si(d + '.q.pie', `<div class="pie"><button class="b2 g" onClick="{{ ${d}.q.sinp }}">{{ ${d}.q.sinT }}</button><button class="b1 g x" onClick="{{ ${d}.q.enp }}">Pagó en persona</button></div>`)}`)}</div></div>`);
const hojas = (d) => `${si(d + '.hQr', `<div class="pv mqq"><b>{{ ${d}.qN }}</b><div class="mqc"><svg viewBox="0 0 25 25" shape-rendering="crispEdges" role="img" aria-label="Código de la mesa"><path d="{{ ${d}.qP }}" fill="#15171A"/></svg></div><p>Escanea, pide y paga desde tu teléfono.</p><p class="sb">{{ ${d}.neg }}</p></div><div class="lks"><button class="lk" onClick="{{ ${d}.qNo }}">Cambiar el nombre</button><button class="lk" onClick="{{ ${d}.qCa }}">Cambiar el código</button><button class="lk ro" onClick="{{ ${d}.qAp }}">{{ ${d}.qApT }}</button></div>`)}`;
const deDev = (d) => [
  [`${V}${d}.esF${F}`, `${ahora(d)}${mesas(d)}${V}${d}.esF${F}`],
  [`<sc-if value="{{ ${d}.hXi }}">`, `${si(d + '.hMo', `<div class="cp"><b>Qué pasó</b>${chips(d + '.moC')}</div>`)}<sc-if value="{{ ${d}.hXi }}">`],
  [`${V}${d}.hMal${F}`, `${hojas(d)}${V}${d}.hMal${F}`]];
export const cambios = [
  ...['a', 't'].flatMap(deDev),
  ["NUEVO.vista(this, o, dev, prendidos, H);", "NUEVO.vista(this, o, dev, prendidos, H); MESA.vista(this, o, dev, H);"],
  ["if (H.k[0] === 'x') NUEVO.hoja(this, o, dev, H);", "if (H.k[0] === 'x') NUEVO.hoja(this, o, dev, H);\n    else if (H.k[0] === 'q') MESA.hoja(this, o, dev, H);"],
  ['const n = NUEVO.ini(this); return { ...this.ini0(tipo), ...n };', 'const n = NUEVO.ini(this); return { ...this.ini0(tipo), ...n, ...MESA.ini(this) };'],
  ['<h1>Comida: lo que usa el negocio</h1><p class="in">Ocho pantallas nuevas sobre tu panel aprobado. Toca una para verla; adentro todo se puede tocar.</p>', '<h1>Comida: la mesa, en tu panel</h1><p class="in">Tres pantallas nuevas sobre tu panel aprobado. Toca una para verla; adentro todo se puede tocar.</p>']
];
