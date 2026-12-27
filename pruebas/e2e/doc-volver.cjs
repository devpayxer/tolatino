// DO-3 · Cuándo volver, en Doctores (lib/salud-proxima.ts, migración 1082).
//   A · el consultorio lo marca al terminar la cita; la auditoría no dice cuándo.   B · la persona lo ve; pide la cita cuando la app ya deja; lo quita y el consultorio no lo vuelve a poner.
//   C · un solo aviso, neutro, y ninguno si ya tiene otra cita ahí.   D · no se marca en una a la que no llegó, ni otro consultorio, ni otra persona lo quita.   E · la fecha se borra a los 30 días.
// Uso: node pruebas/e2e/doc-volver.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process'); const fs = require('fs');
const OUT = ENT.S + '/cap/', B = ENT.B, S = 'centro-medico-quisqueya', TEL = require('../lib/negocio-nuevo.cjs').telLibre();
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const visE = async (l) => { for (let i = 0; i < 60; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + l.page().url()); };
const clic = async (l) => (await visE(l)).click();
const hasta = async (f, m, s = 40) => { for (let i = 0; i < s; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 1000)); } throw new Error('no pasó: ' + m); };
const idDe = (nombre, archivo) => { const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node, e = Object.entries(M).find(([, v]) => v.exportedName === nombre && JSON.stringify(v).includes(archivo)); if (!e) throw new Error('acción sin id: ' + nombre); return e[0]; };
const accion = async (p, id, args) => { const t = await p.evaluate(async ([id, a]) => (await fetch(location.pathname, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(a) })).text(), [id, args]); const l = t.split('\n').find((x) => /^1:/.test(x)); try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; } };
const PAC = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${TEL}', now(), 'Ana', 'Prueba', 'hzl', true) returning id`).split('\n')[0]; // su propia persona: las citas que otras pruebas dejan a Marisol cuentan como «ya volvió»
const [SVC, NOM] = sql(`select id || '|' || (name->>'es') from items where business_id = '${S}' and module = 'svc' and sell and removed_at is null and name->>'es' = 'Consulta de medicina general'`).split('|');
const MIAS = `details->>'vc' = 'volver'`;
const limpiar = () => sql(`set session_replication_role = replica; delete from notifications where ref_kind = 'appointment' and ref_id in (select number from operations where ${MIAS});
  delete from op_private where operation_id in (select id from operations where ${MIAS}); delete from operation_events where operation_id in (select id from operations where ${MIAS}); delete from operations where ${MIAS}; set session_replication_role = origin`);
const cita = ({ st = 'done', detail = null, hace = '3 hours', vuelve = null } = {}) => {
  const num = `C-${sql(`select nextval('operations_appt_seq')`)}`;
  const D = { vc: 'volver', rubro: 'salud', svc: { es: NOM, en: 'Primary care visit' }, svcId: SVC, k: 'cons', sel: {}, opts: [], adds: [], sms: false, para: 'yo', seguro: { kind: 'none', nombre: { es: 'Sin seguro', en: 'No insurance' }, acepta: false }, precio: { es: '$85', en: '$85' } };
  sql(`with o as (insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, done_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
      values ('${num}', 'appointment', 'hzl', '${S}', '${PAC}', '${st}', ${detail ? `'${detail}'` : 'null'}, now() ${st === 'done' ? '-' : '+'} interval '${hace}', ${st === 'done' ? `now() - interval '${hace}'` : 'null'}, 20, 0, $j$${JSON.stringify(D)}$j$::jsonb, 0, 0, 0, 'local', now(), now(), gen_random_uuid(), true) returning id)
    insert into op_private (operation_id, follow_on) select id, ${vuelve ? `current_date + ${vuelve}` : 'null'} from o`);
  return num;
};
const priv = (n, c) => sql(`select coalesce((${c})::text, '-') from op_private p join operations o on o.id = p.operation_id where o.number = '${n}'`);
const barrer = async () => { const r = await (await fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } })).json(), f = (r.fallas ?? []).filter((x) => x.tarea === 'saludVolver'); if (f.length) throw new Error('el barrido falló: ' + JSON.stringify(f)); }; // la vuelta entera, la misma que corre cada minuto
const avisos = (n) => Number(sql(`select count(*) from notifications where ref_kind = 'appointment' and ref_id = '${n}'`));

