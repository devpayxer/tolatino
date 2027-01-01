/* Parte 3, la mesa con código QR: lo del cliente (12 a 17). Se dibuja sobre la tanda 1, ya aprobada. */
export const BASE = 1;
export const TITULO = 'Comida: pedir en la mesa';
export const BUSCA = 'Dibujo para tocar de To\'Latino: escanear el código de la mesa, ver la carta, mandar una ronda a la cocina, ver la cuenta de la mesa, pagar todo, lo tuyo o en partes iguales, y lo que ve el restaurante. Una lista abre cada pantalla. Datos de ejemplo, en español e inglés.';
export const CAMBIOS = {
  'app.jsx': [
    ["import * as N from './nuevas.jsx';", "import * as N from './nuevas.jsx';\nimport * as Q from './mesa.jsx';"],
    ['guia: N.Guia,', 'guia: Q.Guia, carta: Q.Carta, ronda: Q.RondaP, mqc: Q.CuentaP, mqp: Q.PagarP, mqr: Q.PagadoP, mqno: Q.NoP, panel: Q.PanelP,'],
    ['otrah: N.OtraH,', 'otrah: N.OtraH, platom: Q.PlatoM, otram: Q.OtraM, mqnom: Q.NoMio, mqinv: Q.Invita, mqrec: Q.Reclama,'],
    ['const INI = () => ({ ', "const INI = () => ({ yo: 'Laura', neg: null, mq: null, "],
    ["k: k.current++, y: scrollY }, { v: c.v,", "k: k.current++, y: scrollY }, ...(c.tras || []).map((v) => ({ v, k: k.current++ })), { v: c.v, pan: c.pan,"],
    ["h === 'recibo' ? { o: o.hist[0] } : {}", "h === 'recibo' ? { o: o.hist[0] } : c.hd || {}"],
    ["{r.v !== \\'guia\\' && <div className=\"tirap\">".replaceAll('\\', ''), "{r.v !== 'guia' && r.v !== 'panel' && <div className=\"tirap\">"]],
  'pago.jsx': [
    ['export function Alergia({ a, cerrar }) {', 'export function Alergia({ a, d, cerrar }) {'],
    ['<p className="pcam">{neg(a.s.neg).n} te contesta si puede hacerlo sin eso. Hasta que tú digas que sí, no se cobra nada.</p>', "<p className=\"pcam\">{d && d.mesa ? 'Va con toda tu ronda. Solo la ven tú y el personal.' : `${neg(a.s.neg).n} te contesta si puede hacerlo sin eso. Hasta que tú digas que sí, no se cobra nada.`}</p>"]]
};
