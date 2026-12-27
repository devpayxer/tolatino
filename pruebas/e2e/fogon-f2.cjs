// F-2 (LG; plan docs/diseno/plan/fogon-f2.md) · El motor del Fogón, del lado del servidor. Los números son los de su lista de comprobaciones. Corre dos veces seguidas. Escribe ✓ o ✗ por comprobación (pruebas/fogon/comun.cjs).
// Uso: node pruebas/e2e/fogon-f2.cjs
const X = require('../fogon/comun.cjs')();
const { ok, db, q1, PAS, L } = X;
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
X.correr(async () => {
  const F = L('fogon'), CICLO = L('encargos-ciclo'), ENC = L('encargos');
  const { id: B } = await X.negocio();
  const G = []; for (let i = 0; i < 22; i++) G.push(await X.persona(`P${i}`));
  const [U, U2] = G, una = (p, q = 1) => [{ p, q }];

  console.log('1 · Dos personas, la última docena');
  let V = await X.venta(B, { Docena: { hay: 1, cents: 2000 } }), T = await Promise.all(G.slice(0, 20).map((u) => F.apartarFogon(u, { venta: V.v, hora: V.h[0], lineas: una(V.p.Docena) })));
  ok(T.filter((r) => r.ok).length === 1 && T.filter((r) => !r.ok && r.agotado).length === 19, `20 a la vez sobre 1: entra una (${T.filter((r) => r.ok).length})`);
  ok((await X.cuentas(V.v)).p.Docena === '1/0', 'ninguna retención de más');

  console.log('2 y 13 · La hora la decide la base');
  V = await X.venta(B, { Pan: { hay: 60 } }, { abre: 3 });
  let r = await F.apartarFogon(U, { venta: V.v, hora: V.h[0], lineas: una(V.p.Pan) }); ok(!r.ok && /todavía no abre/.test(r.msg.es), 'antes de la hora, nadie');
  await pausa(3200);
  // 200 a la vez, directo en la base (el motor deja un carrito por persona).
  const doc = JSON.stringify([{ p: V.p.Pan, q: 1, s: [] }]);
  T = await Promise.all(Array.from({ length: 200 }, (_, i) => db.query(`select fogon_apartar(null, $1::bigint, $2::bigint, 'pickup', $3::jsonb, 1000, 1)`, [V.v, V.h[i % V.h.length], doc]).then(() => 1, (e) => (e.hint === 'fogon_agotado' ? 0 : -1))));
  ok(T.filter((x) => x === 1).length === 60 && !T.includes(-1), `200 a la vez al abrir sobre 60: 60 (${T.filter((x) => x === 1).length})`);
  V = await X.venta(B, { Pan: { hay: 9 } }, { cierra: 2 });
  ok((await F.apartarFogon(U, { venta: V.v, hora: V.h[0], lineas: una(V.p.Pan) })).ok, 'antes de cerrar entra'); await pausa(2200);
  r = await F.apartarFogon(U2, { venta: V.v, hora: V.h[0], lineas: una(V.p.Pan) }); ok(!r.ok && /ya cerró/.test(r.msg.es), 'después de cerrar, no');

  console.log('6 · La hora que no existe y la medianoche');
  const cambio = await q1(`select ('2027-03-14'::date - (now() at time zone 'America/New_York')::date) as n`);
  if (cambio.n <= 60 && cambio.n > 0) { V = await X.venta(B, { Pan: {} }, { fecha: '2027-03-14', desde: 0, hasta: 240 }); ok(V.h.length === 6, `el 14 de marzo no hay 2:00 ni 2:30 (${V.h.length})`); }
  V = await X.venta(B, { Pan: {} }, { desde: 1080, hasta: 1500 }); const HS = await F.horasDe(db, V.v);
  ok(HS.length === 14 && HS[0].hora === '18:00' && HS.at(-1).hora === '00:30' && HS.every((h) => h.fecha === HS[0].fecha), 'de 6 PM a 1 AM es un solo día de venta');

  console.log('Topes, grupos y cajas');
  V = await X.venta(B, { Vainilla: { hay: 20, grupo: 'Masa' }, Coco: { hay: 20, grupo: 'Masa' }, Caja: { hay: 5, cents: 2500, piezas: 6, sabores: ['Vainilla', 'Coco'] } }, { grupos: { Masa: 15 }, tope: 3, capHora: 1 });
  r = await F.apartarFogon(U, { venta: V.v, hora: V.h[0], lineas: [{ p: V.p.Caja, q: 1, s: [{ p: V.p.Vainilla, q: 5 }] }] }); ok(!r.ok && /Elige las 6 piezas/.test(r.msg.es), 'una caja se llena entera');
  r = await F.apartarFogon(U, { venta: V.v, hora: V.h[0], lineas: [{ p: V.p.Caja, q: 2, s: [{ p: V.p.Vainilla, q: 4 }, { p: V.p.Coco, q: 2 }] }] });
  let c = await X.cuentas(V.v); ok(r.ok && c.p.Caja === '2/0' && c.p.Vainilla === '8/0' && c.p.Coco === '4/0', 'la caja descuenta cada sabor');
  const seg = r.segundos, ap1 = r.apartado; await pausa(1100);
  r = await F.apartarFogon(U, { venta: V.v, hora: V.h[1], lineas: una(V.p.Vainilla, 3) }); c = await X.cuentas(V.v);
  ok(r.ok && r.segundos < seg && c.p.Vainilla === '3/0' && c.p.Caja === '0/0' && c.h.a === 1, 'cambiar el carrito suelta el anterior y no alarga el reloj');
  ok(!(await F.apartarFogon(U2, { venta: V.v, hora: V.h[1], lineas: una(V.p.Coco) })).ok, 'la hora con tope de 1 está llena');
  r = await F.apartarFogon(U2, { venta: V.v, hora: V.h[2], lineas: [{ p: V.p.Caja, q: 2, s: [{ p: V.p.Vainilla, q: 6 }] }, { p: V.p.Coco, q: 1 }] }); ok(!r.ok && r.agotado, 'el grupo de 15 masas manda aunque quede de cada sabor');
  ok((await F.soltarFogon(U2, r.apartado ?? ap1)) === false, 'nadie suelta el carrito de otro');
  ok(!(await F.apartarFogon(U2, { venta: V.v, hora: V.h[2], lineas: una(V.p.Coco, 4) })).ok, 'el tope de 3 por persona');

  console.log('20 · Pagar: el pedido nace aceptado y cobrado en la plataforma');
  const cap = [], pis = [], capR = PAS.pasarela.capturarPlataforma.bind(PAS.pasarela), cob = PAS.pasarela.cobrar.bind(PAS.pasarela);
  PAS.pasarela.capturarPlataforma = async (...a) => (cap.push('plataforma'), pis.push(a[0]), capR(...a)); PAS.pasarela.cobrar = async (...a) => (cap.push('destino'), cob(...a));
  const apU = (await q1(`select id::text from fogon_apartados where fogon_id = $1::bigint and user_id = $2::uuid and status = 'held'`, [V.v, U])).id;
  r = await F.pagarFogon(U, { apartado: apU, pm: 'pm_sim_visa_4242', regla: null, visto: { envio: 0, propina: 0, total: 1 } }, 'pruebas'); ok(!r.ok && r.cargos && r.precio, 'nunca cobra un monto que no se vio');
  r = await X.pagar(F, U, apU, { nota: 'Sin nueces' }); let o = r.ok ? await X.op(r.numero) : {};
  ok(r.ok && r.cobro === 'cobrado' && o.status === 'confirmed' && o.stage === 'accepted' && o.clase === 'fogon' && o.pst === 'captured' && o.grupo === `fog-${V.v}`, `aceptado, cobrado y con su grupo (${JSON.stringify(r)})`);
  ok(cap.join() === 'plataforma', `se captura por el camino de la plataforma (${cap})`);
  const cargos = o.service_fee_cents + o.small_order_fee_cents;
  ok(o.subtotal_cents === 3000 && o.tax_cents === 180 && o.total_cents === 3000 + 180 + cargos && o.cobrado === o.total_cents && o.fee === 150 + cargos, `los cargos suman exacto y la comisión es el 5 % (${o.total_cents}, ${o.fee})`);
  c = await X.cuentas(V.v); ok(c.p.Vainilla === '0/3' && c.h.v === 1, 'lo apartado pasa a vendido');
  r = await X.pagar(F, U, apU); ok(r.ok && r.numero === o.number && (await q1(`select count(*)::int as n from payments where operation_id = $1::bigint`, [o.id])).n === 1, 'pagar dos veces da el mismo pedido');
  ok(/^\d{4}$/.test((await q1(`select recogida from delivery_codes where operation_id = $1::bigint`, [o.id])).recogida), 'nace con su código de recoger');

  console.log('15 y 3 · Lo ya pagado cuenta en el tope; la tarjeta que no pasa');
  r = await F.apartarFogon(U, { venta: V.v, hora: V.h[3], lineas: una(V.p.Coco) }); ok(!r.ok && /ya pediste 3/.test(r.msg.es), 'lo pagado suma con el carrito');
  r = await F.apartarFogon(U2, { venta: V.v, hora: V.h[3], lineas: una(V.p.Coco) }); let b = await X.pagar(F, U2, r.apartado, { pm: 'pm_sim_visa_0002' });
  ok(!b.ok && b.tarjeta && (await X.cuentas(V.v)).p.Coco === '1/0', `rechazada: no se cobra y el carrito sigue (${b.msg?.es})`);
  await db.query(`update fogon_apartados set expires_at = now() - interval '1 second' where id = $1::uuid`, [r.apartado]);
  const n0 = (await q1(`select count(*)::int as n from operations where user_id = $1::uuid`, [U2])).n; b = await X.pagar(F, U2, r.apartado);
  ok(!b.ok && b.vencido && (await q1(`select count(*)::int as n from operations where user_id = $1::uuid`, [U2])).n === n0, 'con el reloj en cero no se cobra');

  console.log('12 · El reloj');
  await F.vencerFogon(); await F.vencerFogon(); ok((await X.cuentas(V.v)).p.Coco === '0/0', 'vence y vuelve una vez');
  r = await F.apartarFogon(U2, { venta: V.v, hora: V.h[3], lineas: una(V.p.Coco) });
  const ret = PAS.pasarela.retenerPlataforma.bind(PAS.pasarela);
  PAS.pasarela.retenerPlataforma = async (...a) => { await db.query(`update fogon_apartados set expires_at = now() - interval '1 second' where id = $1::uuid`, [r.apartado]); await F.vencerFogon(); return ret(...a); };
  b = await X.pagar(F, U2, r.apartado); PAS.pasarela.retenerPlataforma = ret;
  ok(b.ok && (await X.cuentas(V.v)).p.Coco === '0/1', 'quien paga en el último segundo no lo pierde');

  console.log('24 · Se corta entre guardar y capturar');
  cap.length = 0; r = await F.apartarFogon(G[2], { venta: V.v, hora: V.h[4], lineas: una(V.p.Coco) });
  PAS.pasarela.capturarPlataforma = async () => { throw new Error('se cortó'); };
  b = await X.pagar(F, G[2], r.apartado); ok(b.ok && b.cobro === 'pendiente', 'el pedido queda y el cobro pendiente');
  PAS.pasarela.capturarPlataforma = async (...a) => (cap.push('plataforma'), pis.push(a[0]), capR(...a)); o = await X.op(b.numero);
  await db.query(`update operations set confirmed_at = now() - interval '5 minutes' where id = $1::bigint`, [o.id]);
  await CICLO.barrerEncargos(); await CICLO.barrerEncargos(); o = await X.op(b.numero);
  ok(o.pst === 'captured' && !cap.includes('destino') && pis.filter((x) => x === o.pi).length === 1, `el barrido la captura una vez, por la plataforma (${o.pst}, ${cap})`);
  r = await F.apartarFogon(G[3], { venta: V.v, hora: V.h[5], lineas: una(V.p.Coco) });
  PAS.pasarela.capturarPlataforma = async () => ({ ok: false, codigo: 'card_declined', mensaje: { es: 'x', en: 'x' } });
  const antes = (await X.cuentas(V.v)).p.Coco; b = await X.pagar(F, G[3], r.apartado); PAS.pasarela.capturarPlataforma = async (...a) => (cap.push('plataforma'), pis.push(a[0]), capR(...a));
  o = await q1(`select o.status, o.cancel_reason, p.status as pst from operations o join fogon_apartados a on a.operation_id = o.id join payments p on p.operation_id = o.id where a.id = $1::uuid`, [r.apartado]);
  ok(!b.ok && o.status === 'cancelled' && o.pst !== 'captured' && (await X.cuentas(V.v)).p.Coco === antes.replace(/^\d+/, '0'), `3 · el banco no completa el cobro: se anula, se suelta y la cantidad vuelve (${JSON.stringify(o)}, ${antes})`);
  console.log('6 · Cancelar antes del límite');
  o = await X.op((await q1(`select o.number from operations o join fogon_apartados a on a.operation_id = o.id where a.fogon_id = $1::bigint and a.user_id = $2::uuid`, [V.v, U])).number);
  b = await ENC.cancelarEncargo(U, o.number); o = await X.op(o.number); c = await X.cuentas(V.v);
  ok(b.ok && o.status === 'cancelled' && o.devuelto === o.cobrado && c.p.Vainilla === '0/0', `vuelve entero a la tarjeta y a la venta (${JSON.stringify(b)}, ${o.devuelto}/${o.cobrado})`);

  console.log('7 · Un negocio que ya no puede vender');
  r = await F.apartarFogon(G[5], { venta: V.v, hora: V.h[3 + 3] ?? V.h[0], lineas: una(V.p.Vainilla) });
  await db.query(`update businesses set status = 'suspended' where id = $1`, [B]);
  ok(!(await F.apartarFogon(G[6], { venta: V.v, hora: V.h[0], lineas: una(V.p.Vainilla) })).ok, 'suspendido: no entra nadie');
  if (r.ok) ok(!(await X.pagar(F, G[5], r.apartado)).ok, 'ni paga quien ya tenía carrito');
  await db.query(`update businesses set status = 'active' where id = $1`, [B]);
  await X.flag({ enabled: false, scope: 'all', cities: [] }); ok(!(await F.apartarFogon(G[6], { venta: V.v, hora: V.h[0], lineas: una(V.p.Vainilla) })).ok, 'con el interruptor apagado, nada'); await X.flag({ enabled: true, scope: 'all', cities: [] });

  console.log('25 · Entregar pide el código');
  V = await X.venta(B, { Vainilla: { hay: 20 } });
  r = await F.apartarFogon(G[7], { venta: V.v, hora: V.h[0], lineas: una(V.p.Vainilla) }); b = await X.pagar(F, G[7], r.apartado); o = await X.op(b.numero);
  const e = await db.query(`update operations set status = 'done', stage = 'picked_up' where id = $1::bigint`, [o.id]).then(() => null, (x) => x.hint); ok(e === 'fogon_codigo', 'la base no lo cierra sin él, por ningún camino');
  const PED = L('pedidos'), PAN = L('fogon-panel'), DU = X.panel.yo.id;
  const hoy = async (op) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`update operation_encargos set fecha = (now() at time zone 'America/New_York')::date, prep_from = now() - interval '1 hour', cancel_until = now() - interval '2 hours' where operation_id = $1::bigint`, [op]); await c.query('commit'); } finally { c.release(); } };
  await hoy(o.id);
  let z = await PED.cambiarPaso(B, o.number, 'entregado', DU); ok(!z.ok && z.codigo === 'pide' && /código de 4/.test(z.msg.es), 'sin código, lo pide');
  z = await PED.cambiarPaso(B, o.number, 'entregado', DU, undefined, { recoge: { identificacion: true } }); ok(!z.ok && /desde la hora/.test(z.msg.es), 'con identificación, solo desde su hora');
  const cod = (await q1(`select cliente from delivery_codes where operation_id = $1::bigint`, [o.id])).cliente, malo = cod === '1111' ? '2222' : '1111';
  z = await PED.cambiarPaso(B, o.number, 'entregado', DU, undefined, { recoge: { codigo: malo } }); ok(!z.ok && /quedan/.test(z.msg.es) && (await q1(`select intentos as n from delivery_codes where operation_id = $1::bigint`, [o.id])).n === 1, `uno que no es queda contado (${z.msg?.es})`);
  z = await PED.cambiarPaso(B, o.number, 'entregado', DU, undefined, { recoge: { codigo: cod } }); o = await X.op(o.number); ok(z.ok && o.status === 'done' && o.details.recogido_con === 'codigo', 'con el suyo se entrega');
  r = await F.apartarFogon(G[8], { venta: V.v, hora: V.h[1], lineas: una(V.p.Vainilla) }); b = await X.pagar(F, G[8], r.apartado); o = await X.op(b.numero); await hoy(o.id);
  for (let i = 0; i < 12; i++) z = await PED.cambiarPaso(B, o.number, 'entregado', DU, undefined, { recoge: { codigo: '0000' } });
  const c8 = (await q1(`select cliente from delivery_codes where operation_id = $1::bigint`, [o.id])).cliente; z = await PED.cambiarPaso(B, o.number, 'entregado', DU, undefined, { recoge: { codigo: c8 } }); ok(!z.ok && z.codigo === 'agotado', 'los intentos se acaban y ni el bueno sirve');

  console.log('El negocio arma, publica y cambia su venta');
  const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [B])).id;
  const item = async (es, x = {}) => (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, tax_class, channels, stock_mode, stock_left, stock_par, age_min, in_store_only) values ($1, 'menu', $2::bigint, $3::jsonb, 1200, 0, $4, '{pick}', 'qty', 5, 5, $5::int, $5::int > 0) returning id::text`, [B, sec, JSON.stringify({ es, en: es }), x.clase === undefined ? 'exento' : x.clase, x.edad ?? 0])).id;
  const CON = await item('Concha'), ORE = await item('Oreja'), CAJ = await item('Caja'), VINO = await item('Vino', { edad: 21 }), SIN = await item('Sin tasa', { clase: null });
  const d3 = (await q1(`select ((now() at time zone 'America/New_York')::date + 3)::text as d, (now() at time zone 'America/New_York')::date::text as h`));
  const base = { titulo: { es: 'Pan del sábado', en: 'Saturday bread' }, abre: { d: '2026-01-01', h: '10:00' }, cierra: { d: d3.d, h: '08:00' }, dias: [{ fecha: d3.d, desde: '18:00', hasta: '01:00', capHora: 5 }], grupos: [{ k: 'm', nombre: { es: 'Masa', en: 'Dough' }, hay: 30 }],
    productos: [{ item: CAJ, hay: 4, precio: 3000, piezas: 6, sabores: [CON, ORE] }, { item: CON, hay: 20, grupo: 'm' }, { item: ORE, hay: 20, grupo: 'm', suelto: false }] };
  ok(!(await PAN.guardarBorrador(B, DU, null, { ...base, productos: [{ item: VINO, hay: 3 }] })).ok, '9 · con alcohol no entra');
  await db.query(`update items set template_id = (select id from service_templates where module = 'menu' and tax_class is null limit 1) where id = $1::bigint`, [SIN]);
  z = await PAN.guardarBorrador(B, DU, null, { ...base, productos: [{ item: SIN, hay: 3 }] }); ok(!z.ok && /impuesto/.test(z.msg.es), 'sin tasa no se vende');
  z = await PAN.guardarBorrador(B, DU, null, { ...base, dias: [{ fecha: '2027-12-01', desde: '10:00', hasta: '12:00' }] }); ok(!z.ok && /60 días/.test(z.msg.es), 'más de 60 días, no');
  z = await PAN.guardarBorrador(B, DU, null, { ...base, titulo: { es: 'Llama 704-555-0100', en: '' } }); ok(!z.ok && /tel[eé]fonos/.test(z.msg.es), 'el nombre no lleva teléfonos');
  z = await PAN.guardarBorrador(B, DU, null, base); ok(z.ok, `guarda el borrador (${JSON.stringify(z)})`); const W = z.id;
  z = await PAN.guardarBorrador(B, DU, W, { ...base, titulo: { es: 'Pan dulce', en: '' } }); ok(z.ok && z.id === W, 'y lo cambia entero');
  ok(!(await F.apartarFogon(U, { venta: W, hora: '1', lineas: una('1') })).ok, 'un borrador no se vende');
  const otro = await X.negocio(); ok(!(await PAN.publicarVenta(otro.id, otro.du, W)).ok, '8 · otro negocio no la toca');
  z = await PAN.publicarVenta(B, DU, W); ok(z.ok && /^[0-9a-f]{18}$/.test(z.enlace), `publicada (${JSON.stringify(z)})`);
  ok(!(await PAN.guardarBorrador(B, DU, W, base)).ok, 'publicada ya no se reescribe');
  const PW = await F.productosDe(db, W), HW = await F.horasDe(db, W), de = (n) => PW.find((p) => p.nombre.es === n).id, gr = PW.find((p) => p.grupo).grupo;
  ok(!(await F.apartarFogon(U, { venta: W, hora: HW[0].id, lineas: una(de('Oreja')) })).ok, 'lo que solo va en caja no se pide suelto');
  const quien = G.slice(9, 14), nums = [];
  for (const [i, u] of quien.entries()) { r = await F.apartarFogon(u, { venta: W, hora: HW[i].id, lineas: una(de('Concha'), 2) }); b = await X.pagar(F, u, r.apartado); if (!b.ok) console.log(r, b); nums.push(b.numero); }
  ok((await q1(`select stock_left as n from items where id = $1::bigint`, [CON])).n === 5, '5 · el inventario de hoy no baja');
  z = await PAN.cambiarVenta(B, DU, W, { productos: [{ id: de('Concha'), hay: 9 }] }); ok(!z.ok && /menos de lo que ya/.test(z.msg.es), 'no baja de lo vendido');
  ok((await PAN.cambiarVenta(B, DU, W, { productos: [{ id: de('Concha'), hay: 10 }], grupos: [{ id: gr, hay: 40 }], topePersona: 4 })).ok && (await F.productosDe(db, W)).find((p) => p.id === de('Concha')).quedan === 0, 'sí hasta lo vendido');
  ok((await PAN.cerrarVenta(B, DU, W)).ok && !(await F.apartarFogon(U, { venta: W, hora: HW[6].id, lineas: una(de('Caja')) })).ok && (await PAN.publicarVenta(B, DU, W)).ok, 'cerrar deja de recibir y se puede volver a abrir');

  console.log('4 · Cancelar la venta con pedidos cobrados, cortándola a mitad');
  await F.apartarFogon(G[15], { venta: W, hora: HW[6].id, lineas: [{ p: de('Caja'), q: 1, s: [{ p: de('Oreja'), q: 6 }] }] });
  const dev = PAS.pasarela.devolver.bind(PAS.pasarela); let nd = 0;
  PAS.pasarela.devolver = async (...a) => { nd++; if (nd >= 3) throw new Error('se cortó'); return dev(...a); };
  z = await PAN.cancelarVenta(B, DU, W, { motivo: 'agotado' }).catch((x) => ({ ok: false, x: String(x) })); PAS.pasarela.devolver = dev;
  ok(!(await F.apartarFogon(U, { venta: W, hora: HW[6].id, lineas: una(de('Caja')) })).ok, 'desde que se marca, nadie más entra');
  await PAN.terminarVentasCanceladas(); await PAN.terminarVentasCanceladas(); await L('cobros').barrerDevolucionesPago(); await PAN.cancelarVenta(B, DU, W, { motivo: 'agotado' });
  // 27 dic · El proceso murió entre cancelar y avisar: el pedido ya no está en pie y a quien pagó nadie le dijo. El barrido lo termina, una vez y sin devolver otra vez.
  { const x = await q1(`select o.id::text, o.user_id::text as uid, (select count(*)::int from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id) as dev from operations o join fogon_apartados a on a.operation_id = o.id where a.fogon_id = $1::bigint and o.status = 'cancelled' and o.cancelled_by = 'business' order by o.id limit 1`, [W]);
    const n = async () => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = any(array['enc_cx_neg', 'fog_cx_neg', 'ape_cx_neg'])`, [x.uid])).n, a0 = await n(), k = `enc_cx_neg:${x.id}:${x.uid}`;
    const teniaMarca = (await q1(`select count(*)::int as n from notif_once where key = $1`, [k])).n;
    const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`delete from notif_once where key = $1`, [k]); await c.query(`update operations set cancelled_at = cancelled_at + interval '1 millisecond' where id = $1::bigint`, [x.id]); await c.query('commit'); } finally { c.release(); }
    await PAN.terminarVentasCanceladas(); const enSeguida = await n(); // recién cancelado: lo está diciendo quien canceló
    const c2 = await db.connect(); try { await c2.query('begin'); await c2.query('set local session_replication_role = replica'); await c2.query(`update fogones set cancelada_at = cancelada_at - interval '5 minutes' where id = $1::bigint`, [W]); await c2.query(`update operations set cancelled_at = cancelled_at - interval '3 minutes' where id = $1::bigint`, [x.id]); await c2.query('commit'); } finally { c2.release(); }
    await PAN.terminarVentasCanceladas(); await PAN.terminarVentasCanceladas(); const dev = (await q1(`select count(*)::int as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint`, [x.id])).n;
    ok(teniaMarca === 1 && enSeguida === a0 && await n() === a0 + 1 && dev === x.dev, `el aviso que se perdió sale una vez, y no se devuelve de nuevo (${JSON.stringify([teniaMarca, a0, enSeguida, await n(), x.dev, dev])})`); }

  await db.query(`update refunds set created_at = created_at - interval '10 minutes' where status = 'pending' and payment_id in (select p.id from payments p join operations o on o.id = p.operation_id where o.business_id = $1)`, [B]).catch(() => 0); await L('cobros').barrerDevolucionesPago();
  const fin = []; for (const n of nums) fin.push(await X.op(n));
  ok(fin.every((x) => x.status === 'cancelled' && x.devuelto === x.cobrado), `los ${nums.length}, cancelados y devueltos enteros (${fin.map((x) => `${x.status}:${x.devuelto}/${x.cobrado}`).join(' ')})`);
  const dd = await q1(`select count(*)::int as n, count(distinct r.payment_id)::int as d from refunds r join payments p on p.id = r.payment_id where p.operation_id = any($1::bigint[]) and r.status <> 'failed'`, [fin.map((x) => x.id)]); ok(dd.n === nums.length && dd.d === nums.length, `una devolución por pedido (${dd.n})`);
  const Z = await X.cuentas(W); ok(Object.values(Z.p).every((x) => x === '0/0') && Z.h.a === 0 && Z.h.v === 0, `y todo vuelve a cero, también los carritos (${JSON.stringify(Z.p)})`);
});
