/* Cada caso, listo para mirar. Se abre con #id. */
const CASOS = (() => {
  const M = (x = {}) => ({ v: { sec: 'menu', det: null }, mTab: 'mesas', ...x }), A = (x = {}) => ({ v: { sec: 'pedidos', det: null }, ma: true, ...x }), q7 = (b, o) => b.mq.map((q) => (q.id === 'q2' ? { ...q, ...o } : q)), L = { r: MESA.siete('servida', 'servida') };
  return [
    { t: '25. Mesas y códigos', l: [
      { id: 'mesas', t: 'Tus mesas', s: 'Nombre, código y si está activa', pon: () => M() },
      { id: 'mesas-tope', t: 'Un tope de cuenta', s: 'Si se pasa, la próxima ronda la aceptas tú', pon: () => M({ h: { k: 'qtop' }, frm: { a: '150' } }) },
      { id: 'mesas-nombre', t: 'Cambiar el nombre', s: 'El código sigue igual', pon: () => M({ h: { k: 'qnom', id: 'm8' }, frm: { n: 'Terraza 1' } }) },
      { id: 'mesas-codigo', t: 'El código de una mesa', s: 'Imprimir, cambiarlo o apagar la mesa', pon: () => M({ h: { k: 'qqr', id: 'm6' } }) },
      { id: 'mesas-cambiar', t: 'Cambiar el código', s: 'El viejo deja de servir al momento', pon: () => M({ h: { k: 'qcam', id: 'm6' } }) },
      { id: 'mesas-nueva', t: 'Una mesa nueva', s: 'Un nombre repetido', pon: () => M({ h: { k: 'qnom' }, frm: { n: '7' }, xe: 'Ya tienes una mesa con ese nombre.' }) },
      { id: 'mesas-vacio', t: 'Sin mesas todavía', s: 'Vacío', pon: () => M({ mss: [], mq: [] }) },
      { id: 'mesas-apagado', t: 'Apagado', s: 'Se enciende con un botón', pon: () => M({ mq: [], ms: { on: false, cobro: true, pausa: '' } }) },
      { id: 'mesas-cobros', t: 'Sin cuenta de cobro', s: 'No se puede encender', pon: () => M({ mq: [], ms: { on: false, cobro: false, pausa: '' }, msE: 'Primero conecta tu cuenta de cobro en Cobros.' }) },
      { id: 'mesas-pausa', t: 'To’Latino lo puso en pausa', s: 'Con el motivo', pon: () => M({ ms: { on: true, cobro: true, pausa: 'estamos revisando tus últimos cobros.' } }) },
      { id: 'mesas-free', t: 'Sin Pro', s: '', pon: () => M({ pro: false }) }] },
    { t: '26. Mesas ahora', l: [
      { id: 'ahora', t: 'Una noche llena', s: 'Lo que espera, lo que falta y lo que quedó sin pagar', pon: () => A() },
      { id: 'ahora-vacio', t: 'Sin mesas abiertas', s: 'Vacío', pon: () => A({ mq: [] }) }] },
    { t: '27. La cuenta de una mesa', l: [
      { id: 'mesa-nueva', t: 'Una ronda por aceptar', s: 'Con alergia y nota', pon: () => A({ mqA: 'q1' }) },
      { id: 'mesa', t: 'Con rondas y un pago', s: 'La que más dinero enseña', pon: (b) => A({ mqA: 'q2', mq: q7(b, { p: [MESA.PAGO], r: MESA.siete('servida', 'preparando') }) }) },
      { id: 'mesa-no-es-mio', t: 'Alguien dice que un plato no es suyo', s: 'Lo quitas o lo dejas', pon: (b) => A({ mqA: 'q2', mq: q7(b, { r: MESA.siete('servida', 'servida').map((r) => (r.n === 3 ? { ...r, l: r.l.map((x, i) => (i ? x : { ...x, nm: 1 })) } : r)) }) }) },
      { id: 'mesa-alta', t: 'Una cuenta que pasó del tope', s: '', pon: (b) => A({ mqA: 'q2', mq: q7(b, L), ms: { on: true, cobro: true, pausa: '', tope: 6000 } }) },
      { id: 'mesa-rechazar', t: 'No aceptar una ronda', s: 'Escribe por qué', pon: () => A({ mqA: 'q1', h: { k: 'qrec', id: 'q1', r: 1 }, frm: { n: '' } }) },
      { id: 'mesa-quitar', t: 'Quitar un plato', s: 'Escribe por qué', pon: () => A({ mqA: 'q2', h: { k: 'qqui', id: 'q2', r: 3, i: 0 }, frm: { n: '' } }) },
      { id: 'mesa-quitar-pagado', t: 'Quitar algo ya pagado', s: 'No se puede: se devuelve', pon: (b) => A({ mqA: 'q2', mq: q7(b, { ...L, p: [MESA.PAGO, { ...MESA.P2, c: 4000 }] }), mqE: 'Eso ya está pagado: no se quita de la cuenta. Si no se hizo, devuelve ese pago.' }) },
      { id: 'mesa-cerrar', t: 'No pagaron en la app', s: 'En persona, sin pagar o perdonada', pon: () => A({ mqA: 'q3', h: { k: 'qcer', id: 'q3' }, frm: { n: '', como: 'en_persona' } }) },
      { id: 'mesa-cobrar', t: 'Se fueron: cobrar a su tarjeta', s: 'El monto de cada persona, antes de cobrar', pon: (b) => A({ mqA: 'q2', mq: q7(b, L), h: { k: 'qcob', id: 'q2' }, frm: { no: [] } }) },
      { id: 'mesa-cobrada', t: 'Ya cobrado', s: 'Sin propina y con recibo', pon: (b) => A({ mqA: 'q2', mq: q7(b, { ...L, est: 'pagada', p: [MESA.PAGO, MESA.IDA] }) }) },
      { id: 'mesa-cobro-no', t: 'Una tarjeta no pasó', s: 'Cobras a una y la otra queda sin pagar', pon: (b) => A({ mqA: 'q2', mq: q7(b, { ...L, est: 'sin_pagar', np: ['Marisol'], p: [MESA.IDA] }) }) },
      { id: 'mesa-sin-pagar', t: 'Quedó sin pagar', s: 'Se cerró sola a las 6 horas', pon: () => A({ mqA: 'q4' }) },
      { id: 'mesa-plazo', t: 'Pasaron las 24 horas', s: 'Ya no se puede cobrar a su tarjeta', pon: (b) => A({ mqA: 'q4', mq: b.mq.map((q) => (q.id === 'q4' ? { ...q, venc: 1 } : q)) }) },
      { id: 'mesa-equipo', t: 'Lo que ve el resto del equipo', s: 'Sin el botón de cobrar', pon: () => A({ mqA: 'q4', mqEq: 1 }) },
      { id: 'mesa-pagada', t: 'Pagada, y devolver', s: 'Todo o una parte', pon: (b) => A({ mqA: 'q2', mq: q7(b, { ...L, est: 'pagada', p: [MESA.PAGO, MESA.P2] }) }) }] },
  ];
})();
