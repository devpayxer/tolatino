// 9a-adm · La puerta, Super Admin (puerta-flujo-completo.md §4 y §5; maqueta /diseno-puerta 42 · 43 · 44): la cola de incidencias de puerta, una incidencia y la auditoría de una
// fecha con sus exportaciones. Todo contra el servidor y la base REALES (navegador para el Super Admin y el panel; la lib real de lib/puerta-flujo.ts para el negocio).
//   1 · La cola: de las ciudades del equipo, por plazo (la vencida primero, luego seguridad a 4 h, luego las de 24 h), con cursor (50 por página, sin repetir ni saltar),
//       filtro por estado; el equipo con otra ciudad no ve nada ni por su número; el que solo mira no tiene botones.
//   2 · Una incidencia: tomarla (en revisión, con dueño), nota interna (solo el equipo), escribir al negocio, el negocio responde, esperando al negocio, resolver con motivo:
//       «resuelta» es final (ni por la pantalla ni por la lib ni por la base).
//   3 · La nota interna nunca sale al negocio: ni su vista (incidenciaNegocio) ni el HTML de su panel.
//   4 · La auditoría de una fecha: cifras, sesiones de portero, escaneos con cursor y filtro, lo que hizo el negocio.
//   5 · Exportar: sin evt:exportar → no (pantalla y lib), sin motivo → no, con motivo → CSV sin teléfonos ni correos y su fila en door_exports (y la auditoría); otra ciudad → no.
// Deja los datos en estado final (incidencias resueltas, eventos cancelados, boletos anulados, sesiones cerradas); lo de solo inserción queda.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto');
const { S, B, sql, sqlErr, api, entrar, uid, firmar } = require('../lib/g6-comun.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const OUT = S + '/cap/';
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 400)); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const btn = (p, t) => p.locator('button, [role="button"]', { hasText: t });
const RUN = Date.now().toString(36), TAG = `[p9d ${RUN}]`;
const C1 = '5705550122', C2 = '5705550299', C3 = '5705550288', TERRAZA = '5705550366', ADM = '5705550199', LECTURA = '5705550931', GINA = '5705550932', CIUDAD_RDG = '5705559702', MIA = '5705550933';
const P1 = '5705550571', P2 = '5705550572';
const NEG = 'la-terraza-night';
const uuid = () => crypto.randomUUID();
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const SECRETO = `SECRETO-INTERNO-${RUN}`, MENSAJE = `¿Tienen video de la fila? ${RUN}`, RESPUESTA = `Sí, lo mandamos ${RUN}`;

