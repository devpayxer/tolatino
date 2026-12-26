// S-46 (24 dic, decisiones IS e IY) · «Posible estafa» en una iglesia, de punta a punta (teléfono 390 y escritorio 1360): con un reporte se frena lo nuevo y los
// recordatorios sin avisar a los demás; quien tiene su fecha en menos de un día recibe «Espera antes de ir»; si el equipo la reanuda, «Tu fecha sigue en pie»;
// si confirma, antes lee a cuántas personas se les cancela, y a cada una se le avisa una vez, sin decir por qué (y sin nombrar el lugar si es consejería).
// Deja sus solicitudes [s46i] canceladas y la iglesia como estaba. Cada comprobación escribe «✓ …».
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { entrarComo } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT, NEG = 'iglesia-adventista-hzl', ADM = '5705550199', TEL = ['5705550122', '5705550133', '5705550144', '5705550155'];
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 60; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const btn = (p, t) => p.locator('button, [role="button"]', { hasText: t });
const barrido = () => execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString();

(async () => {
  const U = TEL.map((t) => sql(`select id from users where phone = '+1${t}'`)), ITEM = sql(`select min(id) from items where business_id = '${NEG}'`);
  const PREFS = U.map((u) => sql(`select notif_prefs::text from users where id = '${u}'`)), base = Date.now() % 1000000;
  const limpiar = () => {
    sql(`update operations set status = 'cancelled', cancelled_at = now(), cancel_reason = 'prueba' where business_id = '${NEG}' and kind = 'enrollment' and details->>'s46i' = '1' and status in ('pending', 'confirmed', 'change_proposed')`);
    sql(`update queue_items set status = 'decided', decision = 'prueba', decided_at = now() where status = 'open' and queue = 'estafa' and business_id = '${NEG}'`);
    sql(`update help_requests set status = 'resolved', unpaused_at = coalesce(unpaused_at, now()) where business_id = '${NEG}' and (status <> 'resolved' or paused_at is not null and unpaused_at is null)`);
    sql(`update sanctions set lifted_at = now(), lift_reason = 'Prueba s46i' where target_kind = 'business' and target_id = '${NEG}' and lifted_at is null and reason like 'Retirado por%'`);
    sql(`update businesses set modules_off = modules_off - 'svc' where id = '${NEG}'`);
  };
  limpiar(); U.forEach((u) => sql(`update users set notif_prefs = coalesce(notif_prefs, '{}'::jsonb) || '{"quiet": false}'::jsonb where id = '${u}'`));
  let ser = 0;
  const pedir = (i, dias, estado, neutro = false) => {
    const num = `I-9${String(base).padStart(6, '0')}${ser++}`, det = { s46i: '1', k: 'clase', g1: false, no: [], for: 'yo', sms: true, svc: { es: 'Prueba s46i · Bendición', en: 'Test s46i · Blessing' }, dows: [], fecha: true, group: { es: 'En la tarde', en: 'Afternoon' }, rubro: 'fe', franja: 'tarde', neutro, plan_n: 0, item_id: ITEM, mat_app: 0, mat_cents: 0, start_min: 1439, price_cents: 0, contract_m: 0, cancel_fee_cents: 0 };
    sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, pay_mode, scheduled_at, respond_by, confirmed_at, client_key, is_test) select '${num}', 'enrollment', b.city_id, b.id, '${U[i]}', '${estado}', '${JSON.stringify(det)}'::jsonb || jsonb_build_object('starts_on', ((now() at time zone 'America/New_York')::date + ${dias})::text), 'none', now() + interval '${Math.max(dias, 0)} days', ${estado === 'pending' ? "now() + interval '5 days'" : 'null'}, ${estado === 'pending' ? 'null' : 'now()'}, gen_random_uuid(), true from businesses b where b.id = '${NEG}'`);
    return num;
  };
  const est = (x) => sql(`select status || '|' || coalesce(cancel_reason, '') || '|' || coalesce(cancelled_by, '') from operations where number = '${x}'`);
  const avisos = (x) => sql(`select coalesce(string_agg(tpl, ',' order by id), '') from notifications where ref_kind = 'enrollment' and ref_id = '${x}'`);
  const br = await chromium.launch(), err = [];
  const pag = async (tel, w = 390, h = 844) => { const c = await br.newContext({ viewport: { width: w, height: h }, ...(w < 500 ? { isMobile: true, hasTouch: true } : {}) }), p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrarComo(p, tel); return p; };
  try {
    // ── 1 · Un reporte: la iglesia en pausa ──
    const M = pedir(0, 1, 'confirmed'), P = pedir(1, 10, 'pending'), C = pedir(2, 10, 'confirmed', true), R = pedir(3, -3, 'confirmed'), RID = sql(`select id from operations where number = '${R}'`);
    sql(`update operations set status = 'done', done_at = now() where id = ${RID}`);
    const DICHO = 'Me pidieron dinero por la fecha.'; // lo que escribió la persona
    const H = sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status, body, paused_kind, paused_ref, paused_at, unpaused_at) values ('H-9${base}', ${RID}, '${NEG}', 'hzl', '${U[3]}', 'cobro', 'escalated', '${DICHO}', 'svc', '${NEG}', now(), now()) returning id`);
    const Q = sql(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('estafa', 'help_request', '${H}', '${NEG}', 'hzl', 'alta') returning id`);
    const pa = await pag(ADM, 1360, 900), caso = () => pa.goto(B + `/admin/colas?cola=estafa&caso=${Q}`);
    const pausar = async () => { await caso(); await clic(btn(pa, 'Pausar mientras decides')); await clic(btn(pa, 'Mientras revisamos la solicitud.')); await clic(pa.getByRole('button', { name: 'Pausar', exact: true })); return espera(() => sql(`select modules_off->'svc'->>'reason' like 'Pausa por revisión%' from businesses where id = '${NEG}'`) === 't'); };
    // S-99 · Una iglesia es reservada: el caso se abre con motivo, y solo entonces se lee y se decide.
    await caso(); ok(await contiene(pa, 'Ver con motivo') && !(await texto(pa)).includes(DICHO) && !(await vis(btn(pa, 'Pausar mientras decides'))), 'el caso sale reservado: ni lo que escribió ni decidir, hasta abrirlo');
    await clic(btn(pa, 'Ver con motivo')); await clic(btn(pa, 'La persona pidió ayuda y hay que revisar su caso.')); await clic(pa.getByRole('button', { name: 'Abrir', exact: true }));
    ok(await contiene(pa, DICHO) && await contiene(pa, 'Pausar mientras decides'), 'con motivo se lee y se puede decidir');
    ok(await pausar(), 'el equipo pone la iglesia en pausa mientras decide');
    barrido();
    ok(await espera(() => avisos(M) === 'insc_fen_espera'), 'quien tiene su fecha mañana: «Espera antes de ir», y no «Es mañana»');
    ok([P, C].every((x) => avisos(x) === '') && est(P) === 'pending||' && est(C) === 'confirmed||', 'los demás no se enteran y su fecha sigue');
    barrido(); ok(avisos(M) === 'insc_fen_espera', 'el aviso sale una vez');
    const p0 = await pag(TEL[0]); await p0.goto(B + `/insc/${M}`);
    ok(await contiene(p0, 'EN ESPERA') && await contiene(p0, 'No vayas todavía'), 'su pantalla dice «En espera»'); await p0.waitForTimeout(500); await p0.screenshot({ path: OUT + 's46i-espera-m.png', fullPage: true });

    // ── 2 · Se reanuda: sigue en pie ──
    await caso(); await clic(btn(pa, 'Reanudar mientras decides')); await clic(btn(pa, 'El negocio ya mandó pruebas; lo vemos con calma.')); await clic(pa.getByRole('button', { name: 'Reanudar', exact: true }));
    ok(await espera(() => sql(`select modules_off ? 'svc' from businesses where id = '${NEG}'`) === 'f'), 'el equipo la reanuda'); barrido(); barrido();
    ok(await espera(() => /^insc_fen_espera,(insc_fen_sigue,insc_fen_empieza|insc_fen_empieza,insc_fen_sigue)$/.test(avisos(M))), 'a quien esperaba: «Tu fecha sigue en pie», y vuelve su recordatorio');
    await p0.reload(); ok(await contiene(p0, 'CONFIRMADA') && !(await texto(p0)).includes('EN ESPERA'), 'su pantalla vuelve a «Confirmada»');

    // Una fecha que pasó mientras se revisaba: al reanudar se cancela y se le dice; no se le pide reseña.
    ok(await pausar(), 'en pausa para la que pasa'); const D = pedir(3, 1, 'confirmed'); barrido(); ok(await espera(() => avisos(D) === 'insc_fen_espera'), 'también espera');
    sql(`update operations set details = details || jsonb_build_object('starts_on', ((now() at time zone 'America/New_York')::date - 1)::text) where number = '${D}'`); barrido(); barrido();
    ok(est(D) === 'confirmed||' && avisos(D) === 'insc_fen_espera', 'en espera no se da por terminada aunque pase su día');
    ok(Number(sql(`select count(*) from operations where number = '${D}' and status = 'confirmed'`)) === 1, 'sigue contando como pendiente');
    sql(`update businesses set modules_off = modules_off - 'svc' where id = '${NEG}'`); barrido(); barrido();
    ok(await espera(() => est(D) === 'cancelled|cierre_equipo|system' && avisos(D) === 'insc_fen_espera,insc_fen_paso'), 'al volver el lugar: su fecha pasó, se canceló y puede pedir otra');
    sql(`update help_requests set unpaused_at = coalesce(unpaused_at, now()) where id = ${H}`);

    // ── 3 · Se confirma: se cancela lo pendiente ──
    ok(await pausar(), 'otra vez en pausa'); const W = pedir(3, 1, 'confirmed'); barrido(); ok(await espera(() => avisos(W) === 'insc_fen_espera'), 'otra que espera, y su día pasa');
    sql(`update operations set details = details || jsonb_build_object('starts_on', ((now() at time zone 'America/New_York')::date - 1)::text) where number = '${W}'`); await caso(); await clic(btn(pa, 'Sancionar'));
    ok(await contiene(pa, 'Se cancela lo pendiente de 4 personas y se les avisa, sin decir por qué. No se puede deshacer.'), 'antes de confirmar se lee a cuántas personas se les cancela');
    await pa.waitForTimeout(500); await pa.screenshot({ path: OUT + 's46i-confirmar-d.png', fullPage: true });
    await clic(btn(pa, 'La ayuda de la iglesia es gratis.')); await clic(pa.getByRole('button', { name: 'Sancionar', exact: true }).last());
    ok(await espera(() => [M, P, C, W].every((x) => est(x) === 'cancelled|cierre_equipo|admin')), 'lo confirmado y lo que esperaba respuesta se cancela');
    ok(await espera(() => avisos(P) === 'insc_fen_seg_cx' && avisos(C) === 'insc_fen_seg_cx' && avisos(M).endsWith('insc_fen_seg_cx')), 'a cada persona, su aviso'); barrido();
    ok(avisos(P) === 'insc_fen_seg_cx' && sql(`select count(*) from operations where number in ('${M}', '${P}', '${C}') and details ? 'segAt'`) === '3', 'el barrido no lo repite');
    const tx = [P, C].map((x) => sql(`select title || ' ' || body from notifications where ref_kind = 'enrollment' and ref_id = '${x}' order by id desc limit 1`));
    ok(!tx.some((t) => /estafa|segurid|reporte|dinero/i.test(t)) && tx[0].includes('No es culpa tuya') && !/advent/i.test(tx[1]), 'ningún aviso dice por qué, y el de consejería no nombra el lugar');
    ok(est(R) === 'done||', 'lo que ya pasó no se toca');
    ok(sql(`select (after->>'causa') || '|' || (after->>'canceladas') from audit_entries where action = 'ayuda.estafa.sancionar' and target_id = '${NEG}' order by id desc limit 1`) === 'seguridad|4', 'la auditoría guarda la causa y cuántas se cancelaron');
    await p0.reload(); ok(await contiene(p0, 'La canceló To’Latino') && !(await texto(p0)).includes('La cancelaste tú'), 'su pantalla dice quién la canceló'); await p0.waitForTimeout(500); await p0.screenshot({ path: OUT + 's46i-cancelada-m.png', fullPage: true });
    ok(!err.length, `sin errores en la página${err.length ? ': ' + err[0] : ''}`);
    console.log(`\n✓ s46-iglesia: ${n}/${n}`);
  } catch (e) { console.error('✗ s46-iglesia:', e.message); process.exitCode = 1; } finally {
    await br.close(); limpiar();
    U.forEach((u, i) => sql(PREFS[i] ? `update users set notif_prefs = '${PREFS[i]}'::jsonb where id = '${u}'` : `update users set notif_prefs = null where id = '${u}'`));
  }
})();
