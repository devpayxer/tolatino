// 9a · La puerta, flujo completo: base y concurrencia (puerta-flujo-completo.md §9 pasos 2 y 3, migración 0319, lib/puerta-flujo.ts). Sin
// pantallas (las compone otro encargo): los porteros escanean por /api/puerta/escanear desde dos teléfonos (dos sesiones, dos puertas) y la
// lógica nueva se ejerce cargando la lib REAL (pruebas/lib/ts-servidor.cjs) contra la base de pruebas.
//   1 · El mismo QR en dos puertas a la vez → una sola entrada; el segundo «ya entró» con su primer escaneo (first_scan_id). También 8 a la vez
//       directo en la base.
//   2 · Aforo con el freno al 100 % (encendido de fábrica) y escaneos simultáneos → nunca se pasa (API y 10 a la vez en la base); subir el aforo
//       pide motivo y queda en el registro; sin freno, entra.
//   3 · Sin conexión: el mismo boleto en dos teléfonos → al subir, un duplicado con su primer escaneo y una incidencia ESCALADA sola (sistema).
//       Intentos en serie con el mismo QR → incidencia «serie» escalada, una sola.
//   3b · Subir una cola (la base corrige un escaneo de OTRA puerta) y escanear en línea en la misma puerta a la vez, 8 rondas: sin abrazo mortal
//       (pg_stat_database.deadlocks no sube), sin errores y las cifras cuadran (un solo orden de candados: fecha → puerta → hora).
//   4 · Revocar el teléfono (el negocio): ya no escanea ni sube su cola; sin sesión no hay escaneo; un portero de otro evento no lee la lista
//       (paquete) ni marca boletos de otro evento.
//   5 · El historial, la línea de tiempo, las entregas y las exportaciones no se cambian ni se borran.
//   6 · Incidencias: el negocio escala y responde; el Super Admin cambia estado, dueño y escribe; la nota interna nunca llega al panel.
//   7 · Entregas (+/−, idempotentes, tope con 6 a la vez; lo esperado se pone al día y nunca baja de lo entregado; con el id de otra entrega,
//       primero el permiso) y llegada de mesa; monitor por hora; exportar CSV sin teléfonos ni montos, con auditoría (door_exports con el tope y
//       audit_entries; un tipo que no existe es «no existe»); el monitor, las mesas y el historial solo para el negocio dueño o SU puerta (IDOR);
//       cierre de puerta por hora (también la Noche). En un evento de varios días, la entrega usa la misma regla que la entrada (bol_vale_en).
// Deja los datos como estaban (eventos cancelados, boletos anulados, sesiones cerradas, porteros quitados; lo de solo inserción queda).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { exec } = require('child_process'); const crypto = require('crypto');
const { S, B, sql, sqlErr, api, apiRaw, entrar, uid, firmar } = require('../lib/g6-comun.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const RUN = Date.now().toString(36), TAG = `[p9a ${RUN}]`;
const C1 = '5705550122', C2 = '5705550299', C3 = '5705550288', TERRAZA = '5705550366', ADM = '5705550199';
const P1 = '5705550561', P2 = '5705550562', P3 = '5705550563';
const NEG = 'la-terraza-night', PAR = 'parroquia-santa-maria';
const uuid = () => crypto.randomUUID();
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
// Una consulta en su PROPIO proceso (psql aparte = conexión aparte): para soltar varias a la vez de verdad.
const sqlAsync = (q) => new Promise((ok2) => exec(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, (e, out, err) => ok2({ out: String(out).trim(), err: e ? String(err || e.message) : '' })));

(async () => {
  const t0 = Date.now();
  // La lib real (sin «server-only»), con la db.ts real de la base de pruebas.
  const D = cargar('apps/web/lib/db.ts');
  const PF = cargar('apps/web/lib/puerta-flujo.ts', { './db': D, './csv': cargar('apps/web/lib/csv.ts'), './puerta-comun': cargar('apps/web/lib/puerta-comun.ts') });
  const PQ = cargar('apps/web/lib/puerta-equipo.ts', { './puerta-comun': cargar('apps/web/lib/puerta-comun.ts'), './db': D, './cifrado': {}, './config': {}, './evt-comun': {}, './puerta': {} });
  const ADMID = uid(ADM), TERID = uid(TERRAZA), PARID = sql(`select user_id from business_members where business_id = '${PAR}' and kind = 'owner' and status = 'active' limit 1`);
  for (const [tel, a, b] of [[P1, 'Fer', 'Portera'], [P2, 'Gus', 'Portero'], [P3, 'Hilda', 'Ajena']]) sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id) values ('+1${tel}', now(), '${a}', '${b}', 'hzl') on conflict (phone) do nothing`);
  const U1 = uid(P1), U2 = uid(P2), U3 = uid(P3);
  const permisos = new Set(sql(`select string_agg(p.section || ':' || p.action, ',') from staff_members m join role_permissions p on p.role = m.role where m.user_id = '${ADMID}' and m.status = 'active' and p.allowed`).split(','));
  const STAFF = { id: ADMID, cities: [], puede: (s, a) => permisos.has(`${s}:${a}`) };
  const SIN = { id: ADMID, cities: [], puede: () => false };
  const limpiar = () => {
    sql(`update door_revoked_devices set lifted_at = clock_timestamp(), lifted_kind = 'business' where lifted_at is null and business_id = '${NEG}'`); // S-67 · un teléfono revocado sigue fuera hasta que se permite: la siguiente prueba usa las mismas cuentas
    sql(`update door_staff set status = 'removed', removed_at = now(), removed_reason = 'prueba', invite_code = null where status <> 'removed' and phone_last4 in ('${P1.slice(-4)}', '${P2.slice(-4)}', '${P3.slice(-4)}')`);
    sql(`update door_sessions set ended_at = now(), ended_by = 'system' where ended_at is null and event_id in (select id from events where title->>'es' like '%[p9a %')`);
    sql(`update tickets set status = 'void', void_reason = 'prueba' where status in ('valid', 'used') and event_id in (select id from events where title->>'es' like '%[p9a %')`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where title->>'es' like '%[p9a %' and status <> 'cancelled'`);
    // Higiene: las incidencias escaladas que deja la prueba pasan a «resuelta» con su motivo (un cambio de estado, nunca se borran), para que no se
    // acumulen en la cola del Super Admin corrida tras corrida.
    sql(`select count(puerta_incidencia_admin(i.id, '${ADMID}', 'resuelta', null, 'prueba pta9a: limpieza')) from door_incidents i join events e on e.id = i.event_id
      where e.title->>'es' like '%[p9a %' and i.escalated_at is not null and i.admin_state <> 'resuelta'`);
  };
  limpiar();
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
    const tk = JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 150, off: false }]);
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
      return sql(`insert into tickets (event_date_id, event_id, city_id, table_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents) values (${fid}, ${eid}, 'hzl', ${mt[0]}, ${op}, '${u}', ${mt[1]}, 'paid', 4000, 300) returning id`).split('\n')[0];
    }
    const tt = sql(`select id from ticket_types where event_id = ${eid} and cfg_key = 'gen'`);
    sql(`update ticket_stock set sold_n = sold_n + 1 where ticket_type_id = ${tt} and event_date_id = ${fid}`);
    return sql(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, holder_name, admits, kind, price_cents, fee_cents)
      values (${fid}, ${eid}, 'hzl', ${tt}, ${op}, '${u}', ${o.nombre ? `'${o.nombre}'` : 'null'}, ${o.admits ?? 1}, 'paid', 1500, 175) returning id`).split('\n')[0];
  };
  // Muchos boletos de una vez (una sola consulta): para la prueba de concurrencia.
  const boletos = (eid, fid, tel, n) => {
    const u = uid(tel), tt = sql(`select id from ticket_types where event_id = ${eid} and cfg_key = 'gen'`);
    sql(`update ticket_stock set sold_n = sold_n + ${n} where ticket_type_id = ${tt} and event_date_id = ${fid}`);
    return sql(`with o as (insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, confirmed_at, client_key, is_test, pay_status)
        select 'B-' || nextval('ticket_order_seq'), 'tickets', e.city_id, e.business_id, '${u}', 'confirmed', jsonb_build_object('event_id', e.id::text, 'event_date_id', '${fid}'), 1500, 1500, 'app', now(), gen_random_uuid(), true, 'captured'
          from events e, generate_series(1, ${n}) where e.id = ${eid} returning id)
      insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents)
      select ${fid}, ${eid}, 'hzl', ${tt}, o.id, '${u}', 1, 'paid', 1500, 175 from o returning id`).split('\n').filter((x) => /^\d+$/.test(x));
  };
  const qrDe = (tid) => { const [f, v, a] = sql(`select event_date_id || '|' || qr_ver || '|' || admits from tickets where id = ${tid}`).split('|'); return firmar(tid, f, Number(v), Number(a)); };
  const sesion = (fid, staff, u, puerta) => sql(`insert into door_sessions (event_date_id, event_id, business_id, city_id, door_staff_id, user_id, door_name) select d.id, d.event_id, e.business_id, d.city_id, ${staff}, '${u}', '${puerta}'
    from event_dates d join events e on e.id = d.event_id where d.id = ${fid} returning id`).split('\n')[0];
  const br = await chromium.launch();
  const err = [];
  const pagina = async (tel) => { const c = await br.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrar(p, tel); return p; };
  const qr = (p, s, q, o = {}) => api(p, '/api/puerta/escanear', { sesion: s, tipo: 'qr', qr: q, id: o.id ?? uuid(), at: Date.now(), dir: 'in' });
  try {
    // ── Preparación: dos porteros de La Terraza (dos puertas) y una portera de La Terraza SOLO para otro evento ──
    const EV = evento(NEG, 'Noche de la puerta completa', { mesas: [{ id: 'vip', z: { es: 'Mesa · VIP', en: 'Table · VIP' }, seats: 4, min: 12000, dep: 4000, cap: 3 }] }), F = fecha(EV);
    const EV2 = evento(NEG, 'Otra noche'), F2 = fecha(EV2);
    const EVP = evento(PAR, 'Retiro'), FP = fecha(EVP);
    const ST1 = portero(P1, 'Fer Portera', U1, NEG), ST2 = portero(P2, 'Gus Portero', U2, NEG), ST3 = portero(P3, 'Hilda Ajena', U3, NEG, EV2);
    const SA = sesion(F, ST1, U1, 'Principal'), SB = sesion(F, ST2, U2, 'Lateral'), SC = sesion(F2, ST3, U3, 'Principal');
    ok(SA && SB && SC && sql(`select count(*) from door_sessions where id in (${SA}, ${SB}, ${SC}) and ended_at is null`) === '3', 'dos puertas abiertas del mismo evento (Principal y Lateral) y una de otro evento');
    ok(sqlErr(`insert into door_sessions (event_date_id, event_id, business_id, city_id, door_staff_id, user_id, door_name) select d.id, d.event_id, e.business_id, d.city_id, ${ST3}, '${U3}', 'Principal' from event_dates d join events e on e.id = d.event_id where d.id = ${F}`).includes('puerta_sin_acceso'),
      'la portera de otro evento no puede abrir esta puerta (la base)');
    const a1 = await pagina(P1), a2 = await pagina(P2), a3 = await pagina(P3);
    const T = []; for (let i = 0; i < 40; i++) T.push(boleto(EV, F, [C1, C2, C3][i % 3]));

    // ── 1 · El mismo QR en dos puertas a la vez → una sola entrada ──
    let unaSola = 0;
    for (let i = 0; i < 5; i++) {
      const q = qrDe(T[i]);
      const [r1, r2] = await Promise.all([qr(a1, SA, q), qr(a2, SB, q)]);
      const res = [r1.v?.res, r2.v?.res].sort().join(',');
      const gana = r1.v?.res === 'valid' ? r1.v.id : r2.v?.id, pierde = r1.v?.res === 'valid' ? r2.v?.id : r1.v?.id;
      if (res === 'already_used,valid' && sql(`select entered_n from ticket_entries where ticket_id = ${T[i]} and event_date_id = ${F}`) === '1'
        && sql(`select first_scan_id from ticket_scans where id = '${pierde}'`) === gana) unaSola++;
    }
    ok(unaSola === 5, '1 · el mismo QR escaneado en la Principal y la Lateral A LA VEZ (5 veces): siempre uno «válido» y otro «ya entró», una sola entrada, y el segundo apunta al primero (first_scan_id)');
    const verQ = sql(`select qr_ver from tickets where id = ${T[5]}`);
    const ocho = await Promise.all(Array.from({ length: 8 }, (_, i) => sqlAsync(`select result from puerta_entrada('${uuid()}', ${i % 2 ? SB : SA}, '${i % 2 ? U2 : U1}', ${T[5]}, ${verQ}, '${sha(RUN + 'x')}', 'in', null, null, now(), false)`)));
    ok(ocho.filter((x) => x.out === 'valid').length === 1 && ocho.filter((x) => x.out === 'already_used').length === 7 && sql(`select entered_n from ticket_entries where ticket_id = ${T[5]} and event_date_id = ${F}`) === '1',
      '1 · 8 escaneos del mismo boleto a la vez directo en la base (8 conexiones): 1 válido, 7 «ya entró», una sola entrada');
    ok(sql(`select count(*) from ticket_scans where ticket_id = ${T[5]} and result = 'already_used' and first_scan_id = (select id from ticket_scans where ticket_id = ${T[5]} and result = 'valid')`) === '7', '1 · los 7 repetidos apuntan al mismo primer escaneo');

    // ── 2 · Aforo con freno al 100 % y escaneos simultáneos ──
    ok(sql(`select column_default from information_schema.columns where table_name = 'event_door_rules' and column_name = 'capacity_stop'`) === 'true', '2 · el freno al 100 % viene encendido de fábrica (event_door_rules.capacity_stop default true)');
    const dentro0 = Number(sql(`select inside_n from event_dates where id = ${F}`));
    ok(dentro0 === 6, `2 · adentro antes del aforo: ${dentro0} (los 6 boletos que entraron)`);
    let r = await PF.ponerReglasAforo(NEG, TERID, String(EV), { aforo: dentro0 + 3, avisoPct: 90, freno: true, cierre: null }, 'aforo del local', undefined);
    ok(r.ok, '2 · el negocio pone el aforo (adentro + 3) con su motivo');
    const lote = T.slice(6, 14).map((t, i) => qr(i % 2 ? a2 : a1, i % 2 ? SB : SA, qrDe(t)));
    const rs = await Promise.all(lote);
    const val = rs.filter((x) => x.v?.res === 'valid').length, lleno = rs.filter((x) => x.v?.res === 'over_capacity').length;
    ok(val === 3 && lleno === 5 && Number(sql(`select inside_n from event_dates where id = ${F}`)) === dentro0 + 3, `2 · 8 boletos distintos a la vez por las dos puertas con 3 lugares: entran ${val}, «aforo lleno» ${lleno}; adentro = el aforo exacto`);
    r = await PF.subirAforo(NEG, TERID, String(EV), dentro0 + 5, '', undefined);
    ok(!r.ok && /por qué/.test(r.msg.es), '2 · subir el aforo sin motivo no se puede');
    r = await PF.subirAforo(NEG, TERID, String(EV), dentro0 + 5, 'abrimos la terraza', undefined);
    ok(r.ok && sql(`select capacity from event_door_rules where event_id = ${EV}`) === String(dentro0 + 5), '2 · subir el aforo con motivo');
    ok(sql(`select count(*) from audit_entries where action = 'puerta.aforo' and target_id = '${EV}' and reason = 'abrimos la terraza' and (before->>'aforo')::int = ${dentro0 + 3} and (after->>'aforo')::int = ${dentro0 + 5}`) === '1', '2 · queda en el registro: antes, después, quién y por qué (audit_entries puerta.aforo)');
    ok((await PF.subirAforo('otro-negocio', TERID, String(EV), 999, 'no es mío', undefined)).ok === false, '2 · otro negocio no toca el aforo de este evento');
    const verB = (t) => sql(`select qr_ver from tickets where id = ${t}`);
    const diez = await Promise.all(T.slice(14, 24).map((t, i) => sqlAsync(`select result from puerta_entrada('${uuid()}', ${i % 2 ? SB : SA}, '${i % 2 ? U2 : U1}', ${t}, ${verB(t)}, '${sha(RUN + t)}', 'in', null, null, now(), false)`)));
    ok(diez.filter((x) => x.out === 'valid').length === 2 && diez.filter((x) => x.out === 'over_capacity').length === 8 && Number(sql(`select inside_n from event_dates where id = ${F}`)) === dentro0 + 5,
      '2 · 10 boletos a la vez directo en la base (10 conexiones, dos puertas) con 2 lugares: entran 2, 8 «aforo lleno»; nunca se pasa');
    // La Noche (lista de reservas) también cuenta para el aforo: con la puerta llena, una reserva de 2 no entra (revisión de 964cd51b).
    const NOCHE = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, confirmed_at, client_key, is_test, pay_status)
      values ('N-' || nextval('ticket_order_seq'), 'night', 'hzl', '${NEG}', '${uid(C1)}', 'confirmed', '{}'::jsonb, 0, 0, 'app', now(), gen_random_uuid(), true, 'captured') returning id`).split('\n')[0];
    ok(sql(`select result from puerta_noche('${uuid()}', ${SA}, '${U1}', ${NOCHE}, 2)`) === 'over_capacity' && Number(sql(`select inside_n from event_dates where id = ${F}`)) === dentro0 + 5,
      '2 · la Noche también cuenta: con el aforo lleno, una reserva de la lista no entra («aforo lleno»); adentro sigue en el aforo');
    r = await PF.ponerReglasAforo(NEG, TERID, String(EV), { aforo: dentro0 + 5, avisoPct: 90, freno: false, cierre: null }, 'sin freno un rato', undefined);
    const sinFreno = await qr(a1, SA, qrDe(T[24]));
    ok(r.ok && sinFreno.v?.res === 'valid', '2 · con el freno apagado (decisión del negocio, registrada), el aforo avisa pero no frena: entra');
    r = await PF.ponerReglasAforo(NEG, TERID, String(EV), { aforo: 200, avisoPct: 90, freno: true, cierre: null }, 'aforo grande', undefined);
    ok(r.ok, '2 · el freno se vuelve a encender (aforo 200 para lo que sigue)');
    // El aviso al dueño al % del aforo (pantalla 37): al llenarse por la puerta salió UNA vez para esta fecha (la marca en la base, solo inserción) y el aviso
    // del panel (push y campana; nunca SMS) a cada dueño activo, con la plantilla del repo.
    const duenos = sql(`select count(*) from business_members where business_id = '${NEG}' and kind = 'owner' and status = 'active'`);
    // Una marca por fecha Y aforo: la del primer aforo (adentro + 3) y, al subirlo a adentro + 5 y volver a pasar el 90 % (la entrada sin freno), la del nuevo.
    ok(sql(`select string_agg(pct || '|' || capacity || '|' || business_id || '|' || (sent_at is not null), ',' order by capacity) from door_capacity_alerts where event_date_id = ${F}`) === `90|${dentro0 + 3}|${NEG}|true,90|${dentro0 + 5}|${NEG}|true`,
      '2 · al llegar al 90 % la base marca el aviso UNA vez por fecha y aforo (aunque entraron por dos puertas a la vez); con el aforo subido, el 90 % del nuevo avisa otra vez; los dos quedan mandados (sent_at)');
    const dosVeces = String(2 * Number(duenos));
    ok(sql(`select count(*) from notifications where tpl = 'puerta_aforo' and ref_kind = 'event_date' and ref_id = '${F}'`) === dosVeces && sql(`select count(*) from notifications where tpl = 'puerta_aforo' and ref_id = '${F}' and (sms_status <> 'no' or sms_to is not null)`) === '0'
      && sql(`select count(*) from notifications where tpl = 'puerta_aforo' and ref_id = '${F}' and title like '%90 \% del aforo' and href like '/panel/${NEG}/eventos?det=door:${EV}@${F}%'`) === dosVeces,
      `2 · y el aviso al dueño salió una vez por aforo (${duenos} dueño/s, dos aforos): «va en el 90 % del aforo», abre el monitor de esa fecha, sin SMS`);
    ok(sql(`select count(*) from puerta_aviso_aforo(${F}) a where a.event_date_id is not null`) === '0' && sqlErr(`update door_capacity_alerts set pct = 50 where event_date_id = ${F}`).length > 0 && sqlErr(`delete from door_capacity_alerts where event_date_id = ${F}`).length > 0
      && sqlErr(`update door_capacity_alerts set sent_at = now() where event_date_id = ${F}`).length > 0,
      '2 · otra vez en la misma fecha no vuelve a avisar, y la marca no se cambia ni se borra (ni se vuelve a marcar como mandada)');
    // «Apagar» el aviso es apagarlo (antes la base solo admitía 50–100): queda el %, pero ni push ni ámbar.
    r = await PF.ponerReglasAforo(NEG, TERID, String(EV), { aforo: 200, avisoPct: 80, aviso: false, freno: true, cierre: null }, 'sin aviso', undefined);
    const rgOff = await PF.reglasAforo(NEG, String(EV));
    ok(r.ok && rgOff.aviso === false && rgOff.avisoPct === 80 && sql(`select capacity_alert || '|' || capacity_alert_pct from event_door_rules where event_id = ${EV}`) === 'false|80'
      && sql(`select count(*) from audit_entries where action = 'puerta.reglas' and target_id = '${EV}' and reason = 'sin aviso' and after->>'aviso' is null`) === '1', '2 · apagar el aviso lo apaga en la base (capacity_alert = false, el % queda guardado) y queda en el registro');
    r = await PF.ponerReglasAforo(NEG, TERID, String(EV), { aforo: 200, avisoPct: 90, aviso: true, freno: true, cierre: null }, 'aviso otra vez', undefined);
    ok(r.ok && (await PF.reglasAforo(NEG, String(EV))).aviso === true, '2 · y se vuelve a encender');
    // Cada interruptor cambia solo lo suyo (pta9c, 23 dic: tocar el aviso con la pantalla sin refrescar volvía a apagar el freno). Aquí, además, a la vez.
    const estado = () => sql(`select capacity_stop || '|' || capacity_alert || '|' || capacity from event_door_rules where event_id = ${EV}`);
    let vueltas = 0;
    for (let i = 0; i < 6; i++) {
      await PF.cambiarReglasAforo(NEG, TERID, String(EV), { freno: false, aviso: true, aforo: 200 }, 'preparar la vuelta', undefined);
      const R3 = await Promise.all([PF.cambiarReglasAforo(NEG, TERID, String(EV), { freno: true }, null, undefined), PF.cambiarReglasAforo(NEG, TERID, String(EV), { aviso: false }, null, undefined), PF.subirAforo(NEG, TERID, String(EV), 210, 'más lugar', undefined)]);
      if (R3.every((x) => x.ok) && estado() === 'true|false|210') vueltas++;
    }
    ok(vueltas === 6, `2 · encender el freno, apagar el aviso y subir el aforo A LA VEZ: quedan los tres cambios (${vueltas} de 6 vueltas)`);
    ok((await PF.cambiarReglasAforo(PAR, PARID, String(EV), { freno: false }, null, undefined)).ok === false && estado() === 'true|false|210', '2 · y otro negocio no toca las reglas de este evento');
    r = await PF.cambiarReglasAforo(NEG, TERID, String(EV), { aforo: 200, aviso: true }, 'como estaba', undefined);
    ok(r.ok && estado() === 'true|true|200', '2 · las reglas vuelven a como estaban');
    // Lo mismo en reentrada, ID, cierre y aforo por puerta.
    const RP = (x) => D.tx((c) => PQ.reglasPuerta(NEG, String(EV), x, c)), evR = () => sql(`select reentry || '|' || id_required || '|' || coalesce(door_close_after_min::text, 'nada') || '|' || coalesce(door_caps, '{}'::jsonb)::text from events where id = ${EV}`), ev0 = evR();
    await RP({ reentrada: false, pideId: false, cierre: null });
    const R4 = await Promise.all([RP({ reentrada: true }), RP({ pideId: true }), RP({ cierre: 120 }), RP({ cap: { puerta: 'Patio', n: 30 } }), RP({ cap: { puerta: 'Azotea', n: 20 } })]);
    ok(R4.every((x) => x.ok) && /^true\|true\|120\|/.test(evR()) && /"Patio": 30/.test(evR()) && /"Azotea": 20/.test(evR()), `2 · reentrada, ID, cierre y el aforo de dos puertas a la vez: quedan los cinco (${evR()})`);
    ok((await RP({ cap: { puerta: 'Patio', n: 0 } })).ok === false && (await RP({ cap: { puerta: 'Patio', n: null } })).ok && !/Patio/.test(evR()) && /Azotea/.test(evR()), '2 · un aforo de puerta en 0 no se guarda, y quitar una puerta deja las demás');
    const [re0, id0, ci0] = ev0.split('|');
    await RP({ reentrada: re0 === 'true', pideId: id0 === 'true', cierre: ci0 === 'nada' ? null : Number(ci0), cap: { puerta: 'Azotea', n: null } });
    ok(evR() === ev0, '2 · y las reglas del evento vuelven a como estaban');
    // El freno con boletos y SIN aforo puesto (revisión del Super Admin): antes el tope era 0 (sin freno) aunque el panel decía que frena al 100 %. Ahora
    // frena en el aforo de la fecha (puerta_aforo: lo que se puede vender; las cortesías salen del mismo cupo). Un boleto fuera del cupo no pasa.
    const EV4 = evento(NEG, 'Boletos sin aforo'), F4 = fecha(EV4);
    sql(`update ticket_stock set quantity = 2 where event_date_id = ${F4}`);
    const T4 = [boleto(EV4, F4, C1), boleto(EV4, F4, C2)];
    T4.push(sql(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, holder_name, admits, kind, price_cents, fee_cents)
      select event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, holder_name, admits, kind, price_cents, fee_cents from tickets where id = ${T4[1]} returning id`).split('\n')[0]);
    const S4 = sesion(F4, ST1, U1, 'Principal');
    const r4 = [];
    for (const t of T4) r4.push(sql(`select result from puerta_entrada('${uuid()}', ${S4}, '${U1}', ${t}, ${sql(`select qr_ver from tickets where id = ${t}`)}, '${sha(RUN + 'f4')}', 'in', null, null, now(), false)`));
    ok(sql(`select count(*) from event_door_rules where event_id = ${EV4}`) === '0' && sql(`select puerta_aforo(${F4})`) === '2' && r4.join(',') === 'valid,valid,over_capacity' && sql(`select inside_n from event_dates where id = ${F4}`) === '2',
      '2 · con boletos y sin aforo puesto, el freno (de fábrica) frena en lo que se puede vender: 2 entran, el tercero «aforo lleno»');
    // El aviso que no sale se vuelve a intentar: la marca queda sin sent_at hasta que el aviso sale (antes se perdía para siempre).
    const sinAviso = await PF.avisoAforo(F4);
    ok(sinAviso === false && sql(`select count(*) || '|' || count(sent_at) || '|' || min(capacity) from door_capacity_alerts where event_date_id = ${F4}`) === '1|0|2' && sql(`select count(*) from notifications where tpl = 'puerta_aforo' and ref_id = '${F4}'`) === '0',
      '2 · si el aviso al dueño falla, la marca queda sin «mandado» (sent_at) y no hay aviso');
    const llamadas = [];
    const PF2 = cargar('apps/web/lib/puerta-flujo.ts', { './db': D, './csv': cargar('apps/web/lib/csv.ts'), './puerta-comun': cargar('apps/web/lib/puerta-comun.ts'), './avisos': { avisarNegocio: async (...a) => { llamadas.push(a); return true; } } });
    const conAviso = await PF2.avisoAforo(F4);
    ok(conAviso === true && llamadas.length === 1 && llamadas[0][0] === NEG && llamadas[0][1] === 'puerta_aforo' && llamadas[0][3]?.unaVez === `puerta_aforo:${F4}:2`
      && sql(`select count(*) || '|' || count(sent_at) from door_capacity_alerts where event_date_id = ${F4}`) === '1|1',
      '2 · la entrada siguiente lo vuelve a intentar: sale (una vez por fecha y aforo: puerta_aforo:fecha:aforo) y queda marcado como mandado');
    ok((await PF2.avisoAforo(F4)) === false && llamadas.length === 1, '2 · ya mandado, no se repite');

    // ── 3 · Sin conexión: el mismo boleto en dos teléfonos → duplicado con su primer escaneo e incidencia ESCALADA sola ──
    const tOff = T[25], qOff = qrDe(tOff), idA = uuid(), idB = uuid(), ahora = Date.now();
    // Sube primero la Lateral (escaneó DESPUÉS): entra; al subir la Principal (escaneó antes) la base rehace y la Lateral queda corregida a «duplicate».
    const cB = await api(a2, '/api/puerta/escanear', { tipo: 'cola', sesion: SB, ahora: Date.now(), escaneos: [{ id: idB, at: ahora - 30000, tipo: 'qr', qr: qOff, dir: 'in', n: 1, entro: true, res: 'valid' }] });
    const cA = await api(a1, '/api/puerta/escanear', { tipo: 'cola', sesion: SA, ahora: Date.now(), escaneos: [{ id: idA, at: ahora - 60000, tipo: 'qr', qr: qOff, dir: 'in', n: 1, entro: true, res: 'valid' }] });
    ok(cA.ok && cB.ok, '3 · las dos colas sin conexión suben (primero la del que escaneó después)');
    ok(sql(`select resolution || '|' || coalesce(first_scan_id::text, '') from ticket_scan_fixes where scan_id = '${idB}' order by id desc limit 1`) === `duplicate|${idA}`, '3 · la corrección de la Lateral (ticket_scan_fixes, sin tocar el escaneo) dice «duplicate» y cuál fue el primero');
    const gano = sql(`select id from ticket_scans_ef where ticket_id = ${tOff} and resolution = 'accepted'`), dup = sql(`select id || '|' || coalesce(first_scan_id::text, '') from ticket_scans_ef where ticket_id = ${tOff} and resolution = 'duplicate'`).split('|');
    ok(gano === idA && dup[0] === idB && dup[1] === idA && sql(`select entered_n from ticket_entries where ticket_id = ${tOff} and event_date_id = ${F}`) === '1', '3 · gana el de la hora que cuenta más temprana (Principal); el otro queda «duplicate» y apunta al primero (first_scan_id)');
    const inc = sql(`select id || '|' || source || '|' || (escalated_at is not null) || '|' || admin_state || '|' || priority || '|' || (due_at between now() + interval '23 hours' and now() + interval '25 hours') from door_incidents where kind = 'duplicado' and auto and scan_id = '${idB}'`).split('|');
    ok(inc[1] === 'sistema' && inc[2] === 'true' && inc[3] === 'nueva' && inc[4] === 'normal' && inc[5] === 'true', '3 · la incidencia del duplicado nace sola (origen «sistema»), escalada a To\'Latino, «nueva», con plazo de 24 h (Configuración)');
    ok(sql(`select string_agg(kind, ',' order by id) from door_incident_events where incident_id = ${inc[0]}`) === 'creada,escalada', '3 · su línea de tiempo: creada y escalada');
    const rep = await api(a2, '/api/puerta/escanear', { tipo: 'cola', sesion: SB, ahora: Date.now(), escaneos: [{ id: idB, at: ahora - 30000, tipo: 'qr', qr: qOff, dir: 'in', n: 1, entro: true, res: 'valid' }] });
    ok(rep.ok && sql(`select count(*) from door_incidents where kind = 'duplicado' and scan_id = '${idB}'`) === '1', '3 · la misma cola otra vez no abre otra incidencia');
    // Intentos en serie con el mismo QR (en línea): el 3.º en 10 min abre «serie», escalada y de prioridad alta; el 4.º no abre otra.
    const tSer = T[0], qSer = qrDe(tSer);
    for (let i = 0; i < 4; i++) await qr(i % 2 ? a2 : a1, i % 2 ? SB : SA, qSer);
    const ser = sql(`select count(*) || '|' || min(source) || '|' || bool_and(escalated_at is not null) || '|' || min(priority) from door_incidents where kind = 'serie' and ticket_id = ${tSer} and event_date_id = ${F}`).split('|');
    ok(ser[0] === '1' && ser[1] === 'sistema' && ser[2] === 'true' && ser[3] === 'alta', '3 · intentos en serie con el mismo QR ya usado: una sola incidencia «serie», sola, escalada y de prioridad alta');

    // ── 3b · Subir una cola y escanear en línea en la MISMA puerta a la vez (revisión de 964cd51b) ──
    // Cada ronda: 3 boletos entran en línea por la Principal; después, A LA VEZ, la Lateral sube su cola con esos 3 (escaneados antes, sin señal:
    // la base rehace y corrige el de la Principal → toma la fecha y el contador de la Principal) y escanea en línea 6 boletos nuevos (su contador y
    // la fecha). Con el orden de 964cd51b (contador antes que la fecha en el escaneo en línea) esto se abrazaba (40P01). Directo en la base
    // (psql, sin reintento): cualquier abrazo sale como error y lo cuenta pg_stat_database.
    const abrazos = () => Number(sql(`select deadlocks from pg_stat_database where datname = current_database()`));
    const ab0 = abrazos(), ent0 = sql(`select entered_n from event_dates where id = ${F}`), entP0 = sql(`select coalesce(sum(entered_n), 0) from door_counts where event_date_id = ${F}`);
    const malos = [], XS = [];
    const t3b = Date.now();
    const BX = boletos(EV, F, C1, 24), BN = boletos(EV, F, C2, 48);
    const ver = (x) => `(select qr_ver from tickets where id = ${x})`;
    for (let ronda = 0; ronda < 8; ronda++) {
      const X = BX.slice(ronda * 3, ronda * 3 + 3), N = BN.slice(ronda * 6, ronda * 6 + 6);
      XS.push(...X);
      const antes = await Promise.all(X.map((x) => sqlAsync(`select result from puerta_entrada('${uuid()}', ${SA}, '${U1}', ${x}, ${ver(x)}, null, 'in', null, null, now(), false)`)));
      antes.forEach((o) => { if (o.err || o.out !== 'valid') malos.push(`previo: ${o.out} ${o.err.split('\n')[0]}`); });
      const res = await Promise.all([
        ...X.map((x) => sqlAsync(`select resolution from puerta_offline('${uuid()}', ${SB}, '${U2}', ${x}, ${ver(x)}, null, 'in', 1, null, now() - interval '10 minutes', 0, false, true, 'valid', null)`)),
        ...N.map((x) => sqlAsync(`select result from puerta_entrada('${uuid()}', ${SB}, '${U2}', ${x}, ${ver(x)}, null, 'in', null, null, now(), false)`)),
      ]);
      res.forEach((o, i) => { if (o.err) malos.push(o.err.split('\n')[0]); else if (o.out !== (i < 3 ? 'accepted' : 'valid')) malos.push(`resultado ${o.out}`); });
    }
    await new Promise((r) => setTimeout(r, 1500)); // las estadísticas de cada conexión (psql ya salió) llegan al cerrar
    const ab = abrazos() - ab0;
    ok(BX.length === 24 && BN.length === 48 && malos.length === 0 && ab === 0, `3b · 8 rondas de cola + escaneo en línea en la misma puerta a la vez (72 boletos, ${((Date.now() - t3b) / 1000).toFixed(1)} s): sin abrazo mortal (deadlocks +${ab}) ni errores${malos.length ? ': ' + [...new Set(malos)].slice(0, 3).join(' · ') : ''}`);
    ok(sql(`select count(*) from ticket_scans_ef where ticket_id in (${XS.join(',')}) and resolution = 'duplicate' and door_name = 'Principal'`) === String(XS.length) && sql(`select count(*) from ticket_entries where ticket_id in (${XS.join(',')}) and entered_n = 1`) === String(XS.length),
      '3b · cada boleto de la cola quedó con una sola entrada (gana la Lateral, que escaneó antes; la Principal queda «duplicate»)');
    const ent1 = sql(`select entered_n from event_dates where id = ${F}`), entP1 = sql(`select coalesce(sum(entered_n), 0) from door_counts where event_date_id = ${F}`);
    ok(Number(ent1) - Number(ent0) === 72 && Number(entP1) - Number(entP0) === 72, `3b · las cifras cuadran: entraron +${Number(ent1) - Number(ent0)} en la fecha y +${Number(entP1) - Number(entP0)} sumando las puertas (72)`);

    // ── 4 · Revocado no escanea; sin sesión no hay escaneo; portero de otro evento no lee la lista ──
    ok(!(await PF.revocarSesion(PAR, PARID, SB, 'no es mío', undefined)).ok, '4 · otro negocio no revoca esta puerta');
    r = await PF.revocarSesion(NEG, TERID, SB, 'perdió el teléfono', undefined);
    ok(r.ok && sql(`select ended_by || '|' || (revoked_at is not null) || '|' || revoked_by || '|' || revoke_reason from door_sessions where id = ${SB}`) === `revoked|true|${TERID}|perdió el teléfono`, '4 · el negocio revoca el teléfono de Gus: queda cerrado, con la hora, quién y por qué');
    ok(!(await PF.revocarSesion(NEG, TERID, SB, 'otra vez', undefined)).ok, '4 · una revocada no se revoca dos veces');
    const tr = await apiRaw(a2, '/api/puerta/escanear', { sesion: SB, tipo: 'qr', qr: qrDe(T[26]), id: uuid(), at: Date.now(), dir: 'in' });
    ok(tr.st === 403 && /cerrada/.test(tr.t) && sql(`select coalesce(entered_n, 0) from ticket_entries where ticket_id = ${T[26]}`) === '', '4 · el teléfono revocado ya no escanea (403, «puerta cerrada»); el boleto no entró');
    const trc = await apiRaw(a2, '/api/puerta/escanear', { tipo: 'cola', sesion: SB, ahora: Date.now(), escaneos: [{ id: uuid(), at: Date.now() - 5000, tipo: 'qr', qr: qrDe(T[26]), dir: 'in', n: 1, entro: true, res: 'valid' }] });
    ok(trc.st === 403 && /revocada/.test(trc.t) && sql(`select count(*) from ticket_scans where ticket_id = ${T[26]}`) === '0', '4 · ni sube su cola sin conexión (revocada): no queda nada');
    ok(sqlErr(`select puerta_entrada('${uuid()}', ${SB}, '${U2}', ${T[26]}, 1, null, 'in', null, null, now(), false)`).includes('puerta_cerrada'), '4 · la base tampoco: puerta_entrada con la sesión revocada → excepción («puerta_cerrada»)');
    const sinS = await apiRaw(a1, '/api/puerta/escanear', { sesion: '', tipo: 'qr', qr: qrDe(T[26]), id: uuid(), at: Date.now(), dir: 'in' });
    const ajenaS = await apiRaw(a3, '/api/puerta/escanear', { sesion: SA, tipo: 'qr', qr: qrDe(T[26]), id: uuid(), at: Date.now(), dir: 'in' });
    ok(sinS.st === 403 && ajenaS.st === 403, '4 · sin sesión, o con la sesión de otra persona → 403');
    ok(sqlErr(`select puerta_entrada('${uuid()}', null, '${U1}', ${T[26]}, 1, null, 'in', null, null, now(), false)`).includes('puerta_') && sqlErr(`insert into ticket_scans (id, event_date_id, event_id, city_id, session_id, user_id, door_name, kind, direction, admits_n, first_n, result, resolution) values ('${uuid()}', ${F}, ${EV}, 'hzl', ${SA}, '${U1}', 'Principal', 'ticket', 'in', 1, 1, 'valid', 'accepted')`).includes('puerta_registrar'),
      '4 · en la base: sin sesión no hay escaneo, y nadie escribe un escaneo por fuera (solo puerta_registrar)');
    const otroEv = await qr(a3, SC, qrDe(T[27]));
    ok(otroEv.v?.res === 'wrong_event' && sql(`select count(*) from ticket_entries where ticket_id = ${T[27]}`) === '0', '4 · la portera de otro evento escanea un boleto de este: «no es de este evento», no entra');
    const lista = await apiRaw(a3, '/api/puerta/paquete', { sesion: SA, llave: true });
    ok(lista.st === 403 && !lista.t.includes(String(T[27])), '4 · y no puede bajar la lista (paquete) de esta puerta');
    ok(sqlErr(`select puerta_quien(${F}, ${SC}, '${U3}', null)`).includes('puerta_sin_acceso') && sqlErr(`select puerta_quien(${F}, null, '${U3}', '${PAR}')`).includes('puerta_evento_ajeno'), '4 · puerta_quien: la sesión de otra fecha o un negocio que no es el dueño → excepción');
    const mesaAjena = await PF.llegadaMesa({ puerta: { fecha: F2, userId: U3, sesion: SC } }, T[27], null);
    ok(!mesaAjena.ok, '4 · tampoco marca la llegada de un boleto de otro evento');

    // ── 5 · Historial y libros: solo inserción ──
    const sc1 = sql(`select id from ticket_scans where session_id = ${SA} limit 1`);
    const cambios = [
      `update ticket_scans set result = 'valid' where id = '${sc1}'`, `delete from ticket_scans where id = '${sc1}'`,
      `update ticket_scan_fixes set resolution = 'accepted' where scan_id = '${idB}'`, `delete from ticket_scan_fixes where scan_id = '${idB}'`,
      `update door_incident_events set body = 'x' where incident_id = ${inc[0]}`, `delete from door_incident_events where incident_id = ${inc[0]}`,
      `delete from door_incidents where id = ${inc[0]}`, `delete from door_sessions where id = ${SB}`,
      `update door_counts_hourly set entered_n = 0 where event_date_id = ${F}`, `update door_counts set inside_n = 0 where event_date_id = ${F}`,
      `update door_sessions set revoked_at = null, revoke_reason = null where id = ${SB}`,
    ];
    const caen = cambios.filter((q) => sqlErr(q) !== ''), pasan = cambios.filter((q) => !caen.includes(q));
    ok(caen.length === cambios.length && sql(`select count(*) from ticket_scan_fixes where scan_id = '${idB}'`) !== '0', (pasan.length ? `NO rechazados: ${pasan.join(' · ')} · ` : '') + `5 · el historial no se cambia ni se borra: ${caen.length}/${cambios.length} cambios rechazados por la base (escaneos, correcciones, línea de tiempo, incidencias, sesiones, contadores, revocación)`);

    // ── 6 · Incidencias: el negocio escala y responde; el Super Admin cambia estado y dueño; la nota interna no llega al panel ──
    const incM = sql(`insert into door_incidents (event_date_id, event_id, business_id, city_id, session_id, ticket_id, kind, note, by_user) values (${F}, ${EV}, '', '', ${SA}, ${T[1]}, 'seguridad', 'pelea en la fila', '${U1}') returning id`).split('\n')[0];
    ok(sql(`select source || '|' || (escalated_at is null) from door_incidents where id = ${incM}`) === 'portero|true', '6 · el portero reporta (origen «portero»): no se escala solo');
    ok(!(await PF.subirIncidenciaATolatino(NEG, TERID, incM, '', undefined)).ok, '6 · escalar pide motivo');
    ok(!(await PF.subirIncidenciaATolatino(PAR, PARID, incM, 'no es mía', undefined)).ok, '6 · otro negocio no la escala');
    r = await PF.subirIncidenciaATolatino(NEG, TERID, incM, 'necesitamos ayuda', undefined);
    ok(r.ok && sql(`select admin_state || '|' || priority || '|' || (due_at between now() + interval '3 hours' and now() + interval '5 hours') || '|' || escalated_by from door_incidents where id = ${incM}`) === `nueva|alta|true|${TERID}`, '6 · el negocio la escala con motivo: «nueva», prioridad alta y plazo de 4 h (seguridad)');
    ok(!(await PF.subirIncidenciaATolatino(NEG, TERID, incM, 'otra vez', undefined)).ok, '6 · no se escala dos veces');
    // La cola entera por páginas (cursor): las corridas anteriores dejan sus duplicados escalados (3b crea 24 por corrida).
    const cola = { filas: [] };
    for (let cur = null, i = 0; i < 40; i++) { const pg = await PF.colaIncidencias(STAFF, null, cur); cola.filas.push(...pg.filas); if (!pg.siguiente || (cola.filas.some((x) => x.id === incM) && cola.filas.some((x) => x.id === inc[0]))) break; cur = pg.siguiente; }
    ok(cola.filas.some((x) => x.id === incM) && cola.filas.some((x) => x.id === inc[0]) && cola.filas.findIndex((x) => x.id === incM) < cola.filas.findIndex((x) => x.id === inc[0]), '6 · el Super Admin ve la cola por plazo: la de seguridad (4 h) antes que el duplicado (24 h)');
    ok((await PF.colaIncidencias(SIN, null, null)).filas.length === 0 && !(await PF.estadoIncidencia(SIN, incM, 'en_revision', null, '', undefined)).ok, '6 · sin permiso no ve la cola ni cambia el estado');
    r = await PF.estadoIncidencia(STAFF, incM, 'en_revision', ADMID, '', undefined);
    ok(r.ok && sql(`select admin_state || '|' || admin_owner_id from door_incidents where id = ${incM}`) === `en_revision|${ADMID}`, '6 · el Super Admin la toma: «en revisión», con dueño');
    ok((await PF.notaIncidencia(STAFF, incM, 'nota_interna', 'SECRETO-INTERNO ' + RUN, undefined)).ok && (await PF.notaIncidencia(STAFF, incM, 'mensaje_negocio', '¿Tienen video? ' + RUN, undefined)).ok, '6 · el equipo escribe una nota interna y un mensaje al negocio');
    ok((await PF.responderIncidencia(NEG, TERID, incM, 'Sí, lo mandamos ' + RUN, undefined)).ok && !(await PF.responderIncidencia(PAR, PARID, incM, 'intruso', undefined)).ok, '6 · el negocio responde (y otro negocio no)');
    const vistaN = await PF.incidenciaNegocio(NEG, incM), vistaA = await PF.incidenciaAdmin(STAFF, incM);
    ok(vistaN && !JSON.stringify(vistaN).includes('SECRETO-INTERNO') && JSON.stringify(vistaN).includes('¿Tienen video?') && JSON.stringify(vistaN).includes('Sí, lo mandamos'), '6 · el panel ve el mensaje y su respuesta, NUNCA la nota interna');
    ok(vistaA && vistaA.linea.some((x) => x.interna && x.texto.includes('SECRETO-INTERNO')) && (await PF.incidenciaNegocio(PAR, incM)) === null, '6 · el Super Admin sí la ve (marcada interna); otro negocio no ve la incidencia');
    ok(sqlErr(`select puerta_incidencia_nota(${incM}, '${TERID}', 'nota_interna', 'me cuelo')`).length > 0 && sqlErr(`insert into door_incident_events (incident_id, kind, body, by_user, by_role) values (${incM}, 'nota_interna', 'x', '${ADMID}', 'admin')`).length > 0,
      '6 · en la base: alguien que no es del equipo no escribe una nota interna, y nadie escribe en la línea de tiempo por fuera');
    ok(!(await PF.estadoIncidencia(STAFF, incM, 'resuelta', null, '', undefined)).ok, '6 · resolver pide motivo');
    r = await PF.estadoIncidencia(STAFF, incM, 'resuelta', null, 'se habló con el negocio', undefined);
    ok(r.ok && sql(`select admin_state || '|' || (resolved_at is not null) || '|' || resolution_reason from door_incidents where id = ${incM}`) === 'resuelta|true|se habló con el negocio', '6 · resuelta con motivo');
    ok(!(await PF.estadoIncidencia(STAFF, incM, 'en_revision', null, 'reabrir', undefined)).ok, '6 · una resuelta no se reabre (estado final)');
    ok(sql(`select string_agg(kind, ',' order by id) from door_incident_events where incident_id = ${incM}`) === 'creada,escalada,estado,dueno,nota_interna,mensaje_negocio,respuesta_negocio,estado', '6 · la línea de tiempo lo cuenta todo en orden');
    ok(sql(`select count(*) from audit_entries where action = 'puerta.incidencia' and target_id = '${incM}'`) === '2', '6 · cada cambio del Super Admin queda en la auditoría');

    // ── 7 · Entregas, llegada de mesa, monitor, exportar y cierre ──
    const tGrupo = boleto(EV, F, C1, { admits: 3 });
    const tt = sql(`select id from ticket_types where event_id = ${EV} and cfg_key = 'gen'`);
    let e = await PF.ponerEntrega(NEG, TERID, String(EV), { nombre: { es: 'Pulsera', en: 'Wristband' }, por: 'persona', cantidad: 1, mesas: [], tipos: [tt], activo: true }, undefined);
    ok(e.ok, '7 · el negocio define qué se entrega: una pulsera por persona');
    const seis = await Promise.all(Array.from({ length: 6 }, () => PF.entregar({ puerta: { fecha: F, userId: U1, sesion: SA } }, uuid(), tGrupo, e.id, 1)));
    ok(seis.filter((x) => x.ok).length === 3 && sql(`select given_n || '/' || expected_n from table_handout_totals where ticket_id = ${tGrupo} and handout_type_id = ${e.id}`) === '3/3', '7 · 6 entregas de +1 a la vez para un grupo de 3: entran 3, nunca pasa de lo esperado (3/3)');
    const op = uuid();
    const m1 = await PF.entregar({ negocio: NEG, actorId: TERID, fecha: F }, op, tGrupo, e.id, -1), m2 = await PF.entregar({ negocio: NEG, actorId: TERID, fecha: F }, op, tGrupo, e.id, -1);
    ok(m1.ok && m2.ok && m2.dados === 2 && sql(`select count(*) from table_handouts where op_id = '${op}'`) === '1', '7 · un contramovimiento (−1) desde el panel, repetido con el mismo id: cuenta una vez (2/3)');
    ok(sqlErr(`update table_handouts set delta = 5 where op_id = '${op}'`).length > 0 && sqlErr(`delete from table_handouts where op_id = '${op}'`).length > 0 && sqlErr(`update table_handout_totals set given_n = 3 where ticket_id = ${tGrupo}`).length > 0, '7 · las entregas no se cambian ni se borran, y el total lo lleva solo la base');
    ok(!(await PF.entregar({ negocio: PAR, actorId: PARID, fecha: F }, uuid(), tGrupo, e.id, 1)).ok, '7 · otro negocio no marca entregas de este evento');
    const ajeno = await PF.entregar({ negocio: PAR, actorId: PARID, fecha: F }, op, tGrupo, e.id, -1);
    ok(!ajeno.ok && !('dados' in ajeno), '7 · con el id de una entrega ya hecha, otro negocio no recibe los totales (primero el permiso, después lo repetido)');
    const PSA = { puerta: { fecha: F, userId: U1, sesion: SA } };
    let e2 = await PF.ponerEntrega(NEG, TERID, String(EV), { id: e.id, nombre: { es: 'Pulsera', en: 'Wristband' }, por: 'persona', cantidad: 2, mesas: [], tipos: [tt], activo: true }, undefined);
    const m3 = await PF.entregar(PSA, uuid(), tGrupo, e.id, 1), m4 = await PF.entregar(PSA, uuid(), tGrupo, e.id, 1);
    ok(e2.ok && m3.ok && m3.de === 6 && m4.ok && sql(`select given_n || '/' || expected_n from table_handout_totals where ticket_id = ${tGrupo} and handout_type_id = ${e.id}`) === '4/6', '7 · el negocio sube a 2 por persona: lo esperado se pone al día al marcar (4/6)');
    e2 = await PF.ponerEntrega(NEG, TERID, String(EV), { id: e.id, nombre: { es: 'Pulsera', en: 'Wristband' }, por: 'persona', cantidad: 1, mesas: [], tipos: [tt], activo: true }, undefined);
    const m5 = await PF.entregar(PSA, uuid(), tGrupo, e.id, -1);
    ok(e2.ok && m5.ok && m5.dados === 3 && m5.de === 4, `7 · y baja a 1 por persona (3 esperadas) con 4 ya entregadas: lo esperado nunca queda por debajo de lo entregado (${m5.ok ? m5.dados + '/' + m5.de : 'error'})`);
    const tMesa = boleto(EV, F, C2, { mesa: 'vip' });
    const ll1 = await PF.llegadaMesa({ puerta: { fecha: F, userId: U1, sesion: SA } }, tMesa, 4), ll2 = await PF.llegadaMesa({ puerta: { fecha: F, userId: U1, sesion: SA } }, tMesa, 4);
    ok(ll1.ok && ll2.ok && sql(`select count(*) from table_arrivals where ticket_id = ${tMesa} and undone_at is null`) === '1', '7 · la llegada de la mesa se marca una vez (repetir no duplica)');
    ok(!(await PF.deshacerLlegada(PSA, tMesa, '')).ok && !(await PF.deshacerLlegada(PSA, tMesa, 'se equivocó de mesa')).ok && (await PF.deshacerLlegada(PSA, tMesa, 'error')).ok
      && sql(`select undo_reason from table_arrivals where ticket_id = ${tMesa}`) === 'error', '7 · deshacer la llegada pide motivo, la puerta solo manda la CLAVE del motivo (se guarda «error», el texto sale en ES/EN) y la fila queda (no se borra)');
    const QN = { negocio: NEG }, QP = { negocio: PAR };
    const CTX = (fecha, evento) => ({ puerta: { sesion: SA, userId: U1, fecha, evento, negocio: NEG } });
    const mesas = await PF.mesasEntregas(QN, F, String(EV), true);
    ok(mesas.some((x) => x.id === tMesa) && !JSON.stringify(mesas).match(/\+1|570555|_cents/), '7 · la lista de mesas de la fecha sin teléfonos ni montos');
    ok((await PF.mesasEntregas(CTX(F, String(EV)), F, String(EV), true)).some((x) => x.id === tMesa), '7 · la puerta de esa fecha también ve sus mesas');
    ok((await PF.mesasEntregas(QP, F, String(EV), true)).length === 0 && (await PF.mesasEntregas(CTX(F2, String(EV2)), F, String(EV), true)).length === 0,
      '7 · IDOR: otro negocio, o la puerta de otra fecha, con el id de esta fecha y evento no ve las mesas');
    ok((await PF.monitorPuerta(QP, F)) === null && (await PF.monitorPuerta(CTX(F2, String(EV2)), F)) === null && (await PF.historial(QP, F, String(EV), {}, true)).filas.length === 0
      && (await PF.historial(CTX(F2, String(EV2)), F, String(EV), {}, true)).filas.length === 0, '7 · IDOR: ni el monitor ni el historial de esta fecha para otro negocio u otra puerta');
    const mon = await PF.monitorPuerta(QN, F);
    const db = sql(`select inside_n || '|' || entered_n from event_dates where id = ${F}`), hs = sql(`select coalesce(sum(entered_n), 0) || '|' || coalesce(sum(rejected_n), 0) from door_counts_hourly where event_date_id = ${F}`),
      dc = sql(`select sum(entered_n) || '|' || sum(rejected_n) from door_counts where event_date_id = ${F}`);
    ok(mon && `${mon.adentro}|${mon.entraron}` === db && hs === dc, `7 · el monitor dice lo de la base (adentro|entraron ${db}) y la suma por hora cuadra con los contadores por puerta (${dc})`);
    sql(`update tickets set holder_name = '=HYPERLINK(1)' where id = ${T[2]}`);
    const ex = await PF.exportarNegocio(NEG, TERID, String(EV), F, 'asistencia');
    ok(ex.ok && ex.filas >= 40 && !/570555|\+1\d{10}|@|1500|_cents/.test(ex.csv) && ex.csv.includes("'=HYPERLINK(1)"), `7 · el negocio exporta la asistencia (${ex.filas} filas): sin teléfonos, correos ni montos, y la fórmula neutralizada`);
    ok(ex.ok && ex.tope === false && ex.aviso === null && sql(`select count(*) from door_exports where event_id = ${EV} and kind = 'asistencia' and by_role = 'negocio' and by_user = '${TERID}' and rows_n = ${ex.filas} and not capped`) === '1', '7 · la exportación queda (door_exports, sin tope)');
    const exNo = await PF.exportarAdmin(STAFF, F, 'nada', 'revisión del caso');
    ok(!exNo.ok && /no existe/.test(exNo.msg.es), '7 · el Super Admin pide un tipo de exportación que no existe: «no existe» (no un error 500)');
    ok(!(await PF.exportarNegocio(NEG, TERID, String(EV), F, 'auditoria_escaneos')).ok && !(await PF.exportarNegocio(PAR, PARID, String(EV), F, 'asistencia')).ok, '7 · el negocio no exporta la auditoría, y otro negocio no exporta este evento');
    ok(!(await PF.exportarAdmin(STAFF, F, 'auditoria_escaneos', '')).ok && !(await PF.exportarAdmin(SIN, F, 'auditoria_escaneos', 'revisión del caso')).ok, '7 · el Super Admin exporta solo con evt:exportar y motivo');
    const exa = await PF.exportarAdmin(STAFF, F, 'auditoria_escaneos', 'revisión del duplicado');
    ok(exa.ok && exa.csv.includes(idB) && exa.csv.includes(idA) && !/570555|\+1\d{10}/.test(exa.csv) && sql(`select count(*) from audit_entries where action = 'puerta.exportar' and target_id = '${F}' and reason = 'revisión del duplicado'`) === '1',
      '7 · el Super Admin exporta la auditoría de escaneos (con el primer escaneo del duplicado), sin teléfonos, y queda en la auditoría');
    for (const k of ['cierre', 'historial']) { const x = await PF.exportarNegocio(NEG, TERID, String(EV), F, k); ok(x.ok && x.filas > 0, `7 · el negocio exporta «${k}» (${x.filas} filas)`); }
    ok(sqlErr(`update door_exports set reason = 'x' where event_id = ${EV}`).length > 0 && sqlErr(`delete from door_exports where event_id = ${EV}`).length > 0, '7 · las exportaciones no se cambian ni se borran');
    const h = await PF.historial(QN, F, String(EV), { res: 'repetidos' }, true);
    ok(h.filas.length > 0 && h.filas.every((x) => x.resolucion === 'duplicate' || x.res === 'already_used') && h.filas.some((x) => x.primero === idA), '7 · el historial filtra los repetidos (los de sin conexión y los «ya entró») y dice cuál fue el primero');
    // Los chips y los KPI dicen lo mismo: «Repetidos» = dup_n y «Rechazados» = rejected_n de los contadores; cada chip cuenta lo que trae su filtro.
    const kpi = sql(`select sum(dup_n) || '|' || sum(rejected_n) from door_counts where event_date_id = ${F}`).split('|').map(Number);
    ok(h.conteo.repetidos === kpi[0] && h.conteo.rechazados === kpi[1], `7 · el chip «Repetidos» (${h.conteo.repetidos}) y «Rechazados» (${h.conteo.rechazados}) cuadran con los contadores del KPI (${kpi.join(' y ')})`);
    const tot = async (res) => { let c = null, k = 0; for (let i = 0; i < 40; i++) { const p = await PF.historial(QN, F, String(EV), { res, antes: c }, true); k += p.filas.length; if (!p.siguiente) break; c = p.siguiente; } return k; };
    const conteos = [];
    for (const k of ['entradas', 'salidas', 'rechazados', 'repetidos', 'manual', 'offline']) conteos.push([k, h.conteo[k], await tot(k)]);
    ok(conteos.every(([, a, b]) => a === b) && h.conteo.todos === await tot(null), `7 · cada chip cuenta lo que trae su filtro, por cursor: ${conteos.map(([k, a, b]) => `${k} ${a}/${b}`).join(' · ')}`);
    const fila1 = (await PF.historial(QN, F, String(EV), {}, true)).filas[0];
    ok(/^\d{1,2}:\d{2}:\d{2} (AM|PM)$/.test(fila1.seg) && ['in', 'out'].includes(fila1.dir), `7 · cada fila trae la hora del servidor con segundos (${fila1.seg}) y la dirección`);
    const nombreT = sql(`select coalesce(t.holder_name, h.first_name) from tickets t left join users h on h.id = t.holder_user_id where t.id = ${T[0]}`), c4 = sql(`select right(code, 4) from tickets where id = ${T[0]}`);
    const bq = await PF.historial(QN, F, String(EV), { q: nombreT.slice(0, 5) }, true), b4 = await PF.historial(QN, F, String(EV), { q: c4 }, true);
    ok(bq.filas.length > 0 && bq.filas.some((x) => x.nombre.toLowerCase().startsWith(nombreT.slice(0, 5).toLowerCase())) && b4.filas.some((x) => x.c4 === c4) && bq.conteo.todos < h.conteo.todos,
      `7 · la búsqueda va al servidor: por nombre («${nombreT.slice(0, 5)}» → ${bq.filas.length}) y por los últimos 4 del código (${c4} → ${b4.filas.length}); los chips cuentan dentro de la búsqueda`);
    const porB = await PF.historial(QN, F, String(EV), { portero: h.porteros.find((x) => /Gus/.test(x.nombre))?.k }, true);
    ok(h.porteros.length >= 2 && porB.filas.length > 0 && porB.filas.every((x) => /Gus/.test(x.portero)), `7 · el filtro por portero (${h.porteros.map((x) => x.nombre).join(', ')}): solo lo que escaneó Gus`);
    // ── 8 · Lo que piden las pantallas aprobadas (11, 30, rechazos) ──
    // La llegada: quién la marcó y en qué puerta (pantalla 30: «10:31 PM · la marcó Fer P. en Principal»).
    await PF.llegadaMesa(PSA, tMesa, 4);
    let fm = (await PF.mesasEntregas(QN, F, String(EV), true)).find((x) => x.id === tMesa);
    ok(fm && fm.llego && fm.llegoQuien === sql(`select first_name || ' ' || left(last_name, 1) || '.' from users where id = '${U1}'`) && fm.llegoPuerta === 'Principal' && fm.c4.length === 4, `8 · la mesa dice quién marcó la llegada y en qué puerta (${fm?.llego} · ${fm?.llegoQuien} en ${fm?.llegoPuerta})`);
    // La nota para el equipo: opcional, hasta 120, sin teléfonos; cada cambio queda (solo inserción, con quién, puerta y ciudad).
    ok(!(await PF.notaMesa(PSA, tMesa, 'x'.repeat(121))).ok && !(await PF.notaMesa(PSA, tMesa, 'Llamen al 570 555 0122')).ok
      && sqlErr(`select puerta_mesa_nota(${F}, ${tMesa}, '${U1}', ${SA}, null, 'llamar al (570) 555-0122')`).includes('puerta_nota_telefono'), '8 · la nota de la mesa: más de 120 o con teléfono no se guarda (la lib y la base)');
    const n1 = await PF.notaMesa(PSA, tMesa, 'Botella  sin hielo '), n1b = await PF.notaMesa(PSA, tMesa, 'Botella sin hielo'), n2 = await PF.notaMesa({ negocio: NEG, actorId: TERID, fecha: F }, tMesa, 'Cumpleaños de Ana');
    ok(n1.ok && n1b.ok && n2.ok && sql(`select string_agg(body || '|' || source || '|' || coalesce(door_name, '-') || '|' || city_id || '|' || business_id, ',' order by id) from table_notes where ticket_id = ${tMesa}`)
      === `Botella sin hielo|puerta|Principal|hzl|${NEG},Cumpleaños de Ana|panel|-|hzl|${NEG}`, '8 · la nota queda con quién, desde qué puerta (o el panel), ciudad y negocio; la misma nota otra vez no deja otra fila');
    fm = (await PF.mesasEntregas(CTX(F, String(EV)), F, String(EV), true)).find((x) => x.id === tMesa);
    ok(fm?.nota === 'Cumpleaños de Ana', '8 · la mesa muestra la última nota');
    ok(!(await PF.notaMesa({ negocio: PAR, actorId: PARID, fecha: F }, tMesa, 'ajena')).ok && !(await PF.notaMesa({ puerta: { fecha: F2, userId: U3, sesion: SC } }, tMesa, 'ajena')).ok
      && !(await PF.notaMesa(PSA, tGrupo, 'no es mesa')).ok, '8 · otro negocio, la puerta de otro evento o un boleto que no es de mesa no dejan nota');
    ok(sqlErr(`update table_notes set body = 'x' where ticket_id = ${tMesa}`).length > 0 && sqlErr(`delete from table_notes where ticket_id = ${tMesa}`).length > 0
      && sqlErr(`insert into table_notes (event_date_id, event_id, business_id, city_id, ticket_id, body, source, by_user) values (${F}, ${EV}, '${NEG}', 'hzl', ${tMesa}, 'a mano', 'panel', '${TERID}')`).length > 0, '8 · las notas no se cambian, no se borran ni se escriben fuera de la base de la puerta');
    // Grupo: la pregunta previa trae solo los últimos 4 del código (pantalla «VIP · ··8841»).
    const tG2 = boleto(EV, F, C3, { admits: 3 }), c4G = sql(`select right(code, 4) from tickets where id = ${tG2}`);
    const pg = await api(a1, '/api/puerta/escanear', { sesion: SA, tipo: 'qr', qr: qrDe(tG2), id: uuid(), at: Date.now(), dir: 'in', previo: true });
    ok(pg.pregunta && pg.pregunta.code === c4G && !JSON.stringify(pg).includes(sql(`select code from tickets where id = ${tG2}`)), `8 · la pregunta del grupo trae solo los últimos 4 (··${pg.pregunta?.code}), nunca el código entero`);
    // Transferido: la puerta pregunta ANTES de marcar (pantalla 11 «Entró / No entra»); con el mismo id, «Entró» marca y el veredicto es verde.
    const transferir = (de) => { const nuevo = boleto(EV, F, C2), opV = sql(`select operation_id from tickets where id = ${de}`);
      sql(`insert into ticket_transfers (ticket_id, operation_id, event_date_id, city_id, from_user_id, to_phone_enc, to_phone_hash, to_last2, claim_hash, status, new_ticket_id, claimed_by, expires_at, claimed_at)
        values (${de}, ${opV}, ${F}, 'hzl', '${uid(C1)}', '\\x00'::bytea, '${sha('to' + RUN + de)}', '99', '${sha('cl' + RUN + de)}', 'claimed', ${nuevo}, '${uid(C2)}', now() + interval '1 day', now())`);
      // La base crea la transferencia «pendiente» (el disparador manda) y la reclama un cambio de estado, como en la app.
      sql(`update ticket_transfers set status = 'claimed', new_ticket_id = ${nuevo}, claimed_by = '${uid(C2)}', claimed_at = now() where ticket_id = ${de} and status = 'pending'`);
      return nuevo; };
    const tX1 = transferir(T[31]), idX = uuid();
    const px = await api(a1, '/api/puerta/escanear', { sesion: SA, tipo: 'qr', qr: qrDe(tX1), id: idX, at: Date.now(), dir: 'in', previo: true });
    ok(px.pregunta && px.pregunta.transferido === true && px.pregunta.id === idX && px.pregunta.code?.length === 4 && sql(`select count(*) from ticket_scans where ticket_id = ${tX1}`) === '0',
      '8 · un boleto transferido (de una persona) primero PREGUNTA «Entró / No entra» y no marca nada todavía');
    const cx = await api(a1, '/api/puerta/escanear', { sesion: SA, tipo: 'qr', qr: qrDe(tX1), id: idX, at: Date.now(), dir: 'in', revisado: true });
    const cx2 = await api(a1, '/api/puerta/escanear', { sesion: SA, tipo: 'qr', qr: qrDe(tX1), id: idX, at: Date.now(), dir: 'in', revisado: true });
    ok(cx.v?.res === 'valid' && cx.v.tono !== 'warn' && cx.v.transferido === true && cx2.v?.res === 'valid' && sql(`select entered_n from ticket_entries where ticket_id = ${tX1} and event_date_id = ${F}`) === '1',
      `8 · «Entró» (el mismo id) marca la entrada una vez y el veredicto ya no es ámbar (tono ${cx.v?.tono}); repetir el toque no cuenta dos veces`);
    const tX2 = transferir(T[32]);
    const dx = await qr(a1, SA, qrDe(tX2));
    ok(dx.v?.res === 'valid' && dx.v.tono === 'warn', '8 · sin la pregunta previa (app vieja), el transferido sigue entrando en ámbar (revisa)');
    // Devuelto: el rechazo dice el día de la devolución («se devolvió el jue 3 dic»).
    const tD = boleto(EV, F, C1);
    sql(`update tickets set status = 'refunded' where id = ${tD}`);
    sql(`insert into ticket_log (ticket_id, city_id, kind, by_kind, reason, at) values (${tD}, 'hzl', 'devuelto', 'system', 'prueba', '2026-12-03 20:00 America/New_York')`);
    const rd = await qr(a1, SA, qrDe(tD));
    ok(rd.v?.res === 'refunded' && ['jue 3 dic', 'Thu Dec 3'].includes(rd.v.devuelto) && rd.v.code?.length === 4, `8 · un boleto devuelto: «se devolvió el ${rd.v?.devuelto}» y solo los últimos 4 (··${rd.v?.code})`);
    const vv = await qr(a1, SA, qrDe(T[33]));
    ok(vv.v?.res === 'valid' && vv.v.code === sql(`select right(code, 4) from tickets where id = ${T[33]}`), '8 · el veredicto de la puerta trae solo los últimos 4 del código');
    // Cierre de puerta por hora (door_close_at, hora local): la noche empezó hace 30 min y la hora de cerrar ya pasó → la puerta cierra.
    sql(`update event_dates set starts_at = now() - interval '30 minutes', doors_at = now() - interval '30 minutes' where id = ${F}`);
    const pasada = sql(`select to_char((now() - interval '2 minutes') at time zone 'America/New_York', 'HH24:MI')`);
    r = await PF.ponerReglasAforo(NEG, TERID, String(EV), { aforo: 200, avisoPct: 90, freno: true, cierre: pasada }, 'cerramos temprano', undefined);
    const cerrado = await qr(a1, SA, qrDe(T[30]));
    ok(r.ok && cerrado.v?.res === 'door_closed' && sql(`select coalesce(sum(entered_n), 0) from ticket_entries where ticket_id = ${T[30]}`) === '0', `7 · con la hora de cerrar la puerta (${pasada}) ya pasada, no entra nadie más («puerta cerrada»)`);
    ok(sql(`select result from puerta_noche('${uuid()}', ${SA}, '${U1}', ${NOCHE}, 1)`) === 'door_closed', '7 · tampoco la Noche: después de la hora de cerrar, la lista no entra («puerta cerrada»)');
    // Varios días (kind span): un pase de los dos días, comprado para el día 1, recibe su entrega el día 2 (la misma regla que la entrada).
    const EVS = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, rsvp_capacity, party_max, kind, span_days, day_cap)
      values ('', 'hzl', '${NEG}', 'noche', '{"es":"Festival ${TAG}","en":"Festival ${TAG}"}', (now() at time zone 'America/New_York')::date, ${H0}, ${H0 + 180}, 'tickets', 'live', now(), now(), '${ADMID}', 0, '${ADMID}', 0,
              '${JSON.stringify([{ id: 'gen', n: { es: 'Pase', en: 'Pass' }, s: { es: '', en: '' }, p: 1500, cap: 20, off: false }])}'::jsonb, '[]'::jsonb, 0, 1, 'span', 2, 0) returning id`).split('\n')[0];
    sql(`select evt_sincronizar_fechas(${EVS})`);
    const [FS0, FS1] = sql(`select string_agg(id::text, ',' order by day_index) from event_dates where event_id = ${EVS}`).split(',');
    const ttS = sql(`select id from ticket_types where event_id = ${EVS} and cfg_key = 'gen'`);
    const opS = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, confirmed_at, client_key, is_test, pay_status)
      values ('B-' || nextval('ticket_order_seq'), 'tickets', 'hzl', '${NEG}', '${uid(C3)}', 'confirmed', jsonb_build_object('event_id', '${EVS}', 'event_date_id', '${FS0}'), 1500, 1500, 'app', now(), gen_random_uuid(), true, 'captured') returning id`).split('\n')[0];
    const tPase = sql(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents, valid_days)
      values (${FS0}, ${EVS}, 'hzl', ${ttS}, ${opS}, '${uid(C3)}', 1, 'paid', 1500, 175, '{0,1}') returning id`).split('\n')[0];
    const eS = await PF.ponerEntrega(NEG, TERID, String(EVS), { nombre: { es: 'Pulsera del día', en: 'Day wristband' }, por: 'persona', cantidad: 1, mesas: [], tipos: [ttS], activo: true }, undefined);
    const dia2 = eS.ok ? await PF.entregar({ negocio: NEG, actorId: TERID, fecha: FS1 }, uuid(), tPase, eS.id, 1) : eS;
    ok(FS1 && sql(`select bol_vale_en(${tPase}, ${FS1})`) === 't' && dia2.ok && dia2.dados === 1, `7 · varios días: el pase de los dos días recibe su entrega el día 2 (la regla de la entrada, bol_vale_en)${dia2.ok ? '' : ': ' + JSON.stringify(dia2)}`);
    ok(err.length === 0, 'sin errores de página' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally {
    limpiar();
    await br.close();
    await D.cerrarDb?.().catch?.(() => {});
  }
  console.log(`\n${n} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
