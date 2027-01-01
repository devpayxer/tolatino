/* Parte 3, el negocio que atiende eventos: catering, chef, barra sin alcohol y camión (18 a 24). Se dibuja sobre la tanda 3.
   Vive en «Catering», que ya estaba en Agregar función: no hay menú nuevo. */
export const BASE = '3/negocio';
export const titulo = 'Comida: eventos, en el panel';
export const resumen = "Dibujo para aprobar del panel de un restaurante en To'Latino: catering, chef, barra sin alcohol y camión para eventos. Solicitudes, propuesta, evento confirmado, chef de cada semana y ajustes. Con datos de ejemplo, en español e inglés.";
const si = (v, h) => `<sc-if value="{{ ${v} }}">${h}</sc-if>`, por = (l, as, h) => `<sc-for list="{{ ${l} }}" as="${as}">${h}</sc-for>`;
const chips = (l) => `<div class="ch">${por(l, 'h', '<button class="{{ h.c }}" onClick="{{ h.usar }}">{{ h.l }}</button>')}</div>`;
const svg = (d, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`, der = svg('M9 5l7 7-7 7');
const cu2 = (l) => `<div class="cu2">${por(l, 'c', '<div class="{{ c.c }}"><p>{{ c.l }}</p><p>{{ c.v }}</p></div>')}</div>`;
const vac = (i, t, d, x = '') => `<div class="vac"><img src="img/${i}.svg" alt=""><b>${t}</b><p>${d}</p>${x}</div>`;
const sw = (x) => `<button class="sw {{ ${x}.c }}" role="switch" aria-checked="{{ ${x}.o }}" aria-label="{{ ${x}.al }}" onClick="{{ ${x}.usar }}"><i></i></button>`;
const V = '<sc-if value="{{ ', F = ' }}" hint-placeholder-val="{{ false }}">';
const fila = `<button class="or {{ o.c }}" data-o="{{ o.id }}" onClick="{{ o.abrir }}"><div class="fl"><b>{{ o.n }}</b><b>{{ o.t }}</b></div><p>{{ o.sub }}</p><p>{{ o.li }}</p>${si('o.hayAl', '<p class="al">{{ o.al }}</p>')}</button>`;
const aviso = (l) => por(l, 'w', '<div class="nt {{ w.c }}">{{ w.t }}</div>');
/* 20, 21 y 23 · la lista y lo que se abre */
const ficha = (d) => `<div class="rueda dt"><div class="fl"><h1>{{ ${d}.e.n }}</h1><h1>{{ ${d}.e.t }}</h1></div><p class="sb">{{ ${d}.e.sub }}</p>${si(d + '.e.hayPs', `<div class="ps">${por(d + '.e.ps', 'q', '<div class="{{ q.c }}"><i></i>{{ q.l }}</div>')}</div>`)}${aviso(d + '.e.av')}
${si(d + '.e.hayCa', `<div class="qui falta"><b>{{ ${d}.e.caT }}</b><p class="sb">{{ ${d}.e.caS }}</p><div class="mqb"><button class="b2" onClick="{{ ${d}.e.caNo }}">No puedo</button><button class="b1" onClick="{{ ${d}.e.caSi }}">Mandar el cambio</button></div></div>`)}
${si(d + '.e.hayVa', `<div class="qui {{ ${d}.e.vaC }}"><div class="fl"><div class="tx"><b>{{ ${d}.e.vaT }}</b><p>{{ ${d}.e.vaS }}</p></div>${si(d + '.e.vaB', `<button class="b2" onClick="{{ ${d}.e.vaIr }}">{{ ${d}.e.vaL }}</button>`)}</div></div>`)}
${por(d + '.e.se', 's', `<h2 class="st">{{ s.t }}</h2>${si('s.hayP', '<p class="in">{{ s.p }}</p>')}${si('s.hayF', `<div class="evf">${por('s.f', 'r', '<div class="li"><p>{{ r.l }}</p><p>{{ r.v }}</p></div>')}</div>`)}${si('s.hayC', cu2('s.cu'))}${si('s.hayV', `<div class="ls">${por('s.vs', 'z', `<div class="es"><div class="tx"><b>{{ z.n }}</b><p>{{ z.s }}</p></div>${si('z.b', '<button class="b2" onClick="{{ z.ir }}">Saltar</button>')}</div>`)}</div>`)}`)}
<div class="lks">${por(d + '.e.lk', 'k', '<button class="lk {{ k.c }}" onClick="{{ k.ir }}">{{ k.l }}</button>')}</div></div>
${si(d + '.e.hayPie', `<div class="pie">${por(d + '.e.pie', 'k', '<button class="{{ k.c }}" onClick="{{ k.ir }}">{{ k.l }}</button>')}</div>`)}`;
/* 22 · la propuesta */
const prop = (d) => `<div class="rueda dt"><h1>{{ ${d}.p.t }}</h1><p class="sb">{{ ${d}.p.sub }}</p>${si(d + '.p.hayCo', `<div class="cp"><b>Copiar lo que mandaste antes</b>${chips(d + '.p.co')}</div>`)}
<div class="ls" style="margin-top:14px"><div class="es"><div class="tx"><b>{{ ${d}.p.cu }}</b><p>{{ ${d}.p.cuS }}</p></div><button class="b2" onClick="{{ ${d}.p.cuIr }}">Cambiar</button></div></div>${aviso(d + '.p.av')}
<div class="cb" style="margin-top:22px"><h2 class="st" style="margin:0">Qué lleva</h2><button class="b1" onClick="{{ ${d}.p.mas }}">${svg('M12 5v14M5 12h14')} Agregar</button></div>
${si(d + '.p.vac', '<p class="in">Agrega los platos, las horas o el montaje, cada uno con su precio.</p>')}<div class="ls">${por(d + '.p.li', 'r', `<button class="es" onClick="{{ r.ir }}"><div class="tx"><b>{{ r.n }}</b><p>{{ r.s }}</p></div><b class="mn">{{ r.v }}</b>${der}</button>`)}</div>${si(d + '.p.hayNo', `<div class="nt">{{ ${d}.p.noT }}</div>`)}${si(d + '.p.haySi', `<p class="in">{{ ${d}.p.siT }}</p>`)}
<label class="cp"><b>Qué incluye</b><textarea rows="3" maxlength="400" value="{{ ${d}.p.inc }}" onChange="{{ ${d}.p.incP }}" placeholder="Bandejas calientes, platos, cubiertos y servilletas"></textarea></label>
<label class="cp"><b>Un mensaje, si quieres</b><textarea rows="2" maxlength="300" value="{{ ${d}.p.not }}" onChange="{{ ${d}.p.notP }}" placeholder="Todo va sin maní, hecho aparte."></textarea></label>
${si(d + '.p.hay', `<h2 class="st">{{ ${d}.p.pagT }}</h2>${cu2(d + '.p.cta')}<p class="in">{{ ${d}.p.pagS }}</p><h2 class="st">Lo que recibes</h2>${cu2(d + '.p.tuy')}`)}</div>${si(d + '.p.mal', `<p class="mal evm">{{ ${d}.p.malT }}</p>`)}<div class="pie"><button class="b1 g x" onClick="{{ ${d}.p.manda }}">{{ ${d}.p.b }}</button></div>`;
const lista = (d) => si(`${d}.esEv`, `<div class="dos {{ ${d}.pvc }}"><div class="iz"><div class="cb"><h1>{{ ${d}.tit }}</h1></div><div style="padding:0 20px">${chips(d + '.evT')}</div><div class="rueda">${si(d + '.evVac', `<div class="vac"><img src="img/n-cake.svg" alt=""><b>{{ ${d}.evVt }}</b><p>{{ ${d}.evVd }}</p>${si(d + '.evVb', `<button class="lk" onClick="{{ ${d}.evVi }}">Ver los ajustes</button>`)}</div>`)}${por(d + '.evG', 'g', `<h2 class="gp">{{ g.l }} <em>{{ g.n }}</em></h2>${por('g.lista', 'o', fila)}`)}</div></div>
<div class="de">${si(d + '.hayE', `<button class="vol" onClick="{{ ${d}.evAt }}">${svg('M15 5l-7 7 7 7', 20)} {{ ${d}.evAtT }}</button>${ficha(d)}`)}${si(d + '.hayPr', `<button class="vol" onClick="{{ ${d}.prAt }}">${svg('M15 5l-7 7 7 7', 20)} {{ ${d}.p.de }}</button>${prop(d)}`)}</div></div>`);
/* 18 y 19 · ajustes */
const ajustes = (d) => si(`${d}.esAu`, `<div class="pg rueda"><div class="an"><div class="cb"><h1>{{ ${d}.tit }}</h1></div>${chips(d + '.evT')}${si(d + '.auCs', `<div class="dsm evc">${chips(d + '.auC')}</div>`)}
<div class="aj"><div class="tx"><b>{{ ${d}.auT }}</b><p>{{ ${d}.auS }}</p></div>${sw(d + '.auO')}</div>${si(d + '.auMal', `<p class="mal">{{ ${d}.auMalT }}</p>${si(d + '.auCob', `<button class="lk" onClick="{{ ${d}.auIr }}">Ir a Cobros</button>`)}`)}${aviso(d + '.auA')}
${si(d + '.auV', `<p class="in">{{ ${d}.auCo }}</p>${por(d + '.auL', 'r', '<div class="aj"><div class="tx"><b>{{ r.n }}</b><p>{{ r.s }}</p></div><button class="b2" onClick="{{ r.ir }}">Cambiar</button></div>')}
<h2 class="st">Tus fechas</h2><p class="in">Vale para todos los eventos que ofreces.</p><div class="aj"><div class="tx"><b>Eventos por día</b><p>{{ ${d}.auTp }}</p></div><button class="b2" onClick="{{ ${d}.auTpI }}">Cambiar</button></div>
<div class="aj"><div class="tx"><b>Fechas que no trabajas</b>${si(d + '.auF0', '<p>Ninguna. Te pueden pedir cualquier día.</p>')}</div><button class="b2" onClick="{{ ${d}.auFm }}">Agregar</button></div><div class="ls evfe">${por(d + '.auF', 'r', `<div class="es"><div class="tx"><b>{{ r.n }}</b>${si('r.hayS', '<p>{{ r.s }}</p>')}</div><button class="b2" onClick="{{ r.ir }}">Quitar</button></div>`)}</div>
${si(d + '.auHm', `<div class="aj co"><b>Cómo lo sirves</b><p>Lo que dejes prendido lo puede escoger tu cliente.</p>${chips(d + '.auM')}${si(d + '.auMm', '<p class="mal">Elige al menos una forma de servir.</p>')}</div>`)}${si(d + '.auHs', `<div class="aj"><div class="tx"><b>También cada semana</b><p>Vas a su casa el mismo día de cada semana. Se cobra por visita, sin depósito.</p></div>${sw(d + '.auW')}</div>`)}
<h2 class="st">Lo que ofreces</h2><p class="in">Sale de tu menú. Nada con alcohol.</p><input class="bus" value="{{ ${d}.auQ }}" onChange="{{ ${d}.auQp }}" placeholder="Buscar en tu menú" aria-label="Buscar en tu menú">
${si(d + '.auPv', '<p class="in">No hay platos con ese nombre.</p>')}${si(d + '.auP0', '<div class="nt gr">No ofreces nada todavía. Te pueden pedir propuesta igual, pero sin ver precios.</div>')}<div class="ls">${por(d + '.auP', 'r', `<div class="aj"><div class="tx"><b>{{ r.n }}</b><p>{{ r.s }}</p>${si('r.hayA', '<button class="lk evk" onClick="{{ r.ir }}">{{ r.a }}</button>')}</div>${sw('r.o')}</div>`)}</div>`)}</div></div>`);
const hojas = (d) => `${por(d + '.hVc', 'g', `<div class="cp"><b>{{ g.t }}</b>${chips('g.l')}</div>`)}`;
const deDev = (d) => [
  [`${V}${d}.esF${F}`, `${lista(d)}${ajustes(d)}${V}${d}.esF${F}`],
  [`<sc-if value="{{ ${d}.hXi }}">`, `${hojas(d)}<sc-if value="{{ ${d}.hXi }}">`],
  [`${V}${d}.hMal${F}`, `${si(d + '.hVn', `<div class="nt">{{ ${d}.hVn }}</div>`)}${si(d + '.hVg', `<div class="ls" style="margin-top:12px">${por(d + '.hVe', 'z', '<button class="qo {{ z.c }}" onClick="{{ z.usar }}"><span class="cr">{{ z.i }}</span><div class="tx"><b>{{ z.n }}</b><p>{{ z.s }}</p></div></button>')}</div>`)}${si(d + '.hVh', cu2(d + '.hVm'))}${si(d + '.hVq', `<button class="lk ro" onClick="{{ ${d}.hVqf }}">Quitar de la propuesta</button>`)}${V}${d}.hMal${F}`]];
export const cambios = [
  ...['a', 't'].flatMap(deDev),
  ["MESA.vista(this, o, dev, H);", "MESA.vista(this, o, dev, H); EVN.vista(this, o, dev, H);"],
  ["else if (H.k[0] === 'q') MESA.hoja(this, o, dev, H);", "else if (H.k[0] === 'q') MESA.hoja(this, o, dev, H);\n    else if (H.k[0] === 'v') EVN.hoja(this, o, dev, H);"],
  ['...n, ...MESA.ini(this) };', '...n, ...MESA.ini(this), ...EVN.ini(this) };'],
  ['<h1>Comida: la mesa, en tu panel</h1><p class="in">Tres pantallas nuevas sobre tu panel aprobado. Toca una para verla; adentro todo se puede tocar.</p>', '<h1>Comida: eventos, en tu panel</h1><p class="in">Siete pantallas nuevas sobre tu panel aprobado. Toca una para verla; adentro todo se puede tocar.</p>']
];
