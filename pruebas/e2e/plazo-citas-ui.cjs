// 23 dic (Hogar H-1b; reglas 6, 7 y 8 de docs/diseno/plan/plazo-del-negocio.md) · Lo que se lee y el aviso al abrir, en el navegador (teléfono y computadora, ES y EN):
//   1. Fuera de horario: antes de enviar y en la cita dice desde cuándo cuenta y hasta cuándo contesta.   2. Poco margen: se avisa antes de enviar.   3. Con el local abierto: «antes de las …».
//   4. Vencida: «no contestó a tiempo».   5. Dos solicitudes pedidas mientras no contaba: UN aviso al abrir; los avisos al negocio dicen hasta cuándo, con su día.   6. El panel: la hora con su
//   día y «Plazo para contestar».
// Uso: node pruebas/e2e/plazo-citas-ui.cjs (base y app arriba). Los negocios y las personas son de esta prueba. Las capturas quedan en PRUEBAS_SALIDA (plazo-*.png).
const { chromium } = require('playwright'); const { randomUUID } = require('crypto');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, accion, idDe, cita, op, barrido, deOp, B, TZ, ENT } = X;
const abre = (n, dias, ...r) => sql(`begin; delete from business_hours where business_id = '${n.id}'; insert into business_hours (business_id, module, weekday, open, ranges) values ${dias.map((d) => `('${n.id}', '', (extract(dow from (now() at time zone '${TZ}')::date)::int + ${d}) % 7, true, '${JSON.stringify(r)}'::jsonb)`).join(', ')}; commit`);
const limpio = (t) => t.replace(/\s+/g, ' ');
const visible = (p, s) => p.locator(s).filter({ visible: true }).first();
const foto = async (p, n, loc) => { if (loc) await loc.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(500); await p.screenshot({ path: ENT.OUT + `plazo-${n}.png` }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${n}: nada se sale a lo ancho`); };
const plazoDice = async (p, momento, re, n) => { const l = visible(p, `[data-plazo="${momento}"]`); await l.waitFor({ timeout: 20000 }); const t = limpio(await l.innerText()); ok(re.test(t), `${n}: «${t}»`); return l; };

(async () => {
  const br = await chromium.launch(), errores = [];
  try {
    const gente = {}; for (const k of ['Ana', 'Eva', 'Dora']) { gente[k] = await X.persona(br, k); gente[k].p.on('pageerror', (e) => errores.push(e.message)); }
    const { Ana, Eva, Dora } = gente; sql(`update users set lang = 'en' where id = '${Eva.id}'`);
    const enIngles = (ctx) => ctx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await enIngles(Eva.p.context()); // la interfaz se elige por cookie; los avisos, por la cuenta
    const bell = X.negocio('NEG-BELL', 'uibell', Dora), svc = X.servicio(bell.id, null, 3000); X.hace(svc, bell.dueno);
    const PEDIR = idDe('pedirCita', 'acciones-cita'), pide = async (g, i, m) => { const r = await accion(g.p, PEDIR, [bell.id, { svc, con: 'any', opts: {}, adds: [], para: 'me', i, m, nota: '', sms: true, clave: randomUUID() }]); ok(r?.ok, `pedida ${r?.numero}`); return r.numero; };
    const pc = async (g) => { const c = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }); if (g === Eva) await enIngles(c); const p = await c.newPage(); p.on('pageerror', (e) => errores.push(e.message)); await X.entrar(p, g.tel); return p; };
    const reserva = (i, h) => B + `/n/${bell.id}/cita?s=${svc}&con=any&i=${i}&h=${h}`;
    const aRevisar = async (p) => { const m = p.locator('[data-screen-label="APP-NEG-BOOKING · móvil"]'); await m.getByRole('button', { name: /^(Continuar|Continue)$/ }).click(); };
    for (const g of [Ana, Eva]) await g.p.goto(B + '/');

    console.log('1 · Fuera de horario');
    abre(bell, [1, 2, 3, 4, 5, 6], ['08:00', '17:00']);
    const ES = /te contesta a partir de mañana a las 8:00 AM, antes de las 10:00 AM\./, EN = /replies from tomorrow at 8:00 AM, before 10:00 AM\./;
    for (const [g, re, l] of [[Ana, ES, 'es'], [Eva, EN, 'en']]) {
      await g.p.goto(reserva(3, 600)); await aRevisar(g.p); await foto(g.p, `antes-fuera-${l}-tel`, await plazoDice(g.p, 'fuera', re, `teléfono ${l}, antes de enviar`));
      const d = await pc(g); await d.goto(reserva(3, 600)); await foto(d, `antes-fuera-${l}-pc`, await plazoDice(d, 'fuera', re, `computadora ${l}, antes de enviar`)); await d.context().close();
    }
    const c1 = await pide(Ana, 3, 600), c2 = await pide(Eva, 4, 600);
    for (const [g, num, re, l] of [[Ana, c1, ES, 'es'], [Eva, c2, EN, 'en']]) {
      await g.p.goto(B + `/cita/${num}`); const t = limpio(await g.p.locator('body').innerText()); ok(re.test(t) && !/en 2 horas|horas para contestar|hours to reply/.test(t), `la cita ${l} dice lo mismo, sin «en 2 horas»`); await foto(g.p, `cita-pendiente-${l}-tel`);
      const d = await pc(g); await d.goto(B + `/cita/${num}`); ok(re.test(limpio(await d.locator('body').innerText())), `y en computadora`); await foto(d, `cita-pendiente-${l}-pc`); await d.context().close();
    }

    console.log('2 · Poco margen');
    abre(bell, [1, 2, 3, 4, 5, 6], ['09:45', '17:00']);
    for (const [g, re, l] of [[Ana, /Puede que .* no alcance a confirmarte antes de tu cita\. Si no contesta, la solicitud vence y no se cobra nada\./, 'es'], [Eva, /may not be able to confirm before your appointment/, 'en']]) {
      await g.p.goto(reserva(1, 600)); await aRevisar(g.p); await foto(g.p, `poco-margen-${l}-tel`, await plazoDice(g.p, 'poco', re, `poco margen ${l}`));
      const d = await pc(g); await d.goto(reserva(1, 600)); await foto(d, `poco-margen-${l}-pc`, await plazoDice(d, 'poco', re, `poco margen ${l}, computadora`)); await d.context().close();
    }

    console.log('3 · Con el local abierto');
    abre(bell, [0, 1, 2, 3, 4, 5, 6], ['00:00', '23:59']);
    const abierto = sql(`select coalesce(abre <= now(), false) from plazo_negocio('${bell.id}', now(), 1, null, null, true)`) === 't'; // de 22:00 a 7:00 no cuenta
    await Ana.p.goto(reserva(5, 600)); await aRevisar(Ana.p);
    await plazoDice(Ana.p, abierto ? 'abierto' : 'fuera', abierto ? /te contesta antes de .*\. Suele contestar en 30 min\./ : /te contesta a partir de /, abierto ? 'abierto' : 'de noche: cuenta desde las 7');

    console.log('4 · Sin contestar');
    sql(`update operations set respond_by = now() - interval '1 second' where number = '${c1}'`); await barrido('citas');
    await Ana.p.goto(B + `/cita/${c1}`); ok(/no contestó a tiempo\./.test(limpio(await Ana.p.locator('body').innerText())), 'vencida: «no contestó a tiempo»'); await foto(Ana.p, 'vencida-es-tel');

    console.log('5 · El aviso al abrir y lo que dicen los avisos al negocio');
    const cuerpo = (tpl, ref) => sql(`select body from notifications where tpl = '${tpl}' and ref_id = '${ref}' order by id desc limit 1`);
    ok(/Contesta antes de las? \d{1,2}:\d{2} [AP]M del \d{1,2}\/\d{1,2}\./.test(cuerpo('biz_cita', c2)), `el aviso de la solicitud dice hasta cuándo, con su día («${cuerpo('biz_cita', c2)}»)`);
    abre(bell, [1, 2, 3, 4, 5, 6], ['08:00', '17:00']); const c3 = await pide(Ana, 3, 660);
    const abrir = () => Number(sql(`select count(*) from notifications where tpl = 'biz_cita_abrir' and user_id = '${Dora.id}'`));
    await barrido('citasAlAbrir'); ok(abrir() === 0, 'antes de abrir no hay aviso');
    sql(`update operations set sent_at = now() - interval '12 hours', answer_from = date_trunc('second', now() - interval '2 minutes'), respond_by = now() + interval '2 hours' where number in ('${c2}', '${c3}')`);
    sql(`update operations set answer_from = (select answer_from from operations where number = '${c2}') where number = '${c3}'`);
    await barrido('citasAlAbrir'); await barrido('citasAlAbrir');
    const b = sql(`select body from notifications where tpl = 'biz_cita_abrir' and user_id = '${Dora.id}' order by id desc limit 1`);
    ok(abrir() === 1 && /Tienes 2 solicitudes de cita por contestar\. La primera vence antes de las? /.test(b), `un solo aviso para las dos («${b}»)`);

    console.log('6 · El panel');
    for (const [p, l] of [[Dora.p, 'tel'], [await pc(Dora), 'pc']]) {
      await p.goto(B + `/panel/${bell.id}/hoy?det=cita:${c3}`); await p.getByText(/Si no respondes antes de/).filter({ visible: true }).first().waitFor({ timeout: 20000 });
      ok(/Si no respondes antes (de las?|de mañana|del) /.test(limpio(await p.locator('body').innerText())), `panel ${l}: la hora límite con su día`); await foto(p, `panel-cita-${l}`, p.getByText(/Si no respondes antes de/).filter({ visible: true }).first());
      await p.goto(B + `/panel/${bell.id}/vendes/citas`); const h = p.getByText('PLAZO PARA CONTESTAR UNA CITA').filter({ visible: true }).first(); await h.waitFor({ timeout: 20000 }); await foto(p, `panel-plazo-${l}`, h);
    }
    // El panel en inglés escribe la fecha del historial como allá: 12/23, no 23/12.
    const [mm, dd] = sql(`select to_char(sent_at at time zone '${TZ}', 'FMMM') || ' ' || to_char(sent_at at time zone '${TZ}', 'FMDD') from operations where number = '${c3}'`).split(' ');
    const en = await pc(Dora); await enIngles(en.context()); await en.goto(B + `/panel/${bell.id}/hoy?det=cita:${c3}`); await en.getByText(/Booking #|Cita #/).filter({ visible: true }).first().waitFor({ timeout: 20000 });
    const fechas = limpio(await en.locator('body').innerText()); ok(Number(dd) > 12 ? fechas.includes(`· ${mm}/${dd}`) && !fechas.includes(`· ${dd}/${mm}`) : fechas.includes(`· ${mm}/${dd}`), `panel en inglés: el historial dice ${mm}/${dd}`); await en.context().close();
    await Dora.p.getByRole('button', { name: '4 h', exact: true }).filter({ visible: true }).first().click(); await Dora.p.getByRole('button', { name: /^Guardar/ }).filter({ visible: true }).first().click();
    for (let i = 0; i < 40 && sql(`select coalesce((select expires_h from booking_policies where business_id = '${bell.id}'), 2)`) !== '4'; i++) await Dora.p.waitForTimeout(250);
    ok(sql(`select expires_h from booking_policies where business_id = '${bell.id}'`) === '4', 'el plazo que elige el negocio se guarda');

    ok(errores.length === 0, `sin errores en el navegador (${errores.join(' · ')})`);
    console.log('PLAZO CITAS UI ✓');
  } finally { await br.close(); X.limpiar(); }
})().catch((e) => { console.error(e); process.exit(1); });
