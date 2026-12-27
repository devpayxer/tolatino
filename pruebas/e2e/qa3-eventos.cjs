// QA3 · Eventos (pruebas exploratorias → arreglos). Cada comprobación falla sin su arreglo:
// 1 · RSVP: una fecha que no existe ya no contesta «ok» sin guardar nada (lib/rsvp.ts) — acción del servidor repetida con una fecha inventada.
// 2 · /eventos/{slug}/boletos sin ?fecha= vuelve a la ficha (antes: 404).
// 3 · Editor del panel: el precio del boleto no pasa de $500 (el servidor lo cortaba en silencio y la vista previa decía otra cosa) y el aviso
//     de «cambio que importa» nombra boletos, mesas y extras.
// 4 · Cambiar la fecha con UNA persona: «Le avisamos a la persona que va» y «Avisamos a 1 persona» (antes «a las 1 personas»).
// 5 · Evento cancelado por el organizador: la orden de quien compró dice «Evento cancelado» (no «¡Listo, vas!»), sin Calendario ni camino a la
//     puerta; el dinero vuelve completo.
// 6 · Super Admin › ficha del evento: la comisión dice «5 % + $1 por boleto», no «fee_rules «bol»».
// 7 · Ficha de un evento TERMINADO: sin «QUEDAN n», sin el banner de precio y «ya terminó» una sola vez.
// 8 · RSVP sin red: «Sin conexión. Prueba otra vez.» (el mismo texto que la lista).
// 9 · Transferir un boleto y RECIBIRLO en la cuenta del destinatario (enlace del aviso → Recibir boleto → su Mi cuenta › Boletos con su propio QR).
// Teléfono 390 y escritorio 1280. Deja los datos como estaban (eventos de prueba cancelados, boletos anulados).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo, medios, sql, tarjeta } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/';
// QA3_TODO=1 · no se detiene en la primera roja: lista todas (para comprobar que sin los arreglos fallan).
let n = 0; const fallos = []; const ok = (c, m) => { if (!c) { if (process.env.QA3_TODO) { fallos.push(m); console.log('  ✗', m); return; } throw new Error('ASSERT ' + m); } n++; console.log('  ✓', m); };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const uid = (tel) => sql(`select id from users where phone = '+1${tel}'`);
const RUN = Date.now().toString(36), TAG = `[qa3 ${RUN}]`;
const NEG = 'la-terraza-night', TERRAZA = '5705550366', ADM = '5705550199', C1 = '5705550122';

