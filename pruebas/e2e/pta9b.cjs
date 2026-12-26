// 9a · La Puerta, app del portero (paso 6 del plan, docs/diseno/plan/puerta-flujo-completo.md §1, §6 pantallas 25 a 35): lo que se conecta a las
// funciones reales del servidor (lib/puerta.ts, lib/puerta-app.ts, lib/puerta-flujo.ts), con un portero de verdad en el navegador (390 px):
//   1 · La barra aprobada: ESCANEAR · BUSCAR · LISTA · MESAS · MÁS (el aforo no es una pestaña: va en la cabecera y su detalle en Más).
//   2 · Buscar: por nombre (nombre + inicial, tipo, ··últimos 4; nunca el código entero ni teléfonos) y la cortesía por el nombre del organizador;
//       entrada a mano: pide el motivo, no marca sin él, y queda en la auditoría (quién, por qué, cuándo); sumar uno a un boleto ya adentro no repite.
//   3 · Lista: los filtros con su número (los mismos que la cabecera y la base) y cada fila dice dónde va (mesa con su número).
//   4 · Mesas: dos grupos, un número por grupo (el segundo con el mismo número: la base lo frena), llegada con su hora, deshacer con motivo; entregas con
//       + y − (pulseras por persona, paquete por mesa) con TOPE (la base no deja pasar ni bajar de 0), la misma operación repetida cuenta una vez, y
//       ni la mesa ni sus entregas muestran montos ni teléfonos.
//   5 · Más: Aforo (con SALIERON y su detalle), Incidencias (con las abiertas), Equipo y Cierre; el aforo en la cabecera cambia de color al 90 %.
//   6 · Incidencia: tipos fijos, sin foto, sin «escalar» (lo hace el negocio); Seguridad pone el 911 primero; queda en la base y en la lista de la fecha.
//   7 · Equipo: él mismo («tú») con lo que dejó entrar y el aviso de que no hay chat.
//   8 · Sesión quitada a mitad (el negocio revoca el teléfono): la pantalla lo dice sola («Ya no tienes acceso»), se borra la lista del teléfono y la
//       siguiente entrega o llegada ya no cuenta (la base la rechaza).
//   9 · Cierre: el resumen con lo de su puerta y el de la noche; cerrar sube todo, cierra la sesión y borra lo del teléfono.
// Deja los datos como estaban (eventos cancelados, boletos anulados, sesiones cerradas; lo de solo inserción queda).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { S, B, sql, sqlErr, api, entrar, uid, firmar, crypto } = require('../lib/g6-comun.cjs');
const OUT = S + '/cap/';
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const btn = (p, t) => p.locator('button, [role="button"]', { hasText: t });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RUN = Date.now().toString(36), TAG = `[p9b ${RUN}]`;
const C2 = '5705550299', C3 = '5705550288', TERRAZA = '5705550366', ADM = '5705550199';
const NEG = 'la-terraza-night';
const uuid = () => crypto.randomUUID();
const ADMID = uid(ADM);

