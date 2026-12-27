// 23 dic (Br-2, regla 4 de vivienda justa) · Rechazar o cancelar una visita de Bienes Raíces: solo dos motivos cerrados, nunca texto libre. «Ya se rentó» saca el anuncio para TODOS; «no puedo ese
// día» contesta a esa persona. Muchos rechazos, vencidas o «No vino», o volver a publicar lo que «ya se rentó», abren el caso del negocio; el equipo lo cierra y se cuenta desde cero. En autos sigue igual.
// Con los archivos REALES. Precondiciones propias (corre dos veces seguidas). Uso: node pruebas/e2e/br2-motivos.cjs (sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok)
const A = require('../lib/alt-fin.cjs');
const { db, q1, n1, ok, avisados } = A;
const K = { vivienda_senal_min: 5, vivienda_senal_pct: 50 };
const cfg = { valor: async () => '60', cfgSql: () => '48', valores: async (...ks) => Object.fromEntries(ks.map((k) => [k, K[k] ?? 4])) };
const C = A.modulo('apps/web/lib/vivienda-cola.ts');
const S = A.modulo('apps/web/lib/vivienda-senales.ts', { './config': cfg, './vivienda-cola': C });
const inm = {};
const V = A.modulo('apps/web/lib/visitas-inm.ts', { './vivienda-senales': S, './inmuebles': inm });
Object.assign(inm, A.modulo('apps/web/lib/inmuebles.ts', { './visitas-inm': V, './vivienda-senales': S, './vivienda-cola': C }));
const conTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };

