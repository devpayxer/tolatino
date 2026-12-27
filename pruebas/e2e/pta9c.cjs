// 9a · Panel › Eventos › Puerta (paso 7 del plan, pantallas 36 a 41 de /diseno-puerta) conectado a lo real, de punta a punta con el navegador (escritorio 1360 y
// teléfono 390): las cinco pestañas del modo puerta del panel (Porteros y reglas · En vivo · Historial · Mesas · Cierre) contra la base de pruebas.
//   1 · Reglas: el freno al 100 % viene encendido de fábrica y se apaga y se enciende; el aviso al 90 %; la hora de cerrar; lo que se entrega a las mesas (crear y apagar).
//   2 · Invitar un portero (código de 7 días, el teléfono no está en claro).
//   3 · Subir el aforo pide motivo y queda en el registro (antes y después); con el freno, nadie pasa del aforo; subirlo deja entrar.
//   4 · El monitor en vivo: las cifras de la pantalla son las de la base (adentro, entraron, rechazados, por puerta); la alerta de aforo.
//   5 · Una incidencia: escalarla a To'Latino (con motivo); el mensaje de To'Latino se ve y la nota interna NUNCA; responder.
//   6 · El historial: cada escaneo, paginado por cursor (escritorio: tabla densa; teléfono: «Ver más»), filtro de rechazados; no se edita.
//   7 · Las mesas: llegada y entregas desde el panel (la base lo anota como del negocio).
//   8 · Exportar CSV (asistencia, cierre, historial): sin teléfonos ni correos ni montos; cada descarga queda en door_exports.
//   9 · Revocar un teléfono: la sesión queda revocada con quién y por qué; no escanea más.
//  10 · Otro negocio no lee ni cambia nada de este evento (las acciones del panel repetidas con otra cuenta).
// Deja los datos como estaban (eventos cancelados, boletos anulados, sesiones cerradas, porteros quitados; lo de solo inserción queda).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { exec } = require('child_process'); const crypto = require('crypto'); const fs = require('fs');
const { S, B, sql, sqlErr, api, entrar, uid, firmar } = require('../lib/g6-comun.cjs');
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const RUN = Date.now().toString(36), TAG = `[p9c ${RUN}]`;
const C1 = '5705550122', C2 = '5705550299', C3 = '5705550288', TERRAZA = '5705550366', ADM = '5705550199';
const P1 = '5705550571', P2 = '5705550572', P3 = '5705550573', PINV = '5705550574';
const NEG = 'la-terraza-night', PAR = 'parroquia-santa-maria';
const uuid = () => crypto.randomUUID();
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const noContiene = async (p, t, ms = 2500) => { await new Promise((r) => setTimeout(r, ms)); return !(await texto(p)).includes(t); };
const btn = (p, t) => p.locator('button, [role="button"]', { hasText: t });
const cifra = async (p, k) => { const m = new RegExp(k + ' (\\d+)').exec(await texto(p)); return m ? Number(m[1]) : null; };
const acciones = [];
const espiar = (p) => p.on('request', (r) => { const a = r.headers()['next-action']; if (a && r.method() === 'POST') acciones.push({ url: r.url(), a, body: r.postData() || '' }); });
const accion = (re) => [...acciones].reverse().find((x) => re.test(x.body));
const repetir = async (ctx, cap, body) => (await (await ctx.request.post(cap.url, { headers: { 'next-action': cap.a, 'content-type': 'text/plain;charset=UTF-8', origin: B, accept: 'text/x-component' }, data: body ?? cap.body })).text());
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const OUT = S + '/cap/';

