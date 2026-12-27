// 24 dic (Doctores, decisión KE) · «Pregunta el precio» de punta a punta: un servicio sugerido que «se cotiza» y uno «gratis con tu seguro», los dos sin precio, salen en la
// ficha; la reserva dice antes de confirmar que el precio se pregunta y que en la app no se cobra nada; la cita entra con total $0, sin depósito ni pago. Una consulta sugerida a
// $0 y un «gratis con tu seguro» sin seguros no salen ni se reservan aunque alguien los deje a la venta. Los límites del panel y de otras categorías: cat-abierto-precio (6 y 6b).
// Capturas (teléfono en español, computadora en inglés) en CAP_DIR.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'), { randomUUID } = require('crypto');
const { telLibre, medios, sql } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, S = 'centro-medico-quisqueya', OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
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
const AVISO = /Este servicio no tiene precio puesto\. .{3,60} te lo dice: pregúntalo antes de ir\. En la app no se cobra nada\./;

(async () => {
  const br = await chromium.launch(); let CLI, ids = [], malo = null;
  const antes = sql(`select row_to_json(h) from health_settings h where business_id = '${S}'`);
  try {
    sql(`update health_settings set insurers = '{medicaid,medicare}', uninsured = true, new_patients = true where business_id = '${S}'`);
    const sec = sql(`select section_id from items where business_id = '${S}' and module = 'svc' and sell and removed_at is null and section_id is not null order by sort, id limit 1`);
    const pon = (es, en, k, a) => { const id = sql(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, svc_attrs, duration_min, sell, status, subcategory_id) values ('${S}', 'svc', ${sec}, '{"es":"${es}","en":"${en}"}', 0, '${k}', '${JSON.stringify(a)}', 30, true, 'live', 'NEG-SALUD-01') returning id`).split('\n')[0]; ids.push(id); return id; };
    const COT = pon('Cirugía menor KE', 'Minor surgery KE', 'cotiza', {}), FRE = pon('Vacuna KE', 'Vaccine KE', 'free', { seg: ['medicaid'] }), CON = pon('Consulta sin precio KE', 'Visit no price KE', 'cons', {}), VAC = pon('Vacuna sin seguros KE', 'Vaccine no plans KE', 'free', {});
    const cc = await br.newContext(TEL); await medios(cc); const c = await cc.newPage(), tel = telLibre();
    await c.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(c, '/api/cuenta/codigo', { telefono: tel }); await api(c, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba });
    CLI = sql(`select id from users where phone = '+1${tel}'`); if (!CLI) CLI = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), 'Ana', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
    sql(`update users set first_name = coalesce(nullif(first_name, ''), 'Ana'), last_name = coalesce(nullif(last_name, ''), 'Prueba') where id = '${CLI}'`);

    console.log('1 · La ficha');
    await c.goto(B + `/n/${S}?tab=svc`); await c.getByText('Cirugía menor KE').first().waitFor({ timeout: 20000 }); let t = await texto(c);
    ok(/Cirugía menor KE.{0,120}Pregunta el precio/.test(t) && /Vacuna KE.{0,160}Pregunta/.test(t), '«se cotiza» y «gratis con tu seguro» sin precio salen con «Pregunta el precio»' + ` (${(/.{40}Cirugía menor KE.{0,300}/.exec(t) ?? [''])[0]})`);
    ok(!/Consulta sin precio KE|Vacuna sin seguros KE/.test(t), 'una consulta a $0 y un «gratis con tu seguro» sin seguros no salen');
    ok(!/\$0\b/.test(t), 'y nada dice «$0»');
    await c.getByText('Cirugía menor KE').first().scrollIntoViewIfNeeded(); await c.screenshot({ path: OUT + 'ke1-ficha-m.png' });

    // El seguro se agrega ahora: en la ficha se mira como quien todavía no dijo el suyo.
    const MED = sql(`insert into user_insurances (user_id, kind, insurer, member_last4, for_whom, is_default) values ('${CLI}', 'medicaid', 'medicaid', '1111', 'yo', false) returning id`).split('\n')[0];
    console.log('2 · La reserva, antes de confirmar');
    const PEDIR = idDe('pedirConsulta', 'consulta/acciones'), HORAS = idDe('horasDeConsulta', 'consulta/acciones');
    const dk = await br.newContext({ ...PC, storageState: await cc.storageState() }); await medios(dk); const d = await dk.newPage();
    const marca = (tx) => d.locator('[role="radio"]:visible').filter({ hasText: tx }).first();
    await d.goto(B + `/n/${S}/consulta?s=${COT}`); await marca('No tengo seguro').waitFor({ timeout: 20000 }); await marca('No tengo seguro').click(); await d.waitForTimeout(600); t = await texto(d);
    ok(AVISO.test(t) && /Pregunta el precio/.test(t) && /No se cobra nada al pedir la cita/.test(t), 'sin seguro, «se cotiza»: dice que el precio se pregunta y que en la app no se cobra nada');
    ok(/Sin seguro: pregunta el precio/.test(t) && !/consulta \$\d/.test(t), 'y no enseña el precio de la consulta general como si fuera el de este servicio');
    await marca('••• 1111').click(); await d.waitForTimeout(600); t = await texto(d); ok(AVISO.test(t) && /Pregunta tu copago/.test(t), 'con un seguro que aceptan, «se cotiza» también lo dice');
    await d.goto(B + `/n/${S}/consulta?s=${FRE}`); await marca('No tengo seguro').waitFor({ timeout: 20000 }); await marca('No tengo seguro').click(); await d.waitForTimeout(600);
    ok(AVISO.test(await texto(d)), 'sin seguro, «gratis con tu seguro»: igual');
    await d.screenshot({ path: OUT + 'ke2-reserva-d.png', fullPage: true });
    await marca('••• 1111').click(); await d.waitForTimeout(600); t = await texto(d);
    ok(!AVISO.test(t) && /Sin costo/.test(t), 'con el seguro que marcó: «Sin costo», sin ese aviso');
    for (const id of [CON, VAC]) { await d.goto(B + `/n/${S}/consulta?s=${id}`); await d.waitForLoadState('networkidle').catch(() => {}); ok(!/Consulta sin precio KE|Vacuna sin seguros KE/.test(await texto(d)), 'lo que no sale tampoco se reserva por su enlace'); }

    // En el teléfono son tres pasos: el aviso está en el último, junto al botón que manda la cita.
    await c.goto(B + `/n/${S}/consulta?s=${COT}`); const mk = c.locator('[role="radio"]:visible').filter({ hasText: 'No tengo seguro' }).first(); await mk.waitFor({ timeout: 20000 }); await mk.click();
    await c.getByText('Para mí', { exact: true }).locator('visible=true').first().click(); const sig = () => c.getByRole('button', { name: /^Continuar$/ }).locator('visible=true').last().click();
    await sig(); for (let k = 1; k < 14; k++) { const h = c.locator('[role="radio"]:not([aria-disabled="true"]):visible').filter({ hasText: /^\s*\d{1,2}:\d{2} (AM|PM)\s*$/ }); await c.waitForTimeout(1200); if (await h.count()) { await h.first().click(); break; } const nx = c.getByText(/Ver el siguiente día libre/).locator('visible=true'); if (await nx.count()) await nx.first().click(); }
    await sig(); await c.getByText('CÓMO SE PAGA').locator('visible=true').first().waitFor({ timeout: 10000 }); ok(AVISO.test(await texto(c)), 'en el teléfono, en el paso de revisar y enviar, también');
    await c.locator('[data-pieza="precio-se-pregunta"]:visible').first().scrollIntoViewIfNeeded(); await c.screenshot({ path: OUT + 'ke5-revisar-m.png' });

    console.log('3 · Lo que guarda el servidor');
    await c.goto(B + `/n/${S}/consulta?s=${COT}`); await c.locator('[role="radio"]:visible').first().waitFor({ timeout: 20000 });
    let dia = 1; const pedir = async (svc, seg) => { for (; dia < 14; dia++) { const H = await accion(c, HORAS, [S, COT, 'any', dia]), h = H?.sl?.find((z) => z.free); if (h) return accion(c, PEDIR, [S, { svc, con: 'any', i: dia, m: h.m, para: 'yo', why: null, nota: '', clave: randomUUID(), seg }]); } throw new Error('sin horas libres'); };
    let r = await pedir(COT, 'none'); ok(r?.ok === true, 'la cita de «se cotiza» entra' + (r?.ok ? '' : ' ' + JSON.stringify(r)));
    ok(sql(`select total_cents || '|' || deposit_cents || '|' || pay_mode || '|' || (details->'precio'->>'es') || '|' || (select count(*) from payments p where p.operation_id = o.id) from operations o where number = '${r.numero}'`) === '0|0|local|Pregunta el precio · SE COTIZA EN LA CITA|0', 'total $0, sin depósito ni pago, y guarda «Pregunta el precio»');
    await c.goto(B + `/cita/${r.numero}`); await c.getByText(/Pregunta el precio/).first().waitFor({ timeout: 20000 }); ok(!/\$0\b/.test(await texto(c)), 'su cita dice «Pregunta el precio», nunca «$0»'); await c.screenshot({ path: OUT + 'ke3-cita-m.png', fullPage: true });
    r = await pedir(FRE, 'none'); ok(r?.ok === true, 'la de «gratis con tu seguro», sin seguro, entra');
    r = await pedir(CON, MED); ok(r?.ok === false, 'el servidor rechaza una consulta a $0'); r = await pedir(VAC, MED); ok(r?.ok === false, 'y un «gratis con tu seguro» sin seguros');

    console.log('4 · En inglés');
    sql(`update users set lang = 'en' where id = '${CLI}'`); await dk.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    await d.goto(B + `/n/${S}/consulta?s=${COT}`); await marca('No insurance').waitFor({ timeout: 20000 }); await marca('No insurance').click(); await d.waitForTimeout(600); t = await texto(d);
    ok(/This service has no price set\. .{3,60} tells you: ask before you go\. Nothing is charged in the app\./.test(t), 'el aviso, en inglés'); await d.screenshot({ path: OUT + 'ke4-reserva-en-d.png', fullPage: true });
  } catch (e) { malo = e; } finally {
    if (CLI) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${CLI}' and status in ('pending', 'confirmed')`);
    if (ids.length) sql(`update items set removed_at = now(), sell = false where id in (${ids.join(',')})`);
    if (antes) sql(`update health_settings h set insurers = x.insurers, uninsured = x.uninsured, new_patients = x.new_patients from jsonb_populate_record(null::health_settings, '${antes.replace(/'/g, "''")}'::jsonb) x where h.business_id = '${S}'`);
    await br.close();
  }
  if (malo) throw malo; console.log('doc-sin-precio OK');
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
