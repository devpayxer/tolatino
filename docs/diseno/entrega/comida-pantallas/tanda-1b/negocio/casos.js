const CASOS = (() => {
  const id = (b, n) => b.F.pedidos.find((z) => z.n.startsWith(n)).id, P = (n, x) => (b) => ({ v: { sec: 'pedidos', det: id(b, n) }, ...x }), E = (x = {}) => () => ({ v: { sec: 'entrega', det: null }, ...x });
  return [
    { t: 'Quién viene a recoger', l: [
      { id: 'viene', t: 'Rosa llega en unos 5 min', s: '', pon: P('Rosa', { viene: { 'Rosa Mercado': { m: 5 } } }) },
      { id: 'llego', t: 'Rosa ya llegó', s: '', pon: P('Rosa', { viene: { 'Rosa Mercado': { m: 0, d: 'Carro gris, lugar 3' } } }) },
      { id: 'llego-antes', t: 'Llegó y no está listo', s: '', pon: P('Carmen', { viene: { 'Carmen Díaz': { m: 0 } } }) },
      { id: 'lista', t: 'La lista', s: '', pon: () => ({ v: { sec: 'pedidos', det: null }, viene: { 'Rosa Mercado': { m: 0, d: 'Carro gris, lugar 3' }, 'Carmen Díaz': { m: 5 } } }) },
      { id: 'sin-aviso', t: 'Nadie ha avisado', s: '', pon: P('Rosa', {}) }] },
    { t: 'Calificaciones e instrucciones', l: [
      { id: 'calif', t: 'En el pedido', s: '', pon: (b) => { const i = id(b, 'Luis'); return { v: { sec: 'pedidos', det: i }, term: true, F: { ...b.F, pedidos: b.F.pedidos.map((z) => (z.id === i ? { ...z, e: 4 } : z)) }, cali: { 'Luis Tavárez': { n: 5, t: 'Amable. Rápido.' } } }; } },
      { id: 'calif-equipo', t: 'Juan, en Equipo', s: '', pon: () => ({ v: { sec: 'equipo', det: null } }) },
      { id: 'calif-nuevo', t: 'Alguien nuevo', s: '', pon: () => ({ v: { sec: 'equipo', det: null }, nuevoR: true }) },
      { id: 'instr', t: 'Instrucciones', s: '', pon: E() },
      { id: 'instr-mal', t: 'Error', s: '', pon: E({ pkN: 'Llámame al 570-555-0149 cuando llegues', pkM: true }) }] }];
})();
