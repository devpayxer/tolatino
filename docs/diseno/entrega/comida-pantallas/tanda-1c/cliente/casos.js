/* Cada caso deja el dibujo listo para mirar una pantalla. Datos inventados. */
import { neg } from './app.jsx';
const pl = (id, o = {}) => { const p = neg('sabor').menu.find((x) => x.id === id); return { p, q: 1, u: p.p, ex: [], nota: '', ...o }; };
const k = (sub, env, prop, tj, cup) => { const serv = tj ? Math.max(99, Math.min(499, Math.round(sub * 0.08))) : 0, chico = tj && sub < 1200 ? 200 : 0, imp = Math.round((sub - cup) * 0.06); return { sub, env, serv, chico, imp, prop, cup, total: sub - cup + env + serv + chico + imp + prop }; };
const comida = () => [pl('bandera', { q: 2, u: 1200, ex: ['Pollo guisado'] }), pl('tostones')];
const combo = () => [{ ...pl('picapollo'), p: { ...neg('sabor').menu.find((x) => x.id === 'picapollo'), id: 'combo', n: 'Combo familiar' }, u: 3000, pa: [['Pollo', 'Pica pollo entero', 0], ['Arroz', 'Moro de guandules', 200], ['Acompañante', 'Tostones', 0], ['Acompañante', 'Maduros', 0]] }];
const ped = (o = {}) => { const c = o.c || comida(), sub = c.reduce((x, y) => x + y.u * y.q, 0), ca = o.modo !== 'recoger', ef = o.pago === 'efec'; return { neg: 'sabor', c, modo: 'casa', num: '#1056', pago: 'tarj', tar: 'Visa 4242', cuando: '', puerta: true, dir: { c: '701 N Wyoming St', ap: 'Apt 2', z: '18201', n: '' }, paso: 4, av: 0.5, fijo: 1, vio: 1, ...o, k: k(sub, ca ? 199 : 0, ca && !ef ? 360 : 0, !ef, o.cupon || 0) }; };
const Y = (id, t, d, ini, o, h) => ({ id, t, d, v: 'ayudap', num: '#1056', ini: ini || {}, s: () => ({ pedido: ped(o) }), ...(h ? { h } : {}) });
const R = (id, t, d, y, o) => ({ id, t, d, v: 'ayudap', num: '#1056', s: () => ({ pedido: ped(o), ayudas: { '#1056': { r: 'Dañado o derramado', q: ['1 La bandera'], w: 'Que me devuelvan el dinero', d: { sub: 1200, cup: 0, imp: 72, total: 1272 }, ...y } } }) });
const V = (id, t, d, o, h) => ({ id, t, d, v: 'vivo', s: () => ({ pedido: ped({ paso: 1, ...o }) }), ...(h ? { h } : {}) });
const pan = (sitio, id, t, d) => ({ id: (sitio === 'admin' ? 'a-' : 'n-') + id, t, d, v: 'panel', pan: id, sitio, s: () => ({}) });
const M1 = { i: 0, n: 1, q: 'Dañado o derramado', d: '', t: '', fo: true }, M2 = { i: 1, n: 1, q: 'No llegó', d: '', t: '', fo: false };
export const CASOS = () => [
  { p: 'Pedir ayuda', t: 'Qué pasó', i: 'ayu', l: [
    Y('ayuda', 'Entrar a la ayuda', 'Con el pedido puesto'),
    Y('ayuda-recoger', 'Lo recogiste', 'Primero, el mostrador', {}, { modo: 'recoger' }),
    Y('platos', 'Escoger el plato', '', { p: 'platos' }),
    Y('platos-dos', 'Dos cosas en un pedido', 'Cuántos y qué le pasó a cada uno', { p: 'platos', M: [M1, M2] }),
    Y('plato', 'Qué le pasó', 'Con la foto que hace falta', { p: 'platos', abre: 0, pre: { n: 1, q: 'Dañado o derramado' } }),
    Y('plato-combo', 'Falta una parte del combo', 'Escoge cuál pieza', { p: 'platos', abre: 0, pre: { n: 1, q: 'Le falta algo' } }, { c: combo() }),
    Y('foto', 'La foto', '', { p: 'platos', foto: 1 }),
    Y('foto-error', 'La foto no subió', 'Error', { p: 'platos', foto: 'mal' })] },
  { t: 'Revisar y enviar', i: 'reci', l: [
    Y('revisar', 'Se devuelve al momento', 'El monto antes de enviar', { p: 'rev', M: [M1], w: 'dev' }),
    Y('revisar-cupon', 'Con cupón', 'El cupón baja lo que vuelve', { p: 'rev', M: [M1], w: 'dev' }, { cupon: 500 }),
    Y('revisar-mucho', 'Lo contesta el negocio', 'Varios platos', { p: 'rev', M: [{ ...M1, n: 2 }, M2], w: 'dev' }),
    Y('revisar-parte', 'Falta una parte', 'El negocio decide cuánto', { p: 'rev', M: [{ i: 0, n: 1, q: 'Le falta algo', d: 'La ensalada', t: '', fo: false }], w: 'dev' }),
    Y('revisar-efectivo', 'Pagaste en efectivo', '', { p: 'rev', M: [M1], w: 'dev' }, { pago: 'efec' }),
    Y('revisar-error', 'No se pudo enviar', 'Error. Toca «Enviar»', { p: 'rev', M: [M1], w: 'dev', red: 1, err: 'No se pudo enviar. Revisa tu conexión y prueba otra vez.' })] },
  { t: 'La entrega y lo demás', i: 'moto', l: [
    Y('entrega', 'Algo con la entrega', '', { p: 'entrega' }),
    Y('no-llego', 'No me llegó', 'Con la foto de la puerta', { p: 'mot', r: 'No me llegó', w: 'dev' }),
    Y('no-listo', 'No estaba listo', '', { p: 'mot', r: 'No estaba listo', w: 'dev' }, { modo: 'recoger' }),
    Y('pago', 'Problema con el pago', "Lo revisa To'Latino", { p: 'mot', r: 'Problema con el pago' }),
    Y('salud', 'Alergia, malestar o algo en la comida', 'Va a una persona', { p: 'salud' }),
    Y('vencida', 'Pasaron más de 7 días', 'No se puede', {}, { viejo: 1 })] },
  { t: 'Cómo quedó', i: 'ok', l: [
    R('devuelto', 'Te lo devolvimos', 'Cuánto, a dónde y cuándo', { e: 'ya' }),
    { id: 'recibo', t: 'Tu recibo', d: 'El plato en $0', v: 'ayudap', num: '#1056', h: ['recibo'], s: () => ({ pedido: ped({ dv: { i: 0, n: 1, d: { total: 1272 } } }), ayudas: { '#1056': { e: 'ya', r: '', d: { sub: 1200, cup: 0, imp: 72, total: 1272 } } } }) },
    R('enviada', 'Solicitud enviada', 'Espera al negocio', { e: 'env' }),
    R('acepto', 'El negocio dijo que sí', '', { e: 'acep' }),
    R('reponen', 'Te lo mandan otra vez', '', { e: 'repo', w: 'Que lo repongan' }),
    R('dijo-no', 'El negocio dijo que no', 'Con su motivo', { e: 'no', r: 'No llegó' }),
    R('revisando', "Lo revisa To'Latino", '', { e: 'rev', rev: 1 }),
    R('revision-si', "To'Latino te da la razón", '', { e: 'si2' }),
    R('revision-no', "To'Latino dice que no", 'Con su motivo', { e: 'no2' }),
    R('salud-enviada', 'Ya lo tiene una persona', '', { e: 'sal', r: 'Una alergia', q: [], w: '', t: 'El arroz tenía maní' })] },
  { p: 'Antes de cancelar', t: 'Pasarlo a recoger', i: 'tienda', l: [
    V('pasar', '¿Y si lo recoges tú?', 'Sin repartidor todavía', {}, ['cancelar']),
    V('pasar-antes', 'Antes de que acepten', 'Todavía no se cobró', { paso: 0 }, ['cancelar']),
    V('pasado', 'Ya es para recoger', '', { modo: 'recoger', paso_: 559, ubic: 'luego' }),
    V('pasar-tarde', 'Alguien lo tomó justo antes', 'Error. Toca «Pasarlo a recoger»', { justo: 1 }, ['cancelar']),
    V('pasar-no', 'El negocio no da para recoger', 'Se cancela como hoy', { soloE: 1, paso: 0 }, ['cancelar'])] },
  { p: 'Lo que ve el negocio', t: 'Alguien pide ayuda', i: 'tienda', l: [
    pan('negocio', 'lista', 'En la lista de pedidos', ''), pan('negocio', 'pide', 'Contestar', 'Reponer, devolver o explicar'), pan('negocio', 'pide-no', 'Decir que no', 'Con el motivo'), pan('negocio', 'pide-dev', 'Lo devolviste', '')] },
  { t: 'Se devolvió al momento', i: 'reci', l: [
    pan('negocio', 'inst', 'Qué pasó y cuánto te costó', 'Con la foto'), pan('negocio', 'inst-recl', 'No estoy de acuerdo', 'Con tu motivo'), pan('negocio', 'inst-rev', "To'Latino lo revisa", ''), pan('negocio', 'inst-si', 'Tenías razón', "La pone To'Latino"), pan('negocio', 'inst-no', 'Se queda como está', 'Con el motivo'), pan('negocio', 'inst-venc', 'Pasó el plazo', ''), pan('negocio', 'cierre', 'En tu cierre del día', ''), pan('negocio', 'cierre-vacio', 'Un día sin ventas', 'Vacío')] },
  { t: 'Cambió a recoger', i: 'bolsa', l: [pan('negocio', 'cambio', 'El aviso en el pedido', '')] },
  { p: 'El Super Admin', t: 'Devoluciones al instante', i: 'escu', l: [
    pan('admin', 'recl', 'Reclamos de negocios', ''), pan('admin', 'recl-vacio', 'Sin reclamos', 'Vacío'), pan('admin', 'caso', 'Decidir un reclamo', 'Con la foto y el historial'), pan('admin', 'persona', 'Quien pide mucho', ''), pan('admin', 'config', 'Tope, límite y encendido', ''), pan('admin', 'config-mal', 'Un tope que no vale', 'Error')] }
];
