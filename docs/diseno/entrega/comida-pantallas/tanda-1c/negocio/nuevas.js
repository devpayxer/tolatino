/* ayu: {m: 'pide' (la contesta el negocio) | 'inst' (se devolvió al momento), e: cómo va, txt, err}. Montos de ejemplo: un mofongo de $12 con su impuesto; la comisión de ese plato vuelve. */
const AYUDA = (() => {
  const ya = (x) => { EN[x] = x; return x; }, B = (es, en) => (globalThis.IDI === 'en' ? ya(en) : es), $ = (c) => (c < 0 ? '−' : '') + '$' + (Math.abs(c) / 100).toFixed(2);
  const ini = () => ({ ayu: null, camb0: false, cieI: false });
  const QN = 'Luis Tavárez', PLAZO = ['el lunes 11 de enero', 'Monday, January 11'];
  function vista(c, o, dev) {
    const s = c.state, S = (x) => c.setState(x), sec = s[dev].sec, y = s.ayu, pon = (x) => () => S({ ayu: { ...y, err: '', ...x } });
    if (sec === 'pedidos' && o.grupos) {
      if (y) { const p = s.F.pedidos.find((z) => z.n === QN), esp = y.m === 'pide' ? y.e === 'nueva' : y.e === 'nueva' || y.e === 'recl';
        if (esp) o.grupos = [{ l: B('Ayuda con un pedido', 'Help with an order'), n: 1, hay: true, lista: [{ id: p.id, n: p.n, sub: 'Entregado a las 6:20 PM', li: p.li.join(', '), t: $(p.t), c: '', abrir: () => c.ir(dev, sec, p.id), pr: false, al: true, alT: y.m === 'pide' ? 'Espera tu respuesta' : 'Se le devolvió un plato' }] }, ...o.grupos]; }
      if (o.x) { const x = s.F.pedidos.find((z) => z.n === o.x.n);
        if (x && y && x.n === QN) Object.assign(o.x, { hayQ: false }, bloque(c, y, pon, S));
        if (x && s.camb0 === x.n) Object.assign(o.x, { hayQ: true, qT: B('Ahora lo recoge aquí', 'Now picking it up here'), qS: 'Ya no lo lleva nadie. El pedido está a la misma hora.', qC: '', qB: false, hayQo: false, camb: false }); }
      if (s.camb0) o.grupos = o.grupos.map((g) => ({ ...g, lista: g.lista.map((z) => (z.n === s.camb0 ? { ...z, al: true, alT: 'Ahora lo recoge aquí' } : z)) })); }
    if (s.cieI && o.vCi && o.cT) o.cT = o.cT.map((z) => (z.l === 'Devuelto' ? { ...z, l: 'Devuelto al momento' } : z));
  }
  function bloque(c, y, pon, S) {
    const P = 'Luis', r = { ay: true, ayT: '', ayS: '', ayF: true, ayI: 'img/mofongo-de-chicharron.jpg', ayP: '', ayM: '', ayH: false, ayC: [], ayD: false, ayDT: '', ayE: false, ayL: '', ayV: y.txt || '', ayW: (e) => S({ ayu: { ...y, txt: e.target.value, err: '' } }), ayX: !!y.err, ayXT: y.err, ayB: false, ayBs: [], ayO: false, ayOT: '' };
    const b = (l, ir, cl = 'b2 g') => ({ l, ir, c: cl }), cu = (L) => { r.ayH = true; r.ayC = L.map(([l, v, k]) => ({ l, v: $(v), c: k || '' })); }, bt = (...L) => { r.ayB = true; r.ayBs = L; }, pie = (t) => { r.ayO = true; r.ayOT = t; }, dijo = (t) => { r.ayD = true; r.ayDT = t; };
    const corto = (k, sig) => () => ((y.txt || '').trim().length < 5 ? S({ ayu: { ...y, err: k } }) : (c.antes && c.antes(), S({ ayu: { ...y, err: '', ...sig } })));
    if (y.m === 'pide') {
      r.ayP = B('2 Mofongo', '2 Mofongo'); r.ayM = 'Llegaron fríos. Pide que le devuelvan el dinero.';
      const m = [['Le devuelves', -2544], ['Comisión que vuelve', 240], ['Te cuesta', -2304, 'b']];
      if (y.e === 'nueva') { r.ayT = B(`${P} pide ayuda`, `${P} needs help`); r.ayS = 'Contesta antes de mañana a las 6:40 PM.'; cu(m); bt(b('Devolver $25.44', pon({ e: 'dev' }), 'b1 g'), b('Mandárselo otra vez', pon({ e: 'repo' })), b('Decir que no', pon({ e: 'no' }))); pie("Si no contestas a tiempo, lo decide To'Latino."); }
      if (y.e === 'no') { r.ayT = B(`Dile a ${P} por qué no`, `Tell ${P} why not`); r.ayS = "Lo lee tal cual. Después puede pedir que lo revise To'Latino."; r.ayE = true; r.ayL = 'Tu motivo'; bt(b('Volver', pon({ e: 'nueva' })), b('Enviar', corto('Escríbele el motivo, aunque sea corto.', { e: 'nohecho' }), 'b1 g')); }
      if (y.e === 'nohecho') { r.ayT = B(`Le dijiste que no a ${P}`, `You said no to ${P}`); r.ayS = "Si no está de acuerdo, lo revisa To'Latino y te avisamos."; dijo(y.txt); }
      if (y.e === 'dev') { r.ayT = B(`Le devolviste $25.44 a ${P}`, `You refunded ${P} $25.44`); r.ayS = 'Le llega a su tarjeta en 3 a 5 días hábiles.'; cu(m); }
      if (y.e === 'repo') { r.ayT = B(`Se lo mandas otra vez a ${P}`, `You're sending it again to ${P}`); r.ayS = 'Ya está en tu cocina, en un pedido nuevo de $0.'; }
      return r; }
    r.ayP = '1 Mofongo'; r.ayM = 'Llegó derramado. Hoy, 6:32 PM.'; r.ayT = B(`Le devolvimos $12.72 a ${P}`, `We refunded ${P} $12.72`);
    const m = [['Devuelto', -1272], ['Comisión que vuelve', 120], ['Te cuesta', -1152, 'b']];
    if (y.e === 'nueva') { r.ayS = 'Fue al momento, porque mandó foto. Sale de tu próximo depósito.'; cu(m); bt(b('No estoy de acuerdo', pon({ e: 'recl' }))); pie(B(`Puedes reclamar hasta ${PLAZO[0]}.`, `You can dispute it until ${PLAZO[1]}.`)); }
    if (y.e === 'recl') { r.ayS = "Cuéntanos qué pasó. Lo revisa una persona de To'Latino."; r.ayE = true; r.ayL = '¿Por qué no estás de acuerdo?'; bt(b('Volver', pon({ e: 'nueva' })), b('Enviar', corto('Cuéntanos qué pasó, aunque sea corto.', { e: 'rev' }), 'b1 g')); pie('Tu cliente se queda con su dinero. No le decimos que reclamaste.'); }
    if (y.e === 'rev') { r.ayS = "To'Latino lo está revisando. Te contestamos aquí en 24 horas."; cu(m); dijo(y.txt); }
    if (y.e === 'si') { r.ayT = 'Tenías razón'; r.ayS = "Esta la pone To'Latino. Te la sumamos en tu próximo depósito."; cu([['Devuelto', -1272], ['Comisión que vuelve', 120], ["Lo pone To'Latino", 1152], ['Te cuesta', 0, 'b']]); dijo('El repartidor la entregó de lado: tu cocina la empacó bien.'); }
    if (y.e === 'nope') { r.ayT = 'La devolución se queda como está'; r.ayS = "Lo revisó una persona de To'Latino."; cu(m); dijo('En la foto se ve la tapa mal puesta desde la cocina.'); }
    if (y.e === 'venc') { r.ayM = 'Llegó derramado. Domingo 13 de diciembre.'; r.ayS = 'Fue al momento, porque mandó foto.'; cu(m); pie(B('El plazo para reclamar terminó el domingo 27 de diciembre.', 'The deadline to dispute was Sunday, December 27.')); }
    return r;
  }
  return { ini, vista };
})();
