/* Cada caso deja el dibujo listo para mirar una pantalla. Datos inventados. */
import { neg } from './app.jsx';
const P = (id, o = {}) => { const p = neg('sabor').menu.find((x) => x.id === id) || neg('lucho').menu.find((x) => x.id === id); return { p, q: 1, u: p.p, ex: [], nota: '', ...o }; };
const suelto = (id, n, f, c, o) => ({ p: { id, n, f, p: c }, q: 1, u: c, ex: [], nota: '', ...o });
const COMBO = () => suelto('combo', 'Combo familiar', 'picapollo', 2800, { u: 3000, ex: ['Pica pollo entero', 'Moro de guandules', 'Tostones', 'Maduros'], pa: [['Pollo', 'Pica pollo entero', 0], ['Arroz', 'Moro de guandules', 200], ['Acompañante', 'Tostones', 0], ['Acompañante', 'Maduros', 0]] });
const libra = () => { const x = suelto('lechon', 'Lechón asado', 'v-cerdo', 2100, { lb: 1.5 }); x.p.pl = 1400; return x; };
const uno = () => [P('bandera', { q: 2, u: 1200, ex: ['Pollo guisado'] })], k = (sub, env, prop, tj = 1) => { const serv = tj ? Math.max(99, Math.min(499, Math.round(sub * 0.08))) : 0, chico = tj && sub < 1200 ? 200 : 0, imp = Math.round(sub * 0.06); return { sub, env, serv, chico, imp, prop, cup: 0, total: sub + env + serv + chico + imp + prop }; };
const OTRA = { n: 'Marisol Peña', t: '5705550147', x: 'Feliz cumpleaños, mami' };
const ped = (o) => ({ neg: 'sabor', c: uno(), e: 'listo', modo: 'casa', f: 'Hoy, 1:14 PM', tar: 'Visa 4242', ...o, k: k(o.sub || 2400, o.modo === 'recoger' ? 0 : o.env || 199, o.prop || 0, o.pago === 'efec' ? 0 : 1) });
const pagar = (o) => ({ s: () => ({ neg: 'sabor', carro: uno(), modo: 'casa', ...(typeof o === 'function' ? o() : o) }), v: 'pagar' });
const uso = (x) => ({ s: () => { const o = ped(x()); return { hist: [o] }; }, v: 'ped', num: x().num });
const r = (num, c, rep, o = {}) => () => { const C = c(), sub = C.reduce((x, y) => x + y.u * y.q, 0); return { hist: [{ num, neg: 'sabor', c: C, e: 'listo', ya: 1, viejo: 1, modo: 'casa', f: 'Viernes 11, 7:20 PM', tar: 'Visa 4242', k: k(sub, 199, 0), rep: rep && rep(), ...o }] }; };
export const CASOS = () => [
  { t: 'Propina', i: 'gus', l: [
    { id: 'propina-recoger', t: 'Al recoger', d: 'Nada viene marcado', ...pagar({ modo: 'recoger' }) },
    { id: 'propina-despues', t: 'Después, para quien te lo llevó', d: 'Hasta 7 días después', ...uso(() => ({ num: '#1061', prop: 360 })) },
    { id: 'propina-despues-recogido', t: 'Después, si lo recogiste', d: 'Es para el negocio', ...uso(() => ({ num: '#1062', modo: 'recoger' })) },
    { id: 'propina-banco', t: 'El banco no la deja', d: 'Escoge un monto y déjala', s: () => ({ hist: [ped({ num: '#1063' })], tars: [{ m: 'Visa', n: '0002', v: '05/27' }, { m: 'Visa', n: '4242', v: '08/28' }] }), v: 'ped', num: '#1063' },
    { id: 'propina-devuelta', t: 'Devolvieron el pedido entero', d: 'La propina vuelve también', ...uso(() => ({ num: '#1064', e: 'canc', pd: { c: 432, tar: 'Visa 4242', dev: 1 } })) }] },
  { t: 'Es para otra persona', i: 'yo', l: [
    { id: 'otra-llenar', t: 'Poner quién lo recibe', d: 'Nombre, teléfono y una nota', ...pagar({}), h: ['otrah'] },
    { id: 'otra-pagar', t: 'Pagar, ya con sus datos', d: 'Marisol lo recibe en su casa', ...pagar({ otra: OTRA, dir: 1 }) },
    { id: 'otra-vivo', t: 'El pedido en la puerta', d: 'Le pasas tú el código', s: () => ({ pedido: { ...ped({ num: '#1065', otra: OTRA, prop: 432, env: 399 }), e: undefined, dir: { c: '220 E Diamond Ave', ap: '', z: '18201' }, paso: 3, av: 0 } }), v: 'vivo' },
    { id: 'otra-alcohol', t: 'Con alcohol no se puede', d: 'Lo dice antes de pagar', ...pagar(() => ({ otra: OTRA, carro: [...uno(), P('cerveza')] })) },
    { id: 'otra-doordash', t: 'Si lo lleva DoorDash', d: 'Toca «Es para otra persona»', ...pagar(() => ({ neg: 'lucho', carro: [{ p: neg('lucho').menu[0], q: 1, u: neg('lucho').menu[0].p, ex: [], nota: '' }] })) },
    { id: 'otra-borrado', t: 'Un mes después', d: 'Sus datos ya no están', ...uso(() => ({ num: '#0987', otra: { n: '' }, viejo: 1, ya: 1, f: '18 de noviembre' })) }] },
  { t: 'Envío según la distancia', i: 'moto', l: [
    { id: 'envio-cerca', t: 'Cerca', d: 'El envío más barato', ...pagar({}) },
    { id: 'envio-precios', t: 'Cuánto cuesta a cada distancia', d: 'Se abre tocando el envío', ...pagar({ dir: 1 }), h: ['tramosh'] },
    { id: 'envio-minimo', t: 'Más lejos, con otro mínimo', d: 'Dice cuánto falta', ...pagar({ dir: 2 }) },
    { id: 'envio-fuera', t: 'Hasta ahí no llegan', d: 'Ofrece recoger', ...pagar({ dir: 3 }) },
    { id: 'envio-direcciones', t: 'Tus direcciones, cada una con su envío', d: '', ...pagar({}), h: ['direc'] },
    { id: 'envio-cambio', t: 'El precio cambió mientras pagabas', d: 'Toca «Hacer pedido»', ...pagar({ dir: 1, subio: 1 }) }] },
  { t: 'Apple Pay, Google Pay y Cash App', i: 'tel', l: [
    { id: 'cartera-escoger', t: 'Escoger, en iPhone', d: 'Solo sale lo que tu teléfono tiene', ...pagar({}), h: ['tarjetas'] },
    { id: 'cartera-android', t: 'Escoger, en Android', d: '', ...pagar({ tel: 'android' }), h: ['tarjetas'] },
    { id: 'cartera-apple', t: 'Pagar con Apple Pay', d: 'Prueba también a cerrarlo', ...pagar({ cartera: 'apple' }) },
    { id: 'cartera-cash', t: 'Pagar con Cash App', d: 'Se aprueba en Cash App', ...pagar({ cartera: 'cash' }) },
    { id: 'cartera-otro-dia', t: 'Cash App con un pedido para otro día', d: 'Toca «Pagar con Cash App»', ...pagar({ cartera: 'cash', cuando: 'Sábado 2, 1 a 2 PM' }) }] },
  { t: 'Volver a pedir', i: 'bolsa', l: [
    { id: 'repetir-lista', t: 'Desde Pedidos, sin cambios', d: 'Un toque y estás en pagar', s: r('#1030', () => [P('picapollo', { q: 2 })]), v: 'cu', p: 'pedidos' },
    { id: 'repetir-cambios', t: 'Con cambios', d: 'Precio, opciones, agotado', s: r('#1029', () => [P('bandera', { u: 1400, ex: ['Pollo guisado', 'Aguacate'] }), P('mofongo', { u: 1100 }), P('tostones', { q: 4 }), P('sancocho'), P('flan'), suelto('pernil', 'Pernil', 'v-cerdo', 1500)], () => ({ l: [P('bandera', { ex: ['Pollo guisado'] }), P('mofongo'), P('tostones', { q: 2 })], cam: [{ q: 'opcion', n: 'La bandera', f: 'bandera', op: 'Aguacate' }, { q: 'precio', n: 'Mofongo', f: 'mofongo', antes: 1100, ahora: 1200 }, { q: 'quedan', n: 'Tostones', f: 'tostones', antes: 4, ahora: 2 }, { q: 'elige', n: 'Sancocho', f: 'sancocho' }, { q: 'hoy_no', n: 'Flan de leche', f: 'flan' }, { q: 'no_esta', n: 'Pernil', f: 'v-cerdo' }] })), v: 'cu', p: 'pedidos', re: '#1029' },
    { id: 'repetir-nada', t: 'Hoy no queda nada de ese pedido', d: '', s: r('#1028', () => [P('flan', { q: 2 })], () => ({ l: [], cam: [{ q: 'hoy_no', n: 'Flan de leche', f: 'flan' }] })), v: 'cu', p: 'pedidos', re: '#1028' },
    { id: 'repetir-cerrado', t: 'El negocio está cerrado', d: '', s: r('#1027', () => [P('chivo')], () => ({ l: [P('chivo')], cam: [], cer: 1 })), v: 'cu', p: 'pedidos', re: '#1027' }] },
  { t: 'La hora, con la cocina llena', i: 'hora', l: [
    { id: 'hora-llenas', t: 'Unas horas llenas', d: 'Lo antes posible también se corre', ...pagar({ coc: 'corre' }), h: ['cuando'] },
    { id: 'hora-pagar', t: 'Pagar con la cocina llena', d: 'Dice cuándo sale de verdad', ...pagar({ coc: 'corre' }) },
    { id: 'hora-hoy-no', t: 'Hoy ya no queda sitio', d: 'Se puede para otro día', ...pagar({ coc: 'nada' }), h: ['cuando'] },
    { id: 'hora-se-lleno', t: 'Se llenó mientras pagabas', d: 'Toca «Hacer pedido»', ...pagar({ cuando: 'Hoy, 7:00 PM', seLleno: 1 }) }] },
  { t: 'Recibo', i: 'reci', l: [
    { id: 'recibo', t: 'Combo, libras y propina', d: 'Con la propina que dejaste después', s: () => ({ hist: [{ ...ped({ num: '#1066', modo: 'recoger', sub: 5100, prop: 765, tar: 'Apple Pay, Visa 4242', pd: { c: 500, tar: 'Visa 4242' } }), c: [COMBO(), libra()] }] }), v: 'ped', num: '#1066', h: ['recibo'] },
    { id: 'recibo-pagar', t: 'El combo y las libras al pagar', d: '', ...pagar(() => ({ modo: 'recoger', carro: [COMBO(), libra()] })) },
    { id: 'recibo-chico', t: 'Pedido pequeño', d: 'Menos de $12 con tarjeta', ...pagar(() => ({ modo: 'recoger', carro: [P('tostones')] })) }] }
];
