// 22 dic · «Cambiar» y «Cambiar hora» en las citas de Auto y Hogar (antes abrían un 404: Tu cita llevaba a la página de Belleza). lib/visitas-cambio.ts, CambiarHora.tsx.
//   A · Auto (teléfono 390): pendiente = la misma solicitud con la hora nueva; confirmada = la pide, el panel la acepta. B · Hogar (escritorio 1440): rechazada, aceptada y vencida.
//   C · Carreras y permisos, con la acción del servidor repetida tal cual: dos a la vez, dos personas a la misma franja, franja ocupada, cita ajena, otro negocio, cita en camino.
//   D · Lo que no cambia de hora (plan, urgencia, traslado, flota) lo dice y el servidor lo niega; la garantía y el servicio que ya no se vende sí cambian.
//   E · Cada botón de Tu cita, por rubro y por estado, llega a una página que existe. F · Sin nadie que reciba visitas, la ficha ofrece llamar y no reservar.
// El total, el depósito y su cobro quedan intactos en todo. Uso: node pruebas/e2e/visita-cambiar.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, T = 'taller-hermanos-pena', H = 'plomeria-rodriguez', BB = 'barberia-el-primo', TZ = 'America/New_York';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let bien = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); bien++; console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const visE = async (l, m) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + (m ?? l) + ' · ' + l.page().url() + ' · ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 400)); };
const clic = async (l) => (await visE(l)).click();
const hasta = async (f, m) => { for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no pasó: ' + m); };
const U = (tel) => sql(`select id from users where phone = '+1${tel}'`);
const MARISOL = U('5705550122'), OTRA = U('5705550210');
const dueno = (b) => sql(`select id from business_members where business_id = '${b}' and kind = 'owner' and status = 'active' limit 1`);
const item = (b, es) => sql(`select id from items where business_id = '${b}' and module = 'svc' and name->>'es' = '${es}' and removed_at is null limit 1`);
// Días hábiles (lunes a viernes) entre 3 y 13 días adelante: los dos negocios abren y nada cae hoy.
const DIAS = sql(`select k || '|' || ((now() at time zone '${TZ}')::date + k)::text from generate_series(3, 13) k where extract(dow from (now() at time zone '${TZ}')::date + k) between 1 and 5`).split('\n').map((x) => ({ i: Number(x.split('|')[0]), ymd: x.split('|')[1] }));
const [D1, D2, D3, D4] = DIAS;
const MIAS = `is_test and details->>'vc' = 'si'`;
const limpiar = () => sql(`set session_replication_role = replica;
  delete from notifications where ref_kind = 'appointment' and ref_id in (select number from operations where ${MIAS});
  delete from change_proposals where operation_id in (select id from operations where ${MIAS}); delete from payments where operation_id in (select id from operations where ${MIAS});
  delete from operation_events where operation_id in (select id from operations where ${MIAS}); delete from service_requests where number in ('Q-990001', 'Q-990002');
  delete from operations where ${MIAS}; set session_replication_role = origin;
  update items set sell = true where id = ${item(T, 'Cambio de aceite')}; update booking_policies set auto_approve = false where business_id = '${T}';
  update business_members set takes_bookings = true where id = '${dueno(T)}';
  update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id in ('${MARISOL}', '${OTRA}') and business_id in ('${T}', '${H}') and status in ('pending', 'change_proposed', 'confirmed');`);
/* Una cita ya hecha, como la deja la reserva. dep: con su depósito cobrado (o retenido si está pendiente). */
const cita = (o) => {
  const { biz, uid = MARISOL, st = 'confirmed', dia = D1, hm = '10:00', dep = 0, det = {}, dur = 60, detail = null, total = 14500, svc = 'Cambio de aceite' } = o, rubro = 'rubro' in o ? o.rubro : biz === H ? 'hogar' : 'auto';
  const h = Number(hm.split(':')[0]) * 60, D = { vc: 'si', svc: { es: svc, en: svc }, svcId: String(o.item ?? item(biz, svc) ?? ''), k: 'fijo', sel: {}, opts: [], adds: [], sms: true, ...(rubro ? { rubro } : {}),
    ...(rubro === 'hogar' ? { casa: { id: null, dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: h + 120, acceso: 'casa' } : rubro === 'auto' ? { w: 'espera', luces: [], piezas: false } : {}), ...det };
  const num = `C-${sql(`select nextval('operations_appt_seq')`)}`;
  sql(`with o as (insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, respond_by, confirmed_at, answered_at, done_at, client_key, is_test)
      values ('${num}', 'appointment', 'hzl', '${biz}', '${uid}', ${o.mid === null ? 'null' : `'${dueno(biz)}'`}, '${st}', ${detail ? `'${detail}'` : 'null'}, ('${dia.ymd} ${hm}'::timestamp at time zone '${TZ}'), ${dur}, 0, $j$${JSON.stringify(D)}$j$::jsonb, ${total}, ${total}, ${dep}, '${dep ? 'app' : 'local'}',
        ${st === 'pending' ? `now() + interval '90 minutes'` : 'null'}, ${['confirmed', 'done'].includes(st) ? `now() - interval '1 hour'` : 'null'}, ${st === 'pending' ? 'null' : `now() - interval '1 hour'`}, ${st === 'done' ? 'now()' : 'null'}, gen_random_uuid(), true) returning id)
    insert into operation_events (operation_id, kind, actor, actor_id) select id, 'sent', 'user', '${uid}' from o;`);
  if (dep) sql(`insert into payments (operation_id, business_id, user_id, kind, status, amount_cents, stripe_payment_intent, card_brand, card_last4, simulated)
    select id, business_id, user_id, 'deposit', '${st === 'pending' ? 'held' : 'captured'}', ${dep}, 'pi_sim_vc_' || id, 'visa', '4242', true from operations where number = '${num}'`);
  return num;
};
const op = (n, c) => sql(`select ${c} from operations where number = '${n}'`);
const cuando = (n) => op(n, `to_char(scheduled_at at time zone '${TZ}', 'YYYY-MM-DD HH24:MI')`);
const plata = (n) => sql(`select o.total_cents || '|' || o.subtotal_cents || '|' || o.deposit_cents || '|' || o.pay_mode || '|' || coalesce((select string_agg(p.status || ':' || p.amount_cents || ':' || p.refunded_cents, ',') from payments p where p.operation_id = o.id), '-') || '|' || md5((o.details - 'win' - 'rec24' - 'rec2')::text) || '|' || o.member_id::text || '|' || o.duration_min from operations o where number = '${n}'`);
const abiertas = (n) => Number(sql(`select count(*) from change_proposals p join operations o on o.id = p.operation_id where o.number = '${n}' and p.status = 'open' and p.side = 'customer'`));
const nt = (tpl, n) => Number(sql(`select count(*) from notifications where tpl = '${tpl}' and ref_id = '${n}'`));
const hL = (hm) => { const h = Number(hm.split(':')[0]); return `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`; };
const rot = (hm, franja) => (franja ? `${hL(hm)}–${hL(`${Number(hm.split(':')[0]) + 2}:00`)}` : `${hL(hm).replace(' ', ':00 ')}`);

(async () => {
  limpiar();
  const b = await chromium.launch(); const err = [];
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const TEL = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, ESC = { viewport: { width: 1440, height: 900 } };
  const m = await abre('5705550122', TEL), d = await abre('5705550122', ESC), taller = await abre('5705550211', ESC), plomero = await abre('5705550222', ESC), otra = await abre('5705550210', TEL);
  globalThis.__p = [m, d, taller, plomero, otra];
  const caja = (p) => p.locator(p.viewportSize().width < 1000 ? '[data-screen-label="Cambiar la hora · móvil"]' : '[data-screen-label="Cambiar la hora · desktop"]');
  const elegir = async (p, dia, hm, franja) => {
    const q = caja(p); await visE(q.getByRole('radio', { name: /^(HOY|LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM)/ }));
    await q.getByRole('radio', { name: new RegExp(`(LUN|MAR|MIÉ|JUE|VIE) ${Number(dia.ymd.slice(8))}$`) }).first().click();
    await p.waitForTimeout(250); await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
    await clic(q.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: new RegExp(`^${rot(hm, franja)}$`) }));
  };
  const foto = (p, n) => p.screenshot({ path: OUT + `vc-${n}.png`, fullPage: !/panel/.test(n) }); // el panel anima su detalle al cambiar de tamaño: se toma tal cual se ve
  const pedirlo = async (p, num, boton, dia, hm, franja, envio) => {
    await p.goto(B + `/cita/${num}`); await clic(p.getByRole('button', { name: boton, exact: true })); await p.waitForURL(/\/visita\?cambiar=C-/);
    await elegir(p, dia, hm, franja); await clic(caja(p).getByRole('button', { name: envio })); await p.waitForURL(new RegExp(`/cita/${num}`));
  };

  console.log('A · Auto en el teléfono');
  let accion = null; m.on('request', (r) => { if (r.method() === 'POST' && r.headers()['next-action'] && /cambiar=/.test(r.url()) && JSON.parse(r.postData() || '[]').length === 4) accion = { id: r.headers()['next-action'] }; });
  const A = cita({ biz: T, st: 'pending', dep: 2000, dia: D1, hm: '10:00', det: { rec24: 'x', nota: 'chilla' } }), pA = plata(A), nOps = sql('select count(*) from operations');
  await m.goto(B + `/cita/${A}`); await foto(m, 'auto-pend-antes-m'); await clic(m.getByRole('button', { name: 'Cambiar', exact: true })); await m.waitForURL(/\/visita\?cambiar=C-/);
  await visE(caja(m).getByText('Cambiando tu solicitud'));
  ok(!!(await visE(caja(m).locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /^10:00 AM$/ }))), 'su propia hora no sale ocupada');
  await elegir(m, D2, '14:00'); await foto(m, 'auto-pend-elige-m');
  await clic(caja(m).getByRole('button', { name: 'Cambiar a esta hora' })); await m.waitForURL(new RegExp(`/cita/${A}$`));
  ok(cuando(A) === `${D2.ymd} 14:00` && op(A, 'status') === 'pending', 'pendiente: la misma solicitud, con la hora nueva');
  ok(plata(A) === pA && sql('select count(*) from operations') === nOps && op(A, "details ? 'rec24'") === 'f', 'mismo total, depósito retenido, datos y persona; ninguna cita nueva; el recordatorio se vuelve a mandar');
  ok(sql(`select respond_by > now() + interval '110 minutes' from operations where number = '${A}'`) === 't' && abiertas(A) === 0, 'su plazo para responder empieza otra vez');
  await foto(m, 'auto-pend-despues-m');

  const C = cita({ biz: T, dep: 2000, dia: D1, hm: '10:00', det: { rec24: 'x', rec2: 'x' } }), pC = plata(C);
  await pedirlo(m, C, 'Cambiar hora', D2, '09:00', false, 'Pedir el cambio');
  await visE(m.getByText(/Pediste cambiarla a/)); await foto(m, 'auto-espera-m');
  ok(cuando(C) === `${D1.ymd} 10:00` && abiertas(C) === 1 && plata(C) === pC, 'confirmada: queda pedida y la hora de antes sigue guardada');
  ok(nt('biz_cita_chg', C) === 1, 'el taller recibe el aviso');
  await clic(m.getByRole('button', { name: 'Cambiar hora' })); await visE(m.getByText('Ya pediste un cambio: espera la respuesta')); ok(true, 'no deja pedir otro encima');
  const det = (p) => p.locator('[data-screen-label="Panel v2 · detalle"]');
  await taller.goto(B + `/panel/${T}/hoy`); await visE(taller.getByText('PIDE CAMBIO')); await foto(taller, 'auto-panel-hoy-d');
  await taller.goto(B + `/panel/${T}/hoy?det=cita:${C}`); await visE(det(taller).getByText(/pide cambiarla a/)); await taller.waitForTimeout(700); await foto(taller, 'auto-panel-d');
  await clic(det(taller).getByRole('button', { name: 'Aceptar el cambio' })); await hasta(() => cuando(C) === `${D2.ymd} 09:00`, 'el taller acepta');
  ok(plata(C) === pC && abiertas(C) === 0 && op(C, "status || (details ? 'rec24')::text || (details ? 'rec2')::text") === 'confirmedfalsefalse', 'aceptada: hora nueva, mismo dinero y persona, recordatorios de nuevo');
  await hasta(() => nt('cita_chg_ok', C) === 1, 'aviso al cliente'); await m.goto(B + `/cita/${C}`); await visE(m.getByText('Cita confirmada')); await foto(m, 'auto-aceptada-m');
  await d.goto(B + `/n/${T}/visita?cambiar=${C}`); await elegir(d, D3, '11:00'); await foto(d, 'auto-elige-d');

  console.log('B · Hogar en escritorio');
  const G = cita({ biz: H, svc: 'Cambiar grifo', dep: 4000, dur: 120, dia: D1, hm: '10:00' }), pG = plata(G);
  await pedirlo(d, G, 'Cambiar hora', D2, '14:00', true, 'Pedir el cambio'); await visE(d.getByText(/2 PM–4 PM/)); await foto(d, 'hogar-espera-d');
  await plomero.goto(B + `/panel/${H}/hoy?det=cita:${G}`); await visE(det(plomero).getByText(/pide cambiarla a .*2:00 PM – 4:00 PM/)); await plomero.waitForTimeout(700); await foto(plomero, 'hogar-panel-d');
  await clic(det(plomero).getByRole('button', { name: 'No se puede' })); await hasta(() => abiertas(G) === 0, 'el plomero dice que no');
  ok(cuando(G) === `${D1.ymd} 10:00` && plata(G) === pG && op(G, "details->>'win'") === '720', 'rechazada: la visita sigue como estaba');
  await hasta(() => nt('cita_chg_no', G) === 1, 'aviso al cliente');
  await pedirlo(d, G, 'Cambiar hora', D2, '14:00', true, 'Pedir el cambio');
  sql(`update change_proposals set respond_by = now() - interval '1 minute' where status = 'open' and operation_id = (select id from operations where number = '${G}')`);
  await d.goto(B + `/cita/${G}`); await visE(d.getByText('Visita confirmada'));
  ok(abiertas(G) === 0 && cuando(G) === `${D1.ymd} 10:00` && sql(`select string_agg(status, ',' order by id) from change_proposals where operation_id = (select id from operations where number = '${G}')`) === 'declined,expired', 'vencida sin respuesta: sigue la hora de antes');
  await d.goto(B + `/n/${H}/visita?cambiar=${G}`); await elegir(d, D3, '08:00', true); await foto(d, 'hogar-elige-d');
  await clic(caja(d).getByRole('button', { name: 'Pedir el cambio' })); await d.waitForURL(/\/cita\//);
  await plomero.goto(B + `/panel/${H}/hoy?det=cita:${G}`); await clic(det(plomero).getByRole('button', { name: 'Aceptar el cambio' })); await hasta(() => cuando(G) === `${D3.ymd} 08:00`, 'el plomero acepta');
  ok(op(G, "details->>'win'") === '600' && plata(G) === pG, 'aceptada: la franja de llegada se mueve con la hora (8 a 10) y el depósito es el mismo');
  await d.goto(B + `/cita/${G}`); await visE(d.getByText(/8 AM–10 AM/)); await foto(d, 'hogar-aceptada-d'); await m.goto(B + `/cita/${G}`); await foto(m, 'hogar-aceptada-m');
  await m.goto(B + `/n/${H}/visita?cambiar=${G}`); await elegir(m, D2, '12:00', true); await foto(m, 'hogar-elige-m');
  // «Otra hora» del negocio también mueve el fin de la franja.
  const GP = cita({ biz: H, svc: 'Cambiar grifo', st: 'pending', dur: 120, dia: D4, hm: '08:00' });
  await plomero.goto(B + `/panel/${H}/hoy?det=cita:${GP}`); await clic(det(plomero).getByRole('button', { name: 'Otra hora' })); await hasta(() => op(GP, 'status') === 'change_proposed', 'otra hora');
  await m.goto(B + `/cita/${GP}`); await clic(m.getByRole('button', { name: 'Aceptar esta hora' })); await hasta(() => op(GP, 'status') === 'confirmed', 'acepta la otra hora');
  ok(op(GP, `(details->>'win')::int = (extract(hour from scheduled_at at time zone '${TZ}')::int + 2) * 60 and scheduled_at > ('${D4.ymd} 08:00'::timestamp at time zone '${TZ}')`) === 't', 'la otra hora aceptada también mueve la franja');

  console.log('C · Carreras y permisos');
  ok(!!accion, 'la acción del servidor quedó anotada para repetirla');
  const manda = async (p, neg, num, i, min) => (await (await p.context().request.post(`${B}/n/${neg}/visita?cambiar=${num}`, { headers: { 'next-action': accion.id, 'content-type': 'text/plain;charset=UTF-8', origin: B, accept: 'text/x-component' }, data: JSON.stringify([neg, num, i, min]) })).text());
  const dijo = (t) => (/"ok":true/.test(t) ? 'ok' : (/"es":"([^"]+)"/.exec(t) ?? [])[1] ?? t.slice(0, 200));
  const E1 = cita({ biz: T, dia: D3, hm: '15:00' });
  const dos = (await Promise.all([manda(m, T, E1, D4.i, 600), manda(d, T, E1, D4.i, 660)])).map(dijo).sort();
  ok(abiertas(E1) === 1 && dos.filter((x) => x === 'ok').length === 1 && dos.some((x) => /Ya pediste un cambio/.test(x)), 'dos cambios a la vez: queda uno solo');
  const P1 = cita({ biz: T, st: 'pending', dia: D3, hm: '09:00' }), P2 = cita({ biz: T, uid: OTRA, st: 'pending', dia: D3, hm: '12:00' });
  const cruz = (await Promise.all([manda(m, T, P1, D4.i, 900), manda(otra, T, P2, D4.i, 900)])).map(dijo);
  ok(cruz.filter((x) => x === 'ok').length === 1 && cruz.some((x) => /ya no está libre/.test(x)) && Number(sql(`select count(*) from operations where business_id = '${T}' and scheduled_at = ('${D4.ymd} 15:00'::timestamp at time zone '${TZ}') and status = 'pending'`)) === 1, 'dos personas a la misma hora a la vez: solo una la toma');
  const F1 = cita({ biz: H, svc: 'Cambiar grifo', dur: 120, dia: D2, hm: '08:00' });
  await d.goto(B + `/n/${H}/visita?cambiar=${F1}`); await elegir(d, D2, '16:00', true); const tapa = cita({ biz: H, uid: OTRA, svc: 'Cambiar grifo', dur: 120, dia: D2, hm: '16:00' });
  await clic(caja(d).getByRole('button', { name: 'Pedir el cambio' })); await visE(d.getByText('Esa franja ya no está libre. Elige otra.')); ok(abiertas(F1) === 0 && cuando(F1) === `${D2.ymd} 08:00`, 'franja que otra persona tomó mientras tanto: lo dice y no cambia nada');
  const fuera = await manda(m, H, F1, D3.i, 13 * 60); ok(/ya no está libre/.test(dijo(fuera)), 'Hogar: una hora que no empieza franja no entra');
  ok(/ya no se puede cambiar/.test(dijo(await manda(otra, H, F1, D3.i, 840))) && /ya no se puede cambiar/.test(dijo(await manda(m, T, F1, D3.i, 840))) && abiertas(F1) === 0, 'cita ajena o de otro negocio: el servidor no la toca');
  await otra.goto(B + `/n/${H}/visita?cambiar=${F1}`); ok(!(await vis(otra.getByText('Cambiar grifo'))) && !(await vis(caja(otra))), 'cita ajena: su pantalla tampoco abre');
  const anon = await (await b.newContext()).newPage(); await anon.goto(B + `/n/${H}/visita?cambiar=${F1}`); ok(/\/entrar/.test(anon.url()) && /cambiar%3D|cambiar=/.test(decodeURIComponent(anon.url())), 'sin sesión: entra y vuelve al cambio');
  ok(dijo(await manda(anon, H, F1, D3.i, 840)) === 'Entra para seguir.', 'sin sesión: el servidor no cambia nada');
  for (const x of ['road', 'in', 'work']) { sql(`update operations set status_detail = '${x}' where number = '${F1}'`); if (!/ya no se puede cambiar/.test(dijo(await manda(m, H, F1, D3.i, 840)))) throw new Error('ASSERT cambió con status_detail ' + x); }
  ok(abiertas(F1) === 0 && cuando(F1) === `${D2.ymd} 08:00`, 'en camino, en la casa o trabajando: ya no cambia');
  await d.goto(B + `/n/${H}/visita?cambiar=${F1}`); await d.waitForURL(new RegExp(`/cita/${F1}`)); ok(true, 'y la página del cambio vuelve a Tu cita');
  sql(`update operations set status_detail = null, scheduled_at = least(now() + interval '30 minutes', ((now() at time zone '${TZ}')::date + time '23:59') at time zone '${TZ}') where number = '${F1}'`); /* hoy siempre: «Voy en camino» sale el mismo día, y a las 11:31 PM media hora más ya es mañana */ ok(dijo(await manda(m, H, F1, D3.i, 840)) === 'ok', 'F1 pide el cambio');
  await plomero.goto(B + `/panel/${H}/hoy?det=cita:${F1}`); await clic(det(plomero).getByRole('button', { name: /[Ee]n camino/ })); await hasta(() => op(F1, 'status_detail') === 'road', 'en camino'); ok(abiertas(F1) === 0, 'al salir hacia la casa, el cambio pedido se cierra');
  void tapa;

  console.log('D · Lo que no cambia de hora, y lo que sí');
  sql(`insert into service_requests (number, city_id, user_id, category_id, rubro, mode, form, respond_by) select 'Q-990001', 'hzl', '${MARISOL}', 'NEG-AUTO', 'auto', 'pq', '{"flota":{"n":4,"tipos":["c"],"cada":"mes"}}'::jsonb, now() + interval '1 day'`);
  sql(`insert into service_requests (number, city_id, user_id, category_id, rubro, mode, form, status, respond_by) select 'Q-990002', 'hzl', '${MARISOL}', 'NEG-AUTO', 'auto', 'tr', '{}'::jsonb, 'used', now() + interval '1 day'`);
  const NO = [['plan', cita({ biz: H, svc: 'Visita y diagnóstico', dia: D1, hm: '16:00', dur: 120, det: { k: 'plan', plan: 'PL-990001' } }), /Esta visita es de tu plan/], ['urgencia', cita({ biz: H, svc: 'Fuga o inundación', dia: D1, hm: '12:00', dur: 120, det: { k: 'emer', emer: { num: 'E-1' } } }), /Una urgencia no cambia de hora/],
    ['traslado', cita({ biz: T, dia: D1, hm: '16:00', dur: 120, det: { dom: true, w: 'dom', pre: { num: 'Q-990002', lo: 1, hi: 2 } } }), /recogen en un lugar y entregan en otro/], ['flota', cita({ biz: T, dia: D1, hm: '08:00', det: { pre: { num: 'Q-990001', lo: 1, hi: 2 } } }), /son varios vehículos/]];
  for (const [k, n, t] of NO) {
    await m.goto(B + `/cita/${n}`); await visE(m.locator('[data-pieza="no-cambia"]').getByText(t)); if (k === 'plan' || k === 'traslado') await foto(m, `no-${k}-m`);
    const boton = await vis(m.getByRole('button', { name: 'Cambiar hora' })), resp = dijo(await manda(m, k === 'plan' || k === 'urgencia' ? H : T, n, D3.i, 720)); await m.goto(B + `/n/${k === 'plan' || k === 'urgencia' ? H : T}/visita?cambiar=${n}`);
    ok(!boton && t.test(resp) && abiertas(n) === 0 && new RegExp(`/cita/${n}`).test(m.url()), `${k}: sin botón, con el porqué, y el servidor también lo niega`);
  }
  const W = cita({ biz: T, dia: D2, hm: '16:00', total: 0, det: { warr: 'H-1' } }); ok(dijo(await manda(m, T, W, D3.i, 960)) === 'ok' && abiertas(W) === 1 && op(W, 'total_cents') === '0', 'la visita de garantía sin cargo sí cambia, y sigue en $0');
  const S = cita({ biz: T, st: 'pending', dia: D2, hm: '17:00' }); sql(`update items set sell = false where id = ${item(T, 'Cambio de aceite')}`); ok(dijo(await manda(m, T, S, D3.i, 1020)) === 'ok' && cuando(S) === `${D3.ymd} 17:00`, 'un servicio que hoy ya no se vende sí se cambia en la cita ya hecha');
  sql(`update items set sell = true where id = ${item(T, 'Cambio de aceite')}; update booking_policies set auto_approve = true where business_id = '${T}'`);
  const I = cita({ biz: T, dia: D1, hm: '13:00' }); ok(dijo(await manda(m, T, I, D1.i, 780)) === 'Esa es la hora que ya tienes. Elige otra.', 'la misma hora no se pide'); ok(dijo(await manda(m, T, I, D1.i, 720)) === 'ok' && cuando(I) === `${D1.ymd} 12:00` && abiertas(I) === 0, 'si el negocio confirma al instante, cambia ya');
  sql(`update booking_policies set auto_approve = false where business_id = '${T}'; update business_members set takes_bookings = false where id = '${dueno(T)}'`);
  await m.goto(B + `/n/${T}/visita?cambiar=${I}`); await visE(caja(m).getByText(/ya no recibe citas en línea/)); await foto(m, 'sin-equipo-m'); ok(/ya no recibe citas/.test(dijo(await manda(m, T, I, D2.i, 720))), 'quien la tenía ya no recibe citas: lo dice y ofrece llamar o escribir');

  console.log('E · Cada botón de Tu cita, por rubro y estado');
  sql(`update business_members set takes_bookings = true where id = '${dueno(T)}'`);
  const SAL = 'centro-medico-quisqueya', PRO = sql(`select i.business_id from items i join businesses b on b.id = i.business_id where b.category_id = 'NEG-PRO' and i.module = 'svc' and i.sell and exists (select 1 from business_members x where x.business_id = b.id and x.kind = 'owner' and x.takes_bookings) order by i.id limit 1`);
  const uno = (b2) => sql(`select id || '|' || (name->>'es') from items where business_id = '${b2}' and module = 'svc' and sell and svc_opts = '[]'::jsonb order by id limit 1`).split('|');
  const RUB = [['belleza', BB, {}], ['salud', SAL, { rubro: 'salud', seguro: { kind: 'none', nombre: { es: 'Sin seguro', en: 'None' } }, precio: { es: '$80', en: '$80' } }], ['pro', PRO, { rubro: 'pro', modo: 'oficina', precio: { es: 'Gratis', en: 'Free' } }], ['auto', T, {}], ['hogar', H, {}]];
  const caidos = [];
  for (const [r, biz, det0] of RUB) {
    const [it, svc] = uno(biz), vistos = new Set(); let n = 0;
    for (const st of ['pending', 'confirmed', 'change_proposed', 'done', 'cancelled', 'expired', 'declined']) {
      const nueva = () => { const x = cita({ biz, st, dia: D4, hm: '10:00', item: it, svc, det: det0, dur: 30, ...(r === 'auto' || r === 'hogar' ? {} : { rubro: null }) });
        if (st === 'change_proposed') sql(`insert into change_proposals (operation_id, kind, proposed, side, respond_by) select id, 'time', '{"ymd":"${D4.ymd}","m":720}', 'business', now() + interval '1 hour' from operations where number = '${x}'`); return x; };
      let num = nueva(), base = B + `/cita/${num}`; await m.goto(base); await visE(m.locator('[data-screen-label="Cita · estado"]'));
      const nombres = await m.locator('[data-screen-label="APP-NEG-CITA · móvil"] :is(button, [role="button"])').evaluateAll((L) => L.map((x) => (x.getAttribute('aria-label') || x.textContent || '').trim()));
      for (let k = 0; k < nombres.length; k++) {
        if (/^No me siento seguro/.test(nombres[k])) { // abre su hoja aquí mismo (la prueba entera es hogar-confianza)
          if (m.url() !== base) { await m.goto(base); await visE(m.locator('[data-screen-label="Cita · estado"]')); }
          await m.locator('[data-screen-label="APP-NEG-CITA · móvil"] :is(button, [role="button"])').nth(k).click(); if (!await m.locator('[role="dialog"][data-screen-label="Cita · seguridad"]').first().waitFor({ timeout: 4000 }).then(() => true, () => false)) caidos.push(`${r}/${st}/${nombres[k]}: no abre su hoja`);
          await m.goto(base); await visE(m.locator('[data-screen-label="Cita · estado"]')); continue;
        }
        if (/^(Llamar|Cómo llegar|Al calendario|Aceptar|No, gracias|Cancelar)/.test(nombres[k])) continue; // no van a otra página de la app
        if (m.url() !== base) { await m.goto(base); await visE(m.locator('[data-screen-label="Cita · estado"]')); }
        await m.locator('[data-screen-label="APP-NEG-CITA · móvil"] :is(button, [role="button"])').nth(k).click(); await m.waitForURL((x) => x.href !== base, { timeout: 4000 }).catch(() => undefined);
        // H-3 · «No me siento seguro» no cambia de página: abre su hoja, y tiene que abrirla.
        if (m.url() === base && /^No me siento seguro/.test(nombres[k]) && await m.locator('[data-screen-label="Cita · seguridad"]').first().isVisible()) { vistos.add('No me siento seguro'); await m.goto(base); await visE(m.locator('[data-screen-label="Cita · estado"]')); continue; }
        if (m.url() === base) { if (!/Voy tarde/.test(nombres[k])) caidos.push(`${r}/${st}/${nombres[k]}: no lleva a ningún lado`); continue; }
        await m.waitForLoadState('networkidle').catch(() => undefined); n++; vistos.add(nombres[k]);
        const hay = await m.context().request.get(m.url()), txt = await m.locator('body').innerText();
        if (hay.status() >= 400 || /\b404\b|no encontramos esa página|no existe esta página/i.test(txt)) caidos.push(`${r}/${st}/${nombres[k]} → ${m.url().replace(B, '')} (${hay.status()})`);
        if (/^Cambiar/.test(nombres[k]) && !/cambiar=C-/.test(m.url())) caidos.push(`${r}/${st}/${nombres[k]}: no llegó a cambiar la hora (${m.url().replace(B, '')})`);
        // «Buscar otra» dice que no a la hora propuesta antes de salir: esa cita ya no es la misma, así que los demás botones se miran en otra igual.
        if (nombres[k] === 'Buscar otra') { sql(`update operations set status = 'cancelled' where number = '${num}'`); num = nueva(); base = B + `/cita/${num}`; }
      }
      sql(`update operations set status = 'cancelled' where number = '${num}'`);
    }
    // Que de verdad se hayan tocado (los botones del sistema no son <button>: sin esto la vuelta salía limpia sin mirar casi nada).
    const faltan = ['Mensaje', 'Buscar otra', 'Buscar otra hora', ...(r === 'pro' ? [] : ['Volver a reservar']), ...(['belleza', 'salud', 'auto', 'hogar'].includes(r) ? ['Cambiar', 'Cambiar hora'] : [])].filter((x) => !vistos.has(x));
    ok(!faltan.length, `${r}: se tocaron ${[...vistos].join(', ')}${faltan.length ? ` · FALTAN ${faltan.join(', ')}` : ''}`);
    ok(!caidos.length, `${r}: ${n} botones abren una página que existe${caidos.length ? ' · ' + caidos.join(' · ') : ''}`);
  }
  // Un enlace viejo a la página de Belleza con una cita de Auto u Hogar llega a donde se cambia.
  const V = cita({ biz: H, svc: 'Cambiar grifo', dur: 120, dia: D4, hm: '14:00' }); await m.goto(B + `/n/${H}/cita?cambiar=${V}`); await visE(caja(m).getByText(/Cambiando tu cita/)); ok(/\/visita\?cambiar=/.test(m.url()), 'el enlace viejo (/cita?cambiar=) lleva a la página que sí la cambia');

  console.log('F · Sin nadie que reciba visitas');
  sql(`update business_members set takes_bookings = false where id = '${dueno(T)}'`);
  for (const [p, n] of [[m, 'm'], [d, 'd']]) {
    await p.goto(B + `/n/${T}?tab=svc`); await visE(p.getByText('Cambio de aceite', { exact: true })); await foto(p, `ficha-sin-equipo-${n}`);
    ok(!(await vis(p.getByRole('button', { name: /^(Booking|Reservar)$/ }))) && !!(await vis(p.getByRole('button', { name: 'Llamar', exact: true }))), `la ficha no ofrece reservar y sí llamar (${n})`);
    await clic(p.getByText('Cambio de aceite', { exact: true })); const hj = p.locator('[data-screen-label="Servicio · opciones"]'); await visE(hj.getByRole('button', { name: 'Llamar al negocio' })); ok(!(await vis(hj.getByRole('button', { name: 'Elegir día y hora' }))), `la hoja del servicio dice «Llamar al negocio» (${n})`);
  }
  await m.goto(B + `/n/${T}/visita?s=${item(T, 'Diagnóstico con escáner')}`); ok(new RegExp(`/n/${T}\\?tab=svc`).test(m.url()), 'la reserva directa vuelve a la ficha');
  sql(`update business_members set takes_bookings = true where id = '${dueno(T)}'`); await m.goto(B + `/n/${T}?tab=svc`); ok(!!(await visE(m.getByRole('button', { name: /^(Booking|Reservar)$/ }))), 'con alguien que recibe, la ficha vuelve a ofrecer reservar');

  await m.goto(B + `/n/${H}/visita?cambiar=${V}`); await visE(caja(m).getByText(/Cambiando tu cita/)); ok((await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'teléfono sin scroll de lado');
  await m.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await m.goto(B + `/n/${H}/visita?cambiar=${V}`); ok(!!(await visE(caja(m).getByText(/Changing your booking for/))) && !!(await vis(caja(m).getByText('Change the window'))), 'en inglés, en inglés');
  ok(err.length === 0, 'sin errores en la consola: ' + err.join(' | '));
  await b.close(); limpiar(); console.log(`LISTO · ${bien} comprobaciones`);
})().catch(async (e) => { console.error('FALLO', e.message); for (const [i, p] of (globalThis.__p ?? []).entries()) await p.screenshot({ path: OUT + `vc-fallo-${i}.png` }).catch(() => undefined); try { limpiar(); } catch {} process.exit(1); });
