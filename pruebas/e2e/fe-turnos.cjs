// Ig-6 · Iglesias: el turno de la despensa. Una comprobación por regla del plan y sus casos límite. Comparado con Plentiful (el turno desde el teléfono, sin su
// perfil de familia) y Church Center (apuntarse en un paso). Todo lo que se crea aquí (negocio, personas, turnos) es de esta corrida; el interruptor vuelve a como estaba.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync, exec } = require('child_process'); const { cargarApp } = require('../lib/ts-servidor.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, F = 'iglesias.turnos';
const PSQL = `docker exec -i ${ENT.DB} psql -v ON_ERROR_STOP=1 -U tolatino -d tolatino -qAt`;
const sql = (q) => execSync(PSQL, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const luego = (q) => new Promise((r) => { const h = exec(PSQL, (e, out, er) => r(e ? `ERROR ${er}` : out.trim())); h.stdin.end(q); });
// La firma (0469) la pone el dueño de la base con la llave de prueba, en la misma transacción, antes de volverse tolatino_app.
// Como la app: la SESIÓN de tolatino_app (acceso_es_dueno() mira session_user: con «set role» seguiría siendo el dueño) y quién pide, en su transacción. La última línea es la respuesta.
const tx = (quien, q) => `begin; select 'quien:' || set_config('tolatino.acceso', '${quien}', true) || left(set_config('tolatino.acceso_firma', (select encode(hmac(convert_to('${quien}|' || pg_backend_pid() || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), llave, 'sha256'), 'hex') from acceso_llave where id = 1), true), 0);
  set session authorization tolatino_app; ${q}; commit;`;
const como = (quien, q) => { const L = sql(tx(quien, q)).split('\n'); return L.slice(1).join('\n'); };
const falla = (quien, q) => { try { como(quien, q); return ''; } catch (e) { return String(e.stderr); } };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel.replace('+1', '') }); await api(p, '/api/cuenta/verificar', { telefono: tel.replace('+1', ''), codigo: a.codigoPrueba }); };
const espera = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const barrer = () => execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString();
const HOY = `hoy_en_ciudad('hzl')`;
(async () => {
  const P = panelAcciones(), estaba = sql(`select enabled from feature_flags where key = '${F}'`), err = [];
  ok(estaba === 'f' || process.env.TURNOS_ENCENDIDO, 'regla 12: el interruptor está apagado de fábrica');
  const [ana, beto, caro, dueno, puerta, staff] = [await P.persona('Ana'), await P.persona('Beto'), await P.persona('Caro'), await P.persona('Dueño'), await P.persona('Puerta'), await P.persona('Equipo')];
  sql(`update users set phone_verified_at = now() where id in ('${[ana, beto, caro, dueno, puerta, staff].join("','")}')`);
  const { id: N, miembro: mDueno } = await P.negocio('NEG-FE', dueno, 'Despensa de prueba Ig-6'), mPuerta = await P.equipoCon(N, puerta, ['msg'], 'Puerta'), mStaff = await P.equipoCon(N, staff, ['all'], 'Equipo');
  const tel = (u) => sql(`select phone from users where id = '${u}'`);
  sql(`insert into staff_members (user_id, role) select '${staff}', key from staff_roles order by key limit 1`);
  sql(`insert into fe_settings (business_id, city_id, kind_override, help, answers) values ('${N}', 'hzl', 'ayuda', '{despensa}', '{"freq":"mes"}')`);
  // Ayuda todos los días, a toda hora: así hay un cupo hoy a cualquier hora en que corra la prueba. Un lugar por turno.
  sql(`insert into aid_times (business_id, city_id, what, dow, start_min, end_min) select '${N}', 'hzl', 'despensa', d, 0, 1440 from generate_series(0, 6) d;
       insert into aid_slots (aid_time_id, business_id, city_id, slot_min, per_hour) select id, business_id, city_id, 60, 1 from aid_times where business_id = '${N}'`);
  const aparta = (u, dia, hora, apodo = 'Lupita', n = 3) => como(`usuario:${u}`, `select aid_turno_apartar('${u}', '${N}', ${HOY} + ${dia}, ${hora}, '${apodo}', ${n})`);
  const turno = (u, c = 'id') => sql(`select ${c} from aid_turns where user_id = '${u}' order by created_at desc limit 1`);
  const lista = (u, que = 'lista') => como(`usuario:${u}`, `select apodo || '|' || cuantos || '|' || estado from aid_turnos_hoy('${N}', '${u}', '${que}')`);
  const mete = (u, dia, hora, est = 'vivo', apodo = 'Vieja') => sql(`insert into aid_turns (business_id, city_id, on_date, at_min, user_id, nick, people, status, purge_at) values ('${N}', 'hzl', ${HOY} + (${dia}), ${hora}, ${u ? `'${u}'` : 'null'}, '${apodo}', 2, '${est}', ${HOY} + (${dia}) + 7) returning id`);
  const b = await chromium.launch();
  try {
    console.log('12 · Apagado: ni botón, ni página, ni turno');
    ok(aparta(ana, 1, 600) === 'apagado', 'apagado: la base no aparta');
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', (e) => err.push(e.message));
    ok((await p.goto(`${B}/n/${N}/turno`)).status() === 404, 'apagado: la página de apartar no existe');
    sql(`update feature_flags set enabled = true where key = '${F}'`);

    console.log('1 · Uno a la vez, con teléfono verificado, y el último cupo');
    sql(`update users set phone_verified_at = null where id = '${ana}'`); ok(aparta(ana, 1, 600) === 'telefono', 'sin teléfono verificado no aparta'); sql(`update users set phone_verified_at = now() where id = '${ana}'`);
    const [r1, r2] = await Promise.all([[ana, 'Ana'], [beto, 'Beto']].map(([u, k]) => luego(tx(`usuario:${u}`, `select aid_turno_apartar('${u}', '${N}', ${HOY} + 1, 600, '${k}', 2); select pg_sleep(1)`))));
    const dos = [r1, r2].map((x) => (/\bok\b/.test(x) ? 'ok' : /\blleno\b/.test(x) ? 'lleno' : x)).sort().join(); ok(dos === 'lleno,ok', `el último cupo, dos a la vez: uno entra y el otro ve «lleno» (${dos})`);
    const t2 = await Promise.all([660, 720].map((h) => luego(tx(`usuario:${caro}`, `select aid_turno_apartar('${caro}', '${N}', ${HOY} + 1, ${h}, 'Caro', 1); select pg_sleep(1)`))));
    ok(t2.filter((x) => /\bok\b/.test(x)).length === 1 && t2.some((x) => /\botro\b/.test(x)) && !t2.some((x) => /ERROR|aid_turns_uno/.test(x)), 'dos turnos desde dos teléfonos: uno, y el choque no enseña su detalle (regla 10)');
    sql(`delete from aid_turns where business_id = '${N}'`);

    console.log('2 · De hoy a 7 días y nunca una hora empezada');
    ok(aparta(ana, 8, 600) === 'fecha' && aparta(ana, -1, 600) === 'fecha', 'ni a 8 días ni ayer');
    ok(aparta(ana, 0, 0) === 'empezo', 'una hora que ya empezó, no');
    ok(aparta(ana, 1, 601) === 'cerrado', 'una hora que no es de sus turnos, no');
    ok(aparta(ana, 1, 600, '5705550100') === 'apodo' && aparta(ana, 1, 600, 'Ana', 13) === 'personas', 'un teléfono no es un apodo; hasta 12 personas');
    ok(aparta(ana, 7, 600) === 'ok', 'a 7 días, sí'); como(`usuario:${ana}`, `select aid_turno_cancelar('${ana}', '${turno(ana)}')`);
    ok(turno(ana, 'status') === 'cancelado', 'la persona cancela el suyo'); ok(como(`usuario:${beto}`, `select aid_turno_cancelar('${beto}', '${turno(ana)}')`) === 'f', 'y nadie el de otra');

    console.log('3 · A los 20 minutos el cupo queda libre, sin marca');
    mete(ana, -1, 600); ok(aparta(ana, 1, 600) === 'ok', 'un turno pasado sin marcar no bloquea'); sql(`delete from aid_turns where business_id = '${N}'`);
    const tarde = (creado, est = 'vivo') => sql(`begin; insert into aid_turns (business_id, city_id, on_date, at_min, nick, people, status, created_at, purge_at) select '${N}', 'hzl', x::date, extract(hour from x) * 60 + extract(minute from x), 'Tarde', 1, '${est}', now() - interval '${creado}', x::date + 7 from (select now() at time zone 'America/New_York' - interval '21 minutes' as x) z;
      select aid_tomados('${N}', 'hzl', on_date, at_min) from aid_turns where business_id = '${N}'; rollback;`);
    ok(tarde('2 hours') === '0', 'a los 21 minutos cuenta como libre sin que corra el barrido');
    ok(tarde('5 minutes') === '1' && tarde('5 minutes', 'vencido') === '1', 'a quien apuntaron en la puerta con la hora empezada sí ocupa su lugar, también después del barrido');

    sql(`delete from aid_turns where business_id = '${N}'`); const pasado = mete(ana, -1, 600);
    ok(como(`usuario:${ana}`, `select aid_turno_cancelar('${ana}', '${pasado}')`) === 'f' && turno(ana, 'status') === 'vivo', 'un turno que ya pasó no se cancela');
    como('sistema:turnos', `select aid_turnos_barrer()`); ok(sql(`select n is null from aid_turn_counts where business_id = '${N}' and on_date = ${HOY} - 1`) === 't', 'y cuenta en su día');
    sql(`delete from aid_turns where business_id = '${N}'; delete from aid_turn_counts where business_id = '${N}'`);

    console.log('En la puerta · un cupo se apunta hasta que termina, no hasta el siguiente');
    const m0 = Number(sql(`select extract(hour from x) * 60 + extract(minute from x) from (select now() at time zone 'America/New_York' as x) z`)), a0 = Math.floor(m0 / 15) * 15 - 30;
    if (a0 < 0 || m0 >= 1420) throw new Error('esta comprobación necesita dos ventanas en el mismo día: no se corre de 11:40 PM a 12:30 AM (hora de Pensilvania)');
    const { id: N2 } = await P.negocio('NEG-FE', dueno, 'Dos ventanas Ig-6');
    sql(`insert into fe_settings (business_id, city_id, kind_override, help) values ('${N2}', 'hzl', 'ayuda', '{despensa}');
      insert into aid_times (business_id, city_id, what, dow, start_min, end_min) select '${N2}', 'hzl', 'despensa', extract(dow from ${HOY}), v.a, v.z from (values (${a0}, ${a0 + 15}), (1425, 1440)) v (a, z);
      insert into aid_slots (aid_time_id, business_id, city_id, slot_min, per_hour) select id, business_id, city_id, 15, 4 from aid_times where business_id = '${N2}'`);
    ok(sql(`select string_agg(hora::text, ',') from aid_cupos('${N2}', ${HOY}, true)`) === '1425', 'entre las dos ventanas, la primera ya no admite a nadie');
    ok(sql(`select count(*) from aid_cupos('${N}', ${HOY}, true) where hora = ${Math.floor(m0 / 60) * 60}`) === '1', 'y la hora en curso sí');
    sql(`update aid_slots set active = false where business_id = '${N2}'; update businesses set status = 'closed' where id = '${N2}'`);

    console.log('Quién lee · la lista, solo hoy y solo con el permiso');
    const hoyId = mete(ana, 0, 0, 'vivo', 'Anita'); mete(null, 0, 60, 'vivo', 'Don Beto'); mete(beto, -1, 600, 'vencido', 'Ayer'); mete(caro, 1, 600, 'vivo', 'Futuro');
    ok(/sin permiso/.test(falla(`usuario:${dueno}`, `select * from aid_turnos_hoy('${N}', '${dueno}')`)), 'apagado de fábrica, también para el dueño');
    ok(como(`usuario:${dueno}`, `select aid_lista_permiso('${N}', '${dueno}', '${mPuerta}', true)`) === 't', 'el dueño lo prende a quien está en la puerta');
    ok(/lo decide el dueño|sin permiso/.test(falla(`usuario:${puerta}`, `select aid_lista_permiso('${N}', '${puerta}', '${mDueno}', true)`)), 'nadie más lo da');
    const L = lista(puerta); ok(L === 'Anita|2|apartado\nDon Beto|2|apartado', `ve hoy, no ayer ni mañana, y sin marca en quien no llegó («${L.replace('\n', ' · ')}»)`);
    ok(sql(`select count(*) from aid_turn_opens where business_id = '${N}' and user_id = '${puerta}'`) === '1', 'queda anotado quién abrió la lista');
    ok(/solo de inserción/.test((() => { try { sql(`delete from aid_turn_opens where business_id = '${N}'`); return ''; } catch (e) { return String(e.stderr); } })()), 'y esa anotación no se borra');
    for (const q of [`negocio:${N}`, `equipo:${staff}`, `usuario:${beto}`, '']) ok(como(q, `select count(*) from aid_turns where user_id = '${ana}'`) === '0', `la tabla sale vacía para «${q.split(':')[0] || 'nadie'}»`);
    ok(como(`usuario:${ana}`, `select count(*) from aid_turns`) === '1', 'su dueña ve el suyo');
    ok(/lo pide el propio miembro/.test(falla(`usuario:${beto}`, `select * from aid_turnos_hoy('${N}', '${puerta}')`)) && /lo pide el propio miembro/.test(falla(`equipo:${staff}`, `select * from aid_turnos_hoy('${N}', '${puerta}')`)), 'nadie pide en nombre de otro');
    sql(`update business_members set aid_list = true where id = '${mStaff}'`); ok(/no entra aquí/.test(falla(`usuario:${staff}`, `select * from aid_turnos_hoy('${N}', '${staff}')`)), 'quien es del equipo de To\'Latino no entra ni con permiso');
    ok(como(`usuario:${puerta}`, `select aid_turno_llego('${N}', '${puerta}', '${turno(caro)}')`) === 'no', 'mañana no se marca hoy');
    ok(como(`usuario:${puerta}`, `select aid_turno_llego('${N}', '${puerta}', '${hoyId}')`) === 'ok', '«Llegó» vale ese día aunque pasara su hora (regla 3)');
    sql(`update business_members set panel_off_at = now(), panel_off_by = '${dueno}', panel_off_reason = 'Prueba' where id = '${mPuerta}'`); ok(/sin permiso/.test(falla(`usuario:${puerta}`, `select * from aid_turnos_hoy('${N}', '${puerta}')`)), 'permiso retirado: al recargar ya no ve nada');
    sql(`update business_members set panel_off_at = null, panel_off_by = null, panel_off_reason = null where id = '${mPuerta}'`); ok(sql(`select aid_list from business_members where id = '${mPuerta}'`) === 'f', 'y si vuelve, se lo dan otra vez');

    console.log('Hoy es el de la ciudad');
    ok(sql(`select fecha_en_ciudad('hzl', '2027-01-15 00:30+00')`) === '2027-01-14', 'a las 7:30 PM en Pensilvania todavía es hoy');
    ok(sql(`select (aid_inicio('hzl', '2027-03-13', 600) at time zone 'UTC')::time || ' ' || (aid_inicio('hzl', '2027-03-14', 600) at time zone 'UTC')::time`) === '15:00:00 14:00:00', 'el cambio de hora no mueve las 10 AM');

    console.log('5 · Desde cuándo puede volver: solo para ella');
    ok(sql(`select again_on - ${HOY} between 28 and 30 from aid_turn_again where user_id = '${ana}' and business_id = '${N}'`) === 't', 'cada mes: la fecha queda para la persona');
    ok(aparta(ana, 2, 600) === 'ok', 'y no le impide apartar antes'); for (const q of [`negocio:${N}`, `equipo:${staff}`]) ok(como(q, `select count(*) from aid_turn_again`) === '0', `no la ve ${q.split(':')[0]}`);

    console.log('4 · Cerrar un día con turnos dados');
    sql(`delete from aid_turns where business_id = '${N}'`); aparta(ana, 2, 600); mete(null, 2, 660, 'vivo', 'Sin cuenta');
    ok(como(`usuario:${dueno}`, `select con_cuenta || '|' || sin_cuenta from aid_dia_poner('${N}', '${dueno}', ${HOY} + 2, 'cerrado')`) === '1|1', 'cancela y dice a cuántos sin cuenta no se les puede avisar');
    ok(turno(ana, 'status') === 'cerrado' && aparta(beto, 2, 720) === 'cerrado', 'ese día ya no se aparta');
    ok(aparta(beto, 3, 600) === 'ventaja' && aparta(beto, 4, 600) === 'ok', 'el próximo día eligen primero quienes perdieron su turno; el siguiente, cualquiera');
    ok(aparta(ana, 3, 600) === 'ok', 'quien perdió su turno, sí');
    barrer(); ok(await espera(() => sql(`select count(*) from notifications where user_id = '${ana}' and tpl = 'turno_cambio'`) === '1'), 'y le llega «Tu turno cambió»');
    ok(sql(`select title || '|' || coalesce(href, '') || '|' || coalesce(ref_kind, '') || '|' || sms_status from notifications where user_id = '${ana}' and tpl = 'turno_cambio'`) === 'Tu turno cambió|/cuenta/turnos||no', 'neutro: sin el lugar, sin referencia, sin SMS');
    barrer(); ok(sql(`select count(*) from notifications where user_id = '${ana}' and tpl = 'turno_cambio'`) === '1', 'una sola vez');
    sql(`delete from aid_turns where user_id = '${beto}'`); mete(beto, 0, 1439); sql(`update fe_settings set out_today_on = ${HOY} where business_id = '${N}'`); como('sistema:turnos', `select aid_turnos_barrer()`);
    ok(['cerrado', 'vivo'].includes(turno(beto, 'status')) && (turno(beto, 'status') === 'cerrado' || sql(`select now() >= aid_inicio('hzl', ${HOY}, 1439)`) === 't'), '«Se acabó por hoy» de su página suelta lo que falta de hoy');
    sql(`update fe_settings set out_today_on = null where business_id = '${N}'`);
    ok(/ese día no se puede cambiar/.test(falla(`usuario:${dueno}`, `select * from aid_dia_poner('${N}', '${dueno}', ${HOY} + 8, 'cerrado')`)) && /sin permiso/.test(falla(`usuario:${puerta}`, `select * from aid_dia_poner('${N}', '${puerta}', ${HOY}, 'acabo')`)), 'solo de hoy a 7 días, y solo quien lleva «Lo que vendes»');

    console.log('8 · Se borra a los 7 días, con sus avisos y su cola');
    sql(`delete from aid_turns where business_id = '${N}'; delete from aid_turn_counts where business_id = '${N}'`);
    mete(ana, -7, 600, 'llego'); for (let i = 0; i < 4; i++) mete(null, -6, 600, 'vencido'); for (let i = 0; i < 5; i++) mete(null, -5, 600, 'vencido');
    sql(`update notifications set created_at = now() - interval '8 days' where user_id = '${ana}' and tpl = 'turno_cambio';
      insert into push_tokens (user_id, app, platform, provider, token_enc, token_hash, is_test) values ('${ana}', 'cliente', 'ios', 'sim', decode(repeat('00', 40), 'hex'), encode(sha256('${N}'::bytea), 'hex'), true);
      insert into push_outbox (notification_id, token_id, expires_at, status) select n.id, t.id, now() + interval '1 hour', 'hecho' from notifications n join push_tokens t on t.user_id = n.user_id and t.is_test where n.user_id = '${ana}' and n.tpl = 'turno_cambio';
      insert into push_deliveries (outbox_id, notification_id, token_id, tpl, app, platform, provider, result) select o.id, o.notification_id, o.token_id, 'turno_cambio', 'cliente', 'ios', 'sim', 'pruebas' from push_outbox o join push_tokens t on t.id = o.token_id where t.user_id = '${ana}'`);
    como('sistema:turnos', `select aid_turnos_barrer()`);
    ok(sql(`select count(*) from aid_turns where user_id = '${ana}'`) === '0' && sql(`select count(*) from aid_turns where business_id = '${N}'`) === '9', 'el de hace 7 días se fue; los de 6 y 5 siguen');
    ok(sql(`select count(*) from notifications where user_id = '${ana}' and tpl like 'turno\\_%'`) === '0', 'su aviso y su cola también');
    ok(sql(`select count(*) from push_deliveries d join push_tokens t on t.id = d.token_id where t.user_id = '${ana}'`) === '0', 'y su entrega; las demás entregas siguen siendo solo de inserción');
    ok(sql(`select string_agg(coalesce(n::text, 'menos'), ',' order by on_date) from aid_turn_counts where business_id = '${N}' and on_date < ${HOY} - 1`) === 'menos,menos,5', 'el conteo: de 1 a 4 sin número; 5 es 5');
    ok(sql(`select n from aid_turn_counts where business_id = '${N}' and on_date = ${HOY} - 1`) !== 'menos', 'cero es cero');
    console.log('8 · Borrar la cuenta: en esa misma transacción, y arrepentirse no los devuelve');
    for (const [u, q, vuelve] of [[ana, `delete_at = now() + interval '30 days'`, `delete_at = null`], [beto, `status = 'deleted_pending', delete_at = now() + interval '30 days'`, `status = 'active', delete_at = null`]]) {
      mete(u, 3, 600); sql(`insert into aid_turn_again (user_id, business_id, city_id, again_on) values ('${u}', '${N}', 'hzl', ${HOY} + 7) on conflict (user_id, business_id) do update set again_on = excluded.again_on; insert into notifications (user_id, tpl, title, body) values ('${u}', 'turno_hora', 'x', 'x')`);
      ok(sql(`begin; update users set ${q} where id = '${u}'; select (select count(*) from aid_turns where user_id = '${u}') + (select count(*) from aid_turn_again where user_id = '${u}') + (select count(*) from notifications where user_id = '${u}' and tpl = 'turno_hora'); commit;`) === '0', `${u === ana ? 'lo pide la persona' : 'lo pide el equipo'}: turnos, fecha y avisos salen ahí mismo`);
      if (u === ana) ok(aparta(ana, 3, 600) === 'cuenta', 'borrándose no aparta');
      sql(`update users set ${vuelve} where id = '${u}'`); ok(sql(`select count(*) from aid_turns where user_id = '${u}'`) === '0', 'arrepentirse no los devuelve');
    }
    console.log('9 · Lo que trae una copia, al primer barrido');
    mete(caro, -20, 600, 'llego', 'Copia'); ok(Number(sql(`select aid_turnos_barrer()`)) >= 1 && sql(`select count(*) from aid_turns where user_id = '${caro}' and on_date < ${HOY} - 7`) === '0', 'un turno vencido que vuelve con una copia se borra al primer barrido');

    console.log('Aviso de dos horas antes');
    const en = (u, min) => sql(`insert into aid_turns (business_id, city_id, on_date, at_min, user_id, nick, people, purge_at, created_at) select '${N}', 'hzl', x::date, extract(hour from x) * 60 + extract(minute from x), '${u}', 'Aviso', 1, x::date + 7, now() - interval '1 day' from (select now() at time zone 'America/New_York' + interval '${min} minutes' as x) z returning at_min`);
    sql(`delete from aid_turns where user_id in ('${ana}', '${beto}'); select aid_avisos_fuera('${ana}', null); select aid_avisos_fuera('${beto}', null)`);
    const hm = Number(en(ana, 90)); en(beto, 180); barrer();
    const esperado = `Tu turno es ${Math.floor(hm / 60) % 12 === 1 ? 'a la' : 'a las'} ${Math.floor(hm / 60) % 12 || 12}`;
    ok(await espera(() => sql(`select count(*) from notifications where user_id = '${ana}' and tpl = 'turno_hora'`) === '1'), 'a hora y media, sale');
    const av = sql(`select title || '|' || coalesce(href, '') || '|' || coalesce(ref_kind, '') || '|' || sms_status from notifications where user_id = '${ana}' and tpl = 'turno_hora'`);
    ok(av.startsWith(esperado) && av.endsWith('|/cuenta/turnos||no'), `dice solo la hora, sin el lugar ni SMS («${av}»)`);
    barrer(); ok(sql(`select count(*) from notifications where user_id = '${ana}' and tpl = 'turno_hora'`) === '1' && sql(`select count(*) from notifications where user_id = '${beto}' and tpl = 'turno_hora'`) === '0', 'una sola vez, y a tres horas todavía no');

    console.log('Las cifras del Super Admin no cuentan estos avisos');
    const AN = P.accion('lib/admin-notif'), cifras = async () => { const x = await AN.datosNotif({ cities: [] }, 'push', null); return { hoy: x.kpi.hoy, dia: x.push.dia, tpl: x.push.plantillas.map((y) => y.tpl), n7: x.plantillas.filter((y) => /^turno_/.test(y.key)).map((y) => y.n7) }; };
    const c1 = await cifras(); sql(`insert into notifications (user_id, tpl, title, body, push_status, opened_via) select '${ana}', 'turno_hora', 'x', 'x', 'enviado', 'push' from generate_series(1, 7)`); const c2 = await cifras();
    ok(c1.hoy === c2.hoy && JSON.stringify(c1.dia) === JSON.stringify(c2.dia), 'siete avisos de turno no mueven ningún total');
    ok(!c2.tpl.some((x) => /^turno_/.test(x)) && c2.n7.length === 2 && c2.n7.every((x) => x === null), 'ni salen por plantilla');
    sql(`select aid_avisos_fuera('${ana}', null); delete from aid_turns where user_id in ('${ana}', '${beto}')`);

    console.log('10 · Auditoría y registros');
    { const dicho = [], ce = console.error; console.error = (...a) => dicho.push(a.join(' '));
      try { const AV = cargarApp('apps/web/lib/avisos.ts', { 'apps/web/lib/db.ts': { db: () => ({ query: async () => { throw new Error(`Key (user_id)=(${ana})`); } }), tx: async () => { throw new Error('sin base'); } } }); ok((await AV.avisar(ana, 'turno_hora', { hora: 'x' })) === false, 'un aviso de turno que falla'); } finally { console.error = ce; }
      ok(dicho.length > 0 && dicho.some((x) => x.includes('turno_hora')) && !dicho.some((x) => x.includes(ana)), 'deja su rastro sin decir de quién era'); }
    const D = P.accion('app/panel/[id]/turnos/acciones'), X = P.accion('app/(app)/n/[id]/turno/acciones');
    await P.sesion(dueno); ok((await D.turnosPermiso(N, mDueno, true)).ok && (await D.turnosLista(N, 'lista')).ok, 'el panel, por sus acciones de verdad');
    const cupo = sql(`select hora from aid_cupos('${N}', ${HOY}, true) where quedan > 0 order by hora limit 1`);
    ok((await D.turnosApuntar(N, { min: Number(cupo), apodo: 'Doña Mari', cuantos: 4 })).ok, 'apunta a alguien sin cuenta');
    ok(!(await D.turnosApuntar(N, { min: Number(cupo), apodo: 'Otro', cuantos: 1 })).ok, 'y no pasa del cupo');
    ok(sql(`select count(*) from audit_entries where target_id = '${N}' and action like 'turnos.%'`) >= '3' && sql(`select count(*) from audit_entries where target_id = '${N}' and action like 'turnos.%' and after::text ~* 'mari|${turno(caro) || 'zzz'}'`) === '0', 'lo del personal se audita, sin el apodo ni el turno');
    const antes = sql(`select count(*) from audit_entries where actor_id::text = '${caro}'`); await P.sesion(caro); sql(`delete from aid_turns where user_id = '${caro}'`);
    ok((await X.turnoApartar({ negocio: N, ymd: sql(`select ${HOY} + 5`), min: 600, apodo: 'Caro', cuantos: 2 })).ok && sql(`select count(*) from audit_entries where actor_id::text = '${caro}'`) === antes, 'lo que hace la persona no se audita');
    P.otroOrigen(true); ok(!(await X.turnoApartar({ negocio: N, ymd: '2027-01-01', min: 600, apodo: 'Caro', cuantos: 2 })).ok, 'desde otro sitio, no'); P.otroOrigen(false);

    console.log('11 · Fusionar con dos turnos vivos');
    sql(`delete from aid_turns where user_id in ('${ana}', '${beto}')`); mete(ana, 4, 600, 'vivo', 'Lejos'); mete(beto, 1, 600, 'vivo', 'Cerca');
    como('sistema:fusion', `select aid_turnos_fusionar('${ana}', '${beto}')`);
    ok(sql(`select string_agg(nick || ':' || status, ',' order by nick) from aid_turns where user_id = '${beto}'`) === 'Cerca:vivo,Lejos:cancelado' && turno(ana) === '', 'queda el más próximo y el otro se cancela');
    ok(/42501|sistema/.test(falla(`usuario:${beto}`, `select aid_turnos_fusionar('${ana}', '${beto}')`)), 'solo la fusión la llama');

    console.log('«Ver como», la exportación del equipo y el Super Admin');
    const E = P.accion('lib/datos/exportar'), q = [{ nombre: 'avisos', tabla: 'notifications', args: [beto], fuera: new Set(), sql: `select * from "notifications" where "user_id" = $1::uuid order by id` }, { nombre: 'turnos', tabla: 'aid_turns', args: [beto], fuera: new Set(), sql: `select * from "aid_turns" where "user_id" = $1::uuid order by id` }];
    sql(`insert into notifications (user_id, tpl, title, body) values ('${beto}', 'turno_hora', 'x', 'x')`);
    const Q = E.paraElEquipo(q); ok(Q.length === 1 && (await P.db.query(Q[0].sql, Q[0].args)).rows.every((x) => !/^turno_/.test(x.tpl)), 'el archivo del equipo no trae turnos ni sus avisos');
    ok((await E.datosDeCuenta(beto)).some((x) => x.tabla === 'aid_turns'), 'el que pide la propia persona sí los trae');

    console.log('Pantallas');
    sql(`delete from aid_turns where user_id in ('${ana}', '${beto}', '${caro}')`); await entrar(p, tel(ana)); await p.goto(`${B}/n/${N}/turno`);
    ok(await p.getByText('No pongas tu nombre completo', { exact: false }).isVisible(), 'regla 6: el campo lo dice'); ok(await p.getByText(/No es obligatorio/).first().isVisible(), 'no es obligatorio');
    await p.screenshot({ path: OUT + 'fe-turnos-apartar-m.png', fullPage: true });
    // El último día («8 ene»): a las 11 PM el primero que sale es mañana, y mañana eligen antes quienes perdieron su turno.
    await p.getByRole('button', { name: /^\d{1,2} [a-zé]{3}$/i }).last().click();
    await p.getByRole('button', { name: 'Elegir', exact: true }).last().click(); await p.getByPlaceholder('Por ejemplo, Lupita').fill('Lupita 570'); await p.getByRole('button', { name: 'Apartar turno', exact: true }).click();
    await p.waitForURL(/\/cuenta\/turnos/); ok(turno(ana, 'nick').trim() === 'Lupita', 'aparta con su apodo (los números no entran) y llega a «Mis turnos»');
    await p.getByText('APARTADO').first().waitFor(); await p.screenshot({ path: OUT + 'fe-turnos-mis-m.png', fullPage: true });
    const d = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); d.on('pageerror', (e) => err.push(e.message));
    await entrar(d, tel(dueno)); await d.goto(`${B}/panel/${N}/turnos`); ok(!(await d.content()).includes('Doña Mari'), 'la lista no viene con la página: se pide');
    await d.getByRole('button', { name: 'Abrir la lista de hoy' }).click(); await d.getByText(/Doña Mari/).first().waitFor(); await d.screenshot({ path: OUT + 'fe-turnos-panel-d.png', fullPage: true });
    await d.evaluate(() => { window.print = () => undefined; }); await d.getByRole('button', { name: 'Imprimir la de hoy' }).click(); await d.locator('[data-hoja="turnos"]').waitFor({ state: 'attached' }); await d.emulateMedia({ media: 'print' });
    ok(await d.getByText('Destrúyela al terminar.').isVisible() && !(await d.getByRole('button', { name: 'Imprimir la de hoy' }).isVisible()), 'regla 7: la hoja es solo la de hoy, con su aviso'); await d.screenshot({ path: OUT + 'fe-turnos-hoja-d.png' });
    ok(sql(`select count(*) from aid_turn_opens where business_id = '${N}' and what = 'imprimir'`) === '1', 'imprimir queda anotado');
    await entrar(d, '+15705550199'); ok((await d.goto(`${B}/panel/${N}/turnos`)).status() === 404, 'el equipo no abre esta pantalla');
    await d.emulateMedia({ media: 'screen' }); await d.goto(`${B}/admin/negocios/${N}?tab=vende`); ok(await d.getByText(/menos de 5/).first().isVisible() && !/Doña Mari|Lupita/.test(await d.content()), 'el Super Admin ve cuántos, nunca quién');
    await d.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await d.reload(); ok(await d.getByText(/fewer than 5/).first().isVisible() && !(await d.getByText(/menos de 5/).count()), 'y en inglés, «fewer than 5»');
    await d.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]);

    console.log('«Ver como» y «Exportar sus datos», abiertos de verdad');
    sql(`delete from aid_turns where user_id = '${ana}'`); mete(ana, 6, 600, 'vivo', 'Secretito'); sql(`insert into aid_turn_again (user_id, business_id, city_id, again_on) values ('${ana}', '${N}', 'hzl', ${HOY} + 7) on conflict (user_id, business_id) do update set again_on = excluded.again_on;
      insert into notifications (user_id, tpl, title, body) values ('${ana}', 'turno_hora', 'AVISO-DE-TURNO', 'x'); insert into notifications (user_id, tpl, title, body) select '${ana}', key, 'AVISO-NORMAL', 'x' from notif_templates where key not like 'turno%' order by key limit 1`);
    const NADA = /Secretito|AVISO-DE-TURNO|turnos_de_ayuda|turnos de ayuda|ayuda_puedes_volver|ayuda puedes volver|aid_turn|turno_hora/i, pulsa = (x) => d.getByText(x, { exact: true }).last().click();
    await d.goto(`${B}/admin/usuarios/${ana}?tab=privacidad`); await pulsa('Ver como (solo lectura)'); await d.locator('textarea').last().fill('Prueba de Ig-6'); await pulsa('Ver');
    await d.getByText(/^AVISOS · \d+$/).first().waitFor({ timeout: 20000 }); ok(!NADA.test(await d.innerText('body')), '«Ver como»: ni la parte de turnos ni sus avisos');
    await d.screenshot({ path: OUT + 'fe-turnos-vercomo-d.png', fullPage: true });
    await d.goto(`${B}/admin/usuarios/${ana}?tab=privacidad`); await pulsa('Exportar sus datos');
    // S-73 · Hace falta su caso abierto, y el archivo le llega a la persona: el equipo no lo baja.
    const TK = sql(`insert into support_cases (number, user_id, city_id, topic, status, sla_due_at, is_test) values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, '${ana}', 'hzl', 'cuenta', 'new', now() + interval '1 day', true) returning number`).split('\n')[0];
    await d.getByLabel(/CASO DE SOPORTE/).fill(TK); await d.locator('textarea').last().fill('Prueba de Ig-6'); await pulsa('Pedir su archivo'); await d.getByText(/Le avisamos a la persona cuando esté listo/).first().waitFor();
    for (let i = 0; i < 8 && sql(`select status from data_exports where user_id = '${ana}'`) !== 'listo'; i++) execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`);
    await entrar(p, tel(ana)); await p.goto(`${B}/cuenta/ajustes/privacidad/datos`); await p.getByText('Tu archivo está listo').first().waitFor();
    const baja = p.waitForEvent('download', { timeout: 60000 }); await p.getByText('Bajar', { exact: true }).last().click(); const zip = await (await baja).path();
    const dentro = execSync(`python3 -c "import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); [print(n, z.read(n).decode('utf-8','replace')) for n in z.namelist()]" "${zip}"`, { maxBuffer: 64 << 20 }).toString();
    ok(dentro.includes('AVISO-NORMAL') && dentro.includes('turnos_de_ayuda'), 'lo recibe la persona, entero: sus avisos y también sus turnos, que son suyos');
    const EX = sql(`select id from data_exports where user_id = '${ana}' order by requested_at desc limit 1`); await d.goto(`${B}/admin/usuarios/${ana}?tab=privacidad`); await d.getByText('Exportar sus datos', { exact: true }).last().waitFor();
    ok((await d.evaluate(async (id) => (await fetch(`/api/datos/archivo/${id}`, { method: 'POST' })).status, EX)) === 404 && !NADA.test(await d.innerText('body')), 'el equipo que lo pidió no lo puede bajar, y su pantalla no dice nada de turnos');
    ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally {
    await P.cerrarSesiones().catch(() => undefined); await P.db.end().catch(() => undefined); await b.close();
    sql(`update feature_flags set enabled = ${estaba === 't'} where key = '${F}'; delete from aid_turns where business_id = '${N}'; delete from aid_turn_again where business_id = '${N}'; update aid_slots set active = false where business_id = '${N}';
      update staff_members set status = 'removed' where user_id = '${staff}'; update businesses set status = 'closed' where id = '${N}';
      delete from fe_settings f using businesses b where b.id = f.business_id and b.status = 'closed' and b.id like 'pn9b-%' and b.name like '% Ig-6'`); // fe4ia cuenta los lugares: los de esta prueba no quedan
  }
  console.log('OK fe-turnos');
})().catch((e) => { console.error(e); process.exit(1); });
