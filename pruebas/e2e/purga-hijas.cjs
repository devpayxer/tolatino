// 19 dic (0490) · Al borrar la cuenta, la purga alcanza también lo que la persona escribió en tablas que cuelgan de su pedido, su cita o su
// publicación (packages/db/mapa-de-datos.json, reglas «por»): la nota privada cifrada de la cita (op_private.note_enc) queda en null sin esperar a
// que la cita termine; las instrucciones de una línea del pedido (operation_lines.instructions) se anulan; el evento «pidió un cambio» queda con su
// texto fijo (operation_events.note) y el pedido de cambio, «Cuenta borrada» (private_event_asks.note); la versión anterior de una publicación editada
// queda vacía (com_edits.old_body); el texto que le escribió al repartidor queda vacío (delivery_messages.body, solo sender 'client' y kind 'texto');
// la nota de su recomendación se anula. La fila queda (montos, estados, la fila misma), datos_purga_pendiente y datos_purga_pendiente_hijas quedan
// en cero, el panel del negocio abre el pedido y la cita sin error y una cuenta ajena con lo mismo queda intacta. Después, el repaso de las cuentas
// YA purgadas (purga_repaso, 0489): una cuenta purgada con esos datos queda limpia y una segunda pasada no toca nada. Teléfono 390 y escritorio
// 1360. Base recién sembrada: crea lo que necesita (teléfonos 570-555 libres) y nada depende de otra prueba.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const uno = (q) => sql(q).split('\n')[0];
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const barrido = () => JSON.parse(execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString());
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const espera = async (f, v) => { for (let i = 0; i < 40; i++) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const RUN = Date.now().toString(36);
const H = 'plomeria-rodriguez', TOMAS = '5705550222', R = 'sabor-dominicano', DUENO_R = '5705550133';
const FIJO = '{"es": "Pidió un cambio", "en": "Asked for a change"}';
const REGLAS = ['op_private.operation_id', 'operation_lines.operation_id', 'operation_events.operation_id', 'com_edits.target_id', 'delivery_messages.operation_id', 'private_event_asks.user_id', 'recommendations.by_user_id'];

// Lo de una cuenta: una cita con nota privada (cifrada), un pedido con instrucciones en una línea y un mensaje al repartidor, un pedido de cambio de
// evento (con su evento), una publicación editada y una recomendación con nota. Devuelve los ids y los textos (cada uno lleva su marca).
function sembrar(U, tag) {
  const T = { ins: `Sin cebolla ${tag}`, ask: `Que sea a las ocho ${tag}`, msg: `Toque el timbre dos veces ${tag}`, old: `Lo que escribí primero ${tag}`, rec: `La conocí en la iglesia ${tag}` };
  const C = 'C-' + uno(`select nextval('operations_appt_seq')`);
  const CI = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, confirmed_at, answered_at)
    values ('${C}', 'appointment', 'hzl', '${H}', '${U}', 'confirmed', now() + interval '3 days', 60, 0, '{"svc": {"es": "Cambiar la llave del fregadero", "en": "Replace the kitchen faucet"}, "k": "fijo"}'::jsonb, 15000, 15000, 0, 'local', gen_random_uuid(), true, now(), now()) returning id`);
  sql(`insert into op_private (operation_id, reason, note_enc) values (${CI}, 'nino', gen_random_bytes(40))`);
  sql(`insert into private_event_asks (operation_id, kind, party_size, note, user_id) values (${CI}, 'change', 20, '${T.ask}', '${U}')`);
  sql(`insert into operation_events (operation_id, kind, actor, actor_id, note) values (${CI}, 'change_asked', 'user', '${U}', '${JSON.stringify({ es: `Pidió un cambio: ${T.ask}`, en: `Asked for a change: ${T.ask}` })}'::jsonb)`);
  const [PI, P] = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, details, subtotal_cents, delivery_cents, tax_cents, total_cents, pay_mode, sent_at, answered_at, confirmed_at, client_key, is_test)
    values (nextval('operations_order_seq')::text, 'order', 'hzl', '${R}', '${U}', 'confirmed', null, 'pickup', '{}'::jsonb, 900, 0, 54, 954, 'local', now(), now(), now(), gen_random_uuid(), true) returning id || '|' || number`).split('|');
  sql(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, instructions) values (${PI}, '{"es": "Mangú", "en": "Mangú"}'::jsonb, 1, 900, 900, '${T.ins}')`);
  // El mensaje del cliente al repartidor se siembra directo (sin el repartidor en camino que pide su disparador de inserción): uno de texto, uno fijo y
  // uno del repartidor, que no son de la persona y se quedan.
  const DR = uno(`select id from delivery_drivers order by id limit 1`);
  sql(`begin; set local session_replication_role = replica;
       insert into delivery_messages (operation_id, city_id, driver_id, sender, kind, body) values (${PI}, 'hzl', ${DR}, 'client', 'texto', '${T.msg}'), (${PI}, 'hzl', ${DR}, 'client', 'c_salgo', null), (${PI}, 'hzl', ${DR}, 'driver', 'texto', 'Ya llegué ${tag}');
       commit;`);
  const PO = uno(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body) values ('hzl', 'user', '${U}', 'pregunta', 'comida', '¿Dónde venden pasteles? ${tag}') returning id`);
  sql(`insert into com_edits (target_kind, target_id, old_body) values ('post', ${PO}, '${T.old}')`);
  sql(`insert into recommendations (by_user_id, city_id, business_name, note) values ('${U}', 'hzl', 'Panadería ${tag}', '${T.rec}')`);
  return { C, CI, P, PI, PO, T };
}
// Lo que se mira de una cuenta: cada texto suyo y lo demás de cada fila.
const estado = (s) => ({
  nota: sql(`select (note_enc is null)::text || '|' || reason || '|' || (purge_at is not null)::text from op_private where operation_id = ${s.CI}`),
  ins: sql(`select coalesce(instructions, 'null') || '|' || qty || '|' || line_total_cents from operation_lines where operation_id = ${s.PI}`),
  ev: sql(`select note::text from operation_events where operation_id = ${s.CI} and kind = 'change_asked'`),
  ask: sql(`select note || '|' || party_size || '|' || kind from private_event_asks where operation_id = ${s.CI}`),
  msg: sql(`select string_agg(sender || ':' || kind || ':' || coalesce(body, 'null'), ' / ' order by id) from delivery_messages where operation_id = ${s.PI}`),
  old: sql(`select old_body from com_edits where target_kind = 'post' and target_id = ${s.PO}`),
  rec: sql(`select coalesce(note, 'null') from recommendations where by_user_id = (select user_id from operations where id = ${s.CI}) order by id desc limit 1`),
  ops: sql(`select string_agg(status || ':' || total_cents, ',' order by id) from operations where id in (${s.CI}, ${s.PI})`),
});

