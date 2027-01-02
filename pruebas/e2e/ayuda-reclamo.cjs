// Comida · El negocio reclama una devolución al momento (comida-ayuda-motor.md, C1 a C6; 1515): cuándo se puede, quién decide, cuánto le vuelve al negocio, que sale una sola vez, y qué no ve cada quien.
// Archivos REALES contra la base, con el rol de la app y la pasarela simulada. Uso: node pruebas/e2e/ayuda-reclamo.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
(async () => {
  const FL = ['comida.ayuda_por_plato', 'comida.devolver_al_momento', 'comida.cierre'], K = await require('../lib/comida-local.cjs')('ayrec', 'Cocina del reclamo', FL), { B, DU, q, q1, persona, pide, crypto } = K;
  const PAS = K.S['apps/web/lib/pagos/pasarela.ts'] = K.L('pagos/pasarela');
  const AY = K.L('ayuda'), AR = K.L('ayuda-reclamo'), AM = K.L('ayuda-momento'), PED = K.L('pedidos'), COB = K.L('cobros'), AD = K.L('acceso-db'), FP = K.L('fotos-privadas'), SP = K.L('su-persona');
  const espera = async (fn, n = 20) => { for (let i = 0; i < n; i++) { const r = await fn(); if (r) return r; await new Promise((z) => setTimeout(z, 100)); } return null; };
  const MOT = 'El pedido salió completo, tengo la foto del empaque', RES = 'Revisamos las fotos y el pedido';
  try {
    for (const f of FL) await K.flag(f, ['hzl']);
    await q(`delete from stripe_accounts where business_id = $1`, [B]);
    await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true) on conflict do nothing`, [B, `acct_sim_${B}`]);
    const taco = await K.plato('Taco', 'Taco', 500);
    const jefe = await persona('Jefe'), equipo = (id, x = {}) => ({ id, role: 'admin', cities: [], colas: ['reclamo'], puede: () => true, ...x }), J = equipo(jefe);
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}')`, [jefe]);
    const caso = async (nombre, x = {}) => { const u = x.u ?? await persona(nombre), r = await pide(u, [{ item: taco, ch: {}, q: 2 }]); if (!r.ok) throw new Error(JSON.stringify(r)); const a = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); if (!a.ok) throw new Error(JSON.stringify(a.msg));
      const o = await q1(`select id::text from operations where number = $1`, [r.numero]); await COB.cobrarOperacion(o.id); await K.mueve(o.id, `update operations set status = 'done', stage = 'picked_up', done_at = now() where id = $1::bigint`);
      await q(`update payments set card_fingerprint = $2 where operation_id = $1::bigint`, [o.id, `fp${u.replace(/-/g, '')}`]);
      const l = (await q1(`select id::text from operation_lines where operation_id = $1::bigint order by operation_lines.id limit 1`, [o.id])).id, f = crypto.randomUUID();
      await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, sha256) values ($1::uuid, 'user', $2::text, '/api/medios/privada/' || $1::text, $2::uuid, 'visible', true, $3)`, [f, u, crypto.randomBytes(32).toString('hex')]);
      const h = await AY.pedirAyuda(u, r.numero, { reason: '', platos: [{ linea: l, q: 1, que: 'no_llego', foto: f }] }); if (!h.ok || !h.alMomento) throw new Error(`no salió al momento: ${JSON.stringify(h)}`);
      const i = await q1(`select id::text, refund_id::text as dev, amount_cents as n, help_id::text as h from instant_refunds where operation_id = $1::bigint`, [o.id]);
      if (x.sin) return { u, op: o.id, num: r.numero, i, foto: f };
      const c = await AR.reclamarAlMomento({ negocio: B, actorId: DU }, r.numero, MOT); if (!c.ok) throw new Error(JSON.stringify(c));
      const k = await q1(`select k.id::text, c.id::text as cola from refund_claims k join queue_items c on c.subject_kind = 'refund_claim' and c.subject_id = k.id::text where k.operation_id = $1::bigint`, [o.id]); return { u, op: o.id, num: r.numero, i, k, foto: f }; };
    const pago = (k) => q1(`select p.amount_cents as n, p.account as cta, (select count(*)::int from sim_transfers t where t.metadata->>'tl_drive' = p.idem_key) as salio, (select coalesce(sum(t.amount_cents), 0)::int from sim_transfers t where t.metadata->>'tl_drive' = p.idem_key) as monto, (select string_agg(z.outcome, ',' order by z.id) from refund_claim_payout_sends z where z.payout_id = p.id) as pasos from refund_claim_payouts p where p.claim_id = $1::bigint`, [k.id]);

    console.log('Reclamar');
    const a = await caso('Ana', { sin: true }), costo = (await AM.alMomentoDelNegocio(B, a.num)).costo;
    { const R = [await AR.reclamarAlMomento({ negocio: 'barberia-0', actorId: DU }, a.num, MOT), await AR.reclamarAlMomento({ negocio: B, actorId: DU }, a.num, ' no '), await AR.reclamarAlMomento({ negocio: B, actorId: DU }, a.num, 'x'.repeat(501)), await AR.reclamarAlMomento({ equipo: J }, a.num, MOT)];
      ok(R.every((x) => !x.ok), 'ni otro negocio, ni sin motivo, ni de más; y el equipo no reclama por un negocio que puede hacerlo', R);
      const D = await Promise.all([1, 2, 3].map(() => AR.reclamarAlMomento({ negocio: B, actorId: DU }, a.num, MOT))), v = await AR.reclamoDelNegocio(B, a.num), c = await q(`select queue, status, city_id from queue_items where subject_kind = 'refund_claim' and subject_id = (select id::text from refund_claims where operation_id = $1::bigint)`, [a.op]);
      ok(D.filter((x) => x.ok).length === 1 && v.e === 'abierto' && v.motivo === MOT && c.length === 1 && c[0].queue === 'reclamo' && c[0].city_id === 'hzl', 'tres toques a la vez: un reclamo y un caso', { D, v, c }); a.k = await q1(`select k.id::text, c.id::text as cola from refund_claims k join queue_items c on c.subject_kind = 'refund_claim' and c.subject_id = k.id::text where k.operation_id = $1::bigint`, [a.op]); }
    { const t = await caso('Tarde', { sin: true }); await K.mueve(t.i.id, `update instant_refunds set claim_until = now() - interval '1 minute' where id = $1::bigint`); const r = await AR.reclamarAlMomento({ negocio: B, actorId: DU }, t.num, MOT);
      const e = await AD.qAcceso({ sistema: 'prueba' }, `insert into refund_claims (instant_id, refund_id, operation_id, business_id, city_id, reason, created_by) select id, refund_id, operation_id, business_id, city_id, 'motivo', $2::uuid from instant_refunds where id = $1::bigint`, [t.i.id, DU]).catch((x) => x); ok(!r.ok && e?.hint === 'reclamo_plazo', 'pasado el plazo no, tampoco por la base', { r, e: e?.message }); }

    console.log('Lo que mira el equipo');
    { const c = await AR.casoReclamo(jefe, a.k.id); ok(c.num === a.num && c.monto === a.i.n && c.costo === costo && c.costo > 0 && c.platos.length === 1 && c.platos[0].foto && c.persona.momento === 1 && c.persona.reclamadas === 1 && c.negocio.reclamos === 1 && c.negocio.ganados === 0 && !c.conDoorDash, 'los platos con su foto, el costo y cuántas veces pasa', c);
      const puede = async (s) => FP.permisoFotoPrivada(K.L('db').db(), a.foto, { userId: s.id, equipo: async () => ({ id: s.id, colas: s.colas, ciudades: s.cities }) }).catch((e) => ({ error: e.message })); const si = await puede(J), no = await puede(equipo(jefe, { colas: ['rep'] })), lejos = await puede(equipo(jefe, { cities: ['alt'] }));
      ok(si?.ok === true && !no?.ok && !lejos?.ok, 'la foto la abre quien lleva esa cola en esa ciudad', { si, no, lejos });
      const P = await SP.partesDelCaso(null, jefe, a.k.cola).catch((e) => e); ok(P.cuentas?.includes(a.u) && P.negocios?.includes(B) && P.desconocido === false, 'el caso sabe de quién es', P); }

    console.log('Decidir');
    { const suyo = equipo(a.u), R = [await AR.decidirReclamo(equipo(jefe, { puede: (m, x) => m !== 'tx' }), a.k.cola, 'tolatino', RES), await AR.decidirReclamo(equipo(jefe, { colas: ['rep'] }), a.k.cola, 'tolatino', RES), await AR.decidirReclamo(equipo(jefe, { cities: ['alt'] }), a.k.cola, 'tolatino', RES), await AR.decidirReclamo(suyo, a.k.cola, 'tolatino', RES),
        await AR.decidirReclamo(equipo(DU), a.k.cola, 'tolatino', RES), await AR.decidirReclamo(J, a.k.cola, 'tolatino', ''), await AR.decidirReclamo(J, a.k.cola, 'otra', RES), await AR.decidirReclamo(J, a.k.cola, 'doordash', RES)];
      ok(R.every((x) => !x.ok) && (await q1(`select status from refund_claims where id = $1::bigint`, [a.k.id])).status === 'open', 'ni sin permiso, ni de otra cola o ciudad, ni lo suyo, ni sin respuesta, ni «DoorDash» si no lo llevó DoorDash', R);
      const dia = async () => (await K.L('cierre-dia').cierreDe(B, null)).cierre, C0 = await dia();
      const D = await Promise.all([AR.decidirReclamo(J, a.k.cola, 'tolatino', RES), AR.decidirReclamo(J, a.k.cola, 'tolatino', RES), AR.decidirReclamo(J, a.k.cola, 'business', RES)]), p = await pago(a.k), v = await AR.reclamoDelNegocio(B, a.num), m = await q1(`select r.status, p.refunded_cents as n from refunds r join payments p on p.id = r.payment_id where r.id = $1::bigint`, [a.i.dev]);
      const gano = await q1(`select outcome from refund_claims where id = $1::bigint`, [a.k.id]);
      ok(D.filter((x) => x.ok).length === 1, 'tres decisiones a la vez: vale una', D);
      if (gano.outcome === 'tolatino') ok(p.n === costo && p.salio === 1 && p.monto === costo && p.pasos === 'sent,done' && v.e === 'contestado' && v.repone === costo && v.enviado && v.respuesta === RES, 'al negocio le vuelve lo que le costó, una vez', { p, v });
      { const C1 = await dia(), g = gano.outcome === 'tolatino'; ok(C0.alMomento.n >= 1 && C0.alMomento.cents >= a.i.n && C0.alMomento.cents <= C0.tarjeta.devuelto, 'el cierre dice aparte lo devuelto al momento, que ya va dentro de lo devuelto', C0);
        ok(C1.repuesto.n === C0.repuesto.n + (g ? 1 : 0) && C1.repuesto.cents === C0.repuesto.cents + (g ? costo : 0) && JSON.stringify(C1.tarjeta) === JSON.stringify(C0.tarjeta), 'lo que repone To\'Latino va en otro renglón, el día en que se paga, y el total no cambia', { C0, C1 }); }
      if (gano.outcome === 'tolatino') { const E = await K.L('datos/exportar').datosDeNegocio(B).find((x) => x.nombre === 'reclamos'), R = (await AD.qAcceso({ sistema: 'exportar' }, E.sql, E.args)).rows.find((x) => x.pedido === a.num); ok(R && R.motivo === MOT && R.respuesta === RES && R.repuesto_cents === costo && !!R.repuesto_el, 'el archivo del negocio trae su reclamo, la respuesta y lo repuesto', R); }
      ok(m.status === 'done' && m.n === a.i.n, 'y la devolución de la persona no se toca', m);
      const A = await espera(async () => q1(`select body from notifications where user_id = $1::uuid and tpl = 'biz_reclamo' and href like $2`, [DU, `%ped:${a.num}`])); ok(!!A && !(await q1(`select 1 as x from notifications where user_id = $1::uuid and tpl = 'biz_reclamo'`, [a.u])), 'el negocio recibe su respuesta; la persona, nada', A);
      ok((await q(`select 1 from audit_entries where action = 'reclamo.decidir' and target_id = $1`, [a.k.cola])).length === 1, 'con su auditoría'); }
    const b = await caso('Berta');
    { const r = await AR.decidirReclamo(J, b.k.cola, 'business', RES), v = await AR.reclamoDelNegocio(B, b.num); ok(r.ok && r.repone === 0 && !(await pago(b.k)) && v.e === 'contestado' && v.salida === 'business' && v.repone === 0, 'la paga el negocio: no se mueve dinero, y lee por qué', { r, v }); }

    console.log('El envío');
    const tr = PAS.pasarela.transferir.bind(PAS.pasarela);
    { const c = await caso('Carla'); let n = 0; PAS.pasarela.transferir = async (x) => { n++; await tr(x); return { ok: false, codigo: 'red' }; }; const r = await AR.decidirReclamo(J, c.k.cola, 'tolatino', RES); PAS.pasarela.transferir = tr; const p1 = await pago(c.k);
      await AR.pagarReclamo(c.k.id); const p2 = await pago(c.k); ok(r.ok && n === 1 && p1.pasos === 'sent,failed' && p2.salio === 1 && p2.pasos.endsWith('done'), 'sin respuesta del banco, el siguiente intento no lo manda dos veces', { p1, p2 }); }
    { const c = await caso('Dora'); PAS.pasarela.transferir = async (x) => { await tr(x); return { ok: false, codigo: 'red' }; }; await AR.decidirReclamo(J, c.k.cola, 'tolatino', RES); PAS.pasarela.transferir = tr;
      let n = 0; PAS.pasarela.transferir = async (x) => { n++; return tr(x); }; await AR.pagarReclamo(c.k.id, { horasLlave: 0 }); PAS.pasarela.transferir = tr; const p = await pago(c.k); ok(n === 0 && p.salio === 1 && p.pasos.endsWith('done'), 'pasadas las horas de la llave, pregunta primero y lo encuentra', { n, p }); }
    { const c = await caso('Elsa'); PAS.pasarela.transferir = async () => ({ ok: false, codigo: 'balance_insufficient' }); await AR.decidirReclamo(J, c.k.cola, 'tolatino', RES); await AR.pagarReclamo(c.k.id); PAS.pasarela.transferir = tr; const p1 = await pago(c.k), al = await q1(`select coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.id desc limit 1), 'abierta') as e from money_alerts a where a.kind = 'transfer_stuck' and a.subject_id = $1 order by a.id desc`, [`drive-reclamo-${c.k.id}`]);
      await AR.pagarReclamo(c.k.id, { horasLlave: 0 }); const p2 = await pago(c.k), al2 = await q1(`select coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.id desc limit 1), 'abierta') as e from money_alerts a where a.kind = 'transfer_stuck' and a.subject_id = $1 order by a.id desc`, [`drive-reclamo-${c.k.id}`]);
      ok(p1.pasos === 'sent,failed' && p1.salio === 0 && al?.e === 'abierta' && p2.salio === 1 && al2?.e === 'resuelta_sola', 'sin saldo avisa al equipo, no insiste cada minuto, y cuando sale se cierra sola', { p1, al, p2, al2 }); }
    { const c = await caso('Flor'); await K.mueve(c.i.dev, `insert into disputes (payment_id, stripe_dispute_id, status, amount_cents, city_id, reason) select r.payment_id, 'dp_sim_' || $2::text, 'needs_response', 100, 'hzl', 'general' from refunds r where r.id = $1::bigint`, [c.k.id]).catch(async (e) => { throw new Error(`disputa de prueba: ${e.message}`); });
      const r = await AR.decidirReclamo(J, c.k.cola, 'tolatino', RES), p1 = await pago(c.k); await K.mueve(c.k.id, `delete from disputes where stripe_dispute_id = 'dp_sim_' || $1::text`); await AR.barrerReclamos(500); const p2 = await pago(c.k); ok(r.ok && p1.salio === 0 && p1.pasos === null && p2.salio === 1, 'con una disputa del banco abierta espera, y el barrido lo manda al cerrar', { p1, p2 }); }
    { const c = await caso('Gina'), R = []; PAS.pasarela.transferir = async (x) => { await new Promise((z) => setTimeout(z, 200)); return tr(x); }; R.push(AR.decidirReclamo(J, c.k.cola, 'tolatino', RES)); await new Promise((z) => setTimeout(z, 120)); R.push(AR.barrerReclamos(500), AR.pagarReclamo(c.k.id)); await Promise.all(R); PAS.pasarela.transferir = tr; const p = await pago(c.k); ok(p.salio === 1 && p.pasos === 'sent,done', 'la decisión y el barrido a la vez: un envío', p); }

    console.log('DoorDash');
    { const c = await caso('Hilda'), d = (await q1(`select coalesce(max(id), 0) + 1 as n from drive_deliveries`)).n;
      await K.mueve(c.op, `insert into drive_deliveries (operation_id, city_id, business_id, attempt, external_delivery_id, status, fee_cents, tax_cents, tip_cents, accepted_at, delivered_at) select id, city_id, business_id, 1, 'tl-rec-' || id, 'delivered', 700, 0, 0, now(), now() from operations where id = $1::bigint`);
      const e = (await q1(`select id::text from drive_deliveries where operation_id = $1::bigint`, [c.op])).id; await K.mueve(e, `insert into drive_closures (delivery_id, operation_id, city_id, closing, reason) select id, operation_id, city_id, 'delivered', 'prueba' from drive_deliveries where id = $1::bigint`);
      const r = await AR.decidirReclamo(J, c.k.cola, 'doordash', RES), p = await pago(c.k), L = await q(`select kind, amount_cents as n, idem_key from drive_ledger where delivery_id = $1::bigint`, [e]); ok(r.ok && p.salio === 1 && L.length === 1 && L[0].kind === 'absorbed' && L[0].n === p.n && L[0].idem_key === `drive-reclamo-${c.k.id}`, 'fue DoorDash: al negocio le vuelve, y queda como gasto que se le pide', { d, r, p, L }); }

    console.log('La devolución que falla después');
    { const c = await caso('Ines'), sid = async (x) => (await q1(`select stripe_refund_id as s from refunds where id = $1::bigint`, [x.i.dev])).s; await COB.devolucionFallidaEnStripe(await sid(c), 'lost_or_stolen_card', c.i.n); const k = await q1(`select k.status, c.status as cola from refund_claims k join queue_items c on c.id = $2::bigint where k.id = $1::bigint`, [c.k.id, c.k.cola]), r = await AR.decidirReclamo(J, c.k.cola, 'tolatino', RES), v = await AR.reclamoDelNegocio(B, c.num);
      ok(k.status === 'void' && k.cola !== 'open' && !r.ok && !(await pago(c.k)) && v.e === 'cerrado', 'sin decidir: el reclamo y su caso se cierran solos y no se paga nada', { k, r, v });
      const d = await caso('Juana'); await AR.decidirReclamo(J, d.k.cola, 'tolatino', RES); await COB.devolucionFallidaEnStripe(await sid(d), 'lost_or_stolen_card', d.i.n); const al = await espera(() => q1(`select amount_cents::int as n from money_alerts where kind = 'transfer_reversal_stuck' and subject_id = $1`, [`reclamo:${d.k.id}`])), p = await pago(d.k);
      ok(al?.n === p.n && p.salio === 1, 'ya pagado: lo ve el equipo de dinero y no se descuenta solo', { al, p }); }

    console.log('Un dueño anterior, y la base');
    { const c = await caso('Katia', { sin: true }), N = await persona('Nueva'); await K.L('db').tx((x) => K.L('negocio-cambios').ponerDueno(x, B, N, 'transfer', null));
      const ant = (await q1(`select operacion_de_dueno_anterior($1, $2::bigint) as si`, [B, c.op])).si; if (ant) { const r = [await AR.reclamarAlMomento({ negocio: B, actorId: N }, c.num, MOT), await AR.reclamarAlMomento({ equipo: J }, c.num, MOT)]; ok(!r[0].ok && r[1].ok && (await AR.reclamoDelNegocio(B, c.num)) === null && (await AR.reclamoDelNegocio(B, a.num)) === null, 'quien compró el negocio no reclama ni ve lo de antes; lo abre el equipo', r); } else ok(false, 'la prueba no logró poner un dueño anterior', ant); }
    { const S = { sistema: 'prueba' }, n = async (x, t) => (await AD.qAcceso(x, `select count(*)::int as n from ${t}`)).rows[0].n, T = ['refund_claims', 'refund_claim_payouts', 'refund_claim_payout_sends'], V = []; for (const t of T) V.push(await n({ usuario: a.u }, t), await n({ negocio: B }, t)); const si = await n(S, T[0]);
      const E = []; for (const s of [`update refund_claims set cost_cents = 1 where id = ${a.k.id}`, `update refund_claims set status = 'open' where id = ${a.k.id}`, `insert into refund_claim_payouts (claim_id, operation_id, business_id, city_id, account, amount_cents, idem_key) select id, operation_id, business_id, city_id, 'acct_sim_otro', 999, 'drive-reclamo-' || id from refund_claims where id = ${b.k.id}`, `update refund_claim_payouts set amount_cents = 1`, `delete from refund_claim_payout_sends`]) E.push(await AD.qAcceso(S, s).then(() => null, (e) => e.hint ?? e.code));
      ok(V.every((x) => x === 0) && si > 0 && E.every(Boolean), 'ni la persona ni el negocio leen estas tablas, y lo decidido y lo pagado no se cambia', { V, E }); }
  } catch (e) { fallas++; console.log('✗ se cortó:', e); }
  await K.fin(fallas); console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
