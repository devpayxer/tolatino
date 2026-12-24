// S-46 (23 dic, decisiones IS e IY) · Ocultar un evento desde el Super Admin, de punta a punta contra el simulador de pagos (teléfono 390 y escritorio 1360).
// Por «Seguridad o posible estafa»: antes de confirmar se ve a cuántas personas y cuánto se devuelve; en el mismo acto se cancela lo que no ha empezado, cada
// comprador recibe todo de vuelta (en tandas: lo que falta lo sigue el barrido, sin repetir), y los pagos de eventos del organizador quedan congelados (la base
// no deja pagar) hasta que el equipo los suelta con un motivo. Lo que ya empezó no se devuelve solo: va a la cola. Por «Otra cosa»: nada se cancela y los
// recordatorios siguen. Deja sus eventos [s46e] cancelados y al organizador sin congelar. Cada comprobación escribe «✓ …».
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process'); const crypto = require('crypto');
const { entrarComo } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT, NEG = 'la-terraza-night', ADM = '5705550199', TEL = ['5705550122', '5705550299', '5705550288'], DUENO = '5705550366';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const sqlErr = (q) => { try { sql(q); return ''; } catch (e) { return String(e.stderr || e.message); } };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 60; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const btn = (p, t) => p.locator('button, [role="button"]', { hasText: t });
const uid = (t) => sql(`select id from users where phone = '+1${t}'`);
const barrido = () => execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString();
const TAG = `[s46e ${Date.now().toString(36)}]`;

