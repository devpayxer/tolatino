// F-3 (LG) · Lo de los casos con pedidos dentro (1417): antes de abrir, el reloj vencido, avisar a quienes pidieron, cancelar con mensaje y el pedido a mano con su total. Contra la base y el simulador de pagos. Corre dos veces seguidas.
// Escribe ✓ o ✗ por comprobación (pruebas/fogon/comun.cjs).
// Uso: node pruebas/e2e/fogon-f3-avisar.cjs
const X = require('../fogon/comun.cjs')();
const { ok, db, q1, L } = X;
X.correr(async () => {
  const F = L('fogon'), K = L('fogon-cliente'), P = L('fogon-panel-lee'), A = L('fogon-avisar'), E = L('fogon-enlace'), V0 = L('fogon-panel');
  const G = []; for (let i = 0; i < 4; i++) G.push(await X.persona(`V${i}`));
  const [U, W, C, D] = G, N = await X.negocio(), O = await X.negocio(), B = N.id, DU = N.du;
  const enl = async (v) => (await q1(`select enlace from fogones where id = $1::bigint`, [v])).enlace;
  const av = async (u) => (await db.query(`select body, href from notifications where user_id = $1::uuid and tpl = 'fog_aviso' order by id`, [u])).rows;
  const compra = async (u, V, e, p, q, h) => { let r = await K.ponerCesta(u, e, [{ p: V.p[p], q }]); if (!r.ok) throw new Error(r.msg.es); r = await K.elegirHoraFogon(u, e, { hora: V.h[h] }); if (!r.ok) throw new Error(r.msg.es); const g = await K.pagoFogon(u, e), z = await X.pagar(F, u, g.apartado); if (!z.ok) throw new Error(z.msg.es); return { ...z, total: g.carrito.cuenta.total }; };

  console.log('Antes de abrir');
  let V = await X.venta(B, { Pan: { hay: 6 }, Flan: { hay: 5 } }, { capHora: 4 }), e = await enl(V.v);
  const fechas = await q1(`select abre_at, cierra_at from fogones where id = $1::bigint`, [V.v]);
  await db.query(`update fogones set abre_at = now() + interval '1 hour' where id = $1::bigint`, [V.v]);
  let v = await K.ventaVista(e, U); ok(v.estado === 'programada' && v.previo.quedan && v.productos.length === 2 && v.productos.some((p) => p.quedan === 6), 'enseña lo que habrá');
  await db.query(`update fogones set antes_quedan = false, antes_hora = false where id = $1::bigint`, [V.v]); v = await K.ventaVista(e, U); ok(!v.horario.length && v.productos.every((p) => p.quedan === 0) && !v.previo.quedan, 'lo que el negocio no deja ver no viaja');
  await db.query(`update fogones set antes_menu = false where id = $1::bigint`, [V.v]); v = await K.ventaVista(e, U); ok(!v.productos.length && !v.secciones.length, 'ni el menú'); ok(!(await K.ponerCesta(U, e, [{ p: V.p.Pan, q: 1 }])).ok, 'y todavía no se compra');
  ok(!v.avisame && await K.ponerAvisame(U, e, true) && (await K.ventaVista(e, U)).avisame, 'queda apuntado para cuando abra'); await K.ponerAvisame(U, e, false);
  await db.query(`update fogones set abre_at = $2, antes_menu = true, antes_quedan = true, antes_hora = true where id = $1::bigint`, [V.v, fechas.abre_at]);

  console.log('Se acabó el reloj');
  ok(await K.vencidoFogon(U, e) === null, 'sin carrito, nada'); await K.ponerCesta(U, e, [{ p: V.p.Pan, q: 2, nota: 'Sin sal' }, { p: V.p.Flan, q: 1 }]); ok(await K.vencidoFogon(U, e) === null, 'con el carrito vivo, nada');
  await db.query(`update fogon_apartados set expires_at = now() - interval '1 second' where fogon_id = $1::bigint and user_id = $2::uuid and status = 'held'`, [V.v, U]); await F.vencerFogon({ venta: V.v });
  await db.query(`update fogon_productos set off = true where id = $1::bigint`, [V.p.Flan]);
  let z = await K.vencidoFogon(U, e); ok(z.lineas.length === 2 && z.lineas[0].caben === 2 && z.lineas[1].caben === 0 && z.entra.length === 1 && !JSON.stringify(z).includes('Sin sal'), 'dice qué queda y qué se agotó; su nota ya se borró');
  ok(await K.vencidoFogon(W, e) === null, 'otra persona no lo ve'); await db.query(`update fogon_productos set off = false where id = $1::bigint`, [V.p.Flan]);
  let r = await K.ponerCesta(U, e, z.entra); ok(r.ok && r.cesta.lineas.length === 1 && await K.vencidoFogon(U, e) === null, 'vuelve a apartar lo que queda'); const pg = await K.pagoFogon(U, e); ok(z.cuenta.total === pg.carrito.cuenta.total && z.cuenta.tax === pg.carrito.cuenta.tax, `la cuenta que se enseña es la que se cobra (${z.cuenta.total})`);
  await K.ponerCesta(U, e, []);

  console.log('Avisar');
  const a = await compra(U, V, e, 'Pan', 1, 0), b = await compra(W, V, e, 'Pan', 1, 1); await compra(W, V, e, 'Flan', 1, 0);
  let d = await A.avisarDatos(B, V.v); ok(d.quienes.length === 3 && new Set(d.quienes.map((q) => q.p)).size === 2 && d.quedan === 5 && !JSON.stringify(d).includes(U), 'cuenta pedidos y personas, sin decir quiénes'); ok(await A.avisarDatos(O.id, V.v) === null, 'otro negocio, nada');
  const dia = d.quienes[0].dia, hora = d.quienes.find((q) => q.horaId === V.h[1]).horaId, T = 'Toca el timbre de atrás. Tu hora sigue igual.';
  ok(!(await A.avisarVenta(O.id, O.du, { venta: V.v, texto: T })).ok, 'otro negocio no avisa'); ok(!(await A.avisarVenta(B, DU, { venta: V.v, texto: 'Llámame al 570 555 0199' })).ok && !(await A.avisarVenta(B, DU, { venta: V.v, texto: 'Hola' })).ok, 'ni teléfonos ni un texto vacío');
  ok(!(await A.avisarVenta(B, DU, { venta: V.v, domicilio: true, texto: T })).ok, 'a un grupo sin nadie, no'); ok(!(await A.avisarVenta(B, DU, { venta: V.v, hora, texto: T })).ok, 'una hora sin su día, no');
  r = await A.avisarVenta(B, DU, { venta: V.v, dia, hora, texto: T }); ok(r.ok && r.personas === 1 && (await av(W)).length === 1 && !(await av(U)).length, 'a una hora: solo a quien recoge a esa hora');
  ok((await av(W))[0].body.includes(T) && (await av(W))[0].href === `/pedido/${b.numero}`, 'con el texto y su pedido');
  r = await A.avisarVenta(B, DU, { venta: V.v, texto: T }); ok(r.ok && r.personas === 2 && (await av(W)).length === 2 && (await av(U)).length === 1, 'a todos: una vez a cada persona aunque tenga dos pedidos');
  const id = (await q1(`select max(id)::text as id from fogon_avisos where fogon_id = $1::bigint`, [V.v])).id; await db.query(`alter table fogon_avisos disable trigger fogon_avisos_antes`); await db.query(`update fogon_avisos set enviado_at = null, created_at = now() - interval '5 minutes' where id = $1::bigint`, [id]); await db.query(`alter table fogon_avisos enable trigger fogon_avisos_antes`);
  await A.barrerAvisosFogon(); ok((await av(W)).length === 2 && (await q1(`select enviado_at is not null as si from fogon_avisos where id = $1::bigint`, [id])).si, 'uno cortado se termina sin repetirle a nadie');
  const M = await Promise.all([1, 2, 3, 4, 5].map(() => A.avisarVenta(B, DU, { venta: V.v, texto: T }))); ok(M.filter((x) => x.ok).length === 3 && M.some((x) => !x.ok && /Hasta 5/.test(x.msg.es)), 'cinco a la vez no pasan del tope');
  ok(await db.query(`delete from fogon_avisos where id = $1::bigint`, [id]).then(() => false, () => true) && await db.query(`update fogon_avisos set texto = 'otra cosa' where id = $1::bigint`, [id]).then(() => false, () => true), 'un aviso no se borra ni se cambia');

  console.log('Pedido a mano');
  const m = await P.manoDatos(B, V.v); ok(m.productos.length === 2 && m.horas.length > 1 && !m.enlaces.length && await P.manoDatos(O.id, V.v) === null, 'lo que se puede vender y sus horas');
  r = await E.crearPedidoAMano(B, DU, { venta: V.v, hora: V.h[1], lineas: [{ p: V.p.Pan, q: 1 }], horas: 2, para: 'Doña Rosa' }); const ve = await E.verEnlace(r.enlace); ok(r.ok && r.total > 0 && ve.total === r.total && ve.enlace === e && !JSON.stringify(ve).includes('Rosa') && (await P.manoDatos(B, V.v)).enlaces[0].para === 'Doña Rosa', `con 2 horas y su total (${r.total}); el enlace no enseña el nombre`);
  await E.tomarEnlace(C, r.enlace); const pc = await K.pagoFogon(C, e); ok(pc.elegida === V.h[1] && pc.carrito.cuenta.total === r.total, 'quien lo toma paga eso mismo');

  console.log('Cancelar la venta');
  const k = await P.cancelarDatos(B, V.v), suma = await q1(`select sum(o.total_cents)::int as n from operations o join fogon_apartados a on a.operation_id = o.id where a.fogon_id = $1::bigint`, [V.v]); ok(k.pedidos === 3 && k.devuelve === suma.n && k.devuelve > a.total && await P.cancelarDatos(O.id, V.v) === null, `dice cuántos y cuánto (${k.pedidos}, ${k.devuelve})`);
  ok(!(await V0.cancelarVenta(O.id, O.du, V.v, { motivo: 'cierre' })).ok && !(await V0.cancelarVenta(B, DU, V.v, { motivo: 'cierre', mensaje: 'Escríbeme a x@y.com' })).ok && (await F.ventaDe(db, { id: V.v })).estado === 'abierta', 'otro negocio, o con un correo en el mensaje: no se cancela nada');
  const antes = (await av(U)).length; r = await V0.cancelarVenta(B, DU, V.v, { motivo: 'cierre', mensaje: 'Se fue la luz en la cocina. Perdona.' }); ok(r.ok && r.pedidos === 3 && r.faltan === 0, `cancela y no falta ninguno (${r.ok ? r.faltan : r.msg.es})`);
  const mia = await av(U); ok(mia.length === antes + 1 && mia.at(-1).body.includes('Se fue la luz'), 'les llega su mensaje');
  const dv = await q1(`select coalesce(sum(r.amount_cents), 0)::int as n, count(*)::int as c from refunds r join payments y on y.id = r.payment_id join fogon_apartados a on a.operation_id = y.operation_id where a.fogon_id = $1::bigint`, [V.v]); ok(dv.c === 3 && dv.n === k.devuelve, `vuelve exactamente lo que dijo (${dv.n})`);
  ok((await q1(`select status as s from fogon_apartados where fogon_id = $1::bigint and user_id = $2::uuid order by created_at desc limit 1`, [V.v, C])).s === 'released', 'y el enlace sin pagar se suelta'); ok(await A.avisarDatos(B, V.v) === null && await K.vencidoFogon(D, e) === null, 'ya cancelada, no se avisa');
}).catch((e) => { console.error(e); process.exit(1); });