(async () => {
  const t0 = Date.now();
  const ADMID = uid(ADM), TERID = uid(TERRAZA), PARID = sql(`select user_id from business_members where business_id = '${PAR}' and kind = 'owner' and status = 'active' limit 1`);
  const PARTEL = sql(`select substr(phone, 3) from users where id = '${PARID}'`);
  for (const [tel, a, b] of [[P1, 'Fer', 'Portera'], [P2, 'Gus', 'Portero'], [P3, 'Hilda', 'Ajena']]) sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id) values ('+1${tel}', now(), '${a}', '${b}', 'hzl') on conflict (phone) do nothing`);
  const U1 = uid(P1), U2 = uid(P2), U3 = uid(P3);
  const limpiar = () => {
    sql(`update door_revoked_devices set lifted_at = clock_timestamp(), lifted_kind = 'business' where lifted_at is null and business_id = '${NEG}'`); // S-67 · un teléfono revocado sigue fuera hasta que se permite: la siguiente prueba usa las mismas cuentas
    sql(`update door_staff set status = 'removed', removed_at = now(), removed_reason = 'prueba', invite_code = null where status <> 'removed' and phone_last4 in ('${P1.slice(-4)}', '${P2.slice(-4)}', '${P3.slice(-4)}', '${PINV.slice(-4)}')`);
    sql(`update door_sessions set ended_at = now(), ended_by = 'system' where ended_at is null and event_id in (select id from events where title->>'es' like '%[p9c %')`);
    sql(`update tickets set status = 'void', void_reason = 'prueba' where status in ('valid', 'used') and event_id in (select id from events where title->>'es' like '%[p9c %')`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where title->>'es' like '%[p9c %' and status <> 'cancelled'`);
  };
  limpiar();
  // el tope diario de invitaciones cuenta lo creado en 24 h (la base no deja cambiar fechas): se sube para esta prueba y se devuelve al final
  sql(`insert into platform_config (key, value, updated_by) values ('puerta_invitar_dia_max', '100', '${ADMID}') on conflict (key) do update set value = excluded.value`);
  const portero = (tel, nombre, u, biz, eventos) => {
    const id = sql(`insert into door_staff (business_id, city_id, display_name, phone_enc, phone_hash, phone_last4, invite_code, invite_expires_at, scope, event_ids)
      values ('${biz}', 'hzl', '${nombre}', '\\x00'::bytea, encode(sha256('${RUN}${tel}'::bytea), 'hex'), '${tel.slice(-4)}', '${crypto.randomBytes(6).map((x) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.charCodeAt(x % 32)).toString()}', now() + interval '7 days',
              '${eventos ? 'events' : 'all'}', '{${eventos ?? ''}}') returning id`).split('\n')[0];
    sql(`update door_staff set status = 'active', user_id = '${u}', accepted_at = now(), invite_code = null, invite_expires_at = null where id = ${id}`);
    return id;
  };
  const HNY = Number(sql(`select extract(hour from now() at time zone 'America/New_York')::int * 60 + extract(minute from now() at time zone 'America/New_York')::int`));
  const H0 = Math.min(1320, HNY + 60);
  const evento = (biz, titulo, o = {}) => {
    const tk = JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 60, off: false }]);
    const mt = JSON.stringify(o.mesas ?? []);
    const id = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, rsvp_capacity, party_max, kind, span_days, day_cap)
      values ('', 'hzl', '${biz}', 'noche', '{"es":"${titulo} ${TAG}","en":"${titulo} ${TAG}"}', (now() at time zone 'America/New_York')::date, ${H0}, ${H0 + 180}, 'tickets', 'live', now(), now(), '${ADMID}', 0, '${ADMID}', 0,
              '${tk}'::jsonb, '${mt}'::jsonb, 0, 1, 'single', 1, 0) returning id`).split('\n')[0];
    sql(`select evt_sincronizar_fechas(${id})`);
    sql(`update event_dates d set starts_at = d.starts_at + x.delta, doors_at = d.doors_at + x.delta, ends_at = d.ends_at + x.delta
      from (select (now() + interval '60 minutes') - min(starts_at) as delta from event_dates where event_id = ${id}) x where d.event_id = ${id}`);
    return id;
  };
  const fecha = (id) => sql(`select id from event_dates where event_id = ${id} and status = 'scheduled' order by starts_at limit 1`);
  const boleto = (eid, fid, tel, o = {}) => {
    const u = uid(tel);
    const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, confirmed_at, client_key, is_test, pay_status)
      select 'B-' || nextval('ticket_order_seq'), 'tickets', e.city_id, e.business_id, '${u}', 'confirmed', jsonb_build_object('event_id', e.id::text, 'event_date_id', '${fid}'), 1500, 1500, 'app', now(), gen_random_uuid(), true, 'captured'
        from events e where e.id = ${eid} returning id`).split('\n')[0];
    if (o.mesa) {
      const mt = sql(`select id || '|' || seats from event_tables where event_id = ${eid} and cfg_key = '${o.mesa}'`).split('|');
      sql(`update table_stock set sold_n = sold_n + 1 where table_id = ${mt[0]} and event_date_id = ${fid}`);
      return sql(`insert into tickets (event_date_id, event_id, city_id, table_id, operation_id, holder_user_id, holder_name, admits, kind, price_cents, fee_cents) values (${fid}, ${eid}, 'hzl', ${mt[0]}, ${op}, '${u}', ${o.nombre ? `'${o.nombre}'` : 'null'}, ${mt[1]}, 'paid', 4000, 300) returning id`).split('\n')[0];
    }
    const tt = sql(`select id from ticket_types where event_id = ${eid} and cfg_key = 'gen'`);
    sql(`update ticket_stock set sold_n = sold_n + 1 where ticket_type_id = ${tt} and event_date_id = ${fid}`);
    return sql(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, holder_name, admits, kind, price_cents, fee_cents)
      values (${fid}, ${eid}, 'hzl', ${tt}, ${op}, '${u}', ${o.nombre ? `'${o.nombre}'` : 'null'}, ${o.admits ?? 1}, 'paid', 1500, 175) returning id`).split('\n')[0];
  };
  const qrDe = (tid) => { const [f, v, a] = sql(`select event_date_id || '|' || qr_ver || '|' || admits from tickets where id = ${tid}`).split('|'); return firmar(tid, f, Number(v), Number(a)); };
  const sesion = (fid, staff, u, puerta) => sql(`insert into door_sessions (event_date_id, event_id, business_id, city_id, door_staff_id, user_id, door_name) select d.id, d.event_id, e.business_id, d.city_id, ${staff}, '${u}', '${puerta}'
    from event_dates d join events e on e.id = d.event_id where d.id = ${fid} returning id`).split('\n')[0];
  const br = await chromium.launch();
  const err = [];
  const ctx = async (w, h, tel) => { const c = await br.newContext({ viewport: { width: w, height: h }, acceptDownloads: true }); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); p.on('dialog', (d) => d.accept()); espiar(p); if (tel) await entrar(p, tel); return { c, p }; };
  const qr = (p, s, q, o = {}) => api(p, '/api/puerta/escanear', { sesion: s, tipo: 'qr', qr: q, id: o.id ?? uuid(), at: Date.now(), dir: 'in' });
  const URL_ = (eid, fid, tab) => `${B}/panel/${NEG}/eventos?det=door:${eid}@${fid}${tab ? '.' + tab : ''}`;
  const admNota = (inc, tipo, texto) => sql(`select puerta_incidencia_nota(${inc}, '${ADMID}', '${tipo}', '${texto}')`);
  try {
    // ── Preparación: un evento de La Terraza con dos puertas abiertas (Principal y VIP), una mesa VIP y 56 boletos con nombre ──
    const EV = evento(NEG, 'Puerta del panel', { mesas: [{ id: 'vip', z: { es: 'Mesa · VIP', en: 'Table · VIP' }, seats: 4, min: 12000, dep: 4000, cap: 3 }] }), F = fecha(EV);
    const ST1 = portero(P1, 'Fer Portera', U1, NEG), ST2 = portero(P2, 'Gus Portero', U2, NEG);
    const SA = sesion(F, ST1, U1, 'Principal'), SB = sesion(F, ST2, U2, 'VIP');
    const T = []; for (let i = 0; i < 56; i++) T.push(boleto(EV, F, [C1, C2, C3][i % 3], { nombre: `Z${String(i).padStart(2, '0')} Tester` }));
    const TM = boleto(EV, F, C2, { mesa: 'vip', nombre: 'Marisol Peña' });
    const { c: ca, p: a1 } = await ctx(390, 844, P1), { c: cb, p: a2 } = await ctx(390, 844, P2);
    const { c: cm, p: pm } = await ctx(390, 844, TERRAZA), { c: cd, p: pd } = await ctx(1360, 900, TERRAZA);
    ok(!!EV && !!F && !!SA && !!SB && sql(`select count(*) from door_sessions where id in (${SA}, ${SB}) and ended_at is null`) === '2', 'preparación: evento, fecha, dos puertas abiertas (Principal y VIP), 56 boletos y una mesa VIP');

    // ── 1 · Reglas ──
    await pd.goto(URL_(EV, F, 'reglas'));
    ok(await contiene(pd, 'Avisarme al 90 % del aforo', 25000) && await contiene(pd, 'Detener la entrada al 100 %') && await contiene(pd, 'PORTEROS · ESCANEAN EN LA PUERTA') && await contiene(pd, 'MESAS · LO QUE SE ENTREGA EN LA PUERTA'), '1 · «Porteros y reglas»: porteros, reglas (aviso al 90 %, freno al 100 %), hora de cerrar y lo que se entrega');
    const freno = pd.getByRole('switch', { name: 'Detener la entrada al 100 %' });
    ok(sql(`select count(*) from event_door_rules where event_id = ${EV}`) === '0' && (await freno.getAttribute('aria-checked')) === 'true', '1 · el freno al 100 % viene ENCENDIDO de fábrica (sin reglas guardadas, el interruptor está encendido)');
    await freno.click();
    ok(await espera(async () => sql(`select capacity_stop from event_door_rules where event_id = ${EV}`) === 'f'), '1 · apagar el freno: queda en la base');
    ok(await espera(async () => sql(`select count(*) from audit_entries where action = 'puerta.reglas' and target_id = '${EV}' and (after->>'freno')::boolean = false`) === '1'), '1 · y queda en el registro del negocio (antes y después, en la misma transacción)');
    await pd.getByRole('switch', { name: 'Detener la entrada al 100 %' }).click();
    ok(await espera(async () => sql(`select capacity_stop from event_door_rules where event_id = ${EV}`) === 't'), '1 · encender el freno otra vez');
    await pd.getByRole('switch', { name: /Avisarme al 90 %/ }).click();
    ok(await espera(async () => sql(`select capacity_alert || '|' || capacity_alert_pct from event_door_rules where event_id = ${EV}`) === 'false|90') && await contiene(pd, 'Apagado: sin push ni aviso ámbar'),
      '1 · apagar «Avisarme al 90 %» lo APAGA en la base (capacity_alert = false; el 90 % queda para cuando se encienda) y la pantalla lo dice');
    ok(await espera(async () => sql(`select count(*) from audit_entries where action = 'puerta.reglas' and target_id = '${EV}' and after ? 'aviso' and after->>'aviso' is null`) === '1'), '1 · y queda en el registro (aviso: apagado)');
    await pd.getByRole('switch', { name: /Avisarme al 90 %/ }).click();
    ok(await espera(async () => sql(`select capacity_alert || '|' || capacity_alert_pct from event_door_rules where event_id = ${EV}`) === 'true|90') && await contiene(pd, 'Push a ti y aviso ámbar en cada puerta'), '1 · encenderlo: vuelve al 90 % (push al dueño y ámbar en la puerta)');
    await clic(pd.locator('xpath=//*[@role="button" and normalize-space()="2 h después"]'));
    ok(await espera(async () => sql(`select door_close_after_min from events where id = ${EV}`) === '120') && sql(`select coalesce(door_close_at::text, 'nada') from event_door_rules where event_id = ${EV}`) === 'nada' && await contiene(pd, '2 h después · '), '1 · «2 h después»: la hora de cerrar vale 120 minutos y la pantalla dice la hora');
    // Revisión del Super Admin · Guardar la reentrada (u otra regla que no es la hora de cerrar) CONSERVA la hora fija de cerrar (door_close_at, de las
    // reglas de aforo); antes cada guardado la borraba.
    sql(`select puerta_reglas_poner(r.event_id, r.business_id, (select user_id from business_members where business_id = '${NEG}' and kind = 'owner' and status = 'active' limit 1),
      r.capacity, r.capacity_alert_pct, r.capacity_stop, '03:00'::time, 'cierre fijo de la prueba', r.capacity_alert) from event_door_rules r where r.event_id = ${EV}`);
    const reent0 = sql(`select reentry from events where id = ${EV}`);
    await pd.reload(); await contiene(pd, 'Se puede salir y volver a entrar', 25000);
    await pd.getByRole('switch', { name: 'Se puede salir y volver a entrar' }).click();
    ok(await espera(async () => sql(`select reentry from events where id = ${EV}`) !== reent0) && sql(`select coalesce(door_close_at::text, 'nada') from event_door_rules where event_id = ${EV}`) === '03:00:00',
      '1 · guardar la reentrada conserva la hora fija de cerrar (door_close_at)');
    await pd.getByRole('switch', { name: 'Se puede salir y volver a entrar' }).click();
    ok(await espera(async () => sql(`select reentry from events where id = ${EV}`) === reent0) && sql(`select coalesce(door_close_at::text, 'nada') from event_door_rules where event_id = ${EV}`) === '03:00:00', '1 · y volver a dejarla como estaba, también');
    sql(`select puerta_reglas_poner(r.event_id, r.business_id, (select user_id from business_members where business_id = '${NEG}' and kind = 'owner' and status = 'active' limit 1),
      r.capacity, r.capacity_alert_pct, r.capacity_stop, null, 'sin cierre fijo', r.capacity_alert) from event_door_rules r where r.event_id = ${EV}`);
    await clic(pd.locator('xpath=//span[normalize-space()="MESAS · LO QUE SE ENTREGA EN LA PUERTA"]/following-sibling::span[@role="button"]'));
    await (await vis(pd.getByLabel('NOMBRE EN ESPAÑOL'))).fill('Pulsera VIP');
    await (await vis(pd.getByLabel('NOMBRE EN INGLÉS · OPCIONAL'))).fill('VIP wristband');
    await btn(pd, /^Agregar$/).last().click();
    ok(await espera(async () => sql(`select (name->>'es') || '|' || (name->>'en') || '|' || per || '|' || qty || '|' || status from event_handout_types where event_id = ${EV}`) === 'Pulsera VIP|VIP wristband|persona|1|active'), '1 · agregar «Pulsera VIP» (una por persona): queda activa');
    const ENTREGA = sql(`select id from event_handout_types where event_id = ${EV}`);
    await pd.getByRole('switch', { name: 'Pulsera VIP' }).click();
    ok(await espera(async () => sql(`select status from event_handout_types where id = ${ENTREGA}`) === 'inactive') && sql(`select count(*) from event_handout_types where id = ${ENTREGA}`) === '1', '1 · apagar lo que se entrega: queda «inactive» (nunca se borra)');
    await pd.getByRole('switch', { name: 'Pulsera VIP' }).click();
    ok(await espera(async () => sql(`select status from event_handout_types where id = ${ENTREGA}`) === 'active'), '1 · y se vuelve a encender');

    // ── 2 · Invitar un portero ──
    await clic(pd.locator('xpath=//span[normalize-space()="PORTEROS · ESCANEAN EN LA PUERTA"]/following-sibling::span[@role="button"]'));
    await (await vis(pd.getByLabel('NOMBRE DEL PORTERO'))).fill('Daniela Reyes');
    await (await vis(pd.getByLabel('SU TELÉFONO · CON ÉL ENTRA A LA PUERTA'))).fill(PINV);
    await clic(btn(pd, /^Invitar$/));
    ok(await contiene(pd, 'le llegó por SMS. Vale 7 días') && await contiene(pd, 'INVITADO'), '2 · invitar a Daniela: la pantalla da el código de 7 días y la muestra como INVITADA');
    const K = /Código ([A-Z0-9]{6}): le llegó por SMS/.exec(await texto(pd))?.[1];
    ok(K && sql(`select status || '|' || scope || '|' || event_ids::text || '|' || phone_last4 from door_staff where invite_code = '${K}'`) === `invited|events|{${EV}}|${PINV.slice(-4)}`, `2 · la base: invitada solo a este evento, con «··${PINV.slice(-4)}» y el código ${K}`);
    ok(sql(`select count(*) from door_staff where invite_code = '${K}' and position('${PINV}' in encode(phone_enc, 'escape')) = 0`) === '1', '2 · el teléfono del portero no está en claro en la base');
    // «Mandar el código otra vez» (pantalla 36): el mismo código si sigue vigente, uno nuevo si venció; por el mismo canal de la invitación, sin el teléfono en
    // la pantalla ni en el registro, con tope por portero y día (la base).
    const DS = sql(`select id from door_staff where invite_code = '${K}'`);
    // Se espera: un toque en el mismo sitio antes de 600 ms, con la fila ya cambiada (dice el código nuevo), cuenta como rebote (toqueDeRebote, packages/ui › Bloques); y la lista se vuelve a dibujar tras cada acción: un clic en ese instante se pierde. Con 1500 ms, las dos.
    const reenviar = async () => { await pd.waitForTimeout(1500); await clic(pd.locator(`xpath=//*[text()[contains(., "Daniela Reyes")]]/ancestor::*[.//*[normalize-space()="Mandar el código otra vez"]][1]//*[normalize-space()="Mandar el código otra vez"]`)); };
    const sms = () => Number(sql(`select count(*) from phone_messages where tpl = 'puerta_invitado' and ref_kind = 'door_staff' and ref_id = '${DS}'`));
    ok(await espera(() => sms() >= 1), 'el SMS de la invitación salió (después de responder)');
    const sms0 = sms();
    await reenviar();
    ok(await espera(async () => sql(`select count(*) || '|' || bool_or(renewed) from door_staff_resends where door_staff_id = ${DS}`) === '1|false') && sql(`select invite_code from door_staff where id = ${DS}`) === K && await contiene(pd, `Código ${K}`) && await espera(() => sms() === sms0 + 1),
      `2 · «Mandar el código otra vez»: el mismo código (${K}, sigue vigente) le llega otra vez por el canal de la invitación; el reenvío queda anotado`);
    const audR = sql(`select after::text from audit_entries where action = 'puerta.reenviar' and target_id = '${NEG}' and after->>'portero' = '${DS}' order by id desc limit 1`);
    ok(audR.includes(`··${PINV.slice(-4)}`) && !audR.includes(PINV) && !(await texto(pd)).includes(PINV) && !(await pd.content()).includes(PINV), '2 · el registro dice «··' + PINV.slice(-4) + '» y nunca el teléfono; tampoco la pantalla ni el HTML');
    sql(`update door_staff set invite_expires_at = now() - interval '1 minute' where id = ${DS}`);
    await reenviar();
    ok(await espera(async () => sql(`select count(*) filter (where renewed) from door_staff_resends where door_staff_id = ${DS}`) === '1'), '2 · con el código vencido, el reenvío da uno NUEVO');
    const K2 = sql(`select invite_code || '|' || (invite_expires_at > now() + interval '6 days') from door_staff where id = ${DS}`).split('|');
    ok(K2[0] !== K && K2[1] === 'true' && await contiene(pd, `Código ${K2[0]}`) && await espera(() => sms() === sms0 + 2), `2 · el código nuevo (${K2[0]}) vale 7 días y es el que llega y el que muestra la pantalla`);
    await reenviar();
    ok(await espera(async () => sql(`select count(*) from door_staff_resends where door_staff_id = ${DS}`) === '3'), '2 · el tercer reenvío del día');
    await reenviar();
    ok(await espera(() => sms() === sms0 + 3), 'y su SMS salió');
    ok(await contiene(pd, 'Ya le mandaste el código varias veces hoy') && sql(`select count(*) from door_staff_resends where door_staff_id = ${DS}`) === '3' && sms() === sms0 + 3, '2 · el cuarto choca con el tope del día (3, Configuración › Eventos): no sale ningún SMS más');
    ok(sqlErr(`update door_staff_resends set renewed = true where door_staff_id = ${DS}`).length > 0 && sqlErr(`delete from door_staff_resends where door_staff_id = ${DS}`).length > 0, '2 · los reenvíos no se cambian ni se borran');
    ok(/no está invitado/.test(sqlErr(`insert into door_staff_resends (door_staff_id, business_id, city_id, by_user) values (${ST1}, '${NEG}', '', '${TERID}')`)) && /no está invitado/.test(sqlErr(`insert into door_staff_resends (door_staff_id, business_id, city_id, by_user) values (${DS}, '${PAR}', '', '${PARID}')`)),
      '2 · la base no anota un reenvío a un portero ya activo ni a uno de otro negocio');
    await pd.screenshot({ path: OUT + 'pt7-reglas-1360.png', fullPage: true });

    // ── Datos para el monitor: 56 entradas por las dos puertas, un QR falso (rechazado) y un repetido ──
    for (let i = 0; i < 56; i++) { const r = await qr(i % 2 ? a2 : a1, i % 2 ? SB : SA, qrDe(T[i])); if (r.v?.res !== 'valid') throw new Error('escaneo ' + i + ': ' + JSON.stringify(r)); }
    const falso = await qr(a1, SA, 'TL1.00000000.1.1.1.1.AAAA'), rep = await qr(a2, SB, qrDe(T[0]));
    ok(['forged','not_found'].includes(falso.v?.res) && rep.v?.res === 'already_used', JSON.stringify([falso.v?.res, rep.v?.res]) + ' preparación: 56 entradas, un QR falso (rechazado) y un repetido');

    // ── 3 · Subir el aforo pide motivo y queda en el registro; el freno no deja pasar de más ──
    await pd.goto(URL_(EV, F, 'vivo'));
    ok(await contiene(pd, 'MONITOR EN VIVO', 25000) && await contiene(pd, 'ENTRADAS POR HORA') && await contiene(pd, 'POR PUERTA'), '3 · «En vivo»: el monitor con entradas por hora y por puerta');
    await clic(btn(pd, 'Cambiar el aforo'));
    await (await vis(pd.getByLabel('NUEVO AFORO DEL EVENTO'))).fill('56');
    await (await vis(pd.getByLabel('¿POR QUÉ CAMBIAS EL AFORO?'))).fill('aforo del local');
    await clic(btn(pd, /^Guardar el aforo$/));
    ok(await espera(async () => sql(`select capacity from event_door_rules where event_id = ${EV}`) === '56') && await contiene(pd, 'Llegaste al aforo de hoy (56)'), '3 · aforo 56 (= los que ya están adentro): la alerta roja «Llegaste al aforo»');
    const tLleno = boleto(EV, F, C1, { nombre: 'Zlleno Tester' }), ql = await qr(a1, SA, qrDe(tLleno));
    ok(ql.v?.res === 'over_capacity' && sql(`select coalesce(sum(entered_n), 0) from ticket_entries where ticket_id = ${tLleno}`) === '0', `3 · con el freno encendido (de fábrica) el boleto siguiente NO entra: AFORO LLENO${ql.v?.res === 'over_capacity' ? '' : ` · la puerta contestó ${JSON.stringify(ql).slice(0, 400)} · base ${sql(`select d.inside_n || ' adentro, aforo ' || puerta_aforo(d.id) || ', freno ' || coalesce(r.capacity_stop, true) from event_dates d left join event_door_rules r on r.event_id = d.event_id where d.id = ${F}`)}`}`);
    await clic(btn(pd, 'Subir el aforo'));
    await (await vis(pd.getByLabel('NUEVO AFORO DEL EVENTO'))).fill('60');
    const guardar = btn(pd, /^Guardar el aforo$/);
    await (await vis(guardar)).click({ timeout: 2000 }).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 1500));
    ok(sql(`select capacity from event_door_rules where event_id = ${EV}`) === '56', '3 · subir el aforo SIN motivo no cambia nada');
    await (await vis(pd.getByLabel('¿POR QUÉ CAMBIAS EL AFORO?'))).fill('abrimos la terraza');
    await clic(guardar);
    ok(await espera(async () => sql(`select capacity from event_door_rules where event_id = ${EV}`) === '60'), '3 · con motivo: el aforo sube a 60');
    ok(await espera(async () => sql(`select (before->>'aforo') || '>' || (after->>'aforo') || '|' || reason || '|' || actor_id from audit_entries where action = 'puerta.aforo' and target_id = '${EV}' order by id desc limit 1`) === `56>60|abrimos la terraza|${TERID}`), '3 · el registro del negocio dice quién, el aforo de antes (56), el de ahora (60) y el motivo');
    const q2 = await qr(a1, SA, qrDe(tLleno));
    ok(q2.v?.res === 'valid', '3 · con el aforo en 60, el mismo boleto entra');
    // 57 de 60 = 95 %: el aviso al dueño (pantalla 37) sale UNA vez para la fecha, por push y la campana del panel (nunca SMS).
    ok(await espera(async () => sql(`select count(*) || '|' || min(inside_n) || '|' || min(capacity) from door_capacity_alerts where event_date_id = ${F}`) === '1|57|60'), '3 · al pasar del 90 % la base marca el aviso de la fecha (57 de 60)');
    const nAv = sql(`select count(*) || '|' || count(*) filter (where sms_status = 'no' and sms_to is null) || '|' || min(title) from notifications where tpl = 'puerta_aforo' and ref_id = '${F}' and user_id = '${TERID}'`);
    ok(nAv === `1|1|Puerta del panel ${TAG} va en el 90 % del aforo`, `3 · el aviso al dueño: «… va en el 90 % del aforo», una sola vez y sin SMS (${nAv})`);

    // ── 4 · Las cifras de la pantalla son las de la base ──
    await pd.goto(URL_(EV, F, 'vivo'));
    await contiene(pd, 'RECHAZADOS', 25000);
    const db = sql(`select inside_n || '|' || entered_n from event_dates where id = ${F}`).split('|').map(Number), rech = Number(sql(`select sum(rejected_n) from door_counts where event_date_id = ${F}`)), dup = Number(sql(`select sum(dup_n) from door_counts where event_date_id = ${F}`));
    await espera(async () => (await cifra(pd, 'ADENTRO')) === db[0], 20000);
    ok((await cifra(pd, 'ADENTRO')) === db[0] && (await cifra(pd, 'ENTRARON')) === db[1] && (await cifra(pd, 'RECHAZADOS')) === rech, `4 · el monitor dice ADENTRO ${db[0]} · ENTRARON ${db[1]} · RECHAZADOS ${rech}: lo mismo que la base (event_dates y door_counts)`);
    ok(rech >= 1 && dup >= 1 && (await texto(pd)).includes(`${dup} ya ${dup === 1 ? 'había' : 'habían'} entrado`), `4 · el rechazado y el repetido cuentan (${rech} rechazados, ${dup} ya habían entrado)`);
    const porPuerta = sql(`select string_agg(door_name || ':' || inside_n || ':' || rejected_n, ',' order by door_name) from door_counts where event_date_id = ${F}`).split(',').map((x) => x.split(':'));
    const tx = await texto(pd);
    ok(porPuerta.length === 2 && porPuerta.every(([d, i, r]) => tx.includes(`adentro ${i} de`) || tx.includes(`adentro ${i} ·`)) && porPuerta.every(([d, , r]) => tx.includes(`rechazados ${r}`)), `4 · «POR PUERTA»: cada puerta con su adentro y sus rechazados como en door_counts (${porPuerta.map((x) => x.join('/')).join(' · ')})`);
    const horasDb = sql(`select coalesce(sum(entered_n), 0) from door_counts_hourly where event_date_id = ${F}`);
    ok(horasDb === String(db[1]) && /LA HORA MÁS FUERTE|La hora más fuerte: .* \(\d+\)/.test(tx), `4 · las entradas por hora suman ${horasDb} (= ENTRARON) y dicen la hora más fuerte`);
    await pd.screenshot({ path: OUT + 'pt7-vivo-1360.png', fullPage: true });

    // ── 5 · Incidencias: escalar a To'Latino, el mensaje sí y la nota interna nunca ──
    const INC = sql(`insert into door_incidents (event_date_id, event_id, business_id, city_id, session_id, ticket_id, kind, note, by_user) values (${F}, ${EV}, '', '', ${SA}, ${T[1]}, 'seguridad', 'Pelea en la fila PX${RUN}', '${U1}') returning id`).split('\n')[0];
    await pd.goto(URL_(EV, F, 'vivo'));
    ok(await contiene(pd, `Pelea en la fila PX${RUN}`, 25000) && await contiene(pd, 'INCIDENCIAS · 1'), '5 · el monitor muestra la incidencia del portero');
    await clic(btn(pd, 'Escalar a To’Latino'));
    await (await vis(pd.getByLabel('¿POR QUÉ LA PASAS A TO’LATINO?'))).fill('necesitamos ayuda');
    const esc = btn(pd, 'Escalar a To’Latino'), nEsc = await esc.count();
    await esc.last().click();
    ok(await espera(async () => sql(`select admin_state || '|' || priority || '|' || escalation_reason || '|' || escalated_by from door_incidents where id = ${INC}`) === `nueva|alta|necesitamos ayuda|${TERID}`), '5 · escalar: «nueva», prioridad alta (seguridad) y el motivo, con quién la pasó');
    ok(await contiene(pd, 'ESCALADA A TO’LATINO') && await contiene(pd, 'Con To’Latino: Nueva'), '5 · la pantalla la marca «ESCALADA A TO’LATINO · Nueva»');
    admNota(INC, 'nota_interna', `SECRETO-INTERNO ${RUN}`); admNota(INC, 'mensaje_negocio', `¿Tienen video? ${RUN}`);
    sql(`select puerta_incidencia_admin(${INC}, '${ADMID}', 'esperando_negocio', null, '')`);
    await pd.goto(URL_(EV, F, 'vivo'));
    ok(await contiene(pd, `¿Tienen video? ${RUN}`, 25000) && await contiene(pd, 'Esperando al negocio'), '5 · el negocio ve el mensaje de To’Latino y el estado «Esperando al negocio»');
    ok(!(await texto(pd)).includes('SECRETO-INTERNO') && !(await pd.content()).includes('SECRETO-INTERNO'), '5 · la nota interna del equipo NUNCA llega al panel (ni en la página ni en el HTML)');
    await clic(btn(pd, 'Responder a To’Latino'));
    await (await vis(pd.getByLabel('TU RESPUESTA A TO’LATINO'))).fill(`Sí, lo mandamos ${RUN}`);
    await clic(btn(pd, /^Mandar$/));
    ok(await espera(async () => sql(`select count(*) from door_incident_events where incident_id = ${INC} and kind = 'respuesta_negocio' and body = 'Sí, lo mandamos ${RUN}' and by_role = 'negocio'`) === '1'), '5 · responder queda en la línea de tiempo como respuesta del negocio');

    // ── 6 · Historial: del más nuevo al más viejo, 50 por página (cursor) ──
    const totalEsc = Number(sql(`select count(*) from ticket_scans_ef where event_date_id = ${F}`));
    ok(totalEsc > 50, `6 · hay ${totalEsc} escaneos (más de una página)`);
    await pd.goto(URL_(EV, F, 'historial'));
    ok(await contiene(pd, 'Página 1', 25000), '6 · «Historial» en escritorio: filas con página 1 y ← → (no la tabla de 7 columnas, que no cabe en el panel de detalle)');
    const contar = async (p) => ((await texto(p)).match(/Z\d\d T\./g) || []).length;
    const p1 = await contar(pd);
    ok(p1 >= 44 && p1 <= 50, `6 · la primera página trae hasta 50 escaneos (${p1} con nombre de prueba; el resto son el QR falso, el repetido y los nombres sin patrón)`);
    // Que el nombre se VEA (no solo que esté en el texto: un celda de ancho 0 con overflow oculto sigue en el DOM, y WebKit no la cuenta en innerText): la caja del primer nombre y de su fila.
    const cajaN = await pd.getByText(/^Z\d\d T\.$/).first().boundingBox();
    ok(!!cajaN && cajaN.width > 40 && cajaN.height > 8, `6 · el nombre se ve en la fila (caja de ${Math.round(cajaN?.width ?? 0)} × ${Math.round(cajaN?.height ?? 0)} px, no una columna caída a 0)`);
    const filas1 = (await texto(pd)).match(/Z\d\d T\./g)?.join(',') ?? '';
    await clic(pd.locator('xpath=//*[normalize-space()="→"]'));
    ok(await contiene(pd, 'Página 2'), '6 · «→»: la página 2 (por cursor)');
    ok(await espera(async () => ((await texto(pd)).match(/Z\d\d T\./g)?.join(',') ?? '') !== filas1), '6 · y sus filas son otras');
    const p2 = await contar(pd);
    ok(p2 >= 1 && p2 + p1 <= totalEsc, `6 · la página 2 trae el resto (${p2}) y suma con la primera sin pasar de lo que hay (${p1 + p2} de ${totalEsc})`);
    await clic(pd.locator('xpath=//*[normalize-space()="←"]'));
    ok(await contiene(pd, 'Página 1'), '6 · «←» vuelve a la página 1');
    ok(await espera(async () => ((await texto(pd)).match(/Z\d\d T\./g)?.join(',') ?? '') === filas1), '6 · con las mismas filas de antes');
    await clic(pd.locator('xpath=//*[@role="button" and starts-with(normalize-space(), "Rechazados · ")]'));
    ok(await espera(async () => { const t = await texto(pd); return t.includes('NO ENCONTRADO') && t.includes('AFORO LLENO') && !/Z(?!00)\d\d T\./.test(t); }), '6 · filtro «Rechazados»: solo lo rechazado (QR que no existe, aforo lleno, repetido); ninguna entrada aceptada');
    ok(sqlErr(`update ticket_scans set result = 'valid' where id = (select id from ticket_scans where event_date_id = ${F} limit 1)`).length > 0 && sqlErr(`delete from ticket_scans where event_date_id = ${F}`).length > 0, '6 · el historial no se edita ni se borra (la base lo rechaza)');
    // Los chips con sus cifras (las del servidor) dicen lo mismo que los KPI del monitor: «Repetidos» = dup_n, «Rechazados» = rejected_n.
    const [kDup, kRech] = sql(`select sum(dup_n) || '|' || sum(rejected_n) from door_counts where event_date_id = ${F}`).split('|');
    const tH = await texto(pd);
    ok(tH.includes(`Todo · ${totalEsc}`) && tH.includes(`Repetidos · ${kDup}`) && tH.includes(`Rechazados · ${kRech}`), `6 · los chips cuentan como los KPI: Todo · ${totalEsc}, Rechazados · ${kRech}, Repetidos · ${kDup}`);
    await clic(pd.locator('xpath=//*[@role="button" and starts-with(normalize-space(), "Repetidos · ")]'));
    ok(await espera(async () => { const t = await texto(pd); return t.includes('Z00 T.') && !/Z(?!00)\d\d T\./.test(t) && (t.match(/YA ENTRÓ|REPETIDO/g) || []).length === Number(kDup); }), `6 · «Repetidos» trae los ${kDup} que cuenta el KPI (el boleto que ya había entrado)`);
    // La búsqueda va al servidor: toda la fecha, no solo lo cargado (por nombre y por los últimos 4 del código), y los chips cuentan dentro de ella.
    await clic(pd.locator('xpath=//*[@role="button" and starts-with(normalize-space(), "Todo · ")]'));
    const buscarH = pd.getByPlaceholder('Nombre, código del boleto o portero');
    await (await vis(buscarH)).fill('Z03');
    ok(await espera(async () => { const t = await texto(pd); return t.includes('Z03 T.') && !/Z(?!03)\d\d T\./.test(t) && /Todo · 1\b/.test(t); }), '6 · buscar «Z03» (un escaneo que no está en la página 1): lo trae el servidor y «Todo · 1»');
    const c4 = sql(`select right(code, 4) from tickets where id = ${T[9]}`);
    await (await vis(buscarH)).fill(c4);
    ok(await espera(async () => (await texto(pd)).includes('Z09 T.')), `6 · buscar por los últimos 4 del código (${c4}): trae ese boleto`);
    await (await vis(buscarH)).fill('');
    ok(await espera(async () => (await texto(pd)).includes(`Todo · ${totalEsc}`)), 'esperaba: (await texto(pd)).includes(Todo · …)');
    await clic(pd.locator('xpath=//*[@role="button" and normalize-space()="Gus Portero"]'));
    ok(await espera(async () => { const t = await texto(pd); return t.includes('Z01 T.') && !t.includes('Z02 T.') && !t.includes('Z04 T.'); }), '6 · el chip del portero («Gus Portero»): solo lo que escaneó él');
    await clic(pd.locator('xpath=//*[@role="button" and normalize-space()="Todas las puertas"]'));
    ok(await espera(async () => ((await texto(pd)).match(/Z\d\d T\./g)?.join(',') ?? '') === filas1), '6 · «Todas las puertas» quita el filtro del portero: vuelve la página 1 de todo (Z02 no está en ella: es más viejo)');
    await pd.screenshot({ path: OUT + 'pt7-historial-1360.png', fullPage: true });
    await pm.goto(URL_(EV, F, 'historial'));
    ok(await contiene(pm, 'ESCANEOS · DEL MÁS NUEVO', 25000) && await contiene(pm, 'Ver más'), '6 · en el teléfono: filas y «Ver más»');
    const m1 = await contar(pm); await clic(btn(pm, 'Ver más'));
    ok(await espera(async () => (await contar(pm)) > m1), '6 · «Ver más» trae la siguiente página y la suma a la lista');
    await pm.screenshot({ path: OUT + 'pt7-historial-390.png', fullPage: true });

    // ── 7 · Mesas: llegada y entregas desde el panel ──
    await pd.goto(URL_(EV, F, 'mesas'));
    ok(await contiene(pd, 'MESAS DE ESTA NOCHE', 25000) && await contiene(pd, 'Marisol P.'), '7 · «Mesas»: la mesa VIP con su nombre y la inicial');
    await clic(pd.locator('[role="button"]', { hasText: 'Marisol P.' }));
    await clic(pd.getByRole('switch', { name: 'Llegó la mesa' }));
    ok(await espera(async () => sql(`select count(*) from table_arrivals where ticket_id = ${TM} and undone_at is null`) === '1'), '7 · «Llegó la mesa» desde el panel: queda la llegada en la base');
    await clic(pd.locator('[aria-label="Uno más · Pulsera VIP"]'));
    ok(await espera(async () => sql(`select given_n || '/' || expected_n from table_handout_totals where ticket_id = ${TM} and handout_type_id = ${ENTREGA}`) === '1/4'), '7 · «Uno más»: la pulsera 1 de 4 (el total lo lleva la base)');
    await clic(pd.locator('[aria-label="Uno menos · Pulsera VIP"]'));
    ok(await espera(async () => sql(`select given_n from table_handout_totals where ticket_id = ${TM} and handout_type_id = ${ENTREGA}`) === '0') && sql(`select count(*) from table_handouts where ticket_id = ${TM} and handout_type_id = ${ENTREGA}`) === '2', '7 · «Uno menos»: vuelve a 0 con un contramovimiento (los movimientos quedan: son solo de inserción)');
    await pd.screenshot({ path: OUT + 'pt7-mesas-1360.png', fullPage: true });

    // ── 8 · Exportar CSV: sin teléfonos ni correos ni montos; cada descarga queda en door_exports ──
    await pd.goto(URL_(EV, F, 'cierre'));
    ok(await contiene(pd, 'EXPORTAR · CSV', 25000) && await contiene(pd, 'RESUMEN'), '8 · «Cierre»: resumen y las dos descargas');
    const bajar = async (p, disparar) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), disparar()]); return fs.readFileSync(await d.path(), 'utf8'); };
    const csvA = await bajar(pd, () => clic(pd.locator('xpath=//*[normalize-space()="Lista de asistencia"]/ancestor::div[2]//*[@role="button" and normalize-space()="Descargar CSV"]')));
    const filasA = csvA.replace(/^﻿/, '').split('\r\n').filter(Boolean);
    ok(filasA[0] === 'nombre,tipo,codigo_ultimos4,entradas,entraron,adentro,primera_puerta,primera_hora,mesa' && filasA.length - 1 >= 57 && filasA.some((l) => l.startsWith('Z05 T.')), `8 · la lista de asistencia (${filasA.length - 1} filas) con su encabezado y los nombres con inicial`);
    ok(!/570555|\+1\d{10}|@|1500|175|_cents/.test(csvA), '8 · el CSV de asistencia no trae teléfonos, correos ni montos');
    ok(sql(`select count(*) from door_exports where event_id = ${EV} and kind = 'asistencia' and by_role = 'negocio' and by_user = '${TERID}' and rows_n = ${filasA.length - 1}`) === '1', '8 · la descarga queda en door_exports (quién, tipo y filas)');
    const csvC = await bajar(pd, () => clic(pd.locator('xpath=//*[normalize-space()="Cierre de la noche"]/ancestor::div[2]//*[@role="button" and normalize-space()="Descargar CSV"]')));
    ok(csvC.includes('seccion,clave') && csvC.includes('puerta,Principal') && !/570555|@/.test(csvC) && sql(`select count(*) from door_exports where event_id = ${EV} and kind = 'cierre'`) === '1', '8 · el CSV del cierre (por puerta, hora, entrega e incidencia) y su fila en door_exports');
    await pd.goto(URL_(EV, F, 'historial'));
    const csvH = await bajar(pd, () => clic(btn(pd, 'Exportar CSV')));
    ok(csvH.includes('hora,puerta,portero,resultado') && !/570555|@/.test(csvH) && sql(`select count(*) from door_exports where event_id = ${EV} and kind = 'historial'`) === '1', '8 · «Exportar CSV» del historial y su fila en door_exports');
    const cdb = Number(sql(`select count(*) from door_exports where event_id = ${EV}`));
    ok(cdb === 3 && sqlErr(`update door_exports set rows_n = 1 where event_id = ${EV}`).length > 0 && sqlErr(`delete from door_exports where event_id = ${EV}`).length > 0, '8 · las exportaciones no se cambian ni se borran (la base lo rechaza)');
    await pd.goto(URL_(EV, F, 'cierre'));
    await contiene(pd, 'ENTRARON', 25000);
    const cierre = sql(`select entered_n from event_dates where id = ${F}`);
    ok(String(await cifra(pd, 'ENTRARON')) === cierre, `8 · el cierre dice ENTRARON ${cierre}, como la base`);
    await pd.screenshot({ path: OUT + 'pt7-cierre-1360.png', fullPage: true });

    // ── Capturas reales (solo con CAPTURAS=carpeta): pantallas 36–41 a 1280 y a 390, con los nombres de las aprobadas ──
    if (process.env.CAPTURAS) {
      const D = process.env.CAPTURAS + '/'; require('fs').mkdirSync(D, { recursive: true });
      for (const [w, h, suf] of [[1280, 800, 'esc'], [390, 844, 'tel']]) {
        const { c: cc, p: pc } = await ctx(w, h, TERRAZA);
        const sh = async (n) => { await pc.waitForTimeout(1500); await pc.screenshot({ path: `${D}${n}-${suf}.png` }); await pc.screenshot({ path: `${D}${n}-${suf}-completa.png`, fullPage: true }); };
        await pc.goto(URL_(EV, F, 'reglas')); await contiene(pc, 'REGLAS DE PUERTA', 25000); await sh('36-pan-porteros');
        await clic(pc.locator('xpath=//span[normalize-space()="PORTEROS · ESCANEAN EN LA PUERTA"]/following-sibling::span[@role="button"]'));
        await (await vis(pc.getByLabel('NOMBRE DEL PORTERO'))).fill('Daniela Reyes'); await (await vis(pc.getByLabel('SU TELÉFONO · CON ÉL ENTRA A LA PUERTA'))).fill('5705550599'); await sh('37-pan-invitar');
        await pc.goto(URL_(EV, F, 'vivo')); await contiene(pc, 'MONITOR EN VIVO', 25000); await sh('38-pan-monitor');
        await pc.goto(URL_(EV, F, 'historial')); await contiene(pc, 'Rechazados', 25000); await sh('39-pan-historial');
        await pc.goto(URL_(EV, F, 'mesas')); await contiene(pc, 'MESAS DE ESTA NOCHE', 25000); await sh('40-pan-mesas');
        await pc.goto(URL_(EV, F, 'cierre')); await contiene(pc, 'ENTRARON', 25000); await sh('41-pan-cierre');
        await cc.close();
      }
    }

    // ── 9 · Revocar un teléfono ──
    await pd.goto(URL_(EV, F, 'vivo'));
    await contiene(pd, 'Gus Portero', 25000);
    await clic(pd.locator('xpath=//*[normalize-space()="Gus Portero"]/ancestor::div[2]//*[@role="button" and normalize-space()="Revocar este teléfono"]'));
    ok(await espera(async () => sql(`select ended_by || '|' || (revoked_by = '${TERID}') || '|' || (revoked_at is not null) || '|' || coalesce(revoke_reason, '') from door_sessions where id = ${SB}`) === 'revoked|true|true|Revocado desde el panel'), '9 · revocar el teléfono: la sesión queda revocada, con quién y por qué');
    ok(await contiene(pd, 'REVOCADO', 15000), '9 · el monitor lo muestra REVOCADO');
    const tR = boleto(EV, F, C3, { nombre: 'Zrevoca Tester' }), rr = await api(a2, '/api/puerta/escanear', { sesion: SB, tipo: 'qr', qr: qrDe(tR), id: uuid(), at: Date.now(), dir: 'in' });
    ok(rr.ok === false && sql(`select count(*) from ticket_scans where session_id = ${SB} and ticket_id = ${tR}`) === '0', '9 · el teléfono revocado ya no escanea');
    ok(sql(`select count(*) from audit_entries where action = 'puerta.revocar_telefono' and after->>'sesion' = '${SB}'`) === '1', '9 · y queda en la auditoría del panel');

    // ── 10 · Otro negocio no lee ni cambia nada de este evento ──
    const { c: cp, p: pp } = await ctx(1360, 900, PARTEL);
    const cap = (re) => accion(re);
    const nuevoA = cap(/^\["la-terraza-night","\d+","\d+",\{"res"/), aforoA = cap(/^\["la-terraza-night","\d+",60,"abrimos la terraza"\]/), escA = cap(/^\["la-terraza-night","\d+","necesitamos ayuda"\]/);
    const quien = (t) => /No tienes acceso|no es de tu negocio|no es tuy|ya cambió|not yours|don’t have access/i.test(t);
    const otra = (cap0, args) => repetir(cp, cap0, JSON.stringify(args));
    // 11 dic (E5) · La respuesta cruda trae en su cabecera RSC el id del build («0:{"a":…,"b":"<id>"}»), que es al azar: con un «Z0» dentro (≈0,5 % de los
    // builds) esta comprobación salía roja siempre con ese build (reproducido; probable causa de la roja del CI 48686336263). Se quita SOLO ese id;
    // todo lo demás de la respuesta se sigue revisando.
    const valor = (t) => t.replace(/"b":"[A-Za-z0-9_-]+"/g, '"b":""');
    ok(nuevoA && quien(await otra(nuevoA, [PAR, String(EV), String(F), {}, true])) && !valor(await otra(nuevoA, [PAR, String(EV), String(F), {}, true])).includes(`Z0`), '10 · el historial de este evento con la cuenta de otro negocio: nada (ni nombres)');
    ok(aforoA && quien(await otra(aforoA, [PAR, String(EV), 500, 'intruso'])) && sql(`select capacity from event_door_rules where event_id = ${EV}`) === '60', '10 · cambiar el aforo de este evento con otro negocio: rechazado y el aforo sigue en 60');
    ok(escA && quien(await otra(escA, [PAR, INC, 'intruso'])), '10 · escalar una incidencia ajena: rechazado');
    ok(quien(await otra(escA, [NEG, INC, 'otra vez'])) || sql(`select count(*) from door_incident_events where incident_id = ${INC} and kind = 'escalada'`) === '1', '10 · y una incidencia ya escalada no se escala dos veces');
    ok(err.length === 0, 'sin errores de página' + (err.length ? ': ' + err.join(' | ') : ''));
    await cp.close(); await ca.close(); await cb.close(); await cm.close(); await cd.close();
  } finally {
    limpiar();
    sql(`delete from platform_config where key = 'puerta_invitar_dia_max'`);
    sql(`update door_staff set status = 'removed', removed_at = now(), removed_reason = 'prueba', invite_code = null where status <> 'removed' and phone_last4 = '${PINV.slice(-4)}'`);
    await br.close();
  }
  console.log(`\n${n} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