(async () => {
  limpiar(); sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${PAC}' and business_id = '${S}' and status in ('pending', 'change_proposed', 'confirmed')`);
  const TZ0 = sql(`select timezone from cities where id = 'hzl'`), b = await chromium.launch(), err = [], M = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, D = { viewport: { width: 1440, height: 900 } };
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const m = await abre(TEL, M), con = await abre('5705550244', D), det = con.locator('[data-screen-label="Panel v2 · detalle"]'), caja = m.locator('[data-pieza="proxima-cita"]');
  const foto = (p, n) => p.screenshot({ path: OUT + `docvo-${n}.png`, fullPage: true }), panel = (n) => con.goto(B + `/panel/${S}/hoy?det=cita:${n}`);
  const PONER = idDe('citaVolver', 'acciones-citas'), QUITAR = idDe('proximaNo', 'cita/[num]/acciones');
  try {
    console.log('A · El consultorio lo marca');
    const a = cita(); await m.goto(B + `/cita/${a}`); await visE(m.getByRole('button', { name: 'Volver a reservar' })); ok(await caja.count() === 0, 'sin fecha no hay recuadro: queda «Volver a reservar»');
    await panel(a); await clic(det.getByRole('button', { name: 'En 3 meses', exact: true })); await visE(det.getByText(/ve que vuelva alrededor del/)); await foto(con, 'panel-d');
    ok(priv(a, 'p.follow_on') === sql(`select ((o.done_at at time zone '${TZ0}') + interval '3 months')::date from operations o where number = '${a}'`), 'la fecha: 3 meses después de la cita');
    const au = sql(`select after::text from audit_entries where action = 'cita.volver' and after->>'cita' = '${a}' order by id desc limit 1`); ok(au === `{"cita": "${a}"}`, 'la auditoría no dice cuándo');

    console.log('B · Lo que ve la persona');
    await m.goto(B + `/cita/${a}`); const t = await (await visE(caja)).innerText(); ok(/Te piden volver alrededor del/.test(t) && /Te avisamos cuando ya puedas pedirla/.test(t) && !/Pedir la cita/.test(t), 'la fecha y que le avisamos; todavía no se puede pedir'); await foto(m, 'cita-m');
    const e = await abre(TEL, D); await e.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await e.goto(B + `/cita/${a}`); await visE(e.getByText(/They ask you to come back around/)); await foto(e, 'cita-d'); ok(true, 'en inglés y en computadora');
    const r0 = await accion(con, QUITAR, [a]); ok(r0?.ok === false && priv(a, 'p.follow_on') !== '-', 'otra persona no lo quita');
    await clic(m.getByRole('button', { name: 'No me avises' })); await hasta(() => priv(a, 'p.follow_on') === '-', 'se quita', 20); await caja.waitFor({ state: 'detached' }); ok(true, 'la persona lo quita de un toque');
    const r1 = await accion(con, PONER, [S, a, '1m']); ok(r1?.ok === false && priv(a, 'p.follow_on') === '-', 'y el consultorio no lo vuelve a poner en esa cita');
    const c = cita({ vuelve: 7 }); await m.goto(B + `/cita/${c}`); await clic(m.getByRole('button', { name: 'Pedir la cita' })); await m.waitForURL(/\/consulta\?.*por=seguimiento/); await visE(m.getByText('Seguimiento', { exact: true })); ok(true, 'a 7 días ya se puede: abre la reserva con el mismo servicio y «Seguimiento»'); await foto(m, 'reserva-m');

    console.log('C · El aviso');
    const dia = (z) => { const h = Number(sql(`select extract(hour from now() at time zone '${z}')::int`)); return h >= 9 && h <= 18; };
    const zona = [TZ0, 'America/Los_Angeles', 'Asia/Tokyo', 'Europe/Madrid', 'Asia/Dhaka', 'Pacific/Auckland'].find(dia); sql(`update cities set timezone = '${zona}' where id = 'hzl'`); // el aviso sale de día: de noche, otra zona
    const lejos = cita({ vuelve: 60, hace: '5 hours' }); // las de antes: una posterior contaría como «ya volvió»
    await hasta(async () => { await barrer(); return priv(c, 'p.follow_sent_at') !== '-'; }, 'el barrido avisa');
    const n = sql(`select coalesce(title::text, '') || ' ' || coalesce(body::text, '') from notifications where ref_kind = 'appointment' and ref_id = '${c}'`); ok(avisos(c) === 1 && /próxima cita/.test(n) && !/Quisqueya|consultorio|doctor|Consulta|seguimiento/i.test(n), 'un aviso, neutro');
    const recien = cita({ vuelve: 7, hace: '10 minutes' }); await barrer(); await m.waitForTimeout(2000); await barrer(); ok(avisos(lejos) === 0 && avisos(recien) === 0 && priv(recien, 'p.follow_sent_at') === '-', 'ni a la que falta mucho, ni a la que acaba de terminar');
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number = '${recien}'`);
    const viva = cita({ st: 'confirmed', hace: '5 days' }), otra = cita({ vuelve: 5 }); sql(`update op_private set follow_on = current_date - 31 where operation_id = (select id from operations where number = '${lejos}')`);
    await hasta(async () => { await barrer(); return priv(lejos, 'p.follow_on') === '-'; }, 'el barrido borra lo que pasó hace 31 días'); ok(true, 'E · la fecha vieja se borra');
    ok(avisos(otra) === 0 && avisos(c) === 1 && avisos(lejos) === 0, 'con otra cita ahí no se avisa; la avisada no se repite'); sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number = '${viva}'`);

    // Ya volvió: una cita posterior terminada. Y una cuenta que se está borrando.
    const vieja = cita({ vuelve: 5, hace: '6 days' }), volvio = cita({ hace: '4 hours' }), centinela = cita({ vuelve: 5 });
    await hasta(async () => { await barrer(); return avisos(centinela) === 1; }, 'el barrido volvió a pasar'); ok(avisos(vieja) === 0 && priv(vieja, 'p.follow_sent_at') === '-', 'a quien ya volvió no se le avisa por la cita vieja'); void volvio;
    const mapa = sql(`select set_sql || '|' || pendiente_sql from data_map where tabla = 'op_private' and columna = 'operation_id'`); ok(/"follow_on" = null/.test(mapa) && /"follow_on" is not null/.test(mapa), 'borrar la cuenta borra la fecha');

    console.log('D · Donde no va');
    const nl = cita({ detail: 'noshow' }), v = cita({ hace: '31 days' }), p1 = cita(); let r = await accion(con, PONER, [S, nl, '1m']); ok(r?.ok === false, 'a quien no llegó no se le marca'); r = await accion(con, PONER, [S, v, '1m']); ok(r?.ok === false, 'ni 31 días después');
    r = await accion(con, PONER, [S, p1, '9m']); ok(r?.ok === false, 'solo los plazos de la lista'); r = await accion(m, PONER, [S, p1, '1m']); ok(r?.ok === false && priv(p1, 'p.follow_on') === '-', 'quien no es del consultorio no lo pone');
    await m.goto(B + `/cita/${nl}`); await visE(m.getByText('No llegaste a tu cita')); ok(await caja.count() === 0, 'quien no llegó no ve «Tu próxima cita»');
    ok(err.length === 0, 'sin errores en la página: ' + err.join(' · '));
  } finally { sql(`update cities set timezone = '${TZ0}' where id = 'hzl'`); limpiar(); await b.close(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
