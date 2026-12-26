// 24 dic (AUT-3, 11, 33, 34, 35, 71 y 79) · La cita del cliente en Auto y Hogar, con la pantalla YA abierta: el estimado que llega o cambia se ve como recién abierto, rechazarlo todo
// se pregunta antes, «Tu dinero» dice lo que hay en la base (pagado, retenido en cada tarjeta, lo que vuelve) y una visita sin nadie queda cerrada, sin nada por pagar ni reseña.
// Uso: node pruebas/e2e/tu-dinero-cita.cjs · Capturas en CAP_DIR.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs');
const { chromium } = require('playwright');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const { tarjeta } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
let checks = 0, fallas = 0;
const ok = (c, m) => { checks++; if (!c) fallas++; console.log(`  ${c ? '✓' : '✗'} ${m}`); return !!c; };
const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? m : `${m} → ${JSON.stringify(a)} y se esperaba ${JSON.stringify(b)}`);
(async () => {
  const P = panelAcciones(), { db, q1 } = P, E = P.accion('app/panel/acciones-estimado'), C = P.accion('app/(app)/cita/[num]/acciones');
  const citas = [], negocios = []; let br = null;
  const cita = async (n, cli, rubro, o = {}) => {
    const sub = o.sub ?? 8900;
    const x = await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2, $3, 'confirmed', $4, now() - interval '1 hour', 60, $5::jsonb, $6, $6, $7, 'local', now() - interval '2 hours', now() - interval '2 hours', gen_random_uuid(), true) returning id::text, number as num`,
      [n.id, cli, n.miembro, o.paso === undefined ? 'in' : o.paso, JSON.stringify({ rubro, k: rubro === 'auto' ? 'diag' : 'visita', svc: { es: 'Servicio TD', en: 'Service TD' }, ...(rubro === 'auto' ? { veh: { t: '2016 honda CR-V', size: 's' }, w: 'deja' } : { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 1200 }) }), sub, o.dep ?? 0]);
    citas.push(x.id); x.rubro = rubro;
    if (o.dep) await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      values ($1::bigint, $2, $3, 'hzl', 'deposit', 'card', 'pi_sim_td_' || $1, $4, $4, 0, 'captured', 'visa', '4242', now(), now(), true) returning id`, [x.id, cli, n.id, o.dep]);
    return x;
  };
  /* El estimado, con las tablas que escribe mandarEstimado: `v` la versión, L = [centavos, urgencia]. */
  const manda = async (x, v, L) => {
    await db.query(`update estimates set status = 'superseded' where operation_id = $1::bigint and status = 'sent'`, [x.id]);
    const e = (await q1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents) values ($1::bigint, 'hzl', $2, 'sent', 9000, 0, 0, $3, $3) returning id::text`, [x.id, v, (await q1(`select subtotal_cents as s from operations where id = $1::bigint`, [x.id])).s])).id;
    x.L = []; for (const [i, [cents, urg]] of L.entries()) x.L.push(await linea(x, e, `Arreglo ${v}.${i + 1}`, cents, urg, false));
    await db.query(`update operations set status_detail = 'est' where id = $1::bigint`, [x.id]);
    await db.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'estimate_sent', 'business', '{"es":"Mandaste el estimado","en":"You sent the estimate"}')`, [x.id]);
  };
  const linea = async (x, e, t, cents, urg, extra) => (await q1(`insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts, parts_cents, labor_hours, is_extra) values ($1::bigint, $2::bigint, 1, $3, $4::jsonb, '{"es":"Lo pide la revisión","en":"Found in the check"}', '[]', $5, 0, $6) returning id::text`, [e, x.id, urg, JSON.stringify({ es: t, en: t.replace('Arreglo', 'Repair') }), cents, extra])).id;
  try {
    const cli = await P.persona('Ana'), beth = await P.persona('Beth'); await db.query(`update users set lang = 'en' where id = $1`, [beth]);
    const N = {}; for (const [r, cat] of [['auto', 'NEG-AUTO'], ['hogar', 'NEG-HOGAR']]) { const u = await P.persona('Dueña'); N[r] = { ...(await P.negocio(cat, u, 'Oficio TD')), u }; negocios.push(N[r].id); }
    await db.query(`update businesses set modules_on = array['citas', 'svc'] where id = any($1::text[])`, [negocios]);
    for (const id of negocios) { await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, '[]'::jsonb, '7788', true)`, [id]);
      await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [id]); }
    const PM = {}; for (const u of [cli, beth]) { const t = (await q1(`select phone as t from users where id = $1`, [u])).t.replace('+1', ''); const b = tarjeta(t, '5555'); PM[u] = { b, a: tarjeta(t, '4242') }; }
    br = await chromium.launch(); const err = [];
    const nav = async (uid, lang, pc) => { const t = await P.sesion(uid), cx = await br.newContext(pc ? { viewport: { width: 1280, height: 900 } } : { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await cx.addCookies([{ name: 'tl_s', value: t, url: B }, { name: 'tl_lang', value: lang, url: B }]); const p = await cx.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const visto = (l) => l.filter({ visible: true }).first(), texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
    const caja = async (p) => (await visto(p.locator('[data-screen-label="Cita auto · dinero"]')).innerText()).replace(/\s+/g, ' ');
    const abre = async (p, x) => { await p.goto(B + `/cita/${x.num}`); await visto(p.getByText(`#${x.num}`)).waitFor({ timeout: 20000 }); };
    const hasta = async (f, seg = 40) => { for (let i = 0; i < seg * 4; i++) { if (await f().catch(() => false)) return true; await new Promise((s) => setTimeout(s, 250)); } return false; };
    const pagos = (x) => db.query(`select kind, status, held_cents as h, card_last4 as l from payments where operation_id = $1::bigint order by id`, [x.id]).then((r) => r.rows);
    const paso = async (x) => (await q1(`select status || '|' || coalesce(status_detail, '') as d from operations where id = $1::bigint`, [x.id])).d;
    const foto = async (p, l, n) => { await visto(l).evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: OUT + `tu-dinero-${n}.png` }); };

    for (const [rubro, uid, lang, pc] of [['auto', cli, 'es', false], ['hogar', beth, 'en', true]]) {
      const n = N[rubro], es = lang === 'es', p = await nav(uid, lang, pc), T = (a, b) => (es ? a : b);
      console.log(`${rubro} · ${lang} · 1 · El estimado llega con la cita abierta (abierta antes de que recibieran el carro o llegaran)`);
      const x = await cita(n, uid, rubro, { dep: 5000, paso: null }); await abre(p, x); await manda(x, 1, [[20000, 'now'], [7000, 'soon']]);
      ok(await hasta(async () => await visto(p.getByRole('button', { name: T(/^Aprobar 1 /, /^Approve 1 /) })).count() === 1), 'sin recargar: lo necesario marcado y el botón «Aprobar 1»');
      let t = await texto(p); ok(!(es ? /Vuelve a tu tarjeta|No se ha cobrado ni retenido/ : /Goes back to your card|Nothing has been charged or held/).test(t), 'con $50 pagados, nada dice que vuelven ni que no se cobró nada');
      let k = await caja(p); ok((es ? /PAGADO HASTA AHORA \$50/ : /PAID SO FAR \$50/).test(k) && (es ? /Tu depósito de \$50 ya está pagado: se descuenta de lo que apruebes\./ : /Your \$50 deposit is already paid: it comes off what you approve\./).test(k), '«Tu dinero»: $50 pagados, que se descuentan');
      ok((es ? /TOTAL Por aprobar/ : /TOTAL To approve/).test(t) && !(es ? /Estimado aprobado|Precio aprobado/ : /Estimate approved|Price approved/).test(t), 'el total, «Por aprobar», y nada dice «aprobado» todavía');
      await foto(p, p.locator('[data-screen-label="Cita auto · dinero"]'), `${rubro}-por-contestar`);

      console.log(`${rubro} · ${lang} · 2 · Llega otra versión`);
      await manda(x, 2, [[15000, 'now'], [9000, 'now']]);
      ok(await hasta(async () => await visto(p.getByRole('button', { name: T(/^Aprobar 2 /, /^Approve 2 /) })).count() === 1), 'la versión 2 queda marcada entera');
      ok(await visto(p.locator('[data-pieza="otra-version"]')).count() === 1, 'y se le dice que cambió');

      console.log(`${rubro} · ${lang} · 3 · Rechazarlo todo se pregunta`);
      for (const z of await p.getByRole('checkbox').all()) if (await z.isVisible()) await z.click();
      const nada = p.getByRole('button', { name: T(/^Pagar solo /, /^Pay just /) }); await visto(nada).click();
      const preg = visto(p.locator('[data-pieza="no-hacer-nada"]')); await preg.waitFor({ timeout: 8000 }); t = (await preg.innerText()).replace(/\s+/g, ' ');
      ok(await paso(x) === 'confirmed|est' && (es ? /Se retienen \$39 por el diagnóstico y se cobran al cerrar\. Después no se puede cambiar\./ : /\$39 is held for the visit and charged at closing\. This cannot be changed later\./).test(t), 'un toque no guarda nada: pregunta, y dice los $39 que faltan de los $89');
      await foto(p, p.locator('[data-pieza="no-hacer-nada"]'), `${rubro}-pregunta`);
      await visto(p.getByRole('button', { name: T(/^Volver al /, /^Back to the /) })).click(); await visto(p.getByRole('checkbox')).click();
      await visto(p.getByRole('button', { name: T(/^Aprobar 1 /, /^Approve 1 /) })).click();
      ok(await hasta(async () => await paso(x) === 'confirmed|work'), 'vuelve, marca una y aprueba la versión 2');
      igual((await pagos(x)).map((z) => [z.kind, z.status, z.h]), [['deposit', 'captured', 5000], ['estimate', 'held', 10000]], 'en la base: $50 cobrados y $100 retenidos, los $150 aprobados');
      ok(await hasta(async () => (es ? /RETENIDO AHORA \$100/ : /HELD NOW \$100/).test(await caja(p))), '«Tu dinero» dice los $100 retenidos');

      console.log(`${rubro} · ${lang} · 4 · «Algo más» con otra tarjeta`);
      const ex = await linea(x, (await q1(`select id::text from estimates where operation_id = $1::bigint and version = 2`, [x.id])).id, 'Arreglo 9', 6000, 'now', true); await db.query(`update operations set status_detail = 'xtra' where id = $1::bigint`, [x.id]);
      await P.sesion(uid); const r = await C.extraDecidir(x.num, true, PM[uid].b, { linea: ex }); ok(r.ok, `aprueba «algo más» con la otra ${r.ok ? '' : JSON.stringify(r)}`);
      const H = (await pagos(x)).filter((z) => z.status === 'held'); igual(H.map((z) => [z.h, z.l]), [[10000, '4242'], [6000, '5555']], 'en la base, dos tarjetas');
      ok(await hasta(async () => (es ? /Retenido: \$100 en tu [^.]*4242 y \$60 en tu [^.]*5555/ : /Held: \$100 on your [^.]*4242 and \$60 on your [^.]*5555/).test(await caja(p))), '«Tu dinero» dice cuánto hay en cada una');
      await foto(p, p.locator('[data-screen-label="Cita auto · dinero"]'), `${rubro}-dos-tarjetas`);

      console.log(`${rubro} · ${lang} · 5 · Aprueba menos que el depósito`);
      const y = await cita(n, uid, rubro, { dep: 12000, sub: 0 }); await manda(y, 1, [[4000, 'now']]); await P.sesion(uid); const ry = await C.estimadoDecidir(y.num, y.L, null, true, { v: 1, retiene: 0 }); ok(ry.ok, `aprueba $40 ${ry.ok ? '' : JSON.stringify(ry)}`);
      await abre(p, y); k = await caja(p); ok((es ? /Vuelve a tu tarjeta \$80/ : /Goes back to your card \$80/).test(k) && (es ? /Tu depósito de \$120 ya está pagado y lo cubre todo\. Lo que sobra vuelve a tu tarjeta al cerrar\./ : /Your \$120 deposit is already paid and covers everything\. What is left over goes back to your card at closing\./).test(k), `ahí sí: vuelven $80 al cerrar`) || console.log(k);

      console.log(`${rubro} · ${lang} · 6 · No había nadie, y cancelada`);
      const z = await cita(n, uid, rubro, { dep: 5000, sub: 14500, paso: null });
      await db.query(`update operations set status = 'done', status_detail = 'noshow', done_at = now(), details = details || '{"dom": true}'::jsonb where id = $1::bigint`, [z.id]); await abre(p, z); t = await texto(p);
      ok(!(es ? /al terminar la visita|se descuenta del total|¿Cómo te quedó\?|TOTAL \$145/ : /when the visit is done|taken off the total|How did it turn out\?|TOTAL \$145/).test(t), 'ni pago futuro, ni total, ni reseña');
      const w = await cita(n, uid, rubro, { paso: null }); await db.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancel_reason = 'a_tiempo', cancelled_at = now() where id = $1::bigint`, [w.id]); await abre(p, w);
      const hm = (await q1(`select to_char(o.cancelled_at at time zone c.timezone, 'FMHH12:MI') as c, to_char(o.answered_at at time zone c.timezone, 'FMHH12:MI') as a from operations o join cities c on c.id = o.city_id where o.id = $1::bigint`, [w.id])); t = await texto(p);
      ok(new RegExp(`${T('Confirmada', 'Confirmed')}[^#]{0,60}${hm.a}[^#]{0,40}${T('Cancelada', 'Cancelled')} ${hm.c}`).test(t), `«Confirmada» a las ${hm.a} y «Cancelada» a las ${hm.c}`) || console.log(t.slice(0, 1500));
      await p.context().close();
    }
    // 25 dic (Autos) · Antes del estimado, la cita de un taller que cobra con tarjeta dice que el resto se retiene al responderlo; sin tarjeta, o con precio cerrado, se paga en el local.
    console.log('auto · 7 · Antes del estimado: cómo se paga, para el cliente y en el panel');
    const T7 = N.auto, cargos = (on) => db.query(`update stripe_accounts set charges_enabled = $2 where business_id = $1`, [T7.id, on]);
    const TJ = { es: /Al responder el estimado/i, en: /When you answer the estimate/i }, RET = { es: /se retiene en tu tarjeta y se cobra al terminar\. Si no llegas a responder uno, lo pagas en el local\./, en: /held on your card and charged when they finish\. If you do not get to answer one, you pay at the shop\./ };
    const PN = { es: /Al responder tu estimado, el resto se retiene en su tarjeta y se cobra al entregar el carro/, en: /When they answer your estimate, the rest is held on their card and charged when you hand back the car/ }, LOC = { es: /en el local|Efectivo o tarjeta/, en: /at the shop|Cash or card/ };
    const det = async (p, x) => { await p.goto(B + `/panel/${T7.id}/hoy?det=cita:${x.num}`); await visto(p.getByText(x.num)).waitFor({ timeout: 20000 }); await hasta(async () => /Nada se hace ni se cobra|Nothing is done or charged/.test(await texto(p))); return texto(p); };
    const con = await cita(T7, cli, 'auto', { dep: 5000, paso: null }), fijo = await cita(T7, cli, 'auto', { paso: null }), desde = await cita(T7, cli, 'auto', { paso: null });
    await db.query(`update operations set details = details || '{"k":"fijo"}'::jsonb where id = $1::bigint`, [fijo.id]); await db.query(`update operations set details = details || '{"k":"desde","desde":true}'::jsonb where id = $1::bigint`, [desde.id]);
    for (const [lang, pc] of [['es', false], ['en', true]]) {
      const s = `${lang}-${pc ? 'compu' : 'tel'}`, p = await nav(cli, lang, pc), d = await nav(T7.u, lang, pc);
      await cargos(true); await abre(p, con); let t = await texto(p);
      ok(TJ[lang].test(t) && RET[lang].test(t) && !/Efectivo o tarjeta|Cash or card/.test(t), `${s}: el diagnóstico dice que se retiene al responder`); await foto(p, p.getByText(TJ[lang]), `antes-cliente-${s}`);
      await abre(p, desde); t = await texto(p); ok(TJ[lang].test(t) && RET[lang].test(t), `${s}: y uno con precio «desde»`);
      await abre(p, fijo); t = await texto(p); ok(!TJ[lang].test(t) && LOC[lang].test(t), `${s}: el de precio cerrado sigue en el local`);
      t = await det(d, con); ok(PN[lang].test(t) && !/Cobras el resto en el taller|Collect the rest at the shop/.test(t), `${s}: el panel dice lo mismo`); await foto(d, d.getByText(PN[lang]), `antes-panel-${s}`);
      await cargos(false); await abre(p, con); t = await texto(p); ok(!TJ[lang].test(t) && LOC[lang].test(t), `${s}: sin cobrar con tarjeta, en el local`);
      t = await det(d, con); ok(!PN[lang].test(t) && /Cobras el resto en el taller|Collect the rest at the shop/.test(t), `${s}: y el panel también`); await cargos(true);
      await p.context().close(); await d.context().close();
    }
    await db.query(`update operations set status_detail = 'ready' where id = $1::bigint`, [con.id]);
    { const p = await nav(cli, 'es', false); await abre(p, con); const t = await texto(p); ok(!TJ.es.test(t) && /en el local/.test(t), 'terminado sin mandar estimado: se paga en el local'); await p.context().close(); }
    // 25 dic (Hogar) · Lo mismo en Hogar, con lo que se paga en persona: la parte que no cabe en la regla del estado, un estado sin regla (nada se retiene), precio cerrado y sin tarjeta.
    console.log('hogar · 8 · Antes del precio completo: cómo se paga, para el cliente y en el panel');
    const H8 = N.hogar, cobra8 = (on) => db.query(`update stripe_accounts set charges_enabled = $2 where business_id = $1`, [H8.id, on]), usd8 = (c) => `$${(c / 100).toLocaleString('en-US')}`;
    const regla = await q1(`select r.over_cents as over from deposit_rules r join businesses b on b.category_id = r.category_id where b.id = $1 and r.scope = estado_negocio(b.id) and r.status = 'on' and r.holds_count`, [H8.id]);
    ok(!!regla, 'el estado del negocio de la prueba tiene su regla');
    const m8 = usd8(regla.over), TK = { es: /Al responder el precio completo/i, en: /When you answer the full price/i }, VIS = { es: /al terminar la visita/, en: /when the visit is done/ }, EF = { es: /Efectivo o tarjeta/, en: /Cash or card/ };
    const CL8 = { es: `Lo que falte se retiene en tu tarjeta y se cobra al terminar. Si el trabajo pasa de ${m8}, una parte la pagas en persona, por la regla de Pensilvania. Si no llegas a responder uno, lo pagas al terminar la visita.`, en: `What is left is held on your card and charged when they finish. If the job goes over ${m8}, you pay part of it in person, under the Pennsylvania rule. If you do not get to answer one, you pay when the visit is done.` };
    const PN8 = { es: 'Al responderlo, lo que falte se retiene en su tarjeta y se cobra al terminar (', en: 'When they answer it, what is left is held on their card and charged when you finish (' }, VIEJO = { es: /Cobras el resto al terminar/, en: /Collect the rest when done/ };
    const PR8 = { es: `Si el trabajo pasa de ${m8}, una parte te la paga en persona, por la regla de Pensilvania.`, en: `If the job goes over ${m8}, part of it is paid to you in person, under the Pennsylvania rule.` };
    const det8 = async (p, x) => { await p.goto(B + `/panel/${H8.id}/hoy?det=cita:${x.num}`); await visto(p.getByText(x.num)).waitFor({ timeout: 20000 }); await hasta(async () => /Precio completo antes de empezar|Full price before starting/.test(await texto(p))); return texto(p); };
    const v8 = await cita(H8, beth, 'hogar', { dep: 5000, paso: null }), sin8 = await cita(H8, beth, 'hogar', { dep: 5000, paso: null }), hora8 = await cita(H8, beth, 'hogar', { paso: null }), fijo8 = await cita(H8, beth, 'hogar', { paso: null });
    const pon8 = (x, d) => db.query(`update operations set details = details || $2::jsonb where id = $1::bigint`, [x.id, JSON.stringify(d)]);
    await pon8(sin8, { estados: { neg: 'ZZ' } }); await pon8(hora8, { k: 'hora', desde: true }); await pon8(fijo8, { k: 'fijo' });
    for (const lang of ['es', 'en']) for (const pc of [false, true]) {
      const s = `${lang}-${pc ? 'compu' : 'tel'}`, p = await nav(beth, lang, pc), d = await nav(H8.u, lang, pc); let t;
      const enPersona = (z) => !TK[lang].test(z) && VIS[lang].test(z) && EF[lang].test(z);
      await cobra8(true); await abre(p, v8); t = await texto(p);
      ok(TK[lang].test(t) && t.includes(CL8[lang]) && !EF[lang].test(t), `${s}: la visita dice que se retiene al responder, y la parte en persona de la regla`) || console.log(t.slice(0, 1800));
      await foto(p, p.getByText(TK[lang]), `hogar-antes-cliente-${s}`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${s}: no se sale de la pantalla`);
      t = await det8(d, v8); ok(t.includes(PN8[lang]) && t.includes(PR8[lang]) && !VIEJO[lang].test(t), `${s}: el panel dice lo mismo`) || console.log(t.slice(-1500));
      await foto(d, d.getByText(PR8[lang]), `hogar-antes-panel-${s}`);
      await abre(p, hora8); t = await texto(p); ok(TK[lang].test(t) && t.includes(CL8[lang]), `${s}: por hora, también`) || console.log(t.slice(0, 1800));
      await abre(p, sin8); t = await texto(p); ok(enPersona(t), `${s}: en un estado sin regla no se retiene nada: en persona, al terminar`);
      t = await det8(d, sin8); ok(!t.includes(PN8[lang]) && VIEJO[lang].test(t), `${s}: y el panel también`);
      await abre(p, fijo8); t = await texto(p); ok(enPersona(t), `${s}: con precio cerrado, en persona`);
      await cobra8(false); await abre(p, v8); t = await texto(p); ok(enPersona(t), `${s}: sin cobrar con tarjeta, en persona`);
      t = await det8(d, v8); ok(!t.includes(PN8[lang]) && VIEJO[lang].test(t), `${s}: y el panel también`); await cobra8(true);
      await p.context().close(); await d.context().close();
    }
    // 26 dic · Por confirmar y con otra hora propuesta: la misma regla que cuando ya está confirmada.
    for (const st of ['pending', 'change_proposed']) {
      for (const x of [v8, sin8]) await db.query(`update operations set status = $2 where id = $1::bigint`, [x.id, st]);
      if (st === 'change_proposed') for (const x of [v8, sin8]) await q1(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by)
        select o.id, 'time', jsonb_build_object('ymd', to_char(now() + interval '3 days', 'YYYY-MM-DD'), 'm', 600, 'member', o.member_id), $2, 'business', now() + interval '1 day' from operations o where o.id = $1::bigint returning id`, [x.id, H8.u]);
      for (const [lang, pc] of [['es', false], ['en', true]]) {
        const s = `${st} · ${lang}`, p = await nav(beth, lang, pc), enPersona = (z) => !TK[lang].test(z) && VIS[lang].test(z) && EF[lang].test(z);
        await abre(p, v8); let t = await texto(p); ok(TK[lang].test(t) && t.includes(CL8[lang]), `${s}: con regla, dice la parte en persona`) || console.log(t.slice(0, 1800));
        await abre(p, sin8); t = await texto(p); ok(enPersona(t), `${s}: en un estado sin regla, en persona`) || console.log(t.slice(0, 1800));
        await p.context().close();
      }
    }
    await db.query(`update change_proposals set status = 'declined' where operation_id = any($1::bigint[]) and status = 'open'`, [[v8.id, sin8.id]]); await db.query(`update operations set status = 'confirmed' where id = any($1::bigint[])`, [[v8.id, sin8.id]]);
    // Lo que dice es lo que pasa: en el estado sin regla, aprobar no retiene nada; con regla y por debajo de su monto, se retiene lo que falta.
    for (const [x, espera, que] of [[sin8, 0, 'sin regla, aprobar $200 no retiene nada'], [v8, 15000, 'con regla y $200 aprobados, se retienen los $150 que faltan']]) {
      await manda(x, 1, [[20000, 'now']]); await P.sesion(beth);
      const r = await C.estimadoDecidir(x.num, x.L, PM[beth].a, true, { v: 1, retiene: espera, ...(espera ? {} : { vuelve: 0, suelta: 0, persona: 15000 }) }); ok(r.ok, `aprueba ${r.ok ? '' : JSON.stringify(r)}`);
      igual((await pagos(x)).filter((z) => z.kind === 'estimate').map((z) => [z.status, z.h]), espera ? [['held', espera]] : [], que);
    }
    ok(err.length === 0, `sin errores en la pantalla ${err.join(' | ').slice(0, 300)}`);
  } catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e && e.stack ? e.stack.split('\n').slice(0, 6).join(' | ') : e}`); }
  finally {
    if (br) await br.close().catch(() => {});
    await db.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where id = any($1::bigint[]) and status = 'confirmed'`, [citas]);
    await db.query(`update businesses set status = 'closed' where id = any($1::text[])`, [negocios]); await P.cerrarSesiones();
  }
  console.log(`\n${checks} comprobaciones, ${fallas} fallas`);
  process.exit(fallas ? 1 : 0);
})();
