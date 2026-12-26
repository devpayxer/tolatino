// 0829 · El cobro en efectivo que un repartidor sube tarde: con los archivos REALES contra la base, sin servidor. Comprueba que se guarda (y de quién), que el pedido espera mientras
// nadie decide, la decisión (cierre, propina, corte, auditoría), quién puede decidir, los plazos y las carreras con dos conexiones. Uso: node pruebas/e2e/cobro-tardio.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`, d === undefined ? '' : JSON.stringify(d)?.slice(0, 700)); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `cobro-${RUN}`, B2 = `cobro2-${RUN}`;
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const SES = { uid: null };
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null },
  'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, normalizarTelefono: (t) => t, yo: async () => (SES.uid ? q1(`select id::text, phone, first_name, last_name, home_city_id from users where id = $1::uuid`, [SES.uid]) : null) } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const R = L('repartidor'), CT = L('cobro-tardio'), OF = L('repartidor-ofertas'), AUTO = L('repartidor-auto'), RA = L('repartidor-admin'), PED = L('pedidos'), PASE = L('repartidor-pase');
const AP = cargarApp('apps/web/app/panel/acciones-repartidores.ts', S), AR = cargarApp('apps/web/app/repartidor/acciones.ts', S);
const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, $2, 'Tarde', 'hzl') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
const mueve = async (f) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await f(c); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
const op = (n) => q1(`select o.id::text, o.status, o.stage, o.driver_id::text as did, o.cash_collected_cents as cash, o.cash_collected_at as cash_at, o.done_at, o.status_detail as det from operations o where number = $1`, [n]);
const filas = (n) => q(`select l.*, l.id::text as id, l.driver_id::text as did from delivery_late_steps l join operations o on o.id = l.operation_id where o.number = $1 order by l.id`, [n]);
const eventos = async (n) => (await q1(`select count(*)::int as n from operation_events e join operations o on o.id = e.operation_id where o.number = $1 and e.kind = 'delivered'`, [n])).n;
const falla = async (f) => { try { await f(); return null; } catch (e) { return { hint: e.hint, code: e.code, m: e.message }; } };
const suelto = async (uid, n, efectivo, hora) => R.pasoRepartidor(uid, n, 'entregado', efectivo, hora ? { hora } : {});

