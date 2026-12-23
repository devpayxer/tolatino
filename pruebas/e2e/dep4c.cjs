// 4ec · Deporte: «Membresías y contrato» (contrato, lo que cuesta salirse, mensualidad, inscripción, pase, primera visita gratis, guardería)
// y «Liga e inscripciones» (cuota por equipo, depósito, inscripción hasta, lugares, sueltos), la tarjeta y los filtros, el check «sin
// contrato = $0» en la base y el Super Admin 360.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, NEG = 'power-gym-hzl', LIGA = 'liga-latina-futbol';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const ve = (l) => l.first().waitFor({ timeout: 6000 }).then(() => true).catch(() => false);
const barrer = () => execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString();
const tj = (n = NEG) => JSON.parse(sql(`select coalesce(category_attrs->'tarjeta', '{}') from businesses where id = '${n}'`));
const fv = (n = NEG) => sql(`select filter_values from businesses where id = '${n}'`);
const espera = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
// 20 nov (CI, «$25 al mes · inscripción $10») · La base se entera del guardado ANTES que la pantalla: el panel guarda y después se vuelve a pintar.
// Un toque en ese hueco cae sobre la pantalla vieja. Al quitar el contrato desaparece el paso «Cancelar antes de tiempo cuesta» y los pasos de
// abajo cambian de nodo (PanelBloques los reutiliza por orden: el nodo de «Mensualidad» pasa a ser «Cuota de inscripción»): el botón que
// Playwright ya había resuelto como «Mensualidad +» subió la inscripción, dos veces con el toque siguiente. La regla de esta prueba: después de
// un guardado, el siguiente toque espera a que LA PANTALLA lo diga. veo() espera algo de la pantalla; toque() toca el + o el − de un paso y
// espera el valor nuevo en SU fila (el que se le dice o, sin decirlo, uno distinto). Guardián toqueEsperaLaPantalla, al revés alreves9tcarrera.
const veo = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
const valor = async (pg, t) => { const x = await vis(pg.getByRole('button', { name: `${t} +`, exact: true })); return x ? (await x.locator('xpath=preceding-sibling::span[1]').innerText({ timeout: 2000 })).trim() : null; };
const toque = async (pg, t, signo, v) => {
  let antes = null, dice = null; ok(await veo(async () => (antes = await valor(pg, t)) !== null), `la pantalla tiene el paso «${t}» (${antes})`);
  await clic(pg.getByRole('button', { name: `${t} ${signo}`, exact: true }));
  const ya = await veo(async () => { dice = await valor(pg, t); return dice !== null && (v === undefined ? dice !== antes : dice === v); });
  ok(ya, `«${t} ${signo}»: la pantalla pasa de ${antes} a ${dice}${ya || v === undefined ? '' : ` (se esperaba ${v})`}`);
};
(async () => {
  // Punto de partida conocido.
  sql(`update insc_settings set contract_m = 0, cancel_fee_cents = 0, signup_cents = 0, childcare = true, esp = true, derived_on = null where business_id = '${NEG}'`);
  sql(`update items set price_cents = 2500 where business_id = '${NEG}' and svc_kind = 'mes'`); sql(`update items set price_cents = 1000 where business_id = '${NEG}' and name->>'es' = 'Pase de un día'`);
  sql(`update items set price_cents = 45000, deposit_cents = 10000 where business_id = '${LIGA}' and svc_kind = 'curso'`);
  sql(`update class_groups set seats_total = seats_outside + seats_booked + 4 where item_id in (select id from items where business_id = '${LIGA}' and svc_kind = 'curso')`);
  sql(`update insc_settings set free_agents = false, derived_on = null where rubro = 'dep'`);
  barrer();
  ok(sql(`select coalesce(last_error, 'ok') from system_jobs where name = 'barrido.deporte' and last_run_at > now() - interval '1 minute'`) === 'ok', 'la tarea «deporte» corre en el barrido central');
  let f = fv(); ok(/sincontrato/.test(f) && /guarderia/.test(f) && /gratis1/.test(f) && /membresia/.test(f) && /visita/.test(f) && /24h/.test(f), `filtros derivados (24h se conserva): ${f}`);
  ok(tj().eta?.es === 'Sin contrato · cancela cuando quieras' && tj().fee?.es === '$25 al mes · sin cuota de inscripción', `tarjeta: ${tj().eta?.es} | ${tj().fee?.es}`);
  ok(tj('cuerpo-en-balance').eta?.es === 'Contrato de 6 meses · cancelar antes cuesta $50' && !/sincontrato/.test(fv('cuerpo-en-balance')), `con contrato: ${tj('cuerpo-en-balance').eta?.es}`);
  ok(/^(Inscripción de equipos hasta el \d+ \w+|Quedan \d+ lugares)$/.test(tj(LIGA).eta?.es ?? '') /* 9a: con pocos lugares la tarjeta dice cuántos quedan */ && tj(LIGA).fee?.es === '$450 por equipo', `liga (sin cuenta de cobro, su depósito puesto no se anuncia): ${tj(LIGA).eta?.es} | ${tj(LIGA).fee?.es}`);
  // 23 dic (IV) · Al activarse su cuenta, la tarjeta se rehace sola en el siguiente barrido y dice el depósito; al perderla, deja de decirlo.
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${LIGA}', 'acct_sim_${LIGA}', 'enabled', true, true, true) on conflict (business_id) do update set charges_enabled = true`);
  barrer(); ok(tj(LIGA).fee?.es === '$450 por equipo · depósito $100', `con la cuenta activa: ${tj(LIGA).fee?.es}`);
  sql(`update stripe_accounts set charges_enabled = false where business_id = '${LIGA}'`); barrer(); ok(tj(LIGA).fee?.es === '$450 por equipo', `sin ella: ${tj(LIGA).fee?.es}`);
  sql(`delete from stripe_accounts where business_id = '${LIGA}' and simulated`);
  ok(/visita/.test(fv('hazleton-bowl')), 'un lugar de visita (sin herramienta) conserva sus filtros');
  // La base no deja «sin contrato» con penalidad.
  let mal = false; try { sql(`update insc_settings set contract_m = 0, cancel_fee_cents = 5000 where business_id = '${NEG}'`); } catch { mal = true; } ok(mal, 'la base no deja «sin contrato» con penalidad (check)');

  const b = await chromium.launch(); const err = [];
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', (e) => err.push(e.message));
  await entrar(p, '5705550411');
  await p.goto(`${B}/panel/${NEG}/vendes`);
  const fila = await vis(p.getByText('Membresías y contrato', { exact: true })); ok(!!fila, 'Lo que vendes › «Membresías y contrato»');
  await fila.click(); await p.getByText('CONTRATO', { exact: true }).first().waitFor();
  ok(await ve(p.getByText('Solo se cobra la membresía')), 'reglas con candado');
  await p.screenshot({ path: OUT + 'd4c-membresia-m.png', fullPage: true });
  // Contrato de 12 meses → ya no es «sin contrato»; lo que cuesta salirse se dice.
  await clic(p.getByRole('button', { name: '12 meses', exact: true }));
  ok(await espera(() => sql(`select contract_m from insc_settings where business_id = '${NEG}'`) === '12' && !/sincontrato/.test(fv())), 'contrato de 12 meses → sin el filtro «sin contrato»');
  await toque(p, 'Cancelar antes de tiempo cuesta', '+', '$10');
  ok(await espera(() => tj().eta?.es === 'Contrato de 12 meses · cancelar antes cuesta $10'), `la tarjeta dice el contrato y lo que cuesta: ${tj().eta?.es}`);
  await clic(p.getByRole('button', { name: 'Sin contrato', exact: true }));
  ok(await espera(() => sql(`select contract_m || ':' || cancel_fee_cents from insc_settings where business_id = '${NEG}'`) === '0:0' && /sincontrato/.test(fv())), 'sin contrato → salirse vuelve a $0 y vuelve el filtro');
  // La pantalla ya quitó el paso de «cancelar antes» (cada paso de abajo ya es el que dice ser): solo entonces se toca la mensualidad.
  ok(await veo(async () => (await p.getByRole('button', { name: 'Cancelar antes de tiempo cuesta +', exact: true }).count()) === 0), 'sin contrato: la pantalla ya no pregunta lo que cuesta cancelar antes');
  // Mensualidad, inscripción y pase: los precios son los del ítem.
  await toque(p, 'Mensualidad', '+', '$26');
  await toque(p, 'Cuota de inscripción', '+', '$5');
  ok(await espera(() => tj().fee?.es === '$26 al mes · inscripción $5'), `mensualidad e inscripción: ${tj().fee?.es}`);
  ok(sql(`select price_cents from items where business_id = '${NEG}' and svc_kind = 'mes'`) === '2600', 'la mensualidad vive en el ítem (una sola fuente)');
  await toque(p, 'Pase de un día', '+', '$11');
  ok(await espera(() => sql(`select price_cents from items where business_id = '${NEG}' and name->>'es' = 'Pase de un día'`) === '1100'), 'pase de un día $11');
  await clic(p.getByRole('switch', { name: 'Primera visita gratis' }));
  ok(await espera(() => !/gratis1/.test(fv())), 'sin primera visita gratis → sin el filtro');
  // 9b-3 · El segundo toque espera a que el interruptor diga «apagado» (el primero terminó de guardarse); antes podía caer mientras se guardaba.
  for (let i = 0; i < 40 && (await p.getByRole('switch', { name: 'Primera visita gratis' }).getAttribute('aria-checked')) !== 'false'; i++) await p.waitForTimeout(250);
  await clic(p.getByRole('switch', { name: 'Primera visita gratis' }));
  ok(await espera(() => /gratis1/.test(fv())), 'primera visita gratis otra vez');

  // Liga e inscripciones (Anthony también administra la liga en esta prueba).
  sql(`insert into business_members (business_id, user_id, kind, display_name, role, status, show_on_page, panel_access, since_year, sort, same_as_business_hours) select '${LIGA}', u.id, 'owner', 'Anthony Guzmán', '{"es":"Prueba","en":"Test"}'::jsonb, 'active', false, '{all}', 2020, 9, true from users u where u.phone = '+15705550411' and not exists (select 1 from business_members m where m.business_id = '${LIGA}' and m.user_id = u.id)`);
  await p.goto(`${B}/panel/${LIGA}/vendes/herramienta`); await p.getByText('Liga e inscripciones', { exact: true }).first().waitFor();
  await toque(p, 'Cuota del equipo · temporada', '+', '$460');
  ok(await espera(() => tj(LIGA).fee?.es === '$460 por equipo'), `cuota por equipo: ${tj(LIGA).fee?.es}`);
  await toque(p, 'Depósito que aparta el lugar', '−', '$90');
  ok(await espera(() => sql(`select deposit_cents from items where business_id = '${LIGA}' and svc_kind = 'curso'`) === '9000'), 'depósito $90 (en el ítem)');
  // Hasta 4 «−» (los 4 lugares del arranque): cada uno espera a que la fila diga uno menos antes del siguiente. Antes iban con 600 ms fijos entre
  // toques: con la máquina cargada el siguiente salía con el valor viejo de la pantalla y guardaba lo mismo (un toque perdido, nunca «Llena»).
  for (let i = 0; i < 4 && (await valor(p, 'Equipos que faltan')) !== 'Llena'; i++) await toque(p, 'Equipos que faltan', '−');
  ok(await espera(() => tj(LIGA).eta?.es === 'Liga llena · lista de espera'), `sin lugares: ${tj(LIGA).eta?.es}`);
  await clic(p.getByRole('switch', { name: 'Aceptas jugadores sueltos' }));
  ok(await espera(() => sql(`select free_agents from insc_settings where business_id = '${LIGA}'`) === 't'), 'acepta jugadores sueltos');
  await p.screenshot({ path: OUT + 'd4c-liga-m.png', fullPage: true });

  const ad = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); ad.on('pageerror', (e) => err.push(e.message));
  await entrar(ad, '5705550199'); await ad.goto(`${B}/admin/negocios/${NEG}?tab=vende`);
  ok(await ve(ad.getByText('MEMBRESÍAS Y CONTRATO · SOLO LECTURA')) && await ve(ad.getByText('Sin contrato: cancelas cuando quieras')), 'Super Admin 360: membresía y contrato en solo lectura');
  await ad.screenshot({ path: OUT + 'd4c-admin-d.png', fullPage: true });
  ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
  await b.close(); console.log('OK dep4c');
})().catch((e) => { console.error(e); process.exit(1); });
