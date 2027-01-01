/* Cada caso deja el dibujo listo para mirar una pantalla. Datos inventados; los mismos que ve el negocio en su panel. */
import { carta } from './mesa.jsx';
const P = (id, o = {}) => { const p = carta().find((x) => x.id === id); return { p, q: 1, u: p.p, ex: [], nota: '', ...o }; };
const R1 = (o) => ({ n: 1, e: 'servida', quien: 'Laura', mia: 1, l: [P('bandera', { q: 2, ex: ['Pollo guisado'], nota: 'Una sin ensalada' }), P('morir')], ...o });
const R2 = (o) => ({ n: 2, e: 'preparando', quien: 'Marisol', l: [P('mofongo', { u: 1700, ex: ['Camarones'] }), P('maduros')], ...o });
const R3 = (o) => ({ n: 3, e: 'aceptada', quien: 'Laura', mia: 1, l: [P('tostones'), P('leches')], ...o });
const TRES = () => [R1(), R2(), R3()], LISTAS = () => [R1(), R2({ e: 'servida' }), R3({ e: 'servida' })];
const m = (o = {}, x = {}) => ({ s: () => ({ neg: 'sabor', ...x, mq: { mesa: '7', est: 'ok', pers: 3, c: [], rondas: [], pagos: [], ...(typeof o === 'function' ? o() : o) } }) });
const OTRAS = () => [R1({ quien: 'Ramón', mia: 0 }), R2()], LLEVO = () => [P('picapollo'), P('maduros')], PAGO = { quien: 'Marisol', c: 2332, tip: 396, num: 'MQ-1000' };
const recibo = (c, sub, tip) => ({ quien: 'Laura', mio: 1, c, tip, num: 'MQ-1001', sub, tax: c - sub, tar: 'Visa 4242' });
const pan = (id, t, d) => ({ id, t, d, v: 'panel', pan: id, s: () => ({}) });
export const CASOS = () => [
  { p: 'Lo que ve el cliente', t: 'La carta', i: 'menu', l: [
    { id: 'carta', t: 'Al escanear el código', d: 'Con un plato agotado y uno que se pide al personal', v: 'carta', ...m({ pers: 1 }) },
    { id: 'carta-sin-entrar', t: 'Sin haber entrado', d: 'Se ve igual; entras al pedir', v: 'carta', ...m({ pers: 1 }, { yo: '' }) },
    { id: 'carta-plato', t: 'Escoger un plato', d: 'Opciones y nota', v: 'carta', ...m({ pers: 1 }), h: ['platom'], get hd() { return { p: carta().find((x) => x.id === 'mofongo') }; } },
    { id: 'carta-cuenta', t: 'Con la cuenta abierta', d: 'Vuelves a pedir cuando quieras', v: 'carta', ...m(() => ({ rondas: TRES() })) }] },
  { t: 'Tu ronda', i: 'bolsa', l: [
    { id: 'ronda', t: 'La primera', d: 'El personal la acepta', v: 'ronda', tras: ['carta'], ...m(() => ({ pers: 1, c: [P('bandera', { q: 2, ex: ['Pollo guisado'], nota: 'Una sin ensalada' }), P('morir')] })) },
    { id: 'ronda-alergia', t: 'Con una alergia', d: 'Solo la ven tú y el personal', v: 'ronda', tras: ['carta'], ...m(() => ({ rondas: LISTAS(), c: LLEVO() }), { alergia: { c: ['Maní'], t: '' } }), h: ['alergia'], hd: { mesa: 1 } },
    { id: 'ronda-agotado', t: 'Se acabó un plato', d: 'Toca «Mandar a la cocina»', v: 'ronda', tras: ['carta'], ...m(() => ({ rondas: LISTAS(), c: LLEVO(), agota: 'maduros' })) },
    { id: 'ronda-espera', t: 'La anterior todavía espera', d: 'Toca «Mandar a la cocina»', v: 'ronda', tras: ['carta'], ...m(() => ({ pers: 1, rondas: [R1({ e: 'nueva' })], c: LLEVO() })) },
    { id: 'ronda-vacia', t: 'Vacía', d: '', v: 'ronda', tras: ['carta'], ...m({ pers: 1 }) }] },
  { t: 'La cuenta', i: 'reci', l: [
    { id: 'cuenta', t: 'Tres personas y tres rondas', d: 'Una servida, una en la cocina y una aceptada', v: 'mqc', tras: ['carta'], ...m(() => ({ rondas: TRES() })) },
    { id: 'cuenta-pagando', t: 'Alguien ya pagó lo suyo', d: 'Lo pagado, lo que falta y lo tuyo', v: 'mqc', tras: ['carta'], ...m(() => ({ rondas: LISTAS(), pagos: [PAGO] })) },
    { id: 'cuenta-espera', t: 'Tu primera ronda espera', d: 'Avanza sola en unos segundos', v: 'mqc', tras: ['carta'], ...m(() => ({ rondas: [R1({ quien: 'Ramón', mia: 0 }), { ...R1(), n: 2, e: 'nueva', nu: 1 }] })) },
    { id: 'cuenta-no', t: 'No la aceptaron', d: 'Con el motivo del negocio', v: 'mqc', tras: ['carta'], ...m(() => ({ pers: 1, rondas: [R1({ e: 'rechazada', motivo: 'Se acabó el pollo' })] })) },
    { id: 'cuenta-vencida', t: 'Nadie la aceptó en 15 minutos', d: '', v: 'mqc', tras: ['carta'], ...m(() => ({ pers: 1, rondas: [R1({ e: 'vencida' })] })) },
    { id: 'cuenta-quitado', t: 'El personal quitó un plato', d: 'Sale con su motivo y no suma', v: 'mqc', tras: ['carta'], ...m(() => ({ rondas: [R1(), R2({ e: 'servida' }), R3({ e: 'servida', l: [P('tostones', { quit: 'se acabaron' }), P('leches')] })] })) },
    { id: 'cuenta-sumarse', t: 'Llegaste a pagar, sin pedir', d: 'Ves los totales, no los platos de los demás', v: 'mqc', tras: ['carta'], ...m(() => ({ rondas: OTRAS() })) },
    { id: 'cuenta-vacia', t: 'Mesa sin cuenta', d: '', v: 'mqc', tras: ['carta'], ...m({ pers: 0 }) }] },
  { t: 'Pagar', i: 'tarj', l: [
    { id: 'pagar', t: 'Toda la cuenta', d: 'Con propina si quieres', v: 'mqp', tras: ['mqc'], ...m(() => ({ rondas: LISTAS() })) },
    { id: 'pagar-mio', t: 'Solo lo mío', d: 'Con una parte ya pagada', v: 'mqp', tras: ['mqc'], ...m(() => ({ rondas: LISTAS(), pagos: [PAGO], modo: 'mio' })) },
    { id: 'pagar-partes', t: 'En partes iguales', d: 'De 2 a 30 personas', v: 'mqp', tras: ['mqc'], ...m(() => ({ rondas: LISTAS(), modo: 'partes', partes: 3 })) },
    { id: 'pagar-banco', t: 'La tarjeta no pasa', d: 'Toca «Pagar»', v: 'mqp', tras: ['mqc'], ...m(() => ({ rondas: LISTAS() }), { tars: [{ m: 'Visa', n: '0002', v: '05/27' }, { m: 'Visa', n: '4242', v: '08/28' }] }) },
    { id: 'pagar-cambio', t: 'La cuenta subió mientras pagabas', d: 'Toca «Pagar»', v: 'mqp', tras: ['mqc'], ...m(() => ({ rondas: LISTAS(), caso: 'sube' })) },
    { id: 'pagar-camino', t: 'El banco no contesta', d: 'Toca «Pagar»', v: 'mqp', tras: ['mqc'], ...m(() => ({ rondas: LISTAS(), caso: 'camino' })) },
    { id: 'pagar-no-cobra', t: 'El negocio no puede cobrar en la app', d: 'Toca «Pagar»', v: 'mqp', tras: ['mqc'], ...m(() => ({ rondas: LISTAS(), caso: 'nocobra' })) }] },
  { t: 'Pagado', i: 'ok', l: [
    { id: 'pagado', t: 'Pagaste lo tuyo', d: 'A la mesa todavía le falta', v: 'mqr', tras: ['mqc'], ...m(() => { const p = recibo(4134, 3900, 702); return { rondas: LISTAS(), pagos: [p], ult: p }; }) },
    { id: 'pagado-todo', t: 'Pagaste toda la cuenta', d: 'La que más dinero enseña', v: 'mqr', tras: ['mqc'], ...m(() => { const p = recibo(6466, 6100, 1098); return { rondas: LISTAS(), pagos: [p], ult: p }; }) }] },
  { t: 'No se puede', i: 'ale', l: [
    { id: 'no-codigo', t: 'Un código viejo', d: '', v: 'mqno', ...m({ est: 'vieja' }) },
    { id: 'no-recibe', t: 'Cerrado, apagado o en pausa', d: 'La carta se sigue viendo', v: 'mqno', ...m({ est: 'apagada' }) },
    { id: 'no-debe', t: 'Dejaste una cuenta sin pagar', d: 'Se paga ahí mismo', v: 'mqno', ...m(() => ({ mesa: '4', est: 'debe', pers: 1, desde: 'el sábado 12 de diciembre', rondas: [R1({ l: [P('chivo'), P('limonada')] })] })) },
    { id: 'no-debe-cuenta', t: 'Esa cuenta, para pagarla', d: '', v: 'mqc', ...m(() => ({ mesa: '4', est: 'sin_pagar', pers: 1, desde: 'el sábado 12 de diciembre', rondas: [R1({ l: [P('chivo'), P('limonada')] })] })) }] },
  { p: 'Lo que ve el negocio', t: 'Mesas y códigos', i: 'casa', l: [
    pan('mesas', 'Tus mesas', 'Nombre, código y si está activa'), pan('mesas-codigo', 'El código de una mesa', 'Imprimir, cambiarlo o apagar la mesa'), pan('mesas-cambiar', 'Cambiar el código', 'El viejo deja de servir al momento'), pan('mesas-nueva', 'Una mesa nueva', 'Un nombre repetido'), pan('mesas-vacio', 'Sin mesas todavía', ''), pan('mesas-apagado', 'Apagado', 'Se enciende con un botón'), pan('mesas-cobros', 'Sin cuenta de cobro', 'No se puede encender'), pan('mesas-pausa', "To'Latino lo puso en pausa", 'Con el motivo'), pan('mesas-free', 'Sin Pro', '')] },
  { t: 'Mesas ahora', i: 'lista', l: [
    pan('ahora', 'Una noche llena', 'Lo que espera, lo que falta y lo que quedó sin pagar'), pan('ahora-vacio', 'Sin mesas abiertas', '')] },
  { t: 'La cuenta de una mesa', i: 'reci', l: [
    pan('mesa-nueva', 'Una ronda por aceptar', 'Con alergia y nota'), pan('mesa', 'Con rondas y un pago', 'La que más dinero enseña'), pan('mesa-rechazar', 'No aceptar una ronda', 'Escribe por qué'), pan('mesa-quitar', 'Quitar un plato', 'Escribe por qué'), pan('mesa-quitar-pagado', 'Quitar algo ya pagado', 'No se puede: se devuelve'), pan('mesa-cerrar', 'No pagaron en la app', 'En persona, sin pagar o perdonada'), pan('mesa-sin-pagar', 'Quedó sin pagar', 'Se cerró sola a las 6 horas'), pan('mesa-pagada', 'Pagada, y devolver', 'Todo o una parte')] }
];
