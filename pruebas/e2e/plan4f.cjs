// 4f-1 · Planes recurrentes: empezar (hoy $0, visita creada), cobro del período fuera de sesión con comisión, saltar,
// pausar y reanudar, rechazo del banco (reintentos y pausa al tercero) y cambiar la tarjeta, panel, cancelar.
// 29 nov (LAUNCH 9q, 0249) · El negocio sin cuenta de cobro: el plan espera sin contar un fallo (no es «tu banco rechazó»), sin visitas ni cobros; su plan
// (teléfono y escritorio), la fila del panel (los dos) y el Super Admin lo dicen; con la cuenta conectada, sigue solo.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, D = 'hermanos-diaz-multiservicios';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const MARISOL = "(select id from users where phone = '+15705550122')";
const limpiar = () => { sql(`update plan_subscriptions set status = 'cancelled', cancelled_at = now() where user_id = ${MARISOL} and status <> 'cancelled'`); sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = ${MARISOL} and business_id = '${D}' and status in ('pending', 'confirmed')`); };
const hoy = () => sql(`select (now() at time zone 'America/New_York')::date`);
(async () => {
  limpiar();
  sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) select ${MARISOL}, 'casa', '112 W Oak St', '18201', ST_SetSRID(ST_MakePoint(-75.9775, 40.9584), 4326)::geography, 'numero', 'hzl', false where not exists (select 1 from user_addresses where user_id = ${MARISOL} and street = '112 W Oak St' and removed_at is null)`);
  sql(`insert into user_homes (user_id, address_id, kind, tenure, is_default) select ${MARISOL}, id, 'casa', 'dueno', false from user_addresses where user_id = ${MARISOL} and street = '112 W Oak St' and removed_at is null and not exists (select 1 from user_homes h where h.user_id = ${MARISOL} and h.address_id = user_addresses.id and h.removed_at is null) limit 1`);
  // 9b-3 · La casa de la prueba es la de 112 W Oak St aunque otra prueba le haya dejado otra casa a Marisol (fi4b la guarda desde la hoja).
  sql(`update user_homes set is_default = false where user_id = ${MARISOL} and removed_at is null`);
  sql(`update user_homes h set is_default = true, kind = 'casa' from user_addresses a where a.id = h.address_id and h.user_id = ${MARISOL} and h.removed_at is null and a.street = '112 W Oak St' and a.removed_at is null`);
  // 9b-1 · Sus dos tarjetas (la buena, predeterminada, y la que el banco rechaza): las guarda si no las tiene (una base nueva no las tenía).
  { const T = require('../lib/negocio-nuevo.cjs').tarjeta; T('5705550122', '0002', { predeterminada: false }); T('5705550122', '4242'); }
  const b = await chromium.launch(); const err = [];
  const m = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); globalThis.__p = [m]; await entrar(m, '5705550122');
  m.on('pageerror', e => err.push(e.message)); m.on('console', x => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push('console ' + x.text()); });
  // ── Empezar ──
  await m.goto(B + `/n/${D}?tab=svc`); await clic(m.getByText('Mantenimiento de la casa', { exact: true }));
  const hoja = m.locator('[data-screen-label="Servicio · opciones"]'); await hoja.waitFor();
  await clic(hoja.getByRole('button', { name: /Empezar el plan · \$149\/mes/ })); await m.waitForURL(/\/plan\?s=/);
  await m.getByText('DÍA FIJO', { exact: true }).waitFor();
  ok(!!(await vis(m.getByText('HOY NO SE COBRA NADA · CANCELAS CUANDO QUIERAS'))), 'formulario: hoy no se cobra nada');
  await m.getByLabel('Qué quieres que revisen').fill('Revisar el grifo del baño y la puerta del patio.');
  await m.getByLabel('Cómo entrar').fill('Llave con la vecina del 2');
  await m.screenshot({ path: OUT + 'l1-plan-form-m.png', fullPage: true });
  await clic(m.getByRole('button', { name: /^Empezar el plan · \$149\/mes/ })); await m.waitForURL(/\/plan\/PL-\d+/);
  const P = m.url().split('/plan/')[1];
  await m.getByText('PLAN ACTIVO').first().waitFor(); ok(!!(await vis(m.getByText(/Hoy no se cobró nada/))), `${P}: plan activo · hoy no se cobró nada`);
  const s0 = sql(`select s.status || '|' || s.price_cents || '|' || s.charges_ok || '|' || (s.next_visit_on = s.next_charge_on) || '|' || s.payment_method from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = '${P}'`);
  ok(/^active\|14900\|0\|true\|pm_sim_/.test(s0), /* 9a: la tarjeta guardada de Marisol (la que quede: otras pruebas guardan otras) */ 'suscripción: $149, sin cobros, primer cobro el día de la primera visita');
  const v1 = sql(`select number || '|' || status || '|' || total_cents || '|' || (details->>'k') from operations where kind = 'appointment' and details->>'plan' = '${P}' and status <> 'cancelled'`);
  ok(/^C-\d+\|confirmed\|0\|plan$/.test(v1), `la primera visita ya es una cita confirmada de $0 (${v1.split('|')[0]})`);
  ok(sql(`select count(*) from payments p join operations o on o.id = p.operation_id where o.number = '${P}'`) === '0', 'no hay cobros todavía');
  ok(sql(`select count(*) from notifications where tpl = 'biz_plan_nuevo' and ref_id = '${P}'`) === '1', 'aviso al negocio: plan nuevo');
  await m.screenshot({ path: OUT + 'l2-plan-activo-m.png', fullPage: true });
  // 24 dic (KG, pieza 4) · Un plan nuevo nace con el registro de su primer mes. De aquí en adelante, la pantalla de un plan vendido ANTES (sin registro), que sigue igual; los nuevos: plan-meses-cambio.
  ok(sql(`select m.state || '|' || (v.details->>'mes' = m.month::text) || '|' || (v.number = '${v1.split('|')[0]}') from plan_months m join plan_subscriptions s on s.id = m.plan_id join operations o on o.id = s.operation_id join operations v on v.id = m.visit_op where o.number = '${P}'`) === 'open|true|true', 'nace con su primer mes abierto, el de su visita');
  await require('../lib/plan-sin-meses.cjs')(async (t) => sql(t), P);
  // ── Cobro del período ──
  sql(`update plan_subscriptions set next_charge_on = '${hoy()}' where operation_id = (select id from operations where number = '${P}')`);
  await m.goto(B + `/plan/${P}`); await m.getByText('COBRO 1').waitFor();
  ok(sql(`select p.kind || '|' || p.status || '|' || p.amount_cents || '|' || p.fee_cents from payments p join operations o on o.id = p.operation_id where o.number = '${P}'`) === 'plan|captured|14900|1192', 'cobrado $149 con la comisión del plan (8 %)');
  // 23 nov · El próximo cobro es el DÍA DE COBRO del plan en el mes siguiente al período cobrado (mesSiguiente en lib/planes.ts). Antes se pedía «más de
  // 27 días después de hoy»: como la prueba adelanta el período a hoy, con el día de cobro al principio del mes y hoy al final (un 23 con cobro el 7)
  // el mes siguiente cae a 14 días y la prueba fallaba sola por el calendario.
  ok(sql(`select to_char(s.next_charge_on, 'YYYY-MM') = to_char('${hoy()}'::date + interval '1 month', 'YYYY-MM') and extract(day from s.next_charge_on)::int = s.charge_day and s.next_charge_on > '${hoy()}'::date
          from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = '${P}'`) === 't', 'el próximo cobro, el mes siguiente, en el día de cobro del plan');
  await m.goto(B + `/plan/${P}`); await m.waitForTimeout(400);
  ok(sql(`select count(*) from payments p join operations o on o.id = p.operation_id where o.number = '${P}'`) === '1', 'mirar otra vez no cobra dos veces');
  ok(sql(`select count(*) from notifications where tpl = 'plan_cobro' and ref_id = '${P}'`) === '1', 'aviso: cobro de tu plan');
  // ── Saltar la próxima (24 dic, HOG-6): su primera visita ya está pagada, así que sigue en pie y se salta la del mes siguiente ──
  const next0 = sql(`select s.next_visit_on from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = '${P}'`);
  // La prueba adelanta el cobro a hoy: paga la primera visita solo si cae este mes; si cae el que viene (a fin de mes), saltar la quita, como siempre.
  const suya = String(next0).slice(0, 7) === hoy().slice(0, 7);
  await clic(m.getByRole('button', { name: 'Saltar la próxima' })); await m.getByText(suya ? /ya está pagada y sigue en pie\. Se salta la del/ : /esa visita no va/).waitFor();
  ok(sql(`select status from operations where number = '${v1.split('|')[0]}'`) === (suya ? 'confirmed' : 'cancelled'), suya ? 'saltar: la visita ya pagada sigue en pie' : 'saltar: la visita se quitó');
  ok(sql(`select s.next_visit_on > '${next0}'::date + ${suya ? 48 : 20} from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = '${P}'`) === 't', `saltar: la próxima pasa ${suya ? 'dos meses' : 'un mes'} adelante`);
  // ── Pausar y reanudar ──
  await clic(m.getByRole('button', { name: 'Pausar un mes' })); await m.getByText('EN PAUSA').first().waitFor(); ok(true, 'pausa un mes: EN PAUSA');
  ok(sql(`select count(*) from notifications where tpl = 'plan_pausa' and ref_id = '${P}'`) === '1', 'aviso: plan en pausa');
  await clic(m.getByRole('button', { name: 'Reanudar' })); await m.getByText('PLAN ACTIVO').first().waitFor(); ok(true, 'reanudar → activo');
  // ── El banco rechaza: reintento a los 2 días; al tercero, pausa ──
  // 21 nov · El período que se rechaza es OTRO que el ya cobrado (el de ayer, sin cobrar). Antes se volvía a poner el de hoy, que COBRO 1 ya pagó:
  // desde 9t4 un período pagado no se vuelve a mandar al banco (un solo cobro hecho por plan y período), así que no había rechazo que ver
  // (CI 44884103116). En la vida real el plan nunca vuelve a un período ya cobrado.
  sql(`update plan_subscriptions set payment_method = 'pm_sim_visa_0002_7725ac2e', next_charge_on = '${hoy()}'::date - 1, retry_on = null, fail_count = 0 where operation_id = (select id from operations where number = '${P}')`);
  await m.goto(B + `/plan/${P}`); await m.getByText(/Tu banco rechazó el último cobro/).waitFor();
  ok(sql(`select fail_count || '|' || (retry_on = '${hoy()}'::date + 2) from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = '${P}'`) === '1|true', 'rechazo 1: reintento en 2 días');
  for (let k = 0; k < 2; k++) { sql(`update plan_subscriptions set retry_on = '${hoy()}' where operation_id = (select id from operations where number = '${P}')`); await m.goto(B + `/plan/${P}`); await m.waitForTimeout(300); }
  await m.getByText('Tu banco rechazó el cobro').first().waitFor();
  ok(sql(`select s.status || '|' || fail_count from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = '${P}'`) === 'paused|3', 'rechazo 3: plan en pausa');
  ok(sql(`select count(*) from notifications where tpl = 'biz_plan_no_cobro' and ref_id = '${P}'`) === '1', 'HGR-32 · al tercer rechazo también se avisa al negocio (una vez)');
  // 29 nov (0245) · El aviso de cada «no» del banco dice lo que sigue (plan_rechazo): el día del reintento las dos primeras veces y, al tercero, la pausa
  // y qué hacer (plan_fallo decía «en 2 días» también al tercero).
  ok(sql(`select count(*) from notifications where tpl = 'plan_rechazo' and ref_id = '${P}'`) === '3' && sql(`select count(*) from notifications where tpl = 'plan_fallo' and ref_id = '${P}'`) === '0', 'aviso en cada rechazo (plan_rechazo)');
  { const [b1, b3] = [sql(`select body from notifications where tpl = 'plan_rechazo' and ref_id = '${P}' order by id limit 1`), sql(`select body from notifications where tpl = 'plan_rechazo' and ref_id = '${P}' order by id desc limit 1`)];
    ok(/no se cobró nada\. Lo intentamos otra vez el \d+ (?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)/.test(b1) && /quedó en pausa/.test(b3) && /cambies la tarjeta en tu plan/.test(b3) && !/otra vez/.test(b3), `el primero dice el día del reintento y el tercero la pausa y qué hacer («${b3}»)`); }
  await m.screenshot({ path: OUT + 'l3-plan-banco-m.png', fullPage: true });
  await clic(m.getByRole('button', { name: 'Cambiar la tarjeta' }));
  await clic(m.getByRole('button', { name: /^Usar Visa ·· 4242/ }));
  await m.getByText('PLAN ACTIVO').first().waitFor();
  ok(/^active\|0\|2\|pm_sim_/.test(sql(`select s.status || '|' || fail_count || '|' || charges_ok || '|' || payment_method from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = '${P}'`)), 'cambiar la tarjeta: activo y se cobró el período pendiente');
  // ── 29 nov (LAUNCH 9q, 0249) · El negocio sin cuenta de cobro: el plan espera (no es «tu banco rechazó»), sin visitas ni cobros; el plan, el panel y el
  // Super Admin lo dicen; con la cuenta, sigue solo ──
  {
    const SUB = `(select id from plan_subscriptions where operation_id = (select id from operations where number = '${P}'))`, cobros0 = sql(`select charges_ok from plan_subscriptions where id = ${SUB}`);
    const vis0 = sql(`select number from operations where kind = 'appointment' and details->>'plan' = '${P}' and status = 'confirmed' and scheduled_at > now() order by scheduled_at limit 1`);
    sql(`update stripe_accounts set charges_enabled = false where business_id = '${D}'`);
    sql(`update plan_subscriptions set next_charge_on = '${hoy()}', retry_on = null where id = ${SUB}`);
    try {
      await m.goto(B + `/plan/${P}`); await m.getByText('EN ESPERA').first().waitFor();
      ok(!!(await vis(m.getByText('El negocio todavía no puede cobrar tu plan'))) && !(await vis(m.getByRole('button', { name: 'Reanudar' }))) && !(await vis(m.getByRole('button', { name: 'Cambiar la tarjeta' }))) && !(await vis(m.getByText('PRÓXIMAS VISITAS'))),
        'sin cuenta de cobro del negocio: EN ESPERA · «El negocio todavía no puede cobrar tu plan», sin «Reanudar», «Cambiar la tarjeta» ni próximas visitas');
      ok(sql(`select status || '|' || fail_count || '|' || (account_wait_at is not null) || '|' || charges_ok from plan_subscriptions where id = ${SUB}`) === `paused|0|true|${cobros0}`, 'el plan espera sin contar un fallo ni cobrar');
      ok(!vis0 || sql(`select status || '|' || cancel_reason from operations where number = '${vis0}'`) === 'cancelled|plan_sin_cuenta', `su próxima visita se quitó (${vis0 || 'no había'})`);
      ok(sql(`select count(*) from notifications where tpl = 'plan_espera_negocio' and ref_id = '${P}'`) === '1' && sql(`select count(*) from notifications where tpl = 'biz_plan_sin_cuenta' and ref_id = '${P}'`) === '1'
        && sql(`select count(*) from notifications where tpl = 'plan_rechazo' and ref_id = '${P}'`) === '3' && Number(sql(`select count(*) from money_alerts where kind = 'account_missing' and business_id = '${D}'`)) >= 1,
        'avisos: al cliente «tu plan está en espera» y al negocio «conecta tu cuenta de cobro» (ninguno más de «tu banco rechazó»), y la alerta al equipo');
      await m.screenshot({ path: OUT + 'l5-plan-espera-m.png', fullPage: true });
      const md = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); globalThis.__p.push(md); md.on('pageerror', e => err.push('escritorio ' + e.message)); await entrar(md, '5705550122');
      await md.goto(B + `/plan/${P}`); await md.getByText('EN ESPERA').first().waitFor(); await md.screenshot({ path: OUT + 'l5-plan-espera-d.png', fullPage: true });
      // El panel del negocio (escritorio y teléfono) y el Super Admin.
      const hd = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); globalThis.__p.push(hd); hd.on('pageerror', e => err.push('panel ' + e.message)); await entrar(hd, '5705550233');
      await hd.goto(B + `/panel/${D}/hoy`); await hd.getByText('SIN CUENTA DE COBRO').first().waitFor();
      ok(!!(await vis(hd.getByText(/Conecta tu cuenta de cobro en Cobros y plan/))), 'panel: la fila del plan dice «SIN CUENTA DE COBRO» y qué hacer');
      await hd.screenshot({ path: OUT + 'l6-panel-espera-d.png', fullPage: true });
      const hm = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); globalThis.__p.push(hm); hm.on('pageerror', e => err.push('panel teléfono ' + e.message)); await entrar(hm, '5705550233');
      await hm.goto(B + `/panel/${D}/hoy`); await hm.getByText('SIN CUENTA DE COBRO').first().waitFor(); await hm.screenshot({ path: OUT + 'l6-panel-espera-m.png', fullPage: true });
      // La fila en la vista del teléfono (la página entera deja la barra fija de abajo encima de lo que queda debajo de ella).
      await hm.getByText('SIN CUENTA DE COBRO').first().scrollIntoViewIfNeeded(); await hm.mouse.wheel(0, 120); await hm.waitForTimeout(200); await hm.screenshot({ path: OUT + 'l6-panel-espera-fila-m.png' });
      const ad = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); globalThis.__p.push(ad); ad.on('pageerror', e => err.push('admin ' + e.message)); await entrar(ad, '5705550199');
      await ad.goto(B + `/admin/transacciones?tab=plan&q=${P}`); await ad.getByText(/en espera: el negocio no tiene su cuenta de cobro conectada/).first().waitFor();
      ok(true, 'Super Admin › Transacciones: «en espera: el negocio no tiene su cuenta de cobro conectada (sin visitas ni cobros)»');
      await ad.screenshot({ path: OUT + 'l7-admin-espera-d.png', fullPage: true });
    } finally { sql(`update stripe_accounts set charges_enabled = true where business_id = '${D}'`); }
    // Con la cuenta conectada, sigue solo: activo, su próxima visita creada y «tu plan sigue»; no se cobra hasta ese día.
    await m.goto(B + `/plan/${P}`); await m.getByText('PLAN ACTIVO').first().waitFor();
    ok(sql(`select status || '|' || (account_wait_at is null) || '|' || (next_charge_on = next_visit_on) || '|' || (next_visit_on > '${hoy()}'::date) || '|' || charges_ok from plan_subscriptions where id = ${SUB}`) === `active|true|true|true|${cobros0}`
      && sql(`select count(*) from notifications where tpl = 'plan_sigue' and ref_id = '${P}'`) === '1'
      && sql(`select count(*) from operations where kind = 'appointment' and details->>'plan' = '${P}' and status = 'confirmed' and scheduled_at > now()`) === '1',
      'con la cuenta conectada, sigue solo: activo, la próxima visita creada y ese día se cobra; «tu plan sigue» una vez');
  }
  // ── Panel ──
  const h = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); globalThis.__p.push(h); h.on('pageerror', e => err.push('panel ' + e.message)); await entrar(h, '5705550233');
  await h.goto(B + `/panel/${D}/hoy`); await h.getByText(/TUS PLANES · 1 ACTIVO/).waitFor(); ok(!!(await vis(h.getByText(/Marisol P\. · Mantenimiento de la casa/))), 'panel: Tus planes · Marisol');
  await h.screenshot({ path: OUT + 'l4-panel-planes-d.png', fullPage: true });
  // ── Cancelar ──
  await clic(m.getByRole('button', { name: 'Cancelar el plan' })); await clic(m.getByRole('button', { name: 'Sí, cancelar' }));
  await m.getByText('CANCELADO').first().waitFor();
  // 9b-1 · El segundo cobro (el del período pendiente) puede llegar a la pantalla un instante después de «CANCELADO»: se espera el texto (10 s).
  { let T = ''; for (let i = 0; i < 40 && !/Cobrado en total: \$298/.test(T); i++) { T = (await m.innerText('body')).replace(/\s+/g, ' '); if (!/Cobrado en total: \$298/.test(T)) await m.waitForTimeout(250); }
    ok(/Cobrado en total: \$298/.test(T), `cancelado · cobrado en total $298 (${(T.match(/Cobrado en total: \$[\d.,]+/) ?? ['sin el total'])[0]})`); }
  // 24 dic (KG) · La de un mes ya pagado sigue en pie; de los meses sin pagar no queda ninguna.
  ok(sql(`select count(*) from operations v where v.kind = 'appointment' and v.details->>'plan' = '${P}' and v.status = 'confirmed' and to_char(v.scheduled_at at time zone 'America/New_York', 'YYYY-MM') not in
          (select left(q.detail->>'next', 7) from offsession_charges q join plan_subscriptions s on q.ref_id = s.id::text join operations o on o.id = s.operation_id where q.kind = 'plan' and q.status = 'done' and o.number = '${P}')`) === '0', 'cancelar: no queda ninguna visita sin pagar');
  sql(`update plan_subscriptions set next_charge_on = '${hoy()}' where operation_id = (select id from operations where number = '${P}')`);
  await m.goto(B + `/plan/${P}`); await m.waitForTimeout(300);
  ok(sql(`select count(*) from payments p join operations o on o.id = p.operation_id where o.number = '${P}'`) === '2', 'cancelado: no se cobra más');
  ok(err.length === 0, 'sin errores: ' + err.join(' | ')); limpiar(); await b.close(); console.log('OK');
})().catch(async e => { console.error(e); try { for (const p of globalThis.__p || []) { await p.screenshot({ path: OUT + 'fail-' + Math.random().toString(36).slice(2, 6) + '.png', fullPage: true }); console.log('url', p.url()); } } catch {} try { limpiar(); } catch {} process.exit(1); });
