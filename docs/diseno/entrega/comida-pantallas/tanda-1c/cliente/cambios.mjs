/* Comida, tanda 1c: la ayuda del pedido, la devolución al instante (NA) y «pásalo a recoger» (NG). Se dibuja sobre la 1b. */
export const BASE = '1b/cliente';
export const TITULO = 'Comida: ayuda con el pedido';
export const BUSCA = 'Dibujo para tocar de To\'Latino: pedir ayuda con un pedido de comida, escoger el plato y qué le pasó, foto, repaso con el monto, devolución al momento, respuesta del negocio y pasar una entrega a recoger. Con el panel del negocio y el Super Admin. Datos de ejemplo, en español e inglés.';
export const CAMBIOS = {
  'app.jsx': [
    ["import * as V from './camino.jsx';", "import * as V from './camino.jsx';\nimport * as Y from './ayuda.jsx';"],
    ['guia: V.Guia, panel: V.PanelP,', 'guia: V.Guia, panel: Y.PanelY,'],
    ['cancelar: G.Cancelar', 'ayplato: Y.PlatoH, ayfoto: Y.FotoH, cancelar: Y.CancelaH'],
    ["v: c.v, pan: c.pan,", "v: c.v, pan: c.pan, sitio: c.sitio, ini: c.ini,"],
    ["h === 'calr' || h === 'fotob' ?", "h === 'calr' || h === 'fotob' || h === 'cancelar' ?"],
    ["h === 'recibo' ? { o: o.hist[0] }", "h === 'recibo' ? { o: o.pedido || o.hist[0] }"]],
  'pago.jsx': [
    ["<N.Lineas c={o.c} largo /><div className=\"kvl\" /><Totales k={o.k} casa={o.modo === 'casa'} /><N.TrasPropina a={a} o={o} />", "{o.dv ? <LineasY o={o} /> : <N.Lineas c={o.c} largo />}<div className=\"kvl\" /><Totales k={o.k} casa={o.modo === 'casa'} /><N.TrasPropina a={a} o={o} />{o.dv && <DevueltoY o={o} />}"],
    ["import * as N from './nuevas.jsx';", "import * as N from './nuevas.jsx';\nimport { LineasY, DevueltoY } from './ayuda.jsx';"],
    ['export function AyudaP({ a }) {', "export { AyudaN as AyudaP } from './ayuda.jsx';\nfunction AyudaVieja({ a }) {"]],
  'compa.jsx': [
    ["if (a.s.ayudas[num] || o.priv || a.s.cmpE === 'apa') return o.form();", "if (a.s.ayudas[num] || o.priv || a.s.cmpE === 'apa' || (o.g === 'pedido' && !o.viva)) return o.form();"]],
  'camino.jsx': [
    ['<h1>Tu pedido, en camino y al recoger</h1><p className="gris">Toca una para verla. Dentro todo se puede tocar: sube la hoja, prueba y vuelve.</p>', '<h1>Ayuda con el pedido</h1><p className="gris">Toca una para verla. Dentro todo se puede tocar.</p>'],
    ['{!!o.cae && <Cayo o={o} a={a} />}', '{!!o.cae && <Cayo o={o} a={a} />}{!!o.paso_ && !fin && o.paso < 4 && <Pasado o={o} />}'],
    ["import { DET } from './detalle.js';", "import { DET } from './detalle.js';\nimport { Pasado } from './ayuda.jsx';"]]
};