(async () => {
  const t0 = Date.now();
  const D = cargar('apps/web/lib/db.ts');
  const PF = cargar('apps/web/lib/puerta-flujo.ts', { './db': D, './csv': cargar('apps/web/lib/csv.ts'), './puerta-comun': cargar('apps/web/lib/puerta-comun.ts') });
  // El equipo de solo lectura de ESTA corrida (propio: su teléfono es de la prueba; al terminar queda «removed»).
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id) values ('+1${LECTURA}', now(), 'Lola', 'Lectura', 'hzl') on conflict (phone) do nothing;
       insert into staff_mfa_pruebas (phone, note) values ('+1${LECTURA}', 'pta9d · Solo lectura propia de la corrida') on conflict do nothing`);
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id) values ('+1${GINA}', now(), 'Gina', 'Hazleton', 'hzl') on conflict (phone) do nothing`);
  const ADMID = uid(ADM), TERID = uid(TERRAZA);
  // Mía: del equipo (Ciudad · Hazleton, decide incidencias) y ADEMÁS del panel de La Terraza (business_members): no decide ni recibe las de su negocio (la base).
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id) values ('+1${MIA}', now(), 'Mía', 'Doble', 'hzl') on conflict (phone) do nothing`);
  sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${uid(MIA)}', 'ciudad', '{hzl}', 'active', '${ADMID}') on conflict (user_id) do update set role = excluded.role, cities = excluded.cities, status = 'active'`);
  if (sql(`select count(*) from business_members where business_id = '${NEG}' and user_id = '${uid(MIA)}' and status = 'active'`) === '0')
    sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${NEG}', '${uid(MIA)}', 'staff', 'Mía D.', '{all}', 'active')`);
  sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${uid(LECTURA)}', 'lectura', '{}', 'active', '${ADMID}'), ('${uid(GINA)}', 'ciudad', '{hzl}', 'active', '${ADMID}') on conflict (user_id) do update set role = excluded.role, cities = excluded.cities, status = 'active'`);
  const permisosDe = (id) => new Set(sql(`select string_agg(p.section || ':' || p.action, ',') from staff_members m join role_permissions p on p.role = m.role where m.user_id = '${id}' and m.status = 'active' and p.allowed`).split(','));
  const staffDe = (tel, cities = []) => { const id = uid(tel), p = permisosDe(id); return { id, cities, puede: (s, a) => p.has(`${s}:${a}`) }; };
  const STAFF = staffDe(ADM), LEC = staffDe(LECTURA), RDG = staffDe(CIUDAD_RDG, ['rdg']);
  const EQUIPO_RDG_VE_HZL = { ...staffDe(ADM), cities: ['rdg'] }; // un Admin con la vista puesta en Reading (el selector del encabezado)
  ok(STAFF.puede('evt', 'exportar') && !LEC.puede('evt', 'exportar') && LEC.puede('evt', 'ver') && !LEC.puede('evt', 'aprobar') && RDG.puede('evt', 'aprobar') && !RDG.puede('evt', 'exportar'), 'los roles de la prueba: Admin exporta; Solo lectura solo mira; Ciudad (Reading) decide pero no exporta');
  const limpiar = () => {
    // Todo lo que esta prueba escaló queda RESUELTO (estado final; nada se borra), los eventos cancelados, los boletos anulados y las sesiones cerradas.
    sql(`select set_config('tl.puerta_inc', 'si', true), set_config('tl.puerta_quien', '${ADMID}', true);
         update door_incidents set admin_state = 'resuelta', resolved_at = now(), resolved_by = '${ADMID}', resolution_reason = 'prueba p9d' where escalated_at is not null and admin_state <> 'resuelta' and event_id in (select id from events where title->>'es' like '%[p9d %')`);
    sql(`update door_sessions set ended_at = now(), ended_by = 'system' where ended_at is null and event_id in (select id from events where title->>'es' like '%[p9d %')`);
    sql(`update door_staff set status = 'removed', removed_at = now(), removed_reason = 'prueba', invite_code = null where status <> 'removed' and phone_last4 in ('${P1.slice(-4)}', '${P2.slice(-4)}')`);
    sql(`update tickets set status = 'void', void_reason = 'prueba' where status in ('valid', 'used') and event_id in (select id from events where title->>'es' like '%[p9d %')`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where title->>'es' like '%[p9d %' and status <> 'cancelled'`);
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
  for (const [tel, a, b] of [[P1, 'Fer', 'Portera'], [P2, 'Gus', 'Portero']]) sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id) values ('+1${tel}', now(), '${a}', '${b}', 'hzl') on conflict (phone) do nothing`);
  const U1 = uid(P1), U2 = uid(P2);
  const CAP = process.env.PTA9D_CAP || '';
  const br = await chromium.launch(), err = [];
  const mira = (p) => { p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|status of 40[134]|Failed to load resource/.test(m.text())) err.push('console: ' + m.text()); }); };
  const nueva = async (w, h, tel, lang) => { const c = await br.newContext({ viewport: { width: w, height: h }, acceptDownloads: true }), p = await c.newPage(); mira(p); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); await entrar(p, tel); p.ctx = c; return p; };
  const cap = async (p, nombre) => { if (CAP) await p.screenshot({ path: `${CAP}/${nombre}.png`, fullPage: true }); };
  const cuenta = (t, x) => t.split(x).length - 1;
  const exportes = () => Number(sql(`select count(*) from door_exports where event_date_id = ${F}`));
  let F = 0, F2 = 0;
  try {
    // ── Preparación: un evento con dos puertas y 55 escaneos (para el cursor), otro con 52 incidencias escaladas (para la cola) ──
    const EV = evento(NEG, 'Noche de la auditoría'); F = fecha(EV);
    const EV2 = evento(NEG, 'Noche de la cola'); F2 = fecha(EV2);
    const ST1 = portero(P1, 'Fer Portera', U1, NEG), ST2 = portero(P2, 'Gus Portero', U2, NEG);
    const SA = sesion(F, ST1, U1, 'Principal'), SB = sesion(F, ST2, U2, 'Lateral'), SC = sesion(F2, ST1, U1, 'Principal');
    const T = boletos(EV, F, C1, 56);
    ok(SA && SB && SC && T.length === 56, 'preparación: dos puertas abiertas en la fecha de la auditoría, otra en la de la cola, 56 boletos');
    for (let i = 0; i < 55; i++) { const r = sql(`select result from puerta_entrada('${uuid()}', ${SA}, '${U1}', ${T[i]}, (select qr_ver from tickets where id = ${T[i]}), '${sha(RUN + i)}', 'in', null, null, now(), false)`); if (r !== 'valid') throw new Error(`escaneo ${i}: ${r}`); }
    const rep = sql(`select result from puerta_entrada('${uuid()}', ${SB}, '${U2}', ${T[0]}, (select qr_ver from tickets where id = ${T[0]}), '${sha(RUN + 'r')}', 'in', null, null, now(), false)`);
    ok(rep === 'already_used' && sql(`select count(*) from ticket_scans where event_date_id = ${F}`) === '56', 'preparación: 55 entradas por la Principal y un repetido por la Lateral (56 escaneos)');
    const base = Number(sql(`select count(*) from door_incidents where escalated_at is not null and admin_state <> 'resuelta'`));
    const incM = sql(`insert into door_incidents (event_date_id, event_id, business_id, city_id, session_id, ticket_id, kind, note, by_user) values (${F}, ${EV}, '', '', ${SA}, ${T[1]}, 'seguridad', 'pelea en la fila ${RUN}', '${U1}') returning id`).split('\n')[0];
    sql(`insert into door_incidents (event_date_id, event_id, business_id, city_id, session_id, kind, note, by_user) select ${F2}, ${EV2}, '', '', ${SC}, 'otro', 'bulk ${RUN} ' || g, '${U1}' from generate_series(1, 52) g`);
    const bulk = sql(`select string_agg(id::text, ',' order by id) from door_incidents where note like 'bulk ${RUN} %'`).split(',');
    ok(bulk.length === 52, 'preparación: 52 incidencias reportadas por el portero (sin escalar todavía)');
    ok((await PF.estadoIncidencia(STAFF, bulk[0], 'en_revision', null, 'x', undefined)).ok === false && (await PF.colaIncidencias(STAFF, null, null)).filas.every((x) => !bulk.includes(x.id)), '1 · una incidencia que el negocio no escaló NO está en la cola (ni se puede decidir)');
    sql(`select puerta_escalar(id, '${NEG}', '${TERID}', 'prueba p9d') from door_incidents where note like 'bulk ${RUN} %'`);
    const rEsc = await PF.subirIncidenciaATolatino(NEG, TERID, incM, 'Una persona sacada del local dice que va a pedir contracargo', undefined);
    ok(rEsc.ok, '1 · el negocio escala la de seguridad con su motivo (plazo 4 h, prioridad alta)');
    const VENC = bulk[0];
    sql(`select set_config('tl.puerta_inc', 'si', true); update door_incidents set due_at = now() - interval '2 hours' where id = ${VENC}`);
    const MINE = new Set([incM, ...bulk]);

    // ── 1 · La cola: por plazo, con cursor ──
    let cur = null, paginas = [], todas = [];
    for (let i = 0; i < 20; i++) { const pg = await PF.colaIncidencias(STAFF, null, cur); paginas.push(pg.filas.length); todas.push(...pg.filas); if (!pg.siguiente) break; cur = pg.siguiente; }
    const ids = todas.map((x) => x.id), orden = todas.map((x) => x.vence);
    ok(ids.length === new Set(ids).size && ids.length === base + 53 && paginas.slice(0, -1).every((x) => x === 50) && paginas.at(-1) <= 50 && paginas.length >= 2, `1 · la cola de las abiertas por cursor: páginas ${paginas.join(' + ')} = ${ids.length} (las ${base} de antes + 53 de esta prueba), sin repetir ni saltar`);
    ok(orden.every((v, i) => i === 0 || orden[i - 1] <= v), '1 · va por plazo: la que vence antes, primero');
    ok(ids.indexOf(VENC) < ids.indexOf(incM) && ids.indexOf(incM) < ids.indexOf(bulk[1]) && todas.find((x) => x.id === VENC).vencida && !todas.find((x) => x.id === incM).vencida && todas.find((x) => x.id === incM).prioridad === 'alta', '1 · primero la vencida, luego la de seguridad (4 h, prioridad alta), luego las de 24 h');
    const nuevas = await PF.colaIncidencias(STAFF, 'nueva', null);
    ok(nuevas.filas.length > 0 && nuevas.filas.every((x) => x.estado === 'nueva') && (await PF.colaIncidencias(STAFF, 'resuelta', null)).filas.every((x) => x.estado === 'resuelta'), '1 · el filtro por estado: «nueva» solo trae nuevas; «resuelta» solo resueltas');
    ok((await PF.colaIncidencias(EQUIPO_RDG_VE_HZL, null, null)).filas.every((x) => x.ciudad !== 'Hazleton') && (await PF.colaIncidencias(RDG, null, null)).filas.every((x) => !MINE.has(x.id)) && (await PF.colaIncidencias(LEC, null, null)).filas.some((x) => x.id === incM),
      '1 · ciudad en todo: con la vista en Reading o el equipo de Reading, nada de Hazleton; Solo lectura (todas las ciudades) sí la ve');
    ok((await PF.incidenciaAdmin(RDG, incM)) === null && !(await PF.estadoIncidencia(RDG, incM, 'en_revision', null, 'no es mía', undefined)).ok && !(await PF.notaIncidencia(RDG, incM, 'nota_interna', 'no es mía', undefined)).ok && sql(`select admin_state from door_incidents where id = ${incM}`) === 'nueva',
      '1 · el equipo de otra ciudad no abre la incidencia por su número, ni cambia su estado, ni escribe');
    // «Pasar a otra persona» y decidir: la BASE (puerta_puede_decidir) exige evt:aprobar, la ciudad de la incidencia y no ser de ese negocio, a quien decide y a quien la recibe.
    const B2 = bulk[2], B3 = bulk[3], MIAID = uid(MIA), dueB2 = () => sql(`select coalesce(admin_owner_id::text, 'nadie') from door_incidents where id = ${B2}`);
    ok(/puerta_inc_dueno/.test(sqlErr(`select puerta_incidencia_admin(${B2}, '${ADMID}', null, '${uid(LECTURA)}', 'pasarla')`)) && /puerta_inc_dueno/.test(sqlErr(`select puerta_incidencia_admin(${B2}, '${ADMID}', null, '${uid(CIUDAD_RDG)}', 'pasarla')`))
      && /puerta_inc_dueno/.test(sqlErr(`select puerta_incidencia_admin(${B2}, '${ADMID}', null, '${MIAID}', 'pasarla')`)) && dueB2() === 'nadie',
      '1 · la base no se la pasa a quien solo mira (sin evt:aprobar), a quien es de otra ciudad (Reading) ni a quien es de ese negocio');
    const rDueno = await PF.estadoIncidencia(STAFF, B2, null, MIAID, 'pasarla', undefined);
    ok(!rDueno.ok && /es de ese negocio/.test(rDueno.msg.es) && dueB2() === 'nadie', `1 · y la lib lo dice en palabras («${rDueno.msg?.es}»), sin la regla en la acción`);
    ok((await PF.estadoIncidencia(STAFF, B2, null, uid(GINA), 'tiene más contexto', undefined)).ok && dueB2() === uid(GINA), '1 · a Gina (Ciudad · Hazleton, decide) sí');
    const MIAS = staffDe(MIA, ['hzl']), rMia = await PF.estadoIncidencia(MIAS, B3, 'en_revision', null, 'la tomo', undefined), nMia = await PF.notaIncidencia(MIAS, B3, 'nota_interna', 'nota de la dueña', undefined);
    ok(MIAS.puede('evt', 'aprobar') && !rMia.ok && !nMia.ok && /No decides/.test(rMia.msg.es) && sql(`select admin_state from door_incidents where id = ${B3}`) === 'nueva' && sql(`select count(*) from door_incident_events where incident_id = ${B3} and kind = 'nota_interna'`) === '0'
      && /puerta_inc_decide/.test(sqlErr(`select puerta_incidencia_nota(${B3}, '${MIAID}', 'mensaje_negocio', 'hola')`)) && /puerta_inc_decide/.test(sqlErr(`select puerta_incidencia_admin(${B3}, '${uid(CIUDAD_RDG)}', 'en_revision', null, 'x')`)),
      '1 · quien es del equipo y de ese negocio no la toma ni le escribe; el de Reading tampoco la decide (la base, aunque se salte la acción)');
    // Los tipos de la cola (pantalla 42) y el título de cada tarjeta (lo que escribió quien la abrió).
    const seg = await PF.colaIncidencias(STAFF, null, null, 'seguridad'), otras = await PF.colaIncidencias(STAFF, null, null, 'duplicado');
    ok(seg.filas.some((x) => x.id === incM) && seg.filas.every((x) => x.kind === 'seguridad') && !otras.filas.some((x) => MINE.has(x.id)) && (await PF.colaIncidencias(STAFF, null, null, 'nada')).filas.length >= seg.filas.length,
      '1 · el filtro por tipo: «Seguridad» trae la de seguridad y solo esas; «Duplicado o reventa» no trae las de esta prueba; un tipo que no existe no filtra');
    ok(seg.filas.find((x) => x.id === incM).titulo === `pelea en la fila ${RUN}`, '1 · cada fila trae su título (lo que escribió el portero; nunca la nota interna)');

    // ── La pantalla de la cola (Super Admin, escritorio) ──
    const pa = await nueva(1280, 900, ADM);
    await pa.goto(B + '/admin/eventos/puerta/incidencias');
    ok(await contiene(pa, 'Incidencias de puerta', 20000) && await contiene(pa, 'ABIERTAS') && await contiene(pa, 'VENCIDAS') && await contiene(pa, 'SIN TOMAR') && await contiene(pa, 'RESUELTAS · 7 DÍAS') && await contiene(pa, `PI-${VENC}`) && await contiene(pa, 'VENCIDO 2 H'), '1 · la pantalla: KPI (abiertas, vencidas, sin tomar, resueltas · 7 días) y la cola con la vencida arriba («VENCIDO 2 H»)');
    const tq = await texto(pa);
    const abiertasUI = Number(/ABIERTAS (\d+)/.exec(tq)[1]);
    ok(abiertasUI === base + 53 && cuenta(tq, 'PI-') === 50, `1 · ABIERTAS = ${abiertasUI} (las de la base) y 50 tarjetas en la primera página`);
    await clic(pa.getByText('→', { exact: true })); await espera(async () => /antes=/.test(pa.url()));
    ok(await espera(async () => cuenta(await texto(pa), 'PI-') === base + 53 - 50) && /antes=/.test(pa.url()) && !(await texto(pa)).includes(`PI-${VENC}`), `1 · «Siguiente» sigue por cursor: ${base + 53 - 50} tarjetas, ninguna repetida`);
    await pa.goto(B + '/admin/eventos/puerta/incidencias?estado=nueva');
    ok(await contiene(pa, 'Nuevas ·') && (await texto(pa)).includes('NUEVA'), '1 · el filtro «Nuevas» en la pantalla');
    ok((await pa.locator('body').innerText()).match(/\p{Extended_Pictographic}/u) === null, '1 · sin emoji en la pantalla');
    await pa.goto(B + '/admin/eventos/puerta/incidencias?tipo=seguridad');
    ok(await contiene(pa, `PI-${incM}`, 20000) && await espera(async () => (await texto(pa)).toLowerCase().includes(`seguridad · pelea en la fila ${RUN}`)) && !(await texto(pa)).includes(`PI-${bulk[5]}`) && await contiene(pa, 'Duplicado o reventa'), '1 · el chip de tipo «Seguridad» en la pantalla: la tarjeta con su título y sin las de otro tipo');
    const r7 = sql(`select count(*) from door_incidents where admin_state = 'resuelta' and resolved_at > now() - interval '7 days'`);
    ok(await contiene(pa, `RESUELTAS · 7 DÍAS ${r7}`) && await contiene(pa, `Resueltas · ${r7}`), `1 · «RESUELTAS · 7 DÍAS» (${r7}) y su chip dicen lo mismo que la base`);

    // ── 2 · Una incidencia: tomarla, nota interna, escribir al negocio, el negocio responde, esperando, resolver ──
    await pa.goto(B + `/admin/eventos/puerta/incidencias?id=${incM}`);
    ok(await contiene(pa, `PI-${incM}`, 20000) && await contiene(pa, 'SEGURIDAD') && await contiene(pa, 'PRIORIDAD ALTA') && await contiene(pa, 'LO QUE PASÓ') && await contiene(pa, 'Una persona sacada del local') && await contiene(pa, 'NOTA INTERNA · SOLO EL EQUIPO') && await contiene(pa, 'Resolver con motivo') && await contiene(pa, 'BOLETOS Y ESCANEOS RELACIONADOS') && await contiene(pa, 'Principal') && await contiene(pa, 'Nadie todavía'),
      '2 · el detalle al lado de la cola: tipo, prioridad, de dónde viene, línea de tiempo con el motivo del negocio, los escaneos del boleto, la nota interna y los botones');
    await cap(pa, '42-adm-incidencias-esc');
    await clic(btn(pa, 'Tomarla'));
    ok(await espera(() => sql(`select admin_state || '|' || admin_owner_id from door_incidents where id = ${incM}`) === `en_revision|${ADMID}`), '2 · «Tomarla»: queda en revisión y con su dueño (la base)');
    await pa.reload(); await contiene(pa, 'NOTA INTERNA · SOLO EL EQUIPO', 20000);
    await pa.locator('textarea').first().fill(SECRETO);
    await clic(btn(pa, 'Guardar nota'));
    ok(await espera(() => sql(`select count(*) from door_incident_events where incident_id = ${incM} and kind = 'nota_interna' and internal and by_role = 'admin' and body = '${SECRETO}'`) === '1'), '2 · la nota interna se guarda (interna, del equipo)');
    ok(await contiene(pa, SECRETO, 20000) && await contiene(pa, 'Nota interna · solo el equipo'), '2 · y el equipo la ve en la línea de tiempo, marcada «solo el equipo»');
    // Revisión del Super Admin · Quien es del equipo Y de ese negocio (Mía) ve la incidencia, pero la base no le da la nota interna (el filtro va en la consulta).
    const vMia = await PF.incidenciaAdmin(MIAS, incM), jMia = JSON.stringify(vMia);
    ok(vMia && vMia.deSuNegocio === true && !jMia.includes(SECRETO) && !vMia.linea.some((x) => x.kind === 'nota_interna' || x.interna) && vMia.linea.some((x) => x.kind === 'escalada'),
      '2 · quien es del equipo y de ese negocio ve la incidencia SIN la nota interna (la consulta no la trae)');
    await clic(btn(pa, 'Escribir al negocio'));
    await pa.locator('textarea').first().fill(MENSAJE);
    await clic(btn(pa, 'Enviar al negocio'));
    ok(await espera(() => sql(`select count(*) from door_incident_events where incident_id = ${incM} and kind = 'mensaje_negocio' and not internal and body = '${MENSAJE}'`) === '1'), '2 · «Escribir al negocio»: el mensaje queda en la línea de tiempo (visible al negocio)');

    // ── 3 · El negocio responde y NUNCA ve la nota interna ──
    ok((await PF.responderIncidencia(NEG, TERID, incM, RESPUESTA, undefined)).ok && !(await PF.responderIncidencia('parroquia-santa-maria', uid(C2), incM, 'intruso', undefined)).ok, '3 · el negocio responde (y otro negocio no)');
    const vN = await PF.incidenciaNegocio(NEG, incM), jN = JSON.stringify(vN);
    ok(vN && jN.includes(MENSAJE) && jN.includes(RESPUESTA) && !jN.includes(SECRETO) && !vN.linea.some((x) => x.kind === 'nota_interna'), '3 · lo que ve el negocio (su vista): el mensaje del equipo y su respuesta, NUNCA la nota interna');
    const pn = await nueva(390, 844, TERRAZA);
    await pn.goto(B + `/panel/${NEG}/eventos?det=door:${EV}@${F}`);
    ok(await contiene(pn, 'pelea en la fila', 30000), '3 · el panel del negocio abre la puerta de esa fecha y lista la incidencia');
    const htmlPanel = await pn.content(), rawPanel = await pn.evaluate(async (u) => (await fetch(u)).text(), `/panel/${NEG}/eventos?det=door:${EV}@${F}`);
    ok(!htmlPanel.includes(SECRETO) && !rawPanel.includes(SECRETO) && !htmlPanel.includes('nota_interna') && !rawPanel.includes('nota_interna') && !(await texto(pn)).includes('NOTA INTERNA'), '3 · el HTML del panel (página servida y la respuesta cruda) no trae la nota interna');
    await pa.reload(); 
    ok(await contiene(pa, 'El negocio respondió', 20000) && await contiene(pa, RESPUESTA) && await contiene(pa, MENSAJE), '2 · el Super Admin ve la respuesta del negocio en la línea de tiempo');
    await cap(pa, '43-adm-incidencia-esc');

    // Esperando al negocio (con motivo), desde el chip de estado.
    await clic(pa.getByText('Esperando al negocio', { exact: true }));
    ok(await contiene(pa, '¿Qué le pides al negocio?'), '2 · cambiar el estado pide el motivo (la hoja de confirmar)');
    ok(await btn(pa, 'Cambiar estado').first().isDisabled(), '2 · sin motivo, «Cambiar estado» no se puede');
    await clic(pa.getByText('Pedimos el video o más detalle', { exact: true }));
    await clic(btn(pa, 'Cambiar estado'));
    ok(await espera(() => sql(`select admin_state from door_incidents where id = ${incM}`) === 'esperando_negocio'), '2 · «Esperando al negocio» con motivo');

    // Resolver con motivo: final.
    await pa.reload(); await contiene(pa, 'Resolver con motivo', 20000);
    await clic(btn(pa, 'Resolver con motivo'));
    ok(await contiene(pa, '¿Cómo se resolvió?') && await btn(pa, 'Resolver').first().isDisabled(), '2 · resolver pide el motivo (sin motivo, no se puede)');
    await clic(pa.getByText('Los escaneos prueban lo que pasó', { exact: true }));
    await clic(btn(pa, 'Resolver'));
    ok(await espera(() => sql(`select admin_state || '|' || (resolved_at is not null) || '|' || resolution_reason || '|' || resolved_by from door_incidents where id = ${incM}`) === `resuelta|true|Los escaneos prueban lo que pasó|${ADMID}`), '2 · resuelta con motivo (quién y cuándo en la base)');
    await pa.goto(B + `/admin/eventos/puerta/incidencias?id=${incM}`);
    ok(await contiene(pa, 'Es final') && !(await texto(pa)).includes('Resolver con motivo') && !(await texto(pa)).includes('Guardar nota') && !(await texto(pa)).includes('Pasar a otra persona'), '2 · «resuelta» es final en la pantalla: sin botones y lo dice');
    ok(!(await PF.estadoIncidencia(STAFF, incM, 'en_revision', null, 'reabrir', undefined)).ok && /resuelta|no cambia/.test(sqlErr(`select set_config('tl.puerta_inc', 'si', true); update door_incidents set admin_state = 'en_revision', resolved_at = null, resolved_by = null, resolution_reason = null where id = ${incM}`)) && sql(`select admin_state from door_incidents where id = ${incM}`) === 'resuelta',
      '2 · «resuelta» es final: ni la lib ni la base la reabren');
    ok(sql(`select string_agg(kind || coalesce(':' || to_state, ''), ',' order by id) from door_incident_events where incident_id = ${incM}`) === 'creada,escalada:nueva,estado:en_revision,dueno,nota_interna,mensaje_negocio,respuesta_negocio,estado:esperando_negocio,estado:resuelta' && sql(`select count(*) from audit_entries where action = 'puerta.incidencia' and target_id = '${incM}' and city_id = 'hzl'`) === '3',
      '2 · la línea de tiempo lo cuenta todo en orden y cada cambio del Super Admin quedó en la auditoría (3), con la ciudad de la incidencia');

    // «Pasar a otra persona» (con la segunda Admin de las pruebas) y la que solo mira.
    const B1 = bulk[1], segunda = uid(GINA);
    await pa.goto(B + `/admin/eventos/puerta/incidencias?id=${B1}`);
    await clic(btn(pa, 'Pasar a otra persona'));
    ok(await contiene(pa, '¿A quién se la pasas?') && await contiene(pa, 'PERSONA DEL EQUIPO'), '2 · «Pasar a otra persona»: elige a alguien del equipo y escribe el motivo');
    await clic(pa.getByText('Tiene más contexto', { exact: true }));
    await clic(pa.getByText(/^Gina/).first());
    await clic(btn(pa, 'Pasarla'));
    ok(await espera(() => sql(`select admin_owner_id from door_incidents where id = ${B1}`) === segunda), '2 · queda con la otra persona del equipo');
    const pl = await nueva(1280, 900, LECTURA);
    await pl.goto(B + `/admin/eventos/puerta/incidencias?id=${B1}`);
    ok(await contiene(pl, `PI-${B1}`, 20000) && await contiene(pl, 'Tu rol solo puede ver las incidencias.') && !(await texto(pl)).includes('Resolver con motivo') && !(await texto(pl)).includes('Guardar nota'), '2 · quien solo mira ve la cola y el detalle, sin botones');
    const prd = await nueva(1280, 900, CIUDAD_RDG);
    await prd.goto(B + `/admin/eventos/puerta/incidencias?id=${B1}`);
    ok(await contiene(prd, 'Esa incidencia no está en tus ciudades', 20000) && !(await texto(prd)).includes('Resolver con motivo'), '2 · ciudad en todo: el equipo de Reading no abre una de Hazleton por su número');
    await prd.goto(B + '/admin/eventos/puerta/incidencias');
    ok(await contiene(prd, 'No hay incidencias abiertas', 20000) && !(await texto(prd)).includes(`PI-${B1}`), '2 · y su cola de Reading no trae las de Hazleton');

    // ── 4 · La auditoría de una fecha ──
    ok((await PF.ponerReglasAforo(NEG, TERID, String(EV), { aforo: 100, avisoPct: 90, freno: true, cierre: null }, 'aforo del local', undefined)).ok && (await PF.subirAforo(NEG, TERID, String(EV), 120, 'abrimos la terraza', undefined)).ok, '4 · el negocio pone y sube el aforo (queda en su registro)');
    await pa.goto(B + `/admin/eventos/puerta/auditoria?fecha=${F}`);
    ok(await contiene(pa, 'Auditoría de la puerta', 20000) && await contiene(pa, 'ENTRARON') && await contiene(pa, 'REPETIDOS') && await contiene(pa, 'SESIONES DE PORTERO · CADA UNA ES UN TELÉFONO') && await contiene(pa, 'Fer Portera') && await contiene(pa, 'Gus Portero') && await contiene(pa, 'Puerta Lateral') && await contiene(pa, 'ESCANEOS'), '4 · la auditoría: cifras, sesiones de portero (cada teléfono) y escaneos');
    const ta = await texto(pa);
    ok(cuenta(ta, 'QR · en línea') === 50 && ta.includes('→'), '4 · los escaneos por cursor: 50 en la primera página');
    // Pantalla 44: cada chip con su cifra (las del servidor, toda la fecha), los KPI «A MANO» y «SIN CONEXIÓN», y la hora del servidor con segundos.
    const cA = sql(`select count(*) || '|' || count(*) filter (where resolution <> 'accepted') || '|' || count(*) filter (where manual_reason is not null) || '|' || count(*) filter (where offline) || '|' || count(*) filter (where direction = 'out' and resolution = 'accepted') from ticket_scans_ef where event_date_id = ${F}`).split('|');
    ok(ta.includes(`ESCANEOS · ${cA[0]}`) && ta.includes(`Todos · ${cA[0]}`) && ta.includes(`Rechazados y repetidos · ${cA[1]}`) && ta.includes(`A mano · ${cA[2]}`) && ta.includes(`Sin conexión · ${cA[3]}`) && ta.includes(`Salidas · ${cA[4]}`),
      `4 · los chips cuentan lo de la base: todos ${cA[0]}, rechazados y repetidos ${cA[1]}, a mano ${cA[2]}, sin conexión ${cA[3]}, salidas ${cA[4]}`);
    ok(ta.includes('A MANO') && ta.includes('con motivo') && ta.includes('SIN CONEXIÓN') && ta.includes('INCIDENCIAS') && ta.includes('HORA DEL SERVIDOR') && ta.includes('CÓMO Y POR QUÉ') && /\d{1,2}:\d{2}:\d{2} (AM|PM)/.test(ta),
      '4 · los KPI de la pantalla 44 (a mano con motivo, sin conexión, incidencias) y la tabla con la hora del servidor con segundos y «cómo y por qué»');
    await clic(pa.getByText('→', { exact: true })); await espera(async () => /antes=/.test(pa.url()));
    ok(await espera(async () => cuenta(await texto(pa), 'QR · en línea') === 6), '4 · «Siguiente»: los otros 6 (56 en total), sin repetir');
    await pa.goto(B + `/admin/eventos/puerta/auditoria?fecha=${F}&res=rechazados`);
    ok(await espera(async () => cuenta(await texto(pa), 'REPETIDO') >= 1) && cuenta(await texto(pa), 'QR · en línea') === 1 && (await texto(pa)).includes('Lateral'), '4 · el filtro «Rechazados»: solo el repetido de la Lateral (ya había entrado)');
    await pa.goto(B + `/admin/eventos/puerta/auditoria?fecha=${F}`); await contiene(pa, 'LO QUE HIZO EL NEGOCIO EN LA PUERTA', 20000);
    ok(await contiene(pa, 'Cambió el aforo') && await contiene(pa, 'abrimos la terraza') && await contiene(pa, 'Escaló una incidencia a To’Latino') && await contiene(pa, 'Una persona sacada del local'), '4 · lo que hizo el negocio: el aforo (con su motivo) y lo que escaló, con quién y por qué');
    ok(!(await texto(pa)).includes(SECRETO) && !/\+1570|570555\d{4}/.test(await texto(pa)), '4 · la auditoría no muestra la nota interna ni teléfonos');
    await cap(pa, '44-adm-auditoria-esc');
    const pe = await nueva(1280, 900, ADM, 'en');
    await pe.goto(B + `/admin/eventos/puerta/auditoria?fecha=${F}`);
    ok(await contiene(pe, 'Door audit', 20000) && await contiene(pe, 'DOOR SESSIONS') && await contiene(pe, 'EXPORT · CSV') && await contiene(pe, 'WHAT THE BUSINESS DID AT THE DOOR') && await contiene(pe, 'Changed the capacity'), '4 · en inglés (cookie tl_lang=en): la auditoría sale en inglés');
    await pe.goto(B + `/admin/eventos/puerta/incidencias?id=${B1}`);
    // La cola y el detalle van lado a lado desde 1200 px; por debajo (1024, el iPad en horizontal: 1194) el detalle ocupa la pantalla y la cola está una pantalla atrás
    // (con su «←»): es el diseño (PuertaIncidencias: lado = w >= 1200). Se comprueban las MISMAS cuatro cosas, cada una donde de verdad se ve.
    const anchoE = await pe.evaluate(() => window.innerWidth);
    ok(await contiene(pe, 'INTERNAL NOTE · TEAM ONLY', 20000) && await contiene(pe, 'Resolve with a reason'), '4 · el detalle de la incidencia, en inglés');
    if (anchoE >= 1200) ok(await contiene(pe, 'Door incidents') && await contiene(pe, 'OPEN'), '4 · y la cola con su detalle también (lado a lado)');
    else { await pe.goto(B + '/admin/eventos/puerta/incidencias'); ok(await contiene(pe, 'Door incidents', 20000) && await contiene(pe, 'OPEN'), `4 · y la cola, una pantalla atrás (a ${anchoE} px el detalle ocupa la pantalla)`); }

    // ── 5 · Exportar ──
    const antes = exportes(), nAudit = Number(sql(`select count(*) from audit_entries where action = 'puerta.exportar' and target_id = '${F}'`));
    const sinTel = (c) => !/\+1\d{10}|57055\d{5}|@|phone|email/i.test(c);
    for (const [quien, x, motivo] of [[LEC, 'Solo lectura', 'motivo de prueba p9d'], [RDG, 'Ciudad (sin evt:exportar)', 'motivo de prueba p9d'], [STAFF, 'Admin sin motivo', ''], [STAFF, 'Admin con un motivo de 3 letras', 'abc'], [EQUIPO_RDG_VE_HZL, 'Admin con la vista en Reading', 'motivo de prueba p9d']]) {
      const r = await PF.exportarAdmin(quien, F, 'auditoria_escaneos', motivo);
      ok(!r.ok, `5 · exportar → no: ${x}${r.msg ? ` («${r.msg.es}»)` : ''}`);
    }
    const rMiaX = await PF.exportarAdmin({ ...MIAS, puede: () => true }, F, 'auditoria_escaneos', 'motivo de prueba p9d');
    ok(!rMiaX.ok && /negocio tuyo/.test(rMiaX.msg.es), `5 · exportar → no: del equipo con permiso de exportar pero de ese negocio (Mía) («${rMiaX.msg?.es}»)`);
    ok(!(await PF.exportarAdmin(STAFF, F, 'no_existe', 'motivo de prueba p9d')).ok && exportes() === antes && Number(sql(`select count(*) from audit_entries where action = 'puerta.exportar' and target_id = '${F}'`)) === nAudit, '5 · un tipo que no existe tampoco; nada de eso dejó fila en door_exports ni en la auditoría');
    const plec = await nueva(1280, 900, LECTURA);
    await plec.goto(B + `/admin/eventos/puerta/auditoria?fecha=${F}`);
    ok(await contiene(plec, 'Tu rol no puede exportar', 20000) && !(await texto(plec)).includes('Descargar CSV') && !(await texto(plec)).includes('Exportar CSV'), '5 · sin evt:exportar la pantalla no ofrece exportar (lo dice)');
    await pa.goto(B + `/admin/eventos/puerta/auditoria?fecha=${F}`); await contiene(pa, 'EXPORTAR · CSV', 20000);
    await btn(pa, 'Descargar CSV').nth(2).click();
    ok(await contiene(pa, 'Exportar · Todos los escaneos') && await btn(pa, 'Descargar CSV').first().isDisabled(), '5 · exportar pide motivo: sin él, «Descargar CSV» no se puede');
    await clic(pa.getByText('Contracargo del banco', { exact: true }));
    const [dl] = await Promise.all([pa.waitForEvent('download', { timeout: 30000 }), btn(pa, 'Descargar CSV').first().click()]);
    const csvUI = require('fs').readFileSync(await dl.path(), 'utf8');
    ok(dl.suggestedFilename() === `puerta-auditoria_escaneos-${F}.csv` && csvUI.replace(/^﻿/, '').startsWith('escaneo,hora_que_cuenta') && csvUI.trim().split('\n').length === 57 && sinTel(csvUI), `5 · el CSV de la pantalla: «${dl.suggestedFilename()}», 56 escaneos con su encabezado, sin teléfonos ni correos`);
    ok(sql(`select by_role || '|' || reason || '|' || rows_n || '|' || capped || '|' || kind || '|' || by_user from door_exports where event_date_id = ${F} order by id desc limit 1`) === `admin|Contracargo del banco|56|false|auditoria_escaneos|${ADMID}` && exportes() === antes + 1, '5 · y su fila en door_exports (admin, motivo, filas, sin tope, quién)');
    ok(sql(`select count(*) from audit_entries where action = 'puerta.exportar' and target_id = '${F}' and reason = 'Contracargo del banco' and actor_id = '${ADMID}'`) === '1', '5 · y en la auditoría del equipo con su nombre y motivo');
    const TIPOS = ['asistencia', 'cierre', 'auditoria_sesiones', 'auditoria_negocio'];
    for (const t of TIPOS) { const r = await PF.exportarAdmin(STAFF, F, t, 'motivo de prueba p9d'); ok(r.ok && r.filas > 0 && sinTel(r.csv) && !r.tope && r.aviso === null, `5 · exportar «${t}»: ${r.filas} filas, sin teléfonos ni correos`); }
    ok(exportes() === antes + 1 + TIPOS.length && sql(`select count(*) from door_exports where event_date_id = ${F} and by_role = 'admin' and reason is not null`) === String(1 + TIPOS.length), '5 · cada exportación dejó su fila (solo inserción) con su motivo');
    ok(sqlErr(`update door_exports set reason = 'x' where event_date_id = ${F}`).length > 0 && sqlErr(`delete from door_exports where event_date_id = ${F}`).length > 0, '5 · las exportaciones no se cambian ni se borran');
    const cNeg = await PF.exportarAdmin(STAFF, F, 'auditoria_negocio', 'motivo de prueba p9d');
    ok(cNeg.csv.includes('puerta.aforo') && cNeg.csv.includes('abrimos la terraza'), '5 · la exportación «lo que hizo el negocio» trae el aforo con su motivo');
    await cap(pa, '44-adm-auditoria-esc-export');
    // Teléfono (390): las tres pantallas.
    const pt = await nueva(390, 844, ADM);
    await pt.goto(B + '/admin/eventos/puerta/incidencias'); await contiene(pt, 'Incidencias de puerta', 20000); await cap(pt, '42-adm-incidencias-tel');
    ok(!(await pt.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)), '4 · en el teléfono (390) la cola no se desborda de lado');
    await pt.goto(B + `/admin/eventos/puerta/incidencias?id=${B1}`); await contiene(pt, 'LO QUE PASÓ', 20000); await cap(pt, '43-adm-incidencia-tel');
    ok(!(await pt.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)), '4 · en el teléfono (390) la incidencia no se desborda de lado');
    await pt.goto(B + `/admin/eventos/puerta/auditoria?fecha=${F}`); await contiene(pt, 'LO QUE HIZO EL NEGOCIO', 20000); await cap(pt, '44-adm-auditoria-tel');
    ok(!(await pt.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)), '4 · en el teléfono (390) la auditoría no se desborda de lado');
    ok(err.length === 0, 'sin errores de página' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally {
    limpiar();
    ok(sql(`select count(*) from door_incidents where escalated_at is not null and admin_state <> 'resuelta' and event_id in (select id from events where title->>'es' like '%[p9d %')`) === '0', 'al terminar: todas las incidencias de la prueba quedan en estado final (resueltas); nada se borró');
    sql(`update staff_members set status = 'removed' where user_id in ('${uid(LECTURA)}', '${uid(GINA)}', '${uid(MIA)}')`);
    sql(`update business_members set status = 'removed', removed_at = now(), removed_reason = 'owner' where business_id = '${NEG}' and user_id = '${uid(MIA)}' and status <> 'removed'`);
    await br.close();
    await D.cerrarDb?.().catch?.(() => {});
  }
  console.log(`\n${n} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
