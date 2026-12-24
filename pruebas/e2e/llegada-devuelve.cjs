// 24 dic · Seguridad · S-87 · Lo que se debe devolver se anota al cancelar y se termina solo: cada razón que devuelve, con el corte en medio, sin límite de días, una vez y con su llave.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/llegada-devuelve.cjs   (el código del servidor contra la base; pasarela simulada; llega hasta payments, refunds y el simulador)
const L = require('../lib/llegada-base.cjs');
const { sql, ok, cita, est, pago, salio, devs, debe, yaToca, pi, pon, hace, alertas, deOp, avisa, op } = L;
(async () => {
  const Ana = L.persona('Ana'), Dora = L.persona('Dora'), A = L.app(), C = L.app(true), A2 = L.app();
  const H = L.negocio('NEG-HOGAR', 'dhogar', Dora), Bz = L.negocio('NEG-BELL', 'dbell', Dora);
  const yo = (num, que, z = A) => z.F.citaCliente(Ana.id, num, que, undefined, 'user', 999999), cx = (n, num, z = A) => z.N.cancelarCitaNegocio(n.id, num, 'Se dañó la camioneta', Dora.id, true), seCae = async (p) => { try { await p; return false; } catch (e) { return /se cortó/.test(String(e.message)); } };
  const noAt = async (num, z) => { await z.DB.tx(async (c) => { await z.AC.ponerAcceso(c, { sistema: 'prueba' }); await z.NA.cancelarNoAtendida(c, Bz.id, op(num, 'id'), { por: 'system', actorId: null }); }); await z.NA.devolverNoAtendida(op(num, 'id')); };
  /* La llave de cada devolución: la de la deuda y el cobro (lib/devolucion-sola.ts). */
  const pid = (x) => sql(`select id from payments where kind = 'deposit' and operation_id = ${deOp(x)}`), pag = (x, l) => `${l}-p${pid(x)}`;
  /* razón · cómo se llega · la llave de lo que se debe · los avisos a quien pagó y al negocio */
  const casos = {
    a_tiempo: [() => cita(H.id, Ana, 'hogar', { d: 3, h: 10 }, { dep: 2000 }), (x, z) => yo(x, 'cancelar', z), (x) => `cx-${x}`, 'dev_sola', 'biz_cita_cx'],
    no_llego: [() => { const x = cita(H.id, Ana, 'hogar', -200, { dep: 2000 }); pon(x, -181); return x; }, (x, z) => yo(x, 'nollego', z), (x) => `cx-${x}`, 'dev_sola', 'biz_cita_nollego'],
    negocio: [() => cita(H.id, Ana, 'hogar', { d: 3, h: 10 }, { dep: 2000 }), (x, z) => cx(H, x, z), (x) => `cbx-${x}`, 'cita_biz_cx', ''],
    no_atendio: [() => { const x = cita(Bz.id, Ana, '', -90, { dep: 2000 }); L.ayuda(x, 'noatendio'); return x; }, (x, z) => noAt(x, z), (x) => `ayr-${sql(`select id from help_requests where operation_id = ${deOp(x)}`)}`, 'cita_noatendio', 'biz_cita_noatendio'],
  };

  console.log('1 · Por el camino de siempre: se anota, se devuelve y se cierra');
  for (const [razon, [nueva, hazlo, llave, cli, neg]] of Object.entries(casos)) { const x = nueva(); await hazlo(x, A);
    ok(est(x) === `cancelled||${razon}` && devs(x) === `${pag(x, llave(x))} 2000 done` && pago(x) === 'refunded|2000' && salio(x) === '1|2000', `${razon}: vuelven los $20, una vez y con su llave (${devs(x)})`);
    ok(debe(x) === `${llave(x)} done`, `${razon}: quedó anotada, cerrada y dicha (${debe(x)})`);
    const cuerpo = sql(`select body from notifications where tpl = '${cli}' and ref_id = '${x}' order by id desc limit 1`); ok(avisa(x, cli) === 1 && /Te devolvimos \$20/.test(cuerpo) && (!neg || avisa(x, neg) === 1) && avisa(x, 'pay_refund') === 0 && avisa(x, 'biz_dev_sola') === 0, `${razon}: un aviso a cada parte, con lo que pasó («${cuerpo}»)`); }

  console.log('2 · El proceso se corta entre cancelar y devolver');
  for (const [razon, [nueva, hazlo, llave]] of Object.entries(casos)) for (const [t, dias] of [['6 minutes', null], ['15 days', '15 days']]) { const x = nueva();
    ok(await seCae(hazlo(x, C)) && est(x) === `cancelled||${razon}` && devs(x) === 'ninguna', `${razon}: quedó cancelada y sin devolver`);
    await A.barre(x); ok(devs(x) === 'ninguna', '… recién cancelada no se toca: su propia cancelación la puede estar moviendo');
    hace(x, t, dias); await A.barre(x); await Promise.all([A.barre(x), A2.barre(x)]);
    ok(devs(x) === `${pag(x, llave(x))} 2000 done` && pago(x) === 'refunded|2000' && salio(x) === '1|2000', `${razon}${dias ? ', de hace 15 días' : ''}: vuelve sola, una vez aunque pase tres veces (${devs(x)})`);
    ok(debe(x) === `${llave(x)} done`, `… y deja de deberse (${debe(x)})`);
    ok(avisa(x, 'dev_sola') === 1 && avisa(x, 'biz_dev_sola') === 1, '… y las dos partes se enteran, una vez'); }

  console.log('3 · Con el depósito retenido');
  const r1 = cita(H.id, Ana, 'hogar', { d: 3, h: 10 }, { dep: 2000, pago: 'held' }); await yo(r1, 'cancelar'); ok(pago(r1) === 'released|0' && devs(r1) === 'ninguna' && debe(r1) === `cx-${r1} done`, `se suelta y no se debe nada más (${debe(r1)})`);
  const r2 = cita(H.id, Ana, 'hogar', { d: 3, h: 10 }, { dep: 2000, pago: 'held', sim: 'succeeded' }); await seCae(cx(H, r2, C));
  ok(devs(r2) === 'ninguna' && / open sin decir$/.test(debe(r2)), 'el proceso se cortó con la retención puesta: se sigue debiendo');
  const CO = require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/cobros.ts'); await CO.soltarRetencion(op(r2, 'id'), CO.SWEEP); ok(alertas(r2) === 0 && Number(sql(`select count(*) from money_alerts where subject_id = 'cobrada:${pid(r2)}'`)) === 0, 'la pasarela ya la había cobrado: el equipo no recibe nada, vuelve sola'); hace(r2, '6 minutes'); await A.barre(r2);
  ok(devs(r2) === `cbx-${r2}-p${pid(r2)} 2000 done` && salio(r2) === '1|2000' && debe(r2) === `cbx-${r2} done`, `vuelve con la llave del negocio (${devs(r2)})`);

  console.log('4 · Otra devolución de ese cobro va en camino');
  const d1 = cita(H.id, Ana, 'hogar', { d: 3, h: 10 }, { dep: 2000 }); sql(`insert into refunds (payment_id, amount_cents, status, idem_key, reason, initiated_by) select id, 500, 'pending', 'dtp-${d1}', 'prueba', 'policy' from payments where operation_id = ${deOp(d1)}`);
  const rd = await cx(H, d1); ok(rd?.ok === true && rd.devolucion && est(d1) === 'cancelled||negocio' && alertas(d1) === 0, 'no alerta al equipo: la que va en camino no es un fallo');
  ok(/va en camino/.test(sql(`select body from notifications where tpl = 'cita_biz_cx' and ref_id = '${d1}' order by id desc limit 1`)), 'al cliente se le dice que va en camino'); hace(d1, '6 minutes'); await A.barre(d1);
  ok(devs(d1) === `dtp-${d1} 500 pending` && / open$/.test(debe(d1)) && alertas(d1) === 0, 'mientras tanto se espera, y se sigue debiendo');
  sql(`update refunds set status = 'done', done_at = now() where idem_key = 'dtp-${d1}'`); sql(`update payments set refunded_cents = 500, status = 'partially_refunded' where operation_id = ${deOp(d1)}`); sql(`update sim_intents set refunded_cents = 500 where id = '${pi(d1)}'`);
  yaToca(d1); await A.barre(d1); await A.barre(d1); ok(devs(d1) === `dtp-${d1} 500 done,cbx-${d1}-p${pid(d1)} 1500 done` && pago(d1) === 'refunded|2000' && debe(d1) === `cbx-${d1} done`, `cuando termina, sale lo que falta (${devs(d1)})`);
  ok(avisa(d1, 'cita_biz_cx') === 1 && avisa(d1, 'dev_sola') === 0, 'y no se repite el aviso que ya tenía');

  console.log('5 · Lo que se perdió no se repara nunca');
  const t1 = cita(H.id, Ana, 'hogar', 60, { dep: 2000 }), t2 = cita(H.id, Ana, 'hogar', 100, { dep: 2000, paso: 'road' });
  for (const [x, m] of [[t1, 'tarde'], [t2, 'con el negocio en camino']]) { await yo(x, 'cancelar'); hace(x, '6 minutes'); await A.barre(x); ok(/^cancelled\|(road)?\|tarde$/.test(est(x)) && devs(x) === 'ninguna' && pago(x) === 'captured|0' && debe(x) === 'nada', `${m}: el depósito se queda y nada se debe (${debe(x)})`); }

  console.log('6 · Dos a la vez y el banco');
  const q = cita(H.id, Ana, 'hogar', { d: 3, h: 10 }, { dep: 2000 }), rs = await Promise.all([yo(q, 'cancelar'), yo(q, 'cancelar', A2), cx(H, q, A2)]);
  ok(rs.filter((x) => x.ok).length === 1 && salio(q) === '1|2000' && pago(q) === 'refunded|2000', 'cancelan los dos a la vez: gana uno y sale una devolución');
  const b = cita(H.id, Ana, 'hogar', { d: 3, h: 10 }, { dep: 2000 }); await seCae(yo(b, 'cancelar', C)); hace(b, '6 minutes');
  sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) select 'dp_ld_' || operation_id, id, operation_id, business_id, 'hzl', 2000, 'needs_response', true from payments where operation_id = ${deOp(b)}`);
  await A.barre(b); ok(devs(b) === 'ninguna' && / open$/.test(debe(b)), 'con una disputa abierta en el banco no sale por otro lado'); sql(`update disputes set status = 'won' where operation_id = ${deOp(b)}`); yaToca(b); await A.barre(b); ok(devs(b) === `cx-${b}-p${pid(b)} 2000 done`, 'si el banco se la da al negocio, vuelve lo que se debía');
  const bq = cita(H.id, Ana, 'hogar', { d: 3, h: 10 }, { dep: 2000 }); sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) select 'dp_ld_' || operation_id, id, operation_id, business_id, 'hzl', 2000, 'needs_response', true from payments where operation_id = ${deOp(bq)}`);
  const rb = await cx(H, bq), TX = require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/devolucion-cancelar.ts').textoPanelCancelar(rb.devolucion); ok(rb.ok && devs(bq) === 'ninguna' && /disputa/.test(TX.es) && !/No se había cobrado nada/.test(TX.es), `el negocio cancela con el cobro en disputa: el panel lo dice («${TX.es}»)`);

  console.log('7 · Lo que canceló la app anterior, sin anotar');
  for (const [razon, [nueva, hazlo, llave]] of Object.entries(casos)) for (const vieja of [false, true]) { const x = nueva(); await seCae(hazlo(x, C)); hace(x, '6 minutes'); sql(`delete from refund_dues where operation_id = ${deOp(x)}`);
    if (vieja) { const l = razon === 'no_atendio' ? pag(x, llave(x)) : llave(x); sql(`insert into refunds (payment_id, amount_cents, status, idem_key, reason, initiated_by) select id, 2000, 'failed', '${l}', 'prueba', 'policy' from payments where operation_id = ${deOp(x)}`); }
    await A.barre(x); await Promise.all([A.barre(x), A2.barre(x)]);
    if (vieja) ok(!/ done$/.test(devs(x)) && salio(x) === '0|0' && debe(x) === 'nada', `${razon}: con su devolución de entonces ya pedida, no se pide otra (${devs(x)})`);
    else ok(devs(x) === `${pag(x, llave(x))} 2000 done` && salio(x) === '1|2000' && debe(x) === `${llave(x)} done`, `${razon}: se anota y vuelve, una vez (${devs(x)})`); }

  console.log('8 · Una urgencia que se cae: si hubo un pago, vuelve por la misma puerta, y la solicitud cambia con la cita');
  // Al tomarla no se cobra nada; aquí se le pone un pago para comprobar que ningún camino suyo lo pierde ni lo devuelve dos veces. El tipo «x» no tiene a quién salir: queda «nobody».
  const urg = (paso, prom, dep = 2000) => { const num = `E-${sql(`select nextval('service_request_seq')`)}`, x = cita(H.id, Ana, 'hogar', -40, { dep, paso, det: { emer: { num, ek: 'x', eta: 30 } } });
    sql(`update operations set promised_at = now() - interval '${prom} minutes' where number = '${x}'`);
    sql(`with r as (insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, status, respond_by, accepted_business_id, accepted_at, operation_id) values ('${num}', 'em', '${Ana.id}', 'hzl', 'NEG-AUTO', 'auto', '{"ek":"x","svc":{"es":"Fuga","en":"Leak"}}', 'taken', now() - interval '10 minutes', '${H.id}', now() - interval '40 minutes', ${op(x, 'id')}) returning id) insert into request_targets (request_id, business_id, status) select id, '${H.id}', 'taken' from r`); return [x, num]; };
  const stE = (e) => sql(`select r.status || '|' || coalesce((select t.fell_why from request_targets t where t.request_id = r.id), '-') from service_requests r where r.number = '${e}'`), extra = (x, que, z) => z.F.citaCliente(Ana.id, x, que, 1, 'user', 999999);
  const salidas = { 'la persona busca a otro (prometida + 16)': ['road', 16, (x, z) => extra(x, 'nollego', z), 'cx', 'nobody|late', 'no_llego', 'dev_sola'], 'la persona dice que no hay nadie': ['in', 5, (x, z) => extra(x, 'nollego', z), 'cx', 'nobody|not_there', 'no_llego', 'dev_sola'],
    'la persona ya no la necesita': ['in', 5, (x, z) => extra(x, 'cancelar', z), 'cx', 'cancelled|-', 'a_tiempo', 'dev_sola'], 'el negocio cancela': ['road', -5, (x, z) => cx(H, x, z), 'cbx', 'nobody|cancelled', 'negocio', 'em_cayo'], 'el negocio cancela ya en la casa': ['in', 5, (x, z) => cx(H, x, z), 'cbx', 'nobody|cancelled', 'negocio', 'em_cayo'] };
  for (const [m, [paso, prom, hazlo, l, queda, razon, tpl]] of Object.entries(salidas)) {
    const [x, e] = urg(paso, prom), llave = `${l}-${x}`, r = await hazlo(x, A); ok(r?.ok === true && new RegExp(`^cancelled\\|.*\\|${razon}$`).test(est(x)) && stE(e) === queda, `${m}: la cita y la solicitud cambian juntas (${est(x)} · ${stE(e)}${r?.ok ? '' : ` · ${L.texto(r)}`})`);
    ok(devs(x) === `${llave}-p${pid(x)} 2000 done` && salio(x) === '1|2000' && pago(x) === 'refunded|2000' && /^\S+ done/.test(debe(x)), `${m}: vuelven los $20, una vez (${devs(x)} · ${debe(x)})`);
    const dicho = sql(`select coalesce(string_agg(body, ' / '), '') from notifications where tpl = '${tpl}' and user_id = '${Ana.id}' and ref_id in ('${x}', '${e}')`); ok(/Te devolvimos \$20/.test(dicho) && avisa(x, 'cita_biz_cx') === 0, `${m}: a la persona se le dice («${dicho}»)`);
    hace(x, '6 minutes'); await A.barre(x); await Promise.all([A.barre(x), A2.barre(x)]); ok(salio(x) === '1|2000' && debe(x) === `${llave} done` && avisa(x, 'dev_sola') === (tpl === 'dev_sola' ? 1 : 0), `${m}: el barrido no lo repite`);
    const [y, f] = urg(paso, prom); ok(await seCae(hazlo(y, C)) && stE(f) === queda && devs(y) === 'ninguna', `${m}, con el proceso cortado: la solicitud ya cambió y el dinero se debe`); hace(y, '6 minutes'); await A.barre(y); ok(devs(y) === `${l}-${y}-p${pid(y)} 2000 done` && salio(y) === '1|2000' && avisa(y, 'dev_sola') === 1, '… y vuelve solo, una vez');
    const [w] = urg(paso, prom, 0); await hazlo(w, A); hace(w, '6 minutes'); await A.barre(w); ok(sql(`select count(*) from payments where operation_id = ${deOp(w)}`) === '0' && avisa(w, 'dev_sola') === 0 && !/devolv/i.test(sql(`select coalesce(string_agg(body, ' '), '') from notifications where ref_id in ('${w}') and user_id = '${Ana.id}'`)), `${m}, sin pago (lo normal): no se habla de devolver`);
  }
  L.fin('✓ lo que se debe, vuelve');
})().catch((e) => { console.error(e); process.exit(1); });
