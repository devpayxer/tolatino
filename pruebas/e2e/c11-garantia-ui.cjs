// C-11a (24 dic, 1281) · La tarjeta en garantía en la pantalla real: apagada no sale en ningún lado; el restaurante la activa, el cliente la lee antes de enviar y elige su tarjeta, cancela tarde leyendo
// el cargo, dice que no está de acuerdo, el equipo lo suelta, y el restaurante quita otro cargo. Teléfono y computadora. Precondiciones propias; al final todo vuelve a como estaba.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, BIZ = 'sabor-dominicano', P = '/panel/' + BIZ, CLI = '5705550122', DUE = '5705550133', EQ = '5705550199';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('✗ ' + m); n++; console.log('  ✓', m); };
const shot = async (p, k) => { await p.waitForTimeout(500); await p.screenshot({ path: OUT + k }); };
const cabe = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const V = (l) => l.filter({ visible: true }).first();
const de = (num, c) => sql(`select ${c} from reservation_guarantees g join operations o on o.id = g.operation_id where o.number = '${num}'`);
const limpia = () => sql(`begin; set local session_replication_role = replica;
  update operations set status = 'cancelled', sent_at = sent_at - interval '3 days' where kind = 'table' and business_id = '${BIZ}' and (user_id = (select id from users where phone = '+1${CLI}') or status in ('pending', 'confirmed', 'change_proposed'));
  update reservation_guarantees set status = 'released', reason = 'prueba', notice_owed = null where business_id = '${BIZ}' and status in ('active', 'due', 'disputed', 'charging'); delete from reservation_holds where business_id = '${BIZ}'; commit;`);
