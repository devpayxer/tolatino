// C-7a (docs/diseno/plan/comida-parte-4.md, O1 y O2; 1502) · Un pedido para otra persona: quién puede leer sus datos, cuándo se borran y con qué no se puede. Archivos REALES contra la base, sin servidor.
// Uso: node pruebas/e2e/c7-otra-base.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 600)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('c7otra', 'Cocina de otra', ['comida.otra_persona']), { B, DU, q, q1, L, persona, flag, mueve, pide } = K;
  const RB = L('recibe-otra'), AC = L('acceso-db'), RET = L('datos/retener'), TEL = '+15705550134', ROSA = { nombre: 'Rosa', telefono: '(570) 555-0134', nota: 'Está en el patio' };
  const idDe = async (n) => (await q1(`select id::text from operations where number = $1`, [n])).id, falla = async (f) => { try { await f(); return null; } catch (e) { return e.hint ?? e.message; } };
  const fila = (n) => AC.qAcceso({ sistema: 'pruebas' }, `select r.* from operation_recibe r join operations o on o.id = r.operation_id where o.number = $1`, [n]).then((r) => r.rows[0]);
  try {
    ok(K.antes.length === 1 && !K.antes[0].enabled, 'el interruptor nace apagado', K.antes);
    const P = await K.plato('Pollo', 'Chicken', 2000), LIN = [{ item: P, ch: {}, q: 1 }];
    let u = await persona('Ana'), r = await pide(u, LIN, { recibe: ROSA });
    ok(!r.ok && r.recibe && /no se puede pedir para otra persona/.test(r.msg.es), 'apagado: se dice, y no se pide a nombre de quien no es', r);
    await flag('comida.otra_persona', ['abe']); r = await pide(u, LIN, { recibe: ROSA }); ok(!r.ok, 'encendido en otra ciudad: tampoco', r);
    await flag('comida.otra_persona', ['hzl']); ok((await K.PEDIR.menuPublico(B, 'es', u)).estado.otraPersona === true, 'encendido en la suya: la pantalla lo ofrece');

    console.log('Lo que se escribe');
    for (const [v, t, re] of [[{ nombre: '', telefono: TEL }, 'sin nombre', /nombre/], [{ nombre: 'R' }, 'nombre de una letra', /nombre/], [{ nombre: 'Rosa 570 555 0134' }, 'un teléfono en el nombre', /nombre/], [{ nombre: 'Rosa', telefono: '12' }, 'un teléfono que no es', /teléfono/], [{ nombre: 'Rosa', nota: 'llama al 570-555-0134' }, 'un teléfono en la nota', /teléfonos/], ['x', 'cualquier cosa', /Revisa/]]) {
      r = await pide(u, LIN, { recibe: v }); ok(!r.ok && r.recibe && re.test(r.msg.es) && !!r.msg.en, `${t}: ${r.msg?.es}`, r); }
    ok((await q1(`select count(*)::int as n from operations where user_id = $1::uuid`, [u])).n === 0, 'y ninguno dejó un pedido ni una tarjeta retenida');
    r = await pide(u, LIN, { recibe: { nombre: 'Rosa' } }); ok(r.ok, 'para recoger basta el nombre', r);
    const ana = await persona('Ana'), dir = await K.casa(ana), dlv = { modo: 'delivery', direccion: dir };
    r = await pide(ana, LIN, { ...dlv, recibe: { nombre: 'Rosa' } }); ok(!r.ok && r.recibe && /puerta/.test(r.msg.es), 'a domicilio hace falta el teléfono', r);
    r = await pide(ana, LIN, { ...dlv, recibe: ROSA }); ok(r.ok, 'a domicilio, con todo', r); const num = r.numero, id = await idDe(num); let f = await fila(num);
    ok(f.nombre === 'Rosa' && f.telefono === TEL && f.nota === 'Está en el patio' && f.user_id === ana && f.business_id === B && f.city_id === 'hzl', 'se guarda con su pedido', f);
    r = await pide(await persona('Leo'), LIN); ok(r.ok && !(await fila(r.numero)), 'sin eso, el pedido es como siempre'); const suyo = r.numero;

    console.log('Quién lo ve');
    const otra = await persona('Otra'), emp = await persona('Mesera');
    ok((await RB.recibeDelCliente(ana, num))?.nombre === 'Rosa', 'quien pidió'); ok((await RB.recibeDelCliente(otra, num)) === null, 'otra persona, no');
    let m = await RB.recibeDelNegocio(B, DU, [num, suyo]); ok(m.size === 1 && m.get(num).nombre === 'Rosa' && m.get(num).telefono === null, 'el negocio, sin aceptar: el nombre, no el teléfono', [...m]);
    let a = await L('pedidos').cambiarPaso(B, num, 'aceptar', DU); ok(a.ok, 'lo acepta', a);
    m = await RB.recibeDelNegocio(B, DU, [num]); ok(m.get(num).telefono === TEL, 'aceptado: también el teléfono, para llamar a la puerta', [...m]);
    ok((await RB.recibeDelNegocio(B, otra, [num])).size === 0 && (await RB.recibeDelNegocio(B, emp, [num])).size === 0, 'quien no atiende pedidos ahí, nada'); ok((await RB.recibeDelNegocio('otro-negocio', DU, [num])).size === 0, 'otro negocio, nada');
    const cruda = async (acc) => (await AC.qAcceso(acc, `select 1 from operation_recibe where operation_id = $1::bigint`, [id])).rowCount;
    ok(await cruda({ usuario: ana }) === 1 && await cruda({ usuario: otra }) === 0 && await cruda({ negocio: 'otro' }) === 0, 'la base lo separa igual');
    // 1520 · La base decide con la persona que entró, no solo con el negocio.
    const COC = await persona('Cocina'), CIT = await persona('Citas'); // dos del equipo: una atiende pedidos; la otra, no
    for (const [u, partes] of [[COC, '{ord}'], [CIT, '{own}']]) await q(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ($1, $2::uuid, 'staff', 'active', 'Equipo', $3::text[])`, [B, u, partes]);
    const deNegocio = async (acc, p, neg = B) => AC.qAcceso(acc, `select nombre, telefono, nota from recibe_de_negocio($1, $2::uuid, $3::text[])`, [neg, p, [num]]).then((r) => r.rows, (e) => e.message);
    ok(await cruda({ negocio: B }) === 0 && await cruda({ equipo: DU }) === 0 && await cruda({ usuario: DU }) === 0 && await cruda({ usuario: COC }) === 0, 'la tabla, solo quien pidió y el sistema');
    { const a = await deNegocio({ usuario: DU }, DU), b = await deNegocio({ usuario: COC }, COC); ok(a.length === 1 && a[0].nombre === 'Rosa' && a[0].telefono === TEL && b.length === 1 && b[0].nota === 'Está en el patio', 'la dueña y quien atiende pedidos los reciben', { a, b }); }
    ok((await RB.recibeDelNegocio(B, COC, [num])).get(num)?.nombre === 'Rosa' && (await RB.recibeDelNegocio(B, CIT, [num])).size === 0, 'en la app, igual: quien atiende sí; quien no atiende, nada');
    { const x = [await deNegocio({ usuario: CIT }, CIT), await deNegocio({ usuario: CIT }, DU), await deNegocio({ negocio: B }, DU), await deNegocio({ equipo: DU }, DU), await deNegocio({ usuario: DU }, DU, 'otro-negocio')]; ok(x.every((y) => Array.isArray(y) && !y.length), 'quien no atiende, quien pregunta por otra persona y otro negocio: nada', x); }
    { await mueve(id, `update operations set status = 'done', done_at = now() - interval '30 days' where id = $1::bigint`); const a = await deNegocio({ usuario: DU }, DU); await mueve(id, `update operations set status = 'confirmed', done_at = null where id = $1::bigint`); ok(a.length === 1 && a[0].telefono === null && a[0].nombre === 'Rosa', 'el teléfono, en la base también solo mientras vería el del cliente', a); }
    ok(await RB.esParaOtra(DU, id) === true && await RB.cuantosParaOtra(DU, B) === 2 && (await AC.qAcceso({ usuario: otra }, `select recibe_hay($1::bigint) as h, recibe_cuantos($2) as n`, [id, B]).then((r) => r.rows[0].h === false && r.rows[0].n === 0, () => false)), 'el equipo de To\'Latino sabe si lo hay y cuántos; los demás, ni eso');
    const REP = await persona('Reparte'), drv = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, kind, status, display_name) values ($1, 'hzl', $2::uuid, 'fixed', 'active', 'Luis') returning id::text`, [B, REP])).id;
    ok((await RB.recibeDelReparto(REP)).size === 0, 'un repartidor que no lo lleva, nada'); await mueve(id, `update operations set driver_id = $2::bigint where id = $1::bigint`, [drv]);
    ok((await RB.recibeDelReparto(REP)).get(num)?.telefono === TEL, 'quien lo lleva: nombre, teléfono y nota'); ok((await L('repartidor').misEntregas(REP)).find((x) => x.num === num || x.numero === num || x.id === num)?.recibe?.nombre === 'Rosa', 'y sale en Mis entregas');
    ok(await cruda({ usuario: REP }) === 0, 'pero no lee la tabla'); ok((await AC.qAcceso({ usuario: otra }, `select * from recibe_de_reparto($1::uuid)`, [REP])).rowCount === 0, 'ni otro pregunta por él');
    await q(`update delivery_drivers set status = 'removed', removed_at = now() where id = $1::bigint`, [drv]).catch(() => mueve(drv, `update delivery_drivers set status = 'removed' where id = $1::bigint`)); ok((await RB.recibeDelReparto(REP)).size === 0, 'si ya no reparte ahí, nada');
    await mueve(drv, `update delivery_drivers set status = 'active' where id = $1::bigint`); await mueve(id, `update operations set status = 'done', done_at = now() where id = $1::bigint`); ok((await RB.recibeDelReparto(REP)).size === 0, 'entregado: deja de verlo');
    const txt = JSON.stringify(await q(`select title, body, vars from notifications where ref_id = $1`, [num]).catch(() => q(`select title, body from notifications where ref_id = $1`, [num]))) + JSON.stringify(await q(`select details, note from operations where id = $1::bigint`, [id]).catch(() => q(`select details from operations where id = $1::bigint`, [id]))) + JSON.stringify(await q(`select note from operation_events where operation_id = $1::bigint`, [id]));
    ok(!/Rosa|5550134|patio/.test(txt), 'sus datos no salen en avisos, en el pedido ni en su historia');
    ok((await q1(`select count(*)::int as n from users where phone = $1`, [TEL])).n === 0 || !(await q(`select 1 from notifications n join users x on x.id = n.user_id where x.phone = $1 and n.ref_id = $2`, [TEL, num])).length, 'y a esa persona no se le escribe');

    console.log('La base no deja');
    const mete = (op, acc, uid = ana) => falla(() => AC.txAcceso(acc, (c) => c.query(`insert into operation_recibe (operation_id, city_id, business_id, user_id, nombre) values ($1::bigint, 'hzl', $2, $3::uuid, 'Eva')`, [op, B, uid])));
    const leo = await persona('Leo'); r = await pide(leo, LIN); const lid = await idDe(r.numero);
    ok((await mete(lid, { usuario: ana })) === 'recibe_ajena', 'ponerlo en el pedido de otra persona'); await mueve(lid, `update operations set sent_at = now() - interval '1 hour' where id = $1::bigint`); ok((await mete(lid, { usuario: leo }, leo)) === 'recibe_tarde', 'añadirlo una hora después');
    await mueve(lid, `update operations set sent_at = now(), alcohol = true where id = $1::bigint`); ok((await mete(lid, { usuario: leo }, leo)) === 'recibe_alcohol', 'con alcohol');
    ok((await falla(() => AC.qAcceso({ sistema: 'pruebas' }, `update operation_recibe set nombre = 'Eva' where operation_id = $1::bigint`, [id]))) === 'recibe_fija', 'cambiarlo'); ok(/nada se borra/.test(await falla(() => q(`delete from operation_recibe where operation_id = $1::bigint`, [id]))), 'borrar la fila');

    console.log('Cuándo se borran');
    ok(+(await q1(`select def from config_keys where key = 'retener_recibe_dias'`)).def === 30, 'por defecto, 30 días');
    await RET.retenerRecibe(); ok((await fila(num)).nombre === 'Rosa', 'recién entregado, siguen'); await mueve(id, `update operation_recibe set created_at = now() - interval '40 days' where operation_id = $1::bigint`);
    await mueve(id, `update operations set done_at = now() - interval '29 days' where id = $1::bigint`); await RET.retenerRecibe(); ok((await fila(num)).nombre === 'Rosa', 'a los 29 días, siguen');
    await mueve(id, `update operations set done_at = now() - interval '31 days' where id = $1::bigint`); await RET.retenerRecibe(); f = await fila(num); ok(f.nombre === null && f.telefono === null && f.nota === null && !!f.purged_at, 'a los 31 ya no están', f);
    const v = await RB.recibeDelCliente(ana, num); ok(v?.borrado && v.telefono === null, 'queda que fue para otra persona', v);
    ok(/recibe_retener|sistema/i.test(await falla(() => AC.qAcceso({ usuario: ana }, `select recibe_retener(10)`))), 'y solo el sistema las borra');
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} c7-otra-base: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
