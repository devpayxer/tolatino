// 9c · La Puerta SIN SEÑAL en la app del portero (paso 5 del plan, docs/diseno/plan/puerta-flujo-completo.md §8; pantallas aprobadas 22, 23, 24 y 35
// de /diseno-puerta): dos porteros de La Terraza (Principal y VIP) con la cámara de la prueba (BarcodeDetector falso: la cámara y jsQR ya se prueban
// en 6g) y Playwright setOffline.
//   22 · Sin señal la pantalla de escanear lo dice (SIN CONEXIÓN arriba, «Sin señal · decide este teléfono» sobre la cámara) y sigue escaneando.
//   23 · Un VÁLIDO sin señal lleva la marca SIN CONEXIÓN y «Lo decidió este teléfono»; queda en la cola («N POR SUBIR»).
//   24 · El MISMO boleto por las dos puertas sin señal → al volver la señal la cola sube sola: un solo «aceptado», un «duplicate» y UNA incidencia
//        automática; la pantalla «Volvió la señal» dice SUBIDOS · ACEPTADOS · REPETIDOS, lo que chocó (las dos puertas con su hora y quién) y lo que
//        cambió mientras tanto (un devuelto, un transferido, uno vendido). «Seguir escaneando» vuelve a la cámara.
//   35 · El negocio revoca el teléfono mientras no hay señal: al volver, su cola NO sube, el teléfono la borra y sale «Ya no tienes acceso a esta
//        puerta» (también en la app abierta en frío sin señal).
// Deja los datos como estaban (eventos cancelados, boletos anulados, sesiones cerradas; lo de solo inserción queda; la incidencia de la prueba
// pasa a «resuelta» con su motivo).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto');
const { S, B, sql, entrar, uid, firmar } = require('../lib/g6-comun.cjs');
const OUT = S + '/cap/';
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const btn = (p, t) => p.locator('button, [role="button"]', { hasText: t });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const RUN = Date.now().toString(36), TAG = `[p9e ${RUN}]`;
const C1 = '5705550122', C2 = '5705550299', C3 = '5705550288', TERRAZA = '5705550366', ADM = '5705550199';
const P1 = '5705550571', P2 = '5705550572';
const NEG = 'la-terraza-night';
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
// Lo que hay en IndexedDB de la puerta (cuántas filas de cola y de paquetes de esa sesión).
const guardado = (p, s) => p.evaluate((ses) => new Promise((ok2) => {
  const r = indexedDB.open('tl-puerta');
  r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains('cola')) { ok2({ cola: 0, paq: 0 }); return; }
    const t = d.transaction(['cola', 'paquetes']); const a = t.objectStore('cola').getAll(), b = t.objectStore('paquetes').getAll();
    t.oncomplete = () => ok2({ cola: a.result.filter((x) => x.s === ses).length, paq: b.result.filter((x) => x.s === ses).length }); };
  r.onerror = () => ok2(null);
}), s);

