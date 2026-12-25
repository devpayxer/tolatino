const ENT = require('../lib/entorno.cjs');
// 21 dic (mandato D de Auto, D-3 Progreso del taller) · En el navegador, de punta a punta, teléfono (iPhone 15) y escritorio (1280), a 2x:
//   panel:   «Recibí el carro» pide el millaje de entrada (opcional) y lo anota; «Listo aprox.» (día y hora) solo con el carro en el taller, y lo que se
//            estaba poniendo sigue si llega un cambio en vivo a esa cita (interruptor panel.en_vivo, que queda como estaba);
//   cliente: /cita/[num] con la hora de cada paso, «Listo aprox.», sin nada interno, y se refresca sola mientras el carro está en el taller;
//            los avisos de progreso salen una vez; «Mis citas» (EN EL TALLER / ESPERA TU OK / LISTO PARA RECOGER, aunque la cita sea de ayer) y la
//            tarjeta «Tu carro en el taller» del Resumen.
// Capturas por tramos de pantalla (no fullPage) en docs/capturas/auto-d/ con prefijo tp- (PRUEBAS_CAPTURAS cambia el destino).
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process'); const path = require('path'); const fs = require('fs');
const B = ENT.B, BIZ = 'taller-hermanos-pena', DUENO = '5705550211';
const CAP = process.env.PRUEBAS_CAPTURAS || path.join(__dirname, '..', '..', 'docs', 'capturas', 'auto-d') + '/'; fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const ITEM = sql(`select id from items where business_id = '${BIZ}' and module = 'svc' and name->>'es' = 'Cambio de aceite' and removed_at is null order by id limit 1`);
const telPropio = () => { for (let i = 0; i < 300; i++) { const t = '570555' + String(require('crypto').randomInt(10000)).padStart(4, '0'); if (!require('../lib/telefonos-fijos.cjs').esFijo(t) && sql(`select count(*) from users where phone = '+1${t}'`) === '0' && sql(`select count(*) from otp_codes where phone = '+1${t}'`) === '0') return t; } throw new Error('sin teléfono libre'); };
const TEL = telPropio();
const CLIENTE = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${TEL}', now(), 'Lupe', 'Progreso', 'hzl', true) returning id`).split('\n')[0];
const VEH = sql(`insert into user_vehicles (user_id, year, make, model, mileage, size, is_default) values ('${CLIENTE}', 2019, 'honda', 'Accord', 50000, 's', true) returning id`).split('\n')[0];
const creadas = [];
// Una cita de Auto de taller del cliente de la prueba: `detalle` el paso, `desfase` los minutos que se mueve su hora (negativo = ya pasó, p. ej. ayer).
const crear = (detalle, desfase = 0) => {
  const n = 'C-8' + String(Math.floor(Math.random() * 90000) + 10000);
  sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, vehicle_id)
       select '${n}', 'appointment', b.city_id, b.id, '${CLIENTE}', (select m.id from business_members m where m.business_id = b.id and m.status = 'active' order by m.id limit 1), 'confirmed', nullif('${detalle}', ''), now() + interval '${desfase} minutes', 60, 0,
              jsonb_build_object('rubro', 'auto', 'k', 'fijo', 'w', 'espera', 'sel', '{}'::jsonb, 'sms', false, 'svc', (select name from items where id = ${ITEM}), 'svcId', '${ITEM}', 'veh', jsonb_build_object('t', '2019 Honda Accord', 'size', 's', 'mi', 50000)),
              8900, 8900, 0, 'local', gen_random_uuid(), '${VEH}'::uuid from businesses b where b.id = '${BIZ}'`);
  creadas.push(n); return n;
};
const ev = (n, kind, nota, minAtras) => sql(`insert into operation_events (operation_id, kind, actor, actor_id, note, at) select o.id, '${kind}', 'member', o.member_id, ${nota ? `'${nota}'::jsonb` : 'null'}, now() - interval '${minAtras} minutes' from operations o where o.number = '${n}'`);
const limpiar = () => { vivo(VIVO === 't'); for (const n of creadas) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), updated_at = now() where number = '${n}' and status in ('pending','confirmed')`); };
const op = (n, cols) => sql(`select ${cols} from operations where number = '${n}'`);
// El día (contado desde hoy en su ciudad) y la hora que quedaron en «Listo aprox.».
const cuando = (n) => sql(`select case (o.ready_at at time zone c.timezone)::date - (now() at time zone c.timezone)::date when 1 then 'mañana' else 'otro día' end || ' ' || to_char(o.ready_at at time zone c.timezone, 'HH24:MI') from operations o join cities c on c.id = o.city_id where o.number = '${n}'`);
const VIVO = sql(`select enabled from feature_flags where key = 'panel.en_vivo'`); // queda como estaba
const vivo = (on) => sql(`update feature_flags set enabled = ${on} where key = 'panel.en_vivo'`);
const aviso = (tpl, n) => sql(`select count(*) from notifications where tpl = '${tpl}' and ref_id = '${n}'`);
const vis = async (l) => { for (let i = 0; i < 40; i++) { const n = await l.count(); for (let j = 0; j < n; j++) if (await l.nth(j).isVisible()) return l.nth(j); await new Promise((r) => setTimeout(r, 250)); } return null; };
const espera = async (f, v, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
const cuerpo = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
// Con el panel en vivo la red nunca se queda quieta (la conexión sigue abierta): ahí se espera a que el panel se conecte. Sin él, a que la red calle.
const abrirPanel = async (p, n, enVivo = false) => {
  vivo(enVivo); const conecta = enVivo ? p.waitForResponse((r) => r.url().includes('/api/panel/vivo') && r.status() === 200) : null;
  await p.goto(B + `/panel/${BIZ}/hoy?det=cita:${n}`); await (conecta ?? p.waitForLoadState('networkidle')); await p.getByText(n).first().waitFor().catch(() => {});
};
// Captura por tramos de pantalla (no fullPage): la parte de arriba y lo que sigue al bajar, hasta 3.
const tramos = async (p, nombre, v, max = 3, ancla = null) => {
  // El que se desplaza es la ventana o, en el panel, su columna: se busca el contenedor desplazable más alto.
  const mover = (dy) => p.evaluate((dy) => {
    const el = [...document.querySelectorAll('body *')].filter((e) => e.scrollHeight > e.clientHeight + 20 && /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.clientHeight > innerHeight * 0.5).sort((x, y) => y.clientHeight - x.clientHeight)[0] || document.scrollingElement;
    if (dy === 0) { el.scrollTop = 0; return true; }
    const antes = el.scrollTop; el.scrollTop += dy * innerHeight; return el.scrollTop === antes || el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
  }, dy);
  await mover(0); await new Promise((r) => setTimeout(r, 400));
  for (let i = 0; i < max; i++) {
    await p.screenshot({ path: `${CAP}tp-${nombre}-${v}-${i + 1}.png` });
    if (await mover(0.85)) break; await new Promise((r) => setTimeout(r, 300));
  }
  // El tramo donde está lo que se muestra (la columna del panel no siempre se desplaza con la rueda): se lleva a la vista.
  if (ancla) { const l = p.getByText(ancla).first(); if (await l.count()) { await l.scrollIntoViewIfNeeded(); await new Promise((r) => setTimeout(r, 400)); await p.screenshot({ path: `${CAP}tp-${nombre}-${v}-ancla.png` }); } }
  await mover(0);
};
(async () => {
  const b = await chromium.launch(); const err = [];
  const mal = (p) => { p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_|favicon/.test(x.text())) err.push('console ' + x.text()); }); };
  try {
    for (const [v, ctx] of [['m', { ...devices['iPhone 15'], deviceScaleFactor: 2 }], ['d', { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }]].filter(([n]) => !process.env.SOLO_VISTA || process.env.SOLO_VISTA === n)) {
      console.log('— ' + (v === 'm' ? 'teléfono (iPhone 15)' : 'escritorio 1280'));
      const dueno = await (await b.newContext(ctx)).newPage(); mal(dueno); await entrar(dueno, DUENO);
      const cl = await (await b.newContext(ctx)).newPage(); mal(cl); await entrar(cl, TEL);

      // ── Panel: «Recibí el carro» con millaje y «Listo aprox.» ──
      const R = crear('');
      await abrirPanel(dueno, R);
      const campo = await vis(dueno.locator('input[inputmode="numeric"]'));
      ok(!!campo, 'panel: «Recibí el carro» pide el millaje de entrada (opcional)');
      ok(/MILLAJE DE ENTRADA/i.test(await cuerpo(dueno)) && !/Honda|Accord|50[,.]?000.*mi\b.*historial/i.test((await cuerpo(dueno)).replace(/2019 Honda Accord/g, '')), 'el taller ve la cita y su copia, nada del historial del cliente');
      await campo.fill('52300'); await tramos(dueno, 'panel-recibiendo', v, 1, 'Lo que marca el tablero');
      await (await vis(dueno.getByRole('button', { name: /Recibí el carro/ }))).click();
      ok((await espera(() => op(R, 'status_detail'), 'in')) === 'in', 'recibido → in');
      ok(sql(`select miles || '|' || source from vehicle_odometer where operation_id = (select id from operations where number = '${R}')`) === '52300|taller', 'el millaje de entrada quedó en el odómetro del cliente (fuente taller)');
      ok(op(R, `details->>'mi_in'`) === '52300' && sql(`select mileage from user_vehicles where id = '${VEH}'`) >= '52300', 'y en la cita; el del carro sube');
      ok((await espera(() => aviso('cita_recibido', R), '1')) === '1', 'el cliente recibió «Recibimos tu carro»');
      await abrirPanel(dueno, R, true);
      ok(!!(await vis(dueno.getByRole('button', { name: /Poner «Listo aprox\.»/ }))), 'con el carro en el taller sale «Listo aprox.»');
      await (await vis(dueno.getByRole('button', { name: /Poner «Listo aprox\.»/ }))).click();
      await (await vis(dueno.getByRole('button', { name: /^Mañana/ }))).click();
      await (await vis(dueno.getByRole('button', { name: 'Hora +' }))).click();
      await tramos(dueno, 'panel-listo-aprox', v, 1, 'Hora');
      // Llega un cambio en vivo a ESTA cita con la hoja abierta (alguien del equipo empezó el trabajo): el panel se refresca y lo que se estaba poniendo sigue.
      ok(!(await cuerpo(dueno)).includes('Encontré algo más'), 'antes del cambio, el carro solo está recibido');
      sql(`update operations set status_detail = 'work' where number = '${R}'`);
      ok(!!(await vis(dueno.getByRole('button', { name: /Encontré algo más/ }))), 'el panel se refrescó solo con la hoja abierta');
      ok(/5:30 PM/.test(await cuerpo(dueno)) && await dueno.getByRole('button', { name: 'Hora +' }).first().isVisible(), 'la hoja de «Listo aprox.» sigue abierta con la hora que se había puesto');
      await (await vis(dueno.getByRole('button', { name: 'Guardar' }))).click();
      ok((await espera(() => op(R, `ready_at is not null`), 't')) === 't', 'panel: «Listo aprox.» guardado (operations.ready_at)');
      ok(cuando(R) === 'mañana 17:30', 'y con el día y la hora que puso, aunque el panel se refrescó en medio');
      ok((await espera(() => aviso('cita_eta', R), '1')) === '1', 'el cliente recibió el aviso «Listo aprox.» (una vez)');

      // ── Cliente: la cita con la hora de cada paso, «Listo aprox.», sin nada interno ──
      const T = crear('work', -30);
      ev(T, 'received', '{"es":"Recibió el carro · NOTA-INTERNA-X","en":"x"}', 90); ev(T, 'estimate_sent', null, 70); ev(T, 'lines_approved', '{"es":"Aprobó 2","en":"x"}', 40); ev(T, 'started', null, 35);
      ev(T, 'hold_failed', '{"es":"La retención no se pudo renovar: el banco no dejó","en":"x"}', 20);
      sql(`update operations set ready_at = now() + interval '3 hours' where number = '${T}'`);
      await cl.goto(B + `/cita/${T}`); await cl.waitForLoadState('networkidle');
      const c1 = await cuerpo(cl);
      ok(/Listo aprox\./i.test(c1), 'cliente: se ve «Listo aprox.» (lo puso el taller)');
      ok((c1.match(/\d{1,2}:\d{2} (AM|PM)/g) || []).length >= 4, 'cliente: cada paso trae su hora (' + (c1.match(/\d{1,2}:\d{2} (AM|PM)/g) || []).length + ' horas)');
      const html = await cl.content();
      ok(!/NOTA-INTERNA-X|no se pudo renovar|el banco no dejó/.test(html), 'cliente: ni la nota ni el detalle interno llegan al navegador');
      await tramos(cl, 'cita-en-el-taller', v, 3);
      // Se refresca sola mientras está en el taller (15 s): el taller lo pasa a listo y la pantalla lo muestra sin recargar.
      sql(`update operations set status_detail = 'ready' where number = '${T}'`);
      let vioListo = false; for (let i = 0; i < 40 && !vioListo; i++) { await new Promise((r) => setTimeout(r, 1000)); vioListo = /Listo para recoger/.test(await cuerpo(cl)) && !/Listo aprox\./.test(await cuerpo(cl)); }
      ok(vioListo, 'cliente: la pantalla se refresca sola (pasó a «Listo para recoger» y ya no dice «Listo aprox.»)');
      await tramos(cl, 'cita-lista', v, 2);

      // ── Mis citas y Resumen ──
      const E = crear('est', -1440), W = crear('work'), L = crear('ready', -2880);
      await cl.goto(B + '/cuenta/citas'); await cl.waitForLoadState('networkidle');
      const c2 = await cuerpo(cl);
      ok(/EN EL TALLER/.test(c2) && /ESPERA TU OK/.test(c2) && /LISTO PARA RECOGER/.test(c2), 'Mis citas: EN EL TALLER, ESPERA TU OK y LISTO PARA RECOGER (aunque la cita sea de hace 1 y 2 días)');
      await tramos(cl, 'mis-citas', v, 2, 'LISTO PARA RECOGER');
      await cl.goto(B + '/cuenta'); await cl.waitForLoadState('networkidle');
      const c3 = await cuerpo(cl);
      ok(/Tu carro en el taller/i.test(c3), 'Resumen: la tarjeta «Tu carro en el taller»');
      await tramos(cl, 'resumen', v, 1, 'Tu carro en el taller');
      sql(`update operations set status = 'done', status_detail = 'done', done_at = now() where number in ('${E}', '${W}', '${L}', '${T}', '${R}')`);
      await cl.goto(B + '/cuenta'); await cl.waitForLoadState('networkidle');
      ok(!/Tu carro en el taller/i.test(await cuerpo(cl)), 'al entregarlos, la tarjeta se va');
      // Entrega: el aviso sale una vez.
      const D = crear('ready'); sql(`update operations set status_detail = 'ready' where number = '${D}'`);
      await abrirPanel(dueno, D); await (await vis(dueno.getByRole('button', { name: /Lo entregué/ }))).click();
      ok((await espera(() => op(D, 'status'), 'done')) === 'done' && (await espera(() => aviso('cita_entregada', D), '1')) === '1', 'entregado: llega «Tu carro está entregado», una vez');
      await new Promise((r) => setTimeout(r, 1500)); ok(aviso('cita_entregada', D) === '1', 'y no se repite');
    }
    ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally { limpiar(); await b.close(); }
  console.log('OK taller-progreso-ui');
})().catch((e) => { console.error(e); limpiar(); process.exit(1); });
