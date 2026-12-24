// 23 dic (Hogar H-1a, P3; decisión DS y «Pruebas de dinero» de docs/diseno/plan/hogar-1a.md) · Lo que sobra del depósito vuelve, con el servidor real (acciones del cliente y del panel, y el barrido)
// sobre dos negocios que esta prueba publica por /publica:
//   1. Auto y Hogar: nada aprobado, aprobado por menos y precio mayor que el depósito; el total no sube hasta el depósito. Dos cierres a la vez devuelven una vez.
//   2. Con la rebaja acordada en la Ayuda no se suman: se devuelve lo cobrado de más, una vez.   3. Lo devuelto antes de cerrar se descuenta; lo de después, no.
//   4. En camino y en disputa, espera; una disputa perdida la cancela.   5. La que cerró la versión anterior de la app y la que se cortó a la mitad las termina el barrido.
//   6. «Lista» y nadie la cierra: se cierra sola, con su aviso; con una Ayuda abierta, no; el carro en el taller, tampoco. «Trabajando»: se le pregunta al negocio, una vez.
//   7. Lo que no cambia: «No había nadie» y lo retenido que nunca se cobró.
// (No abre pantallas: el arnés usa el navegador para tener las sesiones; las capturas van con el mandato.)
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { telLibre, medios, sql, tarjeta } = require('../lib/negocio-nuevo.cjs');
const { hastaD1 } = require('../lib/alta-hasta-d1.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/';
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
const negocios = [];

async function publicar(br, cat, sub, nombre) {
  const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage(), tel = telLibre();
  await hastaD1(p, B, tel, cat, [sub], `${nombre} ${tel.slice(-4)}`);
  await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 });
  const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill('412 N Wyoming St');
  await p.waitForTimeout(500); await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
  await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
  await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(1200);
  await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA').first().waitFor({ timeout: 25000 });
  const [id, uid] = sql(`select b.id || '|' || u.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`).split('|');
  ok(!!id, `${cat}: publicado por la pantalla (${id})`); negocios.push(id);
  return { id, uid, p, ctx, tel };
}
const servicio = (n, k, cents) => sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, svc_attrs) values ('${n}', 'svc', '{"es":"Servicio ${k} DS","en":"Service ${k} DS"}', ${cents}, '${k}', 60, true, '{}'::jsonb) returning id`).split('\n')[0];
let CLI; const citas = [];
const cita = (n, rubro, svc, sub, o = {}) => {
  const num = 'C-' + sql(`select nextval('operations_appt_seq')`), nom = { es: 'Servicio DS', en: 'Service DS' };
  const det = { ...(rubro ? { rubro } : {}), ...(svc ? { svcId: String(svc) } : {}), ...(o.k ? { k: o.k } : {}), svc: nom, ...(rubro === 'auto' ? { veh: { t: '2016 honda CR-V', size: 's' }, w: 'deja', ...(o.dom ? { dom: true } : {}) } : rubro === 'hogar' ? { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 0 } : {}) };
  const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       select '${num}', 'appointment', b.city_id, b.id, '${CLI}', (select id from business_members where business_id = b.id and kind = 'owner' limit 1), 'confirmed', ${o.paso === null ? 'null' : `'${o.paso ?? 'in'}'`}, now() - interval '${o.hace ?? 60} minutes', 60, '${JSON.stringify(det)}'::jsonb, ${sub}, ${sub}, ${o.dep ?? 0}, '${o.dep ? 'app' : 'local'}', now(), now(), gen_random_uuid(), true from businesses b where b.id = '${n}' returning id`).split('\n')[0];
  sql(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values (${op}, ${svc || 'null'}, '${JSON.stringify(nom)}'::jsonb, 1, ${sub}, ${sub}, 0, '[]'::jsonb)`);
  if (o.dep) {
    sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('pi_sim_ds_${op}', ${o.dep}, 0, 'acct_sim_${n}', 'succeeded', ${o.dep}, 'pm_sim_visa_4242')`);
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      select id, user_id, business_id, city_id, 'deposit', 'card', 'pi_sim_ds_' || id, ${o.dep}, ${o.dep}, 0, 'captured', 'visa', '4242', now(), now(), true from operations where id = ${op}`);
    sql(`update operations set pay_status = 'captured' where id = ${op}`);
  }
  citas.push(num); return num;
};
const L = (o = {}) => ({ urg: 'soon', t: 'Trabajo DS', why: 'Lo pide la revisión.', piezas: [{ n: 'Válvula', cents: 10000 }], horas: 1, foto: null, ...o }); // $201 (impuesto $6)
const op = (num, que) => sql(`select ${que} from operations where number = '${num}'`), deOp = (num) => `(select id from operations where number = '${num}')`;
const plata = (num) => op(num, `total_cents || '|' || tax_cents`);
const linea = (num) => sql(`select l.id from estimate_lines l join estimates e on e.id = l.estimate_id where l.operation_id = ${deOp(num)} and not l.is_extra and e.status <> 'superseded' order by l.id desc limit 1`);
// Lo cobrado con tarjeta | lo devuelto, del libro; y lo que de verdad salió en la pasarela.
const libro = (num) => sql(`select coalesce(sum(amount_cents) filter (where status in ('captured', 'partially_refunded', 'refunded')), 0) || '|' || coalesce(sum(refunded_cents), 0) from payments where operation_id = ${deOp(num)}`);
const salio = (num) => sql(`select count(*) || '|' || coalesce(sum(r.amount_cents), 0) from sim_refunds r where r.payment_intent in (select stripe_payment_intent from payments where operation_id = ${deOp(num)})`);
const eventos = (num, k) => sql(`select count(*) from operation_events where kind = '${k}' and operation_id = ${deOp(num)}`);
const ay = (num, que) => sql(`select ${que} from help_requests where operation_id = ${deOp(num)}`);
const acuerdo = (num) => ay(num, `coalesce(agreed_cents::text, '-') || '|' || coalesce(agreed_state, '-') || '|' || coalesce(agreed_due_cents::text, '-')`);
const barrer = () => fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } }).then((r) => r.json());
const barrido = async (...tareas) => { let r; for (let i = 0; i < 40; i++) { r = await barrer(); if (r.corrio) break; await new Promise((s) => setTimeout(s, 500)); } const F = (r.fallas ?? []).filter((x) => tareas.includes(x.tarea)); ok(r.corrio && !F.length, `el barrido corre y no falla en ${tareas.join(' ni en ')}${F.map((x) => ' · ' + x.tarea + ': ' + x.error).join('')}`); };
const sobra = (num) => op(num, `coalesce(surplus_cents::text, '-')`), persona = (num) => sql(`select cita_en_persona(${deOp(num)})`);
const avisos = (num, tpl) => Number(sql(`select count(*) from notifications where tpl = '${tpl}' and href like '%${num}'`)), CUENTO = 'Dejaron el trabajo a la mitad y se fueron.', uuid = () => require('crypto').randomUUID();
const hace = (num, h) => sql(`set session_replication_role = replica; update operations set scheduled_at = now() - interval '${h} hours' where number = '${num}'; update operation_events set at = now() - interval '${h} hours' where operation_id = ${deOp(num)}`);

(async () => {
  const br = await chromium.launch();
  try {
    const x0 = await br.newContext(TEL); await medios(x0); const c = await x0.newPage(), tel = telLibre(); await entrar(c, tel);
    CLI = sql(`select id from users where phone = '+1${tel}'`) || sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), 'Ana', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
    const PASO = idDe('citaResponder', 'acciones-citas'), CLIENTE = idDe('citaAccion', 'cita/[num]/acciones'), MANDAR = idDe('estimadoMandar', 'acciones-estimado'), DECIDIR = idDe('estimadoDecidir', 'cita/[num]/acciones');
    const PEDIR = idDe('ayudaCitaPedir', 'ayuda/acciones'), NEG = idDe('citaAyudaResponder', 'acciones-citas');
    const H = await publicar(br, 'Hogar', 'Plomería', 'Plomeria DS'), A = await publicar(br, 'Auto', 'Mecánico general', 'Taller DS');
    for (const n of [H, A]) await n.p.goto(B + `/panel/${n.id}/hoy`);
    const bien = (r, m) => { if (r?.ok !== true) throw new Error(`${m}: ${JSON.stringify(r)}`); return r; };
    const paso = (n, num, p) => accion(n.p, PASO, [n.id, num, p, null, null]), recibi = (num) => accion(c, CLIENTE, [num, 'recibi']);
    const cerrar = async (n, num) => { if (op(num, 'status_detail') !== 'ready') bien(await paso(n, num, 'listo'), 'listo'); bien(await paso(n, num, 'entregado'), 'entregado'); };
    const aprobar = async (n, num, si, o) => { bien(await accion(n.p, MANDAR, [n.id, num, [L(o)]]), 'mandar'); bien(await accion(c, DECIDIR, [num, si ? [linea(num)] : [], null]), 'contestar'); };
    const vis = servicio(H.id, 'visita', 8900), gratis = servicio(H.id, 'pres', 0), cot = servicio(A.id, 'cotiza', 0), fijo = servicio(A.id, 'fijo', 10000);
    const chica = { piezas: [{ n: 'Tapón', cents: 3000 }], horas: 0 }; // $30 + 6 % = $31.80

    console.log('1 · Lo que sobra');
    const s1 = cita(A.id, 'auto', cot, 0, { k: 'cotiza', dep: 5000 }); await aprobar(A, s1, false); // sin nada aprobado, la cita pasa sola a «Lista»
    const dos = await Promise.all([paso(A, s1, 'entregado'), recibi(s1)]);
    ok(dos.filter((y) => y?.ok).length === 1 && plata(s1) === '0|0' && sobra(s1) === '5000' && libro(s1) === '5000|5000' && salio(s1) === '1|5000' && persona(s1) === '0', `nada aprobado: el total es $0 y vuelven los $50; dos cierres a la vez, una devolución (${plata(s1)} · ${salio(s1)})`);
    ok(op(s1, 'pay_status') === 'refunded' && avisos(s1, 'pay_refund') === 1 && eventos(s1, 'settled') === '1', 'el cliente recibe un aviso con lo que volvió, y la cita lo dice');
    const s2 = cita(H.id, 'hogar', gratis, 0, { k: 'pres', dep: 5000 }); await aprobar(H, s2, true, chica); await cerrar(H, s2);
    ok(/^3180\|/.test(plata(s2)) || /^3000\|/.test(plata(s2)), `aprobado por menos que el depósito: el total es lo aprobado (${plata(s2)})`);
    const t2 = Number(op(s2, 'total_cents')); ok(sobra(s2) === String(5000 - t2) && salio(s2) === `1|${5000 - t2}` && persona(s2) === '0', `vuelve la diferencia (${salio(s2)})`);
    await H.p.goto(B + `/panel/${H.id}/hoy?det=cita:${s2}`); const dicho = `$${((5000 - t2) / 100).toFixed(2)} devueltos`; let tx = ''; for (let i = 0; i < 40 && !tx.includes(dicho); i++) { await H.p.waitForTimeout(250); tx = (await H.p.locator('body').innerText()).replace(/\s+/g, ' '); }
    ok(tx.includes(dicho) && !/\$50 · devuelto\b/.test(tx), `el panel dice cuánto del depósito volvió, no que volvió entero (${dicho})`);
    ok(/DEPÓSITO PAGADO −\$50 VOLVIÓ A SU TARJETA/.test(tx), 'y en la cuenta, los $50 pagados y lo que volvió, como lo ve el cliente');
    const s3 = cita(H.id, 'hogar', vis, 8900, { k: 'visita', dep: 5000 }); await cerrar(H, s3);
    ok(op(s3, 'total_cents') === '8900' && sobra(s3) === '0' && salio(s3) === '0|0' && persona(s3) === '3900', '$89 con $50 de depósito: nada vuelve y faltan $39');

    console.log('2 · Con la rebaja de la Ayuda');
    const r1 = cita(H.id, 'hogar', vis, 8900, { k: 'visita', dep: 5000, paso: 'work' });
    bien(await accion(c, PEDIR, [r1, { reason: 'medias', wants: 'rev', body: CUENTO, amount: '60', fotos: [] }]), 'pedir'); bien(await accion(H.p, NEG, [H.id, r1, 'ok', 'Tienes razón, disculpa.', '60', uuid()]), 'aceptar'); await cerrar(H, r1);
    ok(op(r1, 'total_cents') === '2900' && acuerdo(r1) === '6000|applied|2100' && sobra(r1) === '0' && salio(r1) === '1|2100', `$89, $50 de depósito y $60 de rebaja: vuelven $21, una vez (${acuerdo(r1)} · ${salio(r1)})`);
    const r2 = cita(H.id, 'hogar', gratis, 0, { k: 'pres', dep: 5000, paso: 'in' }); await aprobar(H, r2, true, chica); const t0 = Number(sql(`select total from cita_total_final(${deOp(r2)})`));
    bien(await accion(c, PEDIR, [r2, { reason: 'medias', wants: 'rev', body: CUENTO, amount: '10', fotos: [] }]), 'pedir'); bien(await accion(H.p, NEG, [H.id, r2, 'ok', 'Tienes razón, disculpa.', '10', uuid()]), 'aceptar'); await cerrar(H, r2); await barrido('depositoSobra', 'ayudaRebajas');
    ok(op(r2, 'total_cents') === String(t0 - 1000) && acuerdo(r2) === '1000|applied|1000' && sobra(r2) === String(5000 - t0) && salio(r2) === `2|${6000 - t0}` && libro(r2) === `5000|${6000 - t0}`, `sobra y rebaja a la vez: cada una su parte, y entre las dos lo cobrado de más (${salio(r2)})`);
    // Revisión (23 dic): con $10 ya en camino, la rebaja solo se lleva lo que queda de más (antes salían $31 y el cliente pagaba $19 en vez de $29).
    const r3 = cita(H.id, 'hogar', vis, 8900, { k: 'visita', dep: 5000, paso: 'work' }); sql(`insert into refunds (payment_id, amount_cents, status, idem_key, initiated_by, reason, sent_at, last_sent_at, created_at) select id, 1000, 'pending', 'prueba-ds-${r3}', 'admin', 'prueba', now() + interval '1 hour', now() + interval '1 hour', now() from payments where operation_id = ${deOp(r3)}`);
    bien(await accion(c, PEDIR, [r3, { reason: 'medias', wants: 'rev', body: CUENTO, amount: '60', fotos: [] }]), 'pedir'); bien(await accion(H.p, NEG, [H.id, r3, 'ok', 'Tienes razón, disculpa.', '60', uuid()]), 'aceptar'); await cerrar(H, r3);
    ok(op(r3, 'total_cents') === '2900' && acuerdo(r3) === '6000|applied|1100' && sobra(r3) === '0', `con $10 en camino, la rebaja devuelve $11 y no $21 (${acuerdo(r3)})`); sql(`delete from refunds where idem_key = 'prueba-ds-${r3}'`);

    console.log('3 · Lo devuelto antes y después');
    const d1 = cita(H.id, 'hogar', gratis, 0, { k: 'pres', dep: 5000 }); await aprobar(H, d1, false); sql(`update payments set refunded_cents = 1000, status = 'partially_refunded' where operation_id = ${deOp(d1)}; insert into refunds (payment_id, amount_cents, status, idem_key, initiated_by, reason, done_at) select id, 1000, 'done', 'prueba-ds-' || id, 'business', 'prueba', now() from payments where operation_id = ${deOp(d1)}`); await cerrar(H, d1);
    ok(sobra(d1) === '4000' && libro(d1) === '5000|5000' && salio(d1) === '1|4000', '$10 devueltos antes de cerrar: vuelven los $40 que quedaban');

    console.log('4 · En camino y en disputa');
    const pid = (n) => sql(`select id from payments where operation_id = ${deOp(n)} and kind = 'deposit'`);
    const e1 = cita(H.id, 'hogar', gratis, 0, { k: 'pres', dep: 5000 }); await aprobar(H, e1, false); sql(`insert into refunds (payment_id, amount_cents, status, idem_key, initiated_by, reason, sent_at, last_sent_at, created_at) values (${pid(e1)}, 1000, 'pending', 'prueba-ds-${e1}', 'admin', 'prueba', now() + interval '1 hour', now() + interval '1 hour', now() + interval '1 hour')`); await cerrar(H, e1); await barrido('depositoSobra');
    ok(sobra(e1) === '4000' && salio(e1) === '0|0', 'con una devolución en camino espera, y ya la descuenta');
    sql(`delete from refunds where idem_key = 'prueba-ds-${e1}'`); await barrido('depositoSobra'); await barrido('depositoSobra'); ok(salio(e1) === '1|4000', 'cuando se resuelve, sale una vez');
    const disputa = (n) => sql(`insert into disputes (stripe_dispute_id, operation_id, payment_id, city_id, amount_cents, reason, status, simulated) select 'dp_sim_ds_' || id, id, ${pid(n)}, city_id, 5000, 'general', 'needs_response', true from operations where number = '${n}' returning id`).split('\n')[0];
    const [g, p] = await (async () => { const L2 = []; for (let i = 0; i < 2; i++) { const n = cita(H.id, 'hogar', gratis, 0, { k: 'pres', dep: 5000 }); await aprobar(H, n, false); disputa(n); await cerrar(H, n); L2.push(n); } return L2; })();
    await barrido('depositoSobra'); ok([g, p].every((n) => sobra(n) === '5000' && salio(n) === '0|0'), 'en disputa: espera');
    sql(`update disputes set status = 'won' where operation_id = ${deOp(g)}; update disputes set status = 'lost' where operation_id = ${deOp(p)}`); await barrido('depositoSobra'); await barrido('depositoSobra');
    ok(salio(g) === '1|5000' && salio(p) === '0|0', 'la gana el negocio: vuelve; la gana el cliente: el banco ya se lo devolvió, no sale otra vez');
    const pq = cita(H.id, 'hogar', gratis, 0, { k: 'pres', dep: 5000 }); await aprobar(H, pq, false); disputa(pq); sql(`update disputes set status = 'accepted', amount_cents = 1500 where operation_id = ${deOp(pq)}`); await cerrar(H, pq); await barrido('depositoSobra');
    ok(sobra(pq) === '5000' && salio(pq) === '1|3500', `una disputa perdida de $15 solo descuenta esos $15: vuelven $35 (${salio(pq)})`);
    const lee = async (n) => { await c.goto(B + `/cita/${n}`); await c.waitForLoadState('networkidle'); return (await c.locator('body').innerText()).replace(/\s+/g, ' '); }, [tg, tp] = [await lee(g), await lee(p)];
    ok([tg, tp].every((t) => /PAGASTE EN TOTAL \$0 De tu depósito de \$50, volvieron \$50 a tu tarjeta\./.test(t) && !/vuelven?\b/i.test(t)), 'Tu cita dice «volvieron» cuando ya volvió (por aquí, o por el banco en la disputa que ganó el cliente) y no promete otra devolución');

    console.log('5 · La cerró la versión anterior, o se cortó');
    const v1 = cita(H.id, 'hogar', gratis, 0, { k: 'pres', dep: 5000, paso: 'ready' });
    sql(`update operations o set status = 'done', status_detail = 'done', done_at = now(), total_cents = t.total, tax_cents = t.tax from cita_total_final(${deOp(v1)}) t where o.number = '${v1}'`);
    ok(sobra(v1) === '5000' && salio(v1) === '0|0', 'la base anota la sobra, la cierre quien la cierre'); await Promise.all([barrer(), barrer()]); await barrido('depositoSobra');
    ok(salio(v1) === '1|5000', 'el barrido la devuelve, una vez'); sql(`update refunds set status = 'failed', idem_key = idem_key || '~fallida-' || id where payment_id = ${pid(v1)}`); await barrido('depositoSobra'); ok(salio(v1) === '1|5000', 'una que Stripe rechazó no se repite sola');
    ok(sql(`select count(*) from operations where kind = 'appointment' and coalesce(surplus_cents, 0) > 0 and coalesce(details->>'rubro', '') not in ('auto', 'hogar')`) === '0', 'Belleza y las demás no anotan sobra');

    console.log('6 · «Lista» y nadie la cierra');
    const lista = async (n, rub, svc, o = {}) => { const num = cita(n.id, rub, svc, 0, { k: rub === 'auto' ? 'cotiza' : 'pres', dep: 5000, paso: 'work', ...o }); bien(await paso(n, num, 'listo'), 'listo'); return num; };
    const l1 = await lista(H, 'hogar', gratis), l2 = await lista(A, 'auto', cot), l3 = await lista(A, 'auto', cot, { dom: true }), l4 = await lista(H, 'hogar', gratis), l5 = await lista(H, 'hogar', gratis), w1 = cita(H.id, 'hogar', vis, 8900, { k: 'visita', paso: 'work' });
    for (const n of [l1, l2, l3, l4, w1]) hace(n, 60); sql(`update operations set scheduled_at = now() - interval '60 hours' where number = '${l5}'`);
    bien(await accion(c, PEDIR, [l4, { reason: 'medias', wants: 'rev', body: CUENTO, amount: null, fotos: [] }]), 'pedir ayuda');
    for (const n of [l1, l2, l3, l4, l5, w1]) { await c.goto(B + `/cita/${n}`); await c.waitForTimeout(300); }
    for (let i = 0; i < 40 && [l1, l3].some((n) => op(n, 'status') !== 'done' || salio(n) === '0|0'); i++) { await c.goto(B + `/cita/${l1}`); await c.goto(B + `/cita/${l3}`); await c.waitForTimeout(500); }
    ok([l1, l3].every((n) => op(n, `status || '|' || status_detail`) === 'done|done' && salio(n) === '1|5000' && avisos(n, 'cita_cerrada_sola') === 1 && avisos(n, 'biz_cita_cerrada_sola') >= 1), 'a las 48 h se cierra sola, vuelve lo que sobró y los dos lo saben');
    ok(op(l2, 'status_detail') === 'ready', 'el carro que espera en el taller no se cierra solo'); ok(op(l4, 'status_detail') === 'ready', 'con una Ayuda sin resolver, tampoco'); ok(op(l5, 'status_detail') === 'ready', 'recién marcada «Lista», tampoco, aunque la cita sea de hace días');
    ok(op(w1, 'status_detail') === 'work' && avisos(w1, 'biz_cita_trabajo') === 1, '«Trabajando»: no se cierra; se le pregunta al negocio, una vez');

    console.log('7 · Lo que no cambia');
    const n1 = cita(H.id, 'hogar', gratis, 0, { k: 'pres', dep: 5000, paso: 'road', hace: 90 }); bien(await paso(H, n1, 'llegue'), 'llegué'); sql(`set session_replication_role = replica; update operation_events set at = at - interval '15 minutes' where kind = 'arrived' and operation_id = (select id from operations where number = '${n1}')`); bien(await paso(H, n1, 'nadie'), 'nadie'); await barrido('depositoSobra');
    ok(sobra(n1) === '-' && salio(n1) === '0|0' && libro(n1) === '5000|0', '«No había nadie»: el depósito sigue su regla');
    const n2 = cita(H.id, 'hogar', gratis, 0, { k: 'pres', dep: 5000, paso: 'ready' }); sql(`update payments set status = 'held', captured_at = null, failure_code = 'charge_expired_for_capture' where operation_id = ${deOp(n2)}; update sim_intents set status = 'canceled', captured_cents = 0 where id = (select stripe_payment_intent from payments where operation_id = ${deOp(n2)} and kind = 'deposit')`);
    const rn = await paso(H, n2, 'entregado'); ok(!rn?.ok || (sobra(n2) === '0' && salio(n2) === '0|0'), `lo retenido que nunca se cobró no se devuelve (${op(n2, 'status_detail')})`);
  } finally {
    if (citas.length) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${citas.map((x) => `'${x}'`).join(',')}) and status in ('pending', 'confirmed')`);
    for (const n of negocios) sql(`update businesses set status = 'closed' where id = '${n}'`);
    await br.close();
  }
  console.log('deposito-sobra ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