(async () => {
  const t0 = Date.now();
  const ADMID = uid(ADM), TERID = uid(TERRAZA);
  for (const [tel, a, b] of [[P1, 'Nora', 'Portera'], [P2, 'Kelvin', 'Bautista']]) sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id) values ('+1${tel}', now(), '${a}', '${b}', 'hzl') on conflict (phone) do nothing`);
  const U1 = uid(P1), U2 = uid(P2);
  const nom = (tel) => { const [a, b] = sql(`select first_name || '|' || coalesce(last_name, '') from users where phone = '+1${tel}'`).split('|'); return b ? `${a.split(' ')[0]} ${b.slice(0, 1).toUpperCase()}.` : a; };
  const limpiar = () => {
    sql(`update door_revoked_devices set lifted_at = clock_timestamp(), lifted_kind = 'business' where lifted_at is null and business_id = '${NEG}'`); // S-67 · un teléfono revocado sigue fuera hasta que se permite: la siguiente prueba usa las mismas cuentas
    sql(`update door_staff set status = 'removed', removed_at = now(), removed_reason = 'prueba', invite_code = null where status <> 'removed' and phone_last4 in ('${P1.slice(-4)}', '${P2.slice(-4)}')`);
    sql(`update door_sessions set ended_at = now(), ended_by = 'system' where ended_at is null and event_id in (select id from events where title->>'es' like '%[p9e %')`);
    sql(`update tickets set status = 'void', void_reason = 'prueba' where status in ('valid', 'used') and event_id in (select id from events where title->>'es' like '%[p9e %')`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where title->>'es' like '%[p9e %' and status <> 'cancelled'`);
    sql(`select count(puerta_incidencia_admin(i.id, '${ADMID}', 'resuelta', null, 'prueba pta9e: limpieza')) from door_incidents i join events e on e.id = i.event_id
      where e.title->>'es' like '%[p9e %' and i.escalated_at is not null and i.admin_state <> 'resuelta'`);
  };
  limpiar();
  const portero = (tel, nombre, u) => {
    const id = sql(`insert into door_staff (business_id, city_id, display_name, phone_enc, phone_hash, phone_last4, invite_code, invite_expires_at, scope)
      values ('${NEG}', 'hzl', '${nombre}', '\\x00'::bytea, encode(sha256('${RUN}${tel}'::bytea), 'hex'), '${tel.slice(-4)}', '${crypto.randomBytes(6).map((x) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.charCodeAt(x % 32)).toString()}', now() + interval '7 days', 'all') returning id`).split('\n')[0];
    sql(`update door_staff set status = 'active', user_id = '${u}', accepted_at = now(), invite_code = null, invite_expires_at = null where id = ${id}`);
  };
  portero(P1, 'Nora Portera', U1); portero(P2, 'Kelvin Bautista', U2);
  sql(`update door_sessions set ended_at = now(), ended_by = 'system' where ended_at is null and user_id in ('${U1}', '${U2}')`);
  const HNY = Number(sql(`select extract(hour from now() at time zone 'America/New_York')::int * 60 + extract(minute from now() at time zone 'America/New_York')::int`));
  const H0 = Math.min(1320, HNY + 60);
  const tk = JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 60, off: false }]);
  const EV = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, rsvp_capacity, party_max, kind, span_days, day_cap)
    values ('', 'hzl', '${NEG}', 'noche', '{"es":"Noche sin señal ${TAG}","en":"Offline night ${TAG}"}', (now() at time zone 'America/New_York')::date, ${H0}, ${H0 + 180}, 'tickets', 'live', now(), now(), '${ADMID}', 0, '${ADMID}', 0,
            '${tk}'::jsonb, '[]'::jsonb, 0, 1, 'single', 1, 0) returning id`).split('\n')[0];
  sql(`select evt_sincronizar_fechas(${EV})`);
  sql(`update event_dates d set starts_at = d.starts_at + x.delta, doors_at = d.doors_at + x.delta, ends_at = d.ends_at + x.delta
    from (select (now() + interval '60 minutes') - min(starts_at) as delta from event_dates where event_id = ${EV}) x where d.event_id = ${EV}`);
  const F = sql(`select id from event_dates where event_id = ${EV} and status = 'scheduled' order by starts_at limit 1`);
  const boleto = (tel) => {
    const u = uid(tel);
    const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, confirmed_at, client_key, is_test, pay_status)
      select 'B-' || nextval('ticket_order_seq'), 'tickets', e.city_id, e.business_id, '${u}', 'confirmed', jsonb_build_object('event_id', e.id::text, 'event_date_id', '${F}'), 1500, 1500, 'app', now(), gen_random_uuid(), true, 'captured'
        from events e where e.id = ${EV} returning id`).split('\n')[0];
    const tt = sql(`select id from ticket_types where event_id = ${EV} and cfg_key = 'gen'`);
    sql(`update ticket_stock set sold_n = sold_n + 1 where ticket_type_id = ${tt} and event_date_id = ${F}`);
    return sql(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents) values (${F}, ${EV}, 'hzl', ${tt}, ${op}, '${u}', 1, 'paid', 1500, 175) returning id`).split('\n')[0];
  };
  const qrDe = (tid) => { const [f, v, a] = sql(`select event_date_id || '|' || qr_ver || '|' || admits from tickets where id = ${tid}`).split('|'); return firmar(tid, f, Number(v), Number(a)); };
  const T = {}; for (const k of ['a', 'b', 'c', 'd', 'e', 'r', 't']) T[k] = boleto(k === 'b' ? C2 : k === 't' ? C3 : C1);
  const NOMB = nom(C2);

  const br = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const err = [];
  const camara = (c) => c.addInitScript(() => { class BD { static async getSupportedFormats() { return ['qr_code']; } async detect() { const t = window.__qr; if (t) { window.__qr = null; return [{ rawValue: t }]; } return []; } } window.BarcodeDetector = BD; });
  const tel = async (p1) => { const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'allow' }); const p = await c.newPage();
    p.on('pageerror', (e) => err.push(e.message)); p.on('dialog', (d) => d.accept()); await c.grantPermissions(['camera'], { origin: B }); await camara(c); await entrar(p, p1); return [c, p]; };
  const RESULTADOS = /VÁLIDO|ENTRA · REVISA|YA ENTRÓ|QR NO VÁLIDO|NO ENCONTRADO|ANULADO|DEVUELTO|QR ANULADO|SE ESTÁ TRANSFIRIENDO|ES DE OTRO DÍA|NO ES DE ESTE EVENTO|REVISA EL GRUPO|PIDE ID/;
  const escanear = async (p, qr) => {
    if (await vis(btn(p, /^Siguiente$/))) await clic(btn(p, /^Siguiente$/));
    await p.evaluate((q) => { window.__qr = q; }, qr);
    let t = '';
    /* espera-sin-comprobar: devuelve el texto leído (t); el llamador comprueba lo que dice */ await espera(async () => { const s = p.locator('[role="status"][aria-live="assertive"]'); if (!(await s.count())) return false; t = (await s.first().innerText()).replace(/\s+/g, ' '); return RESULTADOS.test(t); }, 15000);
    return t;
  };
  // Teléfono (390) y computadora (1280) de la misma pantalla, sin recargar.
  const foto = async (p, nombre) => {
    await p.screenshot({ path: OUT + `p9e-${nombre}-390.png` });
    await p.setViewportSize({ width: 1280, height: 800 }); await dormir(400);
    await p.screenshot({ path: OUT + `p9e-${nombre}-1280.png` });
    await p.setViewportSize({ width: 390, height: 844 }); await dormir(300);
  };
  const abrir = async (p, puerta) => {
    await p.goto(B + '/puerta');
    await clic(p.locator('[role="button"]', { hasText: `Noche sin señal ${TAG}` }));
    await clic(p.locator(`xpath=//span[normalize-space()="¿EN QUÉ PUERTA ESTÁS?"]/ancestor::div[1]//*[normalize-space()="${puerta}"]`));
    await clic(btn(p, 'Abrir la puerta')); await p.waitForURL(/\/puerta\/s\/\d+/);
    return p.url().split('/').pop().split('?')[0];
  };
  try {
    const [ca1, a1] = await tel(P1), [ca2, a2] = await tel(P2);
    const SA = await abrir(a1, 'Principal'), SB = await abrir(a2, 'VIP');
    ok(await contiene(a1, 'EN LÍNEA', 20000) && await contiene(a2, 'EN LÍNEA', 20000), `dos puertas abiertas con señal (Principal ${SA}, VIP ${SB}): arriba «EN LÍNEA»`);
    ok(await espera(async () => (await guardado(a1, SA))?.paq === 1 && (await guardado(a2, SB))?.paq === 1, 20000), 'los dos teléfonos bajaron la lista de su puerta');

    // ── 22 · Sin señal: la pantalla de escanear lo dice y sigue escaneando ──
    await ca1.setOffline(true); await ca2.setOffline(true);
    ok(await contiene(a1, 'SIN CONEXIÓN', 20000) && await contiene(a2, 'SIN CONEXIÓN', 20000), '22 · sin señal: arriba «SIN CONEXIÓN»');
    ok(await contiene(a1, 'Sin señal · decide este teléfono', 10000) && !!(await vis(a1.locator('[data-visor]'))), '22 · sobre la cámara «Sin señal · decide este teléfono» y la cámara sigue');

    // ── 23 · El mismo boleto por las dos puertas, sin señal: los dos teléfonos dicen VÁLIDO (no se ven entre sí) ──
    let r = await escanear(a2, qrDe(T.b));
    ok(/VÁLIDO/.test(r) && r.includes(NOMB), `23 · la VIP (sin señal) deja entrar a ${NOMB}`);
    await clic(btn(a2, /^Siguiente$/));
    await dormir(1500);
    r = await escanear(a1, qrDe(T.b));
    ok(/VÁLIDO/.test(r) && r.includes('SIN CONEXIÓN') && r.includes('Lo decidió este teléfono con su lista'), '23 · la Principal (sin señal) también: VÁLIDO con la marca SIN CONEXIÓN y «Lo decidió este teléfono con su lista»');
    ok(/LISTA de las \d{1,2}:\d{2} [AP]M/.test(r), '23 · y dice de qué hora es la lista del teléfono');
    await foto(a1, '23-valido-sin-senal');
    await clic(btn(a1, /^Siguiente$/));
    for (const k of ['a', 'c']) { await dormir(300); ok(/VÁLIDO/.test(await escanear(a1, qrDe(T[k]))), `23 · otro boleto sin señal (${k}) → VÁLIDO`); }
    ok(await contiene(a1, '3 POR SUBIR', 10000), '23 · arriba: «3 POR SUBIR»');
    await clic(btn(a1, /^Siguiente$/)); ok(await espera(async () => !!(await vis(a1.locator('[data-visor]'))), 10000), '22 · tras «Siguiente» vuelve la cámara con la cola por subir');
    await foto(a1, '22-sin-senal'); // la 22 con la cola por subir y el último escaneo, como la aprobada
    ok(sql(`select count(*) from ticket_scans where ticket_id in (${T.a}, ${T.b}, ${T.c})`) === '0', '23 · nada llegó al servidor todavía');

    // Mientras no hay señal: uno se devuelve, uno se transfiere (y lo reclaman) y se vende uno nuevo.
    sql(`update tickets set status = 'refunded' where id = ${T.r}`);
    sql(`insert into ticket_log (ticket_id, city_id, kind, by_kind, reason) values (${T.r}, 'hzl', 'devuelto', 'system', 'prueba')`);
    const tNuevo = boleto(C3);
    sql(`insert into ticket_transfers (ticket_id, operation_id, event_date_id, city_id, from_user_id, to_phone_enc, to_phone_hash, to_last2, claim_hash, expires_at)
      select id, operation_id, ${F}, 'hzl', holder_user_id, '\\x00'::bytea, '${sha('to' + RUN)}', '88', '${sha('cl' + RUN)}', now() + interval '1 day' from tickets where id = ${T.t}`);
    sql(`update ticket_transfers set status = 'claimed', new_ticket_id = ${tNuevo}, claimed_by = '${uid(C1)}', claimed_at = now() where ticket_id = ${T.t} and status = 'pending'`);
    sql(`update tickets set status = 'replaced' where id = ${T.t}`);
    const tVenta = boleto(C1);

    // ── 24 · Vuelve la señal: la VIP sube primero; después la Principal, con lo que chocó ──
    await ca2.setOffline(false);
    ok(await espera(async () => sql(`select count(*) from ticket_scans where session_id = ${SB} and offline`) === '1', 40000), '24 · la VIP sube su cola sola al volver la señal');
    ok(await contiene(a2, 'Volvió la señal', 20000) && /SUBIDOS 1\b/.test(await texto(a2)), '24 · y su teléfono dice «Volvió la señal · SUBIDOS 1»');
    await ca1.setOffline(false);
    ok(await espera(async () => sql(`select count(*) from ticket_scans where session_id = ${SA} and offline`) === '3', 40000), '24 · la Principal sube sus 3 escaneos sola');
    ok(sql(`select resolution from ticket_scans_ef where ticket_id = ${T.b} and session_id = ${SB}`) === 'accepted' && sql(`select resolution from ticket_scans_ef where ticket_id = ${T.b} and session_id = ${SA}`) === 'duplicate'
      && sql(`select entered_n from ticket_entries where ticket_id = ${T.b} and event_date_id = ${F}`) === '1', '24 · el mismo boleto por dos puertas: una sola entrada (la VIP, la primera) y la Principal queda «duplicate»');
    ok(sql(`select count(*) from door_incidents where kind = 'duplicado' and auto and ticket_id = ${T.b}`) === '1', '24 · y UNA incidencia automática «duplicado»');
    ok(await contiene(a1, 'Volvió la señal', 20000) && await contiene(a1, 'PUESTA AL DÍA'), '24 · la Principal ve «PUESTA AL DÍA · Volvió la señal»');
    let t = await texto(a1);
    ok(/SUBIDOS 3 ACEPTADOS 2 REPETIDOS 1\b/.test(t), `24 · SUBIDOS 3 · ACEPTADOS 2 · REPETIDOS 1`);
    ok(t.includes('LO QUE CHOCÓ') && t.includes(`${NOMB} entró dos veces`) && new RegExp(`Puerta VIP \\d{1,2}:\\d{2} [AP]M \\(${nom(P2).replace('.', '\\.')}\\) y aquí \\d{1,2}:\\d{2} [AP]M sin conexión\\. Cuenta la primera\\.`).test(t) && t.includes('INCIDENCIA'),
      `24 · lo que chocó: «${NOMB} entró dos veces · Puerta VIP … (${nom(P2)}) y aquí … sin conexión. Cuenta la primera.»`);
    ok(t.includes('LO QUE CAMBIÓ MIENTRAS TANTO') && t.includes('1 boleto devuelto') && t.includes('1 boleto transferido') && t.includes('1 boleto vendido'), '24 · lo que cambió mientras tanto: 1 devuelto, 1 transferido, 1 vendido');
    ok(!/5705550|\$\s?\d|TL-[A-Z0-9]{3}-\d{4}/.test(t), '24 · sin teléfonos, montos ni códigos enteros');
    await foto(a1, '24-volvio-la-senal');
    await clic(btn(a1, 'Seguir escaneando'));
    ok(await espera(async () => !!(await vis(a1.locator('[data-visor]'))), 10000) && !(await texto(a1)).includes('Volvió la señal'), '24 · «Seguir escaneando» vuelve a la cámara');
    ok(/VÁLIDO/.test(await escanear(a1, qrDe(tVenta))), '24 · el boleto que se vendió mientras no había señal ya está en la lista y entra');
    await clic(btn(a1, /^Siguiente$/));

    // ── 35 · Revocado sin señal: su cola no sube y el teléfono la borra ──
    await ca1.setOffline(true); await contiene(a1, 'SIN CONEXIÓN', 15000);
    ok(/VÁLIDO/.test(await escanear(a1, qrDe(T.d))) && await contiene(a1, '1 POR SUBIR', 10000), '35 · sin señal, la Principal deja entrar otro boleto (1 por subir)');
    sql(`select puerta_revocar(${SA}, '${NEG}', '${TERID}', 'prueba: teléfono perdido')`);
    ok(sql(`select ended_by from door_sessions where id = ${SA}`) === 'revoked', '35 · el negocio revoca ese teléfono');
    await ca1.setOffline(false);
    ok(await contiene(a1, 'Ya no tienes acceso a esta puerta', 30000) && await contiene(a1, 'Se borró la lista de este teléfono. Los escaneos que ya habían subido siguen contando.') && await contiene(a1, 'Volver a tus puertas'),
      '35 · al volver la señal: «Ya no tienes acceso a esta puerta» y «Se borró la lista de este teléfono»');
    ok(sql(`select count(*) from ticket_scans where ticket_id = ${T.d}`) === '0' && sql(`select status from tickets where id = ${T.d}`) === 'valid', '35 · lo que tenía sin subir NO entró (la base lo rechaza: revocado)');
    ok(await espera(async () => { const g = await guardado(a1, SA); return !!g && g.cola === 0 && g.paq === 0; }, 20000), '35 · y el teléfono borró la lista y la cola de esa puerta');
    await foto(a1, '35-revocada');

    // ── 35 · Lo mismo con la app abierta en frío sin señal (la cáscara del service worker) ──
    await clic(btn(a2, 'Seguir escaneando'));
    await ca2.setOffline(true); await contiene(a2, 'SIN CONEXIÓN', 15000);
    await a2.goto(B + `/puerta/s/${SB}`).catch(() => undefined);
    ok(await contiene(a2, 'Noche sin señal', 20000) && /\/puerta\/sin-conexion/.test(a2.url()), `la VIP abre la app en frío sin señal → la cáscara (${new URL(a2.url()).pathname})`);
    ok(/VÁLIDO/.test(await escanear(a2, qrDe(T.e))), 'en la cáscara, sin señal, deja entrar otro boleto (a la cola)');
    sql(`select puerta_revocar(${SB}, '${NEG}', '${TERID}', 'prueba: teléfono perdido')`);
    await ca2.setOffline(false);
    ok(await contiene(a2, 'Ya no tienes acceso a esta puerta', 40000) && await contiene(a2, 'Se borró la lista de este teléfono.'), 'la cáscara también: «Ya no tienes acceso a esta puerta» (pantalla 35)');
    ok(sql(`select count(*) from ticket_scans where ticket_id = ${T.e}`) === '0' && await espera(async () => { const g = await guardado(a2, SB); return !!g && g.cola === 0 && g.paq === 0; }, 20000), 'y su cola no subió y quedó borrada');
    ok(err.length === 0, 'sin errores de página' + (err.length ? ': ' + err.slice(0, 2).join(' | ') : ''));
  } finally {
    limpiar();
    await br.close();
  }
  console.log(`\n${n} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
