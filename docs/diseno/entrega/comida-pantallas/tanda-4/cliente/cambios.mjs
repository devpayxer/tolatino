/* Parte 3, comida para un evento: lo del cliente (1 a 11). Se dibuja sobre la tanda 1, ya aprobada. */
export const BASE = 1;
export const TITULO = 'Comida: catering, chef y barra';
export const BUSCA = 'Dibujo para tocar de To\'Latino: pedir una propuesta de catering, chef, barra sin alcohol o camión para un evento, ver la propuesta, pagar el depósito, el resto, cambiar, cancelar y el chef de cada semana. Una lista abre cada pantalla. Datos de ejemplo, en español e inglés.';
export const CAMBIOS = {
  'app.jsx': [
    ["import * as N from './nuevas.jsx';", "import * as N from './nuevas.jsx';\nimport * as V from './evento.jsx';"],
    ['guia: N.Guia,', 'guia: V.Guia, evs: V.Evs, evl: V.Lista, evpide: V.Pide, epd: V.Evd, evpag: V.Paga, evsem: V.Semana,'],
    ['otrah: N.OtraH,', 'otrah: N.OtraH, evcam: V.Cambia, evcan: V.Cancela, evseg: V.Seguro, evsig: V.Sigue,'],
    ['const INI = () => ({ ', "const INI = () => ({ yo: 'Laura', epl: [], chs: null, "],
    ["k: k.current++, y: scrollY }, { v: c.v,", "k: k.current++, y: scrollY }, ...(c.tras || []).map((z) => ({ ...z, k: k.current++ })), { ...(c.r || {}), v: c.v,"],
    ["h === 'recibo' ? { o: o.hist[0] } : {}", "h === 'recibo' ? { o: o.hist[0] } : c.hd || {}"]],
  'nuevas.jsx': [
    ["mal = v && (n > 10000 || (n > 0 && n < min)) ? (d.min ?", "tope = d.max || 10000, mal = v && (n > tope || (n > 0 && n < min)) ? (d.max ? 'La propina va de $1 a $1,000.' : d.min ?"],
    ['!(n >= min && n <= 10000)', '!(n >= min && n <= tope)']],
  'fog.jsx': [
    ["import { DET } from './detalle.js';", "import { DET } from './detalle.js';\nimport { PiezaE } from './evento.jsx';"],
    ["{[['Camiones hoy', 'i-truck',", "{[['Para un evento', 'i-bowl', () => a.ve('evs')], ['Camiones hoy', 'i-truck',"],
    ["['Comida por semana', 'i-bowl', () => a.ve('neg', { id: 'yuli' })]", "['Comida por semana', 'i-fc-bowl', () => a.ve('neg', { id: 'yuli' })]"],
    ['    <Paradas a={a} n={n} ir={ir} />', '    <Paradas a={a} n={n} ir={ir} /><PiezaE a={a} n={n} />']],
  'pago.jsx': [
    ['No se cobró nada. Escoge otra tarjeta o paga en efectivo.', "{d.sin ? 'No se cobró nada. Escoge otra tarjeta.' : 'No se cobró nada. Escoge otra tarjeta o paga en efectivo.'}"]],
  'compa.jsx': [
    ["import { TEMAS,", "import { opEv } from './evento.jsx';\nimport { TEMAS,"],
    ["  return null;\n};\n/* «Ayuda» en cualquier", "  return opEv(a, num, formCita);\n};\n/* «Ayuda» en cualquier"]],
  'cuenta.jsx': [
    ["{(() => { const z = s.ops.filter((o) => o.ty !== 'vis' && (t ===", "<MisEv a={a} t={t} />{(() => { const z = s.ops.filter((o) => o.ty !== 'vis' && (t ==="],
    ["/* Hoja para llenar */", "import { MisEv } from './evento.jsx';\n/* Hoja para llenar */"]]
};