(async () => {
  const U = TEL.map(uid), ADMID = uid(ADM), DUE = uid(DUENO);
  const PREFS = U.map((u) => sql(`select notif_prefs::text from users where id = '${u}'`));
  const limpiar = () => {
    sql(`delete from platform_config where key = 'evt_cancelar_lote'`);
    sql(`update tickets set status = 'void', void_reason = 'prueba' where status in ('valid', 'used') and event_id in (select id from events where title->>'es' like '%[s46e %')`);
    sql(`update rsvps set status = 'cancelled' where status = 'going' and event_date_id in (select d.id from event_dates d join events e on e.id = d.event_id where e.title->>'es' like '%[s46e %')`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where title->>'es' like '%[s46e %' and status <> 'cancelled'`);
    sql(`update event_organizers set pay_frozen_at = null, pay_frozen_by = null, pay_frozen_reason = null where business_id = '${NEG}'`);
    sql(`begin; set local session_replication_role = replica; delete from event_settlements where event_id in (select id from events where title->>'es' like '%[s46e %'); commit;`);
    sql(`update queue_items set status = 'decided', decision = 'prueba', decided_at = now() where status = 'open' and queue = 'evtpago' and business_id = '${NEG}'`);
  };
  limpiar();
  const CLEARED = sql(`select payout_cleared_at is not null from event_organizers where business_id = '${NEG}'`);
  sql(`insert into event_organizers (business_id, city_id, payout_cleared_at) values ('${NEG}', 'hzl', now()) on conflict (business_id) do update set payout_cleared_at = coalesce(event_organizers.payout_cleared_at, now())`);
  TEL.forEach((t, i) => { sql(`update users set notif_prefs = coalesce(notif_prefs, '{}'::jsonb) || '{"quiet": false}'::jsonb where id = '${U[i]}'`); sql(`update payment_methods set is_default = false where user_id = '${U[i]}'`);
    sql(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ('${U[i]}', 'pm_sim_visa_4242_${crypto.createHash('md5').update(t).digest('hex').slice(0, 8)}', 'visa', '4242', '12/30', true, 'active', true) on conflict (stripe_pm_id) do update set is_default = true, status = 'active'`); });
  const evento = (titulo, dias, entrada = 'tickets') => {
    const tk = entrada === 'tickets' ? JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 30, off: false }]) : '[]';
    const id = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, addons_cfg)
      values ('', 'hzl', '${NEG}', 'noche', '{"es":"${titulo} ${TAG}","en":"${titulo} ${TAG}"}', (now() at time zone 'America/New_York')::date + ${dias}, 1200, 1380, '${entrada}', 'live', now(), now(), '${ADMID}', 30, '${ADMID}', 0, '${tk}'::jsonb, '[]'::jsonb, '[]'::jsonb) returning id`).split('\n')[0];
    sql(`select evt_sincronizar_fechas(${id})`);
    return { id, F: sql(`select id from event_dates where event_id = ${id} order by starts_at limit 1`), SLUG: sql(`select slug from events where id = ${id}`), T: sql(`select min(id) from ticket_types where event_id = ${id}`) };
  };
  const pago = (num) => sql(`select p.status || '|' || p.amount_cents || '|' || p.refunded_cents from payments p join operations o on o.id = p.operation_id where o.number = '${num}'`);
  const liq = (fid) => sql(`select status || '|' || coalesce(hold_kind, '') from event_settlements where event_date_id = ${fid}`);
  const br = await chromium.launch(), err = [];
  const pag = async (tel, w = 390, h = 844) => { const c = await br.newContext({ viewport: { width: w, height: h }, ...(w < 500 ? { isMobile: true, hasTouch: true } : {}) }), p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrarComo(p, tel); return p; };
  const comprar = async (p, e, k) => {
    await p.goto(B + `/eventos/${e.SLUG}/boletos?fecha=${e.F}`);
    for (let i = 0; i < k; i++) await clic(p.locator(`[data-tipo="${e.T}"] >> text="+"`));
    await clic(btn(p, 'Continuar')); await p.waitForURL(/\/eventos\/pagar\//); await clic(btn(p, /^Pagar \$/)); await p.waitForURL(/\/eventos\/orden\/B-/, { timeout: 25000 });
    return p.url().split('/').pop();
  };
  try {
    const P = []; for (const t of TEL) P.push(await pag(t));
    const pa = await pag(ADM, 1360, 900), pm = await pag(ADM);

    // ── 1 · Un evento que ya pasó, con su pago pendiente; uno por delante con tres compradores ──
    const V = evento('Ya pasó', 6), OV = await comprar(P[0], V, 1);
    sql(`update event_dates e set starts_at = (d.x + time '20:00') at time zone 'America/New_York', doors_at = (d.x + time '19:30') at time zone 'America/New_York', ends_at = (d.x + time '23:00') at time zone 'America/New_York', local_date = d.x from (select (now() at time zone 'America/New_York')::date - 9 as x) d where e.id = ${V.F}`);
    sql(`insert into event_settlements (event_date_id) values (${V.F}) on conflict do nothing`);
    ok(liq(V.F) === 'pending|', 'una fecha que ya pasó tiene su pago pendiente');
    const A = evento('Fiesta dudosa', 5), O = [await comprar(P[0], A, 2), await comprar(P[1], A, 1), await comprar(P[2], A, 1)];
    ok(O.map(pago).join() === 'captured|3000|0,captured|1500|0,captured|1500|0', 'tres personas compran para dentro de 5 días');

    // ── 2 · Antes de confirmar: cuántas personas y cuánto ──
    const abrir = async (p, id, boton) => { await p.goto(B + `/admin/eventos/${id}`); await clic(btn(p, boton)); };
    await abrir(pm, A.id, 'Ocultar del módulo');
    const confirmar = (p) => p.getByRole('button', { name: 'Ocultar', exact: true });
    await clic(btn(pm, 'Otra cosa: fotos, datos, repetido')); await pm.waitForTimeout(600);
    ok(!(await texto(pm)).includes('se devuelve $'), '«Otra cosa» no habla de devolver nada');
    await clic(btn(pm, 'Seguridad o posible estafa'));
    ok(await contiene(pm, 'Se cancela y se devuelve $60.00 a 3 personas. No se puede deshacer.') && await contiene(pm, 'Los pagos de eventos del organizador quedan congelados.'), '«Seguridad» enseña antes de confirmar: $60.00 a 3 personas y que los pagos se congelan');
    await pm.waitForTimeout(500); ok(await pm.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'teléfono: sin scroll horizontal'); await pm.screenshot({ path: OUT + 's46e-previo-m.png', fullPage: true });
    ok(await (await vis(confirmar(pm))).isDisabled(), 'sin escribir el motivo no deja confirmar');

    // ── 3 · Ocultar por seguridad: en el acto se cancela, se devuelve y se congela ──
    sql(`insert into platform_config (key, value, updated_by) values ('evt_cancelar_lote', '1', '${ADMID}') on conflict (key) do update set value = excluded.value`);
    await clic(btn(pm, 'Evento falso o engañoso')); await clic(confirmar(pm));
    ok(await contiene(pm, 'Oculto por seguridad.', 40000), 'el equipo confirma y la pantalla dice qué pasó');
    ok(sql(`select status || '|' || (hidden_at is not null) || '|' || hidden_cause from events where id = ${A.id}`) === 'cancelled|true|seguridad' && sql(`select status from event_dates where id = ${A.F}`) === 'cancelled', 'el evento queda oculto por seguridad y cancelado');
    ok(sql(`select (pay_frozen_at is not null) || '|' || pay_frozen_by from event_organizers where business_id = '${NEG}'`) === `true|${ADMID}`, 'los pagos de eventos del organizador quedan congelados, con quién lo hizo');
    ok(liq(V.F) === 'held|seguridad' && sql(`select count(*) from queue_items where queue = 'evtpago' and subject_kind = 'business' and subject_id = '${NEG}' and status = 'open'`) === '1', 'lo pendiente de la fecha pasada queda retenido y el caso, en la cola');
    ok(/evt_liq_congelada/.test(sqlErr(`begin; update event_settlements set status = 'pending', hold_kind = null where event_date_id = ${V.F}; update event_settlements set status = 'paying' where event_date_id = ${V.F}; commit;`)), 'la base no deja pagar mientras estén congelados');
    ok(O.filter((x) => pago(x).startsWith('refunded')).length === 1 && sql(`select count(*) from event_cancellations where event_id = ${A.id} and status = 'running'`) === '1', 'con la tanda de 1, una orden ya se devolvió y las otras siguen');
    ok(sql(`select (after->>'causa') || '|' || (after->>'por_devolver') || '|' || (after->>'pagos_de_eventos') from audit_entries where action = 'evt.ocultar' and target_id = '${A.id}' order by id desc limit 1`) === 'seguridad|3|congelados', 'la auditoría guarda la causa, cuántas órdenes se devuelven y que los pagos se congelan');

    // ── 4 · El caso en la cola: lo que falta ──
    const caso = sql(`select id from queue_items where queue = 'evtpago' and subject_kind = 'business' and subject_id = '${NEG}' and status = 'open'`);
    await pa.goto(B + `/admin/colas?cola=evtpago&caso=${caso}`);
    ok(await contiene(pa, 'faltan 2, siguen solas') && /RETENIDO AL ORGANIZADOR \$1\d\.\d\d FECHAS YA PASADAS 1/.test(await texto(pa)), 'la cola enseña cuántas órdenes faltan y lo que se le retiene al organizador por la fecha que ya pasó');
    await pa.waitForTimeout(600); await pa.screenshot({ path: OUT + 's46e-caso-d.png', fullPage: true });
    barrido(); barrido();
    ok(await espera(() => O.every((x) => pago(x).startsWith('refunded'))) && O.map(pago).join() === 'refunded|3000|3000,refunded|1500|1500,refunded|1500|1500', 'el barrido termina: a cada quien, todo lo que pagó');
    barrido(); ok(sql(`select count(*) from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id where o.number in ('${O.join("', '")}')`) === '3', 'otro barrido no devuelve nada dos veces');
    ok(pago(OV) === 'captured|1500|0' && liq(V.F) === 'held|seguridad', 'la fecha que ya pasó no se devuelve sola y su pago sigue retenido');
    // Una en camino al congelar: la que nunca se mandó vuelve a retenida; la que ya se mandó no se manda otra vez.
    const camino = (mandada) => sql(`begin; set local session_replication_role = replica; update event_settlements set status = 'paying', hold_kind = null, base_cents = 1350, net_cents = 1350, destination = 'acct_sim_x', paying_at = now() - interval '5 minutes', sent_at = ${mandada ? "now() - interval '4 minutes'" : 'null'}, transfer_id = null, key_from = null where event_date_id = ${V.F}; commit;`);
    camino(true); barrido(); ok(liq(V.F) === 'paying|' && sql(`select transfer_id is null and attempts = 0 from event_settlements where event_date_id = ${V.F}`) === 't', 'congelado: un pago que ya se había mandado no se manda otra vez');
    camino(false); barrido(); ok(await espera(() => liq(V.F) === 'held|seguridad') && sql(`select net_cents || '|' || (transfer_id is null) from event_settlements where event_date_id = ${V.F}`) === '0|true', 'congelado: un pago en camino que no se había mandado vuelve a retenido, sin transferir');

    // ── 5 · Lo que lee cada quien ──
    const av = U.map((u) => sql(`select title || ' ' || body from notifications where user_id = '${u}' and tpl = 'evt_cancelado' order by id desc limit 1`));
    ok(av.every((t) => t.includes('se canceló') && t.includes('Fiesta dudosa') && /cargos incluidos/.test(t) && /días hábiles|va en camino a tu tarjeta/.test(t)) && !av.some((t) => /estafa|segurid|falso|engañ|sospech/i.test(t)), 'a cada comprador: se canceló y su dinero, sin acusar a nadie');
    ok(/Se canceló y a cada persona se le devuelve lo que pagó\. Tus pagos de eventos quedan retenidos/.test(sql(`select body from notifications where user_id = '${DUE}' and tpl = 'evt_oculto_seguridad' order by id desc limit 1`)), 'al organizador: el motivo, que se canceló, que sus pagos esperan y que puede apelar');
    await P[1].goto(B + `/eventos/orden/${O[1]}`); ok(!/estafa|falso o engañoso/i.test(await texto(P[1])), 'la orden del comprador tampoco enseña el motivo del equipo');

    // ── 6 · Volver a mostrar no revive ni suelta; soltar es una decisión con motivo ──
    await abrir(pa, A.id, 'Volver a mostrar'); await clic(btn(pa, 'Apelación aceptada')); await clic(pa.getByRole('button', { name: 'Mostrar', exact: true }));
    ok(await espera(() => sql(`select hidden_at is null from events where id = ${A.id}`) === 't') && sql(`select status from events where id = ${A.id}`) === 'cancelled' && sql(`select pay_frozen_at is not null from event_organizers where business_id = '${NEG}'`) === 't', 'volver a mostrar: lo cancelado sigue cancelado y los pagos siguen congelados');
// Lo que lee el organizador mientras está oculto: la frase fija, nunca el motivo del equipo (se vuelve a ocultar solo en la base, un momento, para mirarlo).
    { const po = await pag(DUENO);
      sql(`begin; set local session_replication_role = replica; update events set hidden_at = now(), hidden_cause = 'seguridad', hidden_reason = 'Tres denuncias de estafa' where id = ${A.id}; commit;`);
      for (const [n, p, w, h] of [['m', po, 390, 844], ['d', po, 1360, 900]]) { await p.setViewportSize({ width: w, height: h }); await p.goto(B + `/panel/${NEG}/eventos?det=evt:${A.id}`); await p.getByText(/Estamos revisando tu evento por seguridad/).first().waitFor(); const x = await texto(p); ok(!/denuncia|estafa/i.test(x), `el organizador lee la frase fija, sin el motivo del equipo (${n})`); await p.screenshot({ path: `${OUT}s46e-organizador-${n}.png` }); }
      sql(`begin; set local session_replication_role = replica; update events set hidden_at = null, hidden_cause = null, hidden_reason = null where id = ${A.id}; commit;`); }
    // Seguridad · S-96 · Con una devolución que no salió, soltar tiene un segundo paso, con las cifras y el motivo en blanco.
    const DEV = sql(`select r.id || '|' || p.id || '|' || p.status || '|' || p.refunded_cents from refunds r join payments p on p.id = r.payment_id where p.business_id = '${NEG}' and p.operation_id = (select id from operations where number = '${O[0]}') order by r.id desc limit 1`).split('|');
    sql(`begin; set local session_replication_role = replica; update refunds set status = 'failed' where id = ${DEV[0]}; update payments set status = 'captured', refunded_cents = 0 where id = ${DEV[1]}; commit;`);
    for (const [n, p] of [['m', pm], ['d', pa]]) {
      await p.goto(B + `/admin/colas?cola=evtpago&caso=${caso}`); await clic(btn(p, 'Soltar los pagos')); await clic(btn(p, 'Revisado: no era una estafa')); await clic(p.getByRole('button', { name: 'Soltar', exact: true }));
      await p.getByText(/queda 1 devolución por \$/).first().waitFor(); await p.screenshot({ path: `${OUT}s46e-soltar-igual-${n}.png` });
      ok(await (await vis(p.getByRole('button', { name: 'Soltar de todos modos', exact: true }))).isDisabled() && (await p.locator('textarea').last().inputValue()) === '' && sql(`select pay_frozen_at is not null from event_organizers where business_id = '${NEG}'`) === 't', `el segundo paso nace en blanco y nada se ha soltado (${n})`);
    }
    await pa.locator('textarea').last().fill('El banco confirmó que la devolución sale mañana'); await clic(pa.getByRole('button', { name: 'Soltar de todos modos', exact: true }));
    ok(await espera(() => sql(`select pay_frozen_at is null from event_organizers where business_id = '${NEG}'`) === 't') && liq(V.F) === 'pending|' && sql(`select status || '|' || decision from queue_items where id = ${caso}`) === 'decided|soltar', 'soltar con su motivo: los pagos vuelven a su día y el caso se cierra');
    sql(`begin; set local session_replication_role = replica; update refunds set status = 'done' where id = ${DEV[0]}; update payments set status = '${DEV[2]}', refunded_cents = ${DEV[3]} where id = ${DEV[1]}; commit;`);

    // ── 7 · «Otra cosa»: lo comprado sigue; y si resulta ser una estafa, pasa a seguridad ──
    const C = evento('Fotos repetidas', 1), OC = await comprar(P[0], C, 1), G = evento('Gratis mañana', 1, 'rsvp');
    sql(`insert into rsvps (event_date_id, user_id, party, status) values (${G.F}, '${U[1]}', 1, 'going')`); sql(`begin; set local session_replication_role = replica; update rsvps set created_at = now() - interval '3 hours' where event_date_id = ${G.F}; commit;`);
    for (const x of [C, G]) { await abrir(pa, x.id, 'Ocultar del módulo'); await clic(btn(pa, 'Otra cosa: fotos, datos, repetido')); await clic(btn(pa, 'Reportes de vecinos')); await clic(confirmar(pa)); ok(await espera(() => sql(`select hidden_cause from events where id = ${x.id}`) === 'otra'), 'oculto por otra cosa'); }
    ok(sql(`select status from events where id = ${C.id}`) === 'live' && pago(OC) === 'captured|1500|0' && sql(`select pay_frozen_at is null from event_organizers where business_id = '${NEG}'`) === 't', 'nada se cancela, nada se devuelve y los pagos siguen');
    // La hora más temprana que admite la Configuración son las 6: se baja aquí (y se repone al salir) para que la prueba valga también de madrugada.
    sql(`begin; set local session_replication_role = replica; update config_keys set min = 0 where key = 'evt_recordatorio_hora'; insert into platform_config (key, value, updated_by) values ('evt_recordatorio_hora', '0', '${ADMID}') on conflict (key) do update set value = excluded.value; select pg_notify('tl_config', 'evt_recordatorio_hora'); commit;`);
    barrido();
    const recordado = await espera(() => sql(`select count(*) from notifications where user_id = '${U[1]}' and tpl = 'rsvp_recordatorio' and ref_id = '${G.id}'`) === '1');
    sql(`begin; set local session_replication_role = replica; update config_keys set min = 6 where key = 'evt_recordatorio_hora'; commit;`); // la hora mínima vuelve a la suya antes de mirar
    ok(recordado, 'quien iba gratis recibe su recordatorio igual');
    await abrir(pa, C.id, 'Es por seguridad'); ok(await contiene(pa, 'Se cancela y se devuelve $15.00 a 1 persona.'), 'un evento ya oculto puede pasar a seguridad, con la misma cuenta antes de confirmar');
    await clic(btn(pa, 'Evento falso o engañoso')); await clic(pa.getByRole('button', { name: 'Pasar a seguridad', exact: true }));
    ok(await espera(() => pago(OC) === 'refunded|1500|1500') && sql(`select status || '|' || hidden_cause from events where id = ${C.id}`) === 'cancelled|seguridad', 'al pasar a seguridad se cancela y se devuelve');

    // ── 8 · Una serie con una fecha ya empezada: esa sigue; las demás se cancelan ──
    const S = evento('Serie', 7); const OS1 = await comprar(P[1], S, 1);
    sql(`update event_dates set starts_at = now() - interval '20 minutes', doors_at = now() - interval '50 minutes', ends_at = now() + interval '3 hours', local_date = (now() at time zone 'America/New_York')::date where id = ${S.F}`);
    const F2 = sql(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, day_index, geom) select event_id, city_id, starts_at + interval '7 days', ends_at + interval '7 days', doors_at + interval '7 days', local_date + 7, 0, geom from event_dates where id = ${S.F} returning id`);
    await abrir(pa, S.id, 'Ocultar del módulo'); await clic(btn(pa, 'Seguridad o posible estafa'));
    ok(await contiene(pa, 'Nadie tiene un boleto pagado por devolver.') && await contiene(pa, '1 orden es de fechas que ya empezaron'), 'antes de confirmar dice que la orden de la fecha empezada va a mano');
    await clic(btn(pa, 'Evento falso o engañoso')); await clic(confirmar(pa));
    ok(await espera(() => sql(`select count(*) from queue_items where queue = 'evtpago' and subject_id = '${NEG}' and status = 'open'`) === '1'), 'el caso está abierto');
    await pa.goto(B + `/admin/colas?cola=evtpago&caso=${sql(`select id from queue_items where queue = 'evtpago' and subject_id = '${NEG}' and status = 'open'`)}`);
    ok(await contiene(pa, 'CASO POR CASO') && await contiene(pa, '1 orden · cobrado $15.00'), 'la cola pone la fecha empezada para mirarla caso por caso'); await pa.waitForTimeout(500); await pa.screenshot({ path: OUT + 's46e-caso2-d.png', fullPage: true });
    ok(await espera(() => sql(`select status from event_dates where id = ${F2}`) === 'cancelled') && sql(`select status from event_dates where id = ${S.F}`) === 'scheduled' && pago(OS1) === 'captured|1500|0', 'la fecha por delante se cancela; la que ya empezó sigue y no se devuelve sola');
    ok(sql(`select puerta_puede(${S.F}, '${DUE}', null) || '|' || puerta_puede(${F2}, '${DUE}', null)`) === 'true|false', 'la puerta de la fecha empezada sigue abierta; la de la cancelada, no');
    ok(sql(`select vivos_cx from evt_liq_calc(${S.F})`) === '0', 'cuando el equipo lo decida, esa fecha se liquida como cualquier otra');
    ok(!err.length, `sin errores en la página${err.length ? ': ' + err[0] : ''}`);
    console.log(`\n✓ s46-evento: ${n}/${n}`);
  } catch (e) { console.error('✗ s46-evento:', e.message); process.exitCode = 1; } finally {
    await br.close(); limpiar(); sql(`set session_replication_role = replica; update config_keys set min = 6 where key = 'evt_recordatorio_hora'; delete from platform_config where key = 'evt_recordatorio_hora'`);
    if (CLEARED !== 't') sql(`update event_organizers set payout_cleared_at = null where business_id = '${NEG}'`);
    U.forEach((u, i) => sql(PREFS[i] ? `update users set notif_prefs = '${PREFS[i]}'::jsonb where id = '${u}'` : `update users set notif_prefs = null where id = '${u}'`));
  }
})();