(async () => {
  const pc = sql(`select pay_card from delivery_settings where business_id = '${BIZ}'`), ajuste = sql(`select row_to_json(x) from (select auto_confirm, guarantee_on, guarantee_cents, guarantee_from from reservation_settings where business_id = '${BIZ}') x`), L4 = '0482'; // con cero delante: ningún número de la página sale así
  limpia(); sql(`update delivery_settings set pay_card = true where business_id = '${BIZ}'; update reservation_settings set auto_confirm = true, guarantee_on = false, guarantee_cents = 1000, guarantee_from = 6 where business_id = '${BIZ}'; update feature_flags set enabled = false where key = 'mesa_garantia'`);
  const pm = `pm_sim_visa_${L4}_${require('crypto').randomBytes(4).toString('hex')}`;
  sql(`update payment_methods set is_default = false where user_id = (select id from users where phone = '+1${CLI}'); insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, simulated, is_default) select id, '${pm}', 'visa', '${L4}', '12/30', true, true from users where phone = '+1${CLI}'`);
  const b = await chromium.launch(), err = [], mira = (p, t) => { p.on('pageerror', (e) => err.push(`${t} ${e.message}`)); };
  const tel = async (q, t) => { const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); mira(p, t); await entrar(p, q); return p; }, comp = async (q, t) => { const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); mira(p, t); await entrar(p, q); return p; };
  try {
    const m = await tel(CLI, 'cliente'), mpc = await comp(CLI, 'cliente-pc'), t = await tel(DUE, 'panel-tel'), d = await comp(DUE, 'panel');
    // 1 · Apagada: nadie la ve
    await t.goto(B + P + '/vendes/reservaciones'); await V(t.getByText('AVISO PARA CANCELAR O CAMBIAR')).waitFor();
    ok((await t.getByText('TARJETA EN GARANTÍA').count()) === 0, 'apagada por To’Latino: el restaurante ni la ve');
    await m.goto(B + `/n/${BIZ}?tab=rsv&p=6&d=2`); await V(m.getByText('Sin depósito ni cargo por reservar.', { exact: false })).waitFor(); ok((await m.getByText('garantía').count()) === 0, 'y el cliente tampoco');
    // 2 · El restaurante la activa
    sql(`update feature_flags set enabled = true where key = 'mesa_garantia'`);
    await t.reload(); const g = V(t.getByText('Pedir una tarjeta a los grupos grandes')); await g.scrollIntoViewIfNeeded(); await t.getByRole('switch', { name: /Pedir una tarjeta a los grupos grandes/ }).filter({ visible: true }).first().click();
    await V(t.getByText('CUÁNTO POR PERSONA')).waitFor(); await V(t.getByRole('button', { name: '$15', exact: true })).click(); await g.scrollIntoViewIfNeeded(); await shot(t, 'gar-ajustes-tel.png'); ok(await cabe(t), 'los ajustes no se desbordan en el teléfono');
    await V(t.getByRole('button', { name: 'Guardar', exact: true })).click(); await V(t.getByText('Guardado', { exact: false })).waitFor();
    ok(sql(`select guarantee_on || '|' || guarantee_cents || '|' || guarantee_from from reservation_settings where business_id = '${BIZ}'`) === 'true|1500|6', 'activada: $15 por persona desde 6');
    await d.goto(B + P + '/vendes/reservaciones'); const gd = V(d.getByText('Pedir una tarjeta a los grupos grandes')); await gd.scrollIntoViewIfNeeded(); await shot(d, 'gar-ajustes-pc.png');
    // 3 · El cliente la lee antes de enviar
    const pedir = async (p, dia) => { await p.goto(B + `/n/${BIZ}?tab=rsv&p=6&d=${dia}`); if (p === mpc) await (await hidratado(V(p.getByRole('tab', { name: 'Reservar' }).or(p.getByRole('button', { name: 'Reservar', exact: true }))))).click(); await V(p.getByText('Desde 6 personas se pide una tarjeta en garantía', { exact: false })).waitFor(); await V(p.getByText(/^(1|6|7):[03]0 PM$/)).click(); await V(p.getByRole('button', { name: 'Continuar' })).click(); await p.waitForURL(/\/reservar\?hold=/); };
    // En la computadora primero: con una mesa ya reservada, la página enseña esa reservación en vez de las horas.
    await pedir(mpc, 4); await mpc.locator('[data-screen-label="Reserva · garantía"]:visible').first().waitFor(); await shot(mpc, 'gar-antes-pc.png');
    await pedir(m, 3); const c = m.locator('[data-screen-label="Reserva · garantía"]:visible').first(); await c.scrollIntoViewIfNeeded(); const dice = (await c.innerText()).replace(/\s+/g, ' ');
    ok(/Hoy: \$0 · Garantía: \$90/.test(dice) && /48 horas/.test(dice) && new RegExp(L4).test(dice), `lee cuánto, cuándo y con qué tarjeta («${dice.slice(0, 170)}…»)`);
    await shot(m, 'gar-antes-tel.png'); ok(await cabe(m), 'no se desborda en el teléfono'); ok(await V(m.getByText('HOY NO SE COBRA NADA', { exact: false })).isVisible(), 'el botón dice que hoy no se cobra nada');
    await c.getByRole('button', { name: 'Cambiar' }).click(); await V(m.getByText('Es la garantía de tu mesa', { exact: false })).waitFor(); await shot(m, 'gar-tarjeta-tel.png'); await m.keyboard.press('Escape');
    await V(m.getByRole('button', { name: 'Enviar solicitud' })).click(); await m.waitForURL(/\/reserva\/R-/); const R1 = m.url().match(/R-\d+/)[0];
    ok(de(R1, `g.status || '|' || g.amount_cents || '|' || o.status`) === 'active|9000|confirmed' && sql(`select count(*) from payments p join operations o on o.id = p.operation_id where o.number = '${R1}'`) === '0', 'reservada: garantía de $90 y ni un cobro');
    const rec = V(m.getByText('está en garantía. Cancelas gratis', { exact: false })); await rec.scrollIntoViewIfNeeded(); await shot(m, 'gar-reservada-tel.png');
    // 4 · Cancela tarde: lee el cargo y lo acepta
    sql(`update reservation_guarantees set free_until = now() - interval '1 minute' where operation_id = (select id from operations where number = '${R1}')`);
    await m.reload(); await V(m.getByRole('button', { name: 'Cancelar reservación' })).click(); await V(m.getByRole('button', { name: 'Sí, cancelar con cargo de $90' })).waitFor(); await shot(m, 'gar-cancelar-tel.png');
    await mpc.goto(B + '/reserva/' + R1); await V(mpc.getByRole('button', { name: 'Cancelar reservación' })).click(); await V(mpc.getByRole('button', { name: 'Sí, cancelar con cargo de $90' })).waitFor(); await shot(mpc, 'gar-cancelar-pc.png');
    await V(m.getByRole('button', { name: 'Sí, cancelar con cargo de $90' })).click(); await V(m.getByText('CARGO PENDIENTE')).waitFor();
    ok(de(R1, `g.status || '|' || g.cause || '|' || coalesce(g.notice_owed, '-')`) === 'due|late|-' && sql(`select count(*) from notifications where tpl = 'mesa_gar_debe' and ref_id = '${R1}'`) === '1', 'cancelada: el cargo queda pendiente y sale su aviso');
    await shot(m, 'gar-pendiente-tel.png'); ok(await cabe(m), 'el cargo pendiente no se desborda'); await mpc.reload(); await V(mpc.getByText('CARGO PENDIENTE')).waitFor(); await shot(mpc, 'gar-pendiente-pc.png');
    // 5 · No está de acuerdo; el equipo lo suelta
    await m.locator('textarea:visible').first().fill('Avisé por la tarde'); await V(m.getByRole('button', { name: 'No estoy de acuerdo' })).click(); await V(m.getByText('está detenido mientras lo mira', { exact: false })).waitFor(); ok(de(R1, 'g.status') === 'disputed', 'dice que no está de acuerdo: el cobro se detiene');
    await d.goto(B + P + `/hoy?det=rsv:${R1}`); const nota = V(d.getByText('no está de acuerdo con el cargo de $90', { exact: false })); await nota.waitFor(); await nota.scrollIntoViewIfNeeded(); await shot(d, 'gar-panel-pc.png');
    // Ni los cuatro dígitos (sueltos, no dentro de un identificador al azar), ni la marca, ni el identificador. Buscar «4242» en toda la página cayó en el CI (51799008402) sin tarjeta a la vista: causa probable, no probada, un identificador al azar.
    const trae = (h) => [[new RegExp(`(?<![0-9A-Za-z-])${L4}(?![0-9A-Za-z-])`), 'los cuatro dígitos'], [/\bvisa\b/i, 'la marca'], [/pm_sim_|pm_[0-9A-Za-z]{8}/, 'el identificador']].flatMap(([re, q]) => { const x = re.exec(h); return x ? [`${q}: «${h.slice(Math.max(0, x.index - 90), x.index + 60).replace(/\s+/g, ' ')}»`] : []; }); // si cae, dice en qué trozo de la página
    const mia = trae(await m.content()).join(); ok(mia.includes('los cuatro dígitos') && mia.includes('la marca'), 'la persona sí lee su tarjeta: lo que se busca se encuentra');
    const suya = trae(await d.content()); ok(!suya.length, `el restaurante no recibe la tarjeta (${suya.join(' · ') || 'nada'})`);
    await t.goto(B + P + `/hoy?det=rsv:${R1}`); const nt = V(t.getByText('no está de acuerdo con el cargo de $90', { exact: false })); await nt.waitFor(); await nt.scrollIntoViewIfNeeded(); await shot(t, 'gar-panel-tel.png'); ok(await cabe(t), 'el panel no se desborda en el teléfono');
    const a = await comp(EQ, 'equipo'), at = await tel(EQ, 'equipo-tel');
    for (const [p, k] of [[at, 'tel'], [a, 'pc']]) { await p.goto(B + '/admin/transacciones'); const f = V(p.getByText('GARANTÍAS DE MESA POR DECIDIR')); await f.waitFor(); await f.scrollIntoViewIfNeeded(); await V(p.getByText('Avisé por la tarde', { exact: false })).waitFor(); await shot(p, `gar-equipo-${k}.png`); }
    ok(await cabe(at), 'Transacciones no se desborda en el teléfono');
    await V(a.getByText(new RegExp(`^${R1} · `))).click(); await V(a.getByText('QUÉ HACEMOS')).waitFor(); await shot(a, 'gar-equipo-decidir-pc.png'); await V(a.getByRole('button', { name: 'Sin cargo', exact: true }).or(a.getByRole('radio', { name: 'Sin cargo', exact: true })).or(a.getByText('Sin cargo', { exact: true }))).click();
    await V(a.getByText('El cliente mostró que sí fue o que avisó.')).click(); await V(a.getByRole('button', { name: 'Decidir', exact: true })).click(); await V(a.getByText('ya lo saben', { exact: false })).waitFor();
    ok(de(R1, `g.status || '|' || g.reason`) === 'released|equipo_suelta' && Number(sql(`select count(*) from audit_entries where action = 'transacciones.garantia_mesa' and target_id = (select id::text from operations where number = '${R1}')`)) === 1, 'el equipo lo suelta sin cargo, con su motivo en la auditoría');
    await m.reload(); await V(m.getByText('No hay ningún cargo.', { exact: false })).waitFor(); ok(true, 'el cliente lee que no hay cargo');
    // 6 · «No llegaron» con garantía; el restaurante quita el cargo
    await pedir(m, 5); await V(m.getByRole('button', { name: 'Enviar solicitud' })).click(); await m.waitForURL(/\/reserva\/R-/); const R2 = m.url().match(/R-\d+/)[0];
    sql(`update operations set scheduled_at = now() - interval '40 minutes' where number = '${R2}'`);
    await d.goto(B + P + `/hoy?det=rsv:${R2}`); await V(d.getByText('No llegaron', { exact: true })).click(); await V(d.getByText('48 horas para contestar', { exact: false })).waitFor();
    ok(de(R2, `g.status || '|' || g.cause`) === 'due|noshow' && sql(`select count(*) from notifications where ref_id = '${R2}' and tpl = 'rsv_noshow'`) === '0' && sql(`select count(*) from notifications where ref_id = '${R2}' and tpl = 'mesa_gar_debe'`) === '1', '«No llegaron»: un solo aviso, el del cargo');
    await m.goto(B + '/reserva/' + R2); await V(m.getByText('Hay un cargo pendiente de $90', { exact: false })).waitFor(); await shot(m, 'gar-no-llegaste-tel.png');
    await V(d.getByRole('button', { name: 'Quitar el cargo' })).click(); await V(d.getByText('Quitaste el cargo.', { exact: false })).waitFor(); ok(de(R2, `g.status || '|' || g.reason`) === 'released|perdonada', 'el restaurante quita el cargo');
    ok(!err.length, `sin errores en la página (${err.join(' · ').slice(0, 200)})`);
    console.log(`✓ c11-garantia-ui: ${n}/${n}`);
  } finally {
    limpia(); const x = JSON.parse(ajuste);
    sql(`update feature_flags set enabled = false where key = 'mesa_garantia'; update delivery_settings set pay_card = ${pc === 't'} where business_id = '${BIZ}'; update reservation_settings set auto_confirm = ${x.auto_confirm}, guarantee_on = ${x.guarantee_on}, guarantee_cents = ${x.guarantee_cents}, guarantee_from = ${x.guarantee_from} where business_id = '${BIZ}'; update payment_methods set status = 'removed' where stripe_pm_id = '${pm}'`);
    await b.close();
  }
})().catch((e) => { console.error('FALLO', e.message.split('\n').slice(0, 6).join(' | ')); process.exit(1); });
