const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, T = 'taller-hermanos-pena', H = 'plomeria-rodriguez', FOTO = ENT.rec('fotos') + '/portada.jpg';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const espera = async (f, v) => { for (let i = 0; i < 40; i++) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
const MARISOL = "(select id from users where phone = '+15705550122')";
const det = (n) => sql(`select status || '|' || coalesce(status_detail, '') from operations where number = '${n}'`);
const crear = (biz, svcId, sub, details, dur) => {
  const n = 'C-' + sql(`select nextval('operations_appt_seq')`);
  sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       select '${n}', 'appointment', 'hzl', '${biz}', ${MARISOL}, (select id from business_members where business_id = '${biz}' and kind = 'owner'), 'confirmed', date_trunc('hour', now()), ${dur}, '${JSON.stringify({ ...details, svcId: String(svcId) })}'::jsonb, ${sub}, ${sub}, 0, 'local', now(), now(), gen_random_uuid(), true`);
  return n;
};
const limpiar = () => sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = ${MARISOL} and business_id in ('${T}','${H}') and status in ('pending', 'change_proposed', 'confirmed')`);
const foto = async (p, boton) => { const fc = p.waitForEvent('filechooser'); await clic(boton); await (await fc).setFiles(FOTO); };
(async () => {
  for (const x of ['plomeria-rodriguez']) { sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ('${x}', 'acct_sim_${x}', 'enabled', true, true, '[]'::jsonb, '7788', true) on conflict (business_id) do nothing`); sql(`insert into delivery_settings (business_id, pay_card) values ('${x}', true) on conflict (business_id) do update set pay_card = true`); }
  limpiar();
  // 9b-3 · La plomería aprueba con SU tarjeta: en una base nueva y barajada Marisol no tenía ninguna y «Aprobar» no se encendía.
  require('../lib/negocio-nuevo.cjs').tarjeta('5705550122');
  // 9b-1 · El servicio por su nombre (antes los ids 80 y 229 de una base vieja: en una base nueva son otros servicios de otros negocios).
  const SVC = (biz, es) => sql(`select id from items where business_id = '${biz}' and name->>'es' = '${es}' and removed_at is null order by id limit 1`);
  const A = crear(T, SVC(T, 'Diagnóstico con escáner'), 8900, { rubro: 'auto', svc: { es: 'Diagnóstico con escáner', en: 'Scan diagnosis' }, veh: { t: '2016 honda CR-V', size: 's', mi: 84200 }, w: 'deja', luces: ['abs'], piezas: true }, 30);
  const C = crear(H, SVC(H, 'Visita y diagnóstico'), 8900, { rubro: 'hogar', svc: { es: 'Visita y diagnóstico', en: 'Visit and diagnosis' }, casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 0, area: 'bano', acceso: 'casa' }, 120);
  sql(`update operations set details = jsonb_set(details, '{win}', to_jsonb((extract(hour from scheduled_at at time zone 'America/New_York') * 60 + 120)::int)) where number = '${C}'`);
  const b = await chromium.launch(); const err = [];
  const m = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); globalThis.__p = [m]; await entrar(m, '5705550122');
  m.on('pageerror', e => err.push(e.message)); m.on('console', x => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push('console ' + x.text()); });
  const d = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); globalThis.__p.push(d); d.on('pageerror', e => err.push('panel ' + e.message)); await entrar(d, '5705550211');
  const dt = d.locator('[data-screen-label="Panel v2 · detalle"]');
  // ── Taller (sin tarjeta): diagnóstico → estimado de frenos → aprueba 3 de 4 → algo más (no) → lo final baja → recoge ──
  await d.goto(B + `/panel/${T}/hoy?det=cita:${A}`); await clic(dt.getByRole('button', { name: 'Recibí el carro' }));
  ok(await espera(() => det(A), 'confirmed|in') === 'confirmed|in', 'recibido');
  await d.goto(B + `/panel/${T}/hoy?det=cita:${A}`);
  ok(!(await vis(dt.getByRole('button', { name: 'Empezar', exact: true }))), 'diagnóstico: no hay «Empezar» sin estimado');
  await clic(dt.getByRole('button', { name: 'Armar el estimado' }));
  await clic(dt.getByRole('button', { name: 'Frenos', exact: true }));
  await clic(dt.getByText('Pastillas delanteras', { exact: true }));
  await foto(d, dt.getByText('Tomar o subir foto'));
  await dt.locator('[aria-label="Quitar"]').first().waitFor({ state: 'attached', timeout: 1000 }).catch(() => {});
  await clic(dt.getByRole('button', { name: 'Frenos', exact: true })); await clic(dt.getByText('Discos delanteros (2)', { exact: true }));
  await foto(d, dt.getByText('Tomar o subir foto'));
  await clic(dt.getByRole('button', { name: 'Frenos', exact: true })); await clic(dt.getByText('Líquido de frenos', { exact: true }));
  await clic(dt.getByRole('button', { name: 'Frenos', exact: true })); await clic(dt.getByText('Pastillas traseras', { exact: true }));
  await d.waitForTimeout(400);
  await d.screenshot({ path: OUT + 'h1-panel-armar-d.png', fullPage: true });
  await clic(dt.getByRole('button', { name: 'Mandar al cliente' }));
  ok(await espera(() => det(A), 'confirmed|est') === 'confirmed|est', 'estimado mandado → espera su OK');
  ok(sql(`select count(*) || '|' || sum(line_total_cents) from estimate_lines l join operations o on o.id = l.operation_id where o.number = '${A}'`) === '4|' + sql(`select sum(parts_cents + round(labor_hours * 9500) + round(parts_cents * 0.06)) from estimate_lines l join operations o on o.id = l.operation_id where o.number = '${A}'`), 'montos derivados por la base: piezas + horas × $95 + 6 % de piezas');
  ok(sql(`select count(*) from media x join estimate_lines l on x.owner_kind = 'estimate_line' and x.owner_id = l.id::text join operations o on o.id = l.operation_id where o.number = '${A}'`) === '2', 'las 2 líneas «necesario ahora» llevan su foto');
  ok(sql(`select count(*) from notifications where tpl = 'est_listo' and ref_id = '${A}'`) === '1', 'aviso: tu estimado está listo');
  await m.goto(B + `/cita/${A}`); await m.getByText('Revisa lo que encontraron').first().waitFor();
  await m.screenshot({ path: OUT + 'h2-cliente-estimado-m.png', fullPage: true });
  await clic(m.getByRole('checkbox', { name: /Líquido de frenos/ }));
  ok(!!(await vis(m.getByRole('button', { name: /Aprobar 3 arreglos/ }))), 'cliente marca 3 de 4 (las 2 necesarias vienen marcadas)');
  await clic(m.getByRole('button', { name: /Aprobar 3 arreglos/ }));
  ok(await espera(() => det(A), 'confirmed|work') === 'confirmed|work', 'aprobó → trabajando');
  ok(sql(`select string_agg(coalesce(decision, '-'), ',' order by sort) from estimate_lines l join operations o on o.id = l.operation_id where o.number = '${A}'`) === 'ok,ok,ok,no', 'decisiones línea por línea guardadas');
  ok(sql(`select count(*) from payments p join operations o on o.id = p.operation_id where o.number = '${A}'`) === '0', 'taller sin cobro en la app: nada retenido');
  // Algo más → No
  await d.goto(B + `/panel/${T}/hoy?det=cita:${A}`); await clic(dt.getByRole('button', { name: 'Encontré algo más' }));
  await clic(dt.getByRole('button', { name: 'Frenos', exact: true })); await clic(dt.getByText('Manguera de freno delantera', { exact: true }));
  await foto(d, dt.getByText('Tomar o subir foto')); await d.waitForTimeout(500);
  await clic(dt.getByRole('button', { name: 'Preguntarle' }));
  ok(await espera(() => det(A), 'confirmed|xtra') === 'confirmed|xtra', 'algo más → paró hasta que decida');
  await m.goto(B + `/cita/${A}`); await m.getByText('ALGO MÁS · TU OK').first().waitFor();
  await m.screenshot({ path: OUT + 'h3-cliente-algo-mas-m.png', fullPage: true });
  await clic(m.getByRole('button', { name: 'No, déjalo así' }));
  ok(await espera(() => det(A), 'confirmed|work') === 'confirmed|work', 'no lo aprobó → sigue trabajando sin eso');
  // Lo final: las pastillas salen $10 más baratas
  const pads = sql(`select l.id || '|' || l.line_total_cents from estimate_lines l join operations o on o.id = l.operation_id where o.number = '${A}' and l.title->>'es' = 'Pastillas delanteras'`).split('|');
  await d.goto(B + `/panel/${T}/hoy?det=cita:${A}`); await clic(dt.getByRole('button', { name: /^Lo final/ }));
  // 24 dic · Borrar el monto no es $0: se pide.
  const campo = dt.getByLabel(/^PASTILLAS DELANTERAS/); await campo.fill(''); await dt.getByText('Si no la cobras, pon 0.').waitFor(); ok(await dt.getByRole('button', { name: 'Guardar lo final' }).isDisabled(), 'con el monto borrado no deja guardar');
  await campo.fill('89..5'); await dt.getByText(/Ese número no se entiende/).filter({ visible: true }).first().waitFor(); ok(await dt.getByRole('button', { name: 'Guardar lo final' }).isDisabled() && sql(`select final_cents is null from estimate_lines where id = ${pads[0]}`) === 't', '«89..5» no se guarda como $0: dice qué corregir');
  await campo.fill(String((Number(pads[1]) - 1000) / 100));
  await clic(dt.getByRole('button', { name: 'Guardar lo final' }));
  ok(await espera(() => sql(`select final_cents from estimate_lines where id = ${pads[0]}`), String(Number(pads[1]) - 1000)) === String(Number(pads[1]) - 1000), 'lo final bajó $10 en las pastillas');
  await d.goto(B + `/panel/${T}/hoy?det=cita:${A}`); await clic(dt.getByRole('button', { name: 'Listo para recoger' }));
  ok(await espera(() => det(A), 'confirmed|ready') === 'confirmed|ready', 'listo para recoger');
  await m.goto(B + `/cita/${A}`); await m.getByText('Al recogerlo').first().waitFor();
  const final = Number(sql(`select sum(coalesce(final_cents, line_total_cents)) from estimate_lines l join operations o on o.id = l.operation_id where o.number = '${A}' and decision = 'ok'`));
  const pagar = '$' + ((final) / 100).toFixed(2).replace(/\.00$/, '');
  await m.screenshot({ path: OUT + 'h4-cliente-al-recogerlo-m.png', fullPage: true });
  ok(!!(await vis(m.getByRole('button', { name: 'Ya lo recogí', exact: true }))) && !!(await vis(m.getByText(`Los ${pagar} se los pagas a`, { exact: false }))), `al recogerlo paga ${pagar} (lo aprobado, el diagnóstico se descuenta, menos los $10)`);
  await clic(m.getByRole('button', { name: 'Ya lo recogí', exact: true }));
  ok(await espera(() => det(A), 'done|done') === 'done|done', 'recogido → terminada');
  ok(/se paga en el local/.test(sql(`select note->>'es' from operation_events e join operations o on o.id = e.operation_id where o.number = '${A}' and e.kind = 'settled'`)), 'liquidado: se paga en el local');
  // ── Plomería (con tarjeta): visita → precio completo escrito a mano → aprueba con tarjeta → algo más (sí) → lo final → todo bien ──
  const h = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); globalThis.__p.push(h); h.on('pageerror', e => err.push('hogar ' + e.message)); await entrar(h, '5705550222');
  const ht = h.locator('[data-screen-label="Panel v2 · detalle"]');
  await h.goto(B + `/panel/${H}/hoy?det=cita:${C}`); await clic(ht.getByRole('button', { name: 'Llegué' }));
  ok(await espera(() => det(C), 'confirmed|in') === 'confirmed|in', 'llegó a la casa');
  await h.goto(B + `/panel/${H}/hoy?det=cita:${C}`); await clic(ht.getByRole('button', { name: 'Armar el precio completo' }));
  await ht.getByLabel('QUÉ ES', { exact: true }).fill('Cambiar la válvula de la ducha');
  await ht.getByLabel('POR QUÉ HACE FALTA', { exact: true }).fill('La válvula gotea por dentro y no cierra del todo.');
  await ht.getByLabel('MATERIAL', { exact: true }).fill('Válvula Moen');
  await ht.getByLabel('PRECIO DEL MATERIAL · DÓLARES', { exact: true }).fill('120');
  for (let i = 0; i < 3; i++) await clic(ht.getByRole('button', { name: 'Mano de obra +' }));
  await foto(h, ht.getByText('Tomar o subir foto'));
  // 9b-1 · Antes de mandar: la foto subida (1/1) y el total con la pieza, la mano de obra y el impuesto que se escribieron (con la máquina
  // cargada, un cambio pisaba al otro y la línea salía sin el precio de la pieza; se arregló en Estimado.tsx: cada cambio va sobre lo último).
  await ht.getByText('1/1', { exact: true }).first().waitFor({ timeout: 20000 });
  ok(/TOTAL\s*\$269\.70/.test((await ht.innerText()).replace(/\s+/g, ' ')), 'el resumen antes de mandar: $120 + 1.5 h × $95 + 6 % = $269.70');
  await h.screenshot({ path: OUT + 'h5-panel-precio-d.png', fullPage: true });
  await clic(ht.getByRole('button', { name: 'Mandar al cliente' }));
  ok(await espera(() => det(C), 'confirmed|est') === 'confirmed|est', 'precio completo mandado');
  const linea = Number(sql(`select line_total_cents from estimate_lines l join operations o on o.id = l.operation_id where o.number = '${C}'`));
  ok(linea === 12000 + Math.round(1.5 * 9500) + 720, `línea: $120 + 1.5 h × $95 + 6 % = ${linea}`);
  await m.goto(B + `/cita/${C}`); await m.getByText('PRECIO COMPLETO · TU OK').first().waitFor();
  ok(!!(await vis(m.getByText('SE RETIENE AL APROBAR'))), 'con tarjeta: «Se retiene al aprobar»');
  await m.screenshot({ path: OUT + 'h6-cliente-precio-m.png', fullPage: true });
  await clic(m.getByRole('button', { name: /Aprobar 1 trabajo/ }));
  ok(await espera(() => det(C), 'confirmed|work') === 'confirmed|work', 'aprobó con tarjeta → trabajando');
  const r1 = sql(`select p.kind || '|' || p.status || '|' || p.held_cents from payments p join operations o on o.id = p.operation_id where o.number = '${C}'`);
  ok(r1 === `estimate|held|${linea}`, `retenido lo aprobado: ${r1} (la visita se descuenta al aprobar)`);
  await h.goto(B + `/panel/${H}/hoy?det=cita:${C}`); await clic(ht.getByRole('button', { name: 'Encontré algo más' }));
  await clic(ht.getByRole('button', { name: 'Plomería', exact: true })); await clic(ht.getByText('Llave de paso del inodoro', { exact: true }));
  await foto(h, ht.getByText('Tomar o subir foto')); await h.waitForTimeout(500);
  await clic(ht.getByRole('button', { name: 'Preguntarle' }));
  ok(await espera(() => det(C), 'confirmed|xtra') === 'confirmed|xtra', 'algo más preguntado');
  const xt = Number(sql(`select line_total_cents from estimate_lines l join operations o on o.id = l.operation_id where o.number = '${C}' and is_extra`));
  await m.goto(B + `/cita/${C}`); await m.locator('[data-screen-label="Cita auto · algo más"]').filter({ visible: true }).first().waitFor();
  // HGR-11 · Las líneas y el impuesto de la tarjeta suman el precio que pide aprobar.
  { const t = (await m.locator('[data-screen-label="Cita auto · algo más"]').filter({ visible: true }).first().innerText()).replace(/\s+/g, ' '), usd = require('../lib/usd.cjs');
    const [pz, mo, im] = sql(`select l.parts_cents || '|' || l.labor_cents || '|' || l.tax_cents from estimate_lines l join operations o on o.id = l.operation_id where o.number = '${C}' and is_extra`).split('|').map(Number);
    ok(im > 0 && pz + mo + im === xt && t.includes(`Impuesto ${usd(im)}`) && t.includes(usd(xt)) && (!mo || t.includes(`= ${usd(mo)}`)), `«Algo más» enseña el impuesto: ${usd(pz)} + ${usd(mo)} + ${usd(im)} = ${usd(xt)}`); }
  await clic(m.getByRole('button', { name: /Sí, hazlo/ }));
  ok(await espera(() => det(C), 'confirmed|work') === 'confirmed|work', 'cliente dijo que sí');
  ok(sql(`select p.kind || '|' || p.held_cents from payments p join operations o on o.id = p.operation_id where o.number = '${C}' and p.kind = 'extra'`) === `extra|${xt}`, `retenido aparte el extra (${xt})`);
  // Lo final: la válvula sale $15 más barata
  const vid = sql(`select l.id from estimate_lines l join operations o on o.id = l.operation_id where o.number = '${C}' and not is_extra`);
  await h.goto(B + `/panel/${H}/hoy?det=cita:${C}`); await clic(ht.getByRole('button', { name: /^Lo final/ }));
  await ht.getByLabel(/^CAMBIAR LA VÁLVULA/).fill(String((linea - 1500) / 100)); await clic(ht.getByRole('button', { name: 'Guardar lo final' }));
  ok(await espera(() => sql(`select final_cents from estimate_lines where id = ${vid}`), String(linea - 1500)) === String(linea - 1500), 'lo final bajó $15');
  // No puede subir
  await h.goto(B + `/panel/${H}/hoy?det=cita:${C}`); await clic(ht.getByRole('button', { name: /^Lo final/ }));
  await ht.getByLabel(/^CAMBIAR LA VÁLVULA/).fill(String((linea + 5000) / 100));
  ok(!!(await vis(ht.getByText(/no puede pasar/))), 'lo final no puede subir (el panel lo dice y el botón se apaga)');
  await h.goto(B + `/panel/${H}/hoy?det=cita:${C}`); await clic(ht.getByRole('button', { name: 'Terminé' }));
  ok(await espera(() => det(C), 'confirmed|ready') === 'confirmed|ready', 'terminó');
  await m.goto(B + `/cita/${C}`); await m.getByText('Al terminar').first().waitFor();
  await clic(m.getByRole('button', { name: /Todo bien · se cobran/ }));
  ok(await espera(() => det(C), 'done|done') === 'done|done', 'todo bien → terminada');
  const fin = linea - 1500 + xt;
  const cap = await espera(() => sql(`select coalesce(sum(amount_cents), 0) from payments p join operations o on o.id = p.operation_id where o.number = '${C}' and p.status = 'captured'`), String(fin));
  ok(cap === String(fin), `cobrado exacto: ${cap} = lo final (${fin})`);
  ok(sql(`select count(*) from payments p join operations o on o.id = p.operation_id where o.number = '${C}' and p.status = 'held'`) === '0', 'ninguna retención viva');
  ok(sql(`select coalesce(sum(s.captured_cents), 0) from sim_intents s join payments p on p.stripe_payment_intent = s.id join operations o on o.id = p.operation_id where o.number = '${C}'`) === String(fin), 'la pasarela cobró lo mismo (captura parcial: el resto se liberó)');
  ok(Number(sql(`select sum(amount_cents) from payments p join operations o on o.id = p.operation_id where o.number = '${C}'`)) <= linea + xt, 'cobrado ≤ aprobado');
  await m.goto(B + `/cita/${C}`); await m.getByText('PAGASTE EN TOTAL').first().waitFor();
  await m.screenshot({ path: OUT + 'h7-cliente-cobrado-m.png', fullPage: true });
  ok(!!(await vis(m.getByText(/Se liberaron \$15/))), 'cliente: «Se liberaron $15»');
  ok(sql(`select count(*) from notifications where tpl = 'cita_pagada' and ref_id = '${C}'`) === '1', 'aviso: pagado');
  ok(err.length === 0, 'sin errores: ' + err.join(' | ')); limpiar(); await b.close(); console.log('OK');
})().catch(async e => { console.error(e); try { for (const p of globalThis.__p || []) { await p.screenshot({ path: OUT + 'fail-' + Math.random().toString(36).slice(2, 6) + '.png', fullPage: true }); console.log('url', p.url()); } } catch {} try { limpiar(); } catch {} process.exit(1); });