(async () => {
  try {
    ok(await n1(`select count(*)::int as n from config_keys where key in ('vivienda_senal_min', 'vivienda_senal_pct')`) === 2, 'los dos números están en Configuración');
    const casa = async (B, { kind = 'apto', deal = 'renta', auto = false } = {}) => {
      const it = (await q1(`insert into items (business_id, name, price_cents, sell, status, module, svc_kind, svc_attrs) values ($1, '{"es":"Casa Br2","en":"House Br2"}', 90000, true, 'live', 'svc', $2, '{"visit_pattern":[{"on":true,"days":[1,3],"t":600}]}') returning id::text`, [B, deal])).id;
      if (!auto) await db.query(`insert into property_listings (item_id, business_id, city_id, kind, rent_cents, addr_line, zip, status) values ($1::bigint, $2, 'hzl', $3, 90000, '742 Calle Prueba', '18201', 'available')`, [it, B, kind]);
      return it;
    };
    const visita = async (B, it, status = 'pending', { rubro = 'inm', what = 'visita', horas = 120 } = {}) => {
      const u = await A.usuario('Br2'), nu = A.num('D');
      const g = (await q1(`insert into class_groups (business_id, city_id, item_id, label, starts_on, seats_total, seats_booked, status, purpose) values ($1, 'hzl', $2::bigint, '{"es":"Hora","en":"Time"}'::jsonb, current_date + 5, 1, 1, 'open', 'visita') returning id::text`, [B, it])).id;
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, respond_by)
          values ($1, 'visit', 'hzl', $2, $3, $4, now() + make_interval(mins => $5::int), $6::jsonb, 0, 0, 'none', gen_random_uuid(), true, now() + interval '24 hours') returning id::text`,
        [nu, B, u, status, Math.round(horas * 60), JSON.stringify({ what, rubro, dia: (await q1(`select ((now() at time zone 'America/New_York')::date + 5)::text as d`)).d, min: 600, item_id: it, item: { es: 'Casa Br2', en: 'House Br2' }, group_id: g })])).id;
      if (status === 'confirmed') await db.query(`update operations set respond_by = null where id = $1::bigint`, [op]);
      return { num: nu, op, u };
    };
    const est = (v) => q1(`select status as st, cancelled_by as por, cancel_reason as cxr, details->>'rechazo' as r, details->>'motivoNeg' as libre from operations where id = $1::bigint`, [v.op]);
    const casos = (B) => n1(`select count(*)::int as n from queue_items where queue = 'vivienda' and subject_kind = 'business' and subject_id = $1 and status = 'open'`, [B]);
    const estadoCasa = async (it) => (await q1(`select status as s from property_listings where item_id = $1::bigint`, [it])).s;
    const duenoDe = async (B) => { const u = await A.usuario('Br2 dueño'); await db.query(`update businesses set owner_user_id = $2 where id = $1`, [B, u]); return u; };

    console.log('Rechazar: solo con uno de los dos motivos');
    const B = await A.negocio('br2m', 'NEG-INMUEBLE', 'Prueba Br2 motivos'), D = await duenoDe(B);
    const c1 = await casa(B), P = await visita(B, c1);
    for (const m of [undefined, '', 'tiene niños', 'otra']) ok(!(await V.responderVisita(B, P.num, 'nopuede', D, undefined, m)).ok, `«${m ?? 'sin motivo'}» no vale`);
    ok((await est(P)).st === 'pending', 'y la solicitud sigue esperando');
    ok((await V.responderVisita(B, P.num, 'nopuede', D, undefined, 'dia')).ok, '«No puedo ese día» sí');
    const p = await est(P); ok(p.st === 'declined' && p.r === 'dia' && !p.libre, 'queda con su motivo cerrado y sin texto libre');
    ok(await estadoCasa(c1) === 'available', 'la propiedad sigue publicada');
    const PQ = await visita(B, c1, 'pending', { what: 'precal' });
    ok(!(await V.responderVisita(B, PQ.num, 'nopuede', D, undefined, 'rentada')).ok && await estadoCasa(c1) === 'available', 'en una precalificación «ya se rentó» no vale');

    console.log('«Ya se rentó»: para todos');
    const c2 = await casa(B), X = await visita(B, c2), Y = await visita(B, c2, 'confirmed'), Z = await visita(B, c1);
    let n0 = avisados.length;
    const rx = await V.responderVisita(B, X.num, 'nopuede', D, undefined, 'rentada');
    ok(rx.ok, `se acepta (${JSON.stringify(rx)})`);
    ok(await estadoCasa(c2) === 'rented', 'la propiedad queda rentada');
    const [x, y, z] = [await est(X), await est(Y), await est(Z)];
    ok(x.st === 'cancelled' && x.cxr === 'retirado' && x.r === 'rentada' && y.st === 'cancelled' && y.cxr === 'retirado', 'esa visita y las demás de la propiedad se cancelan sin culpa');
    ok(z.st === 'pending', 'la de otra propiedad no se toca');
    ok(avisados.slice(n0).filter((a) => a[2] === 'vis_vendido').length === 2, 'las dos personas reciben su aviso, una vez');
    ok(await n1(`select count(*)::int as n from audit_entries where action = 'inm.propiedad.estado' and target_id = $1 and after->>'desde' = $2`, [B, `visita ${X.num}`]) === 1, 'queda en la auditoría');
    ok(await casos(B) === 0, 'rentar de verdad no abre ningún caso');

    console.log('Volver a publicarla antes de 30 días');
    const vuelve = async (st) => { const r = await conTx((c) => inm.cambiarEstadoPropiedad(c, B, c2, st)); return r.ok || JSON.stringify(r); };
    ok(await vuelve('hidden') === true && await casos(B) === 0, 'pasarla por «Oculta» todavía no dice nada');
    const v1 = await vuelve('available'); ok(v1 === true, `se publica (${v1})`);
    ok(await casos(B) === 1, 'y el equipo tiene el caso');
    ok((await S.senalesDe(db, B)).republicadas === 1, 'con el número a la vista');
    await db.query(`update queue_items set status = 'decided', decided_at = now() where queue = 'vivienda' and subject_id = $1`, [B]);
    ok((await S.senalesDe(db, B)).republicadas === 0, 'cerrado el caso, se cuenta desde cero');

    console.log('Cancelar una confirmada');
    const c3 = await casa(B), Q = await visita(B, c3, 'confirmed'), R = await visita(B, c3, 'confirmed');
    ok(!(await V.cancelarVisita({ negocio: B, actorId: D }, Q.num, 'no me gustó la familia')).ok && (await est(Q)).st === 'confirmed', 'con texto libre no se cancela');
    n0 = avisados.length;
    ok((await V.cancelarVisita({ negocio: B, actorId: D }, Q.num, 'dia')).ok, 'con «no puedo ese día» sí');
    const q = await est(Q); ok(q.st === 'cancelled' && q.r === 'dia' && !q.libre && avisados.slice(n0).some((a) => a[2] === 'vis_biz_cx' && /ese día|that day/i.test(JSON.stringify(a[3]))), 'la persona recibe el motivo cerrado');
    ok((await V.cancelarVisita({ negocio: B, actorId: D }, R.num, 'rentada')).ok && await estadoCasa(c3) === 'rented', '«ya se rentó» también la saca para todos');
    const c4 = await casa(B), T = await visita(B, c4, 'confirmed');
    ok((await V.cancelarVisita({ userId: T.u }, T.num)).ok, 'la persona cancela gratis y sin motivo, como siempre');

    console.log('Rechazos repetidos');
    const B2 = await A.negocio('br2n', 'NEG-INMUEBLE', 'Prueba Br2 señales'), D2 = await duenoDe(B2), h = await casa(B2);
    for (let i = 0; i < 4; i++) await V.responderVisita(B2, (await visita(B2, h)).num, 'nopuede', D2, undefined, 'dia');
    ok(await casos(B2) === 0, 'cuatro no abren nada');
    await V.responderVisita(B2, (await visita(B2, h)).num, 'nopuede', D2, undefined, 'dia');
    ok(await casos(B2) === 1, 'la quinta, siendo todas, abre el caso');
    ok(!avisados.some((a) => a[1] === B2 && /vivienda|caso/.test(a[2])), 'al negocio no se le avisa');
    ok(!S.pasaDeLoNormal({ pedidas: 40, dia: 5, vencidas: 0, noVino: 0, republicadas: 0 }, 5, 50), 'cinco de cuarenta es lo normal');
    ok(S.pasaDeLoNormal({ pedidas: 10, dia: 2, vencidas: 2, noVino: 1, republicadas: 0 }, 5, 50), 'se suman las vencidas y «No vino»');
    const B3 = await A.negocio('br2v', 'NEG-INMUEBLE', 'Prueba Br2 vencidas'), h3 = await casa(B3);
    for (let i = 0; i < 5; i++) { const v = await visita(B3, h3); await db.query(`update operations set respond_by = now() - interval '1 minute' where id = $1::bigint`, [v.op]); }
    await V.barrerVisitas({ negocio: B3 });
    ok((await S.senalesDe(db, B3)).vencidas === 5 && await casos(B3) === 1, 'cinco que dejó vencer también');

    console.log('Un dealer sigue igual');
    const BD = await A.negocio('br2d', 'NEG-DEALER', 'Prueba Br2 dealer'), DD = await duenoDe(BD), k = await casa(BD, { auto: true });
    const M = await visita(BD, k, 'pending', { rubro: 'dealer', what: 'prueba' }), N = await visita(BD, k, 'confirmed', { rubro: 'dealer', what: 'prueba' });
    ok((await V.responderVisita(BD, M.num, 'nopuede', DD)).ok && (await est(M)).st === 'declined', 'rechaza sin motivo');
    ok((await V.cancelarVisita({ negocio: BD, actorId: DD }, N.num, 'El carro está en el taller')).ok && (await est(N)).libre === 'El carro está en el taller', 'cancela con su texto');
    ok(await casos(BD) === 0, 'y nunca abre un caso de vivienda');
  } catch (e) { A.fallo(e); }
  await A.cerrar('br2-motivos');
})();
