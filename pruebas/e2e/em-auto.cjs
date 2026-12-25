// Auto C1 · Urgencias de auto con despacho (el motor de emergencias con el rubro por parámetro). Base recién sembrada (semilla 0069). La pantalla del
// cliente para Auto la compone otra pieza: aquí se pide por petición directa a la acción del servidor (como la llama la página) y se mira lo servido.
// (1) u:grua con un punto: la reciben los dos Pro 24/7 (demo-auto y gruas-el-primo) y NO el Free, ni el Pro sin 24/7, ni el que no tiene ubicación;
// (2) antes de aceptar, lo que el servidor entrega a cada candidato trae zona y millas y NO el punto, la referencia ni el destino;
// (3) aceptan los dos a la vez: uno gana y el otro recibe «ya la tomó otro»; (4) la cita nace en camino, sin depósito, sin nada en tablas de dinero,
// con el lugar en sus columnas y sin dirección en details; el que tomó ve el punto exacto y el equipo en solo lectura no; (5) segunda urgencia con la
// primera abierta → la misma; al pasar el tope del día → rechazo; (6) nadie acepta → vence sola con su aviso y «mandar otra vez» cuenta para el tope;
// (7) una emergencia de Hogar sigue de punta a punta (la casa y el acceso solo al que acepta), con como mucho sol_em_max_neg negocios; (8) Hogar
// tiene el mismo tope del día que Auto (sol_em_dia, contando «mandar otra vez», su propia cuenta y su texto). Además: la cita de una urgencia de Auto
// rechaza el estimado y «algo más»; lo exacto deja de salir cuando la cita termina o se cancela; una grúa sin precio de salida no recibe; el aviso de
// otra ronda no puede tomarla; una urgencia de Hogar abierta no impide pedir auxilio para el carro. Restaura lo que toca.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
// Las acciones del servidor por su id (el manifiesto que el servidor escribe al compilar la página que las usa) y su respuesta (la última fila con «ok»).
const accion = (archivo, nombre) => {
  const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!v.filename || v.filename.endsWith(archivo)));
  if (!e) throw new Error(`no encontré la acción ${nombre} (${archivo}) en el manifiesto`);
  return e[0];
};
const respuesta = (t) => { for (const l of t.split('\n').reverse()) { const m = /^[0-9a-f]+:(\{.*\})$/.exec(l); if (m) { try { const o = JSON.parse(m[1]); if ('ok' in o) return o; } catch {} } } return { ok: null, raw: t.slice(0, 300) }; };
const llamar = async (p, ruta, archivo, nombre, args) => respuesta(await p.evaluate(async ([r, id, a]) => (await fetch(r, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(a) })).text(), [ruta, accion(archivo, nombre), Array.isArray(args) ? args : [args]]));
const servido = async (p, url) => p.evaluate(async (u) => (await fetch(u)).text(), url);
const PEDIR = ['emergencia/acciones.ts', 'pedirEmergencia'], ACEPTAR = ['panel/acciones-solicitudes.ts', 'emergenciaAceptar'], CLIENTE = ['pre/[num]/acciones.ts', 'solicitudAccion'];
const ESTIMADO = ['panel/acciones-estimado.ts', 'estimadoMandar'], EXTRA = ['panel/acciones-estimado.ts', 'extraPedir'], XDECIDIR = ['cita/[num]/acciones.ts', 'extraDecidir'];
const SIN_DINERO = /no lleva estimado ni extras en la app/;
const uuid = () => require('crypto').randomUUID();
// El punto del carro (exacto) y su zona (~500 m): la zona se redondea a 0.005°.
const LAT = 40.95613, LNG = -75.97987, CALLE = '200 N Wyoming St', REF = 'Frente a la farmacia azul', DEST = 'Taller Hermanos Peña en la calle 9';

