// 19 dic (C-2a · Super Admin › Colas › Cotizaciones y piezas; plan C-2a §3, §4 y §8) · Pantalla real del Super Admin con datos que crea EL SERVIDOR
// (apps/web/lib/solicitudes.ts, cargado con pruebas/lib/ts-servidor.cjs, contra la base de pruebas; se guarda y se borra al final):
//   1. El equipo ve en la cola una cotización de Auto y una pieza (número, tipo, rubro, servicio, ciudad, estado, negocios y respuestas).
//   2. Filtra por ciudad con el selector del encabezado (el de todas las colas): en otra ciudad no salen, en la suya sí.
//   3. Abre el detalle: nombre con inicial, vehículo, nota, fotos y lo que respondió el negocio; en la página NO hay teléfono, dirección, placa ni VIN.
//   4. Cierra la cotización con motivo y nota: queda cerrada para los negocios, auditada (una fila, con la nota) y avisada a la persona y al negocio.
//   5. Con el interruptor de piezas apagado el servidor niega preguntar por una pieza; encendido, la acepta.
//   6. Una cuenta que no es del equipo no entra a la pantalla.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 PRUEBAS_URL=http://localhost:3257 node pruebas/e2e/c2a-admin.cjs   (con el servidor sirviendo)
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { chromium } = require('playwright');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const B0 = ENT.B;

