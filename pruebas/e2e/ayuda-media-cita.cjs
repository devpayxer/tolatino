// 22 dic (Citas · salidas, S4 y comprobación 12 de docs/diseno/plan/citas-dinero-salidas.md) · La Ayuda a media cita y «No me atendieron», con el servidor real (las acciones del cliente,
// del panel y de Colas, y el barrido) sobre negocios que esta prueba publica por /publica, y la barbería de la semilla para Belleza:
//   1. Con tarjeta: la rebaja acordada a media cita no devuelve nada en ese momento; al cerrar baja lo que se cobra (menor), lo deja en cero (igual) o devuelve la diferencia (mayor). Una vez.
//   2. Propuesta que acepta el cliente (dos toques a la vez), sin tarjeta, y contestar a la vez que se cierra.   3. Se reclama después de cerrar: se amplía una vez, con su propia devolución.
//   4. Si la cita no se da, lo acordado se cancela.   5. El equipo sigue la misma regla.   6. Permisos: otra persona, otro negocio, alguien sin permiso de citas o de dinero.
//   7. «No me atendieron»: solo a su hora y en el local; el negocio acepta, no contesta, o empieza la cita a la vez que vence.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { telLibre, medios, sql, tarjeta } = require('../lib/negocio-nuevo.cjs');
const { hastaD1, direccionE1 } = require('../lib/alta-hasta-d1.cjs');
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
const negocios = [], BAR = 'barberia-el-primo';

