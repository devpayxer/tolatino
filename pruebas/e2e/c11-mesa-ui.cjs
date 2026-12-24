// C-11a (24 dic) · La mesa confirmada sin callejón, en la pantalla real: el restaurante la cancela con motivo y el cliente lo lee; «No llegaron» → «Sí fuimos» → «Sí vinieron»; «Escribirle» desde la
// mesa abre la conversación. En el teléfono y en la computadora. Precondiciones propias: sus mesas (por la base) y al final las cierra.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const { detalle, detalleOPagina } = require('../lib/detalle.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, BIZ = 'sabor-dominicano', P = '/panel/' + BIZ, CLI = '5705550122', DUE = '5705550133';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('✗ ' + m); n++; console.log('  ✓', m); };
const shot = async (p, k) => { await p.waitForTimeout(500); await p.screenshot({ path: OUT + k }); };
const de = (num, c) => sql(`select ${c} from operations where number = '${num}'`);
const aviso = (num, tpl) => Number(sql(`select count(*) from notifications where ref_id = '${num}' and tpl = '${tpl}'`));
const base = 700000 + Math.floor(Math.random() * 90000) * 3;
const mesa = (i, cuando) => { const num = `R-${base + i}`;
  sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, pay_mode, sent_at, answered_at, confirmed_at, client_key, is_test)
    select '${num}', 'table', b.city_id, b.id, u.id, 'confirmed', ${cuando}, 90, 4, '{"area":"salon"}'::jsonb, 'none', now() - interval '3 hours', now() - interval '3 hours', now() - interval '3 hours', gen_random_uuid(), true
      from businesses b, users u where b.id = '${BIZ}' and u.phone = '+1${CLI}'`); return num; };
(async () => {
  sql(`update operations set status = 'cancelled' where kind = 'table' and business_id = '${BIZ}' and status in ('pending', 'confirmed', 'change_proposed')`);
  const X = mesa(0, `((date_trunc('day', now() at time zone 'America/New_York') + interval '1 day 19 hours') at time zone 'America/New_York')`), Y = mesa(1, `now() - interval '40 minutes'`),
    Z = mesa(2, `((date_trunc('day', now() at time zone 'America/New_York') + interval '2 days 19 hours') at time zone 'America/New_York')`);
  const cierres = Number(sql(`select coalesce(max(id), 0) from reservation_blocks`));
  const b = await chromium.launch(), err = [];
  const mira = (p, t) => { p.on('pageerror', (e) => err.push(`${t} ${e.message}`)); };
  const m = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); mira(m, 'cliente'); await entrar(m, CLI);
  const mpc = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); mira(mpc, 'cliente-pc'); await entrar(mpc, CLI);
  const d = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); mira(d, 'panel'); await entrar(d, DUE);
  const t = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); mira(t, 'panel-tel'); await entrar(t, DUE);
  try {
    // 1 · Cancelar una confirmada
    await t.goto(B + P + `/hoy?det=rsv:${X}`); const dt = detalleOPagina(t);
    await dt.getByText('Cancelar la reservación', { exact: true }).click(); await dt.getByText('¿POR QUÉ? · LO VE EL CLIENTE').waitFor();
    const si = dt.getByRole('button', { name: 'Sí, cancelar' });
    ok(await si.isDisabled(), 'sin elegir por qué, «Sí, cancelar» está apagado');
    await dt.getByText('Ese día cerramos', { exact: true }).click(); await si.scrollIntoViewIfNeeded(); await shot(t, 'c11-cancelar-panel-tel.png');
    ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'el teléfono no se desborda');
    await si.click(); await t.getByText('ya sabe que se canceló.').waitFor();
    ok(de(X, `status || '|' || cancelled_by || '|' || cancel_reason`) === 'cancelled|business|cierre' && aviso(X, 'rsv_biz_cx') === 1, 'cancelada por el restaurante, con su motivo y un aviso al cliente');
    ok(/Ese día no van a abrir/.test(sql(`select body from notifications where ref_id = '${X}' and tpl = 'rsv_biz_cx'`)), 'el aviso dice por qué');
    ok(sql(`select count(*) from reservation_blocks where id > ${cierres} and business_id = '${BIZ}' and removed_at is null`) === '1', '«Ese día cerramos»: el día queda cerrado para reservar');
    await m.goto(B + '/reserva/' + X); await m.getByText('canceló tu mesa').first().waitFor();
    ok(await m.getByText('Ese día no van a abrir. No hay ningún cargo.', { exact: false }).first().isVisible() && (await m.getByText('Cancelaste tu reservación').count()) === 0, 'el cliente lee quién la canceló y por qué, no que la canceló él');
    ok((await m.getByText('HORAS CON MESA ESE DÍA').count()) === 0, 'y no le ofrecen otra hora del día que no abren');
    ok(await m.getByText('Escribir al negocio').first().isVisible() && await m.getByText('Reservar otra vez').first().isVisible(), 'y tiene por dónde seguir');
    await shot(m, 'c11-cancelada-cliente-tel.png');

    // 2 · «No llegaron» → «Sí fuimos» → «Sí vinieron»
    await d.goto(B + P + `/hoy?det=rsv:${Y}`); await detalle(d).getByText('No llegaron', { exact: true }).click(); await d.getByText('ya lo sabe.').waitFor();
    ok(de(Y, 'status_detail') === 'noshow' && aviso(Y, 'rsv_noshow') === 1, '«No llegaron»: el cliente recibe su aviso');
    await m.goto(B + '/reserva/' + Y); await m.getByText('Si sí fuiste, díselo aquí.').first().waitFor(); await shot(m, 'c11-no-llegaste-tel.png'); await mpc.goto(B + '/reserva/' + Y); await mpc.getByText('Si sí fuiste, díselo aquí.').filter({ visible: true }).first().waitFor(); await shot(mpc, 'c11-no-llegaste-pc.png');
    await m.getByRole('button', { name: 'Sí fuimos' }).first().click(); await m.getByText('que sí fuiste.').first().waitFor();
    await m.getByText('Ya le dijimos que sí fuiste', { exact: false }).first().waitFor();
    ok((await m.getByRole('button', { name: 'Sí fuimos' }).count()) === 0, '«Sí fuimos» se dice una vez');
    ok(Number(sql(`select count(*) from notifications where ref_id = '${Y}' and tpl = 'biz_rsv_si_fuimos'`)) >= 1, 'el restaurante recibe su aviso');
    await d.goto(B + P + `/hoy?det=rsv:${Y}`); await detalle(d).getByText('dice que sí vino.', { exact: false }).waitFor(); await shot(d, 'c11-si-fuimos-panel-pc.png'); await t.goto(B + P + `/hoy?det=rsv:${Y}`); const av = detalleOPagina(t).getByText('dice que sí vino.', { exact: false }).first(); await av.waitFor(); await av.scrollIntoViewIfNeeded(); await shot(t, 'c11-si-fuimos-panel-tel.png');
    await detalle(d).getByText('Sí vinieron', { exact: true }).click(); await d.getByText('ya no sale como que no llegó.').waitFor();
    ok(de(Y, `status || '|' || coalesce(status_detail, '-')`) === 'done|-' && aviso(Y, 'rsv_noshow_fix') === 1, '«Sí vinieron» lo corrige y se le avisa');
    await m.goto(B + '/reserva/' + Y); await m.getByText('Gracias por venir').first().waitFor(); ok(true, 'el cliente ya no lee que no llegó');

    // 3 · Otra hora para una confirmada: la mesa sigue en pie hasta que contesta
    await t.goto(B + P + `/hoy?det=rsv:${Z}`); await detalleOPagina(t).getByText('Proponer otra hora', { exact: true }).click(); await t.getByText('HORAS CON MESA ESE DÍA').waitFor();
    const ch = detalleOPagina(t).getByRole('button', { name: /^\d+:\d\d (AM|PM)$/ }).last(), nueva = (await ch.innerText()).trim(); await ch.click();
    const prop = detalleOPagina(t).getByRole('button', { name: `Proponer ${nueva}` }); await prop.scrollIntoViewIfNeeded(); await shot(t, 'c11-otra-hora-panel-tel.png'); await prop.click(); await t.getByText('ya ve la hora que le propones.').waitFor();
    ok(de(Z, 'status') === 'confirmed' && aviso(Z, 'rsv_prop') === 1, 'propuesta: la mesa sigue confirmada y el cliente recibe su aviso');
    await m.goto(B + '/reserva/' + Z); await m.getByText('TE PROPONEN OTRA HORA').first().waitFor(); await shot(m, 'c11-otra-hora-cliente-tel.png');
    ok(await m.getByText('Tu mesa está confirmada').first().isVisible(), 'el cliente ve la propuesta con su mesa todavía confirmada');
    await m.getByRole('button', { name: /^Aceptar a la/ }).first().click(); await m.getByText(/^Listo: tu mesa es/).first().waitFor();
    ok(sql(`select to_char(o.scheduled_at at time zone 'America/New_York', 'FMHH12:MI AM') from operations o where number = '${Z}'`) === nueva && aviso(Z, 'biz_rsv_prop_ok') >= 1, `la acepta: la mesa pasa a las ${nueva} y el restaurante se entera`);

    // 4 · «Escribirle»
    await detalle(d).getByText('Escribirle', { exact: true }).click(); await d.waitForURL(/mensajes\?det=msg:/);
    await d.getByText(`Reservación #${Y}`).first().waitFor(); ok(true, '«Escribirle» abre la conversación con esa reservación');
    // 5 · S12: los que esperan mesa, en la pantalla del restaurante (la fila puede haberle guardado ya la mesa: el barrido corre cada minuto)
    sql(`insert into reservation_waitlist (city_id, business_id, user_id, day, at_min, starts_at, party_size) select b.city_id, b.id, u.id, d, 1200, (d + time '20:00') at time zone 'America/New_York', 4
      from businesses b, users u, (select (now() at time zone 'America/New_York')::date + 1 as d) x where b.id = '${BIZ}' and u.phone = '+1${CLI}'`);
    for (const [p, k] of [[t, 'tel'], [d, 'pc']]) {
      await p.goto(B + P + '/clientes?t=rsv'); await p.getByText('ESPERAN QUE SE LIBERE UNA MESA').first().waitFor();
      ok(await p.getByText(/^Mañana .* · 8:00 PM$/).first().isVisible() && await p.getByText(/^(1 ESPERA|4 personas · 1 con la mesa guardada.*)$/i).first().isVisible(), `el restaurante ve quién espera mesa y para cuándo (${k})`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `sin desbordarse (${k})`); await shot(p, `c11-esperan-${k}.png`);
    }
    ok(err.length === 0, 'sin errores en la página: ' + err.join(' | '));
    console.log(`✓ c11-mesa-ui: ${n}/${n}`);
  } finally { sql(`update reservation_waitlist set status = 'left', ended_at = now() where business_id = '${BIZ}' and at_min = 1200 and status in ('waiting', 'offered')`); sql(`update reservation_blocks set removed_at = now() where id > ${cierres} and business_id = '${BIZ}' and removed_at is null`); sql(`update operations set status = 'cancelled' where number in ('${X}', '${Y}', '${Z}') and status = 'confirmed'`); await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
