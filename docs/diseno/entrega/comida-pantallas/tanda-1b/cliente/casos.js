/* Cada caso deja el dibujo listo para mirar una pantalla. Datos inventados. «fijo»: no avanza solo. */
import { neg } from './app.jsx';
const P = (id, o = {}) => { const p = neg('sabor').menu.find((x) => x.id === id) || neg('lucho').menu.find((x) => x.id === id); return { p, q: 1, u: p.p, ex: [], nota: '', ...o }; };
const k = (sub, env, prop, tj = 1) => { const serv = tj ? Math.max(99, Math.min(499, Math.round(sub * 0.08))) : 0, chico = tj && sub < 1200 ? 200 : 0, imp = Math.round(sub * 0.06); return { sub, env, serv, chico, imp, prop, cup: 0, total: sub + env + serv + chico + imp + prop }; };
const comida = () => [P('bandera', { q: 2, u: 1200, ex: ['Pollo guisado'] }), P('tostones')];
const ped = (o = {}) => { const c = o.c || comida(), sub = c.reduce((x, y) => x + y.u * y.q, 0); return { neg: 'sabor', c, modo: 'casa', num: '#1056', pago: 'tarj', tar: 'Visa 4242', cuando: '', puerta: false, dir: { c: '701 N Wyoming St', ap: 'Apt 2', z: '18201', n: 'El timbre no sirve. Toca la puerta.' }, paso: 2, av: 0.25, fijo: 1, vio: 1, ...o, k: k(sub, o.modo === 'recoger' ? 0 : 199, o.pago === 'efec' ? 0 : o.prop ?? 360, o.pago === 'efec' ? 0 : 1) }; };
const c = (id, t, d, o, h) => ({ id, t, d, v: 'vivo', s: () => ({ pedido: ped(typeof o === 'function' ? o() : o) }), ...(h ? { h } : {}) });
const rec = (o) => ({ modo: 'recoger', paso: 3, prop: 0, ...o }), dd = (o) => () => ({ neg: 'lucho', dd: 1, c: [{ p: neg('lucho').menu[0], q: 2, u: neg('lucho').menu[0].p, ex: [], nota: '' }], ...o });
const pan = (id, t, d) => ({ id: 'n-' + id, t, d, v: 'panel', pan: id, s: () => ({}) });
export const CASOS = () => [
  { p: 'Te lo llevan', t: 'De principio a fin', i: 'moto', l: [
    c('recorrido', 'El recorrido entero', 'Avanza solo, sin tocar nada', { paso: 0, av: 0, fijo: 0, vio: 0, puerta: true }),
    c('esperando', 'Esperando que acepten', '', { paso: 0, av: 0.4 }),
    c('cocina', 'En la cocina', '', { paso: 1, av: 0.5 }),
    c('asignado', 'Ya hay quien lo lleve', 'Todavía en la cocina', { paso: 1, av: 0.8, rep: 1 }),
    c('camino', 'En camino, a tiempo', 'Sube y baja la hoja', { av: 0.25 }),
    c('camino-mapa', 'El mapa entero', 'Con la hoja abajo', { av: 0.4, pos: 0 }),
    c('camino-cerca', 'Ya está cerca', 'El código se ve con la hoja abajo', { av: 0.8, pos: 0 }),
    c('camino-tarde', 'Va con retraso', '', { av: 0.3, tardeR: 1 }),
    c('llego', 'Llegó', '', { paso: 3, av: 0 }),
    c('entregado', 'Entregado, con la foto', '', { paso: 4, puerta: true })] },
  { t: 'Juan y tu dirección', i: 'yo', l: [
    c('apartamento', 'Falta el apartamento', 'Toca el letrero del mapa', { paso: 2, av: 0.1, sinAp: 1, dir: { c: '701 N Wyoming St', ap: '', z: '18201', n: '' } }),
    c('indicaciones', 'Cambiar las indicaciones', 'Mientras viene', { av: 0.3 }, ['indica']),
    c('propina-camino', 'Sumar propina mientras viene', 'Se cobra al entregar', { av: 0.3 }, ['sumap']),
    c('propina-sumada', 'Ya la sumaste', 'Se puede cambiar o quitar', { av: 0.5, sumo: { c: 200, tar: 'Visa 4242' } }),
    c('repartidor-nuevo', 'Repartidor nuevo', 'Sin estrellas inventadas', { av: 0.3, nuevo: 1 }),
    c('foto-bolsa', 'La foto de la bolsa', '', { av: 0.3 }, ['fotob'])] },
  { t: 'Calificar y dar propina', i: 'estr', l: [
    c('calificar', 'Al abrir el pedido entregado', 'Sale una vez', { paso: 4, puerta: true }, ['calr']),
    c('calificar-sumada', 'Si ya sumaste propina', '', { paso: 4, puerta: true, sumo: { c: 200, tar: 'Visa 4242' } }, ['calr']),
    { ...c('calificar-banco', 'El banco no deja la propina', 'Escoge un monto y envía', { paso: 4, puerta: true }, ['calr']), s: () => ({ pedido: ped({ paso: 4, puerta: true }), tars: [{ m: 'Visa', n: '0002', v: '05/27' }, { m: 'Visa', n: '4242', v: '08/28' }] }) },
    c('calificar-doordash', 'Si lo llevó DoorDash', 'Solo calificas al negocio', dd({ paso: 4 }), ['calr'])] },
  { t: 'Cuando algo cambia', i: 'ale', l: [
    c('otra-hora', 'El negocio propone otra hora', '', { paso: 1, av: 0.9, otraH: 1 }),
    c('alergia', 'Te contestan por tu alergia', '', { paso: 0, propone: 1, alergia: { c: ['Maní'] } }),
    c('alcohol', 'Lleva alcohol', '', () => ({ av: 0.3, alc: 1, c: [...comida(), P('cerveza')] })),
    c('efectivo', 'Se paga en efectivo', 'Sin propina en la app', { av: 0.3, pago: 'efec' }),
    c('para-otra', 'Es para otra persona', '', { paso: 3, av: 0, otra: { n: 'Marisol Peña', t: '5705550147', x: 'Feliz cumpleaños, mami' }, dir: { c: '220 E Diamond Ave', ap: '', z: '18201', n: '' } }),
    c('sin-senal', 'Juan se quedó sin señal', 'Sin inventar los minutos', { av: 0.55, sig: 1 }),
    c('sin-mapa', 'Sin ubicación en vivo', '', { av: 0.3, sinV: 1 }),
    c('sin-conexion', 'Tú sin conexión', 'Error', { av: 0.4, red: 1 }),
    { id: 'sin-pedido', t: 'No hay pedido', d: 'Vacío', v: 'vivo', s: () => ({ pedido: null }) }] },
  { t: 'Cuando falla', i: 'x', l: [
    c('fallo', 'El negocio lo cancela', 'Qué pasó, el dinero y cuándo', { paso: 1, cae: 'neg' }),
    c('fallo-sin', 'No contestaron', 'No se cobra', { paso: 0, cae: 'exp' }),
    c('fallo-tarde', 'Pasó media hora', 'Esperas o cancelas', { paso: 1, av: 0.9, demora: 1 })] },
  { t: 'Lo lleva DoorDash', i: 'bolsa', l: [
    c('doordash', 'En camino', 'El mapa es el de ellos', dd({ av: 0.3 })),
    c('doordash-no', 'No pudo entregarlo', '', dd({ paso: 2, ddf: 1 }))] },
  { p: 'Lo recoges', t: 'Antes de salir', i: 'tienda', l: [
    c('recoger-cocina', 'En la cocina', '', rec({ paso: 1, av: 0.5, ubic: 'luego' })),
    c('recoger-listo', 'Está listo', 'Avisar que vas es si quieres', rec({})),
    c('recoger-permiso', 'Pedir la ubicación', '', rec({}), ['permiso'])] },
  { t: 'Vas para allá', i: 'giro', l: [
    c('recoger-voy', 'Compartes mientras vas', 'En carro o a pie', rec({ ubic: 'va', avy: 0.2 })),
    c('recoger-web', 'Desde el navegador', 'Con la pantalla abierta', rec({ ubic: 'va', avy: 0.45, web: 1 })),
    c('recoger-para', 'Se cerró la pantalla', '', rec({ ubic: 'para' })),
    c('recoger-no', 'Sin permiso', 'Todo sigue con un botón', rec({ ubic: 'no' }))] },
  { t: 'Ya llegaste', i: 'bolsa', l: [
    c('recoger-llegue', 'Ya saben que estás aquí', '', rec({ ubic: 'fin', llegue: 1 })),
    c('recoger-temprano', 'Llegaste y no está listo', '', rec({ paso: 1, av: 0.7, llegue: 1, ubic: 'luego', donde: 'Carro gris, lugar 3' })),
    c('recoger-ensena', 'Enseñar al personal', 'Sin precios, teléfono ni alergias', rec({ llegue: 1, ubic: 'fin' }), ['ensena']),
    c('recoger-otra', 'Lo recoge otra persona', '', rec({ otra: { n: 'Marisol Peña', t: '', x: '' } })),
    c('recogido', 'Recogido', '', rec({ paso: 4 }))] },
  { p: 'Lo que ve el negocio', t: 'Quién viene a recoger', i: 'gente', l: [
    pan('lista', 'La lista de pedidos', 'Quien ya llegó va primero'), pan('viene', 'Rosa llega en unos 5 min', 'Ve los minutos, no dónde está'), pan('llego', 'Rosa ya llegó', 'Con lo que escribió'), pan('llego-antes', 'Llegó y todavía no está listo', ''), pan('sin-aviso', 'Nadie ha avisado', 'Como hoy')] },
  { t: 'Calificaciones e instrucciones', i: 'estr', l: [
    pan('calif', 'La calificación de Juan en el pedido', ''), pan('calif-equipo', 'Juan, en Equipo', 'Su promedio y sus entregas'), pan('calif-nuevo', 'Alguien nuevo, en Equipo', 'Sin promedio todavía'), pan('instr', 'Qué hace quien recoge', 'La línea que lee el cliente'), pan('instr-mal', 'Con un teléfono adentro', 'Error')] }
];
