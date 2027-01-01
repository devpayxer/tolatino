/* Tanda 1c, lo del negocio: contestar una ayuda, reclamar una devolución al momento, su cierre del día y la entrega que pasó a recoger. Sobre la 1b. */
export const BASE = '1b/negocio';
export const titulo = 'Comida: ayuda con un pedido, en el panel';
export const resumen = "Dibujo para aprobar del panel de un restaurante en To'Latino: contestar a quien pide ayuda, reclamar una devolución al momento, el cierre del día y una entrega que pasó a recoger. Con datos de ejemplo, en español e inglés.";
const si = (v, h) => `<sc-if value="{{ ${v} }}">${h}</sc-if>`, por = (l, as, h) => `<sc-for list="{{ ${l} }}" as="${as}">${h}</sc-for>`, F = ' }}" hint-placeholder-val="{{ false }}">';
const ayuda = (x) => si(`${x}.ay`, `<div class="qui ayq"><div class="tx"><b>{{ ${x}.ayT }}</b><p>{{ ${x}.ayS }}</p></div>${si(x + '.ayF', `<div class="fl ayf"><img src="{{ ${x}.ayI }}" alt=""><div class="tx"><b>{{ ${x}.ayP }}</b><p>{{ ${x}.ayM }}</p></div></div>`)}${si(x + '.ayH', `<div class="cu2">${por(x + '.ayC', 'c', '<div class="{{ c.c }}"><p>{{ c.l }}</p><p>{{ c.v }}</p></div>')}</div>`)}${si(x + '.ayD', `<div class="nt gr">{{ ${x}.ayDT }}</div>`)}${si(x + '.ayE', `<label class="cp"><b>{{ ${x}.ayL }}</b><textarea rows="3" maxlength="500" value="{{ ${x}.ayV }}" onChange="{{ ${x}.ayW }}"></textarea></label>${si(x + '.ayX', `<p class="mal">{{ ${x}.ayXT }}</p>`)}`)}${si(x + '.ayB', `<div class="aybs">${por(x + '.ayBs', 'b', '<button class="{{ b.c }}" onClick="{{ b.ir }}">{{ b.l }}</button>')}</div>`)}${si(x + '.ayO', `<p class="in">{{ ${x}.ayOT }}</p>`)}</div>`);
const hq = (d) => `<sc-if value="{{ ${d}.x.hayQ${F}`;
export const cambios = [
  ...['a', 't'].map((d) => [hq(d), ayuda(d + '.x') + hq(d), 2]),
  ['VIENE.vista(this, o, dev, H);', 'VIENE.vista(this, o, dev, H); AYUDA.vista(this, o, dev, H);'],
  ['...VIENE.ini(this) };', '...VIENE.ini(this), ...AYUDA.ini(this) };'],
  ['<h1>Comida: quién viene a recoger</h1>', '<h1>Comida: ayuda con un pedido</h1>']
];
