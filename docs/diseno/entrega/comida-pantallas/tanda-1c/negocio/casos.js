const CASOS = (() => {
  const id = (b, n) => b.F.pedidos.find((z) => z.n.startsWith(n)).id;
  const A = (ayu) => (b) => { const i = id(b, 'Luis'); return { v: { sec: 'pedidos', det: i }, F: { ...b.F, pedidos: b.F.pedidos.map((z) => (z.id === i ? { ...z, e: 4 } : z)) }, ayu: { txt: '', err: '', ...ayu } }; };
  const C = (x) => () => ({ v: { sec: 'cobros', det: null }, cobP: 'cierre', ...x }), POR = 'La bolsa salió cerrada y con sello.';
  return [
    { t: 'Alguien pide ayuda', l: [
      { id: 'lista', t: 'En la lista de pedidos', s: '', pon: (b) => ({ ...A({ m: 'pide', e: 'nueva' })(b), v: { sec: 'pedidos', det: null } }) },
      { id: 'pide', t: 'Contestar', s: '', pon: A({ m: 'pide', e: 'nueva' }) },
      { id: 'pide-no', t: 'Decir que no', s: '', pon: A({ m: 'pide', e: 'no', err: 'Escríbele el motivo, aunque sea corto.' }) },
      { id: 'pide-dev', t: 'Lo devolviste', s: '', pon: A({ m: 'pide', e: 'dev' }) }] },
    { t: 'Se devolvió al momento', l: [
      { id: 'inst', t: 'Qué pasó y cuánto te costó', s: '', pon: A({ m: 'inst', e: 'nueva' }) },
      { id: 'inst-recl', t: 'No estoy de acuerdo', s: '', pon: A({ m: 'inst', e: 'recl', txt: POR }) },
      { id: 'inst-rev', t: "To'Latino lo revisa", s: '', pon: A({ m: 'inst', e: 'rev', txt: POR }) },
      { id: 'inst-si', t: 'Tenías razón', s: '', pon: A({ m: 'inst', e: 'si' }) },
      { id: 'inst-no', t: 'Se queda como está', s: '', pon: A({ m: 'inst', e: 'nope' }) },
      { id: 'inst-venc', t: 'Pasó el plazo', s: '', pon: A({ m: 'inst', e: 'venc' }) },
      { id: 'cierre', t: 'En tu cierre del día', s: '', pon: C({ cDia: '2026-12-26', cieI: true }) },
      { id: 'cierre-vacio', t: 'Un día sin ventas', s: '', pon: C({ cDia: '2026-12-27' }) }] },
    { t: 'Cambió a recoger', l: [
      { id: 'cambio', t: 'El aviso en el pedido', s: '', pon: (b) => { const i = id(b, 'José'); return { v: { sec: 'pedidos', det: i }, camb0: 'José Peralta', F: { ...b.F, pedidos: b.F.pedidos.map((z) => { if (z.id !== i) return z; const q = { ...z, del: false, prop: 0, dir: '', sub: 'Recoger, 7:10 PM' }; return { ...q, t: PANEL.cuenta(q, PANEL.TIPOS.comida).total }; }) } }; } }] }];
})();
