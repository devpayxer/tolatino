// Conectar Comida, pieza 4 · La página del pedido de comida con cliente.limpio: el mapa, la hoja que sube y baja, los pasos, quién lo lleva, recoger, para otra persona y lo que falla.
// Crea su negocio y su gente (pruebas/lib/comida-local.cjs); al terminar lo cierra y los interruptores vuelven a como estaban. CAPTURAS=<carpeta> guarda 390 y 1440.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const NN = require('../lib/negocio-nuevo.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 900)}`); } };

(async () => {
  const K = await require('../lib/comida-local.cjs')('ccped', 'Cocina del pedido', ['comida.otra_persona', 'cliente.limpio']), { B, q, q1, flag, pide, mueve, casa, persona } = K, U0 = ENT.B;
  const antesL = await q1(`select enabled from feature_flags where key = 'cliente.limpio'`), antesM = await q1(`select enabled from feature_flags where key = 'menu_completo'`);
  await q(`update feature_flags set enabled = true where key = 'menu_completo'`);
  let br; const err = [];
  try {
    await q(`update feature_flags set enabled = true where key = 'cliente.limpio'`); await flag('comida.otra_persona', ['hzl']); await q(`update menu_settings set alergias = true where business_id = $1`, [B]);
    const POLLO = await K.plato('Pollo guisado', 'Stewed chicken', 1200), TOST = await K.plato('Tostones', 'Plantains', 400);
    br = await chromium.launch();
    const tel = NN.telLibre(), c0 = await br.newContext(), p0 = await c0.newPage(); await NN.entrarComo(p0, tel, { nombre: 'Laura' });
    const U = (await q1(`select id::text from users where phone = $1`, [`+1${tel}`])).id, galletas = await c0.cookies(); await c0.close();
    const DIR = await casa(U, -75.9700, 40.9620);
    const REP = await persona('Juan');
    const DR = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) values ($1, $2, 'Juan Pérez', $3, 'moto', 'active', true, now(), now()) returning id::text`, [B, REP, `+1${NN.telLibre()}`])).id;
    const pagina = async (w, lang = 'es') => {
      const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: `${lang}-US`, ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
      await c.addCookies([...galletas.filter((x) => !['tl_lang', 'tl_ancho'].includes(x.name)), { name: 'tl_lang', value: lang, url: U0 }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`)); return p;
    };
    const op = (n) => q1(`select id::text from operations where number = $1`, [n]);
    /* Un pedido nuevo: recoger o a domicilio, con lo demás puesto a mano. */
    const nuevo = async ({ casaD, efectivo, extra } = {}) => {
      NN.sinTopeDePedidos(tel);
      for (const o of await q(`select id from operations where user_id = $1::uuid and business_id = $2 and status in ('pending', 'confirmed')`, [U, B])) await mueve(o.id, `update operations set status = 'cancelled', stage = null, cancelled_by = 'system' where id = $1`);
      const r = await pide(U, [{ item: POLLO, ch: {}, q: 2 }, { item: TOST, ch: {}, q: 1 }], { ...(casaD ? { modo: 'delivery', direccion: DIR, entrega: { drop: casaD === 'puerta' ? 'puerta' : 'mano', note: 'Toca el timbre' } } : {}), ...(efectivo ? { pago: { tipo: 'efectivo' } } : {}), ...(extra || {}) });
      if (!r.ok) throw new Error('pide: ' + JSON.stringify(r));
      return { num: r.numero, id: (await op(r.numero)).id };
    };
    const etapa = (o, st, stage) => mueve(o.id, `update operations set status = $2, stage = $3, ready_at = now() + interval '20 minutes', promised_at = now() + interval '20 minutes' where id = $1`, [st, stage]);
    const ev = (o, kind, actorId) => q(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1::bigint, $2, 'business', $3)`, [o.id, kind, actorId ?? null]);
    const conRep = (o) => mueve(o.id, `update operations set driver_id = $2::bigint where id = $1`, [DR]);
    const codigo = (o) => q(`insert into delivery_codes (operation_id, city_id, cliente, recogida) values ($1::bigint, 'hzl', '7306', '1234') on conflict (operation_id) do update set cliente = '7306'`, [o.id]);
    const ruta = async (o, lng, lat, haceS = 5) => { const c = await K.db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica');
      await c.query(`insert into delivery_tracks (operation_id, city_id, business_id, rider_user_id, driver_id, started_step, sharing_from, customer_from, last_position_at, last_geom, last_accuracy_m, is_test, created_at, distance_m, positions_n, rejected_n)
        values ($1::bigint, 'hzl', $2, $3::uuid, $4::bigint, 'empezar', now() - interval '5 minutes', now() - interval '4 minutes', now() - make_interval(secs => $7::int), st_setsrid(st_makepoint($5, $6), 4326)::geography, 10, true, now(), 0, 1, 0)`, [o.id, B, REP, DR, lng, lat, haceS]);
      await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
    const enCamino = async (o, extra = {}) => { await etapa(o, 'confirmed', 'on_the_way'); await conRep(o); await codigo(o); await ev(o, 'accepted'); await ev(o, 'on_the_way'); if (!extra.sinMapa) await ruta(o, extra.lng ?? -75.9760, extra.lat ?? 40.9570, extra.haceS ?? 5); };

    /* Abre el pedido, comprueba las frases y guarda las dos capturas. */
    const mira = async (nombre, num, frases, { lang = 'es', antes, no = [] } = {}) => {
      for (const w of [390, 1440]) {
        const p = await pagina(w, lang); const resp = await p.goto(`${U0}/pedido/${num}`);
        await p.locator('.lf-raiz:visible').first().waitFor(); await p.waitForFunction(() => document.querySelectorAll('.lf-raiz').length === 1); await p.waitForTimeout(900);
        if (antes) await antes(p, w);
        const t = await p.locator('.lf-raiz').innerText(), falta = frases.filter((x) => !t.includes(x)), sobra = no.filter((x) => t.includes(x));
        ok(!falta.length && !sobra.length, `${nombre} ${w}`, { falta, sobra, t: t.slice(0, 500), s: resp.status() });
        if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/${nombre}-${w}.png` });
        await p.context().close();
      }
    };
    const abre = async (p) => { await p.locator('[data-tu-pedido]').click(); };

    let o = await nuevo();
    await mira('esperando', o.num, ['Esperando que acepten', 'Enviado', 'Cocina', 'Listo', 'Recogido', 'Tu pedido', 'Cancelar pedido']);
    await etapa(o, 'confirmed', 'preparing'); await ev(o, 'accepted');
    await mira('recoger-cocina', o.num, ['Están preparando tu comida', 'Enseñar al personal', 'Cómo llegar'], { no: ['Ya llegué', 'Compartir'] });
    await etapa(o, 'confirmed', 'ready'); await ev(o, 'ready');
    await mira('recoger-listo', o.num, ['Tu pedido está listo', 'Listo', 'Desde la', 'Enseñar al personal'], { no: ['Ya lo recogí'] });
    await mira('recoger-ensena', o.num, [], { antes: async (p) => { await p.getByRole('button', { name: 'Enseñar al personal' }).click(); const h = p.locator('[data-ensena]'); await h.waitFor(); const t = await h.innerText();
      ok(t.includes('Laura') && t.includes(`#${o.num}`) && t.includes('Pollo guisado') && !t.includes('$'), 'enseñar: nombre, número y platos, sin precios', t); } });
    await mira('recoger-listo-en', o.num, ['Your order is ready', 'Show the staff', 'Directions'], { lang: 'en' });
    await etapa(o, 'done', 'picked_up'); await ev(o, 'picked_up');
    await mira('recogido', o.num, ['Recogido', 'Buen provecho.', 'Volver a pedir']);

    o = await nuevo({ casaD: 'mano' }); await etapa(o, 'confirmed', 'preparing'); await ev(o, 'accepted');
    await mira('cocina', o.num, ['Están preparando tu comida', 'A tiempo', 'Tu casa', 'Toca el timbre']);
    await conRep(o); await ev(o, 'driver_assigned');
    await mira('asignado', o.num, ['Juan te lo lleva cuando esté listo.', 'Repartidor de Cocina del pedido']);
    o = await nuevo({ casaD: 'mano' }); await enCamino(o, { lng: -75.9780, lat: 40.9540 });
    await mira('camino', o.num, ['Juan va en camino', 'A tiempo', 'Tu código para recibir', '7306'], { antes: async (p, w) => {
      await p.locator('[data-pantalla="APP-PEDIDO-MAPA"] .lv-pin').first().waitFor();
      const h = p.locator('.lv-hoja'), alto = () => h.evaluate((e) => e.getBoundingClientRect().height);
      if (w < 700) { const a = await alto(); await p.locator('.lv-g').press('ArrowUp'); await p.waitForTimeout(500); const b = await alto(); ok(b > a + 60, 'la hoja sube con el teclado', [a, b]); await p.locator('.lv-g').press('ArrowDown'); await p.waitForTimeout(500); }
      else ok(await p.locator('.lv-g').isHidden(), 'en computadora la hoja es la columna de al lado'); } });
    await mira('camino-mapa', o.num, [], { antes: async (p, w) => { if (w < 700) { await p.locator('.lv-g').press('ArrowDown'); await p.waitForTimeout(600); } } });
    await mira('camino-en', o.num, ['Juan is on the way', 'On time', 'Your code to receive', 'Your home'], { lang: 'en' });
    o = await nuevo({ casaD: 'mano' }); await enCamino(o, { lng: -75.9703, lat: 40.9618 });
    await mira('camino-cerca', o.num, ['Juan va en camino', '7306']);
    o = await nuevo({ casaD: 'mano' }); await enCamino(o, { haceS: 240 });
    await mira('sin-senal', o.num, ['Última posición hace 4 min. Puede que Juan no tenga señal. Se actualiza sola.']);
    o = await nuevo({ casaD: 'mano' }); await enCamino(o, { sinMapa: true });
    await mira('sin-mapa', o.num, ['Juan va en camino', '7306']);
    await mira('sin-conexion', o.num, ['Sin conexión.', 'Probar otra vez'], { antes: async (p) => { await p.context().setOffline(true); await p.waitForTimeout(400); } });
    await ev(o, 'driver_arrived', REP);
    await mira('llego', o.num, ['Juan llegó', 'Dale el código y recibe tu comida.', '7306'], { no: ['Ya lo tengo'] });
    await etapa(o, 'done', 'delivered'); await ev(o, 'delivered');
    await mira('entregado', o.num, ['Entregado', 'Buen provecho.', 'Volver a pedir'], { no: ['7306', 'Propina que sumaste'] });

    o = await nuevo({ casaD: 'mano' }); await etapa(o, 'confirmed', 'preparing'); await mueve(o.id, `update operations set ready_at = now() - interval '40 minutes', promised_at = now() - interval '40 minutes' where id = $1`);
    await mira('fallo-tarde', o.num, ['Tu pedido se está tardando', 'Va con retraso', 'Ya le avisamos a Cocina del pedido.']);
    await mira('camino-tarde', o.num, ['Va con retraso']);
    await q(`insert into operation_delays (operation_id, business_id, city_id, new_at, proposed_at, proposed_by, times) values ($1::bigint, $2, 'hzl', now() + interval '25 minutes', now(), $3::uuid, 1) on conflict (operation_id) do update set new_at = excluded.new_at, proposed_at = now(), proposed_by = excluded.proposed_by, times = 1`, [o.id, B, K.DU]);
    await mira('otra-hora', o.num, ['El negocio propone otra hora', 'Me sirve']);

    o = await nuevo({ efectivo: true }); await etapa(o, 'confirmed', 'preparing');
    await mira('efectivo', o.num, ['Están preparando tu comida'], { antes: abre });
    o = await nuevo({ extra: { alergia: { alergenos: ['mani'], nota: '' } } });
    await mueve(o.id, `update operation_allergies set respuesta = 'ajuste', ajuste = 'Sí se puede. Lo hago aparte.', answered_by = $2::uuid, answered_at = now() where operation_id = $1`, [K.DU]);
    await mira('alergia', o.num, ['El negocio te contestó', 'Está bien, sigue', 'No, cancelar gratis']);

    const recibe = { nombre: 'Marisol Peña', telefono: '570 555 0147', nota: 'Feliz cumpleaños, mami' };
    o = await nuevo({ casaD: 'mano', extra: { recibe } }); await enCamino(o); await ev(o, 'driver_arrived', REP);
    await mira('para-otra', o.num, ['Juan llegó donde Marisol', 'Lo recibe Marisol Peña', '(570) 555-0147', '«Feliz cumpleaños, mami»', 'Código para Marisol', 'Pásaselo a Marisol', 'Su casa']);
    await mira('otra-vivo', o.num, ['Lo recibe Marisol Peña']);
    o = await nuevo({ extra: { recibe: { nombre: 'Marisol Peña' } } }); await etapa(o, 'confirmed', 'ready');
    await mira('recoger-otra', o.num, ['El pedido está listo', 'Lo recibe Marisol Peña', 'Ver lo que se enseña']);
    await mueve(o.id, `update operation_recibe set nombre = null, telefono = null, nota = null, purged_at = now() where operation_id = $1`);
    await mira('otra-borrado', o.num, ['Fue para otra persona', 'Sus datos ya se borraron.'], { no: ['Marisol'] });
    // Otra cuenta no ve el pedido ni a quién lo recibe.
    { const c = await br.newContext(), p = await c.newPage(); await NN.entrarComo(p, NN.telLibre(), { nombre: 'Otra' }); const r = await p.goto(`${U0}/pedido/${o.num}`); const t = await p.content();
      ok(r.status() === 404 && !t.includes('Marisol'), 'otra cuenta: 404 y nada de quien recibe', r.status()); await c.close(); }

    o = await nuevo({ casaD: 'mano' });
    await mueve(o.id, `update operations set status = 'declined', stage = null, details = details || '{"cxNeg":{"m":"ingrediente","t":null}}' where id = $1`); await mueve(o.id, `update payments set status = 'released' where operation_id = $1`);
    await mira('fallo', o.num, ['No se cobró nada', 'Pedir en otro lugar']);
    o = await nuevo({ casaD: 'mano' }); await mueve(o.id, `update operations set status = 'expired', stage = null where id = $1`); await mueve(o.id, `update payments set status = 'released' where operation_id = $1`);
    await mira('fallo-sin', o.num, ['No contestaron a tiempo', 'no aceptó tu pedido a tiempo.', 'No se cobró nada', 'Soltamos lo apartado']);

    const drive = async (o, status) => mueve(o.id, `insert into drive_deliveries (city_id, business_id, operation_id, attempt, external_delivery_id, status, fee_cents, tax_cents, tip_cents, accepted_at, picked_up_at, dasher_at, dasher_name, dasher_vehicle, tracking_url, dropoff_eta) values ('hzl', $2, $1::bigint, 1, $3, $4, 500, 0, 0, now(), now(), now(), 'Kelly', 'Toyota gris', 'https://example.test/t', now() + interval '12 minutes')`, [B, `tl-ccped-${o.id}`, status]);
    o = await nuevo({ casaD: 'mano' }); await etapa(o, 'confirmed', 'on_the_way'); await drive(o, 'picked_up');
    await mira('doordash', o.num, ['Kelly', 'Lo lleva DoorDash. Toyota gris', 'Ver el mapa', 'Contactar']);
    o = await nuevo({ casaD: 'mano' }); await etapa(o, 'confirmed', 'on_the_way'); await drive(o, 'returned');
    await mira('doordash-no', o.num, ['DoorDash no pudo entregarlo', "To'Latino lo está revisando"]);

    o = await nuevo(); await etapa(o, 'confirmed', 'preparing');
    await mueve(o.id, `update operations set details = details || '{"alcohol":true}' where id = $1`);
    await mira('alcohol', o.num, ['Están preparando tu comida']);

    await mira('sin-pedido', '99999999', ['No tienes un pedido en camino', 'Ver mis pedidos']);

    console.log('Otro estado y otra zona horaria');
    await q(`insert into cities (id, name, state, status, center, radius_options, default_radius, timezone, tax_rate, zips, open_rule, sort, towns)
      select 'ccped-ca', 'Fresno', 'CA', status, center, radius_options, default_radius, 'America/Los_Angeles', 0.0825, '{93701}', open_rule, 99, '[]' from cities where id = 'hzl' on conflict (id) do update set status = excluded.status`);
    const enLA = (x) => new Intl.DateTimeFormat('en-US', { timeZone: x, hour: 'numeric', minute: '2-digit' }).format(new Date()).split(':')[0];
    // Se pide en la ciudad de siempre y se muda el negocio y el pedido: el menú de otro estado todavía no se puede pedir (faltan sus reglas de impuesto).
    o = await nuevo(); await etapa(o, 'confirmed', 'ready'); await ev(o, 'accepted'); await ev(o, 'ready');
    await q(`update businesses set city_id = 'ccped-ca', address = '1 Fulton St' where id = $1`, [B]);
    await mueve(o.id, `update operations set city_id = 'ccped-ca' where id = $1`);
    const la = enLA('America/Los_Angeles'), ny = enLA('America/New_York');
    await mira('otra-zona', o.num, ['Tu pedido está listo', `Desde ${la === '1' ? 'la' : 'las'} ${la}:`, '1 Fulton St', 'Fresno'], { no: [`Desde las ${ny}:`, 'Hazleton', ', PA'] });
    await mira('otra-zona-sin-conexion', o.num, ['Sin conexión.', `Esto es de ${la === '1' ? 'la' : 'las'} ${la}:`], { antes: async (p) => { await p.context().setOffline(true); await p.waitForTimeout(600); } });
    await q(`update businesses set city_id = 'hzl' where id = $1`, [B]); await mueve(o.id, `update operations set city_id = 'hzl' where id = $1`);

    console.log('Apagado: la de siempre');
    await q(`update feature_flags set enabled = false where key = 'cliente.limpio'`);
    const p = await pagina(390); await p.goto(`${U0}/pedido/${o.num}`); await p.locator('[data-pantalla="APP-NEG-PEDIDO"]').waitFor();
    ok(await p.locator('[data-lc], .lv-hoja').count() === 0, 'sin cliente.limpio no hay hoja'); await p.context().close();
    ok(!err.length, 'sin errores en la página', err.slice(0, 5));
  } catch (e) { fallas++; console.log('✗ ' + (e.stack || e.message)); }
  finally { if (br) await br.close(); await q(`update feature_flags set enabled = $1 where key = 'menu_completo'`, [antesM.enabled]).catch(() => undefined); await q(`update feature_flags set enabled = $1 where key = 'cliente.limpio'`, [antesL.enabled]).catch(() => undefined); await q(`update businesses set city_id = 'hzl' where id = $1`, [B]).catch(() => undefined); await q(`update cities set status = 'off' where id = 'ccped-ca'`).catch(() => undefined); await K.fin(); }
  console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
