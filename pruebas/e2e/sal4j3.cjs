// El Booking de Doctores respeta el seguro que la persona elige: el segundo guardado, «No tengo seguro», el que venía de la ficha y el recién
// agregado. No vuelve solo al principal al cambiar de paso, de día o al refrescar datos, y la cita guarda justo lo elegido (se vio en pantalla).
const ENT = require('../lib/entorno.cjs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, S = 'centro-medico-quisqueya';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const dice = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300);
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + await dice(l.page())); };
const verV = async (l) => { for (let i = 0; i < 60; i++) { if (await vis(l)) return true; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + await dice(l.page())); };
(async () => {
  const b = await chromium.launch(); const err = [];
  const m = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  m.on('pageerror', (e) => err.push(e.message)); m.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_|maplibre|tiles/i.test(x.text())) err.push('console ' + x.text()); });
  const MU = sql(`select id from users where phone = '+15705550122'`);
  const cancelar = () => sql(`update operations set status = 'cancelled', cancelled_by = 'admin' where user_id = '${MU}' and kind = 'appointment' and status in ('pending','confirmed','change_proposed')`);
  const quitar = () => sql(`update user_insurances set removed_at = now(), is_default = false where user_id = '${MU}' and removed_at is null`);
  const poner = (kind, insurer, plan, last4, principal) => sql(`with x as (insert into user_insurances (user_id, kind, insurer, plan, member_last4, for_whom, is_default) values ('${MU}', '${kind}', '${insurer}', ${plan ? `'${plan}'` : 'null'}, '${last4}', 'yo', ${principal}) returning id) select id from x`);
  // Las citas que otra pasada de hoy pidió aquí no gastan el tope de solicitudes en 24 horas (8 por negocio): sin esto, repetir la prueba siempre caía. El tope tiene su propia prueba.
  cancelar(); sql(`update operations set sent_at = sent_at - interval '2 days' where user_id = '${MU}' and business_id = '${S}' and kind = 'appointment' and status = 'cancelled' and sent_at > now() - interval '24 hours'`);
  quitar(); poner('medicaid', 'medicaid', 'upmcfy', '4471', true);
  const HM = poner('priv', 'highmark', null, '9902', false);
  sql(`update health_settings set insurers = '{medicaid,medicare,chip,highmark,geisinger,upmc,aetna}', uninsured = true, cash_cents = 8500 where business_id = '${S}'`);
  sql(`update businesses set modules_on = (select array(select distinct unnest(modules_on || array['citas']::text[]))) where id = '${S}'`);
  sql(`update booking_policies set auto_approve = false where business_id = '${S}'`);

  const radio = (t) => m.getByRole('radiogroup', { name: 'Tu seguro', exact: true }).getByRole('radio', { name: t });
  // Se mira dos veces con un respiro: el fallo devolvía la elección al principal en el pintado siguiente.
  const elegido = async (t, msg) => {
    for (let i = 0; i < 2; i++) { await m.waitForTimeout(600); const x = await vis(radio(t)); ok(!!x && (await x.getAttribute('aria-checked')) === 'true' && (await m.getByRole('radio', { checked: true }).filter({ hasText: t }).count()) >= 1, `${msg}${i ? ' (sigue)' : ''}`); }
  };
  const continuar = () => clic(m.getByRole('button', { name: 'Continuar' }));
  const hora = () => clic(m.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /^\s*\d{1,2}:\d{2} (AM|PM)\s*$/ }));
  const atras = () => clic(m.getByRole('button', { name: 'Volver' }));
  // El segundo día con horas, nunca hoy: hoy solo valen las horas de dentro de 1 hora en adelante, y si cambia el minuto entre elegir y enviar la app dice, con razón, «Esa hora ya no está libre».
  const otroDia = async () => {
    await continuar(); await verV(m.getByText('HORA', { exact: true }));
    const dias = m.getByRole('radio', { name: /^(DOM|LUN|MAR|MIÉ|JUE|VIE|SÁB) \d+$/ }).and(m.locator(':not([aria-disabled="true"])'));
    await verV(dias.nth(1)); await dias.nth(1).click(); await verV(m.getByText('HORA', { exact: true }));
  };
  // Cambia de paso y de día, y vuelve al paso 1.
  const pasear = async () => {
    await otroDia(); await hora(); await atras(); await verV(m.getByText('TU SEGURO', { exact: true }));
  };
  const enviar = async () => {
    await otroDia(); await hora(); await continuar();
    await verV(m.getByText('Hoy, al enviar'));
    await clic(m.getByRole('button', { name: 'Enviar solicitud' }));
    await m.waitForURL(/\/cita\/C-\d+/).catch(async (e) => { throw new Error(`no llegó a la cita · la página dice: ${(await m.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 1500)} · ${e.message}`); }); return m.url().match(/C-\d+/)[0];
  };
  const guardado = (num) => sql(`select (details->'seguro'->>'kind') || '|' || coalesce(details->'seguro'->>'insurer', '') || '|' || coalesce(details->'seguro'->>'last4', '') from operations where number = '${num}'`);

  await entrar(m, '5705550122');
  await m.goto(B + `/n/${S}?tab=svc`); await clic(m.getByText('Consulta de medicina general', { exact: true }));
  await clic(m.getByRole('button', { name: 'Elegir hora' }));
  await m.waitForURL(/\/consulta\?/); await verV(m.getByText('TU SEGURO', { exact: true }));
  const svc = new URL(m.url()).searchParams.get('s');
  await elegido(/Medicaid/, 'entra con el principal (Medicaid)');

  // ── El segundo guardado ──
  await clic(radio(/Highmark/)); await elegido(/Highmark/, 'se elige el segundo (Highmark) y no vuelve al principal');
  await clic(m.getByText('Para mí', { exact: true })); await elegido(/Highmark/, 'tras elegir para quién');
  await pasear(); await elegido(/Highmark/, 'tras cambiar de paso y de día');
  const c1 = await enviar();
  ok(guardado(c1) === 'priv|highmark|9902', `${c1}: la cita guarda Highmark ··9902`);
  await verV(m.getByText(/Highmark/)); ok(true, `${c1}: la página de la cita dice Highmark`);

  // ── «No tengo seguro» ──
  cancelar();
  await m.goto(B + `/n/${S}/consulta?s=${svc}`); await verV(m.getByText('TU SEGURO', { exact: true }));
  await clic(radio(/No tengo seguro/)); await elegido(/No tengo seguro/, 'se elige «No tengo seguro» y no vuelve al principal');
  await clic(m.getByText('Para mí', { exact: true })); await pasear(); await elegido(/No tengo seguro/, 'tras cambiar de paso y de día');
  const c2 = await enviar();
  ok(guardado(c2) === 'none||', `${c2}: la cita guarda «sin seguro»`);
  await verV(m.getByText(/No tengo seguro|Sin seguro/i)); ok(true, `${c2}: la página de la cita dice sin seguro`);

  // ── El que venía elegido de la ficha (seg=) ──
  cancelar();
  await m.goto(B + `/n/${S}/consulta?s=${svc}&seg=${HM}`); await verV(m.getByText('TU SEGURO', { exact: true }));
  await elegido(/Highmark/, 'seg= de la ficha: entra con Highmark, no con el principal');
  await clic(m.getByText('Para mí', { exact: true }));
  const c3 = await enviar();
  ok(guardado(c3) === 'priv|highmark|9902', `${c3}: la cita guarda el que venía de la ficha`);

  // ── Uno nuevo desde la hoja (guarda y refresca los datos): queda elegido y después se puede cambiar ──
  cancelar();
  await m.goto(B + `/n/${S}/consulta?s=${svc}`); await verV(m.getByText('TU SEGURO', { exact: true }));
  await clic(m.getByRole('button', { name: 'Agregar otro seguro' }));
  const hoja = m.getByRole('dialog', { name: 'Tu seguro' });
  await verV(hoja.getByText('Seguro del trabajo o privado', { exact: true })); ok(true, '«Agregar otro seguro» abre ya el formulario, de un toque');
  await clic(hoja.getByText('Seguro del trabajo o privado', { exact: true })); await clic(hoja.getByText('Aetna', { exact: true }));
  await clic(m.getByRole('button', { name: 'Guardar seguro' }));
  await verV(radio(/Aetna/)); await elegido(/Aetna/, 'al volver de la hoja queda elegido el nuevo (Aetna)');
  await clic(radio(/No tengo seguro/)); await elegido(/No tengo seguro/, 'y se puede cambiar otra vez');
  await clic(radio(/Highmark/)); await elegido(/Highmark/, 'y otra');
  await clic(m.getByText('Para mí', { exact: true }));
  const c4 = await enviar();
  ok(guardado(c4) === 'priv|highmark|9902', `${c4}: la cita guarda lo último elegido`);
  ok(sql(`select kind || '|' || member_last4 from user_insurances where user_id = '${MU}' and is_default and removed_at is null`) === 'medicaid|4471', 'elegir o agregar uno para una cita no cambia el principal de la cuenta');
  await m.screenshot({ path: OUT + 'sal4j3-cita-m.png', fullPage: true });

  // ── «No tengo seguro» guardado en la cuenta: sale una vez y, elegido en la hoja, es la opción fija ──
  cancelar(); sql(`insert into user_insurances (user_id, kind, for_whom, is_default) values ('${MU}', 'none', 'yo', false)`);
  await m.goto(B + `/n/${S}/consulta?s=${svc}`); await verV(m.getByText('TU SEGURO', { exact: true }));
  ok((await radio(/No tengo seguro|Sin seguro/).count()) === 1, '«No tengo seguro» guardado: sale una sola vez');
  await clic(m.getByRole('button', { name: 'Agregar otro seguro' }));
  await clic(hoja.getByRole('button', { name: 'Tus seguros' })); await clic(hoja.getByRole('radio', { name: /Sin seguro/ })); await clic(m.getByRole('button', { name: 'Listo' }));
  await elegido(/No tengo seguro/, 'elegido en la hoja, queda marcado');

  // ── Cierra la hoja mientras guarda y elige otro: al terminar de guardar no se pisa ──
  let suelta; const espera = new Promise((r) => { suelta = r; });
  await m.route('**/consulta?**', async (r) => { if (r.request().method() === 'POST' && /geisinger/.test(r.request().postData() ?? '')) await espera; await r.continue(); });
  await clic(m.getByRole('button', { name: 'Agregar otro seguro' }));
  await clic(hoja.getByText('Seguro del trabajo o privado', { exact: true })); await clic(hoja.getByText('Geisinger Health Plan', { exact: true }));
  await clic(m.getByRole('button', { name: 'Guardar seguro' })); await clic(hoja.getByRole('button', { name: 'Cerrar', exact: true }));
  await clic(radio(/Highmark/)); suelta(); await verV(radio(/Geisinger/));
  await elegido(/Highmark/, 'guardó con la hoja cerrada: lo elegido después no se pisa');
  await m.unroute('**/consulta?**');

  // Queda como estaba: un solo seguro (Medicaid, principal) y sin citas abiertas.
  cancelar(); quitar(); poner('medicaid', 'medicaid', 'upmcfy', '4471', true);
  // ── Alta de Doctores: ningún seguro viene marcado; se puede seguir así y lo ya marcado en un borrador no se toca ──
  const tel = telefonoLibre('570555'), p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  p.on('pageerror', (e) => err.push(e.message));
  await entrar(p, tel);
  const U = sql(`select id from users where phone = '+1${tel}'`);
  const borrador = async (own) => {
    const d = JSON.stringify({ v: 2, cat: 'NEG-SALUD', subs: ['Medicina general'], name: 'Consultorio de prueba', last: 'C1', reach: 1, started: true, ...(own ? { own } : {}) });
    sql(`insert into onboarding_drafts (user_id, step, answers) values ('${U}', 'C1', '${d}'::jsonb) on conflict (user_id) do update set step = 'C1', answers = excluded.answers, completed_at = null, business_id = null`);
    await p.goto(B + '/publica?paso=C1'); await verV(p.getByText('MARCA LOS QUE ACEPTAS'));
  };
  await borrador(null);
  ok(!(await vis(p.getByText(/\d+ ELEGIDOS?/))), 'alta: ningún seguro marcado');
  await clic(p.getByRole('button', { name: 'Seguir', exact: true }));
  await verV(p.getByText('Tus servicios', { exact: true })); ok(true, 'alta: deja seguir sin marcar ninguno');
  await borrador({ ins: ['medicaid', 'medicare'] });
  await verV(p.getByText('2 ELEGIDOS')); ok(true, 'un borrador con seguros marcados los conserva');
  ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
  await b.close(); console.log('OK sal4j3');
})().catch((e) => { console.error(e); process.exit(1); });
