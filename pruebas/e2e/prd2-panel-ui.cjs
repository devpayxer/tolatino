// P-2 (DB; plan docs/diseno/plan/productos-p2.md) · Los encargos con fecha en el panel del negocio y en el Super Admin, en el navegador, teléfono y computadora:
// configurar un producto y los ajustes; los pendientes aparte; aceptar (cobra todo) y cancelar (devuelve todo) desde el detalle; la agenda con texto y foto;
// sin permiso no se entra; el equipo (vista de solo lectura, Transacciones y Analítica) nunca ve lo personalizado. El pedido del cliente se crea con el motor
// real (lib/pedir), que es lo que hace su pantalla. Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/prd2-panel-ui.cjs (servidor arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { detalleOPagina } = require('../lib/detalle.cjs');
const { ponerEnAlmacen } = require('../lib/almacen-poner.cjs');
const { entrarComo, telLibre, medios, sql } = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.OUT, B = ENT.B, RUN = crypto.randomBytes(4).toString('hex'), M = `prd2ui-${RUN}`, SECRETO = `Feliz dia Zoraida ${RUN}`;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const verV = async (l) => { for (let i = 0; i < 80; i++) { const x = await vis(l); if (x) return x; await dormir(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).slice(0, 1200)); };
const clic = async (l) => (await verV(l)).click();
const espera = async (f, v) => { let x; for (let i = 0; i < 40; i++) { x = f(); if (x === v) return x; await dormir(250); } return x; };
const sinDesborde = async (p, que) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${que}: nada se sale a lo ancho`);
const foto = async (p, n) => { await dormir(600); await p.screenshot({ path: OUT + `p2p-${n}.png`, fullPage: true }); await sinDesborde(p, n); };
const texto = (p) => p.locator('body').innerText();

const D = cargarApp('apps/web/lib/db.ts');
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null } };
const PEDIR = cargarApp('apps/web/lib/pedir.ts', S), CICLO = cargarApp('apps/web/lib/encargos-ciclo.ts', S), MARG = cargarApp('apps/web/lib/margenes.ts', S), MC = cargarApp('apps/web/lib/margenes-calculo.ts', S);

const usuario = (tel, nombre) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${tel}', now(), '${nombre}', 'Prd2', 'hzl', 'es', true) returning id`).split('\n')[0];
function sembrar() {
  const T = { CLI: telLibre(), DUE: telLibre(), ORD: telLibre(), MSG: telLibre(), ADM: telLibre() };
  const cli = usuario(T.CLI, 'Zoraida'), due = usuario(T.DUE, 'Dora'), ord = usuario(T.ORD, 'Omar'), msg = usuario(T.MSG, 'Mila'), adm = usuario(T.ADM, 'Adela');
  sql(`insert into staff_members (user_id, role, status) values ('${adm}', 'admin', 'active'); insert into staff_mfa_pruebas (phone, note) values ('+1${T.ADM}', 'prd2-panel-ui · Admin propio') on conflict do nothing`);
  sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id) values ('${M}', 'hzl', 'NEG-FOOD', 'Pasteles ${RUN}', 'active', '{menu,pedidos}', '${due}')`);
  for (const [u, k, n, a] of [[due, 'owner', 'Dora', '{all}'], [ord, 'staff', 'Omar', '{ord}'], [msg, 'staff', 'Mila', '{msg}']])
    sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${M}', '${u}', '${k}', '${n}', '${a}', 'active')`);
  sql(`insert into business_stats_cache (business_id, plan) values ('${M}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${M}', 'acct_sim_${M}', 'enabled', true, true, true)`);
  sql(`insert into delivery_settings (business_id, pickup, pay_card) values ('${M}', true, true) on conflict (business_id) do update set pickup = true, pay_card = true`);
  for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${M}', '', ${d}, true, '[["09:00","18:00"]]'::jsonb) on conflict do nothing`);
  const sec = sql(`insert into item_sections (business_id, module, name) values ('${M}', 'menu', '{"es":"Todo","en":"All"}') returning id`).split('\n')[0];
  const item = (es, en, c) => sql(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, status, sell) values ('${M}', 'menu', ${sec}, '{"es":"${es}","en":"${en}"}', ${c}, 0, '{pick}', 'live', true) returning id`).split('\n')[0];
  const PASTEL = item('Pastel de tres leches', 'Tres leches cake', 3500), CAFE = item('Cafe de olla', 'Pot coffee', 300);
  return { ...T, cli, PASTEL, CAFE };
}

/* El encargo del cliente, con el motor real (lo que manda su pantalla al pagar). */
async function encargar(X, campos, dia) {
  const fe = await PEDIR.fechasEncargo(M, [{ item: X.PASTEL, q: 1 }]);
  if (!fe.ok) throw new Error('sin fechas: ' + fe.msg.es);
  const f = fe.dias[dia], RC = await MARG.reglaCargos(D.db(), 'hzl'), k = MC.cargosDe(RC, 3500, true);
  const r = await PEDIR.crearPedido(X.cli, { negocio: M, lineas: [{ item: X.PASTEL, opts: {}, q: 1, campos }], cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' },
    regla: RC.regla, visto: { envio: 0, propina: 0, total: 3500 + k.servicio + k.pequeno }, encargo: { fecha: f.fecha, hora: f.horas[0] } }, 'pruebas');
  if (!r.ok) throw new Error('no entró: ' + r.msg.es);
  await CICLO.avisarEncargoNuevo(r.numero);
  return r.numero;
}
const est = (n) => sql(`select o.status || '/' || coalesce(o.stage, '') || '/' || coalesce((select p.status from payments p where p.operation_id = o.id order by p.id desc limit 1), '') from operations o where o.number = '${n}'`);

(async () => {
  const X = sembrar();
  const b = await chromium.launch(); const err = [];
  const mk = async (o, nombre) => { const cx = await b.newContext({ ...o, deviceScaleFactor: 2 }); await medios(cx); const p = await cx.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', (e) => err.push(`${nombre}: ${e.message}`));
    p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|403|pexels|ERR_|EventSource/.test(x.text())) err.push(`${nombre} console ${x.text()}`); }); return p; };
  const TEL = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, DESK = { viewport: { width: 1360, height: 900 } };
  try {
    const h = await mk(DESK, 'panel'), t = await mk(TEL, 'panel-telefono'), o = await mk(TEL, 'solo-pedidos'), m = await mk(TEL, 'solo-mensajes'), a = await mk(DESK, 'admin'), at = await mk(TEL, 'admin-telefono');
    await entrarComo(h, X.DUE); await entrarComo(t, X.DUE); await entrarComo(o, X.ORD); await entrarComo(m, X.MSG); await entrarComo(a, X.ADM); await entrarComo(at, X.ADM);
    const det = h.locator('aside[data-screen-label="Panel v2 · detalle"]');

    console.log('A · el producto y los ajustes');
    await h.goto(B + `/panel/${M}/vendes`); await clic(h.getByText('Encargos', { exact: true }));
    await verV(h.getByText('PRODUCTOS POR ENCARGO')); await clic(h.getByRole('button', { name: /Pastel de tres leches/ }));
    await clic(det.getByRole('switch', { name: 'Se vende por encargo' }));
    await clic(det.getByRole('button', { name: 'Pedir un dato' }));
    await (await verV(det.getByRole('textbox', { name: 'CÓMO SE LLAMA · ESPAÑOL' }))).fill('Mensaje en el pastel');
    await det.getByRole('textbox', { name: 'CÓMO SE LLAMA · INGLÉS (OPCIONAL)' }).fill('Message on the cake');
    await clic(det.getByRole('switch', { name: 'Obligatorio' }));
    await clic(det.getByRole('button', { name: 'Pedir un dato' }));
    await clic(det.getByText('Foto', { exact: true }).nth(1));
    await det.getByRole('textbox', { name: 'CÓMO SE LLAMA · ESPAÑOL' }).nth(1).fill('Foto de referencia');
    await foto(h, 'producto-d');
    await clic(det.getByRole('button', { name: 'Guardar', exact: true }));
    const regla = () => sql(`select coalesce((select enabled::text || '/' || lead_days || '/' || jsonb_array_length(campos) || '/' || (campos->0->>'req') || '/' || (campos->1->>'tipo') from item_encargo where item_id = ${X.PASTEL}), '')`);
    ok(await espera(regla, 'true/2/2/true/foto') === 'true/2/2/true/foto', `el producto quedó por encargo con 2 datos (${regla()})`);
    await t.goto(B + `/panel/${M}/vendes/encargos?det=enc:${X.PASTEL}`); await verV(t.getByText('Días de anticipación')); await foto(t, 'producto-m');

    await h.goto(B + `/panel/${M}/vendes/encargos`); await clic(h.getByRole('switch', { name: 'Tope de encargos por día' }));
    await verV(h.getByText('Encargos por día')); await clic(h.getByRole('button', { name: 'Guardar', exact: true }));
    const aj = () => sql(`select coalesce((select cap_dia || '/' || dias_max || '/' || efectivo from encargo_settings where business_id = '${M}'), '')`);
    ok(await espera(aj, '10/30/false') === '10/30/false', `los ajustes: tope 10 por día, 30 días, sin efectivo (${aj()})`);
    await foto(h, 'ajustes-d');
    await t.goto(B + `/panel/${M}/vendes/encargos`); await verV(t.getByText('Encargos por día')); await foto(t, 'ajustes-m');

    console.log('B · llegan dos encargos: se cuentan aparte');
    const campos = JSON.parse(sql(`select campos from item_encargo where item_id = ${X.PASTEL}`)), [K1, K2] = campos.map((c) => c.k);
    const F = crypto.randomUUID();
    sql(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values ('${F}', 'user', '${X.cli}', '/api/medios/privada/${F}', '${X.cli}', 'visible', true)`);
    const lienzo = await (await b.newContext({ viewport: { width: 390, height: 390 } })).newPage(); // una hoja en blanco, aparte, para dibujar la foto
    await lienzo.setContent('<body style="margin:0;height:390px;background:#f3c9a2;display:grid;place-items:center;font:700 44px sans-serif">pastel rosa</body>');
    await ponerEnAlmacen(sql, F, await lienzo.screenshot({ type: 'jpeg' })); await lienzo.close();
    const N1 = await encargar(X, { [K1]: SECRETO, [K2]: F }, 1), N2 = await encargar(X, { [K1]: 'Para mi abuela' }, 3);
    await t.goto(B + `/panel/${M}/hoy`); await verV(t.getByText('2 esperan tu respuesta'));
    ok(!(await vis(t.getByText('Nada pendiente'))), 'con encargos por contestar, Hoy no dice «Nada pendiente»');
    await foto(t, 'hoy-m');
    await clic(t.getByRole('button', { name: /2 esperan tu respuesta/ })); await t.waitForURL(/\/encargos$/);
    await verV(t.getByText('ESPERAN TU RESPUESTA · 2')); await verV(t.getByText(new RegExp(SECRETO)));
    ok(!!(await vis(t.getByText('Foto de referencia', { exact: true }))), 'la agenda trae el texto y la foto en su línea');
    await foto(t, 'agenda-pendientes-m');

    console.log('C · aceptar y cancelar, desde el detalle');
    await h.goto(B + `/panel/${M}/encargos?det=ped:${N1}`);
    await verV(det.getByText(/Al aceptar se cobran \$[\d.]+ completos a su tarjeta/));
    ok(!(await vis(det.getByText(/En cocina/))) && !!(await vis(det.getByText(new RegExp(SECRETO)))), 'el detalle dice que se cobra todo y trae lo pedido; nunca «En cocina»');
    await foto(h, 'detalle-pendiente-d');
    await clic(det.getByRole('button', { name: /^Aceptar y cobrar \$/ }));
    ok(await espera(() => est(N1), 'confirmed/accepted/captured') === 'confirmed/accepted/captured', `aceptado y cobrado (${est(N1)})`);
    await verV(det.getByText(/«Listo para recoger» aparece cuando empiece la preparación/));
    ok(!(await vis(det.getByRole('button', { name: 'Listo para recoger' }))) && !(await vis(det.getByRole('button', { name: 'Entregado' }))) && !(await vis(det.getByText(/En cocina/))), 'para otro día: sin «Listo» ni «Entregado», y no dice «En cocina»');
    await t.goto(B + `/panel/${M}/hoy?det=ped:${N2}`); await clic(detalleOPagina(t).getByRole('button', { name: /^Aceptar y cobrar \$/ }));
    ok(await espera(() => est(N2), 'confirmed/accepted/captured') === 'confirmed/accepted/captured', 'en el teléfono también se acepta');
    await verV(t.getByRole('button', { name: 'Cancelar encargo' })); await foto(t, 'detalle-m');
    await clic(detalleOPagina(t).getByRole('button', { name: 'Cancelar encargo' })); await clic(detalleOPagina(t).getByText('Se acabó un producto'));
    await verV(t.getByText(/Le devolvemos todo al cliente/)); await clic(detalleOPagina(t).getByRole('button', { name: 'Sí, cancelar y devolver' }));
    ok(await espera(() => est(N2).split('/')[0], 'cancelled') === 'cancelled', 'cancelado');
    ok(sql(`select (p.refunded_cents = p.amount_cents)::text from payments p join operations o on o.id = p.operation_id where o.number = '${N2}'`) === 'true', 'y se le devolvió todo');

    console.log('D · la agenda por fecha');
    await h.goto(B + `/panel/${M}/encargos`); await verV(h.getByText(new RegExp(SECRETO)));
    ok(!(await vis(h.getByText(/ESPERAN TU RESPUESTA/))) && !(await vis(h.getByText('Para mi abuela'))) && !!(await vis(h.getByText(/1 DE 10/))), 'por día, con su tope; el cancelado ya no está');
    await foto(h, 'agenda-d'); await t.goto(B + `/panel/${M}/encargos`); await verV(t.getByText(new RegExp(SECRETO))); await foto(t, 'agenda-m');
    await h.goto(B + `/panel/${M}/encargos?det=ped:${N1}`); await verV(det.getByRole('button', { name: 'Cancelar encargo' })); await foto(h, 'detalle-d');

    console.log('E · quién no entra');
    await o.goto(B + `/panel/${M}/encargos`); await verV(o.getByText(new RegExp(SECRETO)));
    ok(!(await vis(o.getByText('Productos y ajustes'))), 'con «Pedidos»: la agenda, sin la configuración');
    await o.goto(B + `/panel/${M}/vendes/encargos?det=enc:${X.PASTEL}`); await dormir(1500);
    ok(!(await vis(o.getByText('PRODUCTOS POR ENCARGO'))) && !(await vis(o.getByText('Se vende por encargo'))), 'con «Pedidos» no se abre la configuración');
    await m.goto(B + `/panel/${M}/encargos`); await dormir(1500);
    ok(!(await texto(m)).includes(SECRETO) && !(await vis(m.getByText('Agenda de encargos'))), 'con solo «Mensajes», no hay agenda');

    console.log('F · el equipo nunca ve lo personalizado');
    for (const [p, s] of [[a, 'd'], [at, 'm']]) {
      await p.goto(B + `/panel/${M}/encargos?equipo=1`); await verV(p.getByText('Agenda de encargos')); await verV(p.getByText(/solo los ve el negocio/));
      ok(!(await p.content()).includes(SECRETO) && !(await p.content()).includes(F), `vista del dueño (${s}): ni el texto ni la foto`);
      await p.goto(B + `/panel/${M}/encargos?equipo=1&det=ped:${N1}`); await verV(p.getByText(/Se entrega el/));
      ok(!(await p.content()).includes(SECRETO) && !(await p.content()).includes(F), `su detalle (${s}), tampoco`);
      await p.goto(B + `/admin/transacciones?tab=enc&q=${RUN}`); await verV(p.getByText('COBRADO POR ENTREGAR'));
      await verV(p.getByText(new RegExp(`Encargo.*${N1}`)));
      ok(!!(await vis(p.getByText(/para el /))) && !(await p.content()).includes(SECRETO), `Transacciones (${s}): el encargo con su fecha, sin lo personalizado`);
      await foto(p, `transacciones-${s}`);
    }
    sql(`update businesses set status = 'suspended' where id = '${M}'`);
    await a.goto(B + `/admin/transacciones?tab=enc`); await verV(a.getByText(/de un negocio que ya no está activo/)); await verV(a.getByText(new RegExp(`Pasteles ${RUN} · #${N1}`)));
    ok(true, 'los encargos vivos de un negocio suspendido salen aparte'); await foto(a, 'transacciones-suspendido-d');
    await a.goto(B + `/admin/analitica?tab=dinero`); await verV(a.getByText(/ENCARGOS CON FECHA/)); ok(!!(await vis(a.getByText('ENCARGOS ENVIADOS'))), 'Analítica los separa'); await foto(a, 'analitica-d');
    await a.goto(B + '/admin/sistema/configuracion'); await verV(a.getByText(/Encargos · anticipación mínima/));
    ok(!!(await vis(a.getByText(/Encargos · horas para contestar/))) && !!(await vis(a.getByText(/Encargos · hasta cuántos días adelante/))), 'Configuración enseña los valores de encargos con su texto');
    await a.goto(B + '/admin/sistema/flags'); await verV(a.getByText(/productos\.encargos|Encargos con fecha/)); ok(true, 'el interruptor productos.encargos está en Sistema, por ciudad'); await foto(a, 'interruptor-d');
    ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
    console.log('OK prd2-panel-ui');
  } finally {
    // Nada se borra: lo vivo queda cancelado y el negocio de la prueba, fuera de la vista.
    sql(`update operations set status = 'cancelled', cancelled_at = now() where business_id = '${M}' and status in ('pending', 'confirmed')`);
    sql(`update businesses set status = 'suspended' where id = '${M}'`);
    await b.close(); await D.db().end().catch(() => {});
  }
})().catch((e) => { console.error(e); process.exit(1); });
