// DO-3 (S8) · El paciente cambia la hora de su cita de Doctores sin cancelarla (/n/{consultorio}/consulta?cambiar=C-…; lib/visitas-cambio.ts, CambiarHora.tsx).
//   A · pendiente: la misma solicitud con la hora nueva. B · confirmada: la pide, el consultorio acepta, rechaza o no contesta. C · confirma al instante: cambia ya.
//   D · permisos y carreras: cita ajena, sin sesión, dos a la vez, esperando por el seguro, en atención, quien la tenía sin licencia vigente.
// En todo: mismo seguro, precio, paciente, nota cifrada y persona; ningún cobro; los avisos, neutros. Uso: node pruebas/e2e/doc-cambiar.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, S = 'centro-medico-quisqueya', TZ = 'America/New_York';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let bien = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); bien++; console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const visE = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + l.page().url() + ' · ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 400)); };
const clic = async (l) => (await visE(l)).click();
const hasta = async (f, m) => { for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no pasó: ' + m); };
const U = (tel) => sql(`select id from users where phone = '+1${tel}'`);
const PAC = U('5705550122'), OTRA = U('5705550210');
// La base recién sembrada no trae ninguna licencia vigente en este consultorio: la prueba pone la suya y la quita al final.
sql(`delete from licenses where status_reason like 'prueba-doc-cambiar%'`);
sql(`insert into licenses (business_id, kind, title, status, city_id, member_id, checked_at, expires_on, status_reason) select '${S}', 'pac', '{"es":"Prueba","en":"Test"}', 'valid', 'hzl', id, clock_timestamp(), current_date + 365, 'prueba-doc-cambiar-base' from business_members where business_id = '${S}' and kind = 'staff' and status = 'active' and takes_bookings and show_on_page
  and not exists (select 1 from licenses l join business_members m on m.id = l.member_id where l.business_id = '${S}' and l.status = 'valid' and m.takes_bookings) order by id limit 1`);
const [MED, LIC] = sql(`select m.id || '|' || l.id from licenses l join business_members m on m.id = l.member_id where l.business_id = '${S}' and l.status = 'valid' and m.takes_bookings order by m.id limit 1`).split('|');
const SVC = sql(`select id || '|' || (name->>'es') from items where business_id = '${S}' and module = 'svc' and sell and removed_at is null and name->>'es' = 'Consulta de medicina general'`).split('|');
const DIAS = sql(`select k || '|' || ((now() at time zone '${TZ}')::date + k)::text from generate_series(3, 13) k where extract(dow from (now() at time zone '${TZ}')::date + k) between 1 and 5`).split('\n').map((x) => ({ i: Number(x.split('|')[0]), ymd: x.split('|')[1] }));
const [D1, D2, D3, D4] = DIAS;
const MIAS = `details->>'vc' = 'doc'`;
const POL = sql(`select auto_approve from booking_policies where business_id = '${S}'`); // '' = el consultorio no tiene fila propia (usa la de siempre)
const alInstante = (si) => sql(`insert into booking_policies (business_id, auto_approve) values ('${S}', ${si}) on conflict (business_id) do update set auto_approve = excluded.auto_approve`);
const limpiar = (fin = false) => sql(`set session_replication_role = replica;
  delete from notifications where ref_kind = 'appointment' and ref_id in (select number from operations where ${MIAS});
  delete from change_proposals where operation_id in (select id from operations where ${MIAS}); delete from op_private where operation_id in (select id from operations where ${MIAS});
  delete from operation_events where operation_id in (select id from operations where ${MIAS}); delete from operations where ${MIAS}; set session_replication_role = origin;
  ${POL ? `update booking_policies set auto_approve = ${POL === 't'} where business_id = '${S}'` : `delete from booking_policies where business_id = '${S}'`}; update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = current_date + 365 where id = '${LIC}'; delete from licenses where status_reason = 'prueba-doc-cambiar'${fin ? " or status_reason = 'prueba-doc-cambiar-base'" : ''};`);
const cita = ({ uid = PAC, st = 'confirmed', detail = null, dia = D1, hm = '10:00' } = {}) => {
  const num = `C-${sql(`select nextval('operations_appt_seq')`)}`;
  const D = { vc: 'doc', rubro: 'salud', svc: { es: SVC[1], en: 'General medicine visit' }, svcId: SVC[0], k: 'cons', sel: {}, opts: [], adds: [], sms: true, rec24: 'x', rec2: 'x', para: 'yo',
    seguro: { kind: 'medicaid', nombre: { es: 'Medicaid · UPMC for You', en: 'Medicaid · UPMC for You' }, acepta: true, last4: '4471' }, precio: { es: 'Tu copago', en: 'Your copay' } };
  sql(`with o as (insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, respond_by, confirmed_at, answered_at, client_key, is_test)
      values ('${num}', 'appointment', 'hzl', '${S}', '${uid}', '${MED}', '${st}', ${detail ? `'${detail}'` : 'null'}, ('${dia.ymd} ${hm}'::timestamp at time zone '${TZ}'), 20, 0, $j$${JSON.stringify(D)}$j$::jsonb, 8500, 8500, 0, 'local',
        ${st === 'pending' ? `now() + interval '60 minutes'` : 'null'}, ${st === 'confirmed' ? `now() - interval '1 hour'` : 'null'}, ${st === 'pending' ? 'null' : `now() - interval '1 hour'`}, gen_random_uuid(), true) returning id),
    p as (insert into op_private (operation_id, reason, note_enc) select id, 'chequeo', decode(repeat('0a', 40), 'hex') from o)
    insert into operation_events (operation_id, kind, actor, actor_id) select id, 'sent', 'user', '${uid}' from o;`);
  return num;
};
const op = (n, c) => sql(`select ${c} from operations where number = '${n}'`);
const cuando = (n) => op(n, `to_char(scheduled_at at time zone '${TZ}', 'YYYY-MM-DD HH24:MI')`);
// Todo lo que NO puede cambiar al mover la hora.
const fijo = (n) => sql(`select md5((o.details - 'rec24' - 'rec2')::text || o.member_id::text || o.total_cents || '|' || o.deposit_cents || o.pay_mode || o.duration_min || p.reason || encode(p.note_enc, 'hex')) || '|' || (select count(*) from payments y where y.operation_id = o.id) from operations o join op_private p on p.operation_id = o.id where o.number = '${n}'`);
const abiertas = (n) => Number(sql(`select count(*) from change_proposals p join operations o on o.id = p.operation_id where o.number = '${n}' and p.status = 'open'`));
const av = (tpl, n) => sql(`select body from notifications where tpl = '${tpl}' and ref_id = '${n}'`);
const NEUTRO = (t) => t && !/Quisqueya|Consulta|medicina|Marisol|Medicaid|UPMC|Dra\.|Yesenia/i.test(t);
const rot = (hm) => { const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

(async () => {
  limpiar();
  sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where business_id = '${S}' and status in ('pending', 'change_proposed', 'confirmed') and scheduled_at > now()`);
  alInstante(false);
  const b = await chromium.launch(); const err = [];
  const TEL = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, ESC = { viewport: { width: 1440, height: 900 } };
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); if (tel) await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const m = await abre('5705550122', TEL), d = await abre('5705550122', ESC), con = await abre('5705550244', ESC), otra = await abre('5705550210', TEL);
  globalThis.__p = [m, d, con, otra];
  const caja = (p) => p.locator(p.viewportSize().width < 1000 ? '[data-screen-label="Cambiar la hora · móvil"]' : '[data-screen-label="Cambiar la hora · desktop"]');
  const foto = (p, n) => p.screenshot({ path: OUT + `docc-${n}.png`, fullPage: !/panel/.test(n) });
  const hora = (p, hm) => caja(p).locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: new RegExp(`^${rot(hm)}$`) });
  const elegir = async (p, dia, hm) => {
    await clic(caja(p).getByRole('radio', { name: new RegExp(`(LUN|MAR|MIÉ|JUE|VIE) ${Number(dia.ymd.slice(8))}$`) }));
    await p.waitForTimeout(250); await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]')); await clic(hora(p, hm));
  };
  const pedirlo = async (p, num, boton, dia, hm, envio) => {
    await p.goto(B + `/cita/${num}`); await clic(p.getByRole('button', { name: boton, exact: true })); await p.waitForURL(/\/consulta\?cambiar=C-/);
    await elegir(p, dia, hm); await clic(caja(p).getByRole('button', { name: envio })); await p.waitForURL(new RegExp(`/cita/${num}`));
  };
  const det = con.locator('[data-screen-label="Panel v2 · detalle"]'), panel = async (n) => { await con.goto(B + `/panel/${S}/hoy?det=cita:${n}`); await visE(det.getByText(/pide cambiarla a/)); };

  console.log('A · Todavía sin confirmar');
  let accion = null; m.on('request', (r) => { if (r.method() === 'POST' && r.headers()['next-action'] && /cambiar=/.test(r.url()) && JSON.parse(r.postData() || '[]').length === 4) accion = r.headers()['next-action']; });
  const A = cita({ st: 'pending' }), fA = fijo(A), n0 = sql('select count(*) from operations');
  await m.goto(B + `/cita/${A}`); await clic(m.getByRole('button', { name: 'Cambiar', exact: true })); await m.waitForURL(/\/consulta\?cambiar=C-/);
  await visE(caja(m).getByText('Cambiando tu solicitud')); await visE(caja(m).getByText(/tu seguro, con quién es y lo que ya escribiste/)); ok(!!(await visE(hora(m, '10:00'))), 'su propia hora no sale ocupada');
  await elegir(m, D2, '14:00'); await foto(m, 'pend-elige-m'); await clic(caja(m).getByRole('button', { name: 'Cambiar a esta hora' })); await m.waitForURL(new RegExp(`/cita/${A}$`));
  ok(cuando(A) === `${D2.ymd} 14:00` && op(A, 'status') === 'pending' && abiertas(A) === 0, 'la misma solicitud, con la hora nueva');
  ok(fijo(A) === fA && sql('select count(*) from operations') === n0 && op(A, "details ? 'rec24'") === 'f', 'mismo seguro, precio, paciente, nota y persona; ningún cobro ni cita nueva; el recordatorio se vuelve a mandar');

  console.log('B · Confirmada: contesta el consultorio');
  const C = cita({ dia: D1, hm: '11:00' }), fC = fijo(C);
  await pedirlo(m, C, 'Cambiar hora', D2, '10:00', 'Pedir el cambio'); await visE(m.getByText(/Pediste cambiarla a/)); await foto(m, 'espera-m');
  ok(cuando(C) === `${D1.ymd} 11:00` && abiertas(C) === 1, 'queda pedida y la hora de antes sigue guardada');
  await hasta(() => av('biz_sal_chg', C), 'aviso al consultorio'); ok(NEUTRO(av('biz_sal_chg', C)) && !av('biz_cita_chg', C), `aviso al consultorio, neutro: «${av('biz_sal_chg', C)}»`);
  await clic(m.getByRole('button', { name: 'Cambiar hora' })); await visE(m.getByText('Ya pediste un cambio: espera la respuesta')); ok(true, 'no deja pedir otro encima');
  await panel(C); await con.waitForTimeout(700); await foto(con, 'panel-d'); await clic(det.getByRole('button', { name: 'Aceptar el cambio' })); await con.waitForTimeout(1500); await foto(con, 'panel-aceptar-d'); await hasta(() => cuando(C) === `${D2.ymd} 10:00`, 'acepta');
  ok(fijo(C) === fC && abiertas(C) === 0 && op(C, 'status') === 'confirmed', 'aceptada: hora nueva y todo lo demás igual');
  await hasta(() => av('sal_cita_chg_ok', C), 'aviso'); ok(NEUTRO(av('sal_cita_chg_ok', C)) && !av('cita_chg_ok', C), `aviso al paciente, neutro: «${av('sal_cita_chg_ok', C)}»`);
  await pedirlo(d, C, 'Cambiar hora', D3, '09:00', 'Pedir el cambio'); await panel(C); await clic(det.getByRole('button', { name: 'No se puede' })); await hasta(() => abiertas(C) === 0, 'rechaza');
  await hasta(() => av('sal_cita_chg_no', C), 'aviso'); ok(cuando(C) === `${D2.ymd} 10:00` && NEUTRO(av('sal_cita_chg_no', C)) && !av('cita_chg_no', C), `rechazada: sigue igual y el aviso es neutro: «${av('sal_cita_chg_no', C)}»`);
  await d.goto(B + `/n/${S}/consulta?cambiar=${C}`); await elegir(d, D3, '09:00'); await foto(d, 'elige-d'); await clic(caja(d).getByRole('button', { name: 'Pedir el cambio' })); await d.waitForURL(/\/cita\//);
  sql(`update change_proposals set respond_by = now() - interval '1 minute' where status = 'open' and operation_id = (select id from operations where number = '${C}')`);
  await d.goto(B + `/cita/${C}`); await hasta(() => abiertas(C) === 0, 'vence'); ok(cuando(C) === `${D2.ymd} 10:00` && op(C, 'status') === 'confirmed', 'sin respuesta: la cita sigue a su hora');

  console.log('C · Confirma al instante');
  alInstante(true);
  await pedirlo(d, C, 'Cambiar hora', D3, '11:00', 'Cambiar a esta hora'); ok(cuando(C) === `${D3.ymd} 11:00` && abiertas(C) === 0 && fijo(C) === fC, 'cambia ya, sin preguntar');
  alInstante(false);

  console.log('D · Permisos y carreras');
  ok(!!accion, 'la acción del servidor quedó anotada para repetirla');
  const manda = async (p, num, i, min) => { const t = await (await p.context().request.post(`${B}/n/${S}/consulta?cambiar=${num}`, { headers: { 'next-action': accion, 'content-type': 'text/plain;charset=UTF-8', origin: B, accept: 'text/x-component' }, data: JSON.stringify([S, num, i, min]) })).text(); return /"ok":true/.test(t) ? 'ok' : (/"es":"([^"]+)"/.exec(t) ?? [])[1] ?? t.slice(0, 200); };
  const E1 = cita({ dia: D3, hm: '15:00' }), dos = await Promise.all([manda(m, E1, D4.i, 600), manda(d, E1, D4.i, 660)]);
  ok(abiertas(E1) === 1 && dos.filter((x) => x === 'ok').length === 1, 'dos cambios a la vez: queda uno solo');
  const P1 = cita({ st: 'pending', dia: D3, hm: '09:00' }), P2 = cita({ uid: OTRA, st: 'pending', dia: D3, hm: '12:00' }), cruz = await Promise.all([manda(m, P1, D4.i, 900), manda(otra, P2, D4.i, 900)]);
  ok(cruz.filter((x) => x === 'ok').length === 1 && cruz.some((x) => /ya no está libre/.test(x)), 'dos personas a la misma hora con el mismo doctor: solo una la toma');
  const F = cita({ dia: D1, hm: '15:00' });
  ok(/ya no se puede cambiar/.test(await manda(otra, F, D4.i, 780)), 'cita ajena: el servidor no la toca'); await otra.goto(B + `/n/${S}/consulta?cambiar=${F}`); ok(!(await vis(caja(otra))) && !(await vis(otra.getByText(SVC[1]))), 'cita ajena: su pantalla no abre ni dice qué es');
  const anon = await abre(null, TEL); await anon.goto(B + `/n/${S}/consulta?cambiar=${F}`); ok(/\/entrar/.test(anon.url()) && /cambiar=/.test(decodeURIComponent(anon.url())) && (await manda(anon, F, D4.i, 780)) === 'Entra para seguir.', 'sin sesión: entra y vuelve; el servidor no cambia nada');
  const G = cita({ st: 'pending', detail: 'seg', dia: D1, hm: '16:00' }); await m.goto(B + `/cita/${G}`); await visE(m.locator('[data-screen-label="Cita · estado"]'));
  ok(!(await vis(m.getByRole('button', { name: /^Cambiar( hora)?$/ }))) && /ya no se puede cambiar/.test(await manda(m, G, D4.i, 780)), 'mientras elige qué hacer con su seguro no se cambia la hora');
  sql(`update operations set status_detail = 'in' where number = '${F}'`); ok(/ya no se puede cambiar/.test(await manda(m, F, D4.i, 780)), 'ya en atención: no cambia'); sql(`update operations set status_detail = null where number = '${F}'`);
  ok((await manda(m, F, D4.i, 780)) === 'ok', 'pedida de nuevo');
  // Con otra persona con licencia vigente: la regla de «solo quien la tiene» sigue activa.
  sql(`insert into licenses (business_id, kind, title, status, city_id, member_id, checked_at, expires_on, status_reason) select '${S}', 'pac', '{"es":"Prueba","en":"Test"}', 'valid', 'hzl', id, clock_timestamp(), current_date + 365, 'prueba-doc-cambiar' from business_members where business_id = '${S}' and kind = 'staff' and status = 'active' and id <> '${MED}' and not exists (select 1 from licenses l where l.member_id = business_members.id and l.status = 'valid') order by id limit 1`);
  ok(Number(sql(`select count(distinct member_id) from licenses where business_id = '${S}' and member_id <> '${MED}' and status = 'valid'`)) > 0, 'hay otra persona con licencia en el consultorio');
  await panel(F); sql(`update licenses set status = 'expired' where id = '${LIC}'`); await clic(det.getByRole('button', { name: 'Aceptar el cambio' })); await visE(con.getByText(/no tiene su licencia al día para esa fecha/)); ok(cuando(F) === `${D1.ymd} 15:00` && abiertas(F) === 1, 'quien la tenía ya no puede tomarla: el consultorio no la mueve');
  const H = cita({ dia: D2, hm: '16:00' }); await m.goto(B + `/n/${S}/consulta?cambiar=${H}`); await visE(caja(m).getByText(/ya no recibe citas en línea/)); await foto(m, 'sin-persona-m'); ok(/ya no recibe citas/.test(await manda(m, H, D4.i, 840)), 'y el paciente ve que tiene que llamar o escribir');
  sql(`update licenses set status = 'valid' where id = '${LIC}'`);
  // S-58 · Su licencia vale hoy y vence antes del día al que se quiere mover: hasta ese día sí, después no. Ni en la pantalla, ni en el servidor, ni al aceptar.
  const V1 = cita({ dia: D1, hm: '11:00' }), V2 = cita({ dia: D1, hm: '11:30' }); ok((await manda(m, V2, D4.i, 690)) === 'ok', 'con la licencia al día, cualquier día');
  sql(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = '${D2.ymd}' where id = '${LIC}'`);
  await m.goto(B + `/n/${S}/consulta?cambiar=${V1}`); await visE(caja(m).getByRole('radio', { name: new RegExp(` ${Number(D2.ymd.slice(8))}$`) }));
  const apagado = async (d) => (await (await visE(caja(m).getByRole('radio', { name: new RegExp(`(LUN|MAR|MIÉ|JUE|VIE) ${Number(d.ymd.slice(8))}`) }))).getAttribute('aria-disabled')) === 'true';
  ok(!(await apagado(D2)) && await apagado(D4), 'la licencia vence: ese día todavía se ofrece, los de después no'); await foto(m, 'licencia-vence-m');
  const rV = await manda(m, V1, D4.i, 660); ok(rV !== 'ok' && abiertas(V1) === 0, 'y el servidor tampoco lo toma: ' + rV);
  await panel(V2); await clic(det.getByRole('button', { name: 'Aceptar el cambio' })); await visE(con.getByText(/no tiene su licencia al día para esa fecha/)); ok(cuando(V2) === `${D1.ymd} 11:30`, 'un cambio pedido antes a un día sin licencia no se acepta');
  ok((await manda(m, V1, D2.i, 660)) === 'ok', 'a un día en que vale, sí');
  sql(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = current_date + 365 where id = '${LIC}'`);

  await m.goto(B + `/n/${S}/cita?cambiar=${H}`); await visE(caja(m).getByText(/Cambiando tu cita/)); ok(/\/consulta\?cambiar=/.test(m.url()), 'el enlace de la reserva de Belleza lleva a la de Doctores');
  ok((await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'teléfono sin scroll de lado');
  await m.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await m.goto(B + `/n/${S}/consulta?cambiar=${H}`); await visE(caja(m).getByText(/Changing your booking for/)); await visE(caja(m).getByText(/Changing it costs nothing/)); await foto(m, 'en-m'); ok(true, 'en inglés, en inglés');
  ok(err.length === 0, 'sin errores en la consola: ' + err.join(' | '));
  await b.close(); limpiar(true); console.log(`LISTO · ${bien} comprobaciones`);
})().catch(async (e) => { console.error('FALLO', e.message); for (const [i, p] of (globalThis.__p ?? []).entries()) await p.screenshot({ path: OUT + `docc-fallo-${i}.png` }).catch(() => undefined); try { limpiar(true); } catch {} process.exit(1); });