(async () => {
  const t0 = Date.now();
  const limpiar = () => {
    sql(`update door_revoked_devices set lifted_at = clock_timestamp(), lifted_kind = 'business' where lifted_at is null and business_id = '${NEG}'`); // S-67 · un teléfono revocado sigue fuera hasta que se permite: la siguiente prueba usa las mismas cuentas
    sql(`update door_sessions set ended_at = now(), ended_by = 'system' where ended_at is null and user_id = '${uid(TERRAZA)}'`);
    sql(`update tickets set status = 'void', void_reason = 'prueba' where status in ('valid', 'used') and event_id in (select id from events where title->>'es' like '%[p9b %')`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where title->>'es' like '%[p9b %' and status <> 'cancelled'`);
  };
  limpiar();
  const HNY = Number(sql(`select extract(hour from now() at time zone 'America/New_York')::int * 60 + extract(minute from now() at time zone 'America/New_York')::int`));
  const H0 = Math.min(1320, HNY + 60);
  const evento = (titulo, o = {}) => {
    const tk = JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 60, off: false }]);
    const mt = JSON.stringify(o.mesas ?? []);
    const id = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, rsvp_capacity, party_max, kind, span_days, day_cap)
      values ('', 'hzl', '${NEG}', 'noche', '{"es":"${titulo} ${TAG}","en":"${titulo} ${TAG}"}', (now() at time zone 'America/New_York')::date, ${H0}, ${H0 + 180}, 'tickets', 'live', now(), now(), '${ADMID}', 0, '${ADMID}', 0,
              '${tk}'::jsonb, '${mt}'::jsonb, 0, 1, 'single', 1, 0) returning id`).split('\n')[0];
    sql(`select evt_sincronizar_fechas(${id})`);
    sql(`update event_dates d set starts_at = d.starts_at + x.delta, doors_at = d.doors_at + x.delta, ends_at = d.ends_at + x.delta from (select (now() + interval '60 minutes') - min(starts_at) as delta from event_dates where event_id = ${id}) x where d.event_id = ${id}`);
    sql(`insert into media (owner_kind, owner_id, url, w, h, status, sort, uploaded_by) select 'event', '${id}', url, w, h, 'visible', 0, uploaded_by from media where owner_kind = 'business' and owner_id = '${NEG}' and status = 'visible' order by sort limit 1`);
    return id;
  };
  const fecha = (id) => sql(`select id from event_dates where event_id = ${id} and status = 'scheduled' order by starts_at limit 1`);
  const boleto = (eid, fid, tel, o = {}) => {
    const u = uid(tel);
    const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, confirmed_at, client_key, is_test, pay_status)
      select 'B-' || nextval('ticket_order_seq'), 'tickets', e.city_id, e.business_id, '${u}', 'confirmed', jsonb_build_object('event_id', e.id::text, 'event_date_id', '${fid}'), ${o.comp ? 0 : 1500}, ${o.comp ? 0 : 1500}, '${o.comp ? 'none' : 'app'}', now(), gen_random_uuid(), true, ${o.comp ? 'null' : `'captured'`}
        from events e where e.id = ${eid} returning id`).split('\n')[0];
    if (o.mesa) {
      const mt = sql(`select id || '|' || seats from event_tables where event_id = ${eid} and cfg_key = '${o.mesa}'`).split('|');
      sql(`update table_stock set sold_n = sold_n + 1 where table_id = ${mt[0]} and event_date_id = ${fid}`);
      return sql(`insert into tickets (event_date_id, event_id, city_id, table_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents) values (${fid}, ${eid}, 'hzl', ${mt[0]}, ${op}, '${u}', ${mt[1]}, 'paid', 4000, 300) returning id`).split('\n')[0];
    }
    const tt = sql(`select id from ticket_types where event_id = ${eid} and cfg_key = 'gen'`);
    sql(`update ticket_stock set sold_n = sold_n + 1 where ticket_type_id = ${tt} and event_date_id = ${fid}`);
    return sql(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, holder_name, admits, kind, price_cents, fee_cents, comp_name, comp_by)
      values (${fid}, ${eid}, 'hzl', ${tt}, ${op}, ${o.comp ? 'null' : `'${u}'`}, ${o.nombre ? `'${o.nombre}'` : 'null'}, 1, '${o.comp ? 'comp' : 'paid'}', ${o.comp ? 0 : 1500}, ${o.comp ? 0 : 175}, ${o.comp ? `'${o.comp}'` : 'null'}, ${o.comp ? `'${uid(TERRAZA)}'` : 'null'}) returning id`).split('\n')[0];
  };
  const qrDe = (tid) => { const [f, v, a] = sql(`select event_date_id || '|' || qr_ver || '|' || admits from tickets where id = ${tid}`).split('|'); return firmar(tid, f, Number(v), Number(a)); };
  const nom = (tel) => { const [a, b] = sql(`select first_name || '|' || coalesce(last_name, '') from users where phone = '+1${tel}'`).split('|'); return b ? `${a.split(' ')[0]} ${b.slice(0, 1).toUpperCase()}.` : a; };

  // ── La noche de prueba: 3 «Yari…» (dos de pago y una cortesía), un general con su nombre, dos mesas de 4 y lo que se entrega ──
  const EV = evento('Noche de la app', { mesas: [{ id: 'vip', z: { es: 'Mesa VIP', en: 'VIP table' }, seats: 4, min: 12000, dep: 4000, cap: 12 }] });
  const F = fecha(EV);
  sql(`insert into event_handout_types (event_id, business_id, city_id, name, per, qty, status, sort, created_by) values
    (${EV}, '${NEG}', 'hzl', '{"es":"Pulsera VIP","en":"VIP wristband"}', 'persona', 1, 'active', 0, '${ADMID}'),
    (${EV}, '${NEG}', 'hzl', '{"es":"Paquete de botella","en":"Bottle package"}', 'mesa', 1, 'active', 1, '${ADMID}')`);
  const TY1 = boleto(EV, F, C2, { nombre: 'Yaritza Vega' }), TY2 = boleto(EV, F, C3, { nombre: 'Yaritza Cruz' }), TYC = boleto(EV, F, C3, { comp: 'Yarisa Mena' }), TP = boleto(EV, F, C2, { nombre: 'Pedro Nieto' });
  const TM1 = boleto(EV, F, C2, { mesa: 'vip' }), TM2 = boleto(EV, F, C3, { mesa: 'vip' });
  const NOM_M1 = nom(C2), NOM_M2 = nom(C3);
  const c4 = (t) => sql(`select right(code, 4) from tickets where id = ${t}`), codeDe = (t) => sql(`select code from tickets where id = ${t}`);
  console.log('  evento', EV, 'fecha', F);

  const br = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.grantPermissions(['camera'], { origin: B });
  const p = await ctx.newPage(); const errs = [], acciones = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('request', (r) => { const a = r.headers()['next-action']; if (a && r.method() === 'POST') acciones.push({ url: r.url(), a, body: r.postData() || '' }); });
  const repetir = async (cap, body) => (await (await ctx.request.post(cap.url, { headers: { 'next-action': cap.a, 'content-type': 'text/plain;charset=UTF-8', origin: B, accept: 'text/x-component' }, data: body ?? cap.body })).text());
  const dialogos = []; p.on('dialog', (d) => { dialogos.push(d.message()); void d.accept(); });
  try {
    await entrar(p, TERRAZA);
    // ── Abrir la puerta de la noche (la Terraza, puerta Principal) ──
    const abrir = async () => {
      await p.goto(B + '/puerta');
      const t = Date.now(); let hecho = false;
      while (Date.now() - t < 30000) { const l = p.locator('[role="button"]', { hasText: `Noche de la app ${TAG}` }); if (await l.count()) { await l.first().click(); hecho = true; break; } await sleep(300); }
      if (!hecho) throw new Error('no hay puerta de la noche de prueba: ' + (await texto(p)).slice(0, 300));
      await p.locator('xpath=//span[normalize-space()="¿EN QUÉ PUERTA ESTÁS?"]/ancestor::div[1]//*[normalize-space()="Principal"]').first().click();
      await p.locator('button, [role="button"]', { hasText: /^Abrir la puerta/ }).first().click();
      await p.waitForURL(/\/puerta\/s\/\d+/, { timeout: 30000 });
      await p.locator('[data-visor]').first().waitFor({ timeout: 30000 });
      await sleep(800);
      return p.url().split('/').pop().split('?')[0];
    };
    const SA = await abrir();
    ok(/^\d+$/.test(SA), `la puerta abre (sesión ${SA})`);
    const ir = async (t, extra = '') => { await p.goto(B + `/puerta/s/${SA}?t=${t}${extra}`); await sleep(500); };
    const nav = async () => (await p.locator('nav, [role="tablist"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    const pantalla = async () => (await texto(p));

    // ── 1 · La barra aprobada ──
    await ir('buscar');
    const barra = await p.locator('text=/^(ESCANEAR|BUSCAR|LISTA|MESAS|MÁS|AFORO)$/').allInnerTexts();
    ok(JSON.stringify(barra) === JSON.stringify(['ESCANEAR', 'BUSCAR', 'LISTA', 'MESAS', 'MÁS']), `la barra de abajo: ${barra.join(' · ')} (sin AFORO)`);
    ok((await pantalla()).includes('ADENTRO') && (await pantalla()).includes('FALTAN') && (await pantalla()).includes('RECHAZADOS'), 'el aforo vive en la cabecera: ADENTRO · FALTAN · RECHAZADOS en todas las pantallas');

    // ── 2 · Buscar y entrada a mano con motivo ──
    const caja = p.getByLabel('Nombre, código, orden B- o últimos 4 del teléfono');
    await (await vis(caja)).fill('yari');
    ok(await contiene(p, 'ENCONTRADOS · '), 'buscar «yari» encuentra gente (por nombre del boleto o de la cuenta)');
    let t = await pantalla();
    ok(t.includes('Yaritza V.') && t.includes('Yaritza C.') && t.includes('Yarisa Mena') && t.includes('Cortesía'), 'nombre + inicial en los boletos de pago; la cortesía, por el nombre que puso el organizador');
    ok(t.includes(`··${c4(TY1)}`) && !t.includes(codeDe(TY1)) && !/TL-[A-Z0-9]{3}-\d{4}/.test(t), `solo los últimos 4 del código (··${c4(TY1)}); nunca el código entero`);
    ok(!t.includes('5705550299') && !t.includes('5705550288') && !/\$\s?\d|price|cents/i.test(t), 'ni teléfonos ni montos');
    ok(t.includes('Las cortesías salen por el nombre que puso el organizador. Cada búsqueda queda anotada.'), 'la nota de la maqueta: cada búsqueda queda anotada');
    await p.screenshot({ path: OUT + 'p9b-25-buscar-390.png', fullPage: true });
    ok(sql(`select count(*) from door_searches where session_id = ${SA}`) !== '0' && !sql(`select string_agg(column_name, ',') from information_schema.columns where table_name = 'door_searches'`).includes('q'), 'la búsqueda queda contada sin guardar lo que se buscó');
    // «Dejar entrar» a Yaritza V. → pide el motivo
    await (await vis(caja)).fill('vega');
    ok(await contiene(p, 'ENCONTRADOS · 1'), 'buscar «vega» → solo Yaritza V.');
    await clic(btn(p, /^Dejar entrar$/));
    ok(await contiene(p, 'ENTRADA A MANO') && await contiene(p, '¿POR QUÉ ENTRA SIN ESCANEAR?'), 'entrada a mano: el nombre y «¿POR QUÉ ENTRA SIN ESCANEAR?»');
    await p.screenshot({ path: OUT + 'p9b-26-manual-390.png', fullPage: true });
    const sinMotivo = p.locator('button, [role="button"]', { hasText: /^Entró$/ }).first();
    const dis = await sinMotivo.evaluate((e) => e.getAttribute('aria-disabled') === 'true' || e.hasAttribute('disabled')).catch(() => false);
    await sinMotivo.click({ force: true }).catch(() => undefined); await sleep(700);
    ok(dis && sql(`select count(*) from ticket_scans where ticket_id = ${TY1}`) === '0', 'sin motivo no se marca (el botón no hace nada y la base no tiene escaneo)');
    await clic(p.locator('xpath=//span[normalize-space()="¿POR QUÉ ENTRA SIN ESCANEAR?"]/ancestor::div[1]//*[normalize-space()="Teléfono sin batería"]'));
    await clic(btn(p, /^Entró$/));
    ok(await contiene(p, 'Entró: Yaritza V.'), '«Entró: Yaritza V.»');
    ok(sql(`select result || '|' || manual_reason || '|' || resolution || '|' || session_id from ticket_scans where ticket_id = ${TY1}`) === `manual|Teléfono sin batería|accepted|${SA}` && sql(`select status from tickets where id = ${TY1}`) === 'used', 'queda en la auditoría: entrada a mano, el motivo, aceptada y la sesión de quien lo dejó');
    // La cortesía por su nombre → entrada a mano con otro motivo
    await (await vis(caja)).fill('mena');
    ok(await contiene(p, 'ENCONTRADOS · 1'), 'buscar «mena» → la cortesía');
    await clic(btn(p, /^Dejar entrar$/));
    await clic(p.locator('xpath=//span[normalize-space()="¿POR QUÉ ENTRA SIN ESCANEAR?"]/ancestor::div[1]//*[normalize-space()="No trajo el QR"]'));
    await clic(btn(p, /^Entró$/));
    ok(await contiene(p, 'Entró: Yarisa Mena') && sql(`select manual_reason from ticket_scans where ticket_id = ${TYC}`) === 'No trajo el QR', 'la cortesía entra a mano con «No trajo el QR»');
    const otra = await api(p, '/api/puerta/escanear', { sesion: SA, tipo: 'boleto', boleto: TY1, motivo: 'No trajo el QR', id: uuid(), at: Date.now() });
    ok(JSON.stringify(otra).includes('already_used') && sql(`select count(*) from ticket_scans where ticket_id = ${TY1} and resolution = 'accepted'`) === '1', 'el mismo boleto otra vez, a mano → YA ENTRÓ y una sola entrada aceptada');

    // ── 3 · Lista con filtros ──
    await ir('lista');
    const esperan = sql(`select sum(admits) from tickets where event_id = ${EV} and status in ('valid', 'used')`), conMesa = sql(`select coalesce(sum(admits), 0) from tickets where event_id = ${EV} and status in ('valid', 'used') and table_id is not null`), cort = sql(`select coalesce(sum(admits), 0) from tickets where event_id = ${EV} and status in ('valid', 'used') and kind = 'comp'`);
    t = await pantalla();
    ok(t.includes(`Todos · ${esperan}`) && t.includes(`Con mesa · ${conMesa}`) && t.includes(`Cortesías · ${cort}`) && /Faltan · \d+/.test(t) && /Adentro · 2/.test(t), `los filtros con su número: Todos · ${esperan}, Con mesa · ${conMesa}, Cortesías · ${cort}, Adentro · 2`);
    await p.screenshot({ path: OUT + 'p9b-27-lista-390.png', fullPage: true });
    await clic(btn(p, /^Adentro · /));
    ok(await espera(async () => { const x = await pantalla(); return x.includes('Yaritza V.') && !x.includes('Pedro N.'); }), 'el filtro «Adentro» deja solo a los que ya entraron');
    await clic(btn(p, /^Faltan · /));
    ok(await espera(async () => { const x = await pantalla(); return x.includes('Pedro N.') && !x.includes('Yaritza V.'); }), 'el filtro «Faltan» deja a los que faltan');
    ok(!(await pantalla()).includes(codeDe(TP)) && (await pantalla()).includes(`··${c4(TP)}`), 'la lista también muestra solo los últimos 4');

    // ── 4 · Mesas: números, llegada, entregas con tope ──
    await ir('mesas');
    t = await pantalla();
    ok(t.includes('MESAS DE ESTA NOCHE') && t.includes('LLEGARON') && t.includes('de 2 mesas') && t.includes('PULSERA VIP') && t.includes('PAQUETE DE BOTELLA') && t.includes('SIN LLEGAR'), 'Mesas: LLEGARON 0 de 2 mesas, PULSERA VIP, PAQUETE DE BOTELLA y las dos SIN LLEGAR');
    await p.screenshot({ path: OUT + 'p9b-29-mesas-390.png', fullPage: true });
    await clic(p.locator('[role="button"]', { hasText: NOM_M1 }).filter({ hasText: 'Mesa VIP' }).first());
    ok(await contiene(p, 'TIENE MESA · MESA VIP · ¿CUÁL LE DAS?') && await contiene(p, 'LO QUE SE LE ENTREGA') && await contiene(p, 'Pulsera VIP') && await contiene(p, 'Paquete de botella') && await contiene(p, 'Uno por mesa') && await contiene(p, 'Una por persona'), 'una mesa: «TIENE MESA · ¿CUÁL LE DAS?», lo que se le entrega (Una por persona, Uno por mesa)');
    await clic(p.locator('xpath=//span[contains(normalize-space(), "TIENE MESA")]/ancestor::div[1]//*[normalize-space()="7"]'));
    ok(await contiene(p, 'Mesa 7: ') && sql(`select table_no from door_table_numbers where ticket_id = ${TM1} and released_at is null`) === '7', 'le da la mesa 7 al primer grupo');
    await p.waitForTimeout(600);
    ok(await contiene(p, 'MESA VIP · MESA 7'), 'con número, el rótulo dice «MESA VIP · MESA 7» y el 7 queda marcado');
    // Llegada de la mesa
    ok(sql(`select count(*) from table_arrivals where ticket_id = ${TM1}`) === '0', 'antes del toque no hay llegada');
    await clic(p.getByRole('switch', { name: 'Llegó la mesa' }));
    ok(await espera(() => sql(`select count(*) from table_arrivals where ticket_id = ${TM1} and undone_at is null`) === '1'), 'el interruptor «Llegó la mesa» marca la llegada en la base');
    ok(sql(`select table_no || '|' || source || '|' || session_id from table_arrivals where ticket_id = ${TM1} and undone_at is null`) === `7|puerta|${SA}`, 'la llegada lleva el número 7, viene de la puerta y de esta sesión');
    ok(await contiene(p, 'la marcó') && await contiene(p, ' en Principal'), 'y la pantalla dice la hora de la llegada, quién la marcó y en qué puerta');
    // Entregas: pulseras 0 → 4 (por persona: 4 personas) y el 5.º se frena; paquete 0 → 1
    const pulsera = p.locator('[role="button"][aria-label="Uno más · Pulsera VIP"]'), menosP = p.locator('[role="button"][aria-label="Uno menos · Pulsera VIP"]');
    for (let i = 0; i < 4; i++) { await clic(pulsera); await sleep(450); }
    ok(await contiene(p, '4 / 4') && sql(`select given_n from table_handout_totals where ticket_id = ${TM1} and handout_type_id = (select id from event_handout_types where event_id = ${EV} and per = 'persona')`) === '4', 'Pulsera VIP sube a 4 / 4 (la base lleva 4)');
    await clic(pulsera);
    ok(await contiene(p, 'Ya se entregó todo lo que le toca') && sql(`select given_n from table_handout_totals where ticket_id = ${TM1} and handout_type_id = (select id from event_handout_types where event_id = ${EV} and per = 'persona')`) === '4', 'un quinto «+» se frena: «Ya se entregó todo lo que le toca» y la base sigue en 4');
    await clic(menosP); await sleep(500);
    ok(await contiene(p, '3 / 4') && sql(`select given_n from table_handout_totals where ticket_id = ${TM1} and handout_type_id = (select id from event_handout_types where event_id = ${EV} and per = 'persona')`) === '3' && sql(`select string_agg(delta::text, ',' order by id) from table_handouts where ticket_id = ${TM1}`) === '1,1,1,1,-1', '«−» baja a 3 / 4 con un contramovimiento (los movimientos quedan: 1,1,1,1,-1; nada se borra)');
    await clic(pulsera); await sleep(450);
    const menosPaq = p.locator('[role="button"][aria-label="Uno menos · Paquete de botella"]');
    await clic(menosPaq); await sleep(500);
    ok(await contiene(p, 'Ya se entregó todo lo que le toca') && sql(`select count(*) from table_handouts where ticket_id = ${TM1} and delta < 0`) === '1', 'bajar el paquete que está en 0 se frena: la base no baja de 0');
    await clic(p.locator('[role="button"][aria-label="Uno más · Paquete de botella"]')); await sleep(500);
    ok(sql(`select given_n || '/' || expected_n from table_handout_totals where ticket_id = ${TM1} and handout_type_id = (select id from event_handout_types where event_id = ${EV} and per = 'mesa')`) === '1/1', 'el paquete de la mesa sube a 1 / 1');
    // La misma operación repetida cuenta una sola vez (el teléfono la reintenta con el mismo id)
    const uno = [...acciones].reverse().find((x) => x.body.includes(TM1) && /^\["\d+","[0-9a-f-]{36}"/.test(x.body));
    ok(!!uno, 'se capturó la acción de entregar (con el id de la operación del teléfono)');
    const antes = sql(`select count(*) from table_handouts where ticket_id = ${TM1}`);
    await repetir(uno); await repetir(uno);
    ok(sql(`select count(*) from table_handouts where ticket_id = ${TM1}`) === antes, 'repetir la misma operación dos veces más no suma entregas (el id de la operación manda)');
    ok(!/\$\s?\d|price|cents|5705550/i.test(await p.content().then((h) => h.replace(/<script[\s\S]*?<\/script>/g, ''))), 'la mesa y sus entregas no traen montos ni teléfonos');
    await p.screenshot({ path: OUT + 'p9b-30-mesa-390.png', fullPage: true });
    // Deshacer la llegada pide un motivo
    await clic(p.getByRole('switch', { name: 'Llegó la mesa' }));
    ok(await contiene(p, '¿POR QUÉ SE DESHACE?') && sql(`select count(*) from table_arrivals where ticket_id = ${TM1} and undone_at is null`) === '1', 'apagar «Llegó la mesa» pide el motivo y todavía no deshace nada');
    await clic(p.locator('xpath=//span[normalize-space()="¿POR QUÉ SE DESHACE?"]/ancestor::div[1]//*[normalize-space()="La marqué por error"]'));
    await clic(btn(p, /^Deshacer la llegada$/));
    ok(await espera(() => sql(`select count(*) from table_arrivals where ticket_id = ${TM1} and undone_at is null`) === '0') && sql(`select undo_reason from table_arrivals where ticket_id = ${TM1}`) === 'error', 'la llegada se deshace con su motivo (se guarda la clave «error»; la fila queda: no se borra)');
    await clic(p.getByRole('switch', { name: 'Llegó la mesa' }));
    ok(await espera(() => sql(`select count(*) from table_arrivals where ticket_id = ${TM1} and undone_at is null`) === '1'), 'se vuelve a marcar y queda una sola llegada viva');
    const llamCap = [...acciones].reverse().find((x) => x.body === `["${SA}","${TM1}",7]`);
    // Segundo grupo: el 7 ya está tomado
    await clic(btn(p, /^Listo$/));
    await clic(p.locator('[role="button"]', { hasText: NOM_M2 }).filter({ hasText: 'Mesa VIP' }).first());
    await clic(p.locator('xpath=//span[contains(normalize-space(), "TIENE MESA")]/ancestor::div[1]//*[normalize-space()="7"]'));
    ok(await contiene(p, 'La mesa 7 ya la tiene otro grupo.') && sql(`select count(*) from door_table_numbers where table_no = 7 and event_date_id = ${F} and released_at is null`) === '1', 'el segundo grupo no puede tener la 7: «La mesa 7 ya la tiene otro grupo.»');
    await clic(p.locator('xpath=//span[contains(normalize-space(), "TIENE MESA")]/ancestor::div[1]//*[normalize-space()="8"]'));
    ok(await contiene(p, 'Mesa 8: ') && sql(`select table_no from door_table_numbers where ticket_id = ${TM2} and released_at is null`) === '8', 'y se queda con la 8');
    await clic(btn(p, /^Listo$/));
    await ir('mesas');
    t = await pantalla();
    ok(t.includes('LLEGARON') && /LLEGARON 1 de 2 mesas/.test(t) && t.includes('SIN LLEGAR') && t.includes(`${NOM_M1} · Mesa 7`) && t.includes(`${NOM_M2} · Mesa 8`), 'la lista de mesas: LLEGARON 1 de 2, cada una con su número');
    // Una mesa completa: entra la gente (QR) y todo entregado → COMPLETA
    const e1 = await api(p, '/api/puerta/escanear', { sesion: SA, tipo: 'qr', qr: qrDe(TM1), id: uuid(), at: Date.now(), previo: true });
    const e2 = await api(p, '/api/puerta/escanear', { sesion: SA, tipo: 'qr', qr: qrDe(TM1), id: e1.pregunta?.id ?? uuid(), at: Date.now(), n: 4 });
    ok(JSON.stringify(e2).includes('"valid"'), 'los 4 de la mesa entran por su QR');
    await ir('mesas');
    ok(await contiene(p, 'COMPLETA') && await contiene(p, 'todo entregado'), 'entraron 4 de 4, llegada marcada, 4 pulseras y el paquete → COMPLETA · todo entregado');
    await p.screenshot({ path: OUT + 'p9b-29b-mesas-completa-390.png', fullPage: true });
    await clic(p.locator('[role="button"]', { hasText: NOM_M1 }).filter({ hasText: 'Mesa VIP' }).first());
    await clic(menosP); await sleep(500);
    await clic(btn(p, /^Listo$/));
    ok(await contiene(p, 'FALTA ENTREGAR') && await contiene(p, 'falta Pulsera VIP (1)'), 'una pulsera menos → FALTA ENTREGAR · «falta Pulsera VIP (1)»');
    await p.screenshot({ path: OUT + 'p9b-29c-mesas-falta-390.png', fullPage: true });
    await clic(p.locator('[role="button"]', { hasText: NOM_M1 }).filter({ hasText: 'Mesa VIP' }).first());
    await clic(pulsera); await sleep(500);
    await clic(btn(p, /^Listo$/));
    ok(await contiene(p, 'COMPLETA'), 'y al devolverla, otra vez COMPLETA');
    await clic(btn(p, /^Sin llegar · /));
    ok(await espera(async () => { const x = await pantalla(); return !x.includes(`${NOM_M1} · Mesa 7`); }), 'el filtro «Sin llegar» deja fuera a la que ya llegó');

    // ── 5 · Más y Aforo ──
    await ir('mas');
    t = await pantalla();
    ok(t.includes('Aforo') && t.includes('Incidencias') && t.includes('Equipo') && t.includes('Cierre de la noche') && t.includes('Cambiar de puerta') && t.includes('Fijar la Puerta en esta pantalla') && t.includes('Mi cuenta y ajustes') && !t.includes('TIENE MESA'), 'Más: Aforo · Incidencias · Equipo · Cierre · Cambiar de puerta · Fijar · Mi cuenta (las Mesas ya no cuelgan de aquí)');
    ok(/Adentro \d+( de \d+)? · por puerta y por hora/.test(t), 'el renglón de Aforo dice cuántos hay adentro');
    await p.screenshot({ path: OUT + 'p9b-31-mas-390.png', fullPage: true });
    await clic(p.locator('[role="button"]', { hasText: 'por puerta y por hora' }));
    ok(await contiene(p, 'SALIERON') && await contiene(p, 'ENTRARON') && await contiene(p, 'POR PUERTA') && await contiene(p, 'POR TIPO') && await contiene(p, 'ENTRADAS POR HORA'), 'Aforo: ADENTRO · ENTRARON · SALIERON, entradas por hora, por puerta y por tipo');
    await p.screenshot({ path: OUT + 'p9b-28-aforo-390.png', fullPage: true });
    const adentroBase = sql(`select inside_n from event_dates where id = ${F}`);
    ok((await pantalla()).includes(`ADENTRO ${adentroBase}`), `ADENTRO de la cabecera = lo que lleva la base (${adentroBase})`);
    // Al llegar al aforo (el negocio lo fija en lo que hay adentro) la cabecera se pone roja y el detalle avisa.
    sql(`select puerta_reglas_poner(${EV}, '${NEG}', '${ADMID}', ${Number(adentroBase)}, 90, true, null, 'prueba pta9b', true)`);
    await p.reload(); await sleep(800);
    ok(await contiene(p, `Llegaste al aforo de hoy (${adentroBase})`), 'con el aforo lleno el detalle avisa «Llegaste al aforo de hoy»');
    await p.screenshot({ path: OUT + 'p9b-28b-aforo-lleno-390.png', fullPage: true });
    sql(`select puerta_reglas_poner(${EV}, '${NEG}', '${ADMID}', ${Number(adentroBase) + 20}, 90, true, null, 'prueba pta9b: volver', true)`);
    await p.reload(); await sleep(600);
    ok(!(await pantalla()).includes('Llegaste al aforo de hoy'), 'y al subirlo, el aviso se quita');

    // ── 6 · Incidencia ──
    await ir('incid');
    ok(!(await p.locator('input[type="file"]').count()) && !(await pantalla()).includes('Escalar') && (await pantalla()).includes('No subas fotos de identificaciones'), 'Incidencias: sin foto y sin «Escalar a To’Latino» (lo decide el negocio)');
    await clic(p.locator('xpath=//span[normalize-space()="¿QUÉ PASÓ?"]/ancestor::div[1]//*[normalize-space()="Seguridad"]'));
    ok(await contiene(p, 'Si alguien está en peligro, llama al 911 primero.') && await contiene(p, 'Llamar al 911'), 'Seguridad pone «Llamar al 911» primero');
    await clic(p.locator('xpath=//span[normalize-space()="¿QUÉ PASÓ?"]/ancestor::div[1]//*[normalize-space()="Edad o identificación"]'));
    await (await vis(p.getByLabel('QUÉ PASÓ · EN UNA LÍNEA'))).fill('Pide entrar sin ID y dice que olvidó la cartera');
    await p.screenshot({ path: OUT + 'p9b-32-incidencia-390.png', fullPage: true });
    await clic(btn(p, 'Avisar al organizador'));
    ok(await contiene(p, 'Listo: el organizador ya lo sabe.') && sql(`select kind || '|' || session_id || '|' || status || '|' || auto from door_incidents where event_date_id = ${F} order by id desc limit 1`) === `edad|${SA}|open|false`, 'la incidencia «Edad o identificación» queda abierta, manual y de esta sesión');
    ok(await contiene(p, 'DE ESTA FECHA') && await contiene(p, 'ABIERTA') && await contiene(p, 'Pide entrar sin ID'), 'y sale en «DE ESTA FECHA» como ABIERTA');
    ok(sql(`select count(*) from door_incident_events where incident_id = (select id from door_incidents where event_date_id = ${F} order by id desc limit 1) and kind = 'escalada'`) === '0', 'el portero no escaló nada (no hay evento «escalada»)');
    await ir('mas');
    ok(await espera(async () => /Incidencias.*\b1\b/.test(await pantalla())), 'Más cuenta la incidencia abierta');

    // ── 7 · Equipo ──
    await ir('equipo');
    t = await pantalla();
    ok(t.includes('(tú)') && t.includes('EN LA PUERTA') && t.includes('Principal · desde') && t.includes('El chat entre porteros llega después de abrir'), 'Equipo: «(tú)», EN LA PUERTA, la puerta y desde cuándo, y el aviso de que no hay chat');
    ok(!t.includes('5705550') && !/\$\s?\d/.test(t), 'Equipo sin teléfonos ni montos');
    await p.screenshot({ path: OUT + 'p9b-33-equipo-390.png', fullPage: true });

    // ── 8 · Sesión quitada a mitad: el negocio revoca este teléfono ──
    await ir('mesas');
    await clic(p.locator('[role="button"]', { hasText: NOM_M2 }).filter({ hasText: 'Mesa VIP' }).first());
    await clic(p.locator('[role="button"][aria-label="Uno más · Pulsera VIP"]')); await sleep(500);
    const dado = sql(`select count(*) from table_handouts where ticket_id = ${TM2}`);
    ok(dado === '1', 'antes de quitarlo, la entrega cuenta');
    const entregaCap = [...acciones].reverse().find((x) => x.body.includes(TM2) && /^\["\d+","[0-9a-f-]{36}"/.test(x.body));
    sql(`select puerta_revocar(${SA}, '${NEG}', '${uid(TERRAZA)}', 'prueba pta9b: portero quitado')`);
    ok(await contiene(p, 'Ya no tienes acceso a esta puerta', 20000), 'la pantalla abierta lo dice sola («Ya no tienes acceso a esta puerta»)');
    ok(await contiene(p, 'Se borró la lista de este teléfono. Los escaneos que ya habían subido siguen contando.') && await contiene(p, 'Volver a tus puertas') && await contiene(p, 'Cómo funciona la puerta'), 'con su nota (lista borrada, lo subido sigue contando), «Volver a tus puertas» y la ayuda (pantalla 35)');
    await p.screenshot({ path: OUT + 'p9b-35-revocada-390.png', fullPage: true });
    const rep = await repetir(entregaCap, entregaCap.body.replace(/"[0-9a-f-]{36}"/, `"${uuid()}"`));
    ok(/cerrada|acceso/.test(rep) && sql(`select count(*) from table_handouts where ticket_id = ${TM2}`) === dado, 'la siguiente entrega con esa sesión ya no cuenta: «ya no tienes acceso» y la base no suma');
    ok(!!llamCap, 'se capturó la acción de marcar la llegada');
    const r2 = await repetir(llamCap, `["${SA}","${TM2}",8]`);
    ok(/cerrada|acceso/.test(r2) && sql(`select count(*) from table_arrivals where ticket_id = ${TM2}`) === '0', 'marcar la llegada con la sesión quitada tampoco cuenta');
    ok(sql(`select ended_by from door_sessions where id = ${SA}`) === 'revoked', 'la base dejó la sesión revocada (la quitó el negocio, no el portero)');
    await p.getByText('Volver a tus puertas', { exact: true }).first().click();
    await p.waitForURL(/\/puerta$/, { timeout: 15000 });

    // S-67 · Ese teléfono no vuelve a abrir hasta que el negocio lo permite.
    ok(await espera(async () => (await texto(p)).includes('La Terraza Night Club revocó este teléfono')), 'sus puertas: este teléfono sigue revocado y no abre otra');
    sql(`update door_revoked_devices set lifted_at = clock_timestamp(), lifted_kind = 'business' where lifted_at is null and business_id = '${NEG}' and door_session_id = ${SA}`);

    // ── 9 · Cierre ──
    const SB = await abrir();
    ok(SB !== SA, `otra puerta abierta (sesión ${SB})`);
    await p.goto(B + `/puerta/s/${SB}?t=cierre`); await sleep(700);
    t = await pantalla();
    ok(t.includes('Cierre de la noche') && t.includes('ENTRARON') && t.includes('BOLETOS') && t.includes('NO VINIERON') && t.includes('TU PUERTA · PRINCIPAL') && t.includes('Dejaste entrar') && t.includes('Escaneos sin conexión') && t.includes('TODA LA NOCHE') && t.includes('Entradas a mano') && t.includes('Mesas que llegaron') && t.includes('Cortesías') && t.includes('Rechazados') && t.includes('Incidencias'), 'Cierre: lo de tu puerta y lo de toda la noche (cortesías, entradas a mano, rechazados, mesas, incidencias)');
    ok(/Entradas a mano\s*2/.test(t) && /Mesas que llegaron\s*1 \/ 2/.test(t) && t.includes('Todo subido: 0 escaneos por subir. Ya puedes cerrar.') && t.includes('Al cerrar se borra la lista de este teléfono.'), 'con sus cuentas (2 a mano, 1 de 2 mesas), «Todo subido» y el aviso de que se borra la lista');
    await p.screenshot({ path: OUT + 'p9b-34-cierre-390.png', fullPage: true });
    await clic(btn(p, 'Cerrar mi puerta'));
    await p.waitForURL(/\/puerta$/, { timeout: 20000 });
    ok(dialogos.some((d) => d.includes('¿Cerrar tu puerta?')) && sql(`select ended_by from door_sessions where id = ${SB}`) === 'self', 'pide confirmar, cierra su puerta (cerrada por él) y vuelve a sus puertas');
    ok(errs.length === 0, `sin errores de página (${errs.slice(0, 2).join(' | ') || 'ninguno'})`);
    console.log(`\npta9b: ${n} comprobaciones en ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    console.log('  PANTALLA:', (await texto(p).catch(() => '?')).slice(0, 700), '· URL', p.url());
    await p.screenshot({ path: OUT + 'p9b-fallo.png', fullPage: true }).catch(() => undefined);
    throw e;
  } finally {
    await br.close();
    limpiar();
  }
})().catch((e) => { console.error('ERROR', e.message); process.exit(1); });
