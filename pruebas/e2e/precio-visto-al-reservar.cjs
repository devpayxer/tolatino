// 24 dic · El precio que cambia mientras la persona reserva (familia de S-62). Si el precio, el depósito o la cancelación gratis cambiaron en contra de lo que vio, la cita no se crea:
//   se dice lo nuevo y decide. Una baja se aplica sin preguntar. Vale con opciones, extras y el precio de la persona. En Belleza, Salud y Profesionales.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/precio-visto-al-reservar.cjs
const { chromium } = require('playwright'), crypto = require('crypto');
const { B, OUT } = require('../lib/entorno.cjs');
const { entrarComo, negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const texto = (p) => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')), hasta = async (f) => { for (let i = 0; i < 60; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const uno = (q) => sql(q).split('\n')[0], id = () => crypto.randomUUID();
(async () => {
  const br = await chromium.launch(), pedidos = [], llaves = [];
  const PAS = { pasarela: { cuentaUsable: () => 'acct_prueba', cliente: async () => null, retener: async (x) => { pedidos.push(x.centavos); llaves.push(x.idem); return { ok: false, mensaje: { es: 'Tarjeta de mentira.', en: 'Fake card.' } }; } } };
  const CI = cargarApp('apps/web/lib/citas.ts', { 'apps/web/lib/pagos/pasarela.ts': PAS }), SA = cargarApp('apps/web/lib/citas-salud.ts'), PR = cargarApp('apps/web/lib/citas-pro.ts');
  try {
    const D = negocioSinDueno('barberia-el-primo', 'Visto'), BIZ = D.id;
    sql(`update businesses set svc_model = 'chair', modules_on = array['svc','citas','staff'] where id = '${BIZ}'`);
    sql(`insert into business_hours (business_id, module, weekday, open, ranges) select '${BIZ}', '', d, true, '[["08:00","20:00"]]'::jsonb from generate_series(0, 6) d`);
    const luis = uno(`insert into business_members (business_id, kind, display_name, status, chair_seat, chair_deposit_cents, chair_auto, takes_bookings, show_on_page, same_as_business_hours) values ('${BIZ}', 'renter', 'Luis Visto', 'active', 1, 0, true, true, true, true) returning id`);
    sql(`insert into booking_policies (business_id, cancel_free_h) values ('${BIZ}', 2) on conflict (business_id) do update set cancel_free_h = 2`);
    const sec = uno(`insert into item_sections (business_id, module, name) values ('${BIZ}', 'svc', '{"es":"Cortes","en":"Cuts"}') returning id`);
    const item = (es, c, extra) => uno(`insert into items (business_id, module, section_id, name, price_cents, duration_min, is_extra) values ('${BIZ}', 'svc', ${sec}, '{"es":"${es}","en":"${es}"}', ${c}, 30, ${extra}) returning id`);
    const fade = item('Fade', 2000, false), ceja = item('Ceja', 500, true);
    sql(`insert into staff_services (member_id, item_id, price_cents) values ('${luis}', ${fade}, 2500), ('${luis}', ${ceja}, null)`);
    const tel = telLibre(), cx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); await cx.addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
    const p = await cx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); await entrarComo(p, tel, { nombre: 'Vera', apellido: 'Visto' }); const U = uno(`select id from users where phone = '+1${tel}'`);
    const citas = () => Number(sql(`select count(*) from operations where user_id = '${U}'`)), deja = () => sql(`update operations set status = 'done' where user_id = '${U}'`);
    let m = 600; const pide = (visto, o = {}) => CI.enviarCita(U, BIZ, { svc: fade, opts: {}, adds: [ceja], con: luis, i: 2, m, para: 'me', clave: id(), pm: 'pm_prueba_1', visto, ...o }, 'local');

    console.log('1 · El motor de Belleza: precio de la persona ($25) más el extra ($5)');
    let r = await pide({ total: 2500, dep: 0, cxh: 2 }); ok(!r.ok && r.precio && /ahora es \$30 \(viste \$25\)/.test(r.msg.es) && /now \$30 \(you saw \$25\)/.test(r.msg.en) && !citas(), `vio $25 y son $30: no se crea y lo dice (${r.msg?.es})`);
    r = await pide({ total: 3000, dep: 0, cxh: 2 }); ok(r.ok && sql(`select total_cents from operations where number = '${r.numero}'`) === '3000', `vio $30: se crea por $30 ${r.msg?.es ?? ''}`); deja(); m += 60;
    r = await pide({ total: 3500, dep: 0, cxh: 2 }); ok(r.ok && sql(`select total_cents from operations where number = '${r.numero}'`) === '3000', 'vio $35 y bajó a $30: se aplica la baja, sin preguntar'); deja(); m += 60;
    r = await pide(undefined); ok(r.ok, 'una página abierta de antes, que no lo manda, reserva como siempre'); deja(); m += 60;
    const c0 = citas(); sql(`update business_members set chair_deposit_cents = 1000 where id = '${luis}'`);
    r = await pide({ total: 3000, dep: 0, cxh: 2 }); ok(!r.ok && r.precio && /depósito ahora es \$10\./.test(r.msg.es) && !pedidos.length && citas() === c0, `apareció un depósito: no se retiene nada (${r.msg?.es})`);
    r = await pide({ total: 3000, dep: 500, cxh: 2 }); ok(!r.ok && /depósito ahora es \$10 \(viste \$5\)/.test(r.msg.es) && !pedidos.length, 'un depósito más alto, tampoco');
    sql(`update booking_policies set cancel_free_h = 24 where business_id = '${BIZ}'`);
    r = await pide({ total: 3000, dep: 1000, cxh: 2 }); ok(!r.ok && r.precio && /hasta 24 h antes \(viste 2 h\)/.test(r.msg.es) && !pedidos.length, `con depósito, cancelar gratis se acortó: se dice (${r.msg?.es})`);
    r = await pide({ total: 3000, dep: 1500, cxh: 24 }); ok(pedidos.join() === '1000' && !r.precio, 'el depósito bajó de $15 a $10: se retiene el más bajo');
    // Verificó la tarjeta por $10 y el depósito sube a $12: se le dice, y al reenviar con la misma clave se retiene por $12, no se toma lo verificado por $10.
    { const clave = id(); await pide({ total: 3000, dep: 1000, cxh: 24 }, { clave }); await pide({ total: 3000, dep: 1000, cxh: 24 }, { clave }); sql(`update business_members set chair_deposit_cents = 1200 where id = '${luis}'`);
      r = await pide({ total: 3000, dep: 1000, cxh: 24 }, { clave }); await pide({ total: 3000, dep: 1200, cxh: 24 }, { clave }); const [a, b, c] = llaves.slice(-3); ok(r.precio && a === b && c === b && pedidos.at(-1) === 1200, 'con otro depósito se pide el nuevo monto con la llave de su intento: la pasarela suelta lo verificado por el de antes (una-retencion-por-pago)'); }

    console.log('2 · Salud y Profesionales');
    const intenta = async (f) => { let z = null; for (let i = 1; i < 13; i++) for (let h = 480; h < 1140; h += 30) { z = await f(i, h); if (z.ok || !z.hora) return z; } return z; };
    for (const [nom, neg, k, f] of [['Salud', 'centro-medico-quisqueya', "'cons'", (s, visto) => (i, h) => SA.enviarCitaSalud(U, 'centro-medico-quisqueya', { svc: s, con: 'any', i, m: h, seg: 'none', para: 'yo', clave: id(), visto }, 'local')],
      ['Profesionales', 'bufete-almonte', "'cons'", (s, visto) => (i, h) => PR.enviarCitaPro(U, 'bufete-almonte', { svc: s, con: 'any', i, m: h, modo: 'oficina', clave: id(), visto }, 'local')]]) {
      const [s, c] = uno(`select id || ' ' || price_cents from items where business_id = '${neg}' and svc_kind = ${k} and price_cents > 100 and sell and status = 'live' order by id limit 1`).split(' '), antes = citas();
      r = await intenta(f(s, { total: Number(c) - 100 })); ok(!r.ok && r.precio && citas() === antes, `${nom}: subió, no se crea (${r.msg?.es})`);
      r = await intenta(f(s, { total: Number(c) + 100 })); ok(r.ok && citas() === antes + 1, `${nom}: bajó, se crea ${r.msg?.es ?? ''}`); deja();
    }

    console.log('3 · En la pantalla');
    sql(`update business_members set chair_deposit_cents = 0 where id = '${luis}'`); const c1 = citas();
    await p.goto(`${B}/n/${BIZ}/cita?s=${fade}&a=${ceja}&con=${luis}`); const bk = p.locator('[data-screen-label="APP-NEG-BOOKING · móvil"]'), barra = p.locator('[data-screen-label="Booking · barra"]');
    const hora = bk.getByRole('radio', { name: /^\d{1,2}:\d\d/, disabled: false }), dias = bk.getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM) / });
    await dias.first().waitFor(); await dias.nth(3).click(); await p.waitForTimeout(900); await hora.first().click();
    for (let z = 0; z < 2; z++) await barra.getByRole('button', { name: 'Continuar' }).click();
    ok(await hasta(async () => /\$30/.test(await texto(p))), 'la revisión enseña $30');
    sql(`update staff_services set price_cents = 4000 where member_id = '${luis}' and item_id = ${fade}`);
    await barra.getByRole('button', { name: 'Confirmar cita' }).click();
    ok(await hasta(async () => /ahora es \$45 \(viste \$30\)/.test(await texto(p))) && citas() === c1, 'el negocio lo subió mientras tanto: no se crea y dice los dos precios');
    ok(await hasta(async () => (await barra.innerText()).includes('$45')), 'y la pantalla ya enseña $45'); ok(await hasta(() => p.locator('[role=alert]:not(#__next-route-announcer__):visible').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom < innerHeight - 100; })), 'y el mensaje queda a la vista, no fuera de la pantalla'); await p.screenshot({ path: `${OUT}/precio-visto-es.png` });
    await barra.getByRole('button', { name: 'Confirmar cita' }).click(); await p.waitForURL(/\/cita\/C-/);
    ok(sql(`select total_cents from operations where user_id = '${U}' order by id desc limit 1`) === '4500' && citas() === c1 + 1, 'al enviarla otra vez, se crea una sola, por $45'); ok(!errs.length, 'sin errores en la pantalla ' + errs.join(' · '));
  } finally { await br.close(); }
  console.log(`${n} comprobaciones: se reserva por lo que se vio, o por menos`);
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
