// 22 dic (Citas · salidas, B-1; reglas 7, 11, 13 y 14 de docs/diseno/plan/citas-dinero-salidas.md) · Las salidas de una cita confirmada, con el servidor real (las acciones del panel y de
// «Tu cita»), sobre un negocio de Hogar que esta prueba publica y la barbería de la semilla para Belleza:
//   1. Aceptar la hora que propuso el negocio: mueve la franja, olvida los recordatorios y el «voy tarde»; ocupada o vencida no se acepta; dos a la vez, una.   2. «No llegó» del cliente: solo el
//   suyo, solo a domicilio y a su hora; vuelve todo una vez, también con otra acción a la vez, retenido o ya cobrado.   3. Cancelar con el negocio en camino.   4. La tolerancia de Belleza
//   y «Llegué» temprano.   5. El aviso de espera, una vez.   6. Las que nadie marcó: nada nuevo se cobra.   7. El depósito que no se había cobrado al cerrar.   8. La visita de un plan se repone.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs');
const { telLibre, medios, sql } = require('../lib/negocio-nuevo.cjs');
const { hastaD1, direccionE1 } = require('../lib/alta-hasta-d1.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/', BAR = 'barberia-el-primo', TZ = 'America/New_York';
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && JSON.stringify(v).includes(archivo));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const msg = (r) => r?.msg?.es ?? r?.mensaje?.es ?? JSON.stringify(r);
const M0 = (at) => `(extract(hour from (${at}) at time zone '${TZ}') * 60 + extract(minute from (${at}) at time zone '${TZ}'))::int`;
let CLI, H, PLAN = null; const citas = [];
/* at: minutos desde ahora (negativo = ya pasó) · win: con franja de 2 h · dep: depósito (pago: captured | held; sim: cómo está de verdad en la pasarela; card: la tarjeta). */
const cita = (n, rubro, at, o = {}) => {
  const num = 'C-' + sql(`select nextval('operations_appt_seq')`), cuando = `date_trunc('minute', now()) + interval '${at} minutes'`, nom = { es: 'Servicio TS', en: 'Service TS' };
  const det = { ...(rubro ? { rubro } : {}), svc: nom, sms: true, ...(rubro === 'auto' ? { veh: { t: '2016 honda CR-V', size: 's' }, ...(o.dom ? { dom: true, w: 'dom' } : { w: 'deja' }) } : rubro === 'hogar' ? { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' } } : {}), ...(o.det ?? {}) };
  const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, late_notice_at, client_key, is_test)
       select '${num}', 'appointment', b.city_id, b.id, '${CLI}', (select id from business_members where business_id = b.id and kind = 'owner' limit 1), '${o.status ?? 'confirmed'}', nullif('${o.paso ?? ''}', ''), ${cuando}, ${o.dur ?? 60}, '${JSON.stringify(det)}'::jsonb
              || case when ${!!o.win} then jsonb_build_object('win', ${M0(cuando)} + 120) else '{}'::jsonb end, ${o.total ?? 8900}, ${o.total ?? 8900}, ${o.dep ?? 0}, '${o.dep ? 'app' : 'local'}', now() - interval '1 day', now() - interval '1 day', ${o.tarde ? 'now()' : 'null'}, gen_random_uuid(), true from businesses b where b.id = '${n}' returning id`).split('\n')[0];
  if (o.dep) {
    const st = o.pago ?? 'captured', real = o.sim ?? (st === 'held' ? 'requires_capture' : 'succeeded');
    sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('pi_sim_ts_${op}', ${o.dep}, 'acct_sim_ts', '${real}', ${real === 'succeeded' ? o.dep : 0}, '${o.card ?? 'pm_sim_visa_4242'}')`);
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      select id, user_id, business_id, city_id, 'deposit', 'card', 'pi_sim_ts_' || id, ${o.dep}, ${o.dep}, 0, '${st}', 'visa', '4242', now(), ${st === 'captured' ? 'now()' : 'null'}, true from operations where id = ${op}`);
  }
  citas.push(num); return num;
};
const op = (num, que) => sql(`select ${que} from operations where number = '${num}'`);
const est = (num) => op(num, `status || '|' || coalesce(status_detail, '') || '|' || coalesce(cancel_reason, '')`);
const pago = (num) => sql(`select status || '|' || coalesce(refunded_cents, 0) from payments where kind = 'deposit' and operation_id = (select id from operations where number = '${num}')`);
const devs = (num) => sql(`select count(*) || '|' || coalesce(sum(r.amount_cents), 0) from refunds r join payments p on p.id = r.payment_id where p.operation_id = (select id from operations where number = '${num}')`);
const avisos = (num, tpl) => Number(sql(`select count(*) from notifications where tpl = '${tpl}' and ref_id = '${num}'`));
const eventos = (num, k) => Number(sql(`select count(*) from operation_events where kind = '${k}' and operation_id = (select id from operations where number = '${num}')`));
const propone = (num, min, resp = 60) => sql(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by)
  select o.id, 'time', jsonb_build_object('ymd', to_char(t.at at time zone '${TZ}', 'YYYY-MM-DD'), 'm', ${M0('t.at')}, 'member', o.member_id), '${CLI}', 'business', now() + interval '${resp} minutes' from operations o, (select date_trunc('hour', now() + interval '${min} minutes') as at) t where o.number = '${num}'`);

async function publicar(br) {
  const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage(), tel = telLibre();
  await hastaD1(p, B, tel, 'Hogar', ['Plomería'], `Plomeria TS ${tel.slice(-4)}`);
  await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 });
  await direccionE1(p);
  await p.waitForTimeout(500); await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
  await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
  await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(1200);
  await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA').first().waitFor({ timeout: 25000 });
  return { id: sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`), p };
}

(async () => {
  const br = await chromium.launch();
  try {
    const cc = await br.newContext(TEL); await medios(cc); const c = await cc.newPage(), telC = telLibre(); await entrar(c, telC);
    CLI = sql(`select id from users where phone = '+1${telC}'`); if (!CLI) CLI = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${telC}', now(), 'Ana', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
    sql(`update users set first_name = 'Ana', last_name = 'Prueba', home_city_id = coalesce(home_city_id, 'hzl') where id = '${CLI}'`);
    const QUE = idDe('citaAccion', 'cita/[num]/acciones'), PASO = idDe('citaResponder', 'acciones-citas');
    H = await publicar(br); await H.p.goto(B + `/panel/${H.id}/hoy`); const h = H.id; require('../lib/negocio-nuevo.cjs').abiertoTodoElDia(h); // la hora del día no decide esta prueba
    const zp = await (await br.newContext(TEL)).newPage(); await entrar(zp, '5705550166'); await zp.goto(B + `/panel/${BAR}/hoy`);
    const yo = (num, que, x) => accion(c, QUE, [num, que, x ?? null, 999999]), neg = (num, p) => accion(H.p, PASO, [h, num, p, null, null]), bar = (num, p) => accion(zp, PASO, [BAR, num, p, null, null]);
    const bien = (r, m) => { if (r?.ok !== true) throw new Error(`${m}: ${JSON.stringify(r)}`); };
    await c.goto(B + `/cita/${cita(h, 'hogar', 2000, { win: true })}`); await c.getByText('Visita confirmada').first().waitFor({ timeout: 20000 });
    let r, rs;

    console.log('1 · Aceptar la hora del negocio');
    const viejo = { rec24: '2026-01-01', rec2: '2026-01-01', late: 10, espera: '2026-01-01' };
    const m1 = cita(h, 'hogar', 60, { status: 'change_proposed', win: true, dep: 2000, pago: 'held', det: viejo, tarde: true }); propone(m1, 300);
    rs = await Promise.all([yo(m1, 'aceptar'), yo(m1, 'aceptar')]);
    ok(rs.filter((x) => x?.ok).length === 1 && eventos(m1, 'alt_accepted') === 1 && est(m1) === 'confirmed||' && pago(m1) === 'captured|0', 'dos a la vez: se acepta una, y el depósito se cobra una vez');
    ok(op(m1, `scheduled_at = date_trunc('hour', scheduled_at) and scheduled_at > now() + interval '3 hours' and (details->>'win')::int = ${M0('scheduled_at')} + 120`) === 't', 'la hora nueva mueve la franja');
    ok(op(m1, `details ?| array['rec24', 'rec2', 'late', 'espera'] or late_notice_at is not null`) === 'f', 'y olvida los recordatorios, el «voy tarde» y el aviso de espera de la hora de antes');
    sql(`update operations set confirmed_at = now() - interval '20 minutes' where number = '${m1}'`); // el recordatorio sale otra vez: se mira al final
    const m2 = cita(h, 'hogar', 60, { status: 'change_proposed', win: true, dep: 2000, pago: 'held' }); propone(m2, 300); r = await yo(m2, 'aceptar');
    ok(r?.ok === false && /ya no está libre/.test(msg(r)) && est(m2) === 'change_proposed||' && pago(m2) === 'held|0', `con otra cita a esa hora no se acepta (${msg(r)})`);
    bien(await yo(m2, 'nogracias'), 'no gracias'); ok(pago(m2) === 'released|0', '«No, gracias» sigue soltando la retención');

    console.log('2 · «No llegó»');
    const n1 = cita(h, 'hogar', -150, { win: true, dep: 2000 }); r = await yo(n1, 'nollego');
    ok(r?.ok === false && /Todavía no\. Podrás marcarlo desde las/.test(msg(r)) && est(n1) === 'confirmed||', `30 min después de la franja todavía no (${msg(r)})`);
    r = await accion(H.p, QUE, [n1, 'nollego']); ok(r?.ok === false && est(n1) === 'confirmed||', 'solo quien pidió la cita');
    await c.goto(B + `/cita/${n1}`); let html = await c.content(); ok(/noLlego\\?":\{\\?"puede\\?":false,\\?"desde/.test(html) && /cancelar\\?":\{\\?"puede\\?":true,\\?"razon\\?":\\?"tarde\\?",\\?"vuelve\\?":0,\\?"queda\\?":2000/.test(html), 'la pantalla ya sabe: cancelar ahora deja los $20, y desde qué hora puede marcarlo');
    sql(`update operations set scheduled_at = scheduled_at - interval '31 minutes', details = details || jsonb_build_object('win', (details->>'win')::int - 31) where number = '${n1}'`);
    await c.goto(B + `/cita/${n1}`); html = await c.content(); ok(/noLlego\\?":\{\\?"puede\\?":true/.test(html) && /razon\\?":\\?"no_llego\\?",\\?"vuelve\\?":2000,\\?"queda\\?":0/.test(html), 'pasada 1 h de la franja: puede, y vuelven los $20');
    rs = await Promise.all([yo(n1, 'nollego'), yo(n1, 'cancelar'), yo(n1, 'nollego')]);
    ok(rs.filter((x) => x?.ok).length === 1 && est(n1) === 'cancelled||no_llego' && op(n1, `details->>'perdio'`) === 'false', 'tres a la vez: una; cancelada porque no llegó');
    ok(pago(n1) === 'refunded|2000' && devs(n1) === '1|2000' && avisos(n1, 'biz_cita_nollego') === 1 && avisos(n1, 'biz_cita_cx') === 0, 'los $20 vuelven una vez, y al negocio le llega su aviso');
    await c.goto(B + `/cita/${n1}`); ok(/no llegó en tu franja/.test(await texto(c)) && !/Cancelaste a tiempo/.test(await texto(c)), 'la cita lo dice');
    for (const p of ['llegue', 'camino', 'nadie']) {
      const k = cita(h, 'hogar', -200, { win: true, dep: 1500 }); rs = await Promise.all([yo(k, 'nollego'), neg(k, p)]);
      const gano = est(k), dev = devs(k);
      // 24 dic · Desde que el cliente puede marcar «No llegó», el negocio ya no marca que va, que llegó ni que no había nadie: gana siempre el cliente.
      ok(gano === 'cancelled||no_llego' && rs[0]?.ok && rs[1]?.ok === false && dev === '1|1500', `a la vez que «${p}»: vale lo del cliente (${gano}) y vuelve su dinero (${dev})`);
    }
    const n3 = cita(h, 'hogar', -200, { win: true, dep: 1200 }); bien(await yo(n3, 'cancelar'), 'cancelar'); ok(est(n3) === 'cancelled||no_llego' && pago(n3) === 'refunded|1200', 'pasado ese momento, «Cancelar» da lo mismo');
    const n4 = cita(h, 'hogar', -200, { win: true, dep: 1200, paso: 'road' }); bien(await yo(n4, 'nollego'), 'en camino'); ok(pago(n4) === 'refunded|1200', 'también si dijo «voy en camino» y no llegó');
    const n5 = cita(h, 'hogar', -200, { win: true, dep: 1200, pago: 'held' }); bien(await yo(n5, 'nollego'), 'retenido'); ok(pago(n5) === 'released|0' && devs(n5) === '0|0', 'lo retenido se suelta');
    const n6 = cita(h, 'hogar', -200, { win: true, dep: 1200, pago: 'held', sim: 'succeeded' }); bien(await yo(n6, 'nollego'), 'retenido ya cobrado'); ok(pago(n6) === 'refunded|1200' && devs(n6) === '1|1200', 'lo que decía «retenido» y ya estaba cobrado también vuelve');
    const n7 = cita(h, 'auto', -200, { dom: true, dep: 1200 }), n8 = cita(h, 'auto', -300, { dep: 1200 }), n9 = cita(BAR, '', -300, { dep: 1200 });
    bien(await yo(n7, 'nollego'), 'auto a domicilio'); ok(pago(n7) === 'refunded|1200', 'Auto a domicilio, sin franja guardada: cuentan las 2 horas que se le dijeron');
    for (const x of [n8, n9]) { r = await yo(x, 'nollego'); if (r?.ok !== false || est(x) !== 'confirmed||') throw new Error('ASSERT no aplica: ' + JSON.stringify(r)); }
    ok(devs(n8) === '0|0' && devs(n9) === '0|0', 'en el taller y en Belleza no aplica');
    const n10 = cita(h, 'hogar', -200, { win: true, dep: 1200, paso: 'in' }); r = await yo(n10, 'nollego'); ok(r?.ok === false && est(n10) === 'confirmed|in|', 'si ya marcó que llegó, no');

    console.log('3 · Cancelar con el negocio en camino');
    const k1 = cita(h, 'hogar', 1500, { win: true, dep: 2000, paso: 'road' }); await c.goto(B + `/cita/${k1}`); ok(/razon\\?":\\?"camino\\?",\\?"vuelve\\?":0,\\?"queda\\?":2000/.test(await c.content()), 'la pantalla lo sabe antes de tocar');
    bien(await yo(k1, 'cancelar'), 'cancelar en camino'); ok(est(k1) === 'cancelled|road|tarde' && op(k1, `details->>'perdio'`) === 'true' && pago(k1) === 'captured|0' && devs(k1) === '0|0', 'cuenta como tarde aunque falte un día: el depósito se queda');
    // H-3 · Venció la licencia del negocio para ese servicio (la marca de lib/cita-licencia.ts): cancelar no cuesta, aunque sea tarde o vayan en camino, y vuelve todo.
    { const lv = { lic_vencida: '2026-12-24T00:00:00Z' }, l1 = cita(h, 'hogar', 60, { win: true, dep: 2000, det: lv }), l2 = cita(h, 'hogar', 60, { win: true, dep: 2000, det: lv, paso: 'road' }), l3 = cita(h, 'hogar', 60, { win: true, dep: 2000, det: lv, pago: 'held' }), l4 = cita(h, 'hogar', 60, { win: true, dep: 2000, det: lv, paso: 'in' }), l5 = cita(h, 'hogar', 60, { win: true, dep: 2000 });
      const rs1 = await Promise.all([yo(l1, 'cancelar'), yo(l1, 'cancelar')]); ok(rs1.filter((x) => x?.ok).length === 1 && est(l1) === 'cancelled||lic_vencida' && op(l1, `details->>'perdio'`) === 'false' && pago(l1) === 'refunded|2000' && devs(l1) === '1|2000', 'licencia vencida: cancelar tarde devuelve los $20, y dos toques a la vez los devuelven una vez');
      bien(await yo(l2, 'cancelar'), 'licencia vencida, en camino'); ok(est(l2) === 'cancelled|road|lic_vencida' && pago(l2) === 'refunded|2000', 'también si ya iban en camino');
      bien(await yo(l3, 'cancelar'), 'licencia vencida, retenido'); ok(pago(l3) === 'released|0' && devs(l3) === '0|0', 'lo retenido se suelta');
      const rl = await yo(l4, 'cancelar'); ok(rl?.ok === false && est(l4) === 'confirmed|in|', 'con el trabajo empezado no se cancela por aquí');
      bien(await yo(l5, 'cancelar'), 'control'); ok(est(l5) === 'cancelled||tarde' && pago(l5) === 'captured|0', 'control: sin la marca, cancelar tarde deja el depósito'); }
    for (const paso of ['in', 'work', 'ready']) { const x = cita(h, 'hogar', -30, { win: true, paso }); r = await yo(x, 'cancelar'); if (r?.ok !== false || est(x) !== `confirmed|${paso}|`) throw new Error('ASSERT ' + paso); }
    ok(true, 'llegó, trabajando o listo: ya no se cancela');

    console.log('4 · Tolerancia y «Llegué» temprano');
    const tol = Number(sql(`select coalesce((select tolerance_min from booking_policies where business_id = '${BAR}'), 15)`));
    const t1 = cita(BAR, '', -(tol - 5), { dep: 1000 }); r = await bar(t1, 'nollego'); ok(r?.ok === false && /Espera hasta las/.test(msg(r)) && est(t1) === 'confirmed||', `antes de la tolerancia no (${msg(r)})`);
    const t2 = cita(BAR, '', -(tol + 5), { dep: 1000, det: { late: 15 } }); r = await bar(t2, 'nollego'); ok(r?.ok === false && est(t2) === 'confirmed||', 'si avisó que va 15 min tarde, se suman');
    const t3 = cita(BAR, '', -(tol + 16), { dep: 1000, det: { late: 15 } }); bien(await bar(t3, 'nollego'), 'no llegó'); ok(op(t3, 'status_detail') === 'noshow' && pago(t3) === 'captured|0', 'pasada la tolerancia, sí');
    { const v1 = cita(BAR, '', 30, {}); bien(await yo(v1, 'tarde', 10), 'voy tarde'); const van = () => [avisos(v1, 'biz_cita_tarde'), eventos(v1, 'late'), op(v1, `details->>'late'`)].join();
      ok(van() === '1,1,10', 'avisa que va 10 min tarde: un aviso al negocio'); await Promise.all([yo(v1, 'tarde', 10), yo(v1, 'tarde', 5)]); ok(van() === '1,1,10', 'repetirlo (o decir menos) no avisa otra vez'); }
    const t4 = cita(h, 'hogar', 70, { win: true }), t5 = cita(h, 'hogar', 55, { win: true }); r = await neg(t4, 'llegue'); ok(r?.ok === false && /1 hora antes/.test(msg(r)) && est(t4) === 'confirmed||', `«Llegué» 70 min antes no (${msg(r)})`);
    bien(await neg(t5, 'llegue'), 'llegué'); ok(est(t5) === 'confirmed|in|', '55 min antes, sí');

    console.log('5 · El aviso de espera');
    const e1 = cita(h, 'hogar', -140, { win: true }), e2 = cita(h, 'hogar', -130, { win: true }), e3 = cita(h, 'hogar', -140, { win: true, paso: 'road' });
    for (const x of [e1, e1, e2, e3]) await c.goto(B + `/cita/${x}`);
    ok(avisos(e1, 'biz_cita_espera') === 1 && avisos(e2, 'biz_cita_espera') === 0 && avisos(e3, 'biz_cita_espera') === 0, '15 min después de la franja y sin marcar nada: una vez; antes o en camino, no');

    console.log('6 · Las que nadie marcó');
    const D3 = -3 * 1440, s1 = cita(h, 'hogar', D3, { win: true, dep: 2000 }), s2 = cita(h, 'hogar', D3, { win: true, dep: 2000, pago: 'held', paso: 'road' }), s3 = cita(BAR, '', D3, { dep: 1000, total: 4000, paso: 'live' });
    const s4 = cita(h, 'hogar', D3, { win: true, dep: 2000, paso: 'work' }), s5 = cita(h, 'hogar', -(48 * 60 + 100), { win: true }), s6 = cita(h, 'hogar', D3, { win: true });
    // KC (24 dic) · Ya preguntadas dos veces y con su plazo cumplido (el camino entero: cita-silencio.cjs). s5 no: todavía le falta.
    for (const x of [s1, s2, s6]) sql(`update operations set details = details || jsonb_build_object('sm', jsonb_build_object('p1', now() - interval '2 days', 'p2', now() - interval '1 day', 'hasta', now() - interval '1 minute', 'v', 1)) where number = '${x}'`);
    for (const x of [s1, s2, s3, s4, s5]) await c.goto(B + `/cita/${x}`);
    ok(est(s1) === 'expired|sinmarcar|' && pago(s1) === 'refunded|2000' && devs(s1) === '1|2000' && op(s1, 'total_cents') === '8900', 'sin marcar: se cierra; el depósito cobrado vuelve una vez y no se cobra nada nuevo');
    ok(est(s2) === 'expired|sinmarcar|' && pago(s2) === 'released|0', 'en camino y con el depósito solo retenido: se suelta');
    ok(op(s3, `status || '|' || status_detail || '|' || total_cents || '|' || (local_paid is null)`) === 'done|done|4000|true' && pago(s3) === 'captured|0', 'Belleza en atención: se cierra con su total, sin decir cómo pagó');
    ok(est(s4) === 'confirmed|work|' && est(s5) === 'confirmed||', 'con el trabajo empezado no se toca; ni antes de 48 h de terminar la franja');
    ok(avisos(s1, 'cita_sinmarcar') === 1 && avisos(s1, 'biz_cita_sinmarcar') === 1 && avisos(s1, 'cita_exp') === 0, 'aviso a los dos, y no «sin respuesta»');
    await c.goto(B + `/cita/${s1}`); let t = await texto(c); ok(/quedó sin marcar/.test(t) && !/no contestó/.test(t), 'la cita no dice que no contestaron');
    await c.goto(B + '/cuenta/citas?f=past'); await c.getByText(/SIN MARCAR/i).first().waitFor({ timeout: 20000 }); t = await texto(c); ok(/SIN MARCAR/i.test(t) && !/No respondieron a tiempo/.test(t), 'Mis citas, tampoco');
    await c.goto(B + `/cita/${n1}`); rs = await Promise.all([yo(s6, 'cancelar'), yo(s6, 'nollego')]); ok(rs.every((x) => x?.ok === false) && est(s6) === 'expired|sinmarcar|' && eventos(s6, 'expired') === 1, 'dos a la vez sobre una sin marcar: se cierra una vez');

    console.log('7 · El depósito que no se había cobrado');
    const f1 = cita(h, 'hogar', -60, { win: true, dep: 2000, pago: 'held', paso: 'ready' }); bien(await neg(f1, 'entregado'), 'entregado');
    ok(pago(f1) === 'captured|0' && op(f1, 'status') === 'done' && sql(`select cita_en_persona(id) from operations where number = '${f1}'`) === '6900', 'se cobra antes de cerrar y se descuenta: faltan $69');
    const f2 = cita(h, 'hogar', -60, { win: true, dep: 2000, pago: 'held', paso: 'ready', card: 'pm_sim_visa_0404' }); rs = [await neg(f2, 'entregado'), await yo(f2, 'recibi')];
    ok(rs.every((x) => x?.ok === false && /todavía se está cobrando/.test(msg(x))) && est(f2) === 'confirmed|ready|', 'si el banco no contesta, espera: no se cierra sin contarlo');
    const f3 = cita(h, 'hogar', -60, { win: true, dep: 2000, pago: 'held', paso: 'ready', sim: 'canceled' }); bien(await neg(f3, 'entregado'), 'ya no se deja cobrar'); ok(op(f3, 'status') === 'done' && /^(held|released)/.test(pago(f3)), 'uno que ya no se deja cobrar no detiene el cierre');

    console.log('8 · La visita de un plan');
    const it = sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, svc_attrs) values ('${h}', 'svc', '{"es":"Plan TS","en":"Plan TS"}', 14900, 'plan', 60, true, '{}'::jsonb) returning id`).split('\n')[0];
    PLAN = 'PL-9' + String(Math.floor(Math.random() * 900000) + 100000);
    const pid = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) select '${PLAN}', 'plan', b.city_id, b.id, '${CLI}', 'confirmed', '${JSON.stringify({ svc: { es: 'Plan TS', en: 'Plan TS' }, svcId: it, casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' } })}'::jsonb, 14900, 14900, 'app', gen_random_uuid(), true from businesses b where b.id = '${h}' returning id`).split('\n')[0];
    const v1 = cita(h, 'hogar', -200, { win: true, total: 0, det: { k: 'plan', plan: PLAN } }), dia = op(v1, `(scheduled_at at time zone '${TZ}')::date`);
    sql(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method)
         select ${pid}, '${h}', '${CLI}', b.city_id, ${it}, 14900, extract(dow from '${dia}'::date), 1, 600, 1, '${dia}', '${dia}', '${dia}'::date + 20, 'pm_sim_visa_4242' from businesses b where b.id = '${h}'`);
    bien(await yo(v1, 'nollego'), 'visita del plan'); const v2 = op(v1, `details->>'repuesta'`);
    ok(/^C-\d+$/.test(v2) && op(v2, `status || '|' || total_cents || '|' || (details->>'repone') || '|' || ((scheduled_at at time zone '${TZ}')::date - '${dia}'::date)`) === `confirmed|0|${v1}|7`, `se repone una semana después (${v2}), sin costo`);
    await c.goto(B + `/plan/${PLAN}`); await c.waitForTimeout(500);
    ok(sql(`select count(*) from operations where kind = 'appointment' and details->>'plan' = '${PLAN}' and (scheduled_at at time zone '${TZ}')::date = '${dia}'`) === '1' && op(v2, 'status') === 'confirmed', 'mirar el plan no vuelve a crear la de ese día');
    ok(sql(`select count(*) from payments where operation_id = ${pid}`) === '0', 'ni cobra otra vez');

    console.log('9 · El recordatorio de la hora nueva');
    // ESPERA-FIJA: los recordatorios corren a lo sumo una vez por minuto por proceso.
    // BEL-1 · de aquí a 3 h: «hoy» o «mañana» es el día de su ciudad. 25 dic · Si a las 3 h la hora de trabajo cruza la medianoche (de 8 a 9 PM), a las 4: ningún horario del negocio cubre dos días y no se recuerda.
    const h3 = cita(h, 'hogar', Number(sql(`select ${M0("now() + interval '180 minutes'")}`)) + 60 > 1440 ? 240 : 180);
    const barre = () => fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } }).then((x) => x.status);
    let sale = false; for (let i = 0; i < 16 && !sale; i++) { await barre(); sale = [m1, h3].every((n) => op(n, `details ? 'rec24'`) === 't'); if (!sale) await c.waitForTimeout(4500); }
    ok(sale && avisos(m1, 'cita_rec') === 1, 'el recordatorio sale otra vez, para la hora nueva');
    const dice = (num) => sql(`select n.body like '%es ' || case when (o.scheduled_at at time zone '${TZ}')::date = (now() at time zone '${TZ}')::date then 'hoy' else 'mañana' end || ' a las%' from notifications n join operations o on o.number = n.ref_id where n.tpl = 'cita_rec' and o.number = '${num}'`);
    ok(dice(h3) === 't' && dice(m1) === 't', 'dice «hoy» si es hoy y «mañana» si es mañana, en el día de su ciudad');
  } finally {
    if (PLAN) sql(`update plan_subscriptions set status = 'cancelled', cancelled_at = now() where operation_id = (select id from operations where number = '${PLAN}')`);
    if (PLAN) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where details->>'plan' = '${PLAN}' or number = '${PLAN}'`);
    if (citas.length) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${citas.map((x) => `'${x}'`).join(',')}) and status in ('pending', 'change_proposed', 'confirmed')`);
    if (H) sql(`update businesses set status = 'closed' where id = '${H.id}'`);
    await br.close();
  }
  console.log('cita-salidas ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
