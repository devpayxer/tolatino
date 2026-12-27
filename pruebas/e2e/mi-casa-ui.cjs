// 23 dic (Hogar H-7) · Mi cuenta › Mi casa, en teléfono y computadora: agregar la casa, un equipo, su recordatorio, «Ya lo hice», anotar, el historial con su garantía, editar y quitar; y en inglés.
// Capturas en docs/capturas/hogar/ (PRUEBAS_CAPTURAS cambia el destino). Cada corrida usa una persona nueva (is_test); su cita queda cancelada al terminar.
// Uso: node pruebas/e2e/mi-casa-ui.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.RAIZ, 'docs', 'capturas', 'hogar'); fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t) => espera(async () => (await texto(p)).includes(t));
const DISP = [['tel', { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['esc', { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }]];

(async () => {
  const nav = await chromium.launch(), ops = [];
  const uno = async ([d, o]) => {
    const T = telefonoLibre('5705554'); // 27 dic · uno que nadie tenga: al azar chocaba con la cuenta de otra prueba (users_phone_key)
    const U = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T}', now(), 'Rosa', 'Hogar', 'hzl', 'es', true) returning id`).split('\n')[0];
    sql(`insert into user_addresses (user_id, street, zip, is_default) values ('${U}', '12 W Broad St', '18201', true)`);
    const ctx = await nav.newContext({ ...o, locale: 'es-US' }), p = await ctx.newPage(), errores = [], foto = (n) => p.screenshot({ path: path.join(CAP, `casa-${d}-${n}.png`), fullPage: true });
    p.on('pageerror', (e) => errores.push(String(e.message || e)));
    const boton = (t) => p.getByRole('button', { name: t, exact: true }).first(), campo = (re) => p.getByRole('textbox', { name: re }).first();
    await p.goto(B + '/entrar'); const a = await api(p, '/api/cuenta/codigo', { telefono: T }); await api(p, '/api/cuenta/verificar', { telefono: T, codigo: a.codigoPrueba ?? a.codigo });
    await p.goto(B + '/cuenta/casas'); ok(await contiene(p, 'Sin casa guardada'), `${d}: sin casa, lo dice`); await foto('1-vacia');
    await boton('Agregar casa').click(); ok(await contiene(p, '12 W Broad St'), `${d}: el formulario propone su dirección`);
    await boton('Casa').click(); await boton('Soy dueño').click(); await boton('3').click(); await boton('Horno de aire').click(); await foto('2-formulario');
    await boton('Guardar casa').click(); ok(await contiene(p, 'PRINCIPAL') && await contiene(p, 'CASA · 3 CUARTOS'), `${d}: la casa queda guardada y es la principal`);
    const casa = sql(`select id from user_homes where user_id = '${U}' and removed_at is null`);
    // Una cita terminada con su garantía, para el historial.
    const op = sql(`with o as (insert into operations (number, client_key, is_test, duration_min, pay_mode, business_id, user_id, city_id, kind, status, scheduled_at, done_at, details, total_cents) values ('C-${T.slice(-6)}', gen_random_uuid(), true, 60, 'local', 'plomeria-rodriguez', '${U}', 'hzl', 'appointment', 'done', now() - interval '20 days', now() - interval '20 days',
      jsonb_build_object('rubro', 'hogar', 'casa', jsonb_build_object('id', '${casa}'), 'svc', '{"es":"Destape de drenaje","en":"Drain cleaning"}'::jsonb), 18500) returning id) select id from o`).split('\n')[0]; ops.push(op);
    sql(`insert into operation_warranties (operation_id, business_id, city_id, months, covers) values (${op}, 'plomeria-rodriguez', 'hzl', 6, '{mano_obra}') on conflict do nothing`);
    await p.goto(`${B}/cuenta/casas/${casa}`); ok(await contiene(p, 'Garantías vigentes') && await contiene(p, 'Destape de drenaje') && await contiene(p, 'Sin equipos'), `${d}: el historial se llena solo, con su garantía`);
    await boton('Agregar equipo').click(); await boton('Calefacción').click(); await campo(/MARCA/).fill('Lennox'); await campo(/^AÑO/).fill('2019'); await foto('3-equipo');
    await boton('Guardar equipo').click(); ok(await contiene(p, 'LENNOX · 2019'), `${d}: el equipo queda con su marca y su año`);
    await boton('Recordármelo').click(); ok(await contiene(p, 'Revisar la calefacción'), `${d}: propone lo que se le suele hacer`); await boton('Crear recordatorio').click();
    ok(await contiene(p, 'Cada 12 meses.'), `${d}: el recordatorio queda, cada 12 meses`);
    sql(`update home_reminders set due_on = current_date - 1 where user_id = '${U}'`); await p.reload();
    ok(await contiene(p, 'YA TOCA') && await contiene(p, 'En 2 semanas'), `${d}: el que ya toca lo dice`);
    await boton('Anotar').click(); await campo(/QUÉ SE HIZO/).fill('Cambié el filtro del aire'); await campo(/CUÁNTO COSTÓ/).fill('24.99'); await boton('Guardar en el historial').click();
    ok(await contiene(p, 'Cambié el filtro del aire') && await contiene(p, '$24.99'), `${d}: «Lo hice yo» queda con su costo`); await foto('4-casa');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${d}: nada se sale del ancho`);
    await boton('Ya lo hice').click(); ok(await espera(() => sql(`select cycle from home_reminders where user_id = '${U}'`) === '1'), `${d}: «Ya lo hice» empieza otro ciclo`);
    await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await p.reload();
    ok(await contiene(p, 'What is due') && !/Garantía|Historial|Equipos|Recordator|CUARTOS/.test((await texto(p)).replace(/Cambié el filtro del aire/g, '')), `${d}: en inglés, todo en inglés`); await foto('5-en');
    await ctx.addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
    await p.goto(B + '/cuenta/casas'); await boton('Editar').click(); await boton('Gas').click(); await boton('Guardar casa').click();
    ok(await espera(() => sql(`select water_heater || ':' || heat || ':' || beds from user_homes where id = '${casa}'`) === 'gas:horno:3'), `${d}: editar cambia solo lo que toca`); await foto('6-lista');
    await boton('Quitar').click(); await p.getByRole('dialog').or(p.locator('body')).last().getByRole('button', { name: 'Quitar', exact: true }).last().click();
    ok(await contiene(p, 'Sin casa guardada') && sql(`select count(*) from home_reminders where user_id = '${U}' and status = 'activo'`) === '0', `${d}: quitar la casa apaga sus recordatorios`);
    ok((await p.goto(`${B}/cuenta/casas/${casa}`)).status() === 404, `${d}: la casa quitada ya no se abre`);
    ok(!errores.length, `${d}: sin errores en la página ${errores.join(' | ').slice(0, 200)}`);
    await ctx.close();
  };
  try { const R = await Promise.allSettled(DISP.map(uno)), malo = R.find((x) => x.status === 'rejected'); if (malo) throw malo.reason; console.log('MI-CASA-UI: TODO VERDE'); }
  finally { for (const o of ops) sql(`update operations set status = 'cancelled' where id = ${o}`); await nav.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
