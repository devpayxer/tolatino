// OA (docs/diseno/plan/hora-ciudad.md §3) · El recorrido como persona: negocios en Chicago, Phoenix y Los Ángeles y el navegador en OTRA zona (Tokio en el teléfono, Nueva York en la computadora).
// Toda hora que se ve es la del lugar:
//   1 · La ficha: abierto o cerrado y «cierra a las…» salen del reloj del lugar.
//   2 · Pedir cita: las horas libres empiezan cuando abre allá, y la cita queda guardada a esa hora de allá.
//   3 · La cita del cliente y su detalle en el panel del negocio: la misma hora; en el panel, sin sigla.
//   4 · El estado de una noche: la hora del lugar, con sigla para quien vive en otra zona y sin ella para quien vive allá.
//   5 · Antes de cancelar: la mesa con garantía dice hasta qué hora es gratis con su sigla; la hoja de cancelar la cita, la hora de la cita con la suya.
//   6 · El aviso del cambio de comisión: el mismo instante, otro día en Los Ángeles que en el Este.
//   7 · La ayuda de un pedido: el plazo del negocio con la hora y la sigla del lugar, y sin culparlo cuando la lleva el equipo desde el principio (ES y EN).
// Las tres ciudades de ejemplo las crea y las QUITA esta prueba (aunque falle). Enciende «cliente.limpio» y lo deja como estaba.
// Uso: node pruebas/e2e/hora-recorrido.cjs [carpeta de capturas]   (base y app arriba)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const X = require('../lib/citas-negocio-base.cjs');
const { ENT, B, RUN } = X;
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || path.join(ENT.S, 'cap', 'hora');
const sql = (q) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: q }).toString().trim();

const CIUDADES = [
  { id: 'zhc', nombre: 'Prueba Chicago', estado: 'IL', tz: 'America/Chicago', punto: '-87.63 41.88', caso: 'abierto' },
  { id: 'zhp', nombre: 'Prueba Phoenix', estado: 'AZ', tz: 'America/Phoenix', punto: '-112.07 33.45', caso: 'cerrado' },
  { id: 'zhl', nombre: 'Prueba Los Angeles', estado: 'CA', tz: 'America/Los_Angeles', punto: '-118.24 34.05', caso: 'abierto' },
];
const MARCA = `[hora ${Date.now().toString(36)}]`;
const IDS = CIUDADES.map((c) => `'${c.id}'`).join(', ');
const VISTAS = [
  { k: 'telefono', zona: 'Asia/Tokyo', hora: '11:00 AM', guardada: '11:00', o: { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true } },
  { k: 'escritorio', zona: 'America/New_York', hora: '2:00 PM', guardada: '14:00', o: { viewport: { width: 1440, height: 900 } } },
];
const SIGLAS = /\b(EST|EDT|CST|CDT|MST|MDT|PST|PDT|JST)\b|GMT[+-]\d/;
const partes = (t, tz, o) => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o }).formatToParts(t).map((p) => [p.type, p.value]));
const h12 = (h) => { const H = ((h % 24) + 24) % 24; return `${H % 12 || 12} ${H < 12 ? 'AM' : 'PM'}`; };
const dos = (h) => `${String(((h % 24) + 24) % 24).padStart(2, '0')}:00`;
const horario = (biz, abre, cierra) => sql(`update business_hours set open = true, ranges = '[["${abre}","${cierra}"]]'::jsonb where business_id = '${biz}' and module = ''`);

function ponerCiudades() {
  for (const c of CIUDADES) {
    sql(`insert into cities select (jsonb_populate_record(null::cities, to_jsonb(x) || jsonb_build_object('id', '${c.id}', 'name', '${c.nombre}', 'state', '${c.estado}', 'status', 'off', 'timezone', '${c.tz}'))).* from cities x where x.id = 'hzl' on conflict (id) do update set timezone = excluded.timezone;
         update cities set center = st_geogfromtext('POINT(${c.punto})') where id = '${c.id}'`);
  }
}
/* Todo lo que quedó apuntando a las ciudades de ejemplo pasa a la de siempre (o se borra, si ya había una fila igual allí) y las ciudades se quitan. */
function quitarCiudades() {
  sql(`begin; set local session_replication_role = replica;
    do $$ declare r record; begin
      for r in select c.table_name as t, c.column_name as col from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
                where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.column_name in ('city_id', 'home_city_id')
               union select x.relname, a.attname from pg_constraint k join pg_class x on x.oid = k.conrelid join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
                where k.contype = 'f' and k.confrelid = 'public.cities'::regclass and array_length(k.conkey, 1) = 1 and x.relnamespace = 'public'::regnamespace
      loop
        begin execute format('update public.%I set %I = %L where %I::text in (${IDS.replace(/'/g, "''")})', r.t, r.col, 'hzl', r.col);
        exception when others then execute format('delete from public.%I where %I::text in (${IDS.replace(/'/g, "''")})', r.t, r.col); end;
      end loop;
    end $$;
    delete from cities where id in (${IDS}); commit;`);
}

