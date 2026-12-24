// C-11a (24 dic) · La fila de hoy en la pantalla real: el restaurante la enciende, el cliente la ve en su página y se anota, el local lo ve en Hoy con los de la puerta, «Mesa lista» → «Voy» →
// «Se sentaron», la pausa y «Salir de la fila». Teléfono y computadora. Precondiciones propias; al final la deja apagada y sin nadie.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, BIZ = 'sabor-dominicano', P = '/panel/' + BIZ, CLI = '5705550122', DUE = '5705550133';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('✗ ' + m); n++; console.log('  ✓', m); };
const shot = async (p, k) => { await p.waitForTimeout(500); await p.screenshot({ path: OUT + k }); };
const cabe = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const nadie = () => sql(`begin; set local session_replication_role = replica; update walkin_queue set status = 'closed', ended_at = coalesce(ended_at, now()), joined_at = joined_at - interval '2 days' where business_id = '${BIZ}' or user_id = (select id from users where phone = '+1${CLI}'); commit`);
const viva = (c) => sql(`select ${c} from walkin_queue where business_id = '${BIZ}' and user_id = (select id from users where phone = '+1${CLI}') order by id desc limit 1`);
(async () => {
  const antes = sql(`select coalesce((select json_agg(h) from business_hours h where business_id = '${BIZ}' and module = ''), '[]')`);
  nadie(); sql(`update reservation_settings set queue_on = false, queue_paused = false, queue_group_min = 15, queue_party_max = 6 where business_id = '${BIZ}'`);
  sql(`update business_hours set open = true, ranges = '[["00:00","00:00"]]' where business_id = '${BIZ}' and module = ''`);
  const b = await chromium.launch(), err = [], mira = (p, t) => { p.on('pageerror', (e) => err.push(`${t} ${e.message}`)); };
  const m = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); mira(m, 'cliente'); await entrar(m, CLI);
  const mpc = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); mira(mpc, 'cliente-pc');
  const cpc = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); mira(cpc, 'cliente-pc-cuenta'); await entrar(cpc, CLI);
  const d = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); mira(d, 'panel'); await entrar(d, DUE);
  const t = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); mira(t, 'panel-tel'); await entrar(t, DUE);
  try {
    // 1 · Encenderla
    await m.goto(B + '/n/' + BIZ); await m.getByText('Reservar mesa').first().waitFor(); ok((await m.getByText('Fila de hoy').count()) === 0, 'apagada: no sale en la página');
    await t.goto(B + P + '/vendes/reservaciones'); const fila = t.getByText('Fila para quien quiere mesa ahora', { exact: true }); await fila.scrollIntoViewIfNeeded();
    await t.getByRole('switch', { name: /Fila para quien quiere mesa ahora/ }).click(); await t.getByText('Fila encendida: ya sale en tu página', { exact: false }).waitFor();
    await t.getByText('MINUTOS POR GRUPO', { exact: false }).waitFor(); await t.getByRole('button', { name: '20 min', exact: true }).first().click(); await t.getByText('la espera ya sale así', { exact: false }).waitFor();
    ok(sql(`select queue_on || '|' || queue_group_min from reservation_settings where business_id = '${BIZ}'`) === 'true|20', 'encendida, con 20 minutos por grupo');
    await fila.scrollIntoViewIfNeeded(); await shot(t, 'fila-ajustes-tel.png'); ok(await cabe(t), 'los ajustes no se desbordan en el teléfono');

    // 2 · Anotar en la puerta
    await t.goto(B + P + '/hoy'); await t.getByText('Nadie en la fila', { exact: true }).waitFor(); await t.getByRole('button', { name: 'Anotar a quien llegó' }).click();
    await t.getByPlaceholder('Ej. Rosa').fill('Zulmira'); await t.getByRole('button', { name: 'Anotar en la fila' }).click(); await t.getByText('Anotado al final de la fila.').waitFor();
    ok(sql(`select guest_name || '|' || party_size from walkin_queue where business_id = '${BIZ}' and status = 'waiting'`) === 'Zulmira|2', 'la de la puerta entra en la lista');

    // 3 · El cliente se anota
    await m.goto(B + '/n/' + BIZ); const tar = m.locator('[data-screen-label="Ficha · fila de hoy"]:visible').first(); await tar.scrollIntoViewIfNeeded();
    const dice = (await tar.innerText()).replace(/\s+/g, ' '); ok(/1 grupo delante · unos 20 min/.test(dice) && !/Zulmira/.test(await m.content()), `la página dice cuántos hay delante y la espera, nunca quién («${dice}»)`); await shot(m, 'fila-ficha-tel.png');
    await mpc.goto(B + '/n/' + BIZ); const tpc = mpc.locator('[data-screen-label="Ficha · fila de hoy"]:visible').first(); await tpc.scrollIntoViewIfNeeded(); await shot(mpc, 'fila-ficha-pc.png');
    await tar.click(); await m.waitForURL(/\/fila$/); await m.getByRole('button', { name: '4', exact: true }).click(); await shot(m, 'fila-anotarme-tel.png'); ok(await cabe(m), 'la fila no se desborda en el teléfono');
    await m.getByRole('button', { name: 'Anotarme · 4 personas' }).click(); await m.getByText('TU LUGAR').waitFor();
    ok(viva(`status || '|' || party_size`) === 'waiting|4' && await m.getByText('1 grupo delante · unos 20 min').first().isVisible(), 'anotado, con su lugar y su espera'); ok(await m.evaluate(() => scrollY) === 0, 'y se ve desde arriba'); await shot(m, 'fila-mi-lugar-tel.png'); await cpc.goto(B + `/n/${BIZ}/fila`); await cpc.getByText('TU LUGAR').waitFor(); await shot(cpc, 'fila-mi-lugar-pc.png');

    // 4 · El local
    await d.goto(B + P + '/hoy'); await d.getByText(/^1\. Zulmira · 2 personas$/).first().waitFor(); const fil = d.getByText(/^2\. .+ · 4 personas$/).first(); await fil.waitFor(); await fil.scrollIntoViewIfNeeded();
    ok(!/\(570\)|\+1570/.test(await fil.innerText()), 'el local ve los dos en su orden, sin teléfono'); await shot(d, 'fila-panel-pc.png');
    await t.goto(B + P + '/hoy'); await t.getByText(/^2\. .+ · 4 personas$/).first().scrollIntoViewIfNeeded(); await shot(t, 'fila-panel-tel.png'); ok(await cabe(t), 'Hoy no se desborda en el teléfono');
    await d.getByRole('button', { name: 'Mesa lista' }).nth(1).click(); await d.getByText('ya sabe que su mesa está lista.', { exact: false }).waitFor();
    ok(viva('status') === 'called' && Number(sql(`select count(*) from notifications where tpl = 'fila_lista' and ref_id = '${viva('id')}'`)) === 1, '«Mesa lista»: un aviso al cliente');
    await m.reload(); await m.getByText('Tu mesa está lista').first().waitFor(); await shot(m, 'fila-lista-tel.png'); await cpc.reload(); await cpc.getByText('Tu mesa está lista').first().waitFor(); await shot(cpc, 'fila-lista-pc.png');
    await m.getByRole('button', { name: 'Voy', exact: true }).click(); await m.getByText('Te esperan', { exact: true }).waitFor(); ok(viva('status') === 'coming', '«Voy»');
    await d.reload(); await d.getByText('VA PARA ALLÁ').first().waitFor(); await d.getByRole('button', { name: 'Se sentaron' }).nth(1).click(); await d.getByText('en su mesa.', { exact: false }).first().waitFor(); ok(viva('status') === 'seated', '«Se sentaron»: sale de la lista');

    // 5 · Pausa y salir
    await m.goto(B + `/n/${BIZ}/fila`); await m.getByRole('button', { name: /^Anotarme/ }).click(); await m.getByText('TU LUGAR').waitFor();
    await d.getByRole('button', { name: 'Pausar la fila' }).click(); await d.getByText('En pausa. Los que ya están siguen en su lugar.').waitFor();
    await m.reload(); ok(await m.getByText('TU LUGAR').isVisible(), 'en pausa, quien ya estaba conserva su lugar');
    await m.getByRole('button', { name: 'Salir de la fila' }).click(); await m.getByRole('button', { name: 'Sí, salir' }).click(); await m.getByText('Saliste de la fila.').waitFor();
    ok(viva('status') === 'left' && await m.getByText('La fila está en pausa').isVisible() && (await m.getByRole('button', { name: /^Anotarme/ }).count()) === 0, 'salió, y con la pausa no se puede anotar');
    ok(sql(`select count(*) from audit_entries where target_id = '${BIZ}' and action like 'fila.%' and coalesce(after::text, '') ilike '%zulmira%'`) === '0', 'la auditoría no guarda nombres');
    // 6 · «Cerrar por hoy» y «Quitar» preguntan: hay gente esperando (COM-13)
    const cerrado = () => sql(`select coalesce(closed_on::text, '-') from businesses where id = '${BIZ}'`), zul = () => sql(`select status from walkin_queue where business_id = '${BIZ}' and guest_name = 'Zulmira' order by id desc limit 1`);
    for (const [p, k] of [[t, 'tel'], [d, 'pc']]) {
      await p.goto(B + P + '/hoy'); const boton = p.getByRole('button', { name: 'Cerrar por hoy', exact: true }).locator('visible=true').first(); await boton.click();
      const nota = p.getByText(/^Hay 1 en la fila de hoy\. Si cierras/).locator('visible=true').first(); await nota.waitFor(); await p.waitForTimeout(900); const caja = await p.getByRole('button', { name: 'Seguir abierto' }).boundingBox(); ok(caja && caja.y >= 0 && caja.y + caja.height <= (k === 'tel' ? p.viewportSize().height - 70 : p.viewportSize().height), `${k}: la respuesta queda a la vista, no debajo de la barra (${Math.round(caja.y)})`); await shot(p, `fila-cerrar-${k}.png`); ok(cerrado() === '-', `${k}: con gente en la fila, un toque no cierra: dice cuántos hay`);
      await p.getByRole('button', { name: 'Seguir abierto' }).click(); await boton.waitFor(); await p.getByRole('button', { name: 'Quitar', exact: true }).first().click(); const seg = p.getByText('¿Lo quitas de la fila? Pierde su lugar.', { exact: false }).first(); await seg.waitFor(); await seg.scrollIntoViewIfNeeded(); await shot(p, `fila-quitar-${k}.png`);
      ok(zul() === 'waiting' && await cabe(p), `${k}: «Quitar» pregunta antes`); await p.getByRole('button', { name: 'Dejarlo', exact: true }).click(); }
    await d.getByRole('button', { name: 'Quitar', exact: true }).first().click(); await d.getByRole('button', { name: 'Sí, quitar' }).click(); await d.getByText('Salió de la fila.').first().waitFor(); ok(zul() === 'removed', 'y con el sí, sale');
    ok(!err.length, `sin errores en la página (${err.join(' · ').slice(0, 200)})`);
    console.log(`✓ fila-hoy-ui: ${n}/${n}`);
  } finally {
    nadie(); sql(`update reservation_settings set queue_on = false, queue_paused = false where business_id = '${BIZ}'`);
    for (const h of JSON.parse(antes)) sql(`update business_hours set open = ${h.open}, ranges = '${JSON.stringify(h.ranges)}' where business_id = '${BIZ}' and module = '' and weekday = ${h.weekday}`);
    await b.close();
  }
})().catch((e) => { console.error('FALLO', e.message.split('\n').slice(0, 6).join(' | ')); process.exit(1); });
