/* Tanda 1d, lo del negocio: lo que faltaba para vender. Se dibuja sobre la 1c. Todo entra por una sola lista de bloques (bloq), con las piezas del panel:
   así cada cosa nueva se pone donde ya se pide (Inicio, el pedido, Menú, Cobros, Mi página) sin menú nuevo. */
export const BASE = '1c/negocio';
export const titulo = 'Comida: lo que faltaba para vender';
export const resumen = "Dibujo para aprobar del panel de un restaurante en To'Latino: te falta para vender y pedido de prueba, pausa sola y llamada, se acabó algo, combos y libras, descuentos, enlace para pedir y estado de cuenta. Con datos de ejemplo, en español e inglés.";
const si = (v, h) => `<sc-if value="{{ ${v} }}">${h}</sc-if>`, por = (l, as, h) => `<sc-for list="{{ ${l} }}" as="${as}">${h}</sc-for>`, V = '<sc-if value="{{ ', F = ' }}" hint-placeholder-val="{{ false }}">';
const svg = (d, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`, der = svg('M9 5l7 7-7 7');
const chips = (l) => `<div class="ch">${por(l, 'h', '<button class="{{ h.c }}" onClick="{{ h.usar }}">{{ h.l }}</button>')}</div>`;
const sw = (x) => `<button class="sw {{ ${x}.o }}" role="switch" aria-checked="{{ ${x}.ac }}" aria-label="{{ ${x}.n }}" onClick="{{ ${x}.ir }}"><i></i></button>`;
const tx = `<div class="tx"><b>{{ r.n }}</b><p>{{ r.s }}</p>${si('r.ba', '<div class="pro q"><i><u style="width:{{ r.w }}"></u></i></div>')}</div>`, pre = `${si('r.i', '<img src="{{ r.i }}" alt="">')}${si('r.ok', `<u class="fok">${svg('M5 12.5l4.500 4.500L19 7.500')}</u>`)}${si('r.fa', '<u class="fok no"></u>')}`;
const fila = `${si('r.fijo', `<div class="es {{ r.c }}">${pre}${tx}${si('r.v', '<b class="mn">{{ r.v }}</b>')}${si('r.b', '<button class="b2" onClick="{{ r.ir }}">{{ r.b }}</button>')}</div>`)}${si('r.toca', `<button class="es {{ r.c }}" onClick="{{ r.ir }}">${pre}${tx}${si('r.v', '<b class="mn">{{ r.v }}</b>')}${der}</button>`)}${si('r.esc', `<button class="qo {{ r.c }}" onClick="{{ r.ir }}">${tx}<u class="ra"></u></button>`)}${si('r.sw', `<div class="aj">${tx}${sw('r')}</div>`)}`;
const bloq = (L) => por(L, 'b', [
  si('b.qu', `<div class="qui {{ b.c }}"><div class="fl"><div class="tx"><b>{{ b.t }}</b><p>{{ b.s }}</p></div>${si('b.b', '<button class="b2" onClick="{{ b.ir }}">{{ b.b }}</button>')}</div></div>`),
  si('b.cab', `<div class="cb" style="margin-top:22px"><h2 class="st" style="margin:0">{{ b.t }}</h2><button class="b1" onClick="{{ b.ir }}">${svg('M12 5v14M5 12h14')} {{ b.b }}</button></div>`),
  si('b.st', '<h2 class="st">{{ b.t }}</h2>'), si('b.in', '<p class="in">{{ b.t }}</p>'), si('b.nt', '<div class="nt {{ b.c }}">{{ b.t }}</div>'),
  si('b.vt', '<div class="vt"><strong>{{ b.t }}</strong><p>{{ b.s }}</p></div>'), si('b.ls', `<div class="ls">${por('b.l', 'r', fila)}</div>`),
  si('b.ch', `<div class="cp"><b>{{ b.t }}</b>${chips('b.l')}</div>`), si('b.dsm', `<div class="dsm fdm">${chips('b.l')}</div>`),
  si('b.cu', `<div class="cu2">${por('b.l', 'r', '<div class="{{ r.c }}"><p>{{ r.n }}</p><p>{{ r.v }}</p></div>')}</div>`),
  si('b.cp', '<label class="cp"><b>{{ b.t }}</b><input inputmode="{{ b.m }}" value="{{ b.v }}" onChange="{{ b.pon }}" placeholder="{{ b.ph }}"></label>'),
  si('b.lk', '<button class="lk {{ b.c }}" onClick="{{ b.ir }}">{{ b.t }}</button>'), si('b.bt', '<button class="{{ b.c }} fbt" onClick="{{ b.ir }}">{{ b.t }}</button>'),
  si('b.plan', '<div class="plan"><h2>Esto viene con Pro</h2><p>{{ b.t }}</p><button class="b1 g" onClick="{{ b.ir }}">Ver Pro</button></div>'),
  si('b.vac', '<div class="vac"><img src="{{ b.i }}" alt=""><b>{{ b.t }}</b><p>{{ b.s }}</p></div>'),
  si('b.pv', '<div class="pv fpv"><b class="{{ b.c }}">{{ b.t }}</b></div>'),
  si('b.qr', `<div class="pv fqr"><b>{{ b.t }}</b><svg viewBox="0 0 25 25" shape-rendering="crispEdges" role="img" aria-label="Código para pedir"><path d="{{ b.p }}" fill="#15171A"/></svg><p>{{ b.s }}</p></div>`)
].join(''));
const pag = (d) => si(`${d}.esZ`, `<div class="pg rueda"><div class="an">${si(d + '.zAt', `<button class="vol fvo" onClick="{{ ${d}.zIr }}">${svg('M15 5l-7 7 7 7', 20)} Inicio</button>`)}<div class="cb"><h1>{{ ${d}.zT }}</h1></div>${si(d + '.zTa', chips(d + '.mTabs'))}${bloq(d + '.zB')}</div></div>`);
const esc = (d) => `<button class="lk" onClick="{{ ${d}.x.escribir }}">Escribirle a {{ ${d}.x.p1 }}</button>`, lis = (d) => `<div class="lis"><sc-for list="{{ ${d}.x.li }}"`, hor = (d) => `<button class="ah {{ ${d}.aH.c }}"`;
const deDev = (d) => [
  [`${V}${d}.esC${F}`, `${pag(d)}${V}${d}.esC${F}`],
  [`<h1>{{ ${d}.hola }}</h1></div>`, `<h1>{{ ${d}.hola }}</h1></div>${bloq(d + '.iB')}`],
  [lis(d), `${bloq(d + '.x.zB')}${lis(d)}`, 2],
  [esc(d), `${si(d + '.x.zAc', `<button class="lk" onClick="{{ ${d}.x.zAb }}">Se acabó algo</button>`)}${si(d + '.x.zEs', esc(d))}`, 2],
  [hor(d), bloq(d + '.pB') + hor(d)],
  [`${V}${d}.vPl${F}`, `${bloq(d + '.cB')}${V}${d}.vPl${F}`],
  [`${V}${d}.hayOp${F}`, `${bloq(d + '.mB')}${V}${d}.hayOp${F}`],
  [`${V}${d}.hMal${F}`, `${bloq(d + '.hB')}${V}${d}.hMal${F}`]];
export const cambios = [
  ...['a', 't'].flatMap(deDev),
  ['AYUDA.vista(this, o, dev, H);', 'AYUDA.vista(this, o, dev, H); FALTO.vista(this, o, dev, H);'],
  ["if (H.k[0] === 'x') NUEVO.hoja(this, o, dev, H);", "if (H.k[0] === 'x') NUEVO.hoja(this, o, dev, H);\n    else if (H.k[0] === 'z') FALTO.hoja(this, o, dev, H);"],
  ['...AYUDA.ini(this) };', '...AYUDA.ini(this), ...FALTO.ini(this) };'],
  /* la cuenta: un plato cambiado guarda lo que pagó el cliente, y el cargo no se mueve */
  ['t: q * (a ? a[1] : 0) };', 't: q * ((o.pu || {})[n] ?? (a ? a[1] : 0)) };'], ['env = o.del ? 499 : 0', 'env = o.del ? o.env ?? 499 : 0'], ['ser = o.cash ? 0 : Math.max(', 'ser = o.cash ? 0 : o.ser0 ?? Math.max('],
  ['<h1>Comida: ayuda con un pedido</h1>', '<h1>Comida: lo que faltaba para vender</h1>']
];