(async () => {
  const TA = telefonoLibre('5705554');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${TA}', now(), 'Lucía', 'Purga', 'hzl', 'es', true) on conflict (phone) do nothing`);
  const TB = telefonoLibre('5705556');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${TB}', now(), 'Marta', 'Control', 'hzl', 'es', true) on conflict (phone) do nothing`);
  const UA = uno(`select id from users where phone = '+1${TA}'`), UB = uno(`select id from users where phone = '+1${TB}'`);
  const A = sembrar(UA, `pha${RUN}`), Bs = sembrar(UB, `phb${RUN}`);
  const b0 = estado(Bs);
  ok(estado(A).ins.startsWith(A.T.ins) && estado(A).nota.startsWith('false|nino') && estado(A).msg.includes(A.T.msg), `la cuenta ${TA.slice(-4)} tiene su cita ${A.C} (con nota privada), su pedido ${A.P} y lo demás`);

  const br = await chromium.launch(); const err = [];
  try {
    // ── 1 · Borra su cuenta por el camino real (con el código) ──
    console.log('1 · Mi cuenta › Ajustes › Borrar mi cuenta');
    const m = await (await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
    m.on('pageerror', (e) => err.push(e.message));
    await entrar(m, TA);
    await m.goto(B + '/cuenta/ajustes/borrar'); await clic(m.getByText('Ya no la uso', { exact: true })); await clic(m.getByText('Seguir', { exact: true }));
    sql(`delete from otp_codes where phone = '+1${TA}'`); await clic(m.getByText('Mandarme el código', { exact: true }));
    await m.getByText(/Sandbox: el código es \d{6}/).first().waitFor();
    const cod = (await (await vis(m.getByText(/Sandbox: el código es \d{6}/))).textContent()).match(/\d{6}/)[0];
    await (await vis(m.getByPlaceholder('482913'))).fill(cod); await clic(m.getByText('Borrar mi cuenta', { exact: true }).last());
    ok(await espera(() => sql(`select (delete_at > now() + interval '29 days')::text from users where id = '${UA}'`), 'true') === 'true', 'el borrado queda programado a 30 días');

    // ── 2 · Pasan los 30 días: la purga ──
    console.log('2 · Pasan los 30 días: la purga');
    sql(`update users set delete_at = now() - interval '1 minute' where id = '${UA}'`);
    barrido();
    ok(sql(`select (purged_at is not null)::text from users where id = '${UA}'`) === 'true', 'la purga quedó completa (purged_at)');
    const a = estado(A);
    ok(a.nota === 'true|nino|true', 'op_private: la nota cifrada en null (la razón y la fila quedan), con la cita todavía abierta');
    ok(a.ins === 'null|1|900', 'operation_lines: sin las instrucciones; cantidad y monto iguales');
    ok(((e, f) => e.es === f.es && e.en === f.en && Object.keys(e).length === 2)(JSON.parse(a.ev), JSON.parse(FIJO)), 'operation_events: «pidió un cambio» con su texto fijo, sin lo que escribió');
    ok(a.ask === 'Cuenta borrada|20|change', 'private_event_asks: la nota «Cuenta borrada»; el tamaño y el tipo quedan');
    ok(a.msg === `client:texto: / client:c_salgo:null / driver:texto:Ya llegué pha${RUN}`, 'delivery_messages: su texto vacío; la frase fija y el texto del repartidor quedan');
    ok(a.old === '', 'com_edits: la versión anterior de su publicación, vacía');
    ok(a.rec === 'null', 'recommendations: sin la nota');
    ok(a.ops === 'confirmed:15000,confirmed:954', 'la cita y el pedido: estados y montos iguales');
    ok(sql(`select count(*) from datos_purga_pendiente('${UA}', null)`) === '0' && sql(`select count(*) from datos_purga_pendiente_hijas('${UA}')`) === '0', 'datos_purga_pendiente y datos_purga_pendiente_hijas: nada pendiente');
    for (const x of Object.values(A.T)) ok(!JSON.stringify(estado(A)).includes(x), `ningún texto suyo queda: «${x}»`);
    ok(JSON.stringify(estado(Bs)) === JSON.stringify(b0), 'la cuenta ajena, con lo mismo, queda intacta');

    // ── 3 · El panel del negocio abre la cita y el pedido sin error ──
    console.log('3 · El panel del negocio abre la cita y el pedido');
    for (const [w, h, nom] of [[1360, 900, '1360'], [390, 844, '390']]) {
      for (const [tel, url, num, cap] of [[TOMAS, `/panel/${H}/hoy?det=cita:${A.C}`, A.C, 'cita'], [DUENO_R, `/panel/${R}/hoy?det=ped:${A.P}`, A.P, 'pedido']]) {
        const p = await (await br.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', (e) => err.push(`panel ${cap} ${nom} ` + e.message));
        await entrar(p, tel);
        const r = await p.goto(B + url, { timeout: 120000 }); await p.getByText(num, { exact: false }).first().waitFor({ timeout: 60000 });
        const t = (await p.innerText('body')).replace(/\s+/g, ' ');
        ok(r.status() === 200 && !t.includes('undefined') && !Object.values(A.T).some((x) => t.includes(x)), `panel (${nom}): abre ${cap} ${num}, sin «undefined» ni sus textos`);
        await p.screenshot({ path: OUT + `phij-panel-${cap}-${nom}.png`, fullPage: true });
      }
    }

    // ── 4 · El repaso de una cuenta YA purgada con esos datos ──
    console.log('4 · El repaso de una cuenta ya purgada');
    const UC = uno(`insert into users (first_name, home_city_id, lang, is_test, status, delete_at, purged_at) values ('Cuenta borrada', 'hzl', 'es', true, 'deleted', now() - interval '40 days', now() - interval '10 days') returning id`);
    const Cs = sembrar(UC, `phc${RUN}`);
    sql(`update purga_repaso set version = repeat('0', 32), desde = null, hecho_at = null where regla = any (array['${REGLAS.join("','")}'])`);
    const hechas = () => sql(`select count(*) from purga_repaso where regla = any (array['${REGLAS.join("','")}']) and hecho_at is not null`);
    for (let i = 0; i < 8 && hechas() !== String(REGLAS.length); i++) barrido();
    ok(hechas() === String(REGLAS.length), 'el repaso llegó al final de cada regla nueva y se apagó (hecho_at)');
    const c = estado(Cs);
    ok(c.nota === 'true|nino|true' && c.ins === 'null|1|900' && c.ask === 'Cuenta borrada|20|change' && c.old === '' && c.rec === 'null' && c.msg.startsWith('client:texto: /'), 'la cuenta ya purgada: lo suyo, vacío; las filas quedan');
    ok(sql(`select count(*) from datos_purga_pendiente_hijas('${UC}')`) === '0', 'la cuenta ya purgada: nada pendiente en las reglas «por»');
    const x0 = sql(`select string_agg(xmin::text, ',' order by operation_id) from op_private where operation_id = ${Cs.CI}`) + sql(`select string_agg(xmin::text, ',' order by id) from delivery_messages where operation_id = ${Cs.PI}`);
    sql(`update purga_repaso set version = repeat('0', 32), desde = null, hecho_at = null where regla = any (array['${REGLAS.join("','")}'])`);
    for (let i = 0; i < 8 && hechas() !== String(REGLAS.length); i++) barrido();
    ok(sql(`select string_agg(xmin::text, ',' order by operation_id) from op_private where operation_id = ${Cs.CI}`) + sql(`select string_agg(xmin::text, ',' order by id) from delivery_messages where operation_id = ${Cs.PI}`) === x0, 'una segunda pasada del repaso no toca las filas (sin nada pendiente)');
    ok(JSON.stringify(estado(Bs)) === JSON.stringify(b0), 'la cuenta ajena sigue intacta después del repaso');
    ok(err.length === 0, 'sin errores en las páginas: ' + err.join(' | '));
    console.log(`OK (${n})`);
  } finally {
    // Lo que la prueba dejó abierto se cierra: la cita y el pedido de la cuenta de control no quedan vivos en el panel.
    try { sql(`update operations set status = 'cancelled', cancelled_at = now(), updated_at = now() where id in (${Bs.CI}, ${Bs.PI}) and status = 'confirmed'`); } catch (e) { console.error('no se pudo cerrar lo de la cuenta de control:', String(e.message).slice(0, 200)); }
    await br.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
