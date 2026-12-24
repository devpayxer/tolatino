// C-11a (24 dic) · La fila de hoy con el código REAL (lib/fila-hoy.ts, 0869) contra la base: apagada, pausada, cerrada o sin Pro no recibe; una sola lista por orden de llegada con los de la app y
// los de la puerta; la espera aproximada; una fila viva por persona y su tope del día; «mesa lista» avisa una vez; dos toques a la vez, uno gana; al cerrar el local se cierra sola; y el nombre
// de la puerta se borra a las 24 horas. Precondiciones propias (corre dos veces seguidas).
// Uso: node pruebas/e2e/fila-hoy-base.cjs (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok).
const A = require('../lib/alt-fin.cjs');
const { db, q1, n1, ok } = A;
const F = A.modulo('apps/web/lib/fila-hoy.ts');
let B = null, B2 = null;
const pone = (b, x) => db.query(`insert into reservation_settings (business_id, queue_on, queue_paused, queue_group_min, queue_party_max) values ($1, $2, $3, 15, 6)
  on conflict (business_id) do update set queue_on = $2, queue_paused = $3, queue_group_min = 15, queue_party_max = 6`, [b, x.on ?? true, x.pausa ?? false]);
const plan = (b, x) => db.query(`insert into business_stats_cache (business_id, plan) values ($1, $2) on conflict (business_id) do update set plan = $2`, [b, x]);
const horario = async (b, abierto) => { await db.query(`delete from business_hours where business_id = $1`, [b]); if (abierto) for (let w = 0; w < 7; w++) await db.query(`insert into business_hours (business_id, weekday, open, ranges, module) values ($1, $2, true, '[["00:00","00:00"]]'::jsonb, '')`, [b, w]); };
const st = async (id) => (await q1(`select status from walkin_queue where id = $1::bigint`, [id])).status;
const avisos = (tpl) => A.avisados.filter((z) => z[2] === tpl).length;
(async () => {
  try {
    const [a, b, c, jefe] = [await A.usuario('FilaUno'), await A.usuario('FilaDos'), await A.usuario('FilaTres'), await A.usuario('FilaJefe')];
    B = await A.negocio('fila', 'NEG-FOOD', 'Prueba fila hoy'); B2 = await A.negocio('filb', 'NEG-FOOD', 'Prueba fila dos');
    await horario(B, true); await horario(B2, true); await pone(B2, {}); await plan(B, 'pro'); await plan(B2, 'pro');

    console.log(' · cuándo recibe');
    ok((await F.filaPublica(B, a)) === null && !(await F.anotarme(a, B, 2)).ok, 'nace apagada: no se ve ni recibe');
    await pone(B, { pausa: true }); let v = await F.filaPublica(B, a);
    ok(v.recibe === false && v.porque === 'pausa' && !(await F.anotarme(a, B, 2)).ok, 'en pausa: se ve y no recibe');
    await pone(B, {}); await horario(B, false); v = await F.filaPublica(B, a);
    ok(v.recibe === false && v.porque === 'cerrado' && !(await F.anotarme(a, B, 2)).ok, 'cerrado: no recibe'); await horario(B, true);
    await db.query(`update businesses set modules_off = '{"rsv":{"reason":"prueba"}}'::jsonb where id = $1`, [B]);
    ok((await F.filaPublica(B, a)) === null && !(await F.anotarme(a, B, 2)).ok, "pausada por To'Latino: no se ve ni recibe"); await db.query(`update businesses set modules_off = '{}'::jsonb where id = $1`, [B]);
    await plan(B, 'free');
    ok((await F.filaPublica(B, a)) === null && !(await F.anotarme(a, B, 2)).ok, 'sin Pro: no se ve ni recibe'); await plan(B, 'pro');
    ok(!(await F.anotarme(a, B, 7)).ok && !(await F.anotarme(a, B, 0)).ok && !(await F.anotarme(a, B, 1.5)).ok, 'más grande que el tope del local, cero o medio: no');

    console.log(' · los ajustes');
    ok((await F.ajustarFila(B, { on: false, min: 15, max: 6 })).ok && (await F.filaPublica(B, a)) === null && !(await F.pausarFila(B, true)).ok, 'apagada: no se pausa');
    ok(!(await F.ajustarFila(B, { on: true, min: 7, max: 6 })).ok && !(await F.ajustarFila(B, { on: true, min: 15, max: 21 })).ok, 'minutos y grupo: solo los de la lista');
    await plan(B, 'free'); ok(!(await F.ajustarFila(B, { on: true, min: 15, max: 6 })).ok, 'sin Pro no se enciende'); await plan(B, 'pro');
    await F.ajustarFila(B, { on: true, min: 15, max: 6 }); ok((await F.pausarFila(B, true)).ok && (await F.filaPublica(B, a)).porque === 'pausa', 'se pausa');
    await F.ajustarFila(B, { on: true, min: 15, max: 5 }); ok((await F.filaPublica(B, a)).porque === 'pausa', 'cambiar un número no la reanuda');
    await F.ajustarFila(B, { on: false, min: 15, max: 6 }); await F.ajustarFila(B, { on: true, min: 15, max: 6 }); ok((await F.filaPublica(B, a)).recibe, 'apagarla y encenderla empieza sin pausa');

    console.log(' · una sola lista');
    ok((await F.anotarme(a, B, 2)).ok, 'la primera persona se anota'); v = await F.filaPublica(B, a);
    ok(v.mia.st === 'waiting' && v.mia.delante === 0 && v.mia.espera === 0, 'no tiene a nadie delante');
    ok((await F.anotarEnPuerta(B, '  Doña   Rosa ', 4, jefe)).ok && (await F.anotarme(b, B, 3)).ok, 'llega un grupo a la puerta y otra persona se anota en la app');
    v = await F.filaPublica(B, b); ok(v.mia.delante === 2 && v.mia.espera === 30 && v.grupos === 3, 'tiene dos grupos delante, el de la puerta también: unos 30 minutos');
    ok(!('quien' in v) && !JSON.stringify(v).includes('Rosa'), 'y no lee quién está delante');
    let P = (await F.filaPanel(B, true)).filas; ok(P.length === 3 && P[1].quien === 'Doña Rosa' && P[1].app === false && P[0].app && P[2].p === 3, 'el local ve a los tres en su orden');
    ok((await F.filaPanel(B, false)).filas.length === 0, 'quien solo lleva los ajustes no lee quién está');
    ok(!(await F.anotarEnPuerta(B, 'Ana 570 555 0199', 2, jefe)).ok && !(await F.anotarEnPuerta(B, ' ', 2, jefe)).ok && !(await F.anotarEnPuerta(B, 'Ana', 21, jefe)).ok, 'en la puerta: solo un nombre, sin teléfono, de 1 a 20');
    ok(!(await F.anotarme(a, B, 2)).ok && !(await F.anotarme(a, B2, 2)).ok, 'una fila viva por persona, también en otro local');
    const dos = await Promise.all([F.anotarme(c, B, 2), F.anotarme(c, B2, 2)]); ok(dos.filter((x) => x.ok).length === 1, 'dos envíos a la vez: entra uno');
    await F.contestarFila(c, (await q1(`select id::text as id from walkin_queue where user_id = $1::uuid and status = 'waiting'`, [c])).id, 'salir');

    console.log(' · mesa lista');
    const [ia, ip, ib] = P.map((x) => x.id), n0 = avisos('fila_lista');
    ok(!(await F.contestarFila(a, ia, 'voy')).ok, '«Voy» antes de que lo llamen: no');
    const t = await Promise.all([F.pasoFila(B, ia, 'lista'), F.pasoFila(B, ia, 'lista')]); ok(t.filter((x) => x.ok).length === 1 && avisos('fila_lista') === n0 + 1, 'dos toques a la vez: uno gana y sale un aviso');
    v = await F.filaPublica(B, a); ok(v.mia.st === 'called' && Math.abs(Date.parse(v.mia.hasta) - Date.now() - 600000) < 5000, 'se la guardan 10 minutos');
    ok(!(await F.contestarFila(b, ia, 'voy')).ok && !(await F.contestarFila(b, ia, 'salir')).ok, 'otra persona no contesta por ella');
    ok((await F.contestarFila(a, ia, 'voy')).ok && await st(ia) === 'coming', '«Voy»');
    ok((await F.filaPublica(B, b)).mia.delante === 1, 'quien sigue ya tiene un grupo menos delante');
    ok(!(await F.pasoFila(B2, ia, 'sentar')).ok && (await F.pasoFila(B, ia, 'sentar')).ok && await st(ia) === 'seated', 'otro local no la mueve; el suyo la sienta');
    ok((await F.filaPublica(B, a)).ultima === 'seated' && !(await F.pasoFila(B, ia, 'quitar')).ok && !(await F.contestarFila(a, ia, 'salir')).ok, 'sentada es final');
    const n1f = avisos('fila_fuera'); ok((await F.pasoFila(B, ip, 'lista')).ok && avisos('fila_lista') === n0 + 1, 'al de la puerta se le llama en persona: sin aviso');
    ok((await F.pasoFila(B, ib, 'quitar')).ok && avisos('fila_fuera') === n1f + 1, 'quitar a alguien de la app se lo dice');
    ok(await n1(`select count(*)::int as n from operations where user_id = any ($1::uuid[]) and status_detail = 'noshow'`, [[a, b, c]]) === 0, 'y no cuenta como «no llegó»');

    console.log(' · tope del día y cierre');
    for (let k = 0; k < 3; k++) { ok((await F.anotarme(b, B, 2)).ok, `se vuelve a anotar (${k + 2} de 4)`); await F.contestarFila(b, (await F.filaPublica(B, b)).mia.id, 'salir'); }
    const q = await F.anotarme(b, B, 2); ok(!q.ok && /varias veces hoy/.test(q.msg.es), 'la quinta vez en el día no entra');
    // Quien ya no está activo sale solo, y a esa cuenta no se le escribe; un local que ya no está activo no llama a nadie y su fila termina; en uno de 24 horas nadie se queda dos días.
    const n9 = avisos('fila_cerro'), pon = async (u, h = 0) => (await q1(`insert into walkin_queue (city_id, business_id, user_id, party_size, joined_at) select city_id, id, $2::uuid, 2, now() - make_interval(hours => $3::int) from businesses where id = $1 returning id::text as id`, [B, u, h])).id;
    const is = await pon(c); await db.query(`update users set status = 'suspended', status_reason = 'prueba' where id = $1::uuid`, [c]); await F.barrerFila();
    ok(await st(is) === 'closed' && avisos('fila_cerro') === n9, 'cuenta suspendida: sale de la fila, sin aviso'); await db.query(`update users set status = 'active', status_reason = null where id = $1::uuid`, [c]);
    const iv = await pon(c, 13); await F.barrerFila(); ok(await st(iv) === 'closed' && avisos('fila_cerro') === n9 + 1, 'más de 12 horas esperando: la fila termina');
    const ix = await pon(c); await db.query(`update businesses set status = 'suspended' where id = $1`, [B]); ok(!(await F.pasoFila(B, ix, 'lista')).ok, 'local suspendido: no llama a nadie'); await F.barrerFila();
    ok(await st(ix) === 'closed', 'y su fila termina'); await db.query(`update businesses set status = 'active' where id = $1`, [B]);
    const il = await pon(c); await F.pasoFila(B, il, 'lista');
    ok((await F.filaPanel(B, false)).hay === 1, 'sin ver a la gente se sabe cuántos hay');
    ok((await F.anotarme(a, B, 2)).ok, 'alguien espera cuando el local cierra'); const ie = (await F.filaPublica(B, a)).mia.id, nc = avisos('fila_cerro');
    await F.barrerFila(); ok(await st(ie) === 'waiting', 'abierto: el barrido no toca a nadie');
    await horario(B, false); ok(!(await F.anotarEnPuerta(B, 'Tarde', 2, jefe)).ok, 'cerrado: tampoco se anota en la puerta'); await F.barrerFila(); await F.barrerFila();
    ok(await st(ie) === 'closed' && await st(ip) === 'closed' && await st(il) === 'closed' && avisos('fila_cerro') === nc + 2, 'cerró: la fila termina y se le dice una vez a cada quien, también al que ya se había llamado');
    // «Cerrar por hoy» cierra la fecha entera: la media hora de quien ya viene se cuenta desde que se tocó (COM-13).
    await horario(B, true); const HOY = A.modulo('apps/web/lib/cerrar-hoy.ts'), cierre = async (v) => { const k = await db.connect(); try { await k.query('begin'); await HOY.ponerCierreDeHoy(k, B, v); await k.query('commit'); } finally { k.release(); } };
    const espera = await pon(c), viene = (await q1(`insert into walkin_queue (city_id, business_id, guest_name, party_size, status, called_at, call_until, answered_at) select city_id, id, 'Voy', 2, 'coming', now(), now() + interval '10 minutes', now() from businesses where id = $1 returning id::text as id`, [B])).id;
    await cierre(true); await F.barrerFila(); ok(await st(espera) === 'closed' && await st(viene) === 'coming', '«Cerrar por hoy»: quien esperaba sale; a quien dijo «Voy» se le deja media hora');
    await db.query(`update businesses set closed_on_at = now() - interval '31 minutes' where id = $1`, [B]); await F.barrerFila(); ok(await st(viene) === 'closed', 'pasada la media hora, también termina');
    await cierre(false); ok((await q1(`select closed_on_at from businesses where id = $1`, [B])).closed_on_at === null, 'abrir de nuevo borra la hora'); await horario(B, false);
    ok((await q1(`select guest_name as g from walkin_queue where id = $1::bigint`, [ip])).g === 'Doña Rosa', 'el nombre de la puerta sigue el mismo día');
    await db.query(`insert into walkin_queue (city_id, business_id, guest_name, party_size, joined_at, status, ended_at) select city_id, id, 'Ayer', 2, now() - interval '25 hours', 'seated', now() from businesses where id = $1`, [B]);
    await F.barrerFila(); ok(await n1(`select count(*)::int as n from walkin_queue where business_id = $1 and guest_name = 'Ayer'`, [B]) === 0, 'a las 24 horas el nombre se borra');
    for (const [q2, m] of [[`delete from walkin_queue where id = $1::bigint`, 'no se borra'], [`update walkin_queue set status = 'waiting' where id = $1::bigint`, 'lo final no vuelve'], [`update walkin_queue set party_size = 9 where id = $1::bigint`, 'cuántos son no cambia']]) {
      let e = null; await db.query(q2, [ia]).catch((x) => { e = x; }); ok(!!e && /walkin_queue/.test(e.message), `la base: ${m}`); }
  } catch (e) { A.fallo(e); }
  finally { for (const x of [B, B2].filter(Boolean)) { await db.query(`update walkin_queue set status = 'closed', ended_at = now() where business_id = $1 and status in ('waiting', 'called', 'coming')`, [x]).catch(() => undefined);
    await db.query(`delete from reservation_settings where business_id = $1`, [x]).catch(() => undefined); await db.query(`delete from business_hours where business_id = $1`, [x]).catch(() => undefined); } }
  await A.cerrar('fila-hoy-base');
})();
