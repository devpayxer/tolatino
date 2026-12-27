const ENT = require('../lib/entorno.cjs');
// Auto C1 · Los pasos y avisos de la cita de Auto a domicilio (el taller va a donde está el carro), contra la de taller y la de Hogar:
//   a domicilio: en camino (aviso cita_camino_auto) → llegué → empezar → listo (cita_listo_dom) → entregado; «recibido» se rechaza;
//   de taller:   «recibido» sí, «en camino» no (la pantalla ni lo ofrece y el servidor lo rechaza si la pantalla quedó vieja);
//   Hogar:       sigue con sus pasos y sus avisos de siempre (cita_camino).
// Prepara las citas por SQL (copia de una cita de prueba del mismo taller) y las deja canceladas al terminar.
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, BIZ = 'taller-hermanos-pena', DUENO = '5705550211', PASOS = process.env.PRUEBAS_CAPTURAS || OUT;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const op = (n, cols) => sql(`select ${cols} from operations where number = '${n}'`);
const aviso = (tpl, n) => sql(`select count(*) from notifications where tpl = '${tpl}' and ref_id = '${n}'`);
const textoAviso = (tpl, n) => sql(`select title || ' | ' || body from notifications where tpl = '${tpl}' and ref_id = '${n}' order by id desc limit 1`);
// El molde de las citas de la prueba: una cita de Auto del taller, de un cliente propio de la prueba, ya cancelada (no ocupa agenda). La prueba la crea
// (una base recién sembrada no trae ninguna): el servicio es «Cambio de aceite», de la semilla.
const ITEM = sql(`select id from items where business_id = '${BIZ}' and module = 'svc' and name->>'es' = 'Cambio de aceite' and removed_at is null order by id limit 1`);
const telPropio = () => { for (let i = 0; i < 300; i++) { const t = '570555' + String(require('crypto').randomInt(10000)).padStart(4, '0'); if (!require('../lib/telefonos-fijos.cjs').esFijo(t) && sql(`select count(*) from users where phone = '+1${t}'`) === '0') return t; } throw new Error('no hay un teléfono 555 libre'); };
const CLIENTE = sql(`insert into users (phone, first_name, last_name) values ('+1${telPropio()}', 'Prueba', 'Pasos') returning id`).split('\n')[0];
const MOLDE = 'C-8' + String(Math.floor(Math.random() * 90000) + 10000);
sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, cancelled_at, cancelled_by)
     select '${MOLDE}', 'appointment', b.city_id, b.id, '${CLIENTE}', (select m.id from business_members m where m.business_id = b.id and m.status = 'active' order by m.id limit 1), 'cancelled', now(), 60, 0,
            jsonb_build_object('rubro', 'auto', 'k', 'fijo', 'w', 'espera', 'sel', '{}'::jsonb, 'sms', false, 'svc', (select name from items where id = ${ITEM}), 'svcId', '${ITEM}', 'veh', jsonb_build_object('t', '2019 Honda Accord', 'size', 's', 'mi', null), 'adds', '[]'::jsonb, 'opts', '[]'::jsonb, 'luces', '[]'::jsonb, 'piezas', false),
            8900, 8900, 0, 'local', gen_random_uuid(), now(), 'system' from businesses b where b.id = '${BIZ}'`);
const creadas = [];
// Una cita confirmada de hoy, copia de MOLDE: tipo 'dom' (Auto a domicilio, con su lugar en las columnas), 'taller' (Auto) o 'hogar'.
const crear = (tipo) => {
  const n = 'C-9' + String(Math.floor(Math.random() * 90000) + 10000);
  const det = tipo === 'hogar' ? `jsonb_build_object('rubro','hogar','svcId','${ITEM}','svc',o.details->'svc','para','me','sms',true)`
    : tipo === 'dom' ? `(o.details || jsonb_build_object('svcId','${ITEM}','dom',true,'w','dom'))` : `(o.details || jsonb_build_object('svcId','${ITEM}'))`;
  const lugar = tipo === 'dom' ? `, 'address_text', 'Calle de prueba 12, Hazleton', 'address_ref', 'Portón azul', 'address_geom', 'SRID=4326;POINT(-75.97 40.95)'` : '';
  sql(`insert into operations overriding system value select (jsonb_populate_record(null::operations, to_jsonb(o) || jsonb_build_object('id', nextval(pg_get_serial_sequence('operations','id')), 'number', '${n}', 'client_key', gen_random_uuid(), 'status', 'confirmed', 'status_detail', null, 'scheduled_at', to_char(now() - interval '10 minutes', 'YYYY-MM-DD"T"HH24:MI:SSOF'), 'done_at', null, 'cancelled_at', null, 'cancelled_by', null, 'details', ${det}${lugar}))).* from operations o where o.number = '${MOLDE}'`);
  creadas.push(n); return n;
};
const limpiar = () => { for (const n of creadas) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), updated_at = now() where number = '${n}' and status in ('pending','confirmed')`); };
const vis = async (l) => { for (let i = 0; i < 40; i++) { const n = await l.count(); for (let j = 0; j < n; j++) if (await l.nth(j).isVisible()) return l.nth(j); await new Promise((r) => setTimeout(r, 250)); } return null; };
const paso = async (p, nombre) => { const b = await vis(p.getByRole('button', { name: nombre })); if (!b) throw new Error('no hay botón ' + nombre + ' · ' + (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300)); await b.click(); await p.waitForTimeout(1500); };
// Un paso que el servidor debe rechazar: se espera la respuesta de la acción (petición con cabecera next-action), no un tiempo fijo.
const pasoRechazado = async (p, nombre) => { const b = await vis(p.getByRole('button', { name: nombre })); if (!b) throw new Error('no hay botón ' + nombre); const r = p.waitForResponse((x) => x.request().method() === 'POST' && !!x.request().headers()['next-action']); await b.click(); await r; };
const hay = async (p, nombre) => !!(await (async () => { const l = p.getByRole('button', { name: nombre }); for (let j = 0; j < (await l.count()); j++) if (await l.nth(j).isVisible()) return true; return false; })());
const abrir = async (p, n) => { await p.goto(B + `/panel/${BIZ}/hoy?det=cita:${n}`); await p.waitForLoadState('networkidle'); await p.getByText(n).first().waitFor().catch(() => {}); };
const espera = async (f, v) => { for (let i = 0; i < 40; i++) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
(async () => {
  const b = await chromium.launch(); const err = [];
  try {
    for (const [nombre, ctx] of [['m', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }], ['d', { viewport: { width: 1440, height: 900 } }]].filter(([n]) => !process.env.SOLO_VISTA || process.env.SOLO_VISTA === n)) {
      console.log('— ' + (nombre === 'm' ? 'teléfono 390' : 'escritorio 1440'));
      const p = await (await b.newContext(ctx)).newPage();
      p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_|favicon/.test(x.text())) err.push('console ' + x.text()); });
      await entrar(p, DUENO);
      // ── Auto a domicilio ──
      const D = crear('dom');
      await abrir(p, D);
      ok(!(await hay(p, /Recibí el carro/)) && (await hay(p, /Voy en camino/)), 'a domicilio: ofrece «Voy en camino» y no «Recibí el carro»');
      await p.screenshot({ path: PASOS + `dom-confirmada-${nombre}.png` });
      await paso(p, /Voy en camino/); ok(await espera(() => op(D, 'status_detail'), 'road') === 'road', 'en camino → road');
      ok((await espera(() => aviso('cita_camino_auto', D), '1')) === '1' && aviso('cita_camino', D) === '0', 'llegó el aviso cita_camino_auto (y no el de Hogar)');
      const t = textoAviso('cita_camino_auto', D); console.log('    aviso:', t); ok(/camino/i.test(t) && /Hermanos/i.test(t), 'el texto ES dice que va en camino y nombra al taller');
      await p.waitForLoadState('networkidle'); await p.screenshot({ path: PASOS + `dom-en-camino-${nombre}.png` });
      await abrir(p, D); await paso(p, /Llegué/); ok(await espera(() => op(D, 'status_detail'), 'in') === 'in', 'llegué → in');
      await abrir(p, D); await paso(p, /Empezar/); ok(await espera(() => op(D, 'status_detail'), 'work') === 'work', 'empezar → work');
      await p.screenshot({ path: PASOS + `dom-trabajando-${nombre}.png` });
      await abrir(p, D); await paso(p, /Terminé/); ok(await espera(() => op(D, 'status_detail'), 'ready') === 'ready', 'listo → ready');
      ok((await espera(() => aviso('cita_listo_dom', D), '1')) === '1' && aviso('cita_listo_auto', D) === '0', 'llegó el aviso cita_listo_dom (no «pasa a recogerlo»)');
      const tl = textoAviso('cita_listo_dom', D); console.log('    aviso:', tl); ok(!/recoger|recógelo|pasa por/i.test(tl), 'el texto no manda a recoger el carro');
      await abrir(p, D); await paso(p, /Cerrar la visita/); ok(await espera(() => op(D, 'status'), 'done') === 'done', 'entregado → done');
      ok(/Terminó la visita/.test(sql(`select string_agg(note::text, ' ') from operation_events where operation_id = (select id from operations where number = '${D}')`)) && !/Entregó el carro/.test(sql(`select string_agg(note::text, ' ') from operation_events where operation_id = (select id from operations where number = '${D}')`)), 'el cierre dice que terminó la visita, no que entregó el carro');
      // El cliente ve su cita a domicilio (otra sesión).
      const cl = await (await b.newContext(ctx)).newPage(); cl.on('pageerror', (e) => err.push(e.message)); cl.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_|favicon/.test(x.text())) err.push('console ' + x.text()); });
      const dueno = sql(`select u.phone from users u where u.id = (select user_id from operations where number = '${D}')`).replace(/^\+1/, '');
      await entrar(cl, dueno);
      const D2 = crear('dom'); sql(`update operations set status_detail = 'road' where number = '${D2}'`);
      await cl.goto(B + `/cita/${D2}`); await cl.waitForLoadState('networkidle');
      const cuerpo = (await cl.locator('body').innerText()).replace(/\s+/g, ' ');
      ok(/En camino/i.test(cuerpo) && !/Cómo llegar/.test(cuerpo) && !/En el taller/.test(cuerpo), 'cliente: «En camino», sin «Cómo llegar» ni «En el taller»');
      await cl.screenshot({ path: PASOS + `cliente-dom-camino-${nombre}.png`, fullPage: true });
      sql(`update operations set status_detail = 'in' where number = '${D2}'`); await cl.reload(); await cl.waitForLoadState('networkidle');
      const c2 = (await cl.locator('body').innerText()).replace(/\s+/g, ' ');
      ok(/Donde está tu carro/i.test(c2) && !/En el taller/.test(c2), 'cliente: «Donde está tu carro» y no «En el taller»');
      await cl.screenshot({ path: PASOS + `cliente-dom-en-sitio-${nombre}.png`, fullPage: true });
      // ── «Recibido» en la de domicilio se rechaza (pantalla vieja de una cita de taller que pasó a domicilio) ──
      const T = crear('taller');
      await abrir(p, T);
      ok((await hay(p, /Recibí el carro/)) && !(await hay(p, /Voy en camino/)), 'de taller: ofrece «Recibí el carro» y no «Voy en camino»');
      await p.screenshot({ path: PASOS + `taller-confirmada-${nombre}.png` });
      sql(`update operations set details = details || '{"dom":true,"w":"dom"}'::jsonb where number = '${T}'`);
      const antesT = op(T, 'coalesce(status_detail, \'\')'); await pasoRechazado(p, /Recibí el carro/);
      ok(op(T, 'coalesce(status_detail, \'\')') === '' && antesT === '', 'recibido en una cita que pasó a domicilio: el servidor lo rechaza');
      sql(`update operations set details = details - 'dom' - 'w' where number = '${T}'`);
      await abrir(p, T); await paso(p, /Recibí el carro/); ok(await espera(() => op(T, 'status_detail'), 'in') === 'in', 'de taller: «recibido» pasa a in');
      ok((await espera(() => aviso('cita_recibido', T), '1')) === '1', 'y avisa cita_recibido');
      // ── «En camino» en la de taller se rechaza (pantalla vieja de una cita a domicilio que pasó a taller) ──
      const T2 = crear('dom'); await abrir(p, T2);
      sql(`update operations set details = details - 'dom' - 'w' where number = '${T2}'`);
      const antesT2 = op(T2, 'coalesce(status_detail, \'\')'); await pasoRechazado(p, /Voy en camino/);
      ok(antesT2 === '' && op(T2, 'coalesce(status_detail, \'\')') === '' && aviso('cita_camino_auto', T2) === '0' && aviso('cita_camino', T2) === '0', 'en camino en una cita de taller: el servidor lo rechaza, sin aviso');
      // ── No había nadie (a domicilio) ──
      const N = crear('dom'); await abrir(p, N); ok(!(await hay(p, /No había nadie/)), 'a domicilio: «No había nadie» no se ofrece antes de «Llegué»'); await paso(p, /Llegué/); ok(await espera(() => op(N, 'status_detail'), 'in') === 'in', 'a domicilio: llegué → in');
      ok((await espera(() => aviso('cita_llego', N), '1')) === '1', 'y avisa cita_llego');
      sql(`update operations set scheduled_at = now() - interval '20 minutes' where number = '${N}'; set session_replication_role = replica; update operation_events set at = at - interval '15 minutes' where kind = 'arrived' and operation_id = (select id from operations where number = '${N}')`); await abrir(p, N); await paso(p, /^No había nadie$/); ok(op(N, 'status_detail') === 'in', 'pregunta antes de marcarlo'); await paso(p, /^Sí, no había nadie$/); // AUT-90
      ok(await espera(() => op(N, 'status_detail'), 'noshow') === 'noshow', 'a domicilio: «No había nadie» → noshow');
      ok((await espera(() => aviso('cita_nadie_auto', N), '1')) === '1' && aviso('cita_nadie', N) === '0', 'llegó el aviso cita_nadie_auto');
      // ── Hogar sigue igual ──
      const H = crear('hogar'); await abrir(p, H);
      ok((await hay(p, /Voy en camino/)) && !(await hay(p, /Recibí el carro/)), 'Hogar: «Voy en camino» y no «Recibí el carro»');
      await paso(p, /Voy en camino/); ok(await espera(() => op(H, 'status_detail'), 'road') === 'road', 'Hogar: en camino → road');
      ok((await espera(() => aviso('cita_camino', H), '1')) === '1' && aviso('cita_camino_auto', H) === '0', 'Hogar: avisa cita_camino, no el de Auto');
      await abrir(p, H); await paso(p, /Llegué/); ok(await espera(() => op(H, 'status_detail'), 'in') === 'in', 'Hogar: llegué → in');
      await p.screenshot({ path: PASOS + `hogar-${nombre}.png` });
      limpiar();
    }
    ok(err.length === 0, 'sin errores de consola ni de página' + (err.length ? ': ' + err.slice(0, 3).join(' | ') : ''));
  } finally { limpiar(); await b.close(); }
})().catch((e) => { limpiar(); console.error('✗', e.message); process.exit(1); });
