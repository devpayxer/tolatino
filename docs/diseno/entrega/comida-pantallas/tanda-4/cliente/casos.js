/* Cada caso deja el dibujo listo para mirar una pantalla. Datos inventados. */
import { EV } from './datos-ev.js';
const d = (k, o = {}, x = {}) => ({ v: 'epd', get num() { return EV[k]().num; }, tras: [{ v: 'cu', p: 'pedidos' }], s: () => ({ epl: [{ ...EV[k](), ...o }], ...x }) });
const pg = (k, o = {}, x = {}, r = {}) => ({ v: 'evpag', get num() { return EV[k]().num; }, r, get tras() { return [{ v: 'epd', num: EV[k]().num }]; }, s: () => ({ epl: [{ ...EV[k](), e: 'prop', ...o }], ...x }) });
const PAG = { tarde: 1, pagado: 1 }, ch = (e, v = []) => ({ v: 'evsem', tras: [{ v: 'cu', p: 'pedidos' }], s: () => ({ chs: { e, v } }) }), V2 = [['2027-01-02', 0], ['2027-01-09', 0]];
export const CASOS = () => [
  { t: 'Por dónde se entra', i: 'lupa', l: [
    { id: 'entrar', t: 'Para un evento', d: 'Qué buscas y para cuántos', v: 'evs', s: () => ({}) },
    { id: 'entrar-vacio', t: 'Nadie atiende ese tamaño', d: '', v: 'evs', r: { cl: 'barra', tam: 0 }, s: () => ({}) },
    { id: 'entrar-negocio', t: 'En la página del negocio', d: 'Baja hasta «Para tu evento»', v: 'neg', r: { id: 'sabor' }, s: () => ({}) },
    { id: 'entrar-mios', t: 'Tus eventos, en Pedidos', d: '', v: 'cu', p: 'pedidos', s: () => ({ epl: [{ ...EV.sabor(), e: 'prop' }, { ...EV.yuli() }], chs: { e: 'act', v: V2 } }) }] },
  { t: 'La lista de precios', i: 'menu', l: [
    { id: 'lista', t: 'Catering', d: 'Precio, para cuántos alcanza y cuántas bandejas', v: 'evl', r: { id: 'sabor', per: 40, sel: ['guis', 'moro'] }, s: () => ({}) },
    { id: 'lista-chef', t: 'Chef', d: 'Un día o cada semana', v: 'evl', r: { id: 'yuli', per: 8 }, s: () => ({}) },
    { id: 'lista-barra', t: 'Barra sin alcohol', d: '', v: 'evl', r: { id: 'jugos', per: 60 }, s: () => ({}) },
    { id: 'lista-camion', t: 'Camión de comida', d: '', v: 'evl', r: { id: 'chimi', per: 60 }, s: () => ({}) },
    { id: 'lista-vacia', t: 'Sin precios todavía', d: 'Igual se pide la propuesta', v: 'evl', r: { id: 'paisa' }, s: () => ({}) }] },
  { t: 'Pedir la propuesta', i: 'lista', l: [
    { id: 'pedir', t: 'En blanco', d: 'Toca «Pedir propuesta» para ver lo que falta', v: 'evpide', r: { id: 'sabor' }, s: () => ({}) },
    { id: 'pedir-lleno', t: 'Lista para mandar', d: '', v: 'evpide', get r() { return { id: 'sabor', o: { ...EV.sabor(), num: 0 } }; }, s: () => ({}) },
    { id: 'pedir-fecha', t: 'Días no disponibles', d: 'Tachados, sin decir por qué', v: 'evpide', get r() { return { id: 'sabor', o: { ...EV.sabor(), num: 0, f: '2027-01-08' } }; }, s: () => ({}) },
    { id: 'pedir-se-lleno', t: 'El día se llenó mientras escribías', d: 'Otra fecha, u otros ese día', v: 'evpide', get r() { return { id: 'sabor', ll: '2027-01-23', o: { ...EV.sabor(), num: 0 } }; }, s: () => ({}) },
    { id: 'pedir-semana', t: 'Un chef cada semana', d: '', v: 'evpide', get r() { return { id: 'yuli', o: { ...EV.sem(), num: 0 } }; }, s: () => ({}) },
    { id: 'pedir-lejos', t: 'El lugar queda lejos', d: 'Jugos Tropical va hasta 5 millas', v: 'evpide', get r() { return { id: 'jugos', o: { ...EV.jugos(), num: 0 } }; }, s: () => ({ dir: 3 }) },
    { id: 'pedir-tope', t: 'Ya tienes 3 abiertas', d: '', v: 'evpide', get r() { return { id: 'sabor', o: { ...EV.sabor(), num: 0 }, tope: 1, mal: 'to' }; }, s: () => ({}) }] },
  { t: 'Tu solicitud', i: 'hora', l: [
    { id: 'espera', t: 'Esperando', d: 'La cambias o la retiras gratis', ...d('sabor') },
    { id: 'espera-no', t: 'No pueden hacerlo', d: 'Otros que sí, con tus datos puestos', ...d('sabor', { e: 'no' }) },
    { id: 'espera-nadie', t: 'No respondieron', d: '', ...d('sabor', { e: 'nadie' }) }] },
  { t: 'La propuesta', i: 'reci', l: [
    { id: 'propuesta', t: 'Llegó la propuesta', d: 'La que más dinero enseña', ...d('sabor', { e: 'prop' }) },
    { id: 'propuesta-corta', t: 'Las bandejas no alcanzan', d: 'Avisa; no bloquea', get s() { return () => ({ epl: [{ ...EV.sabor(), e: 'prop', lin: EV.sabor().lin.slice(0, 1).map((x) => ({ ...x, q: 3 })) }] }); }, v: 'epd', num: 'EP-118', tras: [{ v: 'cu', p: 'pedidos' }] },
    { id: 'propuesta-fecha', t: 'Proponen otra fecha', d: '', ...d('sabor', { e: 'alt', f: '2027-01-24', f0: '2027-01-23' }) },
    { id: 'propuesta-hoy', t: 'Falta poco: se paga todo', d: 'Camión, para el jueves', ...d('chimi') },
    { id: 'propuesta-barra', t: 'Barra sin alcohol', d: '', ...d('jugos') },
    { id: 'propuesta-semana', t: 'Chef cada semana', d: 'Sin depósito', ...d('sem') },
    { id: 'propuesta-cambio', t: 'Pedir un cambio', d: '', ...d('sabor', { e: 'prop' }), h: ['evcam'], hd: { num: 'EP-118' } },
    { id: 'propuesta-vencio', t: 'La propuesta venció', d: '', ...d('sabor', { e: 'venc' }) },
    { id: 'propuesta-retirada', t: 'El negocio la retiró', d: 'Ya no puede ese día', ...d('sabor', { e: 'reti' }) }] },
  { t: 'Apartar la fecha', i: 'tarj', l: [
    { id: 'pagar', t: 'El depósito', d: 'Con tu permiso para cobrar el resto', ...pg('sabor') },
    { id: 'pagar-todo', t: 'Todo, porque falta poco', d: '', ...pg('chimi') },
    { id: 'pagar-semana', t: 'Chef cada semana', d: 'Hoy no se cobra nada', ...pg('sem') },
    { id: 'pagar-nueva', t: 'Llegó otra propuesta mientras pagabas', d: 'Toca «Pagar»', ...pg('sabor', {}, {}, { caso: 'nueva' }) },
    { id: 'pagar-retirada', t: 'La retiraron mientras pagabas', d: 'Toca «Pagar»', ...pg('sabor', {}, {}, { caso: 'reti' }) },
    { id: 'pagar-banco', t: 'La tarjeta no pasa', d: 'Marca el permiso y toca «Pagar»', ...pg('sabor', {}, { tars: [{ m: 'Visa', n: '0002', v: '05/27' }, { m: 'Visa', n: '4242', v: '08/28' }] }) }] },
  { t: 'Tu evento', i: 'cal', l: [
    { id: 'evento', t: 'Confirmado', d: 'Lo pagado, lo que falta y cuándo se cobra', ...d('sabor', { e: 'conf' }) },
    { id: 'evento-quien', t: 'Con quién va a tu casa', d: 'Nombre y foto', ...d('yuli') },
    { id: 'evento-pagado', t: 'Todo pagado', d: 'Ya no se cambia; sí se cancela', ...d('sabor', { e: 'pag', pagado: 1 }) },
    { id: 'evento-manana', t: 'Es mañana', d: '', ...d('yuli', { e: 'man', ...PAG }) },
    { id: 'evento-camino', t: 'Van en camino', d: '', ...d('yuli', { e: 'cam', ...PAG }) },
    { id: 'evento-seguro', t: 'No me siento seguro', d: '', ...d('yuli', { e: 'cam', ...PAG }), h: ['evseg'], get hd() { return { o: EV.yuli() }; } }] },
  { t: 'El resto no pasó', i: 'ale', l: [
    { id: 'resto-no', t: 'Tu tarjeta no pasó', d: '24 horas para pagar con otra', ...d('sabor', { e: 'fall', tarde: 1 }) },
    { id: 'resto-cancelado', t: 'Nadie lo pagó', d: 'El evento se cancela', ...d('sabor', { e: 'cpag', tarde: 1 }) }] },
  { t: 'Cambiar algo', i: 'gente', l: [
    { id: 'cambio-pedir', t: 'Más personas u otra fecha', d: '', ...d('sabor', { e: 'conf' }), h: ['evcam'], hd: { num: 'EP-118' } },
    { id: 'cambio-se-lleno', t: 'La fecha nueva ya se llenó', d: 'Tu evento sigue igual', ...d('sabor', { e: 'conf' }), h: ['evcam'], hd: { num: 'EP-118', ll: '2027-01-24', t: 'Mejor el domingo' } },
    { id: 'cambio-espera', t: 'Esperando que contesten', d: '', ...d('sabor', { e: 'cped', cam: { per: 55 } }) },
    { id: 'cambio', t: 'Antes y después', d: 'Lo aceptas o lo dejas como estaba', ...d('sabor', { e: 'cpro', cam: { per: 55 } }) }] },
  { t: 'Cancelar', i: 'x', l: [
    { id: 'cancelar', t: 'A tiempo', d: 'Vuelve todo', ...d('sabor', { e: 'conf' }), h: ['evcan'], hd: { num: 'EP-118' } },
    { id: 'cancelar-tarde', t: 'Después del plazo', d: 'Pierdes el depósito', ...d('sabor', { e: 'pag', ...PAG }), h: ['evcan'], hd: { num: 'EP-118' } },
    { id: 'cancelar-hecho', t: 'Ya cancelado, tarde', d: '', ...d('sabor', { e: 'ctar', ...PAG }) },
    { id: 'cancelar-negocio', t: 'Canceló el negocio', d: 'Vuelve todo y te enseña otros', ...d('sabor', { e: 'cneg' }) }] },
  { t: 'Cuando termina', i: 'estr', l: [
    { id: 'termino', t: 'Propina y reseña', d: 'Hasta 7 días después', ...d('yuli', { e: 'hech', ...PAG }) }] },
  { t: 'Chef cada semana', i: 'hora', l: [
    { id: 'chef', t: 'Tu plan', d: 'Próximas visitas y cuándo se cobran', ...ch('act', V2) },
    { id: 'chef-pagada', t: 'Con una visita ya pagada', d: 'Cancelarla cuesta una parte', ...ch('act', [['2027-01-02', 1], ['2027-01-09', 0]]) },
    { id: 'chef-hoy', t: 'El día de la visita', d: 'Quién va, y la ayuda', ...ch('hoy', [['2027-01-02', 1], ['2027-01-09', 0]]) },
    { id: 'chef-pausa', t: 'En pausa', d: '', ...ch('paus') },
    { id: 'chef-tarjeta', t: 'La tarjeta no pasó dos veces', d: '', ...ch('tarj') },
    { id: 'chef-precio', t: 'Cambió el precio', d: 'No sigue sin tu permiso', ...ch('prec') },
    { id: 'chef-fin', t: 'Terminado', d: '', ...ch('term') }] }
];
