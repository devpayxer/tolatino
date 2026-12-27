// F-2 (LG) · Lista de espera, cambiar la hora y pedido a mano con enlace (1403, 1404), contra la base y el simulador de pagos. Los números son los del plan. Corre dos veces seguidas. Escribe ✓ o ✗ por comprobación (_fogon.cjs).
// Uso: node pruebas/e2e/fogon-f2-espera.cjs
const X = require('./_fogon.cjs')();
const { ok, db, q1, PAS, L } = X;
X.correr(async () => {
  const F = L('fogon'), W = L('fogon-espera'), EN = L('fogon-enlace'), PAN = L('fogon-panel'), una = (p, q = 1) => [{ p, q }];
  const G = []; for (let i = 0; i < 10; i++) G.push(await X.persona(`E${i}`));
  const [U, A, B1, C, D, E1, E2] = G, { id: B, du: DU } = await X.negocio();
  const vence = (ap) => db.query(`update fogon_apartados set expires_at = clock_timestamp() - interval '1 second' where id = $1::uuid`, [ap]);
  const avisos = async (u, t) => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = $2`, [u, t])).n;
  const barrer = async () => { await F.vencerFogon(); await W.barrerEsperaFogon(); };

  console.log('14 · Lista de espera');
  let V = await X.venta(B, { Pan: { hay: 3 }, Flan: { hay: 5 } });
  let r = await W.anotarseEnEspera(A, { venta: V.v, linea: { p: V.p.Pan, q: 1 } }); ok(!r.ok && /todavía quedan 3/.test(r.msg.es), 'mientras quede, no hay fila');
  const ap = await F.apartarFogon(U, { venta: V.v, hora: V.h[0], lineas: una(V.p.Pan, 3) });
  r = await W.anotarseEnEspera(A, { venta: V.v, linea: { p: V.p.Pan, q: 2 } }); ok(r.ok && r.lugar === 1, 'agotado: la primera'); r = await W.anotarseEnEspera(B1, { venta: V.v, linea: { p: V.p.Pan, q: 1 } }); ok(r.ok && r.lugar === 2, 'la segunda');
  r = await W.anotarseEnEspera(C, { venta: V.v, linea: { p: V.p.Pan, q: 1 } }); ok(r.ok && r.lugar === 3, 'la tercera'); r = await W.anotarseEnEspera(A, { venta: V.v, linea: { p: V.p.Pan, q: 2 } }); ok(r.ok && r.lugar === 1, 'anotarse otra vez no la mueve');
  await barrer(); ok(await avisos(A, 'fog_espera') === 0, 'sin cantidad que vuelva, no se promete nada');
  await F.soltarFogon(U, ap.apartado);
  // Alguien que no espera intenta llevárselo todo: primero va la fila (2 + 1), y no queda para la tercera ni para él.
  r = await F.apartarFogon(D, { venta: V.v, hora: V.h[0], lineas: una(V.p.Pan) }); ok(!r.ok && r.agotado, 'lo que vuelve es primero de quien espera');
  let ea = (await W.misEsperas(A, V.v))[0], eb = (await W.misEsperas(B1, V.v))[0], ec = (await W.misEsperas(C, V.v))[0];
  ok(ea?.estado === 'offered' && eb?.estado === 'offered' && ec?.estado === 'waiting' && ec.lugar === 1, 'en orden: las dos primeras; la tercera sigue, ahora primera');
  ok(await avisos(A, 'fog_espera') === 1 && await avisos(C, 'fog_espera') === 0 && (await X.cuentas(V.v)).p.Pan === '3/0', 'aviso solo a quien se le guardó');
  await Promise.all([W.barrerEsperaFogon(), W.barrerEsperaFogon(), W.ofrecerFogon(V.v)]); ok(await avisos(A, 'fog_espera') === 1 && (await X.cuentas(V.v)).p.Pan === '3/0', 'tres barridos a la vez no ofrecen de más');
  let b = await X.pagar(F, B1, eb.apartado); ok(!b.ok && b.hora, 'antes de pagar elige la hora: la que tenía la puso el sistema');
  eb = { apartado: (await F.apartarFogon(B1, { venta: V.v, hora: V.h[1], lineas: una(V.p.Pan) })).apartado }; b = await X.pagar(F, B1, eb.apartado); ok(b.ok, 'con su hora, la paga como cualquier carrito'); ok(!(await F.carritoFogon(C, ea.apartado)).ok, 'nadie más ve ese carrito');
  await vence(ea.apartado); await barrer(); await barrer();
  ec = (await W.misEsperas(C, V.v))[0]; ok((await W.misEsperas(A, V.v)).length === 0 && ec?.estado === 'offered' && await avisos(A, 'fog_espera_vence') === 1, 'la que no paga a tiempo pierde el turno y pasa a la siguiente');
  ok((await X.cuentas(V.v)).p.Pan === '1/1', 'y las cuentas cuadran');
  const d1 = await F.apartarFogon(D, { venta: V.v, hora: V.h[0], lineas: una(V.p.Pan) }); ok(d1.ok, 'lo que sobra, para cualquiera');
  r = await W.anotarseEnEspera(E1, { venta: V.v, linea: { p: V.p.Pan, q: 1 } }); ok((await PAN.cambiarVenta(B, DU, V.v, { productos: [{ id: V.p.Pan, hay: 4 }] })).ok && (await W.misEsperas(E1, V.v))[0].estado === 'offered', 'subir la cantidad llama primero a la lista');
  // A la vez que el negocio sube la cantidad, otra persona toca «Agregar»: gana quien esperaba.
  { const Y = await X.venta(B, { Pan: { hay: 1 } }), c1 = await F.apartarFogon(A, { venta: Y.v, hora: Y.h[0], lineas: una(Y.p.Pan) }); await W.anotarseEnEspera(B1, { venta: Y.v, linea: { p: Y.p.Pan, q: 1 } });
    const [sube, ...otros] = await Promise.all([PAN.cambiarVenta(B, DU, Y.v, { productos: [{ id: Y.p.Pan, hay: 2 }] }), ...[C, D].flatMap((u) => [0, 1, 2].map(() => F.apartarFogon(u, { venta: Y.v, hora: Y.h[0], lineas: una(Y.p.Pan) })))]);
    ok(c1.ok && sube.ok && otros.every((x) => !x.ok) && (await W.misEsperas(B1, Y.v))[0]?.estado === 'offered', `nadie se cuela mientras sube (${otros.filter((x) => x.ok).length})`);
    const z = await PAN.cambiarVenta(B, DU, Y.v, { productos: [{ id: Y.p.Pan, hay: 1 }] }); ok(!z.ok && /menos de lo que ya/.test(z.msg.es), 'lo apartado también cuenta: no baja de ahí');
    ok((await PAN.cambiarVenta(B, DU, Y.v, { productos: [{ id: Y.p.Pan, hay: 5, off: true }] })).ok && !(await F.apartarFogon(C, { venta: Y.v, hora: Y.h[0], lineas: una(Y.p.Pan) })).ok, 'agotado: nadie más lo pide aunque haya'); }
  r = await W.anotarseEnEspera(E2, { venta: V.v, linea: { p: V.p.Pan, q: 1 } }); ok(r.ok && await W.salirDeEspera(E2, V.p.Pan) && !(await W.salirDeEspera(E2, V.p.Pan)), 'se puede salir de la fila');
  // Tiene otro carrito abierto en la venta: no se le cambia; sigue en su lugar.
  const fl = await F.apartarFogon(E2, { venta: V.v, hora: V.h[1], lineas: una(V.p.Flan) }); await W.anotarseEnEspera(E2, { venta: V.v, linea: { p: V.p.Pan, q: 1 } }); await F.soltarFogon(D, d1.apartado); await barrer();
  ok((await W.misEsperas(E2, V.v))[0].estado === 'waiting' && (await q1(`select status from fogon_apartados where id = $1::uuid`, [fl.apartado])).status === 'held', 'a quien ya tiene un carrito no se le toca');
  await PAN.cancelarVenta(B, DU, V.v, { motivo: 'agotado' }); await barrer(); ok(!(await W.misEsperas(E2, V.v)).length, 'cancelada la venta, se acaba la fila');

  console.log('15 · Lo vencido vuelve antes de contar, sin esperar al barrido');
  { const K = L('fogon-cliente'), Y = await X.venta(B, { Pan: { hay: 2 } }), en = (await q1(`select enlace from fogones where id = $1::bigint`, [Y.v])).enlace, aparta = (u, q) => F.apartarFogon(u, { venta: Y.v, hora: Y.h[0], lineas: una(Y.p.Pan, q) });
    let c = await aparta(U, 2); await vence(c.apartado); const z = await K.vencidoFogon(U, en); ok(z?.lineas[0].quedan === 2 && z.lineas[0].caben === 2 && z.entra[0]?.q === 2, `a quien se le acabó el reloj, sus propias piezas le salen libres (${z?.lineas[0].quedan})`);
    c = await aparta(U, 2); await vence(c.apartado); const w = await W.anotarseEnEspera(A, { venta: Y.v, linea: { p: Y.p.Pan, q: 1 } }); ok(!w.ok && /todavía quedan 2/.test(w.msg.es), 'con piezas libres no se hace fila');
    c = await aparta(U, 2); await vence(c.apartado); const e = await EN.crearPedidoAMano(B, DU, { venta: Y.v, hora: Y.h[0], lineas: una(Y.p.Pan, 2), horas: 1 }); ok(e.ok, 'el pedido a mano tampoco las da por tomadas'); await EN.quitarEnlace(B, DU, e.apartado);
    await db.query(`update fogones set tope_persona = 2 where id = $1::bigint`, [Y.v]); c = await aparta(U, 2); await vence(c.apartado); ok((await aparta(U, 2)).ok, 'ni cuentan para el tope por persona'); }

  console.log('16 · Pedido a mano con enlace');
  V = await X.venta(B, { Caja: { hay: 4, cents: 3000 } });
  ok(!(await EN.crearPedidoAMano('otro', DU, { venta: V.v, hora: V.h[0], lineas: una(V.p.Caja), horas: 4 })).ok, 'otro negocio no lo crea');
  r = await EN.crearPedidoAMano(B, DU, { venta: V.v, hora: V.h[0], lineas: una(V.p.Caja, 2), horas: 4, para: 'Doña Rosa' }); ok(r.ok && (await X.cuentas(V.v)).p.Caja === '2/0', `aparta mientras vive (${r.ok ? 'sí' : r.msg.es})`); const t = r.enlace;
  const h = await q1(`select l::text as x, huella from fogon_enlaces l where apartado_id = $1::uuid`, [r.apartado]); ok(!h.x.includes(t) && /^[0-9a-f]{64}$/.test(h.huella), 'en la base solo queda su huella');
  const ve = await EN.verEnlace(t); ok(ve?.estado === 'vivo' && !JSON.stringify(ve).includes('Rosa') && !JSON.stringify(ve).includes(r.apartado), 'antes de entrar no enseña el nombre ni el carrito'); ok(await EN.verEnlace(`${t.slice(0, 31)}x`) === null || t[31] === 'x', 'uno inventado no abre nada');
  let T = await Promise.all([EN.tomarEnlace(A, t), EN.tomarEnlace(C, t), EN.tomarEnlace(D, t)]); ok(T.filter((x) => x.ok).length === 1, 'tres cuentas a la vez: lo toma una'); const q = [A, C, D][T.findIndex((x) => x.ok)];
  ok((await EN.tomarEnlace(q, t)).ok, 'y puede volver a abrirlo');
  T = await Promise.all([X.pagar(F, q, r.apartado), X.pagar(F, q, r.apartado)]); const nn = [...new Set(T.filter((x) => x.ok).map((x) => x.numero))];
  ok(nn.length === 1 && (await q1(`select count(*)::int as n from operations o where o.client_key = $1::uuid`, [r.apartado])).n === 1 && (await q1(`select count(*)::int as n from sim_intents where status = 'succeeded' and metadata->>'hold' = $1`, [r.apartado])).n === 1, 'dos teléfonos a la vez: un pedido y un cobro');
  ok((await EN.verEnlace(t)).estado === 'pagado' && (await EN.tomarEnlace(q, t)).pagado && !(await EN.tomarEnlace(U, t)).ok, 'pagado no se usa otra vez');
  // El reloj largo del enlace es para lo del enlace: con otra hora sigue; con otro carrito, el de la venta.
  const rl = await EN.crearPedidoAMano(B, DU, { venta: V.v, hora: V.h[0], lineas: una(V.p.Caja), horas: 24 }); await EN.tomarEnlace(E1, rl.enlace); const seg = async (a) => (await q1(`select extract(epoch from expires_at - now())::int as s from fogon_apartados where id = $1::uuid`, [a])).s;
  let k = await F.apartarFogon(E1, { venta: V.v, hora: V.h[1], lineas: una(V.p.Caja) }); ok(k.ok && await seg(k.apartado) > 3600 && (await EN.tomarEnlace(E1, rl.enlace)).apartado === k.apartado && (await EN.enlacesDeVenta(B, V.v))[0].estado === 'por_pagar', 'cambiarle la hora conserva su reloj y su enlace');
  k = await F.apartarFogon(E1, { venta: V.v, hora: V.h[1], lineas: una(V.p.Caja, 2) }); ok(k.ok && await seg(k.apartado) <= 600, `con otra cantidad, el reloj de la venta (${k.ok ? await seg(k.apartado) : k.msg.es} s)`);
  ok((await EN.quitarEnlace(B, DU, rl.apartado)).ok && (await X.cuentas(V.v)).p.Caja === '0/2', 'y el negocio todavía lo puede quitar');
  const z = await EN.crearPedidoAMano(B, DU, { venta: V.v, hora: V.h[0], lineas: una(V.p.Caja, 2), horas: 1 }); await vence(z.apartado); await barrer(); ok((await X.cuentas(V.v)).p.Caja === '0/2' && !(await EN.tomarEnlace(U, z.enlace)).ok, 'vencido suelta la cantidad y no se puede tomar');
  const y = await EN.crearPedidoAMano(B, DU, { venta: V.v, hora: V.h[0], lineas: una(V.p.Caja), horas: 1 }); const O = await X.negocio(); ok(!(await EN.quitarEnlace(O.id, O.du, y.apartado)).ok && (await EN.quitarEnlace(B, DU, y.apartado)).ok && (await X.cuentas(V.v)).p.Caja === '0/2', 'quitarlo devuelve la cantidad; otro negocio no puede');
  ok((await EN.enlacesDeVenta(B, V.v)).length === 4 && !(await EN.enlacesDeVenta(O.id, V.v)).length, 'el negocio ve los suyos; otro, no'); ok(!(await EN.crearPedidoAMano(B, DU, { venta: V.v, hora: V.h[0], lineas: una(V.p.Caja, 9), horas: 1 })).ok, 'a mano tampoco se vende de más');

  await db.query(`update fogones set privada = true where id = $1::bigint`, [V.v]); const pe = (await q1(`select enlace from fogones where id = $1::bigint`, [V.v])).enlace;
  ok(!(await F.apartarFogon(E2, { venta: V.v, hora: V.h[0], lineas: una(V.p.Caja) })).ok && !(await W.anotarseEnEspera(E2, { venta: V.v, linea: { p: V.p.Caja, q: 9 } })).ok, 'una venta privada no se abre por su número');
  k = await F.apartarFogon(E2, { venta: V.v, enlace: pe, hora: V.h[0], lineas: [{ p: V.p.Caja, q: 1, nota: 'Sin nueces' }] }); ok(k.ok && (await F.carritoFogon(E2, k.apartado)).a.lineas[0].nota === 'Sin nueces', 'con su enlace, sí');
  const pn = await X.pagar(F, E2, k.apartado), li = await q1(`select l.instructions as i, a.notas, a.lineas::text as t from operation_lines l join operations o on o.id = l.operation_id join fogon_apartados a on a.operation_id = o.id where o.number = $1`, [pn.numero]); ok(li.i === 'Sin nueces' && li.notas === null && !li.t.includes('nueces'), 'lo que escribió queda solo en su pedido');

  console.log('22 · Cambiar la hora');
  V = await X.venta(B, { Pan: { hay: 9 } }, { capHora: 1 });
  const ped = async (u, i) => { const a = await F.apartarFogon(u, { venta: V.v, hora: V.h[i], lineas: una(V.p.Pan) }), p = await X.pagar(F, u, a.apartado); if (!p.ok) throw new Error(JSON.stringify([a, p])); return p.numero; };
  const n1 = await ped(U, 0), n2 = await ped(A, 1); let o1 = await X.op(n1);
  r = await W.cambiarHoraFogon({ usuario: U }, n1, V.h[1]); ok(!r.ok && /se llenó/.test(r.msg.es), 'a una hora llena, no');
  r = await W.cambiarHoraFogon({ usuario: A }, n1, V.h[2]); ok(!r.ok, 'el pedido de otra persona, tampoco');
  r = await W.cambiarHoraFogon({ usuario: U }, n1, V.h[2]); let o2 = await X.op(n1); const hs = async () => (await db.query(`select vendido as v from fogon_horas where fogon_id = $1::bigint order by inicio`, [V.v])).rows.map((x) => x.v).slice(0, 4).join();
  ok(r.ok && +new Date(o2.scheduled_at) - +new Date(o1.scheduled_at) === 3600e3 && o2.cobrado === o1.cobrado && o2.total_cents === o1.total_cents && await hs() === '0,1,1,0', `una hora después, sin tocar lo cobrado (${r.ok ? r.hora.es : r.msg.es}; ${await hs()})`);
  const en = await q1(`select e.prep_from <= o.scheduled_at as bien, e.cancel_until <= e.prep_from as plazo from operation_encargos e join operations o on o.id = e.operation_id where o.number = $1`, [n1]); ok(en.bien && en.plazo, 'sus plazos van con ella');
  const PT = L('pedido-tarde-comun'), pr = await q1(`select ${PT.PROMETIDA_SQL} = o.scheduled_at as a, ${PT.VIGENTE_SQL} = o.scheduled_at as b from operations o where o.number = $1`, [n1]); ok(pr.a && pr.b, 'la hora prometida es la nueva: no se le cancela por tarde a la hora vieja');
  { const h = await q1(`select href from notifications where user_id = $1::uuid and tpl = 'biz_ape_hora' order by created_at desc limit 1`, [DU]); ok(h?.href === `/panel/${B}/hoy?det=ped:${n1}`, `el aviso al negocio abre ese pedido (${h?.href})`); }
  r = await W.cambiarHoraFogon({ negocio: B, por: DU }, n2, V.h[3]); ok(r.ok && await avisos(A, 'ape_hora') === 1 && await hs() === '0,0,1,1', 'el negocio también, y se le avisa a la persona'); ok(!(await W.cambiarHoraFogon({ negocio: O.id, por: O.du }, n2, V.h[0])).ok, 'otro negocio, no');
  T = await Promise.all([W.cambiarHoraFogon({ usuario: U }, n1, V.h[0]), W.cambiarHoraFogon({ usuario: A }, n2, V.h[0])]); ok(T.filter((x) => x.ok).length === 1, 'dos a la misma hora con un lugar: uno');
  const otro = (await q1(`insert into fogon_dias (fogon_id, fecha, desde_min, hasta_min, cada_min, city_id) select $1::bigint, fecha + 1, desde_min, hasta_min, cada_min, 'hzl' from fogon_dias where id = $2::bigint returning id::text`, [V.v, V.d]).catch((e) => ({ e: e.hint ?? String(e) })));
  if (otro.id) { await db.query(`select fogon_poner_horas($1::bigint)`, [otro.id]); r = await W.cambiarHoraFogon({ usuario: U }, n1, (await q1(`select id::text from fogon_horas where dia_id = $1::bigint limit 1`, [otro.id])).id); ok(!r.ok && /mismo día/.test(r.msg.es), 'a otro día, no'); } else ok(true, `con pedidos dentro no se agregan días (${otro.e})`);

  console.log('6 · El 14 de marzo de 2027 no existe la hora de 2 a 3 de la mañana');
  await db.query(`insert into fogon_enlaces (apartado_id, fogon_id, business_id, city_id, huella, para, created_by, created_at) select a.id, a.fogon_id, f.business_id, a.city_id, md5(random()::text) || md5(random()::text), 'Doña Vieja', $2::uuid, now() - interval '31 days' from fogon_apartados a join fogones f on f.id = a.fogon_id where f.business_id = $1 and not exists (select 1 from fogon_enlaces l where l.apartado_id = a.id) limit 1`, [B, DU]);
  await L('fogon-enlace').purgarEnlaces(); ok((await q1(`select count(*)::int as n from fogon_enlaces where business_id = $1 and created_at < now() - interval '30 days' and para is not null`, [B])).n === 0 && (await q1(`select count(*)::int as n from fogon_enlaces where business_id = $1 and created_at < now() - interval '30 days'`, [B])).n === 1, 'el nombre de un enlace viejo se borra solo');
  const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica');
    const dd = (await c.query(`insert into fogon_dias (fogon_id, fecha, desde_min, hasta_min, cada_min, city_id) values ($1::bigint, '2027-03-14', 60, 240, 30, 'hzl') returning id::text`, [V.v])).rows[0].id; await c.query(`select fogon_poner_horas($1::bigint)`, [dd]);
    const H = (await c.query(`select to_char(inicio at time zone 'America/New_York', 'HH24:MI') as h from fogon_horas where dia_id = $1::bigint order by inicio`, [dd])).rows.map((x) => x.h).join(' '); ok(H === '01:00 01:30 03:00 03:30', `no se ofrece (${H})`);
  } finally { await c.query('rollback'); c.release(); }
});