let fallas = 0;
const ok = (c, m) => { if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const UUID = () => require('crypto').randomUUID();
const STAFF = '5705550199';
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  const q = (t, p) => C.query(t, p);
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const tx = async (f) => { await C.query('begin'); try { const r = await f(C); await C.query('commit'); return r; } catch (e) { await C.query('rollback'); throw e; } };
  const B = { db: () => ({ query: q, connect: async () => ({ query: q, release() {} }) }), tx, txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r.ok && al) await al(c, r); return r; }) };
  const AV = { avisarNegocio: async () => {}, avisar: async () => {} };
  const CFG = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v),
    valores: async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await v1(`select cfg_int($1) as v`, [k])).v); return o; } };
  const S = cargar('apps/web/lib/solicitudes.ts', { './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts'), './urgencia-ronda': cargar('apps/web/lib/urgencia-ronda.ts', { './config': CFG }), './directorio': { slugCat: (x) => x.toLowerCase() }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './config': CFG, './db': B, './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'), './plazo-txt': cargar('apps/web/lib/plazo-txt.ts'),
    './vista-equipo': { soloLectura: () => false }, './catalogo-sub': cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': B, './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts') }),
    './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './solicitudes-comun': cargar('apps/web/lib/solicitudes-comun.ts'),
    './fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': {}, './medios': {}, './fotos-variantes': {} }),
    './lugar-auto': { lugarCita: async () => null, lugarDe: async () => ({ ok: false, msg: { es: '-', en: '-' } }), lugarMio: async () => null, entradaLugar: () => null, direccionCita: async () => null, millasCasa: () => 'null::float8' },
    './punto': { ZONA_GRADOS: 0.005 }, './avisos': AV,
  });
  const dueno = async (n) => (await v1(`select user_id::text as u from business_members where business_id = $1 and status = 'active' and kind = 'owner' order by user_id limit 1`, [n]))?.u;
  const hechos = { users: [], reqs: [], items: [] };
  let b;
  try {
    // Lo de fábrica, sin lo que la base local tenga guardado.
    for (const k of ['sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg', 'sol_pq_auto', 'sol_pz']) await q(`delete from platform_config where key = $1`, [k]);
    const usuario = async (nombre) => {
      const t = await tel.telNuevo((x, p) => v1(x, p));
      await q(`delete from otp_codes where phone = $1`, [t]);
      const id = (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Apellidosecreto', 'hzl', true) returning id::text as id`, [t, nombre])).id;
      hechos.users.push(id);
      return { id, tel: t, digitos: t.replace(/\D/g, '').slice(-10) };
    };
    const ana = await usuario('Marisol'), otra = await usuario('Nadie');
    const PLACA = 'ZQX9482', VIN = '1HGCM82633A004352';
    await q(`insert into user_vehicles (user_id, year, make, model, size, is_default, plate, vin) values ($1::uuid, 2016, 'honda', 'Civic', 'c', true, $2, null)`, [ana.id, PLACA]);
    const foto = async (u) => (await v1(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', $1::text, '/c2a-admin-' || gen_random_uuid() || '.jpg', $1::uuid, 'visible') returning id::text as id`, [u])).id;

    // El taller de cristales (semilla, Pro) para la cotización y el negocio de piezas (semilla, ficha Free) para la pieza.
    const TALLER = 'cristales-hazleton', PIEZAS = 'autopartes-yonke-el-cibaeno';
    // Sus dos servicios (la semilla no trae servicios con subcategoría): uno de cotizar en el taller de cristales (NEG-AUTO-19) y uno de piezas (NEG-AUTO-37); se retiran al terminar.
    const nuevo = async (neg, sub, nom) => { const id = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ($1, 'svc', $2::jsonb, 15000, 'cotiza', $3, true, 'live') returning id::text as id`, [neg, JSON.stringify({ es: nom, en: nom }), sub])).id; hechos.items.push(id); return id; };
    const svT = await nuevo(TALLER, 'NEG-AUTO-19', 'Prueba C-2a admin cotizar'), svP = await nuevo(PIEZAS, 'NEG-AUTO-37', 'Prueba C-2a admin piezas');
    const rq = await S.pedirPq(ana.id, { negocio: TALLER, svc: svT, negocios: [TALLER], nota: 'El parabrisas tiene una grieta larga del lado del chofer.', fotos: [await foto(ana.id)], clave: UUID(), resp: [] });
    ok(rq.ok && /^Q-/.test(rq.numero), `el servidor crea la cotización (${rq.ok ? rq.numero : rq.msg.es})`);
    const rz = await S.pedirPz(ana.id, { negocio: PIEZAS, svc: svP, negocios: [PIEZAS], pieza: 'Alternador', parte: 'AL-1234', lado: 'na', vin: VIN, nota: 'Es para el motor 1.8.', fotos: [await foto(ana.id)], clave: UUID() });
    ok(rz.ok && /^Z-/.test(rz.numero), `el servidor crea la pieza (${rz.ok ? rz.numero : rz.msg.es})`);
    if (!rq.ok || !rz.ok) throw new Error('sin datos de la prueba');
    hechos.reqs.push(rq.numero, rz.numero);
    // El negocio de la cotización responde un rango (lo que ve el equipo como «respondió»).
    await q(`update request_targets set status = 'rng', reply = '{"lo":15000,"hi":20000}'::jsonb, answered_at = now() where request_id = (select id from service_requests where number = $1) and business_id = $2`, [rq.numero, TALLER]);
    await q(`update service_requests set status = 'answered', valid_until = now() + interval '2 days' where number = $1`, [rq.numero]);

    parte('Entra el equipo');
    b = await chromium.launch();
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), err = [];
    // Lo que dice la página, menos el aviso de la base sin conexiones libres (la comparten otras corridas; no es de la pantalla).
    p.on('pageerror', (e) => { if (!/too many clients|remaining connection slots/.test(e.message)) err.push(e.message); });
    // Entrar con el código de prueba; si la base no tenía una conexión libre en ese momento (la comparten otras corridas), repite hasta 4 veces.
    const entrar = async (pg, t) => {
      for (let i = 0; i < 4; i++) {
        await pg.goto(B0 + '/entrar', { timeout: 180000 }); await q(`delete from otp_codes where phone = $1`, ['+1' + t]);
        const a = await api(pg, '/api/cuenta/codigo', { telefono: t });
        if (a && a.codigoPrueba) { const v = await api(pg, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); if (v && !v.error) return; }
        await pg.waitForTimeout(3000);
      }
      throw new Error('no se pudo entrar con ' + t);
    };
    await entrar(p, STAFF);
    await p.goto(B0 + '/admin/colas/cotizaciones', { timeout: 180000 });
    await p.getByText(rq.numero).first().waitFor({ timeout: 60000 });
    await p.waitForLoadState('networkidle').catch(() => {});
    let txt = await p.locator('body').innerText();
    ok(txt.includes(rq.numero) && txt.includes(rz.numero), 'la cola lista la cotización y la pieza');
    ok(/Cotización/.test(txt) && /Pieza/.test(txt) && /Auto/.test(txt) && /Hazleton/.test(txt), 'cada fila dice tipo, rubro y ciudad');
    ok(/1 negocio · respondieron 1/.test(txt) && /1 negocio · respondieron 0/.test(txt), 'cada fila dice a cuántos negocios fue y cuántos respondieron');
    ok(/CON RESPUESTAS/.test(txt) && /ESPERANDO/.test(txt), 'cada fila dice su estado');

    parte('Filtra por ciudad (el selector del encabezado)');
    // El selector del encabezado; si la página aún no se hidrataba o la base estaba sin conexiones libres un momento (la comparten otras corridas),
    // recarga y repite hasta 3 veces.
    const ciudad = async (n, salen) => {
      for (let i = 0; i < 3; i++) {
        try {
          await p.getByRole('button', { name: n, exact: true }).first().click({ timeout: 20000 });
          await p.waitForFunction(([num, sale]) => document.body.innerText.includes(num) === sale, [rz.numero, salen], { timeout: 25000 });
          return;
        } catch (e) { if (i === 2) throw e; await p.reload({ timeout: 90000 }); await p.waitForLoadState('networkidle').catch(() => {}); }
      }
    };
    await ciudad('Allentown', false);
    ok(!(await p.locator('body').innerText()).includes(rq.numero), 'en Allentown no salen las de Hazleton');
    await ciudad('Hazleton', true);
    ok((await p.locator('body').innerText()).includes(rq.numero), 'en Hazleton salen');
    await p.screenshot({ path: path.join(ENT.S, 'cap', 'admin-cotizaciones-lista-escritorio.png') });

    parte('Detalle de la pieza');
    await p.getByText(rz.numero).first().click();
    await p.getByText('LO QUE RESPONDIÓ CADA NEGOCIO').waitFor({ timeout: 20000 });
    txt = await p.locator('body').innerText();
    const solo = txt.replace(/\D/g, '');
    ok(/Marisol A\./.test(txt) && !/Apellidosecreto/.test(txt), 'el nombre sale con la inicial del apellido');
    ok(/2016 .*Civic/i.test(txt) && /Alternador/.test(txt) && /Es para el motor 1\.8\./.test(txt), 'sale el vehículo, la pieza y la nota');
    ok(!solo.includes(ana.digitos) && !txt.includes(ana.tel), 'no hay teléfono');
    ok(!txt.toUpperCase().includes(PLACA) && !txt.toUpperCase().includes(VIN), 'no hay placa ni VIN');
    ok(!/calle|street|avenue|dirección de|address:/i.test(txt.replace(/El equipo ve[^.]*\./i, '').replace(/Never the phone[^.]*\./i, '')), 'no hay dirección');
    ok((await p.locator('div[style*="background"]').count()) > 0 && /FOTOS/.test(txt), 'salen las fotos');
    await p.screenshot({ path: path.join(ENT.S, 'cap', 'admin-cotizaciones-detalle-escritorio.png') });
    await p.getByText('Cotizaciones y piezas', { exact: false }).first().count();
    // Volver y abrir la cotización.
    await p.getByRole('button', { name: /atrás|back/i }).first().click().catch(async () => { await p.goBack(); });
    await p.getByText(rq.numero).first().waitFor({ timeout: 20000 });
    await p.getByText(rq.numero).first().click();
    await p.getByText('LO QUE RESPONDIÓ CADA NEGOCIO').waitFor({ timeout: 20000 });
    txt = await p.locator('body').innerText();
    ok(/\$150(\.00)? – \$200(\.00)?/.test(txt), 'sale lo que respondió el negocio (el rango, con la regla única del dinero)');
    ok(!txt.toUpperCase().includes(PLACA) && !(txt.replace(/\D/g, '')).includes(ana.digitos), 'la cotización tampoco trae teléfono ni placa');

    parte('Cierra la cotización con motivo');
    const antes = Number((await v1(`select count(*)::int as n from audit_entries where action = 'solicitud.cerrar'`)).n);
    await p.getByRole('button', { name: 'Cerrar la solicitud' }).first().click();
    await p.getByText('MOTIVO PARA LA PERSONA Y LOS NEGOCIOS').waitFor({ timeout: 20000 });
    await p.screenshot({ path: path.join(ENT.S, 'cap', 'admin-cotizaciones-cerrar-escritorio.png') });
    const conf = p.getByRole('button', { name: 'Cerrar la solicitud' }).last();
    ok(await conf.isDisabled(), 'sin motivo ni nota el botón no deja cerrar');
    await p.getByText('Está repetida').first().click();
    await p.locator('textarea').first().fill('Prueba de cierre del equipo');
    await conf.click();
    // El aviso de «cerrada» dura unos segundos; si no sale, se dice qué dijo la pantalla.
    await p.getByText(/Solicitud cerrada|Request closed/).first().waitFor({ timeout: 40000 }).catch(async () => { console.log('  (pantalla: ' + (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(-400) + ')'); });
    const s1 = await v1(`select r.status, (select count(*)::int from request_targets t where t.request_id = r.id and t.status = 'closed') as cerrados, (select count(*)::int from request_targets t where t.request_id = r.id and t.status not in ('closed')) as otros from service_requests r where r.number = $1`, [rq.numero]);
    ok(s1.status === 'cancelled' && s1.cerrados === 1 && s1.otros === 0, `la solicitud queda cerrada y sus destinos también (${JSON.stringify(s1)})`);
    const vq = await S.solicitudVista(ana.id, rq.numero);
    ok(vq && vq.cierre?.por === 'equipo' && vq.cierre?.motivo === 'repetida', `la solicitud dice que la cerró el equipo y con qué motivo (${JSON.stringify(vq?.cierre)})`);
    const au = (await q(`select actor_id, target_kind, reason, after::text as a from audit_entries where action = 'solicitud.cerrar' and target_id = (select id::text from service_requests where number = $1) order by id`, [rq.numero])).rows;
    ok(au.length === 1 && au[0].target_kind === 'service_request' && /Está repetida · Prueba de cierre del equipo/.test(au[0].reason) && Number((await v1(`select count(*)::int as n from audit_entries where action = 'solicitud.cerrar'`)).n) === antes + 1, 'queda UNA fila de auditoría con el motivo y la nota');
    const dn = await dueno(TALLER);
    const avP = (await q(`select tpl, body from notifications where user_id = $1::uuid and ref_kind = 'request' and ref_id = $2 order by id`, [ana.id, rq.numero])).rows;
    ok(avP.length === 1 && avP[0].tpl === 'msg_equipo' && /cerró tu solicitud/.test(avP[0].body) && avP[0].body.includes('Está repetida'), 'se avisa a la persona con el motivo');
    const avN = dn ? (await q(`select tpl, body from notifications where user_id = $1::uuid and ref_kind = 'request' and ref_id = $2 and tpl = 'biz_msg_equipo' order by id`, [dn, rq.numero])).rows : [];
    ok(!dn || (avN.length >= 1 && /cerró la solicitud/.test(avN[0].body)), 'se avisa al negocio');
    const otraVez = await v1(`select status from service_requests where number = $1`, [rz.numero]);
    ok(otraVez.status === 'sent', 'la otra solicitud sigue abierta');
    await p.getByText(rq.numero).first().waitFor({ timeout: 20000 });
    // El número ya estaba en pantalla antes de cerrarla: lo que se espera (con tope) es que la lista diga que está cerrada.
    ok(await p.waitForFunction(() => /CERRADA/.test(document.body.innerText), null, { timeout: 20000 }).then(() => true, () => false), 'la lista la muestra cerrada');
    await p.screenshot({ path: path.join(ENT.S, 'cap', 'admin-cotizaciones-cerrada-escritorio.png') });

    parte('Lo suyo y lo vencido no se cierran');
    const staffId = (await v1(`select id::text as id from users where phone = $1`, ['+1' + STAFF])).id;
    const abrirCierre = async () => {
      await p.getByText(rz.numero).first().click();
      await p.getByText('LO QUE RESPONDIÓ CADA NEGOCIO').waitFor({ timeout: 20000 });
      await p.getByRole('button', { name: 'Cerrar la solicitud' }).first().click();
      await p.getByText('MOTIVO PARA LA PERSONA Y LOS NEGOCIOS').waitFor({ timeout: 20000 });
      await p.getByText('Está repetida').first().click();
      await p.locator('textarea').first().fill('Prueba de lo suyo y lo vencido');
    };
    const confirmar = async (re) => {
      await p.getByRole('button', { name: 'Cerrar la solicitud' }).last().click();
      return p.getByText(re).first().waitFor({ timeout: 40000 }).then(() => true, () => false);
    };
    // El negocio de la pieza pasa a ser de la persona del equipo (miembro con panel): el servidor no la deja cerrar.
    await abrirCierre();
    const mb = (await v1(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2::uuid, 'staff', 'Prueba equipo', '{ord}', 'active') returning id::text as id`, [PIEZAS, staffId])).id;
    let ok1 = false;
    try {
      ok1 = await confirmar(/va a un negocio tuyo/);
      ok(ok1 && (await v1(`select status from service_requests where number = $1`, [rz.numero])).status === 'sent', 'una solicitud que va a un negocio suyo: «lo decide otra persona del equipo» y no se cierra');
      await p.goto(B0 + '/admin/colas/cotizaciones', { timeout: 180000 });
      await p.getByText(rz.numero).first().waitFor({ timeout: 60000 });
      ok(/TUYA/.test(await p.locator('body').innerText()), 'la cola la marca como tuya');
    } finally { await q(`delete from business_members where id = $1::uuid`, [mb]); }
    // Vencida (su plazo pasó y nadie la venció todavía): no se cierra.
    const rb0 = (await v1(`select respond_by::text as r from service_requests where number = $1`, [rz.numero])).r;
    await p.reload({ timeout: 180000 }); await p.getByText(rz.numero).first().waitFor({ timeout: 60000 });
    await abrirCierre();
    await q(`update service_requests set respond_by = now() - interval '1 minute' where number = $1`, [rz.numero]);
    try {
      ok(await confirmar(/ya venció/) && (await v1(`select status from service_requests where number = $1`, [rz.numero])).status === 'sent', 'una solicitud vencida: «ya venció» y no se cierra');
    } finally { await q(`update service_requests set respond_by = $2::timestamptz where number = $1`, [rz.numero, rb0]); }

    parte('La persona ve que la cerró el equipo');
    const ctx3 = await b.newContext({ viewport: { width: 390, height: 844 } }), p3 = await ctx3.newPage();
    await entrar(p3, ana.tel.replace(/^\+1/, ''));
    await p3.goto(B0 + '/pre/' + rq.numero, { timeout: 180000 });
    await p3.getByText(/La cerró el equipo de To'Latino/).first().waitFor({ timeout: 60000 }).catch(() => {});
    const t3 = await p3.locator('body').innerText();
    ok(/La cerró el equipo de To'Latino/.test(t3) && /Motivo: Está repetida/.test(t3) && !/Ya no la necesitas/.test(t3), '/pre/Q-…: «La cerró el equipo de To\'Latino» con el motivo, no «Ya no la necesitas»');
    await p3.screenshot({ path: path.join(ENT.S, 'cap', 'pre-cerrada-por-el-equipo-movil.png') });
    await ctx3.close();

    parte('C-2b · Traslado y flota en la moderación (solo la ciudad, nunca los lugares) y ask.pq del perfil');
    const CAPS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
    const mkTr = async (numero, form, extra) => {
      const id = (await v1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by ${extra.cols}) values ($1::text, $2::text, $3::uuid, 'hzl', 'NEG-AUTO', 'auto', $4::jsonb, now() + interval '2 days' ${extra.vals}) returning id::text as id`, [numero, extra.mode, ana.id, JSON.stringify(form)])).id;
      await q(`insert into request_targets (request_id, business_id, item_id, status) values ($1::bigint, $2, $3::bigint, 'sent')`, [id, TALLER, svT]);
      hechos.reqs.push(numero);
      return id;
    };
    const nTr = 'Q-9' + String(Date.now()).slice(-8), nFl = 'Q-8' + String(Date.now()).slice(-8);
    await mkTr(nTr, { svc: { es: 'Traslado de prueba', en: 'Transport test' }, nota: 'Llevarlo a la casa nueva de mi hermano.', tr: { fecha: '2027-01-15', enc: true, rueda: false } },
      { mode: 'tr', cols: ', address_text, address_geom, tow_dest, dest_geom', vals: ", '777 Calle Secreta, 18201', st_setsrid(st_point(-75.9746, 40.9584), 4326)::geography, '888 Calle Destino, 07102', st_setsrid(st_point(-74.1724, 40.7357), 4326)::geography" });
    await mkTr(nFl, { svc: { es: 'Flota de prueba', en: 'Fleet test' }, nota: 'Revisión de toda la flota.', flota: { n: 12, tipos: ['c', 's'], cada: 'mes' } }, { mode: 'pq', cols: '', vals: '' });
    await p.goto(B0 + '/admin/colas/cotizaciones', { timeout: 180000 });
    await p.getByText(nTr).first().waitFor({ timeout: 60000 });
    txt = await p.locator('body').innerText();
    ok(txt.includes(nTr) && /Traslado/.test(txt) && txt.includes(nFl) && /Flota/.test(txt), 'la cola lista el traslado (tr) y la flota');
    ok(!/Calle Secreta|Calle Destino|18201|07102/.test(txt), 'la lista no trae ningún lugar');
    if (CAPS) await p.screenshot({ path: path.join(CAPS, 'adm-moderacion-lista.png'), fullPage: true });
    await p.getByText(nTr).first().click();
    await p.getByText('LO QUE RESPONDIÓ CADA NEGOCIO').waitFor({ timeout: 20000 });
    txt = await p.locator('body').innerText();
    ok(/FECHA DESEADA/.test(txt) && /2027-01-15/.test(txt) && /¿ENCIENDE\?\s*Sí/.test(txt) && /¿RUEDA\?\s*No/.test(txt), 'el detalle del traslado: fecha, si enciende y si rueda');
    ok(/LUGARES\s*Solo la ciudad: Hazleton/.test(txt), 'los lugares: solo la ciudad');
    ok(!/Calle Secreta|Calle Destino|18201|07102/.test(txt) && !/Llevarlo a 777/.test(txt), 'ni el texto, ni el código postal, ni los puntos de recogida y entrega');
    if (CAPS) await p.screenshot({ path: path.join(CAPS, 'adm-moderacion-traslado.png'), fullPage: true });
    await p.goto(B0 + '/admin/colas/cotizaciones', { timeout: 180000 }); await p.getByText(nFl).first().waitFor({ timeout: 60000 });
    await p.getByText(nFl).first().click();
    await p.getByText('LO QUE RESPONDIÓ CADA NEGOCIO').waitFor({ timeout: 20000 });
    txt = await p.locator('body').innerText();
    ok(/VEHÍCULOS\s*12/.test(txt) && /TIPOS\s*Carros, SUV o pickup/.test(txt) && /CADA CUÁNTO\s*Cada mes/.test(txt), 'el detalle de la flota: cuántos, tipos y cada cuánto');
    // CatalogoSub: el perfil del traslado muestra ask.pq y lo CONSERVA al guardar otro cambio.
    const perfil0 = await v1(`select family, cta, kinds, ask, biz_fields, staff_label from subcategory_profiles where subcategory_id = 'NEG-AUTO-39'`);
    try {
      await p.goto(B0 + '/admin/catalogo?s=NEG-AUTO-39', { timeout: 180000 });
      await p.getByText('Forma de cotizar: traslado').first().waitFor({ timeout: 60000 });
      ok(true, 'el perfil de Traslado muestra «Forma de cotizar: traslado» a la vista');
      if (CAPS) await p.screenshot({ path: path.join(CAPS, 'adm-catalogosub-perfil.png'), fullPage: true });
      await p.getByRole('button', { name: 'Editar cómo se comporta', exact: true }).click();
      await p.getByText('FORMA DE COTIZAR').first().waitFor({ timeout: 20000 });
      ok(await p.getByRole('button', { name: 'Traslado', exact: true }).count() > 0 && await p.getByRole('button', { name: 'Flota', exact: true }).count() > 0, 'el editor ofrece Ninguna, Flota y Traslado');
      if (CAPS) await p.screenshot({ path: path.join(CAPS, 'adm-catalogosub-editar.png'), fullPage: true });
      await p.getByRole('textbox').filter({ hasText: '' }).nth(0).waitFor().catch(() => {});
      await p.getByPlaceholder('Mecánicos').fill('Transportistas de prueba');
      await p.getByRole('button', { name: 'Guardar', exact: true }).first().click();
      await p.getByRole('textbox').last().fill('Prueba: ask.pq se conserva al guardar');
      await p.getByRole('button', { name: /^Guardar$/ }).last().click();
      await p.waitForTimeout(2500);
      const d1 = await v1(`select ask->>'pq' as pq, staff_label->>'es' as eq from subcategory_profiles where subcategory_id = 'NEG-AUTO-39'`);
      ok(d1.eq === 'Transportistas de prueba', `el guardado entró (${d1.eq})`);
      ok(d1.pq === 'traslado', `ask.pq se CONSERVA al guardar (${d1.pq})`);
    } finally {
      await q(`update subcategory_profiles set family = $1, cta = $2, kinds = $3::text[], ask = $4::jsonb, biz_fields = $5::text[], staff_label = $6::jsonb where subcategory_id = 'NEG-AUTO-39'`,
        [perfil0.family, perfil0.cta, perfil0.kinds, JSON.stringify(perfil0.ask), perfil0.biz_fields, perfil0.staff_label ? JSON.stringify(perfil0.staff_label) : null]);
    }

    parte('Interruptor de piezas');
    await q(`insert into platform_config (key, value) values ('sol_pz', to_jsonb(0)) on conflict (key) do update set value = excluded.value`);
    const off = await S.pedirPz(ana.id, { negocio: PIEZAS, svc: svP, negocios: [PIEZAS], pieza: 'Radiador', clave: UUID() });
    ok(!off.ok && /no se puede preguntar por una pieza/.test(off.msg.es), 'apagado, el servidor niega preguntar por una pieza');
    await q(`delete from platform_config where key = 'sol_pz'`);
    const on = await S.pedirPz(ana.id, { negocio: PIEZAS, svc: svP, negocios: [PIEZAS], pieza: 'Radiador', clave: UUID() });
    ok(on.ok || /ya tienes/i.test(on.msg?.es ?? ''), `encendido, el servidor la acepta o dice que ya hay una abierta (${on.ok ? on.numero : on.msg.es})`);
    if (on.ok) hechos.reqs.push(on.numero);

    parte('Quien no es del equipo');
    const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 } }), p2 = await ctx2.newPage();
    await entrar(p2, otra.tel.replace(/^\+1/, ''));
    await p2.goto(B0 + '/admin/colas/cotizaciones', { timeout: 180000 });
    await p2.waitForLoadState('networkidle').catch(() => {});
    const t2 = await p2.locator('body').innerText();
    ok(!t2.includes(rz.numero) && !/Cotizaciones y piezas/.test(t2), 'una cuenta que no es del equipo no ve la pantalla ni las solicitudes');
    ok(!err.length, `sin errores en la página (${err.join(' | ').slice(0, 200) || 'ninguno'})`);
  } finally {
    // La base queda como estaba: lo que creó la prueba se quita (la auditoría es solo inserción y se queda).
    try {
      if (hechos.reqs.length) {
        const ids = (await q(`select id from service_requests where number = any($1::text[])`, [hechos.reqs])).rows.map((x) => x.id);
        await q(`delete from request_targets where request_id = any($1::bigint[])`, [ids]);
        await q(`delete from media where owner_kind = 'request' and owner_id = any($1::text[])`, [ids.map(String)]);
        await q(`delete from service_requests where id = any($1::bigint[])`, [ids]);
      }
      if (hechos.users.length) {
        await q(`delete from notifications where user_id = any($1::uuid[])`, [hechos.users]);
        await q(`delete from media where owner_kind = 'user' and owner_id = any($1::text[])`, [hechos.users]);
        await q(`delete from user_vehicles where user_id = any($1::uuid[])`, [hechos.users]);
        await q(`delete from users where id = any($1::uuid[])`, [hechos.users]).catch(() => {});
      }
      if (hechos.items.length) await q(`update items set sell = false, removed_at = now() where id = any($1::bigint[])`, [hechos.items]);
      await q(`delete from platform_config where key = 'sol_pz'`);
    } catch (e) { console.log('  (limpieza: ' + String(e.message).slice(0, 160) + ')'); }
    if (b) await b.close().catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(fallas ? `FALLO c2a-admin (${fallas})` : 'OK c2a-admin');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('FALLO', e.message.split('\n').slice(0, 4).join(' | ')); process.exit(1); });
function parte(m) { console.log(`\n${m}`); }
