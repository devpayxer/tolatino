/* Cada caso, listo para mirar. Se abre con #id. */
const CASOS = (() => {
  const Zz = (b, x) => ({ ...b.z, ...x }), En = (sec, x = {}, y = {}) => (b) => ({ v: { sec, det: null }, z: Zz(b, x), ...y }), H = (k, frm = {}, x = {}) => ({ h: { k, ...x }, frm });
  const TODO = { menu: 1, imp: 1, hor: 1, ent: 1, map: 1, per: 1, cob: 1 }, nuevo = (fa, x = {}, sec = 'zven', y = {}) => (b) => ({ v: { sec, det: null }, vend: 0, hechos: 0, F: { ...b.F, pedidos: [] }, M: [], G: [], z: Zz(b, { fa, ...x }), ...y });
  const prueba = (e, sec = 'pedidos') => (b, c) => ({ ...nuevo(TODO, { pru: 'va' })(b), v: { sec, det: sec === 'pedidos' ? 'prueba' : null }, F: { ...b.F, pedidos: [{ ...FALTO.PRUEBA(c), e, t0: 0 }] } });
  /* el pedido de Laura, el mismo del dibujo del cliente */
  const LAU = (c, o = {}) => { const x = c.item('pedidos', ['Laura P.', 'Delivery, 0.8 mi', o.li || ['2 La bandera', '1 Tostones'], 0, 1, '', { min: 30, el: 300, tel: '570-555-0122', dir: '701 N Wyoming St, Apt 2', env: 199, ser0: 232, prop: 522, pre: 'ok', ll: 'e0', ...o }], 1056, c.TIPOS.comida); return { ...x, id: 'laura', num: 1056 }; };
  const A = (o = {}, ac, frm, y = {}) => (b, c) => { const x = LAU(c, o); return { v: { sec: 'pedidos', det: 'laura' }, F: { ...b.F, pedidos: [x, ...b.F.pedidos] }, z: Zz(b, ac ? { ac: { laura: { de: 'Tostones', a: 'Maduros', dev: 530, ...ac } } } : {}), ...(frm ? H('zaca', { de: 'Tostones', a: '', ag: true, ...frm }, { id: 'laura' }) : {}), ...y }; };
  const M = (t, x = {}, y = {}) => En('menu', x, { mTab: t, ...y }), D = { ti: 'pct', v: '', max: '', min: '', pla: 'Tostones', qn: 'todos', una: true, tope: '', dias: 14 }, E = (x = {}) => En('cobros', x, { cobP: 'estado' }), par = FALTO.PAR(), lib = (x, y = {}) => (b) => { const q = b.C.menu.find((z) => z.n === 'Chivo guisado'); return { v: { sec: 'menu', det: null }, z: Zz(b, { lb: { 'Chivo guisado': { paso: .5, min: '1', max: '10', ...x } } }), h: { k: 'menu', id: q.id, foto: q.foto, s0: q.s }, frm: { n: q.n, p: (q.p / 100).toFixed(2), s: q.s, d: q.d, dur: 30, ops: [], hasta: q.hasta, on: '', op: '' }, ...y }; };
  return [
    { t: 'Te falta para vender', l: [
      { id: 'falta-inicio', t: 'En Inicio', s: 'Cuántas cosas faltan', pon: nuevo({ menu: 1, ent: 1, map: 1 }, {}, 'inicio') },
      { id: 'falta', t: 'La lista', s: 'Lo que falta va primero', pon: nuevo({ menu: 1, ent: 1, map: 1 }) },
      { id: 'falta-permiso', t: 'Solo falta que revisemos el permiso', s: '', pon: nuevo({ ...TODO, per: 'rev' }) },
      { id: 'listo-inicio', t: 'Ya puede abrir, en Inicio', s: '', pon: nuevo(TODO, {}, 'inicio') },
      { id: 'listo', t: 'Todo listo', s: 'Con el pedido de prueba', pon: nuevo(TODO) },
      { id: 'prueba', t: 'Llegó la prueba', s: '', pon: prueba(0) },
      { id: 'prueba-lista', t: 'Terminar la prueba', s: '', pon: prueba(2) },
      { id: 'prueba-ok', t: 'La prueba salió bien', s: '', pon: nuevo(TODO, { pru: 'ok' }) },
      { id: 'vendiendo', t: 'Ya está vendiendo', s: '', pon: nuevo({ ...TODO, viva: true, son: 1 }, { pru: 'ok' }) }] },
    { t: 'Si no contestas', l: [
      { id: 'recibes', t: 'Dónde se pone', s: 'En «¿Estás recibiendo?»', pon: (b) => ({ ...En('inicio')(b), ...H('abr') }) },
      { id: 'pausa', t: 'La pausa automática', s: 'Viene prendida', pon: (b) => ({ ...En('inicio')(b), ...H('zpau', { tel: FALTO.TEL }) }) },
      { id: 'pausa-no', t: 'Sin la pausa', s: 'Con su aviso', pon: (b) => ({ ...En('inicio', { pa: { ...b.z.pa, au: false } })(b), ...H('zpau', { tel: FALTO.TEL }) }) },
      { id: 'pausado', t: 'Pedidos en pausa', s: '', pon: (b) => ({ ...En('inicio', { paz: 'sola' })(b), F: { ...b.F, pedidos: b.F.pedidos.filter((z) => z.e) } }) }] },
    { t: 'Se acabó algo de un pedido aceptado', l: [
      { id: 'acabo', t: 'Dónde se toca', s: 'Dentro del pedido', pon: A() },
      { id: 'acabo-que', t: 'Qué se acabó', s: '', pon: A({}, null, { de: '' }) },
      { id: 'acabo-igual', t: 'Ofrecer otro, mismo precio', s: '', pon: A({}, null, { a: 'Maduros' }) },
      { id: 'acabo-mas', t: 'Uno que cuesta más', s: 'La diferencia la pones tú', pon: A({}, null, { a: 'La bandera' }) },
      { id: 'acabo-menos', t: 'Uno que cuesta menos', s: 'Le devuelves la diferencia', pon: A({}, null, { a: 'Flan de leche' }) },
      { id: 'acabo-quitar', t: 'Quitarlo y devolver', s: '', pon: A({}, null, { a: '-' }) },
      { id: 'acabo-no', t: 'Pidió que no le cambien nada', s: '', pon: A({ pre: 'no' }, null, { a: '-' }) },
      { id: 'acabo-llama', t: 'Prefiere que le llamen', s: '', pon: A({ pre: 'lla' }, null, {}) },
      { id: 'acabo-unico', t: 'Era lo único', s: 'Se cancela entero', pon: A({ li: ['1 Mofongo'], ser0: 99, prop: 216 }, null, { de: 'Mofongo', a: '-' }) },
      { id: 'acabo-efectivo', t: 'Paga en efectivo', s: 'Se cobra menos', pon: A({ cash: true }, null, { a: '-' }) },
      { id: 'acabo-falta', t: 'Falta escoger', s: 'Error', pon: A({}, null, { de: '' }, { xe: 'Escoge qué se acabó.' }) },
      { id: 'acabo-espera', t: 'Esperando su respuesta', s: '', pon: A({}, { e: 'esp' }) },
      { id: 'acabo-si', t: 'Dijo que sí', s: '', pon: A({ li: ['2 La bandera', '1 Maduros'] }, { e: 'si' }) },
      { id: 'acabo-dijo-no', t: 'Dijo que no', s: '', pon: A({ li: ['2 La bandera'] }, { e: 'no' }) },
      { id: 'acabo-tarde', t: 'No contestó a tiempo', s: '', pon: A({ li: ['2 La bandera'] }, { e: 'venc' }) },
      { id: 'acabo-cancela', t: 'Canceló el pedido', s: 'Le devuelves todo', pon: A({ e: 9, porque: 'Se acabó un producto' }, { e: 'cancela' }) }] },
    { t: 'Combos', l: [
      { id: 'combos', t: 'Tus combos', s: 'En Menú', pon: M('combos') },
      { id: 'combos-vacio', t: 'Sin combos', s: 'Vacío', pon: M('combos', { C: [] }) },
      { id: 'combo', t: 'Un combo y sus partes', s: '', pon: (b) => ({ ...M('combos')(b), ...H('zcom', { n: 'Combo familiar', p: '32.00', par }, { id: 'c1' }) }) },
      { id: 'combo-parte', t: 'Una parte', s: 'Cuántos escoge y cuánto suma', pon: (b) => ({ ...M('combos')(b), ...H('zpar', par[2], { id: 'c1', i: 2, com: { n: 'Combo familiar', p: '32.00', par } }) }) },
      { id: 'combo-falta', t: 'Falta una parte', s: 'Error', pon: (b) => ({ ...M('combos')(b), ...H('zcom', { n: 'Combo de dos', p: '22.00', par: [] }), xe: 'Agrega al menos una parte.' }) },
      { id: 'combo-agotado', t: 'Hoy no se vende', s: 'Se acabó una parte', pon: (b) => M('combos', { C: b.z.C.map((q) => ({ ...q, ago: true })) })(b) },
      { id: 'combo-pro', t: 'Sin Pro', s: '', pon: M('combos', {}, { pro: false }) },
      { id: 'combo-pedido', t: 'Un pedido con combo y libras', s: 'Lo que cobras', pon: A({ li: ['1 Combo familiar', '1 Chivo guisado, 1½ lb'], pu: { 'Combo familiar': 3400, 'Chivo guisado, 1½ lb': 2400 }, ser0: 464, prop: 1044, par: 'Pica pollo, Mofongo +$2.00, Tostones, Maduros' }) }] },
    { t: 'Por libra', l: [
      { id: 'libra', t: 'Un plato por libra', s: 'De cuánto en cuánto, lo menos y lo más', pon: lib({}) },
      { id: 'libra-mal', t: 'Lo menos pasa de lo más', s: 'Error', pon: lib({ min: '12' }, { xe: 'zlb' }) },
      { id: 'libra-lista', t: 'En tu menú', s: '', pon: M('platos', { lb: { 'Chivo guisado': { paso: .5, min: '1', max: '10' } } }, { chip: 'Platos' }) }] },
    { t: 'Descuentos', l: [
      { id: 'desc', t: 'Tus descuentos', s: 'Con lo gastado de su tope', pon: M('desc') },
      { id: 'desc-vacio', t: 'Sin descuentos', s: 'Vacío', pon: M('desc', { D: [] }) },
      { id: 'desc-nuevo', t: 'Uno por ciento', s: 'Con lo que te queda', pon: (b) => ({ ...M('desc')(b), ...H('zdes', { ...D, v: '20', max: '10.00', min: '25.00', tope: '300.00' }) }) },
      { id: 'desc-dinero', t: 'Dinero menos', s: '', pon: (b) => ({ ...M('desc')(b), ...H('zdes', { ...D, ti: 'din', v: '5.00', min: '25.00', tope: '150.00', qn: 'sigue' }) }) },
      { id: 'desc-2x1', t: '2 por 1', s: '', pon: (b) => ({ ...M('desc')(b), ...H('zdes', { ...D, ti: 'dos', tope: '100.00' }) }) },
      { id: 'desc-envio', t: 'Delivery gratis', s: '', pon: (b) => ({ ...M('desc')(b), ...H('zdes', { ...D, ti: 'env', min: '30.00', tope: '100.00' }) }) },
      { id: 'desc-mal', t: 'Falta el tope', s: 'Error', pon: (b) => ({ ...M('desc')(b), ...H('zdes', { ...D, v: '20', max: '10.00' }), xe: 'Lo más que gastas va de $10 a $2,000.' }) },
      { id: 'desc-ver', t: 'Uno por dentro', s: '', pon: (b) => ({ ...M('desc')(b), ...H('zver', {}, { id: 'd1' }) }) },
      { id: 'desc-tope', t: 'Llegó a su tope', s: 'Se apagó solo', pon: (b) => ({ ...M('desc', { D: b.z.D.map((q) => (q.id === 'd1' ? { ...q, us: 30000, n: 44 } : q)) })(b), ...H('zver', {}, { id: 'd1' }) }) },
      { id: 'desc-pro', t: 'Sin Pro', s: '', pon: M('desc', {}, { pro: false }) }] },
    { t: 'Enlace para pedir', l: [
      { id: 'enlace-pagina', t: 'En Mi página', s: '', pon: En('pagina') },
      { id: 'enlace', t: 'Para Instagram y WhatsApp', s: '', pon: (b) => ({ ...En('pagina')(b), ...H('zlnk', {}, { v: 'red' }) }) },
      { id: 'enlace-web', t: 'El botón para tu web', s: '', pon: (b) => ({ ...En('pagina')(b), ...H('zlnk', {}, { v: 'web' }) }) },
      { id: 'enlace-papel', t: 'En papel', s: '', pon: (b) => ({ ...En('pagina', { l0: true })(b), ...H('zlnk', {}, { v: 'pap' }) }) },
      { id: 'enlace-apagado', t: 'Con Pedidos apagado', s: '', pon: (b) => ({ ...En('pagina', { pe: false }, { on: ['menu'] })(b), ...H('zlnk', {}, { v: 'red' }) }) }] },
    { t: 'Estado de cuenta y 1099-K', l: [
      { id: 'estado', t: 'Este mes', s: 'Sigue abierto', pon: E() },
      { id: 'estado-nov', t: 'Un mes cerrado', s: 'Para descargar', pon: E({ mes: '2026-11' }) },
      { id: 'estado-vacio', t: 'Todavía sin ventas', s: 'Vacío', pon: E({ nuevo: true }) },
      { id: 'estado-equipo', t: 'Quien no lleva Cobros', s: 'No lo ve', pon: E({ eq: true }) },
      { id: 'k1099', t: 'El 1099-K ya está', s: 'En enero, con diciembre cerrado', pon: E({ t9: 'lista', ene: true }) },
      { id: 'k1099-no', t: 'Sin 1099-K este año', s: '', pon: E({ t9: 'nada', ene: true }) },
      { id: 'stripe', t: 'Abrir Stripe', s: 'Con un código', pon: (b) => ({ ...E({ t9: 'lista', ene: true })(b), ...H('zstr', { a: '' }) }) },
      { id: 'stripe-mal', t: 'El código no es', s: 'Error', pon: (b) => ({ ...E({ t9: 'lista', ene: true })(b), ...H('zstr', { a: '000000' }), xe: 'Ese código no es. Revisa el último mensaje.' }) }] },
    { t: 'Después de abrir: la llamada', l: [
      { id: 'llamada-no', t: 'Dónde se prende', s: 'Apagada hasta que la aceptes', pon: (b) => ({ ...En('inicio', { voz: true })(b), ...H('zpau', { tel: FALTO.TEL }) }) },
      { id: 'llamada', t: 'La llamada', s: 'Prendida, con tu permiso', pon: (b) => ({ ...En('inicio', { voz: true, pa: { ...b.z.pa, ll: true } })(b), ...H('zpau', { tel: FALTO.TEL }) }) },
      { id: 'llamada-mal', t: 'Un teléfono que no va', s: 'Error', pon: (b) => ({ ...En('inicio', { voz: true, pa: { ...b.z.pa, ll: true } })(b), ...H('zpau', { tel: '570-555' }), xe: 'Pon un teléfono de 10 números.' }) },
      { id: 'llamamos', t: 'Te llamamos y nadie contestó', s: 'En el pedido que espera', pon: (b) => { const q = b.F.pedidos.find((z) => z.e === 0); return { v: { sec: 'pedidos', det: q.id }, z: Zz(b, { voz: true, lla: 'no' }), F: { ...b.F, pedidos: b.F.pedidos.map((z) => (z.id === q.id ? { ...z, el: 290 } : z)) } }; } }] }];
})();
/* los errores y las cuentas abren donde se ven */
const casoV = NUEVO.caso; NUEVO.caso = (id) => { casoV(id); const q = /-(mal|falta)$/.test(id) ? '.mal' : /^acabo-(igual|mas|menos|quitar|unico|efectivo)$|^desc-(nuevo|dinero)$/.test(id) ? '.cu2' : ''; if (q) setTimeout(() => FALTO.ver(q), 260); };
/* los del 1099-K abren al final, donde está */
const casoF = NUEVO.caso; NUEVO.caso = (id) => { casoF(id); if (/^(k1099|libra)/.test(String(id)) && !/-(lista|mal)$/.test(id)) setTimeout(() => document.querySelectorAll(id[0] === 'k' ? '.an' : '.hoj .rueda').forEach((e) => { if (!e.offsetWidth) return; const q = id[0] === 'k' ? [...e.querySelectorAll('.st')].pop() : [...e.querySelectorAll('.cp')].find((w) => /vende|sold/i.test(w.textContent)); if (q) q.scrollIntoView({ block: 'start' }); }), 350); };
