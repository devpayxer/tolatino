/* Comida, tanda 1b: el pedido en camino, al recoger y entregado. Se dibuja sobre la tanda 1, ya aprobada. */
export const BASE = 1;
export const TITULO = 'Comida: tu pedido, en camino y al recoger';
export const BUSCA = 'Dibujo para tocar de To\'Latino: el pedido en vivo con mapa grande y una hoja que sube y baja, los pasos con su hora, quien lo lleva, propina, avisar que llegas a recoger, enseñar el pedido y calificar. Una lista abre cada pantalla. Datos de ejemplo, en español e inglés.';
export const CAMBIOS = {
  'app.jsx': [
    ["import * as N from './nuevas.jsx';", "import * as N from './nuevas.jsx';\nimport * as V from './camino.jsx';"],
    ['guia: N.Guia,', 'guia: V.Guia, panel: V.PanelP,'],
    ['vivo: G.Vivo,', 'vivo: V.Vivo,'],
    ['otrah: N.OtraH,', 'otrah: N.OtraH, sumap: V.SumaP, indica: V.IndicaH, fotob: V.FotoBH, permiso: V.PermisoH, ensena: V.EnsenaH, calr: V.CalR,'],
    ['const INI = () => ({ ', 'const INI = () => ({ calR: {}, ayudas: {}, '],
    ["if (!o || o.paso > 2 || o.propone) return x;", 'if (!o || o.paso > 2 || o.propone || o.fijo) return x;'],
    ["k: k.current++, y: scrollY }, { v: c.v,", "k: k.current++, y: scrollY }, { v: c.v, pan: c.pan,"],
    ["h === 'recibo' ? { o: o.hist[0] } : {}", "h === 'recibo' ? { o: o.hist[0] } : h === 'calr' || h === 'fotob' ? { o: o.pedido } : {}"],
    ["{r.v !== 'guia' && <div className=\"tirap\">", "{r.v !== 'guia' && r.v !== 'panel' && <div className=\"tirap\">"],
    ['const T = {', "const T = {\n  cen: 'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 2.500V6M12 18v3.500M2.500 12H6M18 12h3.500',"]],
  'pago.jsx': [
    ["import * as N from './nuevas.jsx';", "import * as N from './nuevas.jsx';\nimport { Vivo as Vivo1 } from './camino.jsx';\nexport { Totales, lee, marca };"],
    ['return <Vivo a={a} />;', 'return <Vivo1 a={a} />;'],
    ['function Calif({ a, n, o }) {', 'export function Calif({ a, n, o }) {']]
};