(async () => {
  const eraTope = await q1(`select value from platform_config where key = 'cobro_tarde_dia'`), ponTope = (v) => q(`insert into platform_config (key, value) values ('cobro_tarde_dia', $1::jsonb) on conflict (key) do update set value = excluded.value`, [JSON.stringify(v)]);
  try {
    await ponTope(200); // Ana declara muchos en esta prueba; el tope se prueba con el suyo
    for (const b of [B, B2]) {
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201')`, [b, `Cocina ${b}`]);
      await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_delivery, who, proof, auto_offer) values ($1, true, true, true, true, 'team', false, false) on conflict (business_id) do update set delivery = true, who = 'team', proof = false, auto_offer = false`, [b]);
    }
    const CLI = await persona('Rosa'), DUE = await persona('Dueña'), DUE2 = await persona('Vecina'), EMP = await persona('Caja'), SOLO = await persona('Despacha'), EQ = await persona('Equipo');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña'), ($3, $4, 'owner', 'active', 'Vecina')`, [B, DUE, B2, DUE2]);
    const staff = { id: EQ, role: 'admin', roleName: 'Admin', cities: [], ciudadesRol: [], ciudadVista: null, puede: () => true, colas: [] };
    const reparte = async (n, b = B) => { const u = await persona(n); const d = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind) select $1, 'hzl', $2::uuid, $3, phone, 'active', 'fixed' from users where id = $2::uuid returning id::text`, [b, u, n])).id; await q(`update delivery_drivers set online = true where id = $1::bigint`, [d]); return { u, d, n }; };
    const A = await reparte('Ana');
    let Z = await reparte('Beto'); const otro = async () => (Z = await reparte('Beto')); // un repartidor lleva un viaje a la vez: cada asignación, con uno libre
    const nuevo = async (o = {}) => {
      const n = String(1e11 + crypto.randomInt(0, 8e11));
      await q(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, tip_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, driver_id, details)
        values ($1, 'order', 'hzl', $2, $3::uuid, 'confirmed', $7, 'delivery', 2000, 0, 300, 2300, $4, $5, true, now(), $6::bigint, '{"to":{"street":"112 W Oak St","zip":"18201"}}'::jsonb)`, [n, o.b ?? B, CLI, o.pago ?? 'entrega', crypto.randomUUID(), o.d === undefined ? A.d : o.d, o.s ?? 'on_the_way']);
      return n; };
    const quita = (n, b = B, u = DUE) => R.asignarRepartidor(b, n, null, u);
    const pase = (n) => q1(`select h.id::text, h.status, h.told from delivery_handoffs h join operations o on o.id = h.operation_id where o.number = $1 order by h.id desc limit 1`, [n]);
    const pidePase = (n, z) => PASE.pedirPase(B, n, z.d, 'otro', 'En la tienda', DUE);
    // Lo que ya salió cambia de manos cuando la persona nueva confirma: el negocio lo pide y ella dice que lo tiene.
    const pasa = async (n, z) => { const r = (await op(n)).did ? await pidePase(n, z) : await R.asignarRepartidor(B, n, z.d, DUE); return r.ok && (await pase(n))?.status === 'open' ? PASE.responderPase(z.u, (await pase(n)).id, true) : r; };
    // Un pedido que Ana tuvo, se le quitó y después subió lo que cobró.
    const abierto = async (cash = 2300) => { const n = await nuevo(); await quita(n); const r = await suelto(A.u, n, cash); if (!r.guardado) throw new Error(`no se guardó: ${JSON.stringify(r)}`); return { n, id: (await filas(n))[0].id }; };

    console.log('1 · Se guarda');
    let n = await nuevo(), r, f, x;
    x = await q(`select a.driver_id::text as d, a.to_at from delivery_assignments a join operations o on o.id = a.operation_id where o.number = $1`, [n]);
    ok(x.length === 1 && x[0].d === A.d && !x[0].to_at, 'la base anota quién tiene el pedido', x);
    r = await quita(n); ok(r.ok && r.avisos?.length === 1 && r.avisos[0].tpl === 'drv_quitado' && r.avisos[0].id === A.u, '(28) quitar el pedido dice a quién avisar', r);
    r = await suelto(A.u, n, 2300, '2001-01-01T00:00:00Z'); f = await filas(n);
    ok(!r.ok && r.guardado === true && f.length === 1 && f[0].status === 'open' && f[0].cash_cents === 2300 && f[0].blocks && f[0].did === A.d, '(1) el de quien ya no lo tiene queda guardado y abierto', [r, f]);
    x = (await CT.listarCobros({ negocio: B, userId: DUE, cobros: true }, { numero: n })).filas[0];
    ok(x?.horaDudosa === true && x.horaTelefono?.startsWith('2001') && x.caso === 'espera' && x.detiene && x.puede.length === 3, '(9) la hora falsa no lo descarta: se marca', x);
    r = await suelto(A.u, n, 2300); ok(r.guardado && (await filas(n)).length === 1, '(5) el mismo paso otra vez: una fila');
    r = await suelto(A.u, n, 1800); f = await filas(n); ok(r.guardado && f.length === 1 && f[0].cash_cents === 2300 && f[0].other_cents === 1800, '(6) otro monto queda al lado del primero', f);
    ok((await op(n)).status === 'confirmed' && (await op(n)).cash === null, 'y el pedido sigue igual');
    n = await nuevo(); await quita(n); await Promise.all([1, 2, 3, 4].map(() => suelto(A.u, n, 2300))); ok((await filas(n)).length === 1, '(5) cuatro a la vez: una fila');
    n = await nuevo({ s: 'ready' }); r = await R.asignarRepartidor(B, n, (await otro()).d, DUE); ok(r.ok && r.avisos?.filter((y) => y.tpl === 'drv_quitado' && y.id === A.u).length === 1 && r.aviso?.uid === Z.u, 'cambiar de repartidor avisa a los dos', r);
    r = await suelto(A.u, n, 2300); ok(r.guardado && (await filas(n)).length === 1, '(2) reasignado a otro: se guarda', r);
    const F = await reparte('Fuera'), K = await reparte('Baneada');
    n = await nuevo({ d: F.d }); await R.quitarRepartidor(B, F.d, 'ya no'); r = await suelto(F.u, n, 2300); ok(r.guardado, '(2) sacado del equipo: se guarda', r); const nFuera = n;
    n = await nuevo({ d: K.d }); r = await RA.sancionar(staff, K.u, 'baneo', 0, 'prueba del cobro tardío', null); const ban = r; r = await suelto(K.u, n, 2300); ok(ban.ok && r.guardado, '(2) baneado: se guarda', [ban, r]);
    n = await nuevo(); await q(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now() where number = $1`, [n]); r = await suelto(A.u, n, 2300); f = await filas(n);
    ok(r.guardado && f.length === 1 && !f[0].blocks && (await op(n)).status === 'cancelled', '(3) cancelado antes: se guarda y no revive', [r, f]);
    n = await nuevo(); r = await PED.cambiarPaso(B, n, 'entregado', DUE); x = await op(n); r = await suelto(A.u, n, 2100); f = await filas(n);
    ok(x.status === 'done' && r.guardado && !r.ok && f.length === 1, '(4) el panel ya lo cerró y el repartidor dice otro monto que el total: se guarda', [x, r, f]); const nPanel = n;
    n = await nuevo(); r = await suelto(Z.u, n, 2300); ok(!r.ok && !r.guardado && (await filas(n)).length === 0, '(7) quien nunca lo tuvo no crea nada', r);
    r = await suelto(DUE2, n, 2300); ok(!r.ok && !r.guardado && (await filas(n)).length === 0, '(7) ni una persona ajena', r);
    n = await nuevo(); await quita(n); await mueve((c) => c.query(`update delivery_assignments a set from_at = now() - interval '80 hours', to_at = now() - interval '73 hours' from operations o where o.id = a.operation_id and o.number = $1`, [n]));
    r = await suelto(A.u, n, 2300); f = await filas(n); ok(r.guardado && f[0] && !f[0].blocks && (await pasa(n, await otro())).ok, '(8) pasadas 72 horas: se guarda y no para el pedido', [r, f]);
    n = await nuevo(); await quita(n); r = await suelto(A.u, n, -5); ok(!r.ok && !r.guardado && (await filas(n)).length === 0, 'un monto imposible no se guarda: se dice y el teléfono lo conserva', r);
    n = await nuevo({ pago: 'app' }); await quita(n); r = await suelto(A.u, n); f = await filas(n); ok(r.guardado && f[0]?.cash_cents === null && !f[0].blocks, 'pagado con tarjeta: queda el rastro y no para nada', [r, f]);
    n = await nuevo(); await quita(n); r = await R.pasoRepartidor(A.u, n, 'llegue'); ok(!r.ok && r.fin === true && !r.guardado, 'un paso sin efectivo de quien ya no lo tiene: se dice que terminó', r);
    n = await nuevo(); SES.uid = A.u; await quita(n); const hora = new Date(Date.now() - 6e5).toISOString(); r = await AR.repPaso(n, 'entregado', 2300, undefined, hora); f = await filas(n);
    ok(r.guardado && !r.ok && f[0]?.phone_at?.toISOString() === hora, 'la acción del teléfono pasa la hora y contesta «guardado»', [r, f]);
    n = await nuevo(); r = await suelto(A.u, n, 2300); x = await op(n); ok(r.ok && x.status === 'done' && x.cash === 2300 && x.did === A.d && !(await filas(n)).length, 'el que sí lo tiene entrega como siempre', [r, x]);
    r = await suelto(A.u, n, 2300); ok(r.ok && !r.guardado && !(await filas(n)).length && (await eventos(n)) === 1, 'y el mismo paso otra vez no hace nada', r);

    console.log('2 · El pedido espera');
    let a = await abierto();
    r = await R.asignarRepartidor(B, a.n, (await otro()).d, DUE); ok(!r.ok && /ya cobró/.test(r.msg.es) && r.msg.en, '(10) asignar a otro: no, en palabras', r);
    ok((await falla(() => q(`update operations set driver_id = $2::bigint where number = $1`, [a.n, Z.d])))?.hint === 'cobro_abierto', '(10) y la base tampoco');
    r = await OF.ofrecer(B, a.n, DUE, Z.d); ok(!r.ok && /ya cobró/.test(r.msg.es), '(11) ofrecer: no, en palabras', r);
    await otro(); n = await nuevo({ d: null, s: 'ready' }); r = await OF.ofrecer(B, n, DUE, Z.d); const of = await q1(`select f.id::text from delivery_offers f join operations o on o.id = f.operation_id where o.number = $1 and f.status = 'open'`, [n]);
    await mueve((c) => c.query(`insert into delivery_assignments (operation_id, business_id, city_id, driver_id, driver_user, from_at, to_at) select id, business_id, city_id, $2::bigint, $3::uuid, now() - interval '1 hour', now() - interval '5 minutes' from operations where number = $1`, [n, A.d, A.u]));
    r = await suelto(A.u, n, 2300); x = await q1(`select status from delivery_offers where id = $1::bigint`, [of?.id]); ok(of && r.guardado && x.status === 'cancelled', 'guardar cierra la oferta que estaba abierta', [of, r, x]);
    await mueve((c) => c.query(`update delivery_offers set status = 'open', expires_at = now() + interval '5 minutes' where id = $1::bigint`, [of.id])); r = await OF.aceptarOferta(Z.u, of.id); ok(!r.ok && /aclarando un cobro/.test(r.msg.es), '(11) aceptar una oferta: no, en palabras', r);
    await q(`update delivery_settings set auto_offer = true where business_id = $1`, [B]); x = await falla(() => AUTO.asignarSolos({ negocio: B, numero: a.n })); ok(x === null && !(await q1(`select 1 as x from delivery_offers f join operations o on o.id = f.operation_id where o.number = $1`, [a.n])), '(11) «Ofrecer solo» lo salta, sin error', x);
    await q(`update delivery_settings set auto_offer = false where business_id = $1`, [B]);
    ok((await falla(() => q(`insert into drive_deliveries (operation_id, status, dispatch_reason) select id, 'requesting', 'a_mano' from operations where number = $1`, [a.n])))?.hint === 'cobro_abierto', '(12) pedir DoorDash: la base no deja');
    r = await falla(() => PED.cambiarPaso(B, a.n, 'entregado', DUE)); x = await op(a.n); ok(x.status === 'confirmed' && x.cash === null, '(13) el panel no lo cierra como entregado', [r, x]);
    for (const [por, si] of [['user', false], ['business', false], ['system', false], ['admin', true]]) {
      const c = await db.connect(); let e = null; try { await c.query('begin'); await c.query(`update operations set status = 'cancelled', cancelled_by = $2, cancelled_at = now() where number = $1`, [a.n, por]); } catch (y) { e = y; } finally { await c.query('rollback'); c.release(); }
      ok(si ? !e : e?.hint === 'cobro_abierto', `(14) cancelar (${por}): ${si ? 'sí' : 'no'}`, e && [e.hint, e.message]); }
    { const y = await abierto(); await mueve((c) => c.query(`insert into drive_deliveries (operation_id, business_id, city_id, attempt, external_delivery_id, status, picked_up_at) select id, business_id, city_id, 1, 'tl-prueba-' || id, 'delivered', now() from operations where number = $1`, [y.n]));
      x = await falla(() => q(`update operations set status = 'done', stage = 'delivered', done_at = now() where number = $1`, [y.n])); ok(!x && (await op(y.n)).status === 'done', '(12) lo que DoorDash ya llevaba se cierra', x); }
    n = await nuevo(); await quita(n); await pasa(n, await otro()); await suelto(A.u, n, 2300); r = await suelto(Z.u, n, 2300); f = await filas(n); x = await op(n);
    ok(r.guardado && f.length === 2 && x.status === 'confirmed' && x.did === Z.d, '(15) el segundo que cobra también queda guardado', [r, f.length, x]);
    r = await quita(n); ok(r.ok && (await op(n)).did === null, '(10) quitar al repartidor sigue funcionando', r); const dos = n;
    n = await nuevo(); await pasa(n, await otro()); await suelto(Z.u, n, 2300); r = await suelto(A.u, n, 2300); x = await op(n);
    ok(r.guardado && x.did === Z.d && x.cash === 2300 && (await CT.listarCobros({ negocio: B, userId: DUE, cobros: true }, { numero: n })).filas[0].caso === 'doble', '(16) sube después de que otro cerró: no toca el pedido y se marca doble', [r, x]); const doble = n;
    n = await nuevo({ d: F.d }).catch(() => null); { const G = await reparte('Gina'), H = await reparte('Hilda'); n = await nuevo({ d: G.d }); await pasa(n, H); await suelto(G.u, n, 2300);
      const s1 = await R.quitarRepartidor(B, H.d, 'x'); ok(s1.ok && (await op(n)).did === null, '(10) sacar del equipo al que lo tiene sigue funcionando', s1); }

    console.log('3 · Decidir');
    const pide = (id, o = {}) => CT.resolverCobro(o.q ?? { negocio: o.b ?? B, userId: o.u ?? DUE, cobros: o.cobros ?? true }, id, o.d ?? 'cobro', { motivo: o.m, monto: o.monto });
    r = await pide(a.id, { b: B2, u: DUE2 }); ok(!r.ok && !(await CT.listarCobros({ negocio: B2, userId: DUE2, cobros: true })).filas.length, '(24) otro negocio ni lo ve ni lo decide', r);
    SES.uid = DUE2; ok((await AP.repCobros(B)) === null && !(await AP.repCobroDecidir(B, a.id, 'cobro', '', 2300)).ok, '(24) ni por la acción del panel');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ($1, $2, 'staff', 'active', 'Caja', '{ord,pay}'), ($1, $3, 'staff', 'active', 'Despacha', '{dlv}')`, [B, EMP, SOLO]);
    const VE = await persona('Vero'); await q(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ($1, $2, 'staff', 'active', 'Vero', '{ord}')`, [B, VE]);
    SES.uid = VE; r = await AP.repCobroDecidir(B, a.id, 'cobro', '', 2300); x = await AP.repCobros(B, { numero: a.n }); ok(!r.ok && /Cobros/.test(r.mensaje.es) && x?.filas.length === 1 && !x.filas[0].puede.length && x.filas[0].porque, '[5] con «Hoy y pedidos» sin «Cobros»: lo ve y no lo decide', [r, x]);
    r = await pide(a.id, { q: { equipo: { ...staff, puede: (sec) => sec === 'dlv' } } }); ok(!r.ok && /dinero/.test(r.msg.es), '[5] en el equipo, sin el permiso de dinero tampoco', r);
    SES.uid = SOLO; r = await AP.repCobroDecidir(B, a.id, 'cobro', '', 2300); ok(!r.ok && (await AP.repCobros(B)) === null, '(24) quien solo tiene «Entrega» no decide', r);
    await q(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ($1, $2, 'staff', 'active', 'Ana', '{ord,pay}')`, [B, A.u]);
    SES.uid = A.u; r = await AP.repCobroDecidir(B, a.id, 'cobro', '', 2300); x = await AP.repCobros(B, { numero: a.n }); ok(!r.ok && x?.filas[0] && x.filas[0].puede.length === 0 && x.filas[0].porque, '(23) el repartidor que también trabaja en el panel no decide lo suyo', [r, x]);
    const VIEJA = await persona('Vieja'); await mueve((c) => c.query(`update users set status = 'merged', merged_into = $2::uuid where id = $1::uuid`, [VIEJA, A.u]));
    r = await pide(a.id, { q: { equipo: { ...staff, id: VIEJA } } }); ok(!r.ok, '(23) ni una cuenta juntada con la suya, en el equipo', r);
    r = await falla(() => q(`update delivery_late_steps set status = 'resolved', outcome = 'cobro', settled_cents = cash_cents, in_order = false, cash_at = now(), resolved_by = $2::uuid, resolved_as = 'admin', resolved_at = now() where id = $1::bigint`, [a.id, VIEJA])); ok(r?.hint === 'cobro_propio', '(23) y la base lo repite', r);
    r = await pide(a.id, { q: { equipo: { ...staff, cities: ['alt'] } } }); ok(!r.ok, '(24) el equipo, solo en sus ciudades', r);
    ok((await falla(() => q(`update delivery_late_steps set cash_cents = 1 where id = $1::bigint`, [a.id]))) && (await falla(() => q(`delete from delivery_late_steps where id = $1::bigint`, [a.id]))) && (await falla(() => q(`delete from delivery_assignments where driver_id = $1::bigint`, [A.d]))) && (await falla(() => q(`insert into delivery_assignments (operation_id, business_id, city_id, driver_id, driver_user) select id, business_id, city_id, $2::bigint, $3::uuid from operations where number = $1`, [a.n, Z.d, Z.u]))), 'lo que dijo no se cambia ni se borra, y nadie escribe a mano quién lo tuvo');

    await q(`update delivery_settings set proof = true where business_id = $1`, [B]);
    SES.uid = EMP; r = await AP.repCobroDecidir(B, a.id, 'cobro', '', 2300); x = await op(a.n); f = (await filas(a.n))[0];
    ok(r.ok && x.status === 'done' && x.stage === 'delivered' && x.cash === 2300 && x.did === A.d && f.in_order && f.outcome === 'cobro', '(17, 18) «ya cobró» cierra el pedido a su nombre, aunque el negocio pida prueba', [r, x, f]);
    ok(+x.cash_at === +f.cash_at && +x.done_at === +f.cash_at && +f.cash_at === +f.received_at, '[7] sin hora del teléfono, el efectivo queda en la hora en que subió', [x, f]);
    x = await q1(`select e.actor, e.actor_id from operation_events e join operations o on o.id = e.operation_id where o.number = $1 and e.kind = 'delivered'`, [a.n]); ok(x.actor === 'member' && x.actor_id === EMP, '[9] la línea dice quién lo decidió', x);
    await q(`update delivery_settings set proof = false where business_id = $1`, [B]);
    x = await q1(`select note->>'es' as t from operation_events e join operations o on o.id = e.operation_id where o.number = $1 and e.kind = 'delivered'`, [a.n]); ok(/^Lo cerró el negocio · Ana cobró \$23 en efectivo · al negocio \$20 · propina \$3$/.test(x?.t), '(17) [9] con la cuenta de la propina', x);
    r = await pide(a.id); ok(r.ok && r.ya && (await eventos(a.n)) === 1, '(25) decidir dos veces es una', r);
    x = await q(`select actor_id, reason from audit_entries where action = 'pedido.cobro_tarde' and target_id = (select id::text from operations where number = $1)`, [a.n]); ok(x.length === 1 && x[0].actor_id === EMP, '(25) una entrada en la auditoría', x);
    x = await q1(`select count(*)::int as n from notifications where ref_id = $1 and user_id = $2::uuid`, [a.n, CLI]); n = await nuevo(); await suelto(A.u, n, 2300); r = await q1(`select count(*)::int as n from notifications where ref_id = $1 and user_id = $2::uuid`, [n, CLI]);
    ok(x.n === r.n && x.n > 0, '(19) el cliente recibe lo mismo que con el paso normal', [x, r]);

    a = await abierto(1900); r = await pide(a.id); x = await q1(`select note->>'es' as t from operation_events e join operations o on o.id = e.operation_id where o.number = $1 and e.kind = 'delivered'`, [a.n]); ok(r.ok && /faltaron \$1\).*propina \$0$/.test(x?.t), '(17) menos dinero: falta lo que falta', [r, x]);
    ok((await q1(`select count(*)::int as n from notifications where tpl = 'biz_dlv_falta' and ref_id = $1`, [a.n])).n === 1, 'y el negocio se entera de lo que faltó');
    a = await abierto(); await suelto(A.u, a.n, 2100); r = await pide(a.id); ok(!r.ok && /otro monto/.test(r.msg.es), 'si dijo dos montos, hay que elegir uno', r); r = await pide(a.id, { monto: 999 }); ok(!r.ok, 'no vale uno que no dijo', r);
    r = await pide(a.id, { monto: 2100 }); ok(r.ok && (await op(a.n)).cash === 2100, 'y se cierra con el elegido', r);
    f = (await filas(nPanel))[0]; r = await pide(f.id); x = await op(nPanel); ok(r.ok && x.cash === 2100 && x.did === A.d && (await filas(nPanel))[0].in_order, 'cerrado por el panel sin efectivo: se le anota', [r, x]);
    const antes = (await R.corteDe(B)).find((y) => y.id === A.d).hoy; f = (await filas(doble))[0]; r = await pide(f.id); x = await op(doble); const des = (await R.corteDe(B)).find((y) => y.id === A.d).hoy;
    ok(r.ok && x.did === Z.d && x.cash === 2300 && !(await filas(doble))[0].in_order && des.efectivo - antes.efectivo === 2300 && des.propinas === antes.propinas && r.devolver === 2300, 'doble: el pedido no se toca; su efectivo sale entero en el corte, porque hay que devolvérselo al cliente', [r, x, antes, des]);
    f = (await filas(nFuera))[0]; await mueve(async (c) => { await c.query(`update delivery_assignments set from_at = now() - interval '26 hours', to_at = now() - interval '24 hours' where id = $1`, [f.assignment_id]); await c.query(`update delivery_late_steps set phone_at = now() - interval '25 hours', clock_ok = true where id = $1::bigint`, [f.id]); });
    r = await pide(f.id); const ayer = (await q1(`select ((now() - interval '25 hours') at time zone 'America/New_York')::date::text as d`)).d, de = async (d) => (await R.corteDe(B, d)).find((y) => y.id === F.d);
    x = [await de(ayer), await de(null), (await R.repartidoresDe(B)).some((y) => y.id === F.d)]; ok(r.ok && !x[0] && x[1]?.estado === 'removed' && x[1].hoy.efectivo === 2000 && x[1].tarde[0].dia === ayer && x[1].debe === 2000 && x[2] === false, '(20) el retirado sale en el corte del día en que se decide, que dice de qué día es, y no vuelve al equipo', [r, x]);

    a = await abierto(); r = await pide(a.id, { d: 'no_cobro' }); ok(!r.ok, '(22) «no cobró» pide el motivo', r);
    r = await pide(a.id, { d: 'no_cobro', m: 'La clienta dice que no pagó' }); x = await op(a.n); ok(r.ok && x.status === 'confirmed' && x.cash === null && (await pasa(a.n, await otro())).ok, '(22) el pedido sigue y se puede asignar', [r, x]);
    x = await CT.misCobrosTarde(A.u); x = x.find((y) => y.id === a.id); ok(x?.decision === 'no_cobro' && x.motivo && x.puedeNoEstarDeAcuerdo, 'el repartidor ve qué se decidió y por qué', x);
    ok(!(await CT.noDeAcuerdo(Z.u, a.id, 'x')).ok, 'otro repartidor no reclama por él'); r = await CT.noDeAcuerdo(A.u, a.id, 'Sí me pagó'); f = (await filas(a.n))[0]; ok(r.ok && f.status === 'open' && !f.blocks && f.disputed_at && f.incident_id, '«no estoy de acuerdo» lo abre para el equipo, sin parar el pedido', [r, f]);
    r = await pide(a.id, { d: 'sin_efecto', m: 'otra vez' }); ok(!r.ok && /equipo/.test(r.msg.es), 'y el negocio ya no lo decide', r); r = await pide(a.id, { d: 'no_cobro', m: 'Visto con la clienta', q: { equipo: staff } }); ok(r.ok && (await q1(`select status from delivery_incidents where id = $1`, [f.incident_id])).status === 'resolved', 'lo decide el equipo y su caso se cierra', r);
    ok(!(await CT.noDeAcuerdo(A.u, a.id, 'otra')).inc && (await filas(a.n))[0].status === 'resolved', 'y no se reabre otra vez');
    f = await filas(dos); r = await pide(f[0].id); x = await filas(dos); ok(r.ok && x[0].outcome === 'cobro' && x[1].status === 'open' && (await op(dos)).did === A.d, '(26) decidir uno deja el otro abierto', [r, x.map((y) => y.status)]);
    r = await pide(x[1].id); x = await filas(dos); ok(r.ok && !x[1].in_order && (await op(dos)).did === A.d && (await eventos(dos)) === 1, '(26) y el segundo se anota aparte', [r, x[1]]);
    a = await abierto(); await mueve((c) => c.query(`update operations set alcohol = true where number = $1`, [a.n])); x = (await CT.listarCobros({ negocio: B, userId: DUE, cobros: true }, { numero: a.n })).filas[0]; r = await pide(a.id); ok(!r.ok && x.caso === 'alcohol' && !x.puede.includes('cobro') && (await op(a.n)).status === 'confirmed', '(21) con alcohol sin la identificación: el negocio no', [r, x]);
    r = await pide(a.id, { q: { equipo: staff } }); x = await op(a.n); ok(r.ok && x.status === 'confirmed' && x.cash === null && !(await filas(a.n))[0].in_order && !(await q1(`select op_cobro_por_aclarar($1::bigint) as x`, [x.id])).x, '(21) [2] el equipo lo decide: queda anotado y el pedido ya no espera', [r, x]);

    console.log('3b · Un solo efectivo por pedido y repartidor');
    const corte = async (u) => (await R.corteDe(B)).filter((y) => y.id === u.d).reduce((t, y) => t + y.hoy.efectivo + y.hoy.propinas, 0), dic = async (n) => (await q1(`select count(*)::int as n from audit_entries where action = 'repartidor.cobro_tarde' and target_id = (select id::text from operations where number = $1)`, [n])).n;
    let P = await reparte('Pati'); n = await nuevo({ d: P.d }); await suelto(P.u, n, 2300); await R.quitarRepartidor(B, P.d, 'se fue'); r = await suelto(P.u, n, 2300);
    ok(r.ok && !r.guardado && !(await filas(n)).length && (await corte(P)) === 2300, '[1] fuera del equipo, el mismo efectivo otra vez: hecho, sin guardar nada', [r, await corte(P)]);
    r = await suelto(P.u, n, 2500); x = (await CT.listarCobros({ negocio: B, userId: DUE, cobros: true }, { numero: n })).filas[0]; ok(r.guardado && x.caso === 'corrige' && x.anotado === 2300 && !x.detiene && (await corte(P)) === 2300, '[1] otro monto: se guarda como corrección y no suma', [r, x]);
    r = await pide(x.id, { monto: 2500 }); x = await op(n); f = (await filas(n))[0]; ok(r.ok && x.cash === 2500 && f.in_order && f.was_cents === 2300 && (await corte(P)) === 2500, '[1] «ya cobró» sustituye al anterior', [r, x, f, await corte(P)]);
    x = await q1(`select before->>'anotado' as a, after->>'monto' as d from audit_entries where action = 'pedido.cobro_tarde' and target_id = $1`, [x.id]); ok(x?.a === '2300' && x.d === '2500', '[1] con el antes y el después en la auditoría', x);
    r = await suelto(P.u, n, 2300); ok(r.guardado && (await filas(n)).length === 1 && (await op(n)).cash === 2500, '[1] y lo que ya dijo no abre otra', r);
    P = await reparte('Pili'); n = await nuevo({ d: P.d }); await suelto(P.u, n, 2300); r = await suelto(P.u, n, 2100); await Promise.all([suelto(P.u, n, 2100), suelto(P.u, n, 2200)]); f = await filas(n); ok(r.guardado && f.length === 1 && f[0].other_cents === 2200 && f[0].changes === 1, '[1, 6] en el equipo, igual: una declaración con el segundo monto al lado', f);
    r = await pide(f[0].id, { d: 'no_cobro', m: 'Fueron 23' }); ok(r.ok && (await op(n)).cash === 2300 && (await corte(P)) === 2300, '[1] si no vale, el pedido sigue con lo suyo', r);
    const V0 = await L('cobros').vendidoHoy(B); 
    n = await nuevo({ d: P.d }); await suelto(P.u, n, 2300); const V1 = await L('cobros').vendidoHoy(B); await suelto(P.u, n, 2400); f = await filas(n); await pide(f[0].id, { monto: 2400 }); const V2 = await L('cobros').vendidoHoy(B); ok(V1.n === V0.n + 1 && V2.n === V1.n && V2.cents === V1.cents, '[1] «Vendido hoy» cuenta el pedido una vez', [V0, V1, V2]);
    { x = await q1(`select sum(case when cash_collected_cents is not null then cash_collected_cents - least(cash_collected_cents, total_cents - tip_cents) end)::int as p from operations where driver_id = $1::bigint`, [P.d]); const h = (await R.corteDe(B)).find((z) => z.id === P.d).hoy; ok(h.propinas === x.p && x.p === 700, '[1] la propina es la del último monto, una vez', [h, x]); }
    n = await nuevo(); await quita(n); r = await suelto(A.u, n, 2300); { const antes2 = (await q1(`select count(*)::int as n from notifications where ref_id = $1`, [n])).n, au = await dic(n); await suelto(A.u, n, 2200); await suelto(A.u, n, 2200); ok((await q1(`select count(*)::int as n from notifications where ref_id = $1`, [n])).n === antes2 && (await dic(n)) === au + 1, '[6] otro monto se anota una vez y no avisa'); }
    f = (await filas(n))[0]; await pide(f.id, { d: 'sin_efecto', m: 'prueba' }); r = await suelto(A.u, n, 2300); x = await filas(n); ok(r.guardado && /ya se había decidido/.test(r.msg.es) && x.length === 1 && x[0].status === 'resolved', '[6] decidido, lo mismo no se abre otra vez, y se dice', r);
    P = await reparte('Tope'); const tope = 5; await ponTope(tope); n = await nuevo({ d: P.d }); await quita(n); await suelto(P.u, n, 2300); await mueve((c) => c.query(`update delivery_late_steps set changes = $2::int where driver_user = $1::uuid`, [P.u, tope - 1]));
    const n9 = await nuevo({ d: P.d }); await quita(n9); r = await suelto(P.u, n9, 2300); x = await suelto(P.u, n, 1000); ok(!r.ok && !r.guardado && !r.fin && !(await filas(n9)).length && !x.guardado && !x.fin, '[6] pasado el tope del día, se queda en el teléfono para después', [r, x]);
    r = await suelto(P.u, n, 2300); ok(r.guardado, '[6] y lo ya guardado se sigue contestando igual', r); await ponTope(200);
    n = await nuevo(); r = await suelto(Z.u, n, 2300); ok(r.fin === true && !r.guardado, '[4] un cobro que no se puede guardar lo dice: el teléfono deja de insistir', r);

    console.log('3c · Decidido, el pedido sigue');
    const DDV = (n, st, rec) => mueve((c) => c.query(`insert into drive_deliveries (operation_id, business_id, city_id, attempt, external_delivery_id, status, picked_up_at) select id, business_id, city_id, 1, 'tl-prueba-' || id, $2, case when $3 then now() end from operations where number = $1 on conflict do nothing`, [n, st, rec]));
    const caso = (n) => q(`select i.id::text, i.note->>'es' as t, (select q.status from queue_items q where q.queue = 'entrega' and q.subject_id = i.id::text order by q.id desc limit 1) as cola from delivery_incidents i join operations o on o.id = i.operation_id where o.number = $1 and i.note->>'es' like '%devolverle ese dinero%'`, [n]);
    const conDD = async () => { P = await reparte('Dani'); const n = await nuevo({ d: P.d }); await quita(n); await DDV(n, 'created', false); await suelto(P.u, n, 2300); const y = (await CT.listarCobros({ negocio: B, userId: DUE, cobros: true }, { numero: n })).filas[0], z = await pide(y.id); ok(y.caso === 'doordash' && z.ok && (await op(n)).status === 'confirmed' && (await corte(P)) === 2300, '[2] con DoorDash: «ya cobró» lo anota y el pedido sigue', [y, z]); return n; };
    n = await conDD(); await mueve((c) => c.query(`update drive_deliveries set status = 'delivered', picked_up_at = now() where external_delivery_id = 'tl-prueba-' || (select id from operations where number = $1)`, [n])); await q(`update operations set status = 'done', stage = 'delivered', done_at = now() where number = $1`, [n]);
    await CT.barrerCobrosTarde(); ok((await op(n)).status === 'done' && (await corte(P)) === 2300 && !(await caso(n)).length, '[2] final 1 · DoorDash lo entrega: se cuenta una vez', await corte(P));
    n = await conDD(); await mueve((c) => c.query(`update drive_deliveries set status = 'cancelled' where external_delivery_id = 'tl-prueba-' || (select id from operations where number = $1)`, [n])); r = await PED.cambiarPaso(B, n, 'entregado', DUE); ok(r.ok && (await op(n)).status === 'done' && (await corte(P)) === 2300, '[2] final 2 · lo cierra el negocio: se cuenta una vez', [r, await corte(P)]);
    n = await conDD(); await mueve((c) => c.query(`update drive_deliveries set status = 'cancelled' where external_delivery_id = 'tl-prueba-' || (select id from operations where number = $1)`, [n])); r = await pasa(n, P); x = await suelto(P.u, n, 2300); ok(r.ok && x.ok && (await op(n)).cash === 2300 && (await corte(P)) === 2300, '[2] final 3 · vuelve a él y lo entrega: se cuenta una vez', [r, x, await corte(P)]);
    n = await conDD(); await mueve((c) => c.query(`update drive_deliveries set status = 'cancelled' where external_delivery_id = 'tl-prueba-' || (select id from operations where number = $1)`, [n])); await q(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now() where number = $1`, [n]); await CT.barrerCobrosTarde(); await CT.barrerCobrosTarde(); x = await caso(n);
    ok((await op(n)).status === 'cancelled' && x.length === 1 && x[0].cola === 'open' && x[0].t.split('devolverle').length === 2, '[2] final 4 · se cancela: el equipo recibe un caso, uno, para devolver el efectivo', x);
    n = await nuevo(); await quita(n); await q(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now() where number = $1`, [n]); await suelto(A.u, n, 2300); f = (await filas(n))[0]; r = await pide(f.id); x = await caso(n); ok(r.ok && x.length === 1 && x[0].cola === 'open', '[2] ya cancelado al decidir: el caso sale en el momento', [r, x]);
    { P = await reparte('Hora'); const h = async (ms) => { const n = await nuevo({ d: P.d }); await quita(n); await suelto(P.u, n, 2300, new Date(Date.now() + ms).toISOString()); const y = (await filas(n))[0]; const z = await pide(y.id); const w = (await filas(n))[0]; const au = await q1(`select after->>'horaCambiada' as h from audit_entries where action = 'pedido.cobro_tarde' and target_id = $1::text`, [y.operation_id]); return { ok: z.ok, reloj: w.clock_ok, igual: +w.cash_at === +w.received_at, au: au?.h }; };
      const a1 = await h(864e5), a2 = await h(-864e5), a3 = await h(0); ok([a1, a2].every((y) => y.ok && !y.reloj && y.igual && y.au === 'true') && a3.reloj && !a3.au, '[7] hora en el futuro o de antes de tenerlo: la de la subida, y queda anotado', [a1, a2, a3]); }

    console.log('3d · Con «Pasar un pedido»');
    const corteDe1 = async (u) => (await R.corteDe(B)).filter((y) => y.id === u.d).reduce((t, y) => t + y.hoy.efectivo + y.hoy.propinas, 0);
    const avisosDe = async (n, tpl, u) => (await q1(`select count(*)::int as n from notifications where ref_id = $1 and tpl = $2 and user_id = $3::uuid`, [n, tpl, u])).n;
    const unico = async (n) => (await CT.listarCobros({ negocio: B, userId: DUE, cobros: true }, { numero: n })).filas;
    { const P1 = await reparte('Uno'), P2 = await reparte('Dos'), P3 = await reparte('Tres');
      // (a) Con un cobro por aclarar no se abre ni se confirma un cambio.
      n = await nuevo({ d: P1.d }); await quita(n); await suelto(P1.u, n, 2300); r = await R.asignarRepartidor(B, n, P2.d, DUE); ok(!r.ok && /ya cobró/.test(r.msg.es) && r.msg.en && !(await pase(n)), '[pase a] nadie lo lleva y hay un cobro por aclarar: no se pide', r);
      n = await nuevo({ d: P1.d }); await pasa(n, P2); await suelto(P1.u, n, 2300); r = await pidePase(n, P3); ok(!r.ok && /ya cobró/.test(r.msg.es) && (await pase(n)).status === 'accepted' && (await op(n)).did === P2.d, '[pase a] lo lleva otra persona y hay un cobro por aclarar: tampoco', r);
      await mueve((c) => c.query(`insert into delivery_handoffs (operation_id, city_id, business_id, from_driver, to_driver, reason, expires_at) select id, city_id, business_id, driver_id, $2::bigint, 'otro', now() + interval '20 minutes' from operations where number = $1`, [n, P3.d]));
      r = await PASE.responderPase(P3.u, (await pase(n)).id, true); ok(!r.ok && /aclarando un cobro/.test(r.msg.es) && r.msg.en && (await op(n)).did === P2.d, '[pase a] uno que quedó abierto no se confirma, y lo dice', r);
      r = await PASE.responderPase(P3.u, (await pase(n)).id, false); ok(r.ok && (await pase(n)).status === 'declined', '[pase a] «No puedo» sí se puede', r);
      // (c) y (d) El de antes cobró: su cobro cierra el pedido a su nombre; lo que diga después quien lo llevaba va a decisión y cada uno a su corte.
      x = (await unico(n))[0]; ok(x.caso === 'espera' && x.loLleva === 'Dos' && x.detiene, '[pase c] el cobro del repartidor anterior va a decisión y dice quién lo lleva', x);
      r = await suelto(P2.u, n, 2300); ok(!r.ok && r.guardado && (await op(n)).status === 'confirmed', '[pase c] mientras tanto, el del nuevo también queda por decidir', r);
      const f1 = (await filas(n)).find((y) => y.did === P1.d), f2 = (await filas(n)).find((y) => y.did === P2.d); r = await CT.resolverCobro({ negocio: B, userId: DUE, cobros: true }, f1.id, 'cobro', {}); x = await op(n); ok(r.ok && x.status === 'done' && x.did === P1.d && x.cash === 2300, '[pase c] «ya cobró» del anterior: queda a su nombre', [r, x]);
      ok(await avisosDe(n, 'drv_quitado', P2.u) === 1, '[pase c] a quien lo llevaba se le dice una vez');
      ok(await corteDe1(P1) === 2300 && await corteDe1(P2) === 0, '[pase d] solo cuenta para el que cobró', [await corteDe1(P1), await corteDe1(P2)]);
      r = await CT.resolverCobro({ negocio: B, userId: DUE, cobros: true }, f2.id, 'no_cobro', { motivo: 'Lo cobró el otro' }); ok(r.ok && await corteDe1(P1) === 2300 && await corteDe1(P2) === 0, '[pase d] y el otro, decidido que no, no suma', r); }
    { const P1 = await reparte('Uno'), P2 = await reparte('Dos'); // (d) el otro orden: primero cierra el nuevo.
      n = await nuevo({ d: P1.d }); await pasa(n, P2); r = await suelto(P2.u, n, 2300); ok(r.ok && await corteDe1(P2) === 2300, '[pase c] el nuevo lo entrega y cobra', r);
      r = await suelto(P1.u, n, 2300); x = (await unico(n))[0]; ok(!r.ok && r.guardado && x.caso === 'doble' && !x.detiene && await corteDe1(P1) === 0 && await corteDe1(P2) === 2300, '[pase c] después sube el del anterior: a decisión, sin tocar el pedido ni los cortes', [r, x]);
      r = await suelto(P2.u, n, 2300); ok(r.ok && !r.guardado && (await filas(n)).length === 1 && await corteDe1(P2) === 2300, '[pase c] el nuevo lo repite: no cuenta dos veces', r);
      r = await CT.resolverCobro({ negocio: B, userId: DUE, cobros: true }, x.id, 'cobro', {}); x = await op(n); ok(r.ok && x.did === P2.d && x.cash === 2300 && await corteDe1(P1) === 2300 && await corteDe1(P2) === 2300, '[pase d] si los dos cobraron, cada uno lo suyo en su corte', [r, x]); }
    { const P1 = await reparte('Uno'), P2 = await reparte('Dos'), P3 = await reparte('Tres'); // (b) Un cambio abierto cuando llega el cobro.
      n = await nuevo({ d: P1.d }); await quita(n); r = await R.asignarRepartidor(B, n, P2.d, DUE); ok(r.ok && r.pendiente && (await pase(n)).status === 'open', '[pase b] se lo piden a otra persona', r);
      r = await suelto(P1.u, n, 2300); ok(r.guardado && (await pase(n)).status === 'cancelled' && (await op(n)).did === null, '[pase b] sube el cobro de quien lo tenía: el cambio se cierra y el pedido espera sin repartidor', [r, await pase(n)]);
      await PASE.vencerPases(); await PASE.vencerPases(); ok(await avisosDe(n, 'drv_pasar_no', P2.u) === 1, '[pase b] a quien lo esperaba se le dice una vez'); r = await PASE.responderPase(P2.u, (await pase(n)).id, true); ok(!r.ok && (await op(n)).did === null, '[pase b] y ya no lo puede tomar', r);
      r = await CT.resolverCobro({ negocio: B, userId: DUE, cobros: true }, (await filas(n))[0].id, 'no_cobro', { motivo: 'No pagó' }); x = await pasa(n, P2); ok(r.ok && x.ok && (await op(n)).did === P2.d, '[pase b] decidido que no cobró, se vuelve a pedir y se confirma', [r, x]);
      await pidePase(n, P3); await suelto(P1.u, n, 2300); ok((await pase(n)).status === 'open', '[pase b] lo que ya se decidió no cierra otro cambio'); r = await suelto(P2.u, n, 2300); ok(r.ok && (await op(n)).did === P2.d && (await pase(n)).status === 'cancelled', '[pase b] quien todavía lo lleva lo entrega y el cambio se cierra', r);
      const P4 = await reparte('Cuatro'); n = await nuevo({ d: P4.d }); await pasa(n, P1); await pidePase(n, P3); r = await suelto(P4.u, n, 2300); ok(r.guardado && (await pase(n)).status === 'cancelled' && (await op(n)).did === P1.d, '[pase b] con otra persona llevándolo, se queda con ella', [r, await pase(n)]); }
    { let mal = null, i = 0; for (; i < 8 && !mal; i++) { // (e) A la vez, con dos personas en cada lado.
        const P1 = await reparte('Uno'), P2 = await reparte('Dos'); n = await nuevo({ d: P1.d }); await quita(n); await R.asignarRepartidor(B, n, P2.d, DUE); const h = (await pase(n)).id;
        const t = await Promise.allSettled([PASE.responderPase(P2.u, h, true), suelto(P1.u, n, 2300), i % 2 ? PASE.cancelarPase(B, n) : PASE.vencerPases(), R.quitarRepartidor(B, P1.d, 'x')]); const e = t.find((k) => k.status === 'rejected'); f = await filas(n); x = await op(n);
        if (e) mal = String(e.reason?.message); else if (f.length !== 1 || !f[0].blocks || x.status !== 'confirmed' || (await pase(n)).status === 'open') mal = JSON.stringify([f, x, await pase(n)]);
        const t2 = await Promise.allSettled([CT.resolverCobro({ negocio: B, userId: DUE, cobros: true }, f[0]?.id, 'cobro', {}), PASE.responderPase(P2.u, h, true), PASE.vencerPases()]); const e2 = t2.find((k) => k.status === 'rejected'); if (e2) mal = String(e2.reason?.message); }
      ok(!mal, '[pase e] confirmar, cobrar tarde, cancelar, sacar del equipo a quien cobró y decidir, a la vez: sin interbloqueo y sin perder el cobro', mal); }

    console.log('3e · Con una cuenta juntada');
    { const V = await reparte('Vera'), W = await persona('Wanda'); n = await nuevo({ d: V.d }); await suelto(V.u, n, 2300); const n2 = await nuevo({ d: V.d }); await quita(n2); await suelto(V.u, n2, 2300); await mueve((c) => c.query(`update users set status = 'merged', merged_into = $2::uuid where id = $1::uuid`, [V.u, W]));
      r = await suelto(W, n, 2300); ok(r.ok && !r.guardado && !(await filas(n)).length, '[5] la cuenta que quedó reenvía el mismo efectivo: hecho, sin guardar nada', r);
      r = await suelto(W, n, 2500); x = (await unico(n))[0]; ok(r.guardado && x.caso === 'corrige' && x.anotado === 2300, '[5] con otro monto, es una corrección', [r, x]); r = await CT.resolverCobro({ negocio: B, userId: DUE, cobros: true }, x.id, 'cobro', { monto: 2500 }); ok(r.ok && (await op(n)).cash === 2500 && await corteDe1(V) === 2500, '[5] que sustituye y no suma', [r, await corteDe1(V)]);
      r = await suelto(W, n2, 2300); ok(r.guardado && (await filas(n2)).length === 1, '[5] y lo que ya declaró la otra cuenta no se declara dos veces', r); }

    console.log('4 · A la vez');
    a = await abierto(); r = await Promise.all([pide(a.id), pide(a.id), pide(a.id, { d: 'no_cobro', m: 'no pagó' }), pide(a.id, { q: { equipo: staff } })]); f = (await filas(a.n))[0]; x = await op(a.n);
    ok(f.status === 'resolved' && (f.outcome === 'cobro' ? x.status === 'done' && (await eventos(a.n)) === 1 : x.status === 'confirmed') && r.filter((y) => y.ok && !y.ya).length === 1, '(25) cuatro decisiones a la vez: una', [r, x]);
    for (let i = 0; i < 6; i++) { n = await nuevo(); await otro(); await pidePase(n, Z); await Promise.all([suelto(A.u, n, 2300), PASE.responderPase(Z.u, (await pase(n)).id, true)]); f = await filas(n); x = await op(n);
      if (!(x.status === 'done' && x.did === A.d && x.cash === 2300 && !f.length || x.status === 'confirmed' && f.length === 1 && f[0].blocks)) { ok(false, 'entregar y reasignar a la vez: se cobra o se guarda', [x, f]); break; } if (i === 5) ok(true, 'entregar y reasignar a la vez (6 veces): se cobra o se guarda, nunca se pierde'); }
    { // Con el pedido tomado por otra conexión: el paso espera y lee lo nuevo; una base con prisa falla sin dejar nada a medias.
      n = await nuevo(); const c = await db.connect(); await c.query('begin'); await c.query(`update operations set driver_id = null where number = $1`, [n]); const p = suelto(A.u, n, 2300); await new Promise((z) => setTimeout(z, 300)); await c.query('commit'); r = await p; ok(r.guardado && (await filas(n)).length === 1, 'el pedido cambia mientras el paso espera: se guarda', r);
      f = (await filas(n))[0]; const c2 = await db.connect(); await c.query('begin'); await c.query(`select 1 from operations where number = $1 for update`, [n]); await c2.query('begin'); await c2.query(`set local lock_timeout = '400ms'`);
      x = await falla(() => c2.query(`update operations set driver_id = $2::bigint where number = $1`, [n, Z.d])); await c2.query('rollback'); await c.query('rollback'); c.release(); c2.release(); ok(x?.code === '55P03' && (await op(n)).did === null, 'y quien no puede esperar falla limpio', x);
      // Asignar a otro mientras se guarda el cobro: gana quien tomó el pedido primero y el otro ve lo que quedó.
      const n2 = await nuevo(); await quita(n2); const d = await db.connect(); await d.query('begin'); await d.query(`select 1 from operations where number = $1 for update`, [n2]);
      await d.query(`insert into delivery_late_steps (operation_id, business_id, city_id, assignment_id, driver_id, driver_user, cash_cents) select a.operation_id, a.business_id, a.city_id, a.id, a.driver_id, a.driver_user, 2300 from delivery_assignments a join operations o on o.id = a.operation_id where o.number = $1`, [n2]);
      const p2 = R.asignarRepartidor(B, n2, (await otro()).d, DUE); await new Promise((z) => setTimeout(z, 300)); await d.query('commit'); d.release(); r = await p2; ok(!r.ok && /ya cobró/.test(r.msg.es) && (await op(n2)).did === null, 'asignar mientras se guarda el cobro: ve el cobro y no asigna', r); }

    { // [3] «No estoy de acuerdo» y el barrido contra quien decide: los tres toman el pedido primero.
      let mal = null; for (let i = 0; i < 6; i++) { const y = await abierto(); await pide(y.id, { d: 'no_cobro', m: 'no pagó' }); const z = await abierto(); await mueve((c) => c.query(`update delivery_late_steps set received_at = now() - interval '25 hours' where id = $1::bigint`, [z.id]));
        const t = await Promise.allSettled([CT.noDeAcuerdo(A.u, y.id, 'sí pagó'), pide(y.id, { d: 'sin_efecto', m: 'x x x', q: { equipo: staff } }), CT.barrerCobrosTarde(), pide(z.id)]); const e = t.find((k) => k.status === 'rejected'); if (e) { mal = String(e.reason?.message); break; } }
      ok(!mal, '[3] sin interbloqueos (6 veces)', mal);
      const y = await abierto(), c = await db.connect(); await pide(y.id, { d: 'no_cobro', m: 'no pagó' }); await c.query('begin'); await c.query(`select 1 from operations where number = $1 for update`, [y.n]); const p = CT.noDeAcuerdo(A.u, y.id, 'sí'); await new Promise((k) => setTimeout(k, 300));
      x = await falla(() => c.query(`select 1 from delivery_late_steps where id = $1::bigint for update nowait`, [y.id])); await c.query('commit'); c.release(); r = await p; ok(!x && r.ok, '[3] mientras espera el pedido no tiene tomada la fila', [x, r]); }
    { // La cola del teléfono, con el archivo real y un almacén en memoria.
      const mem = new Map(), alm = { todos: async () => [...mem.values()].map((y) => ({ ...y })), poner: async (_t, y) => { mem.set(y.id, { ...y }); }, quitar: async (_t, id) => { mem.delete(id); }, leer: async () => null };
      const K = cargarApp('apps/web/app/repartidor/sin-conexion/local.ts', { 'apps/web/lib/nativo/almacen.ts': { REPARTIDOR: () => alm }, 'apps/web/lib/nativo/puente.ts': { esApp: () => false } });
      const p1 = { numero: '1', paso: 'entregado', efectivo: 2300, at: 1000 }; await K.ponerPaso(p1); await K.ponerPaso({ numero: '2', paso: 'llegue', at: 2000 }); await K.quitarPaso(p1); ok((await K.leerCola()).map((y) => y.numero).join() === '2', '(27) quitar uno no toca los demás');
      await K.ponerPaso(p1); await K.reemplazarPaso({ ...p1, efectivo: 2100, at: 3000 }); await K.quitarPaso(p1); x = (await K.leerCola()).find((y) => y.numero === '1'); ok(x?.efectivo === 2100, '(27) lo que se tocó durante el envío sobrevive', x);
      const es = []; let y = p1; for (let i = 0; i < 6; i++) { y = K.conEspera(y, 0); es.push(y.luego / 1000); } ok(es.join() === '15,60,300,900,900,900', '[4] los reintentos se espacian: 15 s, 1, 5 y 15 min', es);
      ok(!K.toca(y, false, 1000) && K.toca(y, true, 1000) && K.toca(y, false, 900000) && !K.toca({ ...y, alto: { es: 'x', en: 'x' } }, true), '[4] al volver la señal, enseguida; lo parado, nunca');
      const pa = { ...p1, at: 5000, numero: '3', alto: { es: 'No es tuyo', en: 'Not yours' } }; await K.ponerPaso(pa); x = (await K.leerCola()).find((z) => z.numero === '3'); await K.quitarParado('1', 3000); await K.quitarParado('3', 5000); ok(x?.alto?.es === 'No es tuyo' && (await K.leerCola()).map((z) => z.numero).sort().join() === '1,2', '[4] el cobro parado sigue a la vista con su motivo hasta que la persona lo quita', await K.leerCola()); }
    { SES.uid = A.u; let t = 0; n = await nuevo(); for (let i = 0; i < 42; i++) { const y = await AR.repPaso(n, 'llegue'); if (/Demasiados/.test(y.msg?.es ?? '')) t++; } ok(t >= 1 && t <= 3, '[4] repPaso tiene tope por persona', t); }

    console.log('5 · El plazo y los datos');
    a = await abierto(); const hace = (h) => mueve((c) => c.query(`update delivery_late_steps set received_at = now() - make_interval(hours => $2::int) where id = $1::bigint`, [a.id, h])), al = () => q1(`select count(*)::int as n from money_alerts where kind = 'cash_late_stuck' and subject_id = 'cobro:' || $1`, [a.id]);
    await CT.barrerCobrosTarde(); f = (await filas(a.n))[0]; ok(!f.team_at && !f.alert_at && !(await al()).n, 'recién llegado: nada');
    await hace(25); await CT.barrerCobrosTarde(); await CT.barrerCobrosTarde(); f = (await filas(a.n))[0]; x = await q(`select status from queue_items where queue = 'entrega' and subject_kind = 'delivery_incident' and subject_id = $1`, [String(f.incident_id)]);
    ok(f.team_at && x.length === 1 && x[0].status === 'open' && f.status === 'open' && !(await al()).n, '(31) a las 24 horas pasa a la cola del equipo, una vez', [f, x]);
    await hace(73); await CT.barrerCobrosTarde(); await CT.barrerCobrosTarde(); f = (await filas(a.n))[0]; ok((await al()).n === 1 && f.status === 'open' && (await op(a.n)).status === 'confirmed', '(31) a las 72 sale la alerta y nada se decide solo', f);
    r = await pide(a.id); x = await q1(`select status from queue_items where queue = 'entrega' and subject_kind = 'delivery_incident' and subject_id = $1`, [String(f.incident_id)]); ok(r.ok && x.status === 'decided', 'al decidir, su caso sale de la cola', [r, x]);
    x = await q(`select tabla, columna, accion from data_map where tabla in ('delivery_assignments', 'delivery_late_steps')`).catch((e) => [{ e: e.message }]); ok(x.length === 5 && x.every((y) => y.accion === 'guardar') && (await q(`select 1 from data_map where tabla in ('delivery_assignments', 'delivery_late_steps') and exporta is not null`)).length === 2, '(32) las dos tablas están en el mapa de datos', x);
  } catch (e) { fallas++; console.log('  ✗ se cayó:', e.stack?.slice(0, 1500)); }
  finally { await (eraTope ? ponTope(eraTope.value) : q(`delete from platform_config where key = 'cobro_tarde_dia'`)).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} fallas` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
