// Comida · Devolver al momento (comida-ayuda-motor.md, B1 a B10 y F1; 1514): quién sí, quién no, cuánto, cuántas veces, y qué pasa si el banco dice que no, hoy o días después.
// Archivos REALES contra la base, con el rol de la app y la pasarela simulada. Uso: node pruebas/e2e/ayuda-al-momento.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
(async () => {
  const FL = ['comida.ayuda_por_plato', 'comida.devolver_al_momento'], K = await require('../lib/comida-local.cjs')('aymom', 'Cocina al momento', FL), { B, DU, q, q1, persona, pide, crypto } = K;
  const PAS = K.S['apps/web/lib/pagos/pasarela.ts'] = K.L('pagos/pasarela');
  const AY = K.L('ayuda'), AP = K.L('ayuda-platos'), AM = K.L('ayuda-momento'), PED = K.L('pedidos'), COB = K.L('cobros'), AD = K.L('acceso-db'), CFG = K.L('config');
  const espera = async (fn, n = 20) => { for (let i = 0; i < n; i++) { const r = await fn(); if (r) return r; await new Promise((z) => setTimeout(z, 100)); } return null; };
  try {
    await q(`delete from stripe_accounts where business_id = $1`, [B]); await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true) on conflict do nothing`, [B, `acct_sim_${B}`]);
    for (const f of FL) await K.flag(f, ['hzl']);
    const taco = await K.plato('Taco', 'Taco', 500), caro = await K.plato('Parrillada', 'Grill', 4000);
    const vende = async (u, L = [{ item: taco, ch: {}, q: 2 }]) => { const r = await pide(u, L); if (!r.ok) throw new Error(JSON.stringify(r)); const a = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); if (!a.ok) throw new Error(JSON.stringify(a.msg));
      const x = await q1(`select id::text from operations where number = $1`, [r.numero]); await COB.cobrarOperacion(x.id); await K.mueve(x.id, `update operations set status = 'done', stage = 'picked_up', done_at = now() where id = $1::bigint`);
      await q(`update payments set card_fingerprint = $2 where operation_id = $1::bigint`, [x.id, `fp${u.replace(/-/g, '')}`]);
      return { ...x, num: r.numero, L: (await q(`select id::text from operation_lines where operation_id = $1::bigint order by operation_lines.id`, [x.id])).map((z) => z.id), pg: (await q1(`select id::text from payments where operation_id = $1::bigint and kind = 'full'`, [x.id])).id }; };
    const foto = async (u, sha = crypto.randomBytes(32).toString('hex')) => { const id = crypto.randomUUID(); await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, sha256) values ($1::uuid, 'user', $2::text, '/api/medios/privada/' || $1::text, $2::uuid, 'visible', true, $3)`, [id, u, sha]); return id; };
    const ir = (o) => q1(`select i.state, i.why, i.amount_cents as n, i.refund_id::text as dev, i.claim_until is not null as hasta, h.id::text as h, h.status as st, h.refunded_cents as dv, h.reply, h.respond_by > now() + interval '1 hour' as plazo from help_requests h left join instant_refunds i on i.help_id = h.id where h.operation_id = $1::bigint`, [o.id]);
    const caso = async (u, o, x = {}) => { const r = await AY.pedirAyuda(u, o.num, { reason: '', platos: x.platos ?? [{ linea: o.L[0], q: x.q ?? 1, que: x.que ?? 'no_llego', foto: x.foto === undefined ? await foto(u) : x.foto }] }); return { r, d: await ir(o) }; };
    const nueva = async (n) => { const u = await persona(n); return u; };

    console.log('Lo que sale al momento');
    const ana = await nueva('Ana'), o1 = await vende(ana), m1 = (await AP.platosParaAyuda(ana, o1.num)).platos[0].montos[0], c1 = await caso(ana, o1);
    ok(c1.r.ok && c1.r.alMomento === true && c1.d.state === 'done' && c1.d.n === m1 && c1.d.dv === m1 && c1.d.st === 'answered' && c1.d.hasta, 'vuelve lo pagado por ese plato, queda contestada, y el negocio tiene su plazo para reclamar', c1);
    { const p = await q1(`select refunded_cents as n, status from payments where id = $1::bigint`, [o1.pg]), v = await AM.alMomentoDelCliente(ana, o1.num), N = await AM.alMomentoDelNegocio(B, o1.num); ok(p.n === m1 && v.e === 'hecha' && v.monto === m1 && N.costo > 0 && N.costo <= m1 && N.hasta && !('why' in N) && (await AM.alMomentoDelNegocio('barberia-0', o1.num)) === null, 'el cobro, la persona y el negocio dicen lo mismo', { p, v, N }); }
    { const A = await espera(async () => { const r = await q(`select tpl, body from notifications where user_id in ($1::uuid, $2::uuid) and ref_id is not null and tpl in ('biz_ayuda_momento', 'biz_help', 'pay_refund') order by id`, [DU, ana]); return r.some((x) => x.tpl === 'biz_ayuda_momento') ? r : null; });
      ok(!!A && /Puedes reclamar hasta/.test(A.find((x) => x.tpl === 'biz_ayuda_momento').body) && !A.some((x) => x.tpl === 'biz_help') && A.some((x) => x.tpl === 'pay_refund'), 'el negocio recibe un aviso con lo que le costó, y no «responde»; la persona, el de su dinero', A); }

    { const r = await AY.pedirAyuda(ana, o1.num, { reason: '', platos: [{ linea: o1.L[0], q: 1, que: 'no_llego', foto: await foto(ana) }] }), z = await AY.pedirAyuda(ana, o1.num, { reason: '', platos: [{ linea: o1.L[0], q: 2, que: 'no_llego', foto: await foto(ana) }] }), n = (await q1(`select count(*)::int as n from refunds where payment_id = $1::bigint`, [o1.pg])).n;
      ok(r.ok && r.alMomento === true && r.numero === c1.r.numero && r.monto === c1.r.monto && !z.ok && n === 1, 'el mismo toque otra vez recibe lo mismo, sin otra devolución; pedir otra cosa, no', { r, z, n }); }

    console.log('Lo que contesta el negocio, con la misma respuesta');
    const causa = async (m, why, n, prepara = async () => {}, x = {}, L) => { const u = await nueva(n), o = await vende(u, L); await prepara(u, o); const c = await caso(u, o, typeof x === 'function' ? await x(u, o) : x);
      ok(c.r.ok && c.r.alMomento === false && c.d.state === 'no' && c.d.why === why && c.d.st === 'open' && c.d.dv === 0 && !(await q1(`select 1 as x from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint and r.idem_key like 'aym-%'`, [o.id])), m, c); return { u, o, c }; };
    const g1 = await causa('sin foto', 'sin_foto', 'Sinfoto', undefined, { foto: null });
    await causa('más del tope', 'monto', 'Caro', undefined, {}, [{ item: caro, ch: {}, q: 1 }]);
    await causa('«le falta algo» no lleva monto', 'sin_monto', 'Falta', undefined, (u, o) => ({ platos: [{ linea: o.L[0], q: 1, que: 'falta_algo', cual: 'salsa' }] }));
    const sha = crypto.randomBytes(32).toString('hex'); await foto(ana, sha);
    await causa('la misma imagen que ya subió otra persona', 'foto', 'Copia', undefined, async (u) => ({ foto: await foto(u, sha) }));
    await causa('la misma imagen de un reporte de salud', 'foto', 'Salud', undefined, async (u, o) => { const h = crypto.randomBytes(32).toString('hex'), f = await foto(u, h); await q(`insert into health_reports (operation_id, business_id, city_id, user_id, kind, body, photo_id) select o.id, o.business_id, o.city_id, o.user_id, 'objeto', 'prueba de la foto', $2::uuid from operations o where o.id = $1::bigint`, [o.id, f]);
      const r = await AY.pedirAyuda(u, o.num, { reason: '', platos: [{ linea: o.L[0], q: 1, que: 'no_llego', foto: f }] }); if (r.ok) throw new Error('la foto de un reporte de salud sirvió para otra cosa'); return { foto: await foto(u, h) }; });
    await causa('ya hubo otra devolución', 'otra_devolucion', 'Otra', async (u, o) => { const r = await COB.devolverPago({ paymentId: o.pg, centavos: 50, por: 'business', actorId: DU, motivo: 'prueba', idem: `prueba-${crypto.randomUUID()}` }); if (!r.ok) throw new Error(JSON.stringify(r)); });
    await causa('la cuenta está suspendida', 'cuenta', 'Susp', (u) => q(`update users set status = 'suspended', status_until = now() + interval '3 days', status_reason = '{"es":"prueba","en":"test"}' where id = $1::uuid`, [u]));
    await causa('es del equipo del negocio', 'su_negocio', 'Equipo', (u) => q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'staff', 'active', 'Equipo')`, [B, u]));
    await causa('lleva alcohol', 'alcohol', 'Alcohol', (u, o) => K.mueve(o.id, `update operation_lines set alcohol_class = 'cerveza', alcohol_ml = 355 where operation_id = $1::bigint`));
    await causa('el cobro no tiene tarjeta con huella', 'sin_huella', 'Huella', (u, o) => q(`update payments set card_fingerprint = null where operation_id = $1::bigint`, [o.id]));
    { const v = await AM.alMomentoDelCliente(g1.u, g1.o.num), t = JSON.stringify([g1.c.r, v]); ok(v === null && !/foto|why|causa|limite/i.test(t), 'a la persona no se le dice la causa', t); }

    console.log('Cuántas veces');
    { const u = await nueva('Dos'), O = [await vende(u), await vende(u), await vende(u), await vende(u)], R = await Promise.all(O.slice(0, 3).map((o) => caso(u, o))); const si = R.filter((x) => x.r.alMomento).length;
      ok(si === 2 && R.every((x) => x.r.ok) && R.find((x) => !x.r.alMomento).d.why === 'veces', 'tres a la vez: salen dos', R);
      const v = await nueva('Tarjeta'), o = await vende(v); await q(`update payments set card_fingerprint = $2 where id = $1::bigint`, [o.pg, `fp${u.replace(/-/g, '')}`]); const c = await caso(v, o); ok(!c.r.alMomento && c.d.why === 'veces', 'la misma tarjeta en otra cuenta también cuenta', c);
      await q(`select 1`); await K.mueve(O[0].id, `update instant_refunds set created_at = now() - interval '31 days' where operation_id in (select id from operations where user_id = (select user_id from operations where id = $1::bigint))`);
      const d = await caso(u, O[3]); ok(d.r.alMomento === true, 'pasados los días, otra vez se puede', d); }

    console.log('El equipo');
    { const jefe = await nueva('Jefe'), S = { id: jefe, cities: [] }, u = await nueva('Quitada'), a = await vende(u), b = await vende(u), R = [await AM.quitarAlMomento(S, u, 'x'), await AM.quitarAlMomento(S, jefe, 'motivo de prueba'), await AM.quitarAlMomento({ id: jefe, cities: ['alt'] }, u, 'motivo de prueba')];
      await q(`update users set home_city_id = 'hzl' where id = any($1::uuid[])`, [[u, jefe]]);
      const si = await AM.quitarAlMomento(S, u, 'Pide siempre lo mismo'), c = await caso(u, a), fin = await AM.devolverleAlMomento(S, u, 'Se aclaró con la persona'), d = await caso(u, b);
      ok(R.every((x) => !x.ok) && si.ok && c.d.why === 'bloqueo' && c.r.ok && fin.ok && d.r.alMomento === true, 'la quita con motivo, nunca a sí mismo ni fuera de sus ciudades, y la devuelve', { R, si, c, fin, d });
      ok((await q(`select action from audit_entries where target_id = $1 order by id`, [u])).map((x) => x.action).join() === 'ayuda.al_momento.quitar,ayuda.al_momento.devolver', 'con su auditoría'); }
    // La tarjeta con la que pagó sin guardarla también queda anotada: otra cuenta que paga con ella, tampoco.
    { const jefe = await nueva('Jefa'), S = { id: jefe, cities: [] }, u = await nueva('Singuardar'), a = await vende(u), v = await nueva('Otracuenta'), b = await vende(v), w = await nueva('Ajena'), d = await vende(w), fp = (await q1(`select card_fingerprint as f from payments where id = $1::bigint`, [a.pg])).f;
      await q(`update users set home_city_id = 'hzl' where id = $1::uuid`, [u]); await q(`update payments set card_fingerprint = $2 where id = $1::bigint`, [b.pg, fp]);
      const libre = (await q1(`select (select count(*) from payment_methods where card_fingerprint = $1)::int + (select count(*) from instant_refunds where card_fingerprint = $1)::int as n`, [fp])).n, si = await AM.quitarAlMomento(S, u, 'Pide siempre lo mismo'), z = await q1(`select cards from instant_blocks where user_id = $1::uuid and lifted_at is null`, [u]), c = await caso(v, b), otra = await caso(w, d);
      ok(libre === 0 && si.ok && z.cards.includes(fp) && c.r.ok && c.r.alMomento === false && c.d.why === 'bloqueo' && otra.r.alMomento === true, 'la tarjeta que nunca guardó también cuenta, aunque pague otra cuenta con ella; a quien no tiene que ver, no', { libre, z, c: c.d, otra: otra.d }); }
    // Dos cuentas juntadas, cada una quitada en su ciudad: quien lleva una ciudad solo devuelve la suya.
    { const jefe = await nueva('Jefe de Hazleton'), u = await nueva('Dosciudades'), w = await nueva('Juntada'), o = await vende(u), o2 = await vende(u), motivo = 'Se aclaró con la persona';
      await q(`update users set home_city_id = 'hzl' where id = $1::uuid`, [u]); await K.mueve(w, `update users set merged_into = $2::uuid, status = 'merged' where id = $1::uuid`, [u]).catch(() => K.mueve(w, `update users set merged_into = $2::uuid where id = $1::uuid`, [u]));
      await K.mueve(u, `insert into instant_blocks (user_id, city_id, cards, reason, created_by) values ($1::uuid, 'hzl', '{}', 'prueba de Hazleton', $3::uuid), ($2::uuid, 'alw', '{}', 'prueba de Allentown', $3::uuid)`, [w, jefe]);
      const quedan = async () => (await q(`select city_id as c from instant_blocks where lifted_at is null and user_id = any($1::uuid[]) order by 1`, [[u, w]])).map((x) => x.c).join(), no = await AM.devolverleAlMomento({ id: jefe, cities: ['scr'] }, u, motivo), q0 = await quedan(), si = await AM.devolverleAlMomento({ id: jefe, cities: ['hzl'] }, u, motivo), q1x = await quedan(), c = await caso(u, o), fin = await AM.devolverleAlMomento({ id: jefe, cities: ['alw'] }, u, motivo), q2 = await quedan(), d = await caso(u, o2);
      ok(!no.ok && q0 === 'alw,hzl' && si.ok && q1x === 'alw' && c.d.why === 'bloqueo' && fin.ok && q2 === '' && d.r.alMomento === true, 'cada quien devuelve solo lo de sus ciudades, y lo de otra ciudad sigue quitado', { no, q0, si, q1x, c: c.d, fin, q2, d: d.d }); }

    console.log('El banco dice que no, o no contesta');
    const falso = PAS.pasarela.devolver.bind(PAS.pasarela);
    { const u = await nueva('Nobanco'), o = await vende(u); PAS.pasarela.devolver = async () => ({ ok: false, codigo: 'charge_already_refunded' }); const c = await caso(u, o); PAS.pasarela.devolver = falso;
      ok(c.r.ok && c.r.alMomento === false && c.d.state === 'failed' && c.d.st === 'open' && c.d.plazo && c.d.reply === null && c.d.dv === 0, 'vuelve al negocio, abierta y con plazo nuevo', c);
      const A = await espera(async () => { const r = await q(`select tpl from notifications where user_id = $1::uuid and href like $2`, [DU, `%ped:${o.num}`]); return r.some((x) => x.tpl === 'biz_ayuda_vuelve') ? r : null; }); ok(!!A && !A.some((x) => x.tpl === 'biz_help'), 'y el negocio recibe un solo aviso', A);
      const o2 = await vende(u), o3 = await vende(u), d = [await caso(u, o2), await caso(u, o3)]; ok(d.every((x) => x.r.alMomento), 'la que no salió no gasta cupo', d); }
    { const u = await nueva('Sinred'), o = await vende(u); PAS.pasarela.devolver = async () => ({ ok: false, codigo: 'red' }); const c = await caso(u, o); PAS.pasarela.devolver = falso;
      const v = await AM.alMomentoDelCliente(u, o.num); ok(c.r.alMomento === true && c.d.state === 'pending' && c.d.dv === 0 && v.e === 'camino', 'sin respuesta queda en camino, y lo dice', { c, v });
      await q(`update refunds set sent_at = sent_at - interval '10 minutes', last_sent_at = last_sent_at - interval '10 minutes' where id = $1::bigint`, [c.d.dev]).catch(() => 0); const r = await COB.ejecutarDevolucionPago(c.d.dev, { barrido: true }), d = await ir(o); ok(r.ok && d.state === 'done' && d.dv === d.n, 'el barrido la termina una sola vez', { r, d }); }
    { const sid = (await q1(`select stripe_refund_id as s from refunds where id = $1::bigint`, [c1.d.dev])).s, r = await COB.devolucionFallidaEnStripe(sid, 'lost_or_stolen_card', m1), d = await ir(o1), p = await q1(`select refunded_cents as n from payments where id = $1::bigint`, [o1.pg]);
      ok(r === 'anotada' && d.state === 'failed' && !d.hasta && d.st === 'open' && d.dv === 0 && p.n === 0 && (await COB.devolucionFallidaEnStripe(sid, 'lost_or_stolen_card', m1)) === 'ya', 'si falla días después, también vuelve al negocio, y lo devuelto se resta una vez', { r, d, p }); }

    console.log('¿Se resolvió?');
    { const u = await nueva('Resuelta'), o = await vende(u); await caso(u, o); const otra = await AM.seResolvio(ana, o.num, true), si = await AM.seResolvio(u, o.num, true), dos = await AM.seResolvio(u, o.num, false); ok(!otra.ok && si.ok && !dos.ok && (await ir(o)).st === 'answered', '«sí», una vez y solo quien pidió', { otra, si, dos });
      const o2 = await vende(u); await caso(u, o2); const n = await AM.seResolvio(u, o2.num, false), d = await ir(o2), cola = await q1(`select count(*)::int as n from queue_items where subject_kind = 'help_request' and subject_id = $1 and status = 'open'`, [d.h]); ok(n.ok && d.st === 'escalated' && cola.n === 1 && d.state === 'done', '«no» la pasa al equipo', { n, d, cola }); }

    { const u = await nueva('Dice que no'), o = await vende(u); PAS.pasarela.devolver = async () => ({ ok: false, codigo: 'red' }); const c = await caso(u, o); await AM.seResolvio(u, o.num, false); PAS.pasarela.devolver = async () => ({ ok: false, codigo: 'charge_already_refunded' });
      await COB.ejecutarDevolucionPago(c.d.dev, { barrido: true, nadieMira: true }); PAS.pasarela.devolver = falso; const d = await ir(o), al = await espera(() => q1(`select kind from money_alerts where subject_id like '%' || $1 and kind in ('refund_stuck', 'refund_failed')`, [c.d.dev])); ok(d.state === 'failed' && d.st === 'escalated' && !!al, 'si ya la tenía el equipo cuando el banco dijo que no, el equipo de dinero se entera', { d, al }); }

    console.log('Configuración');
    { const pon = (v) => q(`insert into platform_config (key, value) values ('ayuda_momento_cents', $1::jsonb), ('ayuda_reclamo_dias', $2::jsonb) on conflict (key) do update set value = excluded.value`, v), era = await q(`select key, value from platform_config where key in ('ayuda_momento_cents', 'ayuda_reclamo_dias')`), dias = (o) => q1(`select claim_days as n from instant_refunds where operation_id = $1::bigint`, [o.id]);
      try { await pon(['100', '5']); CFG.olvidarConfig?.(); await causa('con el tope más bajo, contesta el negocio', 'monto', 'Tope'); await pon(['5000', '5']); CFG.olvidarConfig?.(); const u = await nueva('Cinco'), o = await vende(u), c = await caso(u, o); ok(c.d.state === 'done' && (await dias(o)).n === 5 && (await dias(o1)).n === 14, 'el plazo nuevo vale para las nuevas; las de antes siguen con el suyo', { c, antes: await dias(o1) }); }
      finally { await q(`delete from platform_config where key in ('ayuda_momento_cents', 'ayuda_reclamo_dias')`); for (const x of era) await q(`insert into platform_config (key, value) values ($1, $2::jsonb)`, [x.key, JSON.stringify(x.value)]); CFG.olvidarConfig?.(); } }

    console.log('La base');
    { const e1 = await AD.qAcceso({ sistema: 'prueba' }, `update instant_refunds set amount_cents = 1 where refund_id = $1::bigint`, [c1.d.dev]).catch((x) => x), n = async (a) => (await AD.qAcceso(a, `select count(*)::int as n from instant_refunds`)).rows[0].n; ok(e1?.hint === 'momento_fijo' && (await n({ usuario: ana })) === 0 && (await n({ negocio: B })) === 0 && (await n({ sistema: 'prueba' })) > 0, 'lo decidido no se cambia, y ni la persona ni el negocio leen la tabla', e1?.message); }
    { const u = await nueva('Apagado'), o = await vende(u); await K.flag(FL[1], []); const c = await caso(u, o); ok(c.r.ok && c.r.alMomento === false && c.d.state === null && c.d.st === 'open', 'apagado: la contesta el negocio y no queda nada anotado', c); await K.flag(FL[1], ['hzl']); }
  } catch (e) { fallas++; console.log('✗ se cortó:', e); }
  await K.fin(fallas); console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
