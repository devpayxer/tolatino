/* Cada caso deja el dibujo listo para mirar una pantalla. Datos inventados. */
import { neg } from './app.jsx';
import { DIR0, TAR0, HIST } from './pago.jsx';
import { CUP0 } from './mas.jsx';
const pl = (id, o = {}, n = 'sabor') => { const p = neg(n).menu.find((x) => x.id === id); return { p, q: 1, u: p.p, ex: [], nota: '', ...o }; };
const k = (sub, env, prop, tj) => { const serv = tj ? Math.max(99, Math.min(499, Math.round(sub * 0.08))) : 0, chico = tj && sub < 1200 ? 200 : 0, imp = Math.round(sub * 0.06); return { sub, env, serv, chico, imp, prop, cup: 0, total: sub + env + serv + chico + imp + prop }; };
const comida = () => [pl('bandera', { q: 2, ex: ['Pollo guisado'] }), pl('tostones')];
const DIRS = () => [{ ...DIR0[0], lug: 'apto', cod: '#4410' }, { t: 'Vecina', c: '640 N Locust St', ap: '', z: '18201', mi: 0.6, n: '' }, ...DIR0.slice(1)];
const ped = (o = {}) => { const c = o.c || comida(), sub = c.reduce((x, y) => x + y.u * y.q, 0), ca = o.modo !== 'recoger'; return { neg: 'sabor', c, modo: 'casa', num: '#1056', pago: 'tarj', tar: 'Visa 4242', cuando: '', puerta: false, dir: DIRS()[0], paso: 1, av: 0.5, fijo: 1, vio: 1, k: k(sub, ca ? 199 : 0, ca ? Math.round(sub * 0.18) : 0, 1), ...o }; };
const PG = (id, t, d, s, h, hd, sc) => ({ id, t, d, sc, v: 'pagar', s: () => ({ neg: 'sabor', carro: comida(), dirs: DIRS(), sinJ: 1, ...(typeof s === 'function' ? s() : s) }), ...(h ? { h, hd } : {}) });
const V = (id, t, d, o, h, s, hd) => ({ id, t, d, v: 'vivo', s: () => ({ dirs: DIRS(), pedido: ped(typeof o === 'function' ? o() : o), ...(s ? s() : {}) }), ...(h ? { h, hd } : {}) });
const hist = () => [{ ...HIST().find((x) => x.num === '#1038') }, { ...HIST()[0], num: '#1031', e: 'listo', ya: 1, f: 'Martes 22, 6:10 PM' }, { ...HIST().find((x) => x.num === '#1038'), num: '#1012', neg: 'jugos', c: [pl('jugo', { q: 2, ex: ['Chinola'] }, 'jugos')], f: '9 de diciembre', ya: 1 }, { ...HIST().find((x) => x.num === '#1038'), num: '#1008', neg: 'bahia', c: [{ p: neg('bahia').menu[0], q: 1, u: neg('bahia').menu[0].p, ex: [], nota: '' }], f: '2 de diciembre', ya: 1 }];
const LI = (id, t, d, s) => ({ id, t, d, v: 'lista', cat: 'comida', s });
const R = (id, t, d, hd) => ({ id, t, d, v: 'yo', h: ['recup'], hd, s: () => ({ yo: '' }) });
const CH = (id, t, d, ini) => ({ id, t, d, v: 'chat', nid: 'sabor', q: 'Juan', ini, s: () => ({ pedido: ped({ paso: 2 }) }) });
const CO = (id, t, d, hd) => ({ id, t, d, v: 'pagar', h: ['demenu'], hd, s: () => ({ neg: 'sabor', carro: comida(), dirs: DIRS(), sinJ: 1 }) });
const T2 = () => [...TAR0, { m: 'Visa', n: '0002', v: '05/28' }];
export const CASOS = () => [
  { p: 'Antes de pedir', t: 'En la lista de Comida', i: 'bolsa', l: [
    LI('otra-vez', 'Pide otra vez', 'Y tus cupones, a la vista', () => ({ hist: hist() })),
    LI('otra-vez-nada', 'Todavía no has pedido', 'No sale nada de más', () => ({ hist: [], cups: [] }))] },
  { t: 'Mis cupones', i: 'cup', l: [
    { id: 'cupones', t: 'Todos mis cupones', d: 'Para pedir aquí y para el local', v: 'cu', p: 'cupones', s: () => ({}) },
    { id: 'cupones-vacio', t: 'Sin cupones', d: 'Vacío', v: 'cu', p: 'cupones', s: () => ({ cups: [], locN: 1 }) },
    PG('cupon', 'Usar uno al pagar', 'El que no sirve dice por qué', {}, ['cupon']),
    PG('cupon-seguir', 'Uno para seguidores', '', () => ({ cups: [{ ...CUP0[0], sig: 1 }] }), ['cupon']),
    PG('cupon-puesto', 'Ya aplicado', '', { cupon: 'BARRIO5' }, 0, 0, '#q-pago'),
    PG('cupon-falta', 'Quitaste un plato y ya no llega', 'Error', () => ({ cupon: 'BARRIO5', carro: [pl('bandera')] }), 0, 0, '#q-pago')] },
  { t: 'Un combo o algo por libra', i: 'menu', l: [
    CO('combo', 'Escoger un combo', 'Un precio y sus partes', { id: 'combo' }),
    CO('combo-listo', 'Combo escogido', 'Con lo que suma', { id: 'combo', e: [[0], [1], [0, 1], []] }),
    CO('combo-falta', 'Falta una parte', 'Error', { id: 'combo', e: [[0], [1], [0], []], ve: 1 }),
    CO('libra', 'Por libra', 'Cuántas libras y cuánto es', { id: 'chivolb', lb: 1.5 }),
    { ...PG('combo-pedido', 'Los dos en tu pedido', '', () => ({ carro: [{ p: neg('sabor').menu.find((x) => x.id === 'combo'), q: 1, u: 3000, ex: ['Pica pollo entero', 'Moro de guandules', 'Tostones', 'Maduros'], pa: [['Pollo', 'Pica pollo entero', 0], ['Arroz', 'Moro de guandules', 200], ['Acompañante', 'Tostones', 0], ['Acompañante', 'Maduros', 0]], nota: '' }, { p: neg('sabor').menu.find((x) => x.id === 'chivolb'), q: 1, u: 2400, lb: 1.5, ex: [], nota: '' }] }), 0, 0, '.ren') }] },
  { p: 'Al pagar', t: 'Tu pedido', i: 'bolsa', l: [
    PG('juntos', 'Se piden juntos', '', { sinJ: 0 }, 0, 0, '.mdj'),
    PG('acaba', 'Si algo se acaba', 'Lo escoges antes', {}, ['acaba']),
    PG('acaba-msj', 'Si pediste que no te llamen', 'Sale sin «Llámame»', { cont: 'msj' }, ['acaba'])] },
  { t: 'Tu dirección', i: 'pin', l: [
    PG('lugar', 'Apartamento y código del portón', '', {}, ['dire'], { i: 0 }),
    PG('lugar-falta', 'Falta el apartamento', 'Error, al guardar', () => ({ dirs: [{ ...DIRS()[0], ap: '', cod: '' }] }), ['dire'], { i: 0, ve: 1 }),
    PG('pagar-falta', 'Falta el apartamento al pagar', 'Error', () => ({ dirs: [{ ...DIRS()[0], ap: '', cod: '' }] }))] },
  { t: 'Cómo contactarme', i: 'msj', l: [
    { id: 'contacto', t: 'Por llamada o mensaje', d: 'En tu perfil', v: 'cu', p: 'perfil', h: ['contacto'], s: () => ({}) },
    { id: 'contacto-msj', t: 'Solo por mensaje, no oigo', d: '', v: 'cu', p: 'perfil', h: ['contacto'], s: () => ({ cont: 'msj', oye: 1 }) },
    PG('contacto-pagar', 'Se ve al pagar', '', { cont: 'msj', oye: 1 })] },
  { t: 'Al enviar', i: 'hora', l: [PG('enviando', 'Diez segundos para volver', 'Solo «Volver» lo para', {}, ['enviando'])] },
  { p: 'Con el pedido enviado', t: 'Cambiar la dirección', i: 'pin', l: [
    V('indica', 'Código e indicaciones', 'Con el pedido enviado', {}, ['indica']),
    V('dir', 'Escoger otra dirección', 'Hasta que salga', {}, ['cambiad']),
    V('dir-lista', 'Ya va a la nueva', '', () => ({ dir: DIRS()[1], mud: { d: '640 N Locust St', x: 0, ya: 1 } })),
    V('dir-menos', 'La nueva queda más cerca', 'Te devuelven la diferencia', () => ({ dir: DIRS()[0], mud: { d: '701 N Wyoming St, Apt 2', x: 200, ya: 1 } })),
    V('dir-tarde', 'Ya va en camino', 'No se puede: le escribes', { paso: 2 }, ['cambiad'])] },
  { t: 'Cambiar la tarjeta', i: 'tarj', l: [
    V('tarjeta', 'Antes de que acepten', '', { paso: 0, pos: 2 }, ['tarped']),
    V('tarjeta-no', 'Tu banco no acepta la nueva', 'Error. El pedido sigue igual', { paso: 0, pos: 2 }, ['tarped'], () => ({ tars: T2() }), { mal: 1 }),
    V('tarjeta-falta', 'Aceptaron, pero tu banco no dejó cobrar', 'Error, con 10 minutos', { paso: 0, sinPago: 1 })] },
  { t: 'Se acabó algo', i: 'giro', l: [
    V('falto', 'Te proponen un cambio', 'Cuesta lo mismo', { falto: { i: 1, nu: 'maduros', e: 'pide' }, pos: 2 }),
    V('falto-menos', 'Cuesta menos', 'Te devuelven la diferencia', () => ({ c: [pl('bandera', { q: 2 }), pl('morir')], falto: { i: 1, nu: 'limonada', e: 'pide' }, pos: 2 })),
    V('falto-mas', 'Cuesta más', 'Pagas lo mismo', { falto: { i: 1, nu: 'moro', e: 'pide' }, pos: 2 }),
    V('falto-solo', 'Era lo único de tu pedido', '', () => ({ c: [pl('mofongo', { ex: ['Chicharrón'] })], falto: { i: 0, nu: 'picapollo', e: 'pide' }, pos: 2 })),
    V('falto-cancela', 'Lo cancelaste', 'Sin costo', { cae: 'yo', porFalta: 1 }),
    V('falto-si', 'Dijiste que sí', '', () => ({ c: [pl('bandera', { q: 2, ex: ['Pollo guisado'] }), pl('maduros')], falto: { i: 1, nu: 'maduros', e: 'si', x: 0, de: 'Tostones' } })),
    V('falto-no', 'Lo quitaron', 'Te devuelven ese plato', { dv: { i: 1, n: 1, d: { sub: 500, imp: 30, total: 530 } }, falto: { i: 1, e: 'no', x: 530, de: 'Tostones' } }),
    V('falto-tarde', 'No contestaste a tiempo', '', { dv: { i: 1, n: 1, d: { sub: 500, imp: 30, total: 530 } }, falto: { i: 1, e: 'tarde', x: 530, de: 'Tostones' } }),
    V('falto-pref', 'Pediste que no lo cambiaran', '', { dv: { i: 1, n: 1, d: { sub: 500, imp: 30, total: 530 } }, falto: { i: 1, e: 'pref', x: 530, de: 'Tostones' } }),
    V('falto-recibo', 'Tu recibo', 'El plato en $0', { dv: { i: 1, n: 1, d: { sub: 500, imp: 30, total: 530 } }, falto: { i: 1, e: 'no', x: 530, de: 'Tostones' } }, ['recibo'])] },
  { t: 'No contestaron', i: 'tienda', l: [
    V('otros', 'Otros que llegan a tu dirección', '', { paso: 0, cae: 'exp' }),
    V('otros-nadie', 'No hay otro abierto', 'Vacío', { paso: 0, cae: 'exp', nadie: 1 }),
    V('otros-recoger', 'Era para recoger', '', { paso: 0, cae: 'exp', modo: 'recoger' })] },
  { t: 'Compartir el seguimiento', i: 'comp', l: [
    V('seguir', 'Mandar el enlace', '', { paso: 2 }, ['segui']),
    V('seguir-ya', 'Dejar de compartir', '', { paso: 2, comp: 1 }, ['segui']),
    { id: 'publico', t: 'Lo que ve quien lo abre', d: 'Sin cuenta', v: 'segpub', s: () => ({ yo: '', pedido: ped({ paso: 2 }) }) },
    { id: 'publico-fin', t: 'El enlace ya se cerró', d: 'Vacío', v: 'segpub', s: () => ({ yo: '', pedido: ped({ paso: 4, segF: 1 }) }) }] },
  { t: 'Mensajes con quien lo lleva', i: 'msj', l: [
    CH('chat', 'Escribe en otro idioma', 'Se traduce solo'),
    CH('chat-original', 'Ver original', '', { ori: 1 }),
    CH('chat-mal', 'No se pudo traducir', 'Error', { mal: 2 }),
    CH('chat-vacio', 'Sin mensajes', 'Vacío. Con frases listas', { vacio: 1 })] },
  { p: 'Tu cuenta', t: 'Recuperarla con el correo', i: 'escu', l: [
    { id: 'entrar', t: 'Ya no tengo ese teléfono', d: 'En la hoja de entrar', v: 'yo', h: ['entrar'], s: () => ({ yo: '' }) },
    R('correo', 'Tu correo', '', { p: 'correo' }),
    R('codigo', 'El código', '', { p: 'codigo' }),
    R('codigo-mal', 'El código no es', 'Error', { p: 'codigo', mal: 'Ese código no es. Revisa el último correo.' }),
    R('numero', 'Tu número nuevo', '', { p: 'tel' }),
    R('numero-codigo', 'El código del número nuevo', '', { p: 'sms' }),
    R('ocupado', 'Ese número ya tiene cuenta', 'Error', { p: 'ocupado' }),
    R('espera', 'Espera de 24 horas', '', { p: 'espera' }),
    R('aviso', 'El aviso al número de antes', 'Con «No fui yo»', { p: 'aviso' }),
    R('parado', 'Lo paraste', '', { p: 'parado' }),
    R('lista', 'Ya puedes entrar', '', { p: 'lista' }),
    R('persona', 'Tampoco tienes el correo', 'Te ayuda una persona', { p: 'persona' })] }
];
