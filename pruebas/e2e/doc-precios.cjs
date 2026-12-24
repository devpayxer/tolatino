// 23 dic (Doctores · DO-1, docs/diseno/plan/doctores-do1.md; decisión GL) · Precios y promesas de un consultorio, con el servidor real:
//   1. Ningún seguro produce «$0» ni «no pagas»; «gratis con tu seguro» lo dice el consultorio y lo confirma él.  2. «Gratis» solo con su marca.
//   3. Sin precio puesto no sale un número: «Pregunta el precio».  4. Con un seguro que no aceptan, el servidor pide elegir el precio sin seguro.
//   5. Donde no atienden sin seguro, rechaza siempre.  6. Aunque confirme solo, una cita con seguro espera al consultorio.  7. La cita 11 del mes entra en Free.
//   8. Publicar con dos seguros y $120 los enseña en la ficha; sin tocar nada no hay seguros ni precio.  9. Guardar otra cosa sin precio puesto no inventa uno ni
//   borra lo demás.  10. Ningún pago en una cita de Doctores.  11. En la reserva se puede cambiar de seguro y elegir «No tengo seguro» (S10).
//   12. La migración 1070, dos veces, pasa a la herramienta lo que dijeron los publicados antes.
// Capturas (teléfono y computadora, español e inglés) en CAP_DIR.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { execSync } = require('child_process'), { randomUUID } = require('crypto');
const { telLibre, medios, sql } = require('../lib/negocio-nuevo.cjs');
const { hastaD1 } = require('../lib/alta-hasta-d1.cjs');
const B = ENT.B, S = 'centro-medico-quisqueya', FP = ENT.rec('fotos') + '/', OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && JSON.stringify(v).includes(archivo));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, PC = { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const verV = async (l) => { for (let i = 0; i < 60; i++) { if (await vis(l)) return true; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const pon = (o) => sql(`update health_settings set ${o} where business_id = '${S}'`);
const nuevos = [];

(async () => {
  const br = await chromium.launch();
  const antes = { h: sql(`select row_to_json(h) from health_settings h where business_id = '${S}'`), auto: sql(`select auto_approve from booking_policies where business_id = '${S}'`), plan: sql(`select coalesce((select plan from business_stats_cache where business_id = '${S}'), 'free')`), attrs: sql(`select category_attrs from businesses where id = '${S}'`) };
  let CLI, metidas = [];
  try {
    const cc = await br.newContext(TEL); await medios(cc); const c = await cc.newPage(), telC = telLibre(); await entrar(c, telC);
    CLI = sql(`select id from users where phone = '+1${telC}'`); if (!CLI) CLI = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${telC}', now(), 'Ana', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
    sql(`update users set first_name = coalesce(nullif(first_name, ''), 'Ana'), last_name = coalesce(nullif(last_name, ''), 'Prueba') where id = '${CLI}'`);
    const seg = (kind, ins, last, pri = false, para = 'yo') => sql(`insert into user_insurances (user_id, kind, insurer, member_last4, for_whom, is_default) values ('${CLI}', '${kind}', '${ins}', '${last}', '${para}', ${pri}) returning id`).split('\n')[0];
    const MED = seg('medicaid', 'medicaid', '1111', true), CIG = seg('priv', 'cigna', '2222'), CHIP = seg('chip', 'chip', '3333', false, 'hijo');
    pon(`insurers = '{medicaid,medicare,chip,highmark}', uninsured = true, cash_cents = 8500, new_patients = true`);
    sql(`insert into booking_policies (business_id, auto_approve) values ('${S}', true) on conflict (business_id) do update set auto_approve = true`);
    const SV = (k) => sql(`select id from items where business_id = '${S}' and module = 'svc' and svc_kind = '${k}' and removed_at is null and sell and status = 'live' order by sort, id limit 1`), CONS = SV('cons');

    console.log('1 a 3 · Lo que dice la ficha');
    await c.goto(B + `/n/${S}?tab=svc`); await c.getByText(/Aceptan tu Medicaid/).first().waitFor({ timeout: 20000 });
    let t = await texto(c);
    ok(/Aceptan tu Medicaid[^·]*· pregunta tu copago/.test(t) && !/\$0\b|no pagas/i.test(t), 'con Medicaid: «pregunta tu copago», sin «$0» ni «no pagas»');
    ok(/Pregunta tu copago/.test(t) && /SIN SEGURO \$85/.test(t) && /Sin costo/.test(t) && /CONFÍRMALO ANTES DE IR/.test(t), 'la consulta dice el copago y el precio sin seguro; «gratis con tu seguro» lo confirma el consultorio');
    ok(!/\bGratis\b/.test(t.replace(/GRATIS CON TU SEGURO|gratis con tu seguro|Gratis con (tu seguro|Medicaid)[^.]*/gi, '')), '«Gratis» no sale en un servicio que el consultorio no marcó gratis');
    await c.screenshot({ path: OUT + 'doc1-ficha-medicaid-m.png', fullPage: true });
    ok(!/Vacunas[^$]{0,80}\$85/.test(t), 'una vacuna no toma el precio de la consulta');
    pon(`cash_cents = null`); sql(`update user_insurances set is_default = (id = '${CIG}') where user_id = '${CLI}'`);
    await c.goto(B + `/n/${S}?tab=svc`); await c.getByText(/No aceptan Cigna/).first().waitFor({ timeout: 20000 }); t = await texto(c);
    ok(/Pregunta el precio/.test(t) && !/No aceptan Cigna · sin seguro \$/.test(t), 'sin precio puesto: «Pregunta el precio», sin número');
    await c.screenshot({ path: OUT + 'doc2-sin-precio-m.png', fullPage: true });
    pon(`cash_cents = 8500`); sql(`update user_insurances set is_default = (id = '${MED}') where user_id = '${CLI}'`);

    console.log('4 a 6 y 10 · Lo que decide el servidor');
    const PEDIR = idDe('pedirConsulta', 'consulta/acciones'), HORAS = idDe('horasDeConsulta', 'consulta/acciones');
    await c.goto(B + `/n/${S}/consulta?s=${CONS}`); await c.getByText('TU SEGURO', { exact: true }).first().waitFor({ timeout: 20000 });
    let dia = 1;
    const pedir = async (x) => {
      for (; dia < 14; dia++) { const H = await accion(c, HORAS, [S, CONS, 'any', dia]), h = H?.sl?.find((z) => z.free); if (h) return accion(c, PEDIR, [S, { svc: CONS, con: 'any', i: dia, m: h.m, para: 'yo', why: null, nota: '', clave: randomUUID(), ...x }]); }
      throw new Error('sin horas libres');
    };
    const limpiar = () => sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${CLI}' and status in ('pending', 'confirmed')`);
    let r = await pedir({ seg: CIG });
    ok(r?.ok === false && r.seguro === true && /precio sin seguro/.test(r.msg.es), 'un seguro que no aceptan, sin elegir: el servidor no manda la cita');
    r = await pedir({ seg: CIG, pagoSin: true });
    ok(r?.ok === true && sql(`select (details->'seguro'->>'acepta') || '|' || (details->'seguro'->>'pagoSin') || '|' || total_cents from operations where number = '${r.numero}'`) === 'false|true|8500', 'eligiendo el precio sin seguro, entra con $85');
    limpiar(); pon(`uninsured = false`);
    for (const [q, x] of [['sin seguro', { seg: 'none' }], ['uno que no aceptan', { seg: CIG }], ['uno que no aceptan, con la marca puesta', { seg: CIG, pagoSin: true }]]) { r = await pedir(x); ok(r?.ok === false && /no atiende sin seguro/.test(r.msg.es), `no atienden sin seguro: rechaza ${q}`); }
    pon(`uninsured = true`);
    r = await pedir({ seg: MED }); const n1 = r?.numero;
    ok(r?.ok === true && r.st === 'pend' && sql(`select status || '|' || total_cents || '|' || deposit_cents || '|' || (free_quota_month is null)::text from operations where number = '${n1}'`) === 'pending|0|0|true', 'confirma solo y Medicaid aceptado: la cita espera al consultorio');
    ok(sql(`select count(*) from payments where operation_id = (select id from operations where number = '${n1}')`) === '0', 'ningún pago en la cita');
    await c.goto(B + `/cita/${n1}`); await c.getByText(/Revisan tu seguro/).first().waitFor({ timeout: 20000 }); t = await texto(c);
    ok(!/\$0\b|no pagas/i.test(t), '«Tu cita» tampoco promete $0'); await c.screenshot({ path: OUT + 'doc3-cita-pendiente-m.png', fullPage: true });
    // El consultorio dice que no acepta ese seguro: seguir sin seguro solo donde atienden sin seguro (también si la pantalla es vieja).
    const segNo = (u) => { sql(`update operations set status_detail = 'seg', respond_by = now() + interval '2 hours' where number = '${n1}'`); pon(`uninsured = ${u}`); };
    segNo(true); await c.goto(B + `/cita/${n1}`); const seguir = c.getByRole('button', { name: /Seguir sin seguro · \$85/ }).first(); await seguir.waitFor({ timeout: 20000 });
    segNo(false); await seguir.click(); await c.getByText(/Aquí no atienden sin seguro/).first().waitFor({ timeout: 20000 });
    ok(sql(`select status || '|' || status_detail from operations where number = '${n1}'`) === 'pending|seg', 'no atienden sin seguro: «Seguir sin seguro» no confirma la cita');
    await c.goto(B + `/cita/${n1}`); await c.getByText(/Aquí no atienden sin seguro/).first().waitFor({ timeout: 20000 });
    ok(await c.getByRole('button', { name: /Seguir sin seguro/ }).count() === 0, 'y su cita no ofrece ese botón'); pon(`uninsured = true`);
    limpiar(); r = await pedir({ seg: 'none' }); ok(r?.ok === true && r.st === 'ok', 'sin seguro no hay nada que revisar: se confirma al instante' + (r?.st === 'ok' ? '' : ' ' + JSON.stringify(r))); limpiar();

    console.log('7 · Sin tope de citas en Free');
    sql(`update business_stats_cache set plan = 'free' where business_id = '${S}'`);
    const cap = Number(sql(`select cfg_int('free_ops_cap')`)); // de otra persona: el tope por persona (0720) lo prueba tope-persona
    metidas = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, deposit_cents, pay_mode, sent_at, cancelled_at, cancelled_by, client_key, is_test, free_quota_month)
      select 'C-' || nextval('operations_appt_seq'), 'appointment', b.city_id, b.id, (select id from users where is_test and id <> '${CLI}' order by created_at, id limit 1), 'cancelled', '{}'::jsonb, 0, 0, 0, 'local', now(), now(), 'system', gen_random_uuid(), true, to_char(now() at time zone ci.timezone, 'YYYY-MM') from businesses b join cities ci on ci.id = b.city_id, generate_series(1, ${cap}) where b.id = '${S}' returning id`).split('\n').filter((x) => /^\d+$/.test(x));
    r = await pedir({ seg: 'none' }); ok(r?.ok === true, `con ${cap} del mes ya usadas, la siguiente cita entra`); limpiar();

    console.log('11 · Cambiar de seguro en la reserva');
    await c.goto(B + `/n/${S}/consulta?s=${CONS}`); await c.getByText('TU SEGURO', { exact: true }).first().waitFor({ timeout: 20000 });
    const marca = (tx) => c.locator('[role="radio"]').filter({ hasText: tx }).first();
    ok(await marca('••• 1111').getAttribute('aria-checked') === 'true', 'empieza con el principal');
    await clic(marca('••• 3333')); await c.waitForTimeout(600); ok(await marca('••• 3333').getAttribute('aria-checked') === 'true', 'el CHIP del hijo queda elegido');
    await clic(marca('No tengo seguro')); await c.waitForTimeout(600); ok(await marca('No tengo seguro').getAttribute('aria-checked') === 'true', '«No tengo seguro» queda elegido');
    await clic(marca('••• 2222')); await verV(c.getByText(/Pagar el precio sin seguro/)); await c.screenshot({ path: OUT + 'doc4-no-aceptan-m.png', fullPage: true });
    ok(true, 'con Cigna ofrece pagar el precio sin seguro o buscar otro consultorio');
    const ce = await br.newContext({ ...PC, storageState: await cc.storageState() }); await medios(ce); const d = await ce.newPage();
    await ce.addCookies([{ name: 'tl_lang', value: 'en', url: B }]).catch(() => {});
    sql(`update users set lang = 'en' where id = '${CLI}'`);
    await d.goto(B + `/n/${S}/consulta?s=${CONS}`); await d.waitForLoadState('networkidle').catch(() => {}); await d.screenshot({ path: OUT + 'doc5-consulta-en-d.png', fullPage: true });
    await d.goto(B + `/n/${S}?tab=svc`); await d.waitForLoadState('networkidle').catch(() => {}); await d.screenshot({ path: OUT + 'doc6-ficha-en-d.png', fullPage: true });

    console.log('8 y 9 · Publicar un consultorio');
    // Publica por la pantalla (el alta real); `respuestas`, lo que toca en las preguntas de Doctores.
    const publicar = async (respuestas = []) => {
      const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage(), tel = telLibre();
      await hastaD1(p, B, tel, 'Doctores y Medicina', ['Medicina general'], `Consultorio DP ${tel.slice(-4)}`, respuestas);
      await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 });
      const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill('412 N Wyoming St');
      await p.waitForTimeout(500); await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
      await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
      await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(1200);
      await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA').first().waitFor({ timeout: 25000 });
      const id = sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`); nuevos.push(id); return { p, id };
    };
    const herr = (id) => sql(`select array_to_string(insurers, ',') || '|' || coalesce(cash_cents::text, 'sin precio') || '|' || uninsured from health_settings where business_id = '${id}'`);
    // De «Sin precio» a $20 y de $5 en $5 hasta $120: 21 toques.
    const w = await publicar(['Medicaid', 'Highmark', async (p) => { await p.screenshot({ path: OUT + 'doc8-alta-m.png' }); for (let i = 0; i < 21; i++) await p.getByRole('button', { name: '+', exact: true }).first().click(); }]);
    ok(herr(w.id) === 'medicaid,highmark|12000|true', 'publicado con Medicaid, Highmark y $120: su herramienta lo tiene');
    // Los servicios del alta de Doctores son filas de verdad cuando se cargue su catálogo (DO-2): aquí se le pone uno para abrir la ficha.
    const consulta = (id) => sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, status) values ('${id}', 'svc', '{"es":"Consulta DP","en":"Visit DP"}', 12000, 'cons', 30, true, 'live')`);
    consulta(w.id);
    await c.goto(B + `/n/${w.id}`); await c.waitForLoadState('networkidle').catch(() => {}); t = await texto(c); ok(/Medicaid/.test(t) && /Highmark/.test(t), 'y su ficha enseña los dos seguros');
    ok(/seguro/.test(sql(`select array_to_string(filter_values, ',') from businesses where id = '${w.id}'`)), 'y sale en el filtro «Acepta seguro»');
    const v = await publicar(), idV = v.id;
    ok(herr(idV) === '|sin precio|true', 'publicado sin tocar nada: sin seguros marcados ni precio inventado');
    const GUARDAR = idDe('saludGuardar', 'acciones-salud-pro');
    await v.p.goto(B + `/panel/${idV}/vendes/herramienta`); await v.p.getByText('Pacientes nuevos').first().waitFor({ timeout: 20000 }).catch(() => {});
    const attrs0 = Number(sql(`select count(*) from businesses, jsonb_object_keys(category_attrs) where id = '${idV}'`));
    r = await accion(v.p, GUARDAR, [idV, { interp: true }]);
    ok(r?.ok === true && Number(sql(`select count(*) from businesses, jsonb_object_keys(category_attrs) where id = '${idV}'`)) >= attrs0 && attrs0 > 0 && sql(`select coalesce(cash_cents::text, 'sin precio') || '|' || interp from health_settings where business_id = '${idV}'`) === 'sin precio|true', 'guardar otra cosa sin precio no inventa el precio ni borra lo demás');
    await v.p.goto(B + `/panel/${idV}/vendes/herramienta`); await v.p.waitForLoadState('networkidle').catch(() => {}); await v.p.screenshot({ path: OUT + 'doc7-panel-herramienta-m.png', fullPage: true });
    r = await accion(v.p, GUARDAR, [idV, { cash: 12000, ins: ['medicaid', 'highmark'] }]);
    consulta(idV); await c.goto(B + `/n/${idV}`); await c.waitForLoadState('networkidle').catch(() => {}); t = await texto(c); ok(r?.ok === true && /\$120/.test(t), 'puesto en el panel, $120 sale en su ficha');
    r = await accion(v.p, GUARDAR, [idV, { cash: null }]); ok(r?.ok === true && sql(`select cash_cents is null from health_settings where business_id = '${idV}'`) === 't', 'y lo puede quitar');

    // KE · quitar un seguro lo quita de «gratis con tu seguro»: sin ninguno y sin precio, el sugerido deja de salir.
    const KE = sql(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, duration_min, sell, status, subcategory_id) values ('${idV}', 'svc', '{"es":"Vacuna KE2","en":"Vaccine KE2"}', 0, 'free', '{"seg":["medicaid","highmark"]}', 30, true, 'live', 'NEG-SALUD-01') returning id`).split('\n')[0];
    const ve = async () => { await c.goto(B + `/n/${idV}?tab=svc`); await c.waitForLoadState('networkidle').catch(() => {}); return /Vacuna KE2/.test(await texto(c)); };
    r = await accion(v.p, GUARDAR, [idV, { ins: ['medicaid'] }]); ok(r?.ok === true && sql(`select svc_attrs->>'seg' from items where id = ${KE}`) === '["medicaid"]' && await ve(), 'deja de aceptar uno: el servicio conserva el otro y sigue saliendo');
    r = await accion(v.p, GUARDAR, [idV, { ins: [], sin: true }]); ok(r?.ok === true && sql(`select svc_attrs->>'seg' from items where id = ${KE}`) === '[]' && !(await ve()), 'sin ninguno, «gratis con tu seguro» sin precio deja de salir');

    console.log('12 · La migración 1070');
    const SQL = fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/migrations/1070_salud_precio_declarado.sql'), 'utf8'), correr = () => execSync(`docker exec -i ${ENT.DB} psql -q -v ON_ERROR_STOP=1 -U tolatino -d tolatino`, { input: SQL, stdio: ['pipe', 'pipe', 'pipe'] });
    const caso = (tool) => { sql(`delete from health_settings where business_id = '${idV}'`); sql(`update businesses set category_attrs = jsonb_set(category_attrs, '{onb,tool}', '${JSON.stringify(tool)}'::jsonb) where id = '${idV}'`); correr(); correr(); return sql(`select array_to_string(insurers, ',') || '|' || coalesce(cash_cents::text, '-') || '|' || tele from health_settings where business_id = '${idV}'`); };
    ok(caso({ ins: ['medicaid', 'highmark', 'no-existe'], cash: 120, sin: true, tele: true }) === 'medicaid,highmark|12000|true', 'lo que dijo al publicar pasa a su herramienta (solo seguros del catálogo)');
    ok(caso({ ins: ['medicaid', 'medicare'], cash: 85, sin: true, tele: false }) === '|-|false', 'lo que venía marcado de fábrica no se da por dicho');
    ok(caso({ ins: 'x', cash: '7;' }) === '|-|false', 'un dato raro no tumba la migración');
    ok(!/tarjeta|15 minutos/.test(sql(`select body from notif_templates where key = 'sal_cita_rec'`)), 'el recordatorio no dice qué llevar');
  } finally {
    if (CLI) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${CLI}' and status in ('pending', 'confirmed')`);
    if (metidas.length) sql(`update operations set free_quota_month = null where id in (${metidas.join(',')})`);
    const h = JSON.parse(antes.h); pon(`insurers = '{${h.insurers.join(',')}}', uninsured = ${h.uninsured}, cash_cents = ${h.cash_cents ?? 'null'}, new_patients = ${h.new_patients}`);
    sql(antes.auto ? `update booking_policies set auto_approve = ${antes.auto === 't'} where business_id = '${S}'` : `delete from booking_policies where business_id = '${S}'`); sql(`update business_stats_cache set plan = '${antes.plan}' where business_id = '${S}'`);
    for (const n of nuevos) sql(`update businesses set status = 'closed' where id = '${n}'`);
    await br.close();
  }
  console.log('doc-precios ✓');
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