/* Una reserva de mesa de mañana en un local de noche de esa ciudad, enviada y confirmada a una hora fija. */
function noche(c, local, cli, enviada) {
  const num = `N-9${String(Date.now()).slice(-7)}${CIUDADES.indexOf(c)}`, noche = `((now() at time zone '${c.tz}')::date + 1)`;
  const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, night_date, party_size, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, door_code, confirmed_at)
      values ('${num}', 'night', '${c.id}', '${local}', '${cli}', 'confirmed', inicio_de(${noche}, 720 + 600, '${c.tz}'), ${noche}, 2,
        '${JSON.stringify({ k: 'mesa', arrive: 600, item: '0', hold: 30, cut: 360, cover_cents: 0, after: null, list_until: null, svc: { es: 'Mesa de prueba', en: 'Test table' } })}'::jsonb, 0, 0, 0, 'none', gen_random_uuid(), true, '${String(Date.now()).slice(-4)}', now()) returning id`).split('\n')[0];
  sql(`insert into operation_events (operation_id, kind, actor, actor_id, at) values (${op}, 'night_sent', 'user', '${cli}', '${enviada.toISOString()}'), (${op}, 'night_ok', 'user', '${cli}', '${enviada.toISOString()}')`);
  return num;
}

(async () => {
  fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [];
  const flag = sql(`select enabled from feature_flags where key = 'cliente.limpio'`);
  try {
    ok(!!flag, 'existe el interruptor cliente.limpio');
    sql(`update feature_flags set enabled = true where key = 'cliente.limpio'`);
    ponerCiudades();
    ok(sql(`select count(*) from cities where id in (${IDS})`) === '3', 'las tres ciudades de ejemplo, cada una en su zona');
    // Con la hora en punto encima, se espera: la ficha se compara con la hora de cada lugar (las tres zonas van en horas enteras).
    const falta = 3600 - (Math.floor(Date.now() / 1000) % 3600);
    if (falta < 240) { console.log(`  (faltan ${falta} s para la hora en punto: se espera)`); await new Promise((r) => setTimeout(r, (falta + 3) * 1000)); }

    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora');
    const N = {};
    for (const c of CIUDADES) {
      const bell = X.negocio('NEG-BELL', `${c.id}b`, Dora), club = X.negocio('NEG-NOCHE', `${c.id}n`, Dora);
      for (const x of [bell, club]) sql(`update businesses set city_id = '${c.id}', geo = st_geogfromtext('POINT(${c.punto})') where id = '${x.id}'; insert into business_stats_cache (business_id) values ('${x.id}') on conflict (business_id) do nothing`);
      const svc = X.servicio(bell.id, null, 2500); X.hace(svc, bell.dueno);
      N[c.id] = { bell, club, svc };
    }

    // Una pestaña por persona y vista, con su sesión y el navegador en otra zona.
    const tabs = new Map();
    const tab = async (quien, v) => {
      const k = `${quien.id}|${v.k}`;
      if (!tabs.has(k)) {
        const ctx = await br.newContext({ ...v.o, deviceScaleFactor: 1, timezoneId: v.zona, storageState: await quien.p.context().storageState() });
        await ctx.addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
        const p = await ctx.newPage(); p.on('pageerror', (e) => errores.push(e.message)); tabs.set(k, p);
      }
      return tabs.get(k);
    };
    const ir = async (p, url) => { await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => undefined); };
    const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
    const hay = async (p, re, m) => {
      let t = '';
      for (let i = 0; i < 60; i++) { t = await texto(p); if (re.test(t)) return ok(true, m); await p.waitForTimeout(250); }
      throw new Error(`ASSERT ${m} · no sale ${re}: ${t.slice(0, 900)}`);
    };
    const foto = async (p, nombre) => { await p.waitForTimeout(1200); await p.screenshot({ path: path.join(FOTOS, `${nombre}.png`) }); }; // el hueco sin foto sale a los 0,7 s
    for (const v of VISTAS) {
      const p = await tab(Ana, v); await ir(p, '/');
      ok(await p.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone) === v.zona, `${v.k}: el navegador está en ${v.zona}`);
    }

    console.log('1 · La ficha, a la hora del lugar');
    for (const c of CIUDADES) {
      const H = Number(partes(new Date(), c.tz, { hour: '2-digit', hourCycle: 'h23' }).hour), { bell } = N[c.id];
      // Abierto: un horario de UNA hora, la de ahora allá (en cualquier otra zona estaría cerrado). Cerrado: abre dentro de dos horas de allá.
      if (c.caso === 'abierto') horario(bell.id, dos(H), dos(H + 1)); else horario(bell.id, dos(H + 2), dos(H + 3));
      const re = c.caso === 'abierto' ? new RegExp(`cierra a las? ${h12(H + 1)}`, 'i') : new RegExp(`Cerrado[^.]{0,20}abre (a las? )?(mañana (a las? )?)?${h12(H + 2)}`, 'i');
      for (const v of VISTAS) {
        const p = await tab(Ana, v); await ir(p, `/n/${bell.id}`);
        await hay(p, re, `${c.nombre} ${v.k}: ${c.caso === 'abierto' ? `abierto, cierra ${h12(H + 1)}` : `cerrado, abre ${h12(H + 2)}`}`);
        await foto(p, `1-ficha-${c.id}-${v.k}`);
      }
    }

    console.log('2 · Pedir cita: las horas del lugar');
    const citas = [];
    for (const c of CIUDADES) {
      const { bell, svc } = N[c.id]; horario(bell.id, '09:00', '18:00');
      for (const v of VISTAS) {
        const p = await tab(Ana, v); X.sql(`update operations set sent_at = sent_at - interval '1 day' where kind = 'appointment' and user_id = '${Ana.id}'`);
        await ir(p, `/n/${bell.id}/cita?s=${svc}&con=${bell.dueno}`);
        await p.locator('[data-dia="d1"]').first().click();
        await p.locator('[data-hora="9:00 AM"]').first().waitFor({ timeout: 20000 });
        const horas = await p.locator('[data-hora]').evaluateAll((L) => L.map((x) => x.getAttribute('data-hora')));
        ok(horas[0] === '9:00 AM' && !horas.some((h) => /^([6-9]|1[01]):\d\d PM$/.test(h)), `${c.nombre} ${v.k}: las horas libres van de la apertura al cierre de allá (${horas[0]} a ${horas.at(-1)})`);
        const sg = partes(new Date(), c.tz, { timeZoneName: 'short' }).timeZoneName;
        await hay(p, new RegExp(`Horas libres( ·|,) ${sg}`, 'i'), `${c.nombre} ${v.k}: el selector dice «Horas libres · ${sg}»`);
        ok(!new RegExp(`[AP]M ${sg}\\b`).test((await p.locator('[data-hora]').allInnerTexts()).join(' ')), `${c.nombre} ${v.k}: y los botones de las horas, sin sigla`);
        await p.locator(`[data-hora="${v.hora}"]`).first().click();
        const mio = p.getByText('Para mí', { exact: true }).first(); if (await mio.isVisible().catch(() => false)) await mio.click();
        await foto(p, `2-pedir-${c.id}-${v.k}`);
        await p.locator('[data-flujo="limpio"] button:visible').filter({ hasText: /^(Enviar|Confirmar)/ }).last().click();
        await p.waitForURL(/\/cita\/C-\d+/, { timeout: 30000 });
        const num = /C-\d+/.exec(p.url())[0]; citas.push({ c, v, num, biz: bell.id });
        const g = X.sql(`select to_char(scheduled_at at time zone '${c.tz}', 'HH24:MI') from operations where number = '${num}'`);
        ok(g === v.guardada, `${c.nombre} ${v.k}: ${num} quedó guardada a las ${v.guardada} de allá (${g})`);
      }
    }

    console.log('3 · La cita del cliente y el panel del negocio');
    for (const { c, v, num, biz } of citas) {
      const p = await tab(Ana, v); await ir(p, `/cita/${num}`);
      await hay(p, new RegExp(v.hora, 'i'), `${c.nombre} ${v.k}: el cliente ve ${v.hora}`);
      ok(SIGLAS.test(await texto(p)), `${c.nombre} ${v.k}: quien vive en Hazleton ve de qué zona es la hora`);
      await foto(p, `3-cita-${c.id}-${v.k}`);
      const d = await tab(Dora, v); await ir(d, `/panel/${biz}/hoy?det=cita:${num}`);
      await hay(d, new RegExp(`${v.hora} – `, 'i'), `${c.nombre} ${v.k}: el panel dice ${v.hora}`);
      ok(!SIGLAS.test(await texto(d)), `${c.nombre} ${v.k}: el panel habla en su hora, sin sigla`);
      await foto(d, `3-panel-${c.id}-${v.k}`);
    }

    console.log('4 · El estado de una noche: sigla según la ciudad de la persona');
    const enviada = new Date(Math.floor(Date.now() / 60000) * 60000 - 3600000);
    for (const c of CIUDADES) {
      const num = noche(c, N[c.id].club.id, Ana.id, enviada);
      const q = partes(enviada, c.tz, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }), hora = `${q.hour}:${q.minute} ${q.dayPeriod}`;
      for (const v of VISTAS) {
        const p = await tab(Ana, v);
        sql(`update users set home_city_id = 'hzl' where id = '${Ana.id}'`); await ir(p, `/noche/${num}`);
        await hay(p, new RegExp(`${hora} ${q.timeZoneName}`, 'i'), `${c.nombre} ${v.k}: quien vive en Hazleton lee «${hora} ${q.timeZoneName}»`);
        await foto(p, `4-noche-${c.id}-${v.k}-con-sigla`);
        sql(`update users set home_city_id = '${c.id}' where id = '${Ana.id}'`); await ir(p, `/noche/${num}`);
        await hay(p, new RegExp(hora, 'i'), `${c.nombre} ${v.k}: quien vive allá lee «${hora}»`);
        ok(!new RegExp(`${hora} ${q.timeZoneName}`, 'i').test(await texto(p)), `${c.nombre} ${v.k}: y sin sigla`);
        await foto(p, `4-noche-${c.id}-${v.k}-sin-sigla`);
      }
    }
    console.log('5 · Antes de cancelar, la hora límite con su sigla');
    sql(`update users set home_city_id = 'hzl' where id = '${Ana.id}'`);
    {
      const c = CIUDADES[2], rest = X.negocio('NEG-FOOD', 'zhlr', Dora);
      sql(`update businesses set city_id = '${c.id}', geo = st_geogfromtext('POINT(${c.punto})') where id = '${rest.id}'; insert into business_stats_cache (business_id) values ('${rest.id}') on conflict (business_id) do nothing`);
      const num = `R-9${String(Date.now()).slice(-7)}`, dia = `((now() at time zone '${c.tz}')::date + 2)`;
      const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, pay_mode, sent_at, answered_at, confirmed_at, client_key, is_test)
        values ('${num}', 'table', '${c.id}', '${rest.id}', '${Ana.id}', 'confirmed', (${dia} + time '19:00') at time zone '${c.tz}', 90, 6, '{"area":"salon"}'::jsonb, 'none', now(), now(), now(), gen_random_uuid(), true) returning id`).split('\n')[0];
      sql(`insert into reservation_guarantees (operation_id, city_id, business_id, user_id, per_person_cents, party_size, amount_cents, cancel_free_h, free_until, pm, terms)
        select ${op}, city_id, business_id, user_id, 1000, 6, 6000, 3, scheduled_at - interval '3 hours', 'pm_prueba_${RUN}', '{}'::jsonb from operations where id = ${op}`);
      const q = partes(new Date(), c.tz, { timeZoneName: 'short' }).timeZoneName, re = new RegExp(`Cancelas gratis hasta[^.]{0,60}4:00 PM ${q}`, 'i');
      for (const v of VISTAS) {
        const p = await tab(Ana, v); await ir(p, `/reserva/${num}`);
        await hay(p, re, `mesa en Los Ángeles ${v.k}: «Cancelas gratis hasta … 4:00 PM ${q}» (3 h antes de las 7 de allá)`);
        await p.getByText(re).first().scrollIntoViewIfNeeded(); await foto(p, `5-mesa-${v.k}`);
        await hay(p, new RegExp(`Te guardan la mesa hasta (las )?\\d{1,2}:\\d\\d PM ${q}`), `mesa ${v.k}: «Te guardan la mesa hasta … PM ${q}»`);
        await hay(p, /Tu reserva/, `mesa ${v.k}: «Tu reserva»`);
        await hay(p, /Reserva confirmada/, `mesa ${v.k}: «Reserva confirmada»`);
        await hay(p, /Cancelar la reserva/, `mesa ${v.k}: «Cancelar la reserva»`);
        await hay(p, /Tu tarjeta está en garantía/, `mesa ${v.k}: sin tarjeta a la vista dice «Tu tarjeta está en garantía»`);
        ok(!/···|Tu cita|Cita confirmada|Cancelar la cita/.test(await texto(p)), `mesa ${v.k}: ni «···» ni palabras de cita`);
        await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await ir(p, `/reserva/${num}`);
        await hay(p, /Reservation confirmed/, `mesa ${v.k} en inglés: «Reservation confirmed»`);
        await hay(p, /Your card is kept as a guarantee/, `mesa ${v.k} en inglés: «Your card is kept as a guarantee»`);
        await p.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
        const cita = citas.find((x) => x.c.id === c.id && x.v.k === v.k);
        await ir(p, `/cita/${cita.num}`);
        await p.getByRole('button', { name: /^Cancelar/ }).filter({ visible: true }).first().click();
        const hoja = p.getByRole('dialog').last(); await hoja.waitFor();
        const t = (await hoja.innerText()).replace(/\s+/g, ' ');
        ok(new RegExp(`${v.hora}[^.]{0,8} ${q}`, 'i').test(t), `cita en Los Ángeles ${v.k}: la hoja de cancelar dice ${v.hora} ${q}: ${t.slice(0, 160)}`);
        await foto(p, `5-cita-cancelar-${v.k}`);
        // La misma cita, como solicitud sin contestar: el plazo dice de qué reloj es.
        horario(cita.biz, '00:00', '23:59'); // abierto a cualquier hora que corra la prueba: el plazo sale con su hora
        sql(`update operations set status = 'pending', confirmed_at = null, answered_at = null, sent_at = now(), answer_from = now(), scheduled_at = scheduled_at + interval '4 days', respond_by = now() + interval '30 hours' where number = '${cita.num}'`);
        await ir(p, `/cita/${cita.num}`);
        await hay(p, new RegExp(`(te contesta|Si no contesta)[^.]{0,80}[AP]M ${q}`, 'i'), `cita pendiente ${v.k}: el plazo para contestar, con ${q}`);
        await foto(p, `5-cita-plazo-${v.k}`);
        // La misma cita como visita de Hogar en su casa: «Tu visita».
        sql(`update operations set status = 'confirmed', confirmed_at = now(), answered_at = now(), respond_by = null, details = coalesce(details, '{}'::jsonb) || '{"rubro":"hogar","dom":true}'::jsonb where number = '${cita.num}'`);
        await ir(p, `/cita/${cita.num}`);
        await hay(p, /Tu visita/, `visita de Hogar ${v.k}: la vista limpia dice «Tu visita»`);
      }
      // Un apartado confirmado: «Hasta el … PST».
      const apt = `A-9${String(Date.now()).slice(-7)}`;
      const ap = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, scheduled_at, ready_at, pay_mode, sent_at, answered_at, confirmed_at, client_key, is_test)
        values ('${apt}', 'hold', '${c.id}', '${rest.id}', '${Ana.id}', 'confirmed', 'pickup', now() + interval '20 hours', now() + interval '20 hours', 'local', now(), now(), now(), gen_random_uuid(), true) returning id`).split('\n')[0];
      sql(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values (${ap}, '{"es":"Camisa de prueba","en":"Test shirt"}', 1, 1000, 1000, 0, '[]')`);
      for (const v of VISTAS) {
        const p = await tab(Ana, v); await ir(p, `/apartado/${apt}`);
        await hay(p, new RegExp(`Hasta el [^.]{0,40}[AP]M ${q}`), `apartado ${v.k}: «Hasta el … ${q}»`);
        await foto(p, `5-apartado-${v.k}`);
      }
    }

    console.log('6 · El aviso del cambio de comisión, con el día de cada ciudad');
    {
      const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg')), { cargar } = require('../lib/ts-servidor.cjs');
      const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
      try {
        await C.query('begin'); // fee_rules es solo inserción: todo esto se deshace
        const recibidos = [];
        const AV = cargar('apps/web/lib/comision-aviso.ts', { './db': { db: () => ({ query: (s, v) => C.query(s, v) }) }, './avisos': { avisarNegocio: async (bz, t, v) => { recibidos.push({ bz, v }); return true; } } });
        const neg = async (suf, ciudad) => {
          const id = `hora6-${RUN}-${suf}`;
          await C.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, $2, 'NEG-FOOD', $1, 'active', '{pedidos}')`, [id, ciudad]);
          await C.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, `acct_sim_h6${RUN}${suf}`]);
          return id;
        };
        // la del Este: una sin comisión propia en Márgenes (con comisión propia, el cambio de Comisiones no le toca)
        const este = (await C.query(`select id from cities where timezone = 'America/New_York' and (margen_vigente(id)).comision_bp is null order by id limit 1`)).rows[0]?.id;
        ok(!!este, `una ciudad del Este sin comisión propia (${este})`);
        const LA = await neg('la', 'zhl'), HZ = await neg('hz', este);
        const adm = (await C.query(`select id::text from users where phone = '+15705550199'`)).rows[0].id;
        const F = (await C.query(`insert into fee_rules (kind, rate_bp, effective_from, created_by, reason)
          select 'ped', (select rate_bp from fee_rules where kind = 'ped' and effective_from <= now() order by effective_from desc, id desc limit 1) + 150,
                 (date_trunc('day', (now() + interval '32 days') at time zone 'UTC') + interval '5 hours 30 minutes') at time zone 'UTC', $1::uuid, 'hora: aviso por ciudad' returning id::text, effective_from`, [adm])).rows[0];
        await AV.avisarCambiosDeComision({ fuente: 'fee', id: F.id });
        const dia = (id) => recibidos.find((x) => x.bz === id)?.v.fecha.es;
        const de = (tz) => { const q = partes(new Date(F.effective_from), tz, { day: 'numeric', month: 'numeric', year: 'numeric' }); return `${q.day} ${'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ')[q.month - 1]} ${q.year}`; };
        ok(dia(HZ) === de('America/New_York') && dia(LA) === de('America/Los_Angeles') && dia(HZ) !== dia(LA), `el aviso dice «${dia(HZ)}» en el Este y «${dia(LA)}» en Los Ángeles`);
      } finally { await C.query('rollback'); await C.end(); }
    }
    console.log('7 · La ayuda de un pedido: la hora del lugar, y a quién se le dice que no respondió');
    {
      const c = CIUDADES[2], rest = X.negocio('NEG-FOOD', 'zhla', Dora), num = `9${String(Date.now()).slice(-9)}`;
      sql(`update businesses set city_id = '${c.id}', geo = st_geogfromtext('POINT(${c.punto})') where id = '${rest.id}'; insert into business_stats_cache (business_id) values ('${rest.id}') on conflict (business_id) do nothing`);
      const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, pay_mode, sent_at, answered_at, confirmed_at, done_at, client_key, is_test)
        values ('${num}', 'order', '${c.id}', '${rest.id}', '${Ana.id}', 'done', 'none', now() - interval '3 hours', now() - interval '3 hours', now() - interval '3 hours', now() - interval '2 hours', gen_random_uuid(), true) returning id`).split('\n')[0];
      const hid = sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, status) values ('H-9${String(Date.now()).slice(-7)}', ${op}, '${rest.id}', '${c.id}', '${Ana.id}', 'falta', 'avisar', 'open') returning id`).split('\n')[0];
      const p = await tab(Ana, VISTAS[0]), q = partes(new Date(), c.tz, { timeZoneName: 'short' }).timeZoneName;
      await ir(p, `/pedido/${num}`);
      await hay(p, new RegExp(`responde antes del [^.]{0,30}\\d:\\d\\d [AP]M ${q}`, 'i'), `ayuda abierta: el plazo del negocio, con ${q}`);
      await foto(p, '7-ayuda-plazo');
      // El equipo la tomó antes de que venciera el plazo del negocio: no se le culpa.
      sql(`update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'system' where id = ${hid}`);
      await ir(p, `/pedido/${num}`);
      await hay(p, /La atiende el equipo de To.Latino/i, 'del equipo desde el principio: lo dice');
      ok(!/no respondió/i.test(await texto(p)), 'y no dice que el negocio no respondió');
      await foto(p, '7-ayuda-equipo');
      await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await ir(p, `/pedido/${num}`);
      await hay(p, /The To.Latino team is handling it/i, 'en inglés, lo mismo');
      await p.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
      // El plazo venció de verdad sin respuesta: ahí sí.
      sql(`update help_requests set created_at = now() - interval '30 hours', respond_by = now() - interval '1 hour' where id = ${hid}`);
      await ir(p, `/pedido/${num}`);
      await hay(p, /no respondió en/i, 'vencido el plazo sin respuesta, se dice que no respondió');
      const pend = `8${String(Date.now()).slice(-9)}`;
      sql(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, pay_mode, sent_at, answer_from, respond_by, client_key, is_test)
        values ('${pend}', 'order', '${c.id}', '${rest.id}', '${Ana.id}', 'pending', 'pickup', 'none', now(), now(), now() + interval '10 minutes', gen_random_uuid(), true)`);
      await ir(p, `/pedido/${pend}`);
      await hay(p, new RegExp(`tiene hasta [^.]{0,40}[AP]M ${q} para contestar`, 'i'), `pedido pendiente: «tiene hasta … ${q} para contestar»`);
      await foto(p, '7-pedido-plazo');
      // Aceptado (lista a tal hora) y con el aviso de TARDE (ya pasó su hora): las dos con la sigla.
      for (const [que, listo, re] of [['aceptado', "now() + interval '40 minutes'", new RegExp(`[AP]M ${q}`)], ['tarde', "now() - interval '40 minutes'", new RegExp(`[AP]M ${q}`)]]) {
        const otro = `${que === 'tarde' ? 6 : 7}${String(Date.now()).slice(-9)}`;
        sql(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, sent_at, answered_at, confirmed_at, ready_at, client_key, is_test)
          values ('${otro}', 'order', '${c.id}', '${rest.id}', '${Ana.id}', 'confirmed', 'accepted', 'pickup', 'none', now() - interval '2 hours', now() - interval '2 hours', now() - interval '2 hours', ${listo}, gen_random_uuid(), true)`);
        await ir(p, `/pedido/${otro}`);
        await hay(p, re, `pedido ${que}: la hora del negocio con ${q}`);
        await foto(p, `7-pedido-${que}`);
      }
    }
    console.log('8 · Transferir boletos de un evento en Los Ángeles');
    {
      const c = CIUDADES[2], { bell } = N[c.id], tk = JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 12, off: false }]);
      const ev = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg)
        values ('', '${c.id}', '${bell.id}', 'noche', '{"es":"Noche ${MARCA}","en":"Night ${MARCA}"}', (now() at time zone '${c.tz}')::date + 10, 1200, 1380, 'tickets', 'live', now(), now(), '${Ana.id}', 60, '${Ana.id}', 0, '${tk}'::jsonb) returning id`).split('\n')[0];
      sql(`select evt_sincronizar_fechas(${ev})`);
      const fid = sql(`select id from event_dates where event_id = ${ev}`), tt = sql(`select id from ticket_types where event_id = ${ev} and cfg_key = 'gen'`);
      const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, confirmed_at, client_key, is_test, pay_status)
        values ('B-' || nextval('ticket_order_seq'), 'tickets', '${c.id}', '${bell.id}', '${Ana.id}', 'confirmed', jsonb_build_object('event_id', '${ev}', 'event_date_id', '${fid}'), 1500, 1500, 'app', now(), gen_random_uuid(), true, 'captured') returning id`).split('\n')[0];
      sql(`update ticket_stock set sold_n = sold_n + 1 where ticket_type_id = ${tt} and event_date_id = ${fid}`);
      sql(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents) values (${fid}, ${ev}, '${c.id}', ${tt}, ${op}, '${Ana.id}', 1, 'paid', 1500, 175)`);
      const orden = sql(`select number from operations where id = ${op}`), q = partes(new Date(Date.now() + 9 * 864e5), c.tz, { timeZoneName: 'short' }).timeZoneName;
      for (const v of VISTAS) {
        const p = await tab(Ana, v); await ir(p, `/eventos/orden/${orden}`);
        await p.getByRole('button', { name: /^Transferir/ }).filter({ visible: true }).first().click();
        const hoja = p.getByRole('dialog').last(); await hoja.waitFor();
        const t = (await hoja.innerText()).replace(/\s+/g, ' ');
        ok(new RegExp(`[AP]M ${q}`).test(t), `boletos ${v.k}: la hoja de transferir dice hasta cuándo, con ${q}: ${t.slice(0, 200)}`);
        await foto(p, `8-transferir-${v.k}`);
      }
    }
    console.log('9 · Avisos, correo y SMS: la sigla según la ciudad de quien recibe');
    {
      process.env.DATABASE_URL = ENT.DBURL; process.env.AUTH_SECRET = process.env.AUTH_SECRET || ENT.AUTH_SECRET;
      const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg')), { cargarApp } = require('../lib/ts-servidor.cjs');
      const cx = new Client({ connectionString: ENT.DBURL }); await cx.connect();
      const enTx = async (f) => { await cx.query('begin'); try { const r = await f(cx); await cx.query('commit'); return r; } catch (e) { await cx.query('rollback'); throw e; } };
      const base = { 'apps/web/lib/db.ts': { db: () => ({ query: cx.query.bind(cx), connect: async () => cx }), tx: enTx, enTx: (k, f) => (k ? f(k) : enTx(f)), txAuditada: (_g, f) => enTx(f) } };
      const sms = [], antes = sql(`select coalesce(notif_prefs, '{}'::jsonb) from users where id = '${Ana.id}'`);
      try {
        const AV = cargarApp('apps/web/lib/avisos.ts', { ...base, 'apps/web/lib/sms/index.ts': { enviarSms: async (x) => { sms.push(x.texto); return null; }, hayEnvioSms: () => true } });
        const CO = cargarApp('apps/web/lib/correo/index.ts', base), { partesSms } = cargarApp('apps/web/lib/zona.ts', {});
        sql(`update users set home_city_id = 'hzl', notif_prefs = '{"quiet":false}'::jsonb where id = '${Ana.id}'`);
        const lejos = N.zhl ?? N[CIUDADES[2].id], q = partes(new Date(), CIUDADES[2].tz, { timeZoneName: 'short' }).timeZoneName;
        const manda = async (negocio, nombre) => { sms.length = 0; await AV.avisar(Ana.id, 'rsv_ok', { negocio: nombre, dia: 'hoy', hora: '7:00 PM' }, { negocio }); return sql(`select body from notifications where user_id = '${Ana.id}' and tpl = 'rsv_ok' order by id desc limit 1`); };
        const deLA = await manda(lejos.bell.id, 'Casa'), s1 = sms[0] ?? '';
        ok(deLA.includes(`7:00 PM ${q}`), `aviso de un negocio de Los Ángeles a alguien de Hazleton: «${deLA}»`);
        ok(s1.includes(`7:00 PM ${q}`), `y su SMS, con ${q}: ${s1.length} letras, ${partesSms(s1)} parte(s)`);
        const local = await manda('la-terraza-night', 'Casa');
        ok(local.includes('7:00 PM') && !SIGLAS.test(local), `aviso de un negocio local, sin sigla: «${local}»`);
        const justo = s1.replace(` ${q}`, '').length, relleno = 'Casa' + 'a'.repeat(Math.ceil(justo / 67) * 67 - justo);
        const largo = await manda(lejos.bell.id, relleno), s2 = sms[0] ?? '';
        ok(largo.includes(`7:00 PM ${q}`) && !s2.includes(` ${q}`) && partesSms(s2) === Math.ceil(justo / 67), `SMS al límite: sale sin sigla y sin sumar una parte (${s2.length} letras); la campana sí la dice`);
        for (const [negocio, con] of [[lejos.bell.id, true], ['la-terraza-night', false]]) {
          await CO.encolar({ userId: Ana.id, to: 'ana.hora@example.com', tpl: 'receipt_table', subject: 'Mesa hoy 7:00 PM', html: '<p>Hoy a las 7:00 PM</p>', text: 'Hoy a las 7:00 PM', ref: ['business', negocio] });
          const m = sql(`select subject || ' / ' || text_body || ' / ' || html from email_outbox where user_id = '${Ana.id}' and to_email = 'ana.hora@example.com' order by id desc limit 1`);
          ok(con ? m.split(`7:00 PM ${q}`).length === 4 : !SIGLAS.test(m), `correo de un negocio ${con ? 'de Los Ángeles' : 'local'}: ${con ? `asunto, texto y cuerpo con ${q}` : 'sin sigla'}`);
        }
      } finally { sql(`update users set notif_prefs = '${antes}'::jsonb where id = '${Ana.id}'`); await cx.end(); }
    }
    ok(errores.length === 0, `sin errores de página ${errores.slice(0, 3).join(' · ')}`);
    console.log(`LISTO ${n} ✓ · capturas en ${FOTOS}`);
  } finally {
    // Cada paso de la recogida corre aunque otro falle: las ciudades de ejemplo nunca quedan.
    const recoger = [
      () => flag && sql(`update feature_flags set enabled = ${flag === 't'} where key = 'cliente.limpio'`),
      () => { const ev = `select id from events where title->>'es' = 'Noche ${MARCA}'`; sql(`update tickets set status = 'void', void_reason = 'prueba' where status = 'valid' and event_id in (${ev})`); sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where id in (${ev}) and status <> 'cancelled'`); },
      () => X.limpiar(),
      () => sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where city_id in (${IDS}) and status in ('pending', 'change_proposed', 'confirmed')`),
      () => quitarCiudades(),
      () => { if (sql(`select count(*) from cities where id in (${IDS})`) !== '0') throw new Error('quedaron ciudades de ejemplo'); },
    ];
    for (const paso of recoger) { try { paso(); } catch (e) { console.error('✗ al recoger:', e.message); process.exitCode = 1; } }
    await br.close();
  }
})().catch((e) => { console.error('✗', e.message || e); process.exit(1); });
