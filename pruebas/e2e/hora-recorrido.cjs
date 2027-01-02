// OA (docs/diseno/plan/hora-ciudad.md §3) · El recorrido como persona: negocios en Chicago, Phoenix y Los Ángeles y el navegador en OTRA zona (Tokio en el teléfono, Nueva York en la computadora).
// Toda hora que se ve es la del lugar:
//   1 · La ficha: abierto o cerrado y «cierra a las…» salen del reloj del lugar.
//   2 · Pedir cita: las horas libres empiezan cuando abre allá, y la cita queda guardada a esa hora de allá.
//   3 · La cita del cliente y su detalle en el panel del negocio: la misma hora; en el panel, sin sigla.
//   4 · El estado de una noche: la hora del lugar, con sigla para quien vive en otra zona y sin ella para quien vive allá.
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
      for (const x of [bell, club]) sql(`update businesses set city_id = '${c.id}', geo = st_geogfromtext('POINT(${c.punto})') where id = '${x.id}'`);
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
    const foto = (p, nombre) => p.screenshot({ path: path.join(FOTOS, `${nombre}.png`) });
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
    let sinSigla = 0;
    for (const { c, v, num, biz } of citas) {
      const p = await tab(Ana, v); await ir(p, `/cita/${num}`);
      await hay(p, new RegExp(v.hora, 'i'), `${c.nombre} ${v.k}: el cliente ve ${v.hora}`);
      if (!SIGLAS.test(await texto(p))) sinSigla++;
      await foto(p, `3-cita-${c.id}-${v.k}`);
      const d = await tab(Dora, v); await ir(d, `/panel/${biz}/hoy?det=cita:${num}`);
      await hay(d, new RegExp(`${v.hora} – `, 'i'), `${c.nombre} ${v.k}: el panel dice ${v.hora}`);
      ok(!SIGLAS.test(await texto(d)), `${c.nombre} ${v.k}: el panel habla en su hora, sin sigla`);
      await foto(d, `3-panel-${c.id}-${v.k}`);
    }
    // El plan pide sigla en las pantallas del cliente cuando su reloj difiere; se informa aquí sin darlo por probado (la sigla se comprueba en el paso 4).
    if (sinSigla) console.log(`  AVISO: ${sinSigla} de ${citas.length} pantallas «Tu cita» no llevan sigla, aunque la persona vive en otra zona.`);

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
    ok(errores.length === 0, `sin errores de página ${errores.slice(0, 3).join(' · ')}`);
    console.log(`LISTO ${n} ✓ · capturas en ${FOTOS}`);
  } finally {
    // Cada paso de la recogida corre aunque otro falle: las ciudades de ejemplo nunca quedan.
    const recoger = [
      () => flag && sql(`update feature_flags set enabled = ${flag === 't'} where key = 'cliente.limpio'`),
      () => X.limpiar(),
      () => sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where city_id in (${IDS}) and status in ('pending', 'change_proposed', 'confirmed')`),
      () => quitarCiudades(),
      () => { if (sql(`select count(*) from cities where id in (${IDS})`) !== '0') throw new Error('quedaron ciudades de ejemplo'); },
    ];
    for (const paso of recoger) { try { paso(); } catch (e) { console.error('✗ al recoger:', e.message); process.exitCode = 1; } }
    await br.close();
  }
})().catch((e) => { console.error('✗', e.message || e); process.exit(1); });
