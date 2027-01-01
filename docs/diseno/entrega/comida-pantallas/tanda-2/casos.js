/* Cada caso, listo para mirar. Se abre con #id. */
const CASOS = (() => {
  const P = (x = {}) => ({ v: { sec: 'pedidos', det: null }, ...x }), M = (x = {}) => ({ v: { sec: 'menu', det: null }, mTab: 'cocina', ...x }), C = (k, x = {}) => ({ v: { sec: 'cobros', det: null }, cobP: k, ...x }), E = (x = {}) => ({ v: { sec: 'entrega', det: null }, ...x }), G = (x = {}) => ({ v: { sec: 'clientes', det: null }, ...x });
  const id = (b, n) => b.F.pedidos.find((z) => z.n.startsWith(n)).id, T3 = [{ mi: 2, fee: 299, min: 1000 }, { mi: 4, fee: 499, min: 1500 }, { mi: 6.5, fee: 699, min: 2500 }];
  const tk = (n, v, y = {}) => (b) => { const i = id(b, n); return P({ v: { sec: 'pedidos', det: i }, tkV: v, h: { k: 'xtk', id: i }, ...y }); };
  return [
    { t: '6. Ticket', l: [
      { id: 'pedido-ticket', t: 'Desde el pedido', s: '«Ver el ticket», junto a «Escribirle»', pon: (b) => P({ v: { sec: 'pedidos', det: id(b, 'José') } }) },
      { id: 'ticket-cocina', t: 'La hoja de la cocina', s: 'Un combo, una alergia, sin nombre ni precios', pon: tk('Altagracia', 'cocina') },
      { id: 'ticket-bolsa', t: 'La hoja de la bolsa', s: 'Delivery con propina, pagado con tarjeta', pon: tk('José', 'bolsa') },
      { id: 'ticket-otra', t: 'Es para otra persona', s: 'La bolsa lleva el nombre de quien la recibe', pon: tk('Miguel', 'bolsa') },
      { id: 'ticket-efectivo', t: 'Se paga en efectivo', s: 'Dice cuánto cobrar', pon: (b) => { const r = tk('Rosa', 'bolsa')(b); return { ...r, F: { ...b.F, pedidos: b.F.pedidos.map((z) => { if (!z.n.startsWith('Rosa')) return z; const y = { ...z, cash: 1 }; return { ...y, t: PANEL.cuenta(y, PANEL.TIPOS.comida).total }; }) } }; } }] },
    { t: '7. Cocina', l: [
      { id: 'cocina', t: 'Pantalla final', s: 'Todos los pedidos y lo que falta de cada uno', pon: (b) => P({ co: true, hecho: { [id(b, 'Carmen')]: { e2: true }, [id(b, 'José')]: { e1: true } } }) },
      { id: 'cocina-estacion', t: 'Una estación', s: 'Fritura ve solo lo suyo', pon: (b) => P({ co: true, coE: 'e1', hecho: { [id(b, 'José')]: { e1: true } } }) },
      { id: 'cocina-general', t: 'General', s: 'Los platos que no tienen estación', pon: () => P({ co: true, coE: '-' }) },
      { id: 'cocina-sin', t: 'Sin estaciones todavía', s: 'Todo sale junto', pon: () => P({ co: true, est: [], mapa: {} }) },
      { id: 'cocina-vacia', t: 'Nada en la cocina', s: 'Vacía', pon: (b) => P({ co: true, F: { ...b.F, pedidos: b.F.pedidos.filter((z) => z.e !== 1) } }) },
      { id: 'cocina-cancelado', t: 'Se canceló mientras lo hacían', s: 'Error: toca «Hecho» en el primero', pon: (b) => P({ co: true, coE: 'e2', fuera: id(b, 'Carmen') }) },
      { id: 'cocina-empleado', t: 'Lo que ve Manuel, de cocina', s: 'Sin clientes ni cobros', pon: () => P({ co: true, rol: 'cocina' }) },
      { id: 'cocina-free', t: 'Sin Pro', s: 'Lo que se ve en Free', pon: () => P({ co: true, pro: false }) }] },
    { t: '8. Estaciones y sus platos', l: [
      { id: 'estaciones', t: 'Repartir los platos', s: 'En Menú, Cocina', pon: () => M({ estA: 'e1' }) },
      { id: 'estaciones-nueva', t: 'Nueva estación', s: 'Con un nombre que ya existe: error', pon: () => M({ h: { k: 'xest' }, frm: { n: 'Fritura' }, xe: 'Ya tienes una estación con ese nombre.' }) },
      { id: 'estaciones-quitar', t: 'Quitar una estación', s: 'Sus platos pasan a General', pon: () => M({ estA: 'e1', estQ: 'e1' }) },
      { id: 'estaciones-plato', t: 'Desde el plato', s: 'De qué estación sale', pon: (b) => { const z = b.C.menu.find((q) => q.n === 'Mofongo'); return { v: { sec: 'menu', det: null }, h: { k: 'menu', id: z.id, foto: z.foto, s0: 'Platos' }, frm: { n: z.n, p: '12.00', s: z.s, d: z.d, dur: 30, ops: [], hasta: z.hasta, on: '', op: '' } }; } },
      { id: 'estaciones-vacio', t: 'Sin estaciones', s: 'Vacío', pon: () => M({ est: [], mapa: {} }) },
      { id: 'estaciones-free', t: 'Sin Pro', s: 'Con un tope puesto de antes: se puede quitar', pon: () => M({ pro: false, tope: { pedidos: 8, platos: null } }) }] },
    { t: '9. Tope cada 15 minutos', l: [
      { id: 'tope', t: 'Tope puesto', s: 'Por pedidos y por platos', pon: () => M({ tope: { pedidos: 8, platos: 20 } }) },
      { id: 'tope-poner', t: 'Poner el tope', s: 'Uno o los dos', pon: () => M({ h: { k: 'xtope' }, frm: { a: '8', b: '' } }) },
      { id: 'tope-error', t: 'Un número que no vale', s: 'Error', pon: () => M({ h: { k: 'xtope' }, frm: { a: '0', b: '' }, xe: 'Los pedidos cada 15 minutos van de 1 a 200.' }) }] },
    { t: '10. Envío por distancia', l: [
      { id: 'envio-uno', t: 'Un solo precio', s: 'Como lo tienes hoy, apagado', pon: () => E() },
      { id: 'envio', t: 'Tres tramos', s: 'Cada uno con su precio y su mínimo', pon: () => E({ tramos: T3 }) },
      { id: 'envio-tramo', t: 'Cambiar un tramo', s: 'Millas, precio y mínimo', pon: () => E({ tramos: T3, h: { k: 'xtra', i: 1 }, frm: { a: '4', b: '4.99', c: '15.00' } }) },
      { id: 'envio-error', t: 'Tramo más corto que el anterior', s: 'Error', pon: () => E({ tramos: T3, h: { k: 'xtra', i: -1 }, frm: { a: '5', b: '8.99', c: '30.00' }, xe: 'Tramo 4: tiene que llegar más lejos que el anterior.' }) },
      { id: 'envio-cinco', t: 'Los cinco tramos', s: 'No caben más', pon: () => E({ tramos: [{ mi: 1, fee: 0, min: 1500 }, ...T3, { mi: 10, fee: 999, min: 4000 }] }) }] },
    { t: '11. Cierre del día', l: [
      { id: 'cierre', t: 'El sábado, con todo', s: 'La que más dinero enseña', pon: () => C('cierre', { cDia: '2026-12-26' }) },
      { id: 'cierre-hoy', t: 'Hoy, todavía abierto', s: 'Lo que falta por entregar va aparte', pon: () => C('cierre') },
      { id: 'cierre-vacio', t: 'Un día sin ventas', s: 'El domingo no abres', pon: () => C('cierre', { cDia: '2026-12-27' }) },
      { id: 'cierre-otro', t: 'Ver otro día', s: 'Cualquier fecha de antes', pon: () => C('cierre', { h: { k: 'xdia' }, frm: { a: '2026-12-12' } }) }] },
    { t: '12. Informes', l: [
      { id: 'informes', t: '7 días, por hora', s: 'Comparado con los 7 de antes', pon: () => C('informes') },
      { id: 'informes-dias', t: '30 días, por día de la semana', s: 'Qué día vendes más', pon: () => C('informes', { ran: 30, corte: 'semana' }) },
      { id: 'informes-canal', t: '90 días, recoger o delivery', s: 'Cómo te compran', pon: () => C('informes', { ran: 90, corte: 'canal' }) },
      { id: 'informes-vacio', t: 'Sin ventas', s: 'Vacío', pon: () => C('informes', { vacio: true }) },
      { id: 'informes-free', t: 'Sin Pro', s: 'El cierre del día sí lo tiene', pon: () => C('informes', { pro: false }) }] },
    { t: '13. Clientes', l: [
      { id: 'clientes', t: 'La lista', s: 'Buscar y ordenar', pon: (b) => G({ notas: { [b.G[2].n]: 'Siempre pide bien crujiente.' } }) },
      { id: 'cliente', t: 'La ficha con su nota', s: 'Lo que pide, cada cuánto y cuánto gasta', pon: (b) => G({ notas: { [b.G[2].n]: 'Siempre pide bien crujiente. Toca el timbre de atrás.' }, h: { k: 'cli', i: 2 } }) },
      { id: 'cliente-nota', t: 'Una nota muy larga', s: 'Error: hasta 300 letras', pon: (b) => G({ nDr: 'Le gusta bien crujiente y sin sal. '.repeat(9), h: { k: 'cli', i: 2 } }) },
      { id: 'clientes-buscar', t: 'Buscar a alguien que no está', s: 'Vacío', pon: () => G({ clQ: 'Zoila' }) },
      { id: 'clientes-vacio', t: 'Sin clientes todavía', s: 'Un negocio que empieza', pon: () => G({ vacio: true }) },
      { id: 'clientes-dueno', t: 'Negocio con dueño nuevo', s: 'Como lo hace hoy: empieza con los suyos', pon: () => G({ dueno: true }) },
      { id: 'cierre-dueno', t: 'El cierre, con dueño nuevo', s: 'Solo sus días', pon: () => C('cierre', { dueno: true, cDia: '2026-12-26' }) }] },
  ];
})();