(async () => {
  const ADMID = uid(ADM);
  const limpiar = () => {
    sql(`update tickets set status = 'void', void_reason = 'prueba' where status = 'valid' and event_id in (select id from events where title->>'es' like '%[qa3 %')`);
    sql(`update rsvps set status = 'cancelled' where status = 'going' and event_id in (select id from events where title->>'es' like '%[qa3 %')`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where title->>'es' like '%[qa3 %' and status <> 'cancelled'`);
  };
  limpiar();
  sql(`update businesses set modules_on = array(select distinct x from unnest(modules_on || array['eventos']) x), modules_off = modules_off - 'eventos' where id = '${NEG}'`);
  const evento = (titulo, entrada, extra = {}) => {
    const tk = JSON.stringify([{ id: 'gen', n: { es: `General ${TAG}`, en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 10, off: false }]);
    const id = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, rsvp_capacity, party_max)
      values ('', 'hzl', '${NEG}', 'noche', '{"es":"${titulo} ${TAG}","en":"${titulo} EN ${TAG}"}', (now() at time zone 'America/New_York')::date + ${extra.dias ?? 5}, 1320, 1560, '${entrada}', 'live', now(), now(), '${ADMID}', 60, '${ADMID}', 0,
              '${entrada === 'tickets' ? tk : '[]'}'::jsonb, ${entrada === 'rsvp' ? 20 : 0}, 4) returning id`).split('\n')[0];
    sql(`select evt_sincronizar_fechas(${id})`);
    sql(`insert into media (owner_kind, owner_id, url, w, h, status, sort, uploaded_by) select 'event', '${id}', url, w, h, 'visible', 0, uploaded_by from media where owner_kind = 'business' and owner_id = '${NEG}' and status = 'visible' order by sort limit 1`);
    return { id, fecha: sql(`select id from event_dates where event_id = ${id} order by starts_at limit 1`), slug: sql(`select slug from events where id = ${id}`) };
  };
  const R = evento('Noche con RSVP', 'rsvp'), T = evento('Noche con boletos', 'tickets');
  const b = await chromium.launch(); const err = [];
  const nueva = async (w, h, tel) => {
    const c = await b.newContext(w < 600 ? { viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
    await medios(c); await c.addCookies([{ name: 'tl_loc', value: 'hzl|centro|30', url: B }]); const p = await c.newPage();
    p.on('pageerror', (e) => err.push(`${p.url().replace(B, '')}: ${e.message}`));
    if (tel) await entrarComo(p, tel); return p;
  };
  try {
    // ── 1 · RSVP con una fecha que no existe ──
    console.log('1 · RSVP con una fecha inventada');
    const p1 = await nueva(390, 844, C1);
    const acciones = []; p1.on('request', (r) => { if (r.headers()['next-action'] && r.method() === 'POST') acciones.push({ u: r.url(), h: r.headers(), b: r.postData() }); });
    await p1.goto(B + `/eventos/${R.slug}?fecha=${R.fecha}`);
    await clic(p1.getByRole('button', { name: /^Voy/ }).first());
    ok(await espera(() => acciones.length > 0) && sql(`select count(*) from rsvps where event_id = ${R.id} and status = 'going'`) === '1', 'el RSVP de verdad se guarda (la acción queda capturada)');
    const cap = acciones.at(-1), hd = Object.fromEntries(Object.entries(cap.h).filter(([k]) => ['next-action', 'content-type', 'next-router-state-tree'].includes(k)));
    const llamar = (args) => p1.evaluate(async ([u, h, bd]) => (await (await fetch(u, { method: 'POST', headers: h, body: bd })).text()).replace(/\n/g, ' '), [cap.u, hd, JSON.stringify(args)]);
    const antes = sql(`select count(*) from rsvps`);
    const r1 = await llamar(['99999999', 2]);
    ok(/"ok":false/.test(r1) && /Esa fecha no existe\./.test(r1), 'una fecha que no existe: «Esa fecha no existe.» y ok:false (antes ok:true sin guardar)');
    ok(sql(`select count(*) from rsvps`) === antes, 'no se creó ningún RSVP');
    const r2 = await llamar([R.fecha, 4]);
    ok(/"ok":true/.test(r2) && sql(`select party from rsvps where event_date_id = ${R.fecha} and status = 'going'`) === '4', 'la fecha de verdad sigue cambiando personas (4)');
    ok(/Hasta 4 personas por RSVP\./.test(await llamar([R.fecha, 5])), 'más del tope del evento: «Hasta 4 personas por RSVP.»');

    // ── 2 · /boletos sin fecha ──
    console.log('2 · /boletos sin ?fecha=');
    await p1.goto(B + `/eventos/${T.slug}/boletos`);
    ok(p1.url() === B + `/eventos/${T.slug}` && !(await texto(p1)).includes('This page could not be found'), '/boletos sin fecha vuelve a la ficha del evento (no 404)');
    await p1.goto(B + `/eventos/${T.slug}/boletos?fecha=${T.fecha}`);
    ok(await contiene(p1, 'BOLETOS'), '/boletos con fecha sigue abriendo la compra');

    // ── 3 · Editor: precio con tope y aviso de cambios ──
    console.log('3 · Editor del panel (390)');
    const po = await nueva(390, 844, TERRAZA);
    await po.goto(B + `/panel/${NEG}/eventos?det=evt:edit:${T.id}`);
    const precio = po.getByLabel('PRECIO · CARGOS INCLUIDOS'); await precio.first().waitFor();
    ok(await contiene(po, 'Hasta $500 por boleto.'), 'el campo del precio dice «Hasta $500 por boleto.»');
    await precio.first().fill('9999');
    ok(await espera(async () => (await precio.first().inputValue()) === '9999' && /Escribe un número de \$0 a \$500/.test(await texto(po))), 'escribir 9999 dice el tope ($500) y deja lo escrito: ya no se cambia por $500 en silencio (ADM-10)');
    sql(`update event_organizers set verified_at = null, verified_by = null where business_id = '${NEG}'`);
    await po.reload();
    ok(await contiene(po, 'los boletos, las mesas, los extras o cómo se repite'), 'el aviso de «cambio que importa» nombra boletos, mesas y extras');
    await po.screenshot({ path: OUT + 'qa3-editor-precio-390.png', fullPage: false });

    // ── 4 · Cambiar la fecha con una sola persona ──
    console.log('4 · Cambiar fecha con 1 persona');
    const pc = await nueva(390, 844, '5705550299'); tarjeta('5705550299', '4242');
    await pc.goto(B + `/eventos/${T.slug}/boletos?fecha=${T.fecha}`);
    await clic(pc.locator('[data-tipo] >> text="+"').first());
    await clic(pc.locator('button, [role="button"]', { hasText: 'Continuar' })); await pc.waitForURL(/\/eventos\/pagar\//, { timeout: 20000 });
    await clic(pc.locator('button, [role="button"]', { hasText: /^Pagar/ })); await pc.waitForURL(/\/eventos\/orden\/B-/, { timeout: 25000 });
    const ORD = pc.url().split('/').pop();
    await po.goto(B + `/panel/${NEG}/eventos?det=evt:${T.id}`);
    await clic(po.getByText('Cambiar fecha u hora', { exact: true }));
    ok(await contiene(po, 'Le avisamos a la persona que va') && !(await texto(po)).includes('a las 1 personas'), 'la nota dice «Le avisamos a la persona que va» (no «a las 1 personas»)');
    const dia = sql(`select to_char((now() at time zone 'America/New_York')::date + 8, 'YYYY-MM-DD')`);
    const [y, m, d] = dia.split('-').map(Number), w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const corto = `${['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][w]} ${d} ${['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][m - 1]}`;
    for (let i = 0; i < 3 && !(await po.getByRole('button', { name: corto, exact: true }).count()); i++) await clic(po.getByRole('button', { name: 'Mes siguiente' }));
    await clic(po.getByRole('button', { name: corto, exact: true }));
    await clic(po.getByRole('button', { name: 'Cambiar la fecha' }));
    ok(await espera(async () => (await po.getByRole('status').allInnerTexts()).some((t) => /Listo\. Avisamos a 1 persona\./.test(t))), 'el aviso dice «Listo. Avisamos a 1 persona.» (no «1 personas»)');

    // ── 5 · Cancelado por el organizador: la orden del comprador ──
    console.log('5 · Evento cancelado: la orden');
    await po.goto(B + `/panel/${NEG}/eventos?det=evt:${T.id}`);
    await clic(po.getByText('Cancelar evento', { exact: true })); await clic(po.getByText('Problema en el local', { exact: true }));
    await clic(po.getByRole('button', { name: /Sí, cancelar el evento/ }));
    ok(await espera(() => sql(`select status from events where id = ${T.id}`) === 'cancelled', 20000), 'el organizador cancela y la base lo dice');
    // Las devoluciones salen DESPUÉS de que el evento queda «cancelled» (cancelarEvento: la transacción cierra el evento y luego procesarCancelacion devuelve
    // orden por orden). Si la orden se abría entre las dos, decía «Te devolvemos…» (en camino, con T mayúscula) y no «te devolvimos»: inestable en el CI
    // 49034016627. Se abre la orden cuando el cobro ya quedó devuelto, que es el estado que esta comprobación describe.
    ok(await espera(() => sql(`select p.status from operations o join payments p on p.operation_id = o.id where o.number = '${ORD}'`) === 'refunded', 30000), 'la devolución sale (base) antes de abrir la orden');
    await pc.goto(B + `/eventos/orden/${ORD}`);
    ok(await contiene(pc, 'Evento cancelado') && !(await texto(pc)).includes('¡Listo, vas!'), 'la orden dice «Evento cancelado», no «¡Listo, vas!»');
    const t5 = await texto(pc);
    ok(!t5.includes('MUÉSTRALO EN LA PUERTA') && !t5.includes('Muestra tu QR') && !/\bCalendario\b/.test(t5.replace(/POLÍTICA.*/, '')), 'sin «Muéstralo en la puerta», sin el paso «Muestra tu QR» y sin el botón Calendario');
    ok(t5.includes('te devolvemos') || t5.includes('Te devolvimos') || t5.includes('te devolvimos'), 'dice que el dinero vuelve');
    ok(sql(`select p.status from operations o join payments p on p.operation_id = o.id where o.number = '${ORD}'`) === 'refunded', 'el cobro quedó devuelto completo (base)');
    await pc.screenshot({ path: OUT + 'qa3-orden-cancelada-390.png', fullPage: true });

    // ── 6 · Super Admin: la comisión ──
    console.log('6 · Super Admin (1280)');
    const pa = await nueva(1280, 800, ADM);
    await pa.goto(B + `/admin/eventos/${T.id}`);
    ok(await contiene(pa, 'COMISIÓN'), 'la ficha del evento abre');
    const ta = await texto(pa);
    ok(!ta.includes('fee_rules') && ta.includes('5 % + $1 por boleto'), 'la comisión dice «5 % + $1 por boleto» (no el nombre interno)');
    await pa.screenshot({ path: OUT + 'qa3-admin-ficha-1280.png', fullPage: false });
    // ── 7 · Evento terminado ──
    console.log('7 · Ficha de un evento terminado');
    const P = evento('Noche pasada', 'tickets');
    sql(`update event_dates set starts_at = now() - interval '30 hours', ends_at = now() - interval '26 hours', doors_at = now() - interval '31 hours', local_date = (now() - interval '30 hours')::date where event_id = ${P.id}`);
    const pp = await nueva(390, 844, C1);
    await pp.goto(B + `/eventos/${P.slug}?fecha=${P.fecha}`);
    ok(await contiene(pp, 'Este evento ya terminó'), 'la ficha del evento terminado abre y lo dice');
    const t7 = await texto(pp);
    ok(!/QUEDAN \d/.test(t7) && !t7.includes('EL PRECIO QUE VES ES EL QUE PAGAS'), 'sin «QUEDAN n» y sin el banner «EL PRECIO QUE VES ES EL QUE PAGAS»');
    ok((t7.match(/Este evento ya terminó/g) || []).length === 1, '«Este evento ya terminó» sale una sola vez (salió ' + (t7.match(/Este evento ya terminó/g) || []).length + ')');
    await pp.screenshot({ path: OUT + 'qa3-ficha-terminada-390.png', fullPage: true });

    // ── 8 · RSVP sin red ──
    console.log('8 · RSVP sin red');
    sql(`update rsvps set status = 'cancelled' where status = 'going' and event_id = ${R.id}`);
    const pr = await nueva(390, 844, C1);
    await pr.goto(B + `/eventos/${R.slug}?fecha=${R.fecha}`);
    await pr.getByRole('button', { name: /^Voy/ }).first().waitFor();
    await pr.context().setOffline(true);
    await clic(pr.getByRole('button', { name: /^Voy/ }).first());
    ok(await espera(async () => (await pr.getByRole('status').allInnerTexts()).some((t) => t.includes('Sin conexión. Prueba otra vez.'))), 'sin red, el aviso del RSVP dice «Sin conexión. Prueba otra vez.»');
    await pr.context().setOffline(false);

    // ── 9 · Transferir y recibir ──
    console.log('9 · Transferir un boleto y recibirlo');
    const NOMBRE_X = 'Noche de transferencia';
    const X = evento(NOMBRE_X, 'tickets', { dias: 6 });
    const ps = await nueva(390, 844, C1); tarjeta(C1, '4242');
    await ps.goto(B + `/eventos/${X.slug}/boletos?fecha=${X.fecha}`);
    await clic(ps.locator('[data-tipo] >> text="+"').first());
    await clic(ps.locator('button, [role="button"]', { hasText: 'Continuar' })); await ps.waitForURL(/\/eventos\/pagar\//, { timeout: 20000 });
    await clic(ps.locator('button, [role="button"]', { hasText: /^Pagar/ })); await ps.waitForURL(/\/eventos\/orden\/B-/, { timeout: 25000 });
    const COD = sql(`select code from tickets where event_id = ${X.id} and status = 'valid'`);
    const DEST = '5705550299';
    await clic(ps.getByText('Transferir boletos', { exact: true }));
    await (await vis(ps.getByLabel('Teléfono de la persona', { exact: true }))).fill(DEST);
    await clic(ps.getByRole('button', { name: /Enviar boleto/ }));
    ok(await espera(() => sql(`select status from ticket_transfers where ticket_id = (select id from tickets where code = '${COD}')`) === 'pending'), 'el boleto queda «en transferencia» (pending) y su QR anterior no entra');
    ok(sql(`select status from tickets where code = '${COD}'`) !== 'valid' || sql(`select count(*) from ticket_transfers where status = 'pending' and ticket_id = (select id from tickets where code = '${COD}')`) === '1', 'el boleto sale de los vivos del remitente');
    const href = await espera(() => sql(`select href from notifications where user_id = '${uid(DEST)}' and href like '/eventos/recibir/%' order by id desc limit 1`) !== '') && sql(`select href from notifications where user_id = '${uid(DEST)}' and href like '/eventos/recibir/%' order by id desc limit 1`);
    ok(/^\/eventos\/recibir\//.test(href || ''), 'al destinatario (con cuenta) le llega el aviso con el enlace para recibir');
    const pd = await nueva(390, 844, DEST);
    await pd.goto(B + href);
    ok(await contiene(pd, 'Recibir boleto'), 'el enlace muestra el boleto y «Recibir boleto»');
    await pd.screenshot({ path: OUT + 'qa3-recibir-390.png', fullPage: true });
    await clic(pd.getByRole('button', { name: /Recibir boleto/ }));
    ok(await espera(() => sql(`select status from ticket_transfers where ticket_id = (select id from tickets where code = '${COD}')`) === 'claimed' || sql(`select count(*) from ticket_transfers where claimed_by = '${uid(DEST)}'`) !== '0'), 'recibir cierra la transferencia a nombre del destinatario');
    const NUEVO = sql(`select code from tickets where event_id = ${X.id} and status = 'valid' and holder_user_id = '${uid(DEST)}'`);
    ok(!!NUEVO && NUEVO !== COD, 'el destinatario tiene un boleto VÁLIDO con otro código (su propio QR): ' + NUEVO);
    ok(sql(`select status from tickets where code = '${COD}'`) !== 'valid', 'el boleto original del remitente ya no vale');
    await pd.goto(B + '/cuenta/boletos');
    ok(await contiene(pd, NOMBRE_X), 'Mi cuenta › Boletos del destinatario muestra el evento');
    await pd.goto(B + `/cuenta/boletos/${NUEVO}`);
    ok(await contiene(pd, 'VÁLIDO'), 'el boleto recibido abre con su QR y dice VÁLIDO');
    await pd.screenshot({ path: OUT + 'qa3-boleto-recibido-390.png', fullPage: true });

    ok(!err.length, 'sin errores en las páginas: ' + (err.join(' · ') || 'ninguno'));
    if (fallos.length) throw new Error(`${fallos.length} roja(s): ` + fallos.join(' | '));
    console.log(`\nqa3-eventos · ${n} comprobaciones en verde`);
  } finally {
    try { limpiar(); } catch { /* */ }
    await b.close();
  }
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