(async () => {
  const CL_T = telefonoLibre('5705551'), ST_T = telefonoLibre('5705552'), ADM = telefonoLibre('5705556'), PRIMO = '5705550234', TOMAS = '5705550222';
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values
        ('+1${CL_T}', now(), 'Lucía', 'Carretera', 'hzl', 'es', true), ('+1${ST_T}', now(), 'Beto', 'Demo', 'hzl', 'es', true), ('+1${ADM}', now(), 'Ana', 'Equipo', 'hzl', 'es', true) on conflict (phone) do nothing;`);
  const uid = (t) => sql(`select id from users where phone = '+1${t}'`);
  const CL = uid(CL_T), ST = uid(ST_T), AU = uid(ADM);
  const DIR = sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${CL}', 'otra', '${CALLE}', '18201', st_setsrid(st_point(${LNG}, ${LAT}), 4326)::geography, 'numero', 'hzl', false) returning id`).split('\n')[0];
  // demo-auto no tiene dueño en la semilla: alguien de su equipo para aceptar desde el panel (se retira al final). Y una del equipo de To'Latino (solo lectura).
  sql(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access, sort) values ('demo-auto', '${ST}', 'staff', 'Beto Demo', 'active', '{all}', 9);
       insert into staff_members (user_id, role, cities, status, added_by) values ('${AU}', 'admin', '{}', 'active', '${AU}') on conflict (user_id) do update set role = 'admin', status = 'active';
       insert into staff_mfa_pruebas (phone, note) values ('+1${ADM}', 'em-auto · equipo en solo lectura') on conflict do nothing;`);
  const limpiar = () => sql(`update service_requests set status = 'cancelled' where user_id = '${CL}' and status = 'sent';
       update service_requests set created_at = created_at - interval '2 days', updated_at = updated_at - interval '2 days', form = form - 're' where user_id = '${CL}';
       update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${CL}' and status = 'confirmed';
       update business_members set status = 'removed', removed_reason = 'left', removed_at = now() where business_id = 'demo-auto' and user_id = '${ST}' and status = 'active';
       update staff_members set status = 'removed' where user_id = '${AU}';
       update user_addresses set removed_at = now() where user_id = '${CL}' and removed_at is null;
       update user_homes set removed_at = now() where user_id = '${CL}' and removed_at is null;
       update sessions set signed_out_at = now() where user_id in ('${CL}', '${ST}', '${AU}') and signed_out_at is null;`);
  const br = await chromium.launch();
  // El servidor de desarrollo compila cada página la primera vez: la navegación puede tardar (el servidor de la corrida ya viene construido).
  const nueva = async (tel) => { const c = await br.newContext({ viewport: { width: 1360, height: 900 }, locale: 'es-US' }); c.setDefaultNavigationTimeout(120000); const p = await c.newPage(); await entrar(p, tel); return p; };
  try {
    const cl = await nueva(CL_T), sd = await nueva(ST_T), pr = await nueva(PRIMO), ad = await nueva(ADM), to = await nueva(TOMAS);
    // Compilar las páginas que usan las acciones (el servidor de desarrollo escribe su id en el manifiesto al compilarlas).
    await cl.goto(B + '/emergencia?r=auto'); await sd.goto(B + '/panel/demo-auto/hoy');
    const TOPE = +sql(`select cfg_int('sol_em_dia')`), MAXN = +sql(`select cfg_int('sol_em_max_neg')`);

    console.log('1 · u:grua con un punto: solo los Pro 24/7 con ubicación que llegan');
    const r1 = await llamar(cl, '/emergencia', ...PEDIR, { ek: 'u:grua', clave: uuid(), cuando: 'now', nota: 'No prende, se quedó en la esquina.', lugar: { dir: DIR, ref: REF }, dest: DEST });
    ok(r1.ok === true && /^E-\d+$/.test(r1.numero), `pedida: ${r1.numero ?? JSON.stringify(r1)}`);
    const E1 = r1.numero;
    const T1 = sql(`select string_agg(t.business_id, ',' order by t.business_id) from request_targets t join service_requests r on r.id = t.request_id where r.number = '${E1}'`).split(',');
    ok(T1.includes('demo-auto') && T1.includes('gruas-el-primo'), `la reciben los dos Pro 24/7 (${T1.join(', ')})`);
    for (const x of ['gruas-hazleton-24', 'gruas-don-pepe', 'auxilio-movil-rivera']) ok(!T1.includes(x), `no la recibe ${x}`);
    ok(T1.length <= MAXN, `como mucho ${MAXN} negocios`);
    ok(sql(`select (address_text = '${CALLE}, 18201') || '|' || (address_ref = '${REF}') || '|' || (address_geom is not null) || '|' || (form ? 'lugar') || '|' || (form::text like '%${CALLE}%') || '|' || rubro || '|' || category_id from service_requests where number = '${E1}'`) === 'true|true|true|false|false|auto|NEG-AUTO', 'el lugar en sus columnas, nada de dirección en form');
    ok(sql(`select (tow_dest = '${DEST}') || '|' || (form ? 'dest') || '|' || (form::text like '%${DEST}%') from service_requests where number = '${E1}'`) === 'true|false|false', 'el destino del remolque en su columna (tow_dest), nunca en form');
    ok(+sql(`select count(*) from notifications where tpl = 'biz_em' and ref_id = '${E1}'`) >= 1, 'aviso EMERGENCIA a los negocios');
    ok(sql(`select count(*) from notifications where ref_id = '${E1}' and (body::text like '%${CALLE}%' or body::text like '%${REF}%')`) === '0', 'el aviso no dice el lugar');

    console.log('2 · Antes de aceptar: zona y millas, nunca el punto, la referencia ni el destino');
    for (const [p, b] of [[sd, 'demo-auto'], [pr, 'gruas-el-primo']]) {
      const h = await servido(p, `/panel/${b}/hoy?det=sol:${E1}`);
      ok(h.includes(E1) && /zona[^a-z]{0,6}lat/.test(h.replace(/\\"/g, '"')) && /millas[^0-9]{0,6}\d/.test(h.replace(/\\"/g, '"')), `${b}: lo servido trae la zona y las millas`);
      ok(!h.includes(CALLE) && !h.includes(REF) && !h.includes(DEST) && !h.includes(String(LAT)) && !h.includes(String(LNG)), `${b}: lo servido no trae la calle, la referencia, el destino ni el punto`);
    }

    console.log('3 · Aceptan los dos a la vez: gana uno');
    await pr.goto(B + '/panel/gruas-el-primo/hoy');
    const [a, b] = await Promise.all([llamar(sd, '/panel/demo-auto/hoy', ...ACEPTAR, ['demo-auto', E1]), llamar(pr, '/panel/gruas-el-primo/hoy', ...ACEPTAR, ['gruas-el-primo', E1])]);
    ok([a, b].filter((x) => x.ok === true).length === 1, 'uno gana');
    const per = a.ok ? b : a, GANA = a.ok ? 'demo-auto' : 'gruas-el-primo', PG = a.ok ? sd : pr;
    ok(per.ok === false && /Ya la tomó otro negocio/.test(JSON.stringify(per)), `el otro recibe «Ya la tomó otro negocio» (ganó ${GANA})`);
    ok(sql(`select count(*) from operations o join service_requests r on r.operation_id = o.id where r.number = '${E1}'`) === '1', 'una sola cita');

    console.log('4 · La cita: en camino, sin depósito ni dinero, el lugar en sus columnas; exacto solo al que tomó');
    const C = sql(`select o.number from operations o join service_requests r on r.operation_id = o.id where r.number = '${E1}'`);
    ok(sql(`select status || '|' || status_detail || '|' || deposit_cents || '|' || pay_mode || '|' || (details->>'k') || '|' || (details->>'dom') || '|' || (details#>>'{emer,num}') || '|' || (details->>'rubro') from operations where number = '${C}'`) === `confirmed|road|0|local|grua|true|${E1}|auto`, `${C}: va en camino, sin depósito, pago local, grúa a domicilio`);
    ok(sql(`select (address_text = '${CALLE}, 18201') || '|' || (address_ref = '${REF}') || '|' || (address_geom is not null) || '|' || (details::text like '%${CALLE}%') || '|' || (details::text like '%${REF}%') from operations where number = '${C}'`) === 'true|true|true|false|false', 'el lugar copiado a sus columnas, nada en details');
    ok(sql(`select (tow_dest = '${DEST}') || '|' || (details ? 'dest') || '|' || (details::text like '%${DEST}%') from operations where number = '${C}'`) === 'true|false|false', 'el destino copiado a su columna en la cita, nada en details');
    for (const t of ['payments', 'payment_actions', 'offsession_charges']) ok(sql(`select count(*) from ${t} where operation_id = (select id from operations where number = '${C}')`) === '0', `nada en ${t}`);
    const hg = await servido(PG, `/panel/${GANA}/hoy?det=sol:${E1}`);
    ok(hg.includes(CALLE) && hg.includes(REF) && hg.includes(DEST), `${GANA} (el que tomó) ve la calle, la referencia y el destino`);
    const he = await servido(ad, `/panel/${GANA}/hoy?det=sol:${E1}&equipo=1`);
    ok(he.includes(E1) && he.includes('VISTA DEL EQUIPO') && /zona[^a-z]{0,6}lat/.test(he.replace(/\\"/g, '"')), 'el equipo abre la urgencia en solo lectura (con la zona)');
    ok(!he.includes(CALLE) && !he.includes(REF) && !he.includes(DEST) && !he.includes(String(LAT)), 'el equipo en solo lectura no ve la calle, la referencia, el destino ni el punto');
    ok(sql(`select count(*) from notifications where tpl = 'em_ok' and ref_id = '${C}'`) === '1', 'aviso al cliente: va en camino');

    console.log('4b · Sin estimado ni «algo más» en la cita de la urgencia; lo exacto se apaga cuando la cita termina o se cancela');
    const LIN = { urg: 'soon', t: 'Cambio de batería', why: 'La batería no carga', horas: 1 };
    const re = await llamar(PG, `/panel/${GANA}/hoy`, ...ESTIMADO, [GANA, C, [LIN]]);
    ok(re.ok === false && SIN_DINERO.test(JSON.stringify(re)), 'el estimado se rechaza');
    const rxa = await llamar(PG, `/panel/${GANA}/hoy`, ...EXTRA, [GANA, C, { ...LIN, foto: uuid() }]);
    ok(rxa.ok === false && SIN_DINERO.test(JSON.stringify(rxa)), '«algo más» se rechaza');
    await cl.goto(B + `/cita/${C}`);
    const rxd = await llamar(cl, `/cita/${C}`, ...XDECIDIR, [C, true, null]);
    ok(rxd.ok === false && SIN_DINERO.test(JSON.stringify(rxd)), 'el cliente tampoco puede aprobar un «algo más»');
    ok(sql(`select (select count(*) from estimates e where e.operation_id = o.id) || '|' || (select count(*) from estimate_lines l where l.operation_id = o.id) || '|' || o.status_detail from operations o where o.number = '${C}'`) === '0|0|road', 'nada en estimados; la cita sigue en camino');
    for (const [st, set] of [['terminada', `status = 'done', done_at = now()`], ['cancelada', `status = 'cancelled', done_at = null, cancelled_by = 'system', cancelled_at = now()`]]) {
      sql(`update operations set ${set} where number = '${C}'`);
      const hx = await servido(PG, `/panel/${GANA}/hoy?det=sol:${E1}`);
      ok(hx.includes(E1) && !hx.includes(CALLE) && !hx.includes(REF) && !hx.includes(DEST) && !hx.includes(String(LAT)) && !hx.includes(String(LNG)), `con la cita ${st}, el detalle ya no trae la calle, la referencia, el destino ni el punto`);
    }

    console.log('5 · Una abierta a la vez por rubro; sin precio no recibe; el aviso de otra ronda no la toma; el tope del día');
    sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${CL}', 'casa', '112 W Oak St', '18201', st_setsrid(st_point(-75.9775, 40.9584), 4326)::geography, 'numero', 'hzl', false);
         insert into user_homes (user_id, address_id, kind, tenure, is_default) select '${CL}', id, 'casa', 'dueno', true from user_addresses where user_id = '${CL}' and label = 'casa' and removed_at is null;`);
    const rha = await llamar(cl, '/emergencia', ...PEDIR, { ek: 'e:fuga', clave: uuid(), cuando: 'now', nota: 'Gotea bajo el fregadero.' });
    ok(rha.ok === true && /^E-\d+$/.test(rha.numero), `una de Hogar abierta: ${rha.numero ?? JSON.stringify(rha)}`);
    const EHA = rha.numero;
    // Todas las grúas que atienden ponchaduras aquí (gruas-el-primo y, marcada desde la semilla 0075, demo-auto) sin precio de salida: nadie la recibe. Se restaura en el acto.
    const GR = sql(`select id || '|' || price_cents from items where module = 'svc' and svc_kind = 'grua' and removed_at is null and svc_attrs->'sym' ? 'u:ponch' order by id`).split('\n').map((l) => l.split('|'));
    sql(`update items set price_cents = 0 where id in (${GR.map((g) => g[0]).join(',')})`);
    let r0; try { r0 = await llamar(cl, '/emergencia', ...PEDIR, { ek: 'u:ponch', clave: uuid(), cuando: 'now', lugar: { dir: DIR } }); } finally { sql(GR.map(([i, c]) => `update items set price_cents = ${c} where id = ${i};`).join(' ')); }
    ok(r0.ok === false && /Ningún negocio Pro 24\/7 llega/.test(JSON.stringify(r0)), 'una grúa sin precio de salida no recibe la urgencia');
    const r2 = await llamar(cl, '/emergencia', ...PEDIR, { ek: 'u:ponch', clave: uuid(), cuando: 'now', lugar: { dir: DIR } });
    ok(r2.ok === true && r2.numero !== E1 && r2.numero !== EHA, `con una de Hogar abierta, la de Auto sale aparte: ${r2.numero}`);
    const E2 = r2.numero;
    const r3 = await llamar(cl, '/emergencia', ...PEDIR, { ek: 'u:grua', clave: uuid(), cuando: 'now', lugar: { dir: DIR } });
    ok(r3.ok === true && r3.numero === E2, 'con la segunda abierta, otra petición abre la misma');
    // El aviso de una ronda anterior (su destino ya no está en «enviada») no puede tomar la urgencia abierta.
    const TP = `business_id = 'gruas-el-primo' and request_id = (select id from service_requests where number = '${E2}')`;
    ok(sql(`select status from request_targets where ${TP}`) === 'sent', 'gruas-el-primo recibe la ponchadura');
    sql(`update request_targets set status = 'expired' where ${TP}`);
    let ra; try { ra = await llamar(pr, '/panel/gruas-el-primo/hoy', ...ACEPTAR, ['gruas-el-primo', E2]); } finally { sql(`update request_targets set status = 'sent' where ${TP}`); }
    ok(ra.ok === false && /ya no está disponible para tu negocio/.test(JSON.stringify(ra)), 'el aviso de otra ronda no la toma');
    ok(sql(`select status || '|' || (operation_id is null) || '|' || (accepted_business_id is null) from service_requests where number = '${E2}'`) === 'sent|true|true', `${E2} sigue abierta, sin cita`);
    await cl.goto(B + `/pre/${EHA}`);
    const rc = await llamar(cl, `/pre/${EHA}`, ...CLIENTE, [EHA, 'cancelar']);
    ok(rc.ok === true && sql(`select status from service_requests where number = '${EHA}'`) === 'cancelled', `la de Hogar ${EHA} se cancela`);

    console.log('6 · Nadie acepta: vence sola, «mandar otra vez» cuenta para el tope');
    const vencer = async () => { sql(`update service_requests set respond_by = now() - interval '1 minute' where number = '${E2}'`); await cl.goto(B + `/pre/${E2}`); };
    await vencer();
    ok(sql(`select status from service_requests where number = '${E2}'`) === 'nobody' && sql(`select count(*) from notifications where tpl = 'em_nadie' and ref_id = '${E2}'`) === '1', `${E2}: nadie disponible, con su aviso`);
    let usadas = 2;
    while (usadas < TOPE) {
      const rr = await llamar(cl, `/pre/${E2}`, ...CLIENTE, [E2, 'reenviar']);
      ok(rr.ok === true && sql(`select status from service_requests where number = '${E2}'`) === 'sent', `mandada otra vez (${usadas + 1} de ${TOPE} hoy)`);
      usadas++;
      await vencer();
    }
    ok(sql(`select jsonb_array_length(form->'re') from service_requests where number = '${E2}'`) === String(TOPE - 2), 'cada reenvío queda contado');
    const rx = await llamar(cl, `/pre/${E2}`, ...CLIENTE, [E2, 'reenviar']);
    ok(rx.ok === false && /urgencias de auto hoy/.test(JSON.stringify(rx)) && sql(`select status from service_requests where number = '${E2}'`) === 'nobody', 'pasado el tope, «mandar otra vez» se rechaza');
    const r4 = await llamar(cl, '/emergencia', ...PEDIR, { ek: 'u:gas', clave: uuid(), cuando: 'now', lugar: { dir: DIR } });
    ok(r4.ok === false && new RegExp(`Llegaste a ${TOPE} urgencias`).test(JSON.stringify(r4)), 'pasado el tope, una nueva se rechaza con el número de Configuración');

    console.log('7 · Hogar sigue de punta a punta (la casa y el acceso solo al que acepta)');
    const rh = await llamar(cl, '/emergencia', ...PEDIR, { ek: 'e:fuga', clave: uuid(), cuando: 'now', nota: 'Se reventó un tubo en el sótano.', acceso: 'Puerta del lado' });
    ok(rh.ok === true && /^E-\d+$/.test(rh.numero), `Hogar pedida: ${rh.numero ?? JSON.stringify(rh)}`);
    const EH = rh.numero;
    ok(sql(`select count(*) from request_targets t join service_requests r on r.id = t.request_id where r.number = '${EH}' and t.business_id = 'plomeria-rodriguez'`) === '1', 'la recibe la plomería 24/7');
    await to.goto(B + '/panel/plomeria-rodriguez/hoy');
    const h0 = await servido(to, `/panel/plomeria-rodriguez/hoy?det=sol:${EH}`);
    ok(h0.includes('Se reventó un tubo') && !h0.includes('112 W Oak St') && !h0.includes('Puerta del lado'), 'antes de aceptar: el problema sí, la casa y el acceso no');
    const ah = await llamar(to, '/panel/plomeria-rodriguez/hoy', ...ACEPTAR, ['plomeria-rodriguez', EH]);
    ok(ah.ok === true && /^C-/.test(ah.cita), `la plomería la toma: ${ah.cita}`);
    ok(sql(`select status || '|' || status_detail || '|' || (details->>'k') || '|' || deposit_cents || '|' || (address_geom is null) from operations where number = '${ah.cita}'`) === 'confirmed|road|emer|0|true', 'visita en camino, sin depósito, como siempre');
    const h1 = await servido(to, `/panel/plomeria-rodriguez/hoy?det=sol:${EH}`);
    ok(h1.includes('112 W Oak St') && h1.includes('Puerta del lado'), 'después de aceptar: la casa y el acceso');
    ok(+sql(`select count(*) from request_targets t join service_requests r on r.id = t.request_id where r.number = '${EH}'`) <= MAXN, `Hogar: como mucho ${MAXN} negocios (sol_em_max_neg)`);

    console.log('8 · Hogar: el mismo tope del día, contando «mandar otra vez», con su texto');
    // Hogar lleva su propia cuenta (las de Auto de arriba no cuentan): ya pidió 2 (la que canceló en el paso 5 y la que tomó la plomería).
    // 24 dic (0738): con quien va en camino no se pide otra: abre la que ya tiene. Terminada esa visita, sí.
    const ry = await llamar(cl, '/emergencia', ...PEDIR, { ek: 'e:fuga', clave: uuid(), cuando: 'now', nota: 'Otra vez.' });
    ok(ry.ok === true && ry.numero === EH, 'con la plomería en camino, pedir otra abre la misma');
    sql(`update operations set status = 'done', status_detail = null, done_at = now() where number = '${ah.cita}'`);
    let usadasH = 2, EHn = null;
    const vencerH = async () => { sql(`update service_requests set respond_by = now() - interval '1 minute' where number = '${EHn}'`); await cl.goto(B + `/pre/${EHn}`); };
    while (usadasH < TOPE) {
      if (!EHn) {
        const rn = await llamar(cl, '/emergencia', ...PEDIR, { ek: 'e:fuga', clave: uuid(), cuando: 'now', nota: 'Gotea el calentador.' });
        ok(rn.ok === true && /^E-\d+$/.test(rn.numero), `Hogar: otra urgencia (${usadasH + 1} de ${TOPE} hoy)`);
        EHn = rn.numero;
      } else {
        const rr = await llamar(cl, `/pre/${EHn}`, ...CLIENTE, [EHn, 'reenviar']);
        ok(rr.ok === true && sql(`select status from service_requests where number = '${EHn}'`) === 'sent', `Hogar: mandada otra vez con los candidatos de ahora (${usadasH + 1} de ${TOPE} hoy)`);
        ok(sql(`select count(*) from request_targets t join service_requests r on r.id = t.request_id where r.number = '${EHn}' and t.status = 'sent'`) !== '0', 'Hogar: el reenvío avisa a quien cumple hoy');
      }
      usadasH++;
      await vencerH();
      ok(sql(`select status from service_requests where number = '${EHn}'`) === 'nobody', `${EHn}: nadie disponible`);
    }
    const rxh = await llamar(cl, `/pre/${EHn}`, ...CLIENTE, [EHn, 'reenviar']);
    ok(rxh.ok === false && /urgencias del hogar hoy/.test(JSON.stringify(rxh)) && sql(`select status from service_requests where number = '${EHn}'`) === 'nobody', 'Hogar: pasado el tope, «mandar otra vez» se rechaza con el texto de Hogar');
    const r5 = await llamar(cl, '/emergencia', ...PEDIR, { ek: 'e:fuga', clave: uuid(), cuando: 'now', nota: 'Otra fuga en la cocina.' });
    ok(r5.ok === false && new RegExp(`Llegaste a ${TOPE} urgencias del hogar`).test(JSON.stringify(r5)), 'Hogar: pasado el tope, una nueva se rechaza con el número de Configuración');
    console.log(`OK (${n})`);
  } finally { limpiar(); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