async function publicar(br, cat, sub, nombre) {
  const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage(), tel = telLibre();
  await hastaD1(p, B, tel, cat, [sub], `${nombre} ${tel.slice(-4)}`);
  await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 });
  await direccionE1(p);
  await p.waitForTimeout(500); await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
  await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
  await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(1200);
  await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA').first().waitFor({ timeout: 25000 });
  const [id, uid] = sql(`select b.id || '|' || u.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`).split('|');
  ok(!!id, `${cat}: publicado por la pantalla (${id})`); negocios.push(id);
  return { id, uid, p, ctx, tel };
}
const servicio = (n, k, cents) => sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, svc_attrs) values ('${n}', 'svc', '{"es":"Servicio ${k} AM","en":"Service ${k} AM"}', ${cents}, '${k}', 60, true, '{}'::jsonb) returning id`).split('\n')[0];
let CLI; const citas = [];
const cita = (n, rubro, svc, sub, o = {}) => {
  const num = 'C-' + sql(`select nextval('operations_appt_seq')`), nom = { es: 'Servicio AM', en: 'Service AM' };
  const det = { ...(rubro ? { rubro } : {}), ...(svc ? { svcId: String(svc) } : {}), ...(o.k ? { k: o.k } : {}), svc: nom, ...(rubro === 'auto' ? { veh: { t: '2016 honda CR-V', size: 's' }, w: 'deja', ...(o.dom ? { dom: true } : {}) } : rubro === 'hogar' ? { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 0 } : {}) };
  const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       select '${num}', 'appointment', b.city_id, b.id, '${CLI}', (select id from business_members where business_id = b.id and kind = 'owner' limit 1), 'confirmed', ${o.paso === null ? 'null' : `'${o.paso ?? 'in'}'`}, now() - interval '${o.hace ?? 60} minutes', 60, '${JSON.stringify(det)}'::jsonb, ${sub}, ${sub}, ${o.dep ?? 0}, '${o.dep ? 'app' : 'local'}', now(), now(), gen_random_uuid(), true from businesses b where b.id = '${n}' returning id`).split('\n')[0];
  sql(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values (${op}, ${svc || 'null'}, '${JSON.stringify(nom)}'::jsonb, 1, ${sub}, ${sub}, 0, '[]'::jsonb)`);
  if (o.dep) {
    sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('pi_sim_am_${op}', ${o.dep}, 0, 'acct_sim_${n}', 'succeeded', ${o.dep}, 'pm_sim_visa_4242')`);
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      select id, user_id, business_id, city_id, 'deposit', 'card', 'pi_sim_am_' || id, ${o.dep}, ${o.dep}, 0, 'captured', 'visa', '4242', now(), now(), true from operations where id = ${op}`);
    sql(`update operations set pay_status = 'captured' where id = ${op}`);
  }
  citas.push(num); return num;
};
const L = (o = {}) => ({ urg: 'soon', t: 'Trabajo AM', why: 'Lo pide la revisión.', piezas: [{ n: 'Válvula', cents: 10000 }], horas: 1, foto: null, ...o }); // $201 (impuesto $6)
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
const CUENTO = 'Dejaron el carro abierto y se fueron, llevo dos horas aquí.', uuid = () => require('crypto').randomUUID();

(async () => {
  const br = await chromium.launch(); let restaurar = null, tope = null;
  try {
    const antes = sql(`select coalesce((select value::text from platform_config where key = 'ayuda_tope_dia'), '')`); // esta clienta pide muchas: el tope del día, al máximo mientras corre
    sql(`insert into platform_config (key, value, note) values ('ayuda_tope_dia', to_jsonb(50), 'prueba ayuda-media-cita') on conflict (key) do update set value = excluded.value`);
    tope = () => sql(antes ? `update platform_config set value = '${antes}'::jsonb where key = 'ayuda_tope_dia'` : `delete from platform_config where key = 'ayuda_tope_dia'`);
    const persona = async (nombre) => { const x = await br.newContext(TEL); await medios(x); const p = await x.newPage(), tel = telLibre(); await entrar(p, tel); let id = sql(`select id from users where phone = '+1${tel}'`);
      if (!id) id = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), '${nombre}', 'Prueba', 'hzl', true) returning id`).split('\n')[0]; sql(`update users set first_name = '${nombre}' where id = '${id}'`); return { p, tel, id }; };
    const Ana = await persona('Ana'), c = Ana.p, pm = tarjeta(Ana.tel); CLI = Ana.id;
    const PASO = idDe('citaResponder', 'acciones-citas'), CLIENTE = idDe('citaAccion', 'cita/[num]/acciones'), MANDAR = idDe('estimadoMandar', 'acciones-estimado'), DECIDIR = idDe('estimadoDecidir', 'cita/[num]/acciones'), CXN = idDe('citaCancelar', 'acciones-citas');
    const cxNeg = (n, num) => accion(n.p, CXN, [n.id, num, 'No se pudo hacer la visita']);
    const PEDIR = idDe('ayudaCitaPedir', 'ayuda/acciones'), RESPONDE = idDe('ayudaCitaResponder', 'ayuda/acciones'), NEG = idDe('citaAyudaResponder', 'acciones-citas'), SOP = idDe('decidirSop', 'acciones-colas');
    const H = await publicar(br, 'Hogar', 'Plomería', 'Plomeria AM'), A = await publicar(br, 'Auto', 'Mecánico general', 'Taller AM');
    for (const n of [H, A]) await n.p.goto(B + `/panel/${n.id}/hoy`);
    sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ('${A.id}', 'acct_sim_${A.id}', 'enabled', true, true, '[]'::jsonb, '7788', true) on conflict (business_id) do nothing`);
    sql(`insert into delivery_settings (business_id, pay_card) values ('${A.id}', true) on conflict (business_id) do update set pay_card = true`);
    const bien = (r, m) => { if (r?.ok !== true) throw new Error(`${m}: ${JSON.stringify(r)}`); return r; }, malo = (r, re, m) => ok(r?.ok === false && re.test((r.msg ?? r.mensaje)?.es ?? r.mensaje ?? ''), `${m} («${(r?.msg ?? r?.mensaje)?.es ?? r?.mensaje ?? JSON.stringify(r)}»)`);
    const paso = (n, num, p) => accion(n.p, PASO, [n.id, num, p, null, null]);
    const pide = (num, reason, o = {}, p = c) => accion(p, PEDIR, [num, { reason, wants: 'rev', body: CUENTO, amount: null, fotos: [], ...o }]);
    const contesta = (n, num, dec, monto = null, p = n.p) => accion(p, NEG, [n.id, num, dec, 'Tienes razón, disculpa.', monto, uuid(), ay(num, 'extract(epoch from updated_at)::text')]);
    const dice = (num, que, p = c) => accion(p, RESPONDE, [num, que, uuid()]);
    const vis = servicio(H.id, 'visita', 8900), dia = servicio(A.id, 'diag', 8900), fijo = servicio(A.id, 'fijo', 10000);
    // Auto con depósito de $20 y $201 aprobados: $181 retenidos, trabajando.
    const conEstimado = async () => { const n = cita(A.id, 'auto', dia, 8900, { k: 'diag', dep: 2000 }); bien(await accion(A.p, MANDAR, [A.id, n, [L()]]), 'mandar'); bien(await accion(c, DECIDIR, [n, [linea(n)], pm]), 'aprobar'); return n; };
    let r;

    console.log('1 · La rebaja acordada con tarjeta');
    for (const [nom, rebaja, total, cobra, dev] of [['menor', 5000, 15100, 13100, 0], ['igual', 18100, 2000, 0, 0], ['mayor', 19000, 1100, 0, 900]]) {
      const n = await conEstimado(), antes = libro(n);
      bien(await pide(n, 'medias', { amount: String(rebaja / 100) }), 'pedir a media cita'); bien(await contesta(A, n, 'ok', String(rebaja / 100)), 'aceptar');
      ok(acuerdo(n) === `${rebaja}|agreed|-` && libro(n) === antes && salio(n) === '0|0' && op(n, 'status') === 'confirmed', `${nom}: queda acordada y nada se devuelve a media cita`);
      bien(await paso(A, n, 'listo'), 'listo'); const x = await Promise.all([paso(A, n, 'entregado'), accion(c, CLIENTE, [n, 'recibi'])]);
      ok(x.filter((y) => y?.ok).length === 1 && op(n, 'total_cents') === String(total) && libro(n) === `${2000 + cobra}|${dev}` && salio(n) === `${dev ? 1 : 0}|${dev}` && acuerdo(n) === `${rebaja}|applied|${dev}`, `${nom}: dos cierres a la vez; total $${total / 100}, se cobran $${cobra / 100} y vuelven $${dev / 100} (${libro(n)} · ${salio(n)})`);
      ok(sql(`select cita_en_persona(${deOp(n)})`) === '0' && sql(`select count(*) from payments where status = 'held' and operation_id = ${deOp(n)}`) === '0' && eventos(n, 'rebate_applied') === '1' && ay(n, 'refunded_cents') === String(dev), `${nom}: no queda nada retenido ni por pagar; la solicitud dice lo que volvió`);
    }
    await barrido('ayudaRebajas'); const mayor = citas[2]; ok(salio(mayor) === '1|900', 'el barrido no repite la devolución');
    sql(`update refunds set status = 'failed', idem_key = idem_key || '~fallida-' || id where payment_id in (select id from payments where operation_id = ${deOp(mayor)})`); await barrido('ayudaRebajas');
    ok(salio(mayor) === '1|900', 'una que Stripe rechazó no se vuelve a mandar sola: la tiene el equipo de dinero');

    console.log('2 · Propuesta, sin tarjeta y a la vez');
    const h1 = cita(H.id, 'hogar', vis, 8900, { k: 'visita' }); bien(await accion(H.p, MANDAR, [H.id, h1, [L()]]), 'mandar'); bien(await accion(c, DECIDIR, [h1, [linea(h1)], null]), 'aprobar');
    malo(await pide(h1, 'dep'), /sigue abierta/, 'a media cita no caben los motivos de una cita terminada'); bien(await pide(h1, 'medias', { amount: '30' }), 'pedir');
    malo(await contesta(H, h1, 'alt', '500'), /Puedes rebajar hasta \$201/, 'nunca más que el total'); bien(await contesta(H, h1, 'alt', '25'), 'proponer');
    ok(acuerdo(h1) === '-|-|-', 'la propuesta sola no acuerda nada'); let dos = await Promise.all([dice(h1, 'aceptar'), dice(h1, 'aceptar')]);
    ok(dos.filter((y) => y?.ok).length === 1 && acuerdo(h1) === '2500|agreed|-' && eventos(h1, 'rebate_agreed') === '1', 'dos toques a la vez: se acuerda una vez');
    bien(await paso(H, h1, 'listo'), 'listo'); bien(await paso(H, h1, 'entregado'), 'entregado');
    ok(plata(h1) === '17600|525' && sql(`select cita_en_persona(${deOp(h1)})`) === '17600' && salio(h1) === '0|0', 'sin tarjeta: en persona quedan $176, con el impuesto en proporción');
    const a4 = await conEstimado(); bien(await pide(a4, 'medias', { amount: '10' }), 'pedir'); bien(await paso(A, a4, 'listo'), 'listo');
    dos = await Promise.all([contesta(A, a4, 'ok', '10'), paso(A, a4, 'entregado')]); if (!dos[0]?.ok) bien(await contesta(A, a4, 'ok', '10'), 'contestar otra vez');
    const [cob, dev] = libro(a4).split('|').map(Number); ok(dos[1]?.ok && cob - dev === 19100, `contestar a la vez que se cierra: paga $191 netos, una sola rebaja (${libro(a4)} · ${acuerdo(a4)})`);

    console.log('3 · Después de cerrar');
    const n1 = citas[0]; r = await pide(n1, 'medias', { amount: '5' }); ok(r?.ok === false, 'ya cerrada no caben los motivos de media cita');
    dos = await Promise.all([pide(n1, 'igual', { amount: '15' }), pide(n1, 'igual', { amount: '15' })]);
    ok(dos.filter((y) => y?.ok).length === 1 && ay(n1, `status || '|' || reason || '|' || (first_version->>'reason') || '|' || (first_version->>'decision') || '|' || (widened_at is not null)`) === 'open|igual|medias|ok|true' && sql(`select count(*) from help_requests where operation_id = ${deOp(n1)}`) === '1', 'se amplía una vez, con las dos versiones guardadas');
    ok(op(n1, 'total_cents') === '15100' && acuerdo(n1) === '5000|applied|0', 'lo acordado antes sigue como estaba');
    sql(`update help_requests set created_at = now() - interval '30 hours' where operation_id = ${deOp(n1)}`); await barrido('ayudas'); ok(ay(n1, 'status') === 'open', 'el plazo del negocio cuenta desde que se amplió');
    dos = await Promise.all([contesta(A, n1, 'ok', '15'), contesta(A, n1, 'ok', '15')]);
    ok(dos.filter((y) => y?.ok).length === 1 && libro(n1) === '15100|1500' && salio(n1) === '1|1500' && ay(n1, 'refunded_cents') === '1500', 'aceptada: vuelven $15, una vez, y no hay otro cobro');
    r = await pide(n1, 'tarde'); ok(r?.ok === false && ay(n1, 'reason') === 'igual', `no se amplía otra vez («${r?.msg?.es}»)`);
    // Contestada después de cerrar y ampliada luego: cada vuelta devuelve lo suyo, con su llave.
    const n2 = await conEstimado(); bien(await pide(n2, 'medias', { amount: '10' }), 'pedir'); bien(await paso(A, n2, 'listo'), 'listo'); bien(await paso(A, n2, 'entregado'), 'entregado'); bien(await contesta(A, n2, 'ok', '10'), 'primera'); bien(await pide(n2, 'igual', { amount: '7' }), 'ampliar'); bien(await contesta(A, n2, 'ok', '7'), 'segunda');
    ok(libro(n2) === '20100|1700' && salio(n2) === '2|1700' && ay(n2, 'refunded_cents') === '1700', 'dos vueltas después de cerrar: $10 y $7');
    const viejo = cita(A.id, 'auto', fijo, 10000, { k: 'fijo', paso: 'ready' }); bien(await pide(viejo, 'otro', { wants: 'avis' }), 'pedir'); bien(await paso(A, viejo, 'entregado'), 'entregado'); sql(`update operations set done_at = now() - interval '8 days', updated_at = now() - interval '8 days' where number = '${viejo}'`); sql(`update help_requests set created_at = now() - interval '9 days' where operation_id = ${deOp(viejo)}`);
    malo(await pide(viejo, 'igual'), /hasta 7 días/, 'a los 8 días ya no');

    console.log('4 · La cita no se dio');
    const h2 = cita(H.id, 'hogar', vis, 8900, { k: 'visita', paso: 'road', dep: 3000 }); bien(await pide(h2, 'win', { amount: '20' }), 'pedir en camino'); bien(await contesta(H, h2, 'ok', '20'), 'aceptar'); malo(await paso(H, h2, 'nadie'), /Ayuda sin resolver|Primero marca/, 'con su Ayuda abierta no vale «No había nadie»');
    bien(await cxNeg(H, h2), 'cancelar'); ok(acuerdo(h2) === '2000|cancelled|-' && salio(h2) === '1|3000', 'el negocio la cancela: lo acordado se cancela y vuelve lo pagado, una vez');
    const h3 = cita(H.id, 'hogar', vis, 8900, { k: 'visita', paso: 'road', dep: 3000 }); bien(await pide(h3, 'win', { amount: '20' }), 'pedir'); bien(await contesta(H, h3, 'alt', '15'), 'proponer'); sql(`update operations set status = 'done', status_detail = 'noshow', done_at = now(), updated_at = now() where number = '${h3}'`); // una de antes, que ya quedó así
    malo(await dice(h3, 'aceptar'), /no se dio/, 'la propuesta de antes ya no vale'); bien(await dice(h3, 'revisar'), 'revisar'); ok(ay(h3, 'status') === 'escalated' && salio(h3) === '0|0', 'pero la puede revisar To\'Latino');

    console.log('5 · El equipo');
    const S = await (await br.newContext(TEL)).newPage(); await entrar(S, '5705550199'); await S.goto(B + '/admin/colas');
    const cola = (num) => sql(`select id from queue_items where subject_kind = 'help_request' and status = 'open' and subject_id = (select id::text from help_requests where operation_id = ${deOp(num)}) order by id desc limit 1`);
    const a6 = await conEstimado(); bien(await pide(a6, 'medias', { amount: '40' }), 'pedir'); bien(await contesta(A, a6, 'no'), 'no puede'); bien(await dice(a6, 'revisar'), 'revisar');
    const vio = (q) => sql(`select extract(epoch from h.updated_at)::text from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = ${q}`); // S-141 · la versión que enseñó la pantalla
    const q6 = cola(a6); dos = await Promise.all([accion(S, SOP, [q6, 'Te damos la razón en parte.', '40', uuid(), null, null, vio(q6)]), accion(S, SOP, [q6, 'Te damos la razón en parte.', '40', uuid(), null, null, vio(q6)])]);
    ok(dos.filter((y) => y?.ok).length === 1 && acuerdo(a6) === '4000|agreed|-' && ay(a6, 'status') === 'resolved' && salio(a6) === '0|0', `el equipo también acuerda, una vez, sin devolver (${JSON.stringify(dos.find((y) => y?.ok)?.mensaje)})`);
    bien(await paso(A, a6, 'listo'), 'listo'); bien(await paso(A, a6, 'entregado'), 'entregado'); ok(plata(a6).startsWith('16100|') && libro(a6) === '16100|0', 'y se aplica al cerrar: $161');

    console.log('6 · Permisos');
    const Eva = await persona('Eva'), Leo = await persona('Leo'), Sol = await persona('Sol');
    for (const [x, acc] of [[Leo, 'svc'], [Sol, 'ord']]) { sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${A.id}', '${x.id}', 'staff', 'Equipo Prueba', array['${acc}'], 'active')`); await x.p.goto(B + '/'); }
    const a7 = await conEstimado(); malo(await pide(a7, 'medias', {}, Eva.p), /no existe/, 'otra persona no la pide'); bien(await pide(a7, 'medias', { amount: '10' }), 'pedir');
    r = await contesta(A, a7, 'ok', '10', Leo.p); ok(r?.ok === false, 'sin permiso de citas no contesta'); r = await contesta(H, a7, 'ok', '10'); ok(r?.ok === false, 'otro negocio tampoco');
    malo(await contesta(A, a7, 'ok', '10', Sol.p), /Solo el dueño/, 'sin permiso de dinero no acuerda'); ok(ay(a7, 'status') === 'open' && acuerdo(a7) === '-|-|-', 'y nada cambió');
    bien(await contesta(A, a7, 'alt', '10'), 'proponer'); r = await dice(a7, 'aceptar', Eva.p); ok(r?.ok === false && acuerdo(a7) === '-|-|-', 'otra persona no la acepta');

    console.log('7 · «No me atendieron»');
    const modo = sql(`select coalesce(modules_on::text, '') || '' from businesses where id = '${BAR}'`); if (!/citas/.test(modo)) { sql(`update businesses set modules_on = array_append(modules_on, 'citas') where id = '${BAR}'`); restaurar = () => sql(`update businesses set modules_on = array_remove(modules_on, 'citas') where id = '${BAR}'`); }
    const Z = { id: BAR, p: await (await br.newContext(TEL)).newPage() }; await entrar(Z.p, '5705550166'); await Z.p.goto(B + `/panel/${BAR}/hoy`);
    const estado = (n) => op(n, `status || '|' || coalesce(status_detail, '-') || '|' || coalesce(cancel_reason, '-')`), vence = (n) => sql(`update help_requests set created_at = now() - interval '80 hours', respond_by = now() - interval '1 minute' where operation_id = ${deOp(n)}`);
    const pronto = cita(BAR, '', null, 4000, { dep: 1000, paso: null, hace: 20 }), casa = cita(A.id, 'auto', fijo, 10000, { k: 'fijo', dep: 1000, paso: null, dom: true });
    malo(await pide(pronto, 'noatendio'), /30 minutos/, 'a los 20 minutos todavía no'); malo(await pide(casa, 'noatendio'), /No ha llegado nadie» se puede decir/, 'a domicilio, y sin «Llegué», no va por aquí');
    const b1 = cita(BAR, '', null, 4000, { dep: 1000, paso: null }); malo(await pide(b1, 'noatendio', {}, Eva.p), /no existe/, 'otra persona no'); malo(await pide(b1, 'quien'), /sigue abierta/, 'solo ese motivo'); bien(await pide(b1, 'noatendio'), 'pedir');
    ok(estado(b1) === 'confirmed|-|-' && salio(b1) === '0|0', 'no se devuelve solo'); malo(await contesta(Z, b1, 'alt', '5'), /puedes aceptar/, 'aquí no se propone un monto');
    dos = await Promise.all([contesta(Z, b1, 'ok'), contesta(Z, b1, 'ok')]); ok(dos.filter((y) => y?.ok).length === 1 && estado(b1) === 'cancelled|-|no_atendio' && salio(b1) === '1|1000' && op(b1, 'cancelled_by') === 'business', 'el negocio lo acepta (dos toques): cancelada y vuelven los $10, una vez');
    const b2 = cita(BAR, '', null, 4000, { dep: 1000, paso: null }), a8 = cita(A.id, 'auto', fijo, 10000, { k: 'fijo', dep: 1500, paso: null }); bien(await pide(b2, 'noatendio'), 'pedir'); bien(await pide(a8, 'noatendio'), 'pedir'); vence(b2); vence(a8);
    await Promise.all([barrer(), barrer()]); await barrido('ayudas', 'citasNoAtendidas'); await barrido('citasNoAtendidas');
    ok([b2, a8].every((n) => estado(n) === 'cancelled|-|no_atendio' && ay(n, `status || '|' || closed_by`) === 'resolved|system') && salio(b2) === '1|1000' && salio(a8) === '1|1500' && ay(b2, 'refunded_cents') === '1000', 'nadie contestó a tiempo: canceladas y devuelto lo pagado, una vez');
    const avisos = (n, tpl) => sql(`select count(*) from notifications where tpl = '${tpl}' and href like '%${n}%'`);
    ok(avisos(b2, 'cita_noatendio') === '1' && Number(avisos(b2, 'biz_cita_noatendio')) >= 1 && cola(b2) === '', 'los dos reciben su aviso, una vez, y no pasa a la cola de To\'Latino');
    for (const [n, neg, p, det] of [[cita(BAR, '', null, 4000, { dep: 1000, paso: null }), Z, 'llego', 'live'], [cita(A.id, 'auto', fijo, 10000, { k: 'fijo', dep: 1000, paso: null }), A, 'recibido', 'in']]) {
      bien(await pide(n, 'noatendio'), 'pedir'); vence(n); const [x] = await Promise.all([paso(neg, n, p), barrer()]); await barrido('ayudas', 'citasNoAtendidas'); const e = estado(n);
      ok(x?.ok === false && e === 'cancelled|-|no_atendio' && salio(n) === '1|1000', `a la vez con «${p}», se cumple lo prometido: cancelada y devuelta (${e})`); void det;
    }
    // S-85 · Con su reclamo abierto ningún paso del negocio mueve la cita ni cambia lo prometido. Contestado «sí se atendió», al cliente le llega con su plazo y el negocio ya puede seguir.
    for (const [n, neg, pasos] of [[cita(BAR, '', null, 4000, { dep: 1000, paso: null }), Z, ['llego', 'nollego', 'terminada']], [cita(A.id, 'auto', fijo, 10000, { k: 'fijo', dep: 1000, paso: null }), A, ['recibido', 'empezar', 'listo', 'entregado']]]) {
      bien(await pide(n, 'noatendio'), 'pedir'); for (const p of pasos) malo(await paso(neg, n, p), /Contéstale en la Ayuda/, `con el reclamo abierto, «${p}» no entra`);
      malo(await accion(neg.p, idDe('citaPasar', 'acciones-citas'), [neg.id, n, crypto.randomUUID()]), /Contéstale en la Ayuda/, 'ni se le pasa a otra persona');
      { // 24 dic · Ni se propone, ni se acepta, ni se cambia la hora: con el reclamo abierto no se mueve nada, por ningún lado.
        const lib = (f) => cargarApp(`apps/web/lib/${f}.ts`), dice = (r, re, m) => ok(r && r.ok === false && re.test(JSON.stringify(r.msg)), `${m} (${r?.msg?.es ?? JSON.stringify(r)})`), de = /Dijiste que no te atendieron/;
        dice(await lib('citas-negocio').proponerHora(neg.id, n, { i: 3, m: 660 }, neg.uid ?? CLI), /Contéstale en la Ayuda/, 'el negocio no propone otra hora');
        dice(await lib('visitas-cambio').cambiarVisita(CLI, neg.id, n, { i: 3, m: 660 }), /ya no se puede cambiar|no te atendieron/, 'el cliente no cambia la hora');
        sql(`insert into change_proposals (operation_id, kind, proposed, side, status, respond_by) values (${deOp(n)}, 'time', jsonb_build_object('ymd', to_char(now() + interval '3 days', 'YYYY-MM-DD'), 'm', 660), 'business', 'open', now() + interval '2 hours')`);
        dice(await lib('citas-flujo').citaCliente(CLI, n, 'aceptar'), de, 'ni acepta la que le habían propuesto antes'); sql(`update change_proposals set status = 'declined', answered_at = now() where operation_id = ${deOp(n)}`);
      }
      ok(estado(n) === 'confirmed|-|-' && ay(n, 'status') === 'open' && salio(n) === '0|0', 'la cita y el reclamo siguen igual'); vence(n); await barrer(); await barrido('ayudas', 'citasNoAtendidas');
      ok(estado(n) === 'cancelled|-|no_atendio' && salio(n) === '1|1000', 'el negocio calló: se cancela y vuelve todo, como se le dijo');
    }
    { const n = cita(BAR, '', null, 4000, { dep: 1000, paso: null }), n2 = cita(BAR, '', null, 4000, { dep: 1000, paso: null }); for (const y of [n, n2]) { bien(await pide(y, 'noatendio'), 'pedir'); bien(await contesta(Z, y, 'no'), 'no'); }
      const t = sql(`select body from notifications where tpl = 'cita_noat_si' and href like '%${n}%'`), h = sql(`select to_char((h.reply_at + make_interval(hours => cfg_int('cita_sinmarcar_h'))) at time zone c.timezone, 'FMHH12:MI AM') from help_requests h join operations o on o.id = h.operation_id join cities c on c.id = o.city_id where o.number = '${n}'`);
      ok(avisos(n, 'cita_noat_si') === '1' && avisos(n, 'help_reply') === '0' && t.includes(h) && /revise antes de las/.test(t), `«sí se atendió»: al cliente le llega con su plazo (${t})`);
      malo(await paso(Z, n, 'nollego'), /ya le contestaste/, 'contestado, «No llegó» sigue sin entrar y dice por qué'); bien(await paso(Z, n, 'llego'), 'contestado, sigue'); bien(await dice(n2, 'revisar'), 'revisar'); malo(await paso(Z, n2, 'llego'), /lo está revisando/, 'y si To\'Latino lo revisa, tampoco se mueve'); }
    const b3 = cita(BAR, '', null, 4000, { dep: 1000, paso: null }); bien(await pide(b3, 'noatendio'), 'pedir'); bien(await contesta(Z, b3, 'no'), 'no'); bien(await dice(b3, 'revisar'), 'revisar'); const q3 = cola(b3);
    malo(await accion(S, SOP, [q3, 'Tienes razón, disculpa.', '4', uuid(), null, null, vio(q3)]), /todo lo pagado/, 'el equipo tampoco devuelve a medias'); bien(await accion(S, SOP, [q3, 'Tienes razón, disculpa.', '10', uuid(), null, null, vio(q3)]), 'equipo');
    ok(estado(b3) === 'cancelled|-|no_atendio' && salio(b3) === '1|1000' && ay(b3, 'refunded_cents') === '1000', 'el equipo le da la razón: cancelada y vuelve todo, una vez');
    // Con el depósito retenido y sin cobrar, el equipo también puede darle la razón: se suelta y no se devuelve nada.
    const b5 = cita(BAR, '', null, 4000, { dep: 1000, paso: null }); sql(`update payments set status = 'held', held_cents = 1000 where operation_id = ${deOp(b5)} and kind = 'deposit'; insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) select stripe_payment_intent, 1000, 'acct_sim_${BAR}', 'requires_capture', 0, 'pm_sim_visa_4242' from payments where operation_id = ${deOp(b5)} and kind = 'deposit' on conflict (id) do update set status = 'requires_capture', captured_cents = 0`); bien(await pide(b5, 'noatendio'), 'pedir'); bien(await contesta(Z, b5, 'no'), 'no'); bien(await dice(b5, 'revisar'), 'revisar');
    bien(await accion(S, SOP, [cola(b5), 'Tienes razón, disculpa.', '10', uuid(), null, null, vio(cola(b5))]), 'equipo, retenido'); ok(estado(b5) === 'cancelled|-|no_atendio' && salio(b5) === '0|0' && sql(`select status from payments where operation_id = ${deOp(b5)} and kind = 'deposit'`) === 'released', 'el equipo le da la razón con el depósito retenido: cancelada y se suelta');
    // La que canceló la app anterior y se cortó antes del dinero: al abrirla (o en la pasada por hora de las citas) queda anotada y el barrido la devuelve.
    const b4 = cita(BAR, '', null, 4000, { dep: 1000, paso: null }); bien(await pide(b4, 'noatendio'), 'pedir'); sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() - interval '5 minutes', cancel_reason = 'no_atendio' where number = '${b4}'`); await c.request.get(B + `/cita/${b4}`); await barrido('citasNoAtendidas', 'deudas'); await barrido('citasNoAtendidas', 'deudas');
    ok(salio(b4) === '1|1000', 'si se cortó a la mitad, el barrido devuelve una vez');
  } finally {
    tope?.(); restaurar?.();
    if (citas.length) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${citas.map((x) => `'${x}'`).join(',')}) and status in ('pending', 'confirmed')`);
    for (const n of negocios) sql(`update businesses set status = 'closed' where id = '${n}'`);
    await br.close();
  }
  console.log('ayuda-media-cita ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
