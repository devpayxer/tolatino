// 24 dic · Belleza · S-105 · El depósito de una silla rentada es de quien la renta: quién lo lee como suyo (citas y Cobros) y a quién le llega el aviso de una disputa con el banco.
// Las funciones reales (lib/citas-panel.ts, cobros.ts, disputas.ts) contra la base, sin servidor.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/silla-deposito.cjs [--todo: sigue tras un rojo]
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
const TODO = process.argv.includes('--todo');
let n = 0, mal = 0;
const ok = (x, m) => { n++; if (x) return console.log('  ✓', m); mal++; console.log('  ✗', m); if (!TODO) throw new Error('ASSERT ' + m); };
const app = (f) => cargarApp(`apps/web/lib/${f}.ts`);
(async () => {
  const CP = app('citas-panel'), CO = app('cobros'), DI = app('disputas'), { db } = app('db');
  const uno = (q) => sql(q).split('\n')[0];
  const persona = (nom, lang = 'es') => uno(`insert into users (phone, first_name, phone_verified_at, lang) values ('+1${telLibre()}', '${nom}', now(), '${lang}') returning id`);
  const BIZ = negocioSinDueno('barberia-el-primo', 'Sillas').id, U = persona('Rosa'), DUE = persona('Pedro'), KEL = persona('Kelvin', 'en'), JOH = persona('Johan'), EMP = persona('Ana');
  sql(`update businesses set svc_model = 'chair' where id = '${BIZ}'`);
  const miembro = (u, kind, nom, partes) => uno(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ('${BIZ}', '${u}', '${kind}', '${nom}', 'active', '${partes}') returning id`);
  miembro(DUE, 'owner', 'Pedro Dueño', '{}');
  const mK = miembro(KEL, 'renter', 'Kelvin Mota', '{ord,pay}'), mJ = miembro(JOH, 'renter', 'Johan Peralta', '{}'), mA = miembro(EMP, 'staff', 'Ana Gil', '{ord}');
  let seq = 0;
  const nace = ({ mid, cuenta, monto = 1000, kind = 'appointment', biz = BIZ, st = 'confirmed', pago = 'captured' }) => {
    const cita = kind === 'appointment', num = cita ? 'C-' + sql(`select nextval('operations_appt_seq')`) : 'B-' + String(Date.now()).slice(-7) + ++seq, det = { svc: { es: 'Corte', en: 'Cut' }, para: 'me', ...(cuenta ? { cuenta } : {}) };
    const op = uno(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, sent_at, confirmed_at, is_test)
      values ('${num}', '${kind}', 'hzl', '${biz}', '${U}', ${mid ? `'${mid}'` : 'null'}, '${st}', now() + interval '1 hour', 30, '${JSON.stringify(det)}'::jsonb, 3000, 3000, ${cita ? monto : 0}, 'app', '${pago}', gen_random_uuid(), now(), ${st === 'pending' ? 'null' : 'now()'}, true) returning id`);
    const pi = `pi_sim_sil_${op}`;
    sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('${pi}', ${monto}, 0, 'acct_sim_sil', 'succeeded', ${monto}, 'pm_sim_visa_4242')`);
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      values (${op}, '${U}', '${biz}', 'hzl', '${cita ? 'deposit' : 'full'}', 'card', '${pi}', ${monto}, ${monto}, 80, '${pago}', 'visa', '4242', now(), ${pago === 'held' ? 'null' : 'now()'}, true)`);
    return { num, op, pi, monto };
  };
  const disputa = async (x) => { const id = `dp_sil_${x.op}_${++seq}`, r = await DI.registrarDisputa({ stripeId: id, pi: x.pi, amount: x.monto, reason: 'general', status: 'needs_response', dueBy: null, simulated: true }); return { id, r, base: uno(`select id from disputes where stripe_dispute_id = '${id}'`) }; };
  // Los avisos de esa disputa, por su llave: a quién, cuál, qué dice y qué abre.
  const avisos = (u, x) => JSON.parse(sql(`select coalesce(json_agg(json_build_object('tpl', tpl, 'body', body, 'href', href) order by id), '[]') from notifications where user_id = '${u}' and tpl like '%disp%' and (ref_id = '${x.num}' or body like '%${x.num}%')`));

  const k = nace({ mid: mK, cuenta: 'silla' }), j = nace({ mid: mJ, cuenta: 'silla', monto: 1200 }), a = nace({ mid: mA, cuenta: 'negocio', monto: 2000 }), vieja = nace({ mid: mK, monto: 700 });
  console.log('Las citas: quién lo tiene, según quien mira');
  { const ve = async (x, u) => (await CP.citaPanel(BIZ, x.num, u)).silla;
    const d = await ve(k, DUE), m = await ve(k, KEL), o = await ve(k, JOH);
    ok(d?.nombre === 'Kelvin Mota' && d.mia === false, 'el dueño lee que es de Kelvin'); ok(m?.mia === true, 'Kelvin lo lee como suyo'); ok(o?.nombre === 'Kelvin Mota' && !o.mia, 'otra persona que renta, no');
    ok((await ve(a, DUE)) === null, 'el de una empleada es del negocio: sin nota'); ok((await ve(vieja, DUE))?.nombre === 'Kelvin Mota', 'una cita de antes, sin el dato: manda la silla de quien la atiende');
    ok(!/uid|user|acct/.test(JSON.stringify(d)), 'solo el nombre: nada de su cuenta');
    const V = await CP.citasVivas(BIZ, DUE), VK = await CP.citasVivas(BIZ, KEL), L = await CP.citasLista(BIZ, 'all', '', null, KEL), de = (z, x) => z.find((y) => y.numero === x.num)?.silla;
    ok(de(V, k)?.mia === false && de(V, a) === null && de(VK, k)?.mia === true && de(VK, j)?.mia === false && de(L.filas, k)?.mia === true, 'Hoy y Clientes, igual');
    sql(`update business_members set kind = 'staff' where id = '${mK}'`); ok((await ve(k, DUE))?.nombre === 'Kelvin Mota', 'si después deja de rentar, ese depósito sigue siendo suyo'); sql(`update business_members set kind = 'renter' where id = '${mK}'`); }

  console.log('Cobros: solo suma lo del negocio');
  const dk = await disputa(k);
  { const C = await CO.cobrosPanel(BIZ, DUE), CK = await CO.cobrosPanel(BIZ, KEL), f = (z, x) => z.cobros.find((y) => y.num === x.num);
    ok(C.semana.cobrado === 2000 && C.semana.n === 1 && CK.semana.cobrado === 2000, `la semana del negocio es la de sus cobros (${C.semana.cobrado / 100})`);
    const r = f(C, k); ok(r.tipo === 'appointment' && r.monto === 1000 && r.silla.nombre === 'Kelvin Mota' && !r.silla.mia, 'la fila sigue, con de quién es, y es de una cita');
    ok(r.tarjeta === null && r.comision === 0 && r.servicio === 0 && r.disputa === null, 'sin su comisión, su tarjeta ni su disputa');
    const s = f(CK, k); ok(s.silla.mia && s.tarjeta === 'VISA ·· 4242' && s.comision === 80 && s.disputa === 'needs_response', 'Kelvin sí ve lo de su cobro'); ok(f(CK, j).tarjeta === null, 'y no lo de otra silla');
    ok(f(C, a).silla === null && f(C, a).tarjeta === 'VISA ·· 4242', 'lo del negocio, como siempre'); ok((await CO.cobrosPanel(BIZ)).cobros.every((x) => !x.silla?.mia), 'sin decir quién mira, nada es suyo'); }

  console.log('S-118 · El Super Admin y el archivo del negocio no suman lo de las sillas');
  { const AD = app('admin-dinero'), EX = app('datos/exportar'), eq = { id: uno(`select user_id from staff_members limit 1`), cities: [], puede: () => true }, ve = async () => { const x = await AD.datosDinero(eq, BIZ); return { ...x.kpi, sem: x.pagos.reduce((t, p) => t + p.monto, 0), L: x.cobros }; };
    const lee = async (n) => { const q = EX.datosDeNegocio(BIZ).find((x) => x.nombre === n); return (await app('acceso-db').qAcceso({ sistema: 'exportar' }, q.sql, q.args)).rows; }, gasto = async () => (await lee('clientes')).filter((x) => x.tipo === 'appointment').reduce((t, x) => t + x.total_cents, 0);
    const d0 = await ve(), g0 = await gasto(), S = nace({ mid: mK, cuenta: 'silla', monto: 3300 }), N = nace({ mid: mA, cuenta: 'negocio', monto: 4400 }), d1 = await ve();
    ok(d1.cobrado - d0.cobrado === 4400 && d1.sillas - d0.sillas === 3300 && d1.n - d0.n === 1 && d1.comision - d0.comision === 80, 'lo cobrado sube solo con lo del negocio; lo de la silla se dice aparte');
    ok(d1.sem - d0.sem === 4320, `el pago semanal al banco, también (${d1.sem - d0.sem})`); ok(d1.L.find((x) => x.num === S.num).silla === 'Kelvin Mota' && d1.L.find((x) => x.num === N.num).silla === null, 'la lista dice en la cuenta de quién está');
    const c = (await lee('cobros')).map((x) => x.operacion), o = await lee('operaciones'), de = (z) => o.find((x) => x.numero === z.num);
    ok(c.includes(N.num) && !c.includes(S.num), 'el archivo del negocio lleva su cobro y no el de la silla'); ok(de(S)?.cobra_quien_renta_silla === 'Kelvin Mota' && de(N)?.cobra_quien_renta_silla === null, 'y la cita dice quién la cobra'); ok(await gasto() - g0 === 3000, 'lo que gastó cada cliente no suma lo de la silla'); }

  console.log('La disputa le llega a quien tiene el dinero');
  { const K = avisos(KEL, k); ok(dk.r.avisado === true && K.length === 1 && K[0].tpl === 'biz_cita_disputa' && avisos(DUE, k).length === 0, 'a Kelvin una vez, y al dueño no');
    ok(new RegExp(`charge for booking #${k.num} \\(\\$10\\)`).test(K[0].body) && !/order/i.test(K[0].body), `en su idioma y de una cita: ${K[0].body}`); ok(/^\/cuenta\/silla\/[0-9a-f-]{36}$/.test(K[0].href), 'y abre su cuenta de cobro: quien renta no abre Hoy (S-118)');
    await DI.avisarDisputa({ id: dk.base, biz: BIZ, op: k.op }, 1000); ok(avisos(KEL, k).length === 1, 'el reintento no la repite');
    await DI.cerrarDisputa(dk.id, 'won'); const F = avisos(KEL, k); ok(F.length === 2 && F[1].tpl === 'biz_cita_disputa_fin' && /booking #/.test(F[1].body) && avisos(DUE, k).length === 0, 'el resultado, igual'); }
  { await disputa(j); const J = avisos(JOH, j); ok(J.length === 1 && J[0].href === `/cuenta/silla/${mJ}` && /cobro de la cita #/.test(J[0].body) && avisos(DUE, j).length === 0, 'quien no abre Hoy en el panel: su cuenta de cobro'); }
  { const x = nace({ mid: mJ, cuenta: 'silla' }); sql(`update business_members set status = 'removed' where id = '${mJ}'`); await disputa(x); const J = avisos(JOH, x); ok(J.length === 1 && J[0].href === null && avisos(DUE, x).length === 0, 'quien ya no está también se entera: el dinero es suyo'); }
  { const d = await disputa(a), P = avisos(DUE, a); ok(d.r.avisado === true && P.length === 1 && P[0].tpl === 'biz_cita_disputa' && /cobro de la cita #/.test(P[0].body) && !/pedido/.test(P[0].body) && P[0].href === `/panel/${BIZ}/hoy?det=cita:${a.num}` && avisos(EMP, a).length === 0, 'la del negocio, al dueño, y abre la cita');
    await DI.cerrarDisputa(d.id, 'lost'); ok(avisos(DUE, a).length === 2, 'con su resultado'); }
  { const x = nace({ kind: 'tickets' }); await disputa(x); ok(avisos(DUE, x).length === 1 && avisos(DUE, x)[0].tpl === 'biz_dispute', 'lo que no es una cita, como siempre'); }

  console.log('En lo delicado, el aviso neutro');
  { const S = uno(`select id from businesses where category_id = 'NEG-PRO' and negocio_delicado(id) and status = 'active' limit 1`); ok(!!S, 'hay un negocio delicado en la semilla');
    const DS = persona('Lucía'); sql(`insert into business_members (business_id, user_id, kind, display_name, status) values ('${S}', '${DS}', 'owner', 'Lucía', 'active')`);
    const x = nace({ biz: S }), d = await disputa(x); await DI.cerrarDisputa(d.id, 'won'); const P = avisos(DS, x);
    ok(P.length === 2 && P[0].tpl === 'biz_sal_disputa' && P[1].tpl === 'biz_sal_disputa_fin', 'los dos neutros'); ok(P.every((z) => !z.body.includes(x.num) && !/\$|Rosa|Corte/.test(z.body)) && P[0].href.endsWith(`det=cita:${x.num}`), `sin número, monto ni nombre: ${P[0].body}`);
    sql(`delete from business_members where business_id = '${S}' and user_id = '${DS}'`); }

  console.log(mal ? `${mal} de ${n} MAL` : `TODO BIEN · ${n}`); await db().end?.(); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
