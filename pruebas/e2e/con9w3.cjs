// 9 dic (9w-con, parte 3) · EL SEGUIMIENTO DEL CLIENTE con «Llamar» y «Chat» con su repartidor (pantallas 46-47 de 9w), de punta a punta (Chromium, 390 × 844; ANCHO=1440 escritorio;
// el final en inglés a 390) contra el servidor servido y SU base. Prepara con prepararGuardado (la base se deja como estaba): un pedido a domicilio ya aceptado, con su repartidor.
// «reparto.chat_cliente» APAGADO: no hay «Chat», el servidor y la base se niegan. ENCENDIDO: frase rápida, texto de hasta 160 letras, sin teléfonos, tope del servidor, solo el
// cliente de ese pedido, el repartidor lo lee, y con la entrega terminada ya no se escribe. Uso: PRUEBAS_URL=… PRUEBAS_SALIDA=… PRUEBAS_DB_CONT=… node pruebas/e2e/con9w3.cjs  (CAPCON=capturas)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const OUT = process.env.CAPCON || path.join(ENT.S, 'cap', 'con9w3'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B, W = Number(process.env.ANCHO || 390), t0 = Date.now();
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { n++; if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const visible = async (p, t, k = 40) => { for (let i = 0; i < k; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
const shot = async (p, nombre) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `${nombre}-${W}.png`) }); };
const boton = (p, t) => p.getByRole('button', { name: t, exact: true }).locator('visible=true').first();
let nPed = 0;
const pedidoCon = async (X, { cliente, driver }) => {
  const num = (await X.v1(`select nextval('operations_order_seq')::text as n`)).n;
  const id = (await X.v1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, confirmed_at, client_key, is_test, details, driver_id, ready_at)
    values ($1, 'order', 'hzl', $2, $3::uuid, 'confirmed', 'accepted', 'delivery', 'app', 1000, 0, 1000, now(), now(), gen_random_uuid(), true, '{"to":{"street":"120 N Wyoming St","apt":"2B","zip":"18201"}}'::jsonb, $4::bigint, now()) returning id::text`, [num, X.NEG, cliente, driver])).id;
  return { id, numero: num };
};
(async () => {
  let X = null, br = null; const err = [];
  try {
    X = await prepararGuardado();
    const { v1, suelta, publicar, pide, otroUsuario, uIndep, indep } = X;
    const FR = cargar('apps/web/lib/chat-cliente-frases.ts', {}), RC = cargar('apps/web/lib/reparto-comun.ts', {});
    const CH = cargar('apps/web/lib/chat-cliente.ts', { './db': X.B, './config': { valor: async () => 6 }, './chat-cliente-frases': FR, './reparto-comun': RC });
    const ped = await pedidoCon(X, { cliente: pide, driver: indep });
    const tel10 = async (u) => (await v1(`select phone from users where id = $1::uuid`, [u])).phone;
    const telPide = await tel10(pide), telInes = await tel10(uIndep);
    const cuenta = async (k) => Number((await v1(`select count(*)::int as n from delivery_messages where operation_id = $1::bigint and sender = 'client'${k ? ` and kind = '${k}'` : ''}`, [ped.id])).n);
    console.log('\nA. Apagado: no existe, ni en el servidor ni en la base');
    await suelta(`update feature_flags set enabled = false where key = 'reparto.chat_cliente'`);
    const r0 = await CH.escribirAlRepartidor(pide, ped.numero, 'c_salgo', ''); ok(r0.ok === false && /todavía no está disponible/.test(r0.msg.es), 'apagado: el servidor se niega («todavía no está disponible»)');
    ok(await CH.hiloDelCliente(pide, ped.numero) === null, 'apagado: no hay hilo');
    const dir = await X.falla(`insert into delivery_messages (operation_id, city_id, driver_id, kind, body, sender) values ($1::bigint, 'hzl', $2::bigint, 'texto', 'hola', 'client')`, [ped.id, indep]);
    ok(/chat del cliente está apagado/.test(dir ?? ''), 'apagado: la base se niega aunque alguien la llame a mano');
    await publicar();
    const dev = W >= 1000 ? { viewport: { width: W, height: 900 }, deviceScaleFactor: 1, locale: 'es-US' } : { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-US' };
    br = await chromium.launch();
    const c = await br.newContext(dev); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
    await entrar(p, telPide);
    await p.goto(B + `/pedido/${ped.numero}`); await esp(1500);
    ok(!(await boton(p, 'Chat').isVisible().catch(() => false)), 'apagado: la pantalla del pedido no trae «Chat»');
    console.log('\nB. Encendido: frases, texto, tope');
    sql(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.chat_cliente'`);
    await p.reload(); ok(await boton(p, 'Chat').waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false), 'encendido: sale «Chat»');
    await shot(p, 'seguimiento-cerrado');
    await boton(p, 'Chat').click(); ok(await visible(p, 'Aún no hay mensajes'), 'el chat abierto, sin mensajes');
    await shot(p, 'seguimiento-chat-vacio');
    await p.getByText('Ya salgo.').first().click(); ok(await visible(p, 'Ya salgo.', 40) && (await p.locator('[data-contacto-repartidor]:visible').first().innerText()).includes('Ya salgo.'), 'la frase rápida se envía y sale en el hilo');
    await esp(500); ok(await cuenta('c_salgo') === 1, 'en la base: 1 mensaje del cliente con la llave c_salgo');
    const campo = p.getByPlaceholder('Escribe aquí');
    await campo.fill('x'.repeat(200)); ok((await campo.inputValue()).length === 160, 'el campo corta en 160 letras');
    await campo.fill('Estoy en la puerta de atrás, junto al garaje'); await boton(p, 'Enviar').click(); ok(await visible(p, 'Estoy en la puerta de atrás'), 'el texto se envía y sale en el hilo');
    await shot(p, 'seguimiento-chat');
    await esp(500); ok(await cuenta('texto') === 1, 'en la base: 1 texto del cliente');
    await campo.fill('Llámame al 5705551234'); await boton(p, 'Enviar').click(); ok(await visible(p, 'sin números de teléfono'), 'con un teléfono, el servidor lo rechaza y lo dice');
    ok(await cuenta('texto') === 1, 'en la base no quedó el del teléfono');
    const larga = await CH.escribirAlRepartidor(pide, ped.numero, 'texto', 'a'.repeat(300)); ok(larga.ok === true, 'el servidor recorta un texto largo (no lo rechaza)');
    ok(Number((await v1(`select max(char_length(body))::int as n from delivery_messages where operation_id = $1::bigint and sender = 'client'`, [ped.id])).n) <= 160, 'en la base ningún texto pasa de 160');
    const ajeno = await CH.escribirAlRepartidor(otroUsuario, ped.numero, 'c_salgo', ''); ok(ajeno.ok === false, 'otra persona no puede escribir en mi pedido');
    ok(await CH.hiloDelCliente(otroUsuario, ped.numero) === null, 'otra persona no ve el hilo');
    for (let i = 0; i < 6; i++) await CH.escribirAlRepartidor(pide, ped.numero, 'c_llama', '');
    const tope = await CH.escribirAlRepartidor(pide, ped.numero, 'c_puerta', ''); ok(tope.ok === false && /varias veces/.test(tope.msg.es), 'el tope por pedido lo pone el servidor');
    ok(await cuenta() === 6, 'la base se queda en 6 del cliente');
    console.log('\nC. El repartidor lo lee; la entrega terminada ya no admite');
    const cr = await br.newContext(dev); const q = await cr.newPage(); q.on('pageerror', (e) => err.push(e.message));
    await entrar(q, telInes); await q.goto(B + `/repartidor?p=${ped.numero}`); ok(await visible(q, /EL CLIENTE TE ESCRIBIÓ/i, 60) && await visible(q, 'Ya salgo.'), 'el repartidor ve «El cliente te escribió» con la frase');
    await shot(q, 'repartidor-lee');
    // CI 48336587404 · Si otra prueba dejó al negocio pidiendo prueba de entrega (delivery_settings.proof), la base no deja cerrar sin ella: la
    // entrega se cierra como de verdad, con su código de entrega (una sola vez; nada se borra).
    await suelta(`insert into delivery_proofs (operation_id, city_id, kind) select $1::bigint, 'hzl', 'codigo' where not exists (select 1 from delivery_proofs where operation_id = $1::bigint)`, [ped.id]);
    await suelta(`update operations set status = 'done', done_at = now() where id = $1::bigint`, [ped.id]); await publicar();
    const fin = await CH.escribirAlRepartidor(pide, ped.numero, 'c_salgo', ''); ok(fin.ok === false, 'entregado: el servidor ya no deja escribir');
    const dir2 = await X.falla(`insert into delivery_messages (operation_id, city_id, driver_id, kind, sender) values ($1::bigint, 'hzl', $2::bigint, 'c_salgo', 'client')`, [ped.id, indep]);
    ok(/entrega activa/.test(dir2 ?? ''), 'entregado: la base tampoco');
    await p.goto(B + `/pedido/${ped.numero}`); await esp(1500); ok(!(await boton(p, 'Chat').isVisible().catch(() => false)), 'entregado: la pantalla ya no trae «Chat»');
    if (W < 1000) {
      await suelta(`update operations set status = 'confirmed', done_at = null where id = $1::bigint`, [ped.id]); await publicar();
      const ce = await br.newContext({ ...dev, locale: 'en-US' }); await ce.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); const e = await ce.newPage(); await entrar(e, telPide);
      await e.goto(B + `/pedido/${ped.numero}`); ok(await boton(e, 'Chat').waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false), 'en inglés: sale «Chat»'); await boton(e, 'Chat').click(); ok(await visible(e, 'Coming out now.') && await visible(e, 'YOUR MESSAGE'), 'en inglés: frases y campo'); await shot(e, 'seguimiento-chat-en');
    }
    ok(!err.length, 'sin errores de página' + (err.length ? ': ' + err[0] : ''));
    console.log(`\n${n} comprobaciones · ${Math.round((Date.now() - t0) / 1000)} s`);
  } finally { await br?.close().catch(() => {}); if (X) await X.cerrar(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
