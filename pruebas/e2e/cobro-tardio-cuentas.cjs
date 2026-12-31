// 0829 · Las cuentas del cobro en efectivo que sube tarde: a quien lo lleva no se le pide cobrar otra vez, el efectivo decidido sale en un corte hasta que se entrega, sin contradicción no se
// abre nada, un monto nuevo no se pierde, lo que el cliente pagó dos veces queda por devolver y el caso del equipo no se cierra sin decidir. Con los archivos REALES contra la base, sin
// servidor. Uso: node pruebas/e2e/cobro-tardio-cuentas.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`, d === undefined ? '' : JSON.stringify(d)?.slice(0, 700)); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `cobcta-${RUN}`, B2 = `cobct2-${RUN}`;
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const SES = { uid: null };
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null },
  'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, normalizarTelefono: (t) => t, yo: async () => (SES.uid ? q1(`select id::text, phone, first_name, last_name, home_city_id from users where id = $1::uuid`, [SES.uid]) : null) } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const R = L('repartidor'), CT = L('cobro-tardio'), RA = L('repartidor-admin'), PED = L('pedidos'), PASE = L('repartidor-pase');
const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, $2, 'Tarde', 'hzl') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
const mueve = async (f) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await f(c); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
const op = (n) => q1(`select o.id::text, o.status, o.stage, o.driver_id::text as did, o.cash_collected_cents as cash, o.cash_collected_at as cash_at, o.done_at, o.status_detail as det from operations o where number = $1`, [n]);
const filas = (n) => q(`select l.*, l.id::text as id, l.driver_id::text as did from delivery_late_steps l join operations o on o.id = l.operation_id where o.number = $1 order by l.id`, [n]);
const falla = async (f) => { try { await f(); return null; } catch (e) { return { hint: e.hint, code: e.code, m: e.message }; } };
const suelto = async (uid, n, efectivo) => R.pasoRepartidor(uid, n, 'entregado', efectivo, {});
(async () => {
  try {
    for (const b of [B, B2]) {
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201')`, [b, `Cocina ${b}`]);
      await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_delivery, who, proof, auto_offer) values ($1, true, true, true, true, 'team', false, false) on conflict (business_id) do update set delivery = true, who = 'team', proof = false, auto_offer = false`, [b]);
    }
    const CLI = await persona('Rosa'), DUE = await persona('Dueña'), EQ = await persona('Equipo'), DUE2 = await persona('Vecina');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña'), ($3, $4, 'owner', 'active', 'Vecina')`, [B, DUE, B2, DUE2]);
    const staff = { id: EQ, role: 'admin', roleName: 'Admin', cities: [], ciudadesRol: [], ciudadVista: null, puede: () => true, colas: [] }, NEG = { negocio: B, userId: DUE, cobros: true };
    const reparte = async (n) => { const u = await persona(n), d = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind) select $1, 'hzl', $2::uuid, $3, phone, 'active', 'fixed' from users where id = $2::uuid returning id::text`, [B, u, n])).id; return { u, d, n }; };
    const nuevo = async (d, o = {}) => { const n = String(1e11 + crypto.randomInt(0, 8e11));
      await q(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, tip_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, driver_id, details)
        values ($1, 'order', 'hzl', $2, $3::uuid, 'confirmed', 'on_the_way', 'delivery', 2000, 0, 300, 2300, $4, $5, true, now(), $6::bigint, '{"to":{"street":"112 W Oak St","zip":"18201"}}'::jsonb)`, [n, B, CLI, o.pago ?? 'entrega', crypto.randomUUID(), d]); return n; };
    const quita = (n) => R.asignarRepartidor(B, n, null, DUE), pon = (n, d) => q(`update operations set driver_id = $2::bigint where number = $1`, [n, d]);
    const decide = (id, d = 'cobro', monto) => CT.resolverCobro(NEG, id, d, { motivo: 'prueba', monto }), abiertas = async (n) => (await filas(n)).filter((x) => x.status === 'open'), ult = async (n) => (await filas(n)).at(-1);
    const corte = async (x, dia) => (await R.corteDe(B, dia ?? null)).find((y) => y.id === x.d), DIA = async (k) => (await q1(`select to_char((now() at time zone 'America/New_York')::date + $1::int, 'YYYY-MM-DD') as d`, [k])).d;
    const paga = async (n, monto) => suelto((await q1(`select d.user_id::text as u from operations o join delivery_drivers d on d.id = o.driver_id where o.number = $1`, [n])).u, n, monto);
    // Pasa todo lo de un pedido `h` horas atrás (lo que tuvo, lo que declaró, lo que se decidió).
    const atras = (n, h, que = ['cash_at', 'received_at', 'resolved_at']) => mueve(async (c) => { for (const k of que) await c.query(`update delivery_late_steps l set ${k} = ${k} - make_interval(hours => $2::int) from operations o where o.id = l.operation_id and o.number = $1`, [n, h]);
      await c.query(`update operations set cash_collected_at = cash_collected_at - make_interval(hours => $2::int), done_at = done_at - make_interval(hours => $2::int) where number = $1`, [n, que.includes('cash_at') ? h : 0]); });
    let n, r, x, f;

    console.log('1 · Quien lo lleva no cobra otra vez');
    { const A = await reparte('Ana'), Z = await reparte('Beto'); n = await nuevo(A.d); await pon(n, Z.d); r = (await R.misEntregas(Z.u, n))[0]; ok(r.efectivo === 2300 && r.cobroPorAclarar === false, 'antes: se le pide cobrar', r);
      await suelto(A.u, n, 2300); r = (await R.misEntregas(Z.u, n))[0]; ok(r.cobroPorAclarar === true && r.efectivo === null && r.pagado === false, 'llega el cobro de quien lo tuvo: la entrega lo dice y no pide cobrar', r);
      r = await suelto(Z.u, n, undefined); ok(!r.ok && !r.fin && !r.guardado && /No cobres otra vez/.test(r.msg.es) && r.msg.en && !(await filas(n)).some((y) => y.did === Z.d), '«Entregado» sin monto: que no cobre, y puede volver a intentarlo', r);
      r = await suelto(Z.u, n, 2300); f = await filas(n); ok(r.guardado && /Otra persona ya marcó/.test(r.msg.es) && !/ya no era tuyo/.test(r.msg.es) && f.length === 2 && f[1].did === Z.d && f[1].cash_cents === 2300 && f[1].status === 'open', 'si aun así cobró: se le dice la verdad y su cobro queda guardado', [r, f.length]);
      await decide(f[0].id, 'no_cobro'); await decide(f[1].id, 'no_cobro'); r = (await R.misEntregas(Z.u, n))[0]; ok(r.cobroPorAclarar === false && r.efectivo === 2300, 'decidido que nadie cobró: se le vuelve a pedir', r); }

    console.log('2 · El efectivo decidido sale en un corte');
    { const A = await reparte('Caro'); n = await nuevo(A.d); await quita(n); await suelto(A.u, n, 2300); await atras(n, 30, ['received_at']); r = await decide((await ult(n)).id); x = await corte(A); const t = x?.tarde?.[0];
      ok(r.ok && x.hoy.efectivo === 2000 && x.hoy.propinas === 300 && t?.enEsteCorte && t.porEntregar && t.dia < t.decidido && t.efectivo === 2000 && x.debe === 2000, 'cobrado ayer y decidido hoy: en el corte de hoy, y dice de qué día es', x);
      const ayer = await corte(A, t?.dia); ok((ayer?.hoy.efectivo ?? 0) === 0, 'y en el de ese día no: cuenta una vez', ayer?.hoy);
      await R.quitarRepartidor(B, A.d, 'se fue'); await atras(n, 72); x = await corte(A); ok(x?.estado === 'removed' && x.hoy.efectivo === 0 && x.debe === 2000 && x.tarde.length === 1 && !x.tarde[0].enEsteCorte, 'ya no está en el equipo y debe: sigue saliendo, sin sumarse al de hoy', x);
      const id = (await ult(n)).id; r = await CT.marcarRecibido(NEG, id, 1999); ok(!r.ok, 'con otro monto, no se marca', r); r = await CT.marcarRecibido({ negocio: B2, userId: DUE2, cobros: true }, id, 2000); ok(!r.ok, 'otro negocio no lo marca', r);
      r = await CT.marcarRecibido({ ...NEG, cobros: false }, id, 2000); ok(!r.ok && /Cobros/.test(r.msg.es), 'sin «Cobros», tampoco', r); r = await CT.marcarRecibido({ ...NEG, userId: A.u }, id, 2000); ok(!r.ok && /tuyo/.test(r.msg.es), 'ni el propio repartidor', r);
      ok((await falla(() => q(`update delivery_late_steps set handed_at = now(), handed_by = $2::uuid, handed_cents = 2000 where id = $1::bigint`, [id, A.u])))?.hint === 'cobro_propio', 'y la base lo repite');
      r = await Promise.all([1, 2].map(() => CT.marcarRecibido(NEG, id, 2000))); x = await corte(A); ok(r.every((y) => y.ok) && r.filter((y) => y.ya).length === 1 && !x, 'el negocio lo recibió: una vez, y deja de salir', [r, x]);
      ok(!!(await falla(() => q(`update delivery_late_steps set handed_at = null, handed_by = null, handed_cents = null where id = $1::bigint`, [id]))) && (await q(`select 1 from audit_entries where action = 'pedido.cobro_recibido' and after->>'cobro' = $1`, [id])).length === 1, 'no se desmarca, y queda en la auditoría'); }
    { const A = await reparte('Dana'); n = await nuevo(A.d); await paga(n, 2300); await mueve((c) => c.query(`update operations set cash_collected_at = now() - interval '30 hours', done_at = now() - interval '30 hours' where number = $1`, [n])); const d1 = (await q1(`select to_char((cash_collected_at at time zone 'America/New_York')::date, 'YYYY-MM-DD') as d from operations where number = $1`, [n])).d;
      await suelto(A.u, n, 2600); await decide((await ult(n)).id, 'cobro', 2600); const a = await corte(A, d1), h = await corte(A); ok(a.hoy.efectivo === 2000 && a.hoy.propinas === 300 && h.hoy.efectivo === 0 && h.hoy.propinas === 300 && !h.debe, 'una corrección: el corte de aquel día no cambia y el de hoy suma la diferencia', [a.hoy, h.hoy]);
      await suelto(A.u, n, 1500); await decide((await ult(n)).id, 'cobro', 1500); const h2 = await corte(A); ok(h2.hoy.efectivo === -500 && h2.hoy.propinas === -300 && h2.hoy.falta === 500, 'y si después fue menos, la resta', h2.hoy); }

    console.log('3 · Sin contradicción no se abre nada');
    { const A = await reparte('Elsa'), Z = await reparte('Fabi'); n = await nuevo(A.d); await PED.cambiarPaso(B, n, 'entregado', DUE); r = await Promise.all([1, 2, 3].map(() => suelto(A.u, n, 2300))); x = await op(n); let c = await corte(A);
      ok(r.every((y) => y.ok && !y.guardado) && !(await filas(n)).length && x.cash === 2300 && c.hoy.efectivo === 2000 && c.hoy.entregas === 1, 'el panel lo cerró y después sube el total: listo, una vez, y sale en el corte', [r, x, c?.hoy]);
      ok((await q(`select 1 from audit_entries where action = 'repartidor.cobro_tarde' and target_id = $1`, [x.id])).length === 1, 'con su rastro en la auditoría');
      n = await nuevo(A.d); await PED.cambiarPaso(B, n, 'entregado', DUE); r = await suelto(A.u, n, 2000); ok(r.guardado && (await abiertas(n)).length === 1 && (await op(n)).cash === null, 'otro monto que el total: sí hay algo que decidir', r);
      n = await nuevo(A.d); await pon(n, Z.d); await PED.cambiarPaso(B, n, 'entregado', DUE); r = await suelto(A.u, n, 2300); ok(r.guardado && (await abiertas(n)).length === 1 && (await op(n)).cash === null, 'lo llevaba otra persona al cerrarse: se decide', r);
      r = await suelto(Z.u, n, 2300); ok(r.guardado && (await abiertas(n)).length === 2 && (await op(n)).cash === null, 'y si otra persona ya dijo que lo cobró, el de quien lo llevaba también', r);
      n = await nuevo(A.d, { pago: 'app' }); await PED.cambiarPaso(B, n, 'entregado', DUE); await R.quitarRepartidor(B, A.d, 'x'); r = await suelto(A.u, n); ok(r.ok && !(await filas(n)).length, 'pagado con tarjeta y ya cerrado: nada que aclarar', r); }

    console.log('4 · Un monto nuevo después de decidir');
    { const A = await reparte('Gina'); n = await nuevo(A.d); await quita(n); await suelto(A.u, n, 2300); await decide((await ult(n)).id, 'no_cobro'); r = await suelto(A.u, n, 2300); ok(r.guardado && /ya se había decidido/.test(r.msg.es) && (await filas(n)).length === 1, 'el mismo monto: que ya se decidió', r);
      r = await suelto(A.u, n, 2000); f = await filas(n); ok(r.guardado && /Lo guardamos/.test(r.msg.es) && f.length === 2 && f[1].cash_cents === 2000 && f[1].status === 'open' && !f[1].blocks, 'otro monto: se guarda de verdad y no vuelve a parar el pedido', [r, f.length]);
      ok((await CT.listarCobros(NEG, { numero: n })).filas.length === 1 && (await falla(() => pon(n, A.d))) === null, 'el negocio lo ve y el pedido sigue'); }
    { const A = await reparte('Hilda'); n = await nuevo(A.d); await quita(n); await mueve((c) => c.query(`update operations set status = 'done', status_detail = null, done_at = now(), alcohol = true where number = $1`, [n])); await suelto(A.u, n, 2300); await decide((await ult(n)).id); await atras(n, 24); const d1 = await DIA(-1); /* 24 h justas: con 30, de noche en Nueva York era anteayer */
      await suelto(A.u, n, 2100); x = (await CT.listarCobros(NEG, { numero: n })).filas[0]; ok(x?.yaDecidido === 2300, 'lo que ya se le dio por cobrado aparte se ve al decidir', x); await decide(x.id, 'cobro', 2100); const c = await corte(A), a = await corte(A, d1);
      ok(a.hoy.efectivo + a.hoy.propinas + c.hoy.efectivo + c.hoy.propinas === 2100 && c.hoy.efectivo + c.hoy.propinas === -200 && c.debe === 2000, 'y el nuevo sustituye al anterior: no suma', [d1, c]); }

    console.log('5 · El cliente pagó dos veces');
    { const A = await reparte('Inés'), Z = await reparte('Juan'); n = await nuevo(A.d); await pon(n, Z.d); await paga(n, 2300); await suelto(A.u, n, 2300); const id = (await ult(n)).id; ok(!(await CT.listarPorDevolver(NEG)).filas.length, 'sin decidir, nada que devolver'); r = await decide(id); ok(r.ok && r.devolver === 2300, 'al decidirlo se dice cuánto devolver', r);
      x = (await CT.listarPorDevolver(NEG)).filas; ok(x.length === 1 && x[0].id === id && x[0].porDevolver === 2300 && x[0].puedeMarcar, 'queda por devolver', x); const c = await corte(A); ok(c.hoy.efectivo === 2300 && c.hoy.propinas === 0 && c.debe === 2300, 'y el repartidor lo entrega entero: no es propina', c);
      r = await CT.marcarDevuelto(NEG, id, 100); ok(!r.ok && !(await CT.marcarDevuelto({ negocio: B2, userId: DUE2, cobros: true }, id, 2300)).ok && !(await CT.marcarDevuelto({ ...NEG, cobros: false }, id, 2300)).ok && !(await CT.marcarDevuelto({ ...NEG, userId: A.u }, id, 2300)).ok, 'con otro monto, de otro negocio, sin «Cobros» o el propio repartidor: no', r);
      ok((await falla(() => q(`update delivery_late_steps set returned_at = now(), returned_by = $2::uuid, returned_cents = 2300 where id = $1::bigint`, [id, A.u])))?.hint === 'cobro_propio', 'y la base lo repite'); }
    { const A = await reparte('Kary'), Z = await reparte('Luz'); n = await nuevo(A.d); await pon(n, Z.d); await suelto(A.u, n, 2300); await suelto(Z.u, n, 2500); f = await filas(n); await decide(f[0].id); r = await decide(f[1].id, 'cobro', 2500); ok(r.devolver === 2500, 'los dos declararon y los dos cobraron: lo del segundo', r);
      r = await Promise.all([1, 2].map(() => CT.marcarDevuelto(NEG, f[1].id, 2500))); x = (await CT.listarCobros(NEG, { decididos: true, numero: n })).filas.find((y) => y.id === f[1].id); ok(r.every((y) => y.ok) && r.filter((y) => y.ya).length === 1 && !(await CT.listarPorDevolver(NEG, { numero: n })).filas.length && x.devuelto === 2500 && x.devueltoAt && !x.porDevolver, 'marcado una vez: sale de la lista y queda anotado', [r, x]);
      ok((await corte(Z)).hoy.efectivo === 2500, 'el corte no cambia al devolverlo'); }
    { const A = await reparte('Mar'), Z = await reparte('Nora'); n = await nuevo(A.d); await pon(n, Z.d); await paga(n, 1000); await suelto(A.u, n, 1300); r = await decide((await ult(n)).id); ok(r.ok && !r.devolver && !(await CT.listarPorDevolver(NEG, { numero: n })).filas.length, 'entre los dos juntan el total: no pagó dos veces', r);
      const P = await reparte('Olga'); n = await nuevo(P.d); await quita(n); await suelto(P.u, n, 2500); r = await decide((await ult(n)).id); ok(r.ok && !r.devolver, 'uno solo, con propina de más: tampoco', r); }

    console.log('6 · El caso del equipo se resuelve decidiendo');
    { const A = await reparte('Paz'), Z = await reparte('Quim'); n = await nuevo(A.d); await pon(n, Z.d); await suelto(A.u, n, 2300); await suelto(Z.u, n, 2300); await atras(n, 25, ['received_at']); await CT.barrerCobrosTarde(); f = await filas(n); const inc = f.find((y) => y.incident_id)?.incident_id;
      r = await RA.resolverIncidencia(staff, String(inc), 'visto'); x = await q1(`select status from delivery_incidents where id = $1::bigint`, [inc]); ok(!r.ok && r.cobro === f[0].id && r.numero === n && x.status === 'open', '«Resolver» con el cobro sin decidir: no se cierra y dice cuál es', [r, x]);
      x = (await RA.incidencias(staff, true)).find((y) => y.id === String(inc)); ok(x?.cobro === f[0].id, 'la lista del equipo lo trae', x); const primero = f.find((y) => y.incident_id), otro = f.find((y) => !y.incident_id);
      await CT.resolverCobro({ equipo: staff }, primero.id, 'no_cobro', { motivo: 'no pagó' }); x = await q1(`select status from delivery_incidents where id = $1::bigint`, [inc]); ok(x.status === 'open' && (await filas(n)).find((y) => y.id === otro.id).incident_id === inc, 'decidido uno, el caso sigue abierto por el otro', x);
      await CT.resolverCobro({ equipo: staff }, otro.id, 'no_cobro', { motivo: 'no pagó' }); x = await q1(`select status from delivery_incidents where id = $1::bigint`, [inc]); ok(x.status === 'resolved' && !(await q1(`select op_cobro_por_aclarar(id) as x from operations where number = $1`, [n])).x, 'decididos los dos, se cierra y el pedido sigue', x);
      n = await nuevo(A.d); r = await RA.abrirIncidencia(staff, A.u, n, 'otra cosa'); const i2 = (await q1(`select i.id::text from delivery_incidents i join operations o on o.id = i.operation_id where o.number = $1`, [n])).id; r = await RA.resolverIncidencia(staff, i2, 'visto'); ok(r.ok, 'un caso sin cobro se resuelve como siempre', r); }

    console.log('7 · El aviso con el monto, solo a quien tiene «Cobros»');
    { const A = await reparte('Rut'), ORD = await persona('Mostrador'); await q(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ($1, $2, 'staff', 'active', 'Mostrador', '{ord}')`, [B, ORD]);
      n = await nuevo(A.d); await quita(n); await suelto(A.u, n, 2300); await CT.avisarTarde((await ult(n)).id, true); await atras(n, 3, ['received_at']); await CT.barrerCobrosTarde();
      r = await q(`select user_id::text as u, tpl, body, equipo_hoy_puede($2, user_id, array['pay']) as cobros from notifications where ref_id = $1 and tpl like 'biz_cobro_tarde%' order by tpl`, [n, B]);
      ok(r.length === 2 && r.every((y) => y.u === DUE && y.cobros && /\$23\b/.test(y.body)), 'al llegar y a las 2 horas: a la dueña, con el monto; a quien solo tiene «Hoy y pedidos», nada', r); }

    console.log('8 · Un caso del equipo con dinero por devolver no se cierra al decidir otro cobro');
    const cancela = (n) => mueve((c) => c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin' where number = $1`, [n]));
    const casos = (n) => q(`select i.id::text, i.status, i.note->>'es' as t, (select y.status from queue_items y where y.queue = 'entrega' and y.subject_id = i.id::text order by y.id desc limit 1) as cola from delivery_incidents i join operations o on o.id = i.operation_id where o.number = $1 order by i.id`, [n]);
    const pend = async (n) => (await CT.listarPorDevolver(NEG, { numero: n })).filas, detalle = async (n) => (await CT.listarCobros(NEG, { decididos: true, numero: n })).filas[0];
    { const A = await reparte('Ada'), Z = await reparte('Bruno'); n = await nuevo(A.d); await pon(n, Z.d); await suelto(A.u, n, 2300); await cancela(n); await atras(n, 25, ['received_at']); await CT.barrerCobrosTarde(); await suelto(Z.u, n, 2300); f = await filas(n);
      await CT.resolverCobro({ equipo: staff }, f[1].id, 'cobro', { monto: 2300 }); await CT.resolverCobro({ equipo: staff }, f[0].id, 'no_cobro', { motivo: 'no pagó' }); await CT.barrerCobrosTarde(); x = await casos(n);
      ok(x.filter((y) => y.status === 'open' && y.cola === 'open' && /devolverle ese dinero/.test(y.t)).length === 1, 'decidido el de Ada, lo de Bruno sigue abierto en la cola: falta devolverlo', x);
      r = await RA.resolverIncidencia(staff, x[0].id, 'devuelto en persona'); await CT.barrerCobrosTarde(); x = await casos(n); ok(r.ok && x.length === 1 && x[0].status === 'resolved', 'lo cierra quien lo devolvió, y no vuelve a salir', [r, x]); }
    { const A = await reparte('Cleo'); n = await nuevo(A.d); await quita(n); await cancela(n); await suelto(A.u, n, 2300); await decide((await ult(n)).id, 'cobro', 2300); await suelto(A.u, n, 2000); await decide((await ult(n)).id, 'cobro', 2000); await CT.barrerCobrosTarde(); x = await casos(n);
      ok(x.length === 1 && x[0].status === 'open' && x[0].t.split('\n').length === 2 && /corrigió.*Falta devolverle al cliente \$20\.00 por esa persona: es lo que falta/.test(x[0].t.split('\n')[1]) && !/diferencia/.test(x[0].t), 'sin entregar y corregido a $20: el caso dice que faltan $20, y nada que restar', x); }
    { const A = await reparte('Dino'), Z = await reparte('Ema'); n = await nuevo(A.d); await pon(n, Z.d); await paga(n, 2300); await suelto(A.u, n, 2300); await decide((await ult(n)).id, 'cobro', 2300); await CT.marcarDevuelto(NEG, (await ult(n)).id, 2300);
      await mueve((c) => c.query(`update operations set status_detail = 'devuelto' where number = $1`, [n])); await CT.barrerCobrosTarde(); ok(!(await casos(n)).length, 'lo que ya se le devolvió no se vuelve a pedir', await casos(n)); }

    console.log('9 · Corregir a la baja baja lo que se debe');
    { const A = await reparte('Fito'), Z = await reparte('Gala'); n = await nuevo(A.d); await pon(n, Z.d); await paga(n, 2300); await suelto(A.u, n, 2300); await decide((await ult(n)).id, 'cobro', 2300); await suelto(A.u, n, 2000); r = await decide((await ult(n)).id, 'cobro', 2000); x = await pend(n); let c = await corte(A);
      ok(r.devolver === 2000 && x.length === 1 && x[0].porDevolver === 2000, 'de $23 a $20: $20 por devolver', [r, x.map((y) => y.porDevolver)]); ok(c.debe === 2000 && c.hoy.efectivo === 2000 && c.tarde.filter((t) => t.porEntregar).length === 1 && c.tarde.find((t) => t.porEntregar).debe === 2000, 'y $20 por entregar', c);
      const id = (await ult(n)).id, viejo = (await filas(n))[0].id; ok(!(await CT.marcarDevuelto(NEG, viejo, 2300)).ok && !(await CT.marcarRecibido(NEG, viejo, 2300)).ok, 'lo anterior ya no se marca');
      ok((await CT.marcarDevuelto(NEG, id, 2000)).ok && (await CT.marcarRecibido(NEG, id, 2000)).ok && !(await pend(n)).length && !(await corte(A)).debe, 'marcados los $20, nada queda');
      await suelto(A.u, n, 1500); await decide((await ult(n)).id, 'cobro', 1500); x = await detalle(n); c = await corte(A); ok(!(await pend(n)).length && c.debe === 0 && x.recibidoDeMas === 500 && x.devueltoDeMas === 500 && c.tarde.some((t) => t.deMas === 500) && c.tarde.every((t) => t.debe >= 0), 'ya marcado y corregido a $15: nada en negativo, y se ve lo que sobra', [x, c]);
      await suelto(A.u, n, 2200); await decide((await ult(n)).id, 'cobro', 2200); x = await detalle(n); c = await corte(A); ok(x.porDevolver === 200 && x.porEntregar === 200 && c.debe === 200 && !x.recibidoDeMas && !x.devueltoDeMas, 'y si sube a $22, solo falta la diferencia de lo marcado', [x, c]); }
    { const A = await reparte('Hugo'); n = await nuevo(A.d); await quita(n); await suelto(A.u, n, 2300); await decide((await ult(n)).id, 'cobro', 2300); ok((await corte(A)).debe === 2000, 'cerrado con la decisión: debe $20'); await suelto(A.u, n, 1500); await decide((await ult(n)).id, 'cobro', 1500); let c = await corte(A);
      ok(c.debe === 1500 && c.hoy.efectivo === 1500 && c.hoy.falta === 500, 'corregido a $15: debe $15', c); r = await CT.marcarRecibido(NEG, (await ult(n)).id, 1500); c = await corte(A); ok(r.ok && c.debe === 0, 'y se marca con ese monto', [r, c]); }
    { const A = await reparte('Iván'); n = await nuevo(A.d); await paga(n, 2300); await suelto(A.u, n, 1500); await decide((await ult(n)).id, 'cobro', 1500); const c = await corte(A); x = await detalle(n); ok(c.debe === 0 && c.hoy.efectivo === 1500 && !x.recibidoDeMas, 'el efectivo de siempre corregido: baja el corte y no inventa que se recibió de más', [c, x]); }
    { const W = await reparte('Jara'), A = await reparte('Kike'), Z = await reparte('Lola'); n = await nuevo(W.d); await pon(n, A.d); await pon(n, Z.d); await quita(n); await mueve((c) => c.query(`update operations set status = 'done', status_detail = null, done_at = now(), alcohol = true where number = $1`, [n]));
      await suelto(A.u, n, 2300); await decide((await ult(n)).id, 'cobro', 2300); await suelto(Z.u, n, 2300); await decide((await ult(n)).id, 'cobro', 2300); ok((await pend(n)).reduce((k, y) => k + y.porDevolver, 0) === 2300, 'dos personas, un pago de más: $23'); const z = (await ult(n)).id; await CT.marcarDevuelto(NEG, z, 2300); await CT.marcarRecibido(NEG, z, 2300);
      await suelto(A.u, n, 2000); await decide((await ult(n)).id, 'cobro', 2000); x = await detalle(n); ok(!(await pend(n)).length && x.devueltoDeMas === 300 && (await corte(A)).debe === 2000, 'el del primero baja a $20: no se vuelve a pedir lo devuelto', [x, await corte(A)]);
      await suelto(A.u, n, 2200); await decide((await ult(n)).id, 'cobro', 2200); await suelto(W.u, n, 1000); await decide((await ult(n)).id, 'cobro', 1000); x = await pend(n); ok(x.length === 1 && x[0].porDevolver === 900, 'el primero sube a $22 y una tercera persona con $10: de $55 cobrados quedan $23 y ya se devolvieron $23, faltan $9', x.map((y) => y.porDevolver)); }
    { const A = await reparte('Mona'), Z = await reparte('Nilo'); n = await nuevo(A.d); await pon(n, Z.d); await quita(n); await mueve((c) => c.query(`update operations set status = 'done', status_detail = null, done_at = now(), alcohol = true where number = $1`, [n]));
      await suelto(A.u, n, 2000); await decide((await ult(n)).id, 'cobro', 2000); await suelto(Z.u, n, 2300); const z = (await ult(n)).id; r = await decide(z, 'cobro', 2300); ok(r.devolver === 2000 && (await CT.marcarRecibido(NEG, z, 2000)).ok, 'dos personas, $20 y $23: $20 de más', r);
      await suelto(A.u, n, 2300); await decide((await ult(n)).id, 'cobro', 2300); x = (await corte(Z)).debe; r = await CT.marcarRecibido(NEG, z, 300); f = (await filas(n)).find((y) => y.id === z); ok(x === 300 && r.ok && f.handed_cents === 2300 && !(await corte(Z)).debe, 'el otro sube a $23: a lo ya marcado se le suman los $3 que faltan', [x, r, f.handed_cents]);
      ok(!!(await falla(() => q(`update delivery_late_steps set handed_cents = 100 where id = $1::bigint`, [z]))) && (await falla(() => q(`update delivery_late_steps set handed_cents = 2400, handed_by = $2::uuid where id = $1::bigint`, [z, A.u])))?.hint === 'cobro_propio', 'lo marcado nunca baja, ni lo sube quien declaró un cobro'); }

    console.log('10 · «No cobró» sobre un monto nuevo: sigue lo ya decidido, y se dice');
    const aviso = async (u) => (await q(`select body from notifications where user_id = $1::uuid and tpl = 'drv_cobro_decidido' order by id desc limit 1`, [u]))[0]?.body;
    { const A = await reparte('Olmo'), Z = await reparte('Pía'); n = await nuevo(A.d); await pon(n, Z.d); await paga(n, 2300); await suelto(A.u, n, 2300); await decide((await ult(n)).id, 'cobro', 2300); await suelto(A.u, n, 2000); await decide((await ult(n)).id, 'no_cobro'); x = (await CT.misCobrosTarde(A.u)); const b = JSON.stringify(await aviso(A.u));
      ok(x[0].sigue === 2300 && x[1].sigue === null && (await corte(A)).debe === 2300, 'el de antes sigue: $23', x); ok(/\$20(\.00)? que dijiste después no cuentan; sigue lo ya decidido, \$23/.test(b) && !/no lo cobraste/.test(b), 'y el aviso lo dice con su cifra', b); }
    { const A = await reparte('Quino'); n = await nuevo(A.d); await paga(n, 2300); await suelto(A.u, n, 1500); await decide((await ult(n)).id, 'no_cobro'); x = (await CT.misCobrosTarde(A.u))[0]; ok(x.sigue === 2300, 'también si lo de antes es el cobro de siempre', x); }
    { const A = await reparte('Rita'); n = await nuevo(A.d); await quita(n); await suelto(A.u, n, 2300); await decide((await ult(n)).id, 'no_cobro'); x = (await CT.misCobrosTarde(A.u))[0]; const b = JSON.stringify(await aviso(A.u)); ok(x.sigue === null && /no lo cobraste/.test(b), 'sin nada decidido antes: que no lo cobró, como siempre', [x, b]); }

    console.log('11 · El cierre del día: solo lo decidido de los pedidos del dueño de hoy');
    { const S11 = async (u) => (await CT.efectivoDecidido(B, null, u)).length, t = await S11(false); ok(t > 0 && await S11(true) === t, 'sin cambio de dueño, todo', t);
      const U2 = await q(`select u.id::text from users u where u.purged_at is null order by u.created_at desc, u.id limit 2`); await mueve((c) => c.query(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, U2[1].id]));
      await q(`insert into business_owner_changes (business_id, from_owner, to_owner) values ($1, $2::uuid, $3::uuid)`, [B, U2[0].id, U2[1].id]);
      ok(await S11(true) === 0 && await S11(false) === t, 'tras el cambio, lo de los pedidos de antes no; el corte sigue igual', [await S11(true), await S11(false)]); }
  } catch (e) { fallas++; console.log('  ✗ se cayó:', e.stack?.slice(0, 1500)); }
  finally { await mueve((c) => c.query(`update operations set status = 'cancelled', cancelled_at = now() where business_id = $1 and status = 'confirmed'`, [B])).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} fallas` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
