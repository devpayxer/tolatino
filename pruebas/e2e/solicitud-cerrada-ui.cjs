// 24 dic (S-103, HGR-20 y HGR-21) · Lo mismo que solicitud-cerrada.cjs, en la pantalla servida, en teléfono y computadora:
//   1. una urgencia la toma un negocio: el otro ve su historial sin nada de la persona ni «Ver la visita»; el que la tomó la ve entera, con su visita.
//   2. un presupuesto: el elegido toca «No puedo»; la cita ofrece «Elegir otro presupuesto» y /pre deja reservar con el otro, no con el que no pudo; con el precio vencido, mandarlo otra vez.
// Usa la app y la base locales. Uso: node pruebas/e2e/solicitud-cerrada-ui.cjs   (CAPTURAS=<carpeta> guarda capturas)
const { B, sql, ok, montar, RUBROS, cuantas } = require('../lib/urgencia-base.cjs');
const CAP = process.env.CAPTURAS, H = RUBROS.hogar;
(async () => {
  const X = await montar();
  const TAM = [['telefono', { width: 390, height: 844 }], ['computadora', { width: 1440, height: 900 }]];
  // Mira una dirección en los dos tamaños con la sesión de esa página; devuelve lo que se lee en cada uno.
  const mirar = async (p, ruta, nombre) => { const L = [], cookies = await p.context().storageState();
    for (const [t, viewport] of TAM) { const c = await X.br.newContext({ viewport, deviceScaleFactor: 2, storageState: cookies, locale: 'es-US' }), q = await c.newPage(), err = []; q.on('pageerror', (e) => err.push(e.message));
      await q.goto(B + ruta, { waitUntil: 'load' }); await q.waitForFunction((n) => document.body.innerText.includes(n), nombre.startsWith('panel') ? ruta.split('sol:')[1] : ruta.split('/').pop(), { timeout: 20000 }).catch(() => undefined); await q.waitForTimeout(600); if (CAP) await q.screenshot({ path: `${CAP}/${nombre}-${t}.png` });
      ok(!err.length, `${nombre} · ${t}: sin errores en la página`); L.push({ t, x: await q.locator('body').innerText(), html: await q.content() }); await c.close(); } return L; };
  try {
    const e = await X.pedir('hogar'), vista = X.viva(e); ok(vista.includes(H.a) && vista.includes(H.b), 'la urgencia les llega a los dos');
    const c = await X.tomada(H.a, e);
    for (const { t, x, html } of await mirar(X.eq, `/panel/${H.b}/hoy?det=sol:${e}`, 'panel-el-que-perdio')) {
      ok(x.includes(e) && /Cerrada/i.test(x), `${t}: el que no se la quedó conserva número y estado`);
      ok(![/Lucía/i, /parte de atrás/, /112 W Oak/, /Llave con la vecina/, new RegExp(c)].some((m) => m.test(html)) && !/Ver la visita/.test(x), `${t}: sin nada de la persona ni «Ver la visita»`); }
    for (const { t, x } of await mirar(X.eq, `/panel/${H.a}/hoy?det=sol:${e}`, 'panel-el-que-la-tomo')) ok(/Lucía U\./i.test(x) && /parte de atrás/.test(x) && /Ver la visita/.test(x), `${t}: el que la tomó ve lo suyo y su visita`);

    // Un presupuesto ya contestado por los dos y una cita esperando al elegido (lo que deja reservar), puestos en la base; «No puedo» va por la acción real.
    const s = Date.now() % 1e8, Q = `Q-9${s}`, C = `C-9${s}`, svc = JSON.stringify({ es: 'Baño nuevo', en: 'New bathroom' });
    sql(`with r as (insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, respond_by, status, valid_until)
           select '${Q}', 'pq', '${X.CL}', 'hzl', 'NEG-HOGAR', 'hogar', (select id from user_homes where user_id = '${X.CL}' and removed_at is null limit 1), jsonb_build_object('svc', '${svc}'::jsonb, 'nota', 'Cambiar la bañera por una ducha.', 'areas', '[]'::jsonb), now() + interval '1 day', 'used', now() + interval '5 days' returning id),
         o as (insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, pay_mode, is_test, client_key, sent_at)
           values ('${C}', 'appointment', 'hzl', '${H.a}', '${X.CL}', 'pending', now() + interval '2 days', jsonb_build_object('rubro', 'hogar', 'svc', '${svc}'::jsonb, 'pre', jsonb_build_object('num', '${Q}', 'lo', 120000, 'hi', 160000)), 'local', true, gen_random_uuid(), now()) returning id),
         t as (insert into request_targets (request_id, business_id, item_id, status, closed_from, reply, answered_at, notified_at, sort)
           select r.id, x.b, (select id from items where business_id = x.b and module = 'svc' and status = 'live' order by id limit 1), x.st, x.de, jsonb_build_object('lo', x.lo, 'hi', x.lo + 40000, 'inc', '[]'::jsonb, 'chg', '[]'::jsonb, 'nota', ''), now(), now(), x.k
             from r, (values ('${H.a}', 'used', null, 120000, 0), ('${H.b}', 'closed', 'rng', 135000, 1)) x(b, st, de, lo, k) returning 1) select 1;`);
    sql(`update service_requests set operation_id = (select id from operations where number = '${C}') where number = '${Q}';`);
    for (const { t, html } of await mirar(X.eq, `/panel/${H.b}/hoy?det=sol:${Q}`, 'panel-presupuesto-el-que-perdio')) ok(html.includes(Q) && !/Lucía|bañera por una ducha/i.test(html), `${t}: el presupuesto de quien no eligieron, sin nada de la persona`);
    const r = await X.paso(H.a, C, 'nopuedo'); ok(r.ok, 'el elegido toca «No puedo»');
    const nA = sql(`select name from businesses where id = '${H.a}'`), nB = sql(`select name from businesses where id = '${H.b}'`);
    for (const { t, x } of await mirar(X.cl, `/cita/${C}`, 'cita-no-puedo')) ok(/Elegir otro presupuesto/.test(x), `${t}: la cita ofrece elegir otro presupuesto`);
    for (const { t, x } of await mirar(X.cl, `/pre/${Q}`, 'pre-elige-otro')) ok(x.includes(nB) && x.includes(nA) && /no puede tomarlo/i.test(x) && /elige otro/i.test(x), `${t}: /pre: el otro se puede elegir y el que no pudo lo dice`);
    ok(X.st(Q) === 'answered', 'el presupuesto está abierto otra vez');
    sql(`update service_requests set valid_until = now() - interval '1 minute' where number = '${Q}'`);
    for (const { t, x } of await mirar(X.cl, `/cita/${C}`, 'cita-no-puedo-vencido')) ok(/Ver tu presupuesto/.test(x) && !/Elegir otro presupuesto/.test(x), `${t}: con el precio vencido, la cita lleva a pedirlo otra vez`);
    for (const { t, x } of await mirar(X.cl, `/pre/${Q}`, 'pre-vencido')) ok(/Pedirlo otra vez/.test(x), `${t}: y /pre ofrece pedirlo otra vez`);
    sql(`update service_requests set status = 'cancelled' where number = '${Q}'`);
    console.log(`✓ solicitud-cerrada-ui: ${cuantas()} comprobaciones`);
  } finally { await X.fin(); }
})().catch((e) => { console.error(e); process.exit(1); });
