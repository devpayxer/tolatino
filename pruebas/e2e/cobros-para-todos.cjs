// 23 dic (IV · POR-7 y POR-6) · Cobros con tarjeta para toda categoría que cobra. Una barbería y una guardería RECIÉN publicadas por la pantalla real, sin nada de la semilla:
//   alta («Lo que sigue» pide la cuenta) → el dueño pone su depósito y el panel dice «esperando» → el cliente no lo ve ni se le cobra → conecta la cuenta (Cobros abre, no
//   «Tu plan») → el depósito rige solo → una reserva pagada con tarjeta → el pago va a SU cuenta, con su comisión, y sale en Cobros con su nombre.
//   Además: la semilla tiene un negocio sin cuenta por familia (para que esto no se vuelva a esconder) y una tienda enciende su tarjeta en Cobros.
// Uso: node pruebas/e2e/cobros-para-todos.cjs [barberia|guarderia|tienda|semilla]. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const N = require('../lib/negocio-nuevo.cjs'), { hastaD1 } = require('../lib/alta-hasta-d1.cjs'), { detalleOPagina } = require('../lib/detalle.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/', CAP = process.env.PRUEBAS_CAPTURAS || '', sql = N.sql;
if (CAP) fs.mkdirSync(CAP, { recursive: true });
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true }, PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: CAP ? 2 : 1 };
const D1 = '[data-screen-label^="ONB-NEG-D1"]', E1 = '[data-screen-label^="ONB-NEG-E1"]';
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 900)); };
/* Espera y, si no pasa, la prueba cae ahí mismo con su nombre. */
const pasa = async (f, m, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no pasó: ' + m); };
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');

function caso(nombre) {
  const err = [], ok = (c, m) => { if (!c) throw new Error(m); console.log(`  ✓ [${nombre}] ${m}`); };
  const foto = async (p, n) => { if (CAP) { await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `${nombre}-${n}.png`), fullPage: true }); } };
  const pagina = async (br, dev) => { const x = await br.newContext(dev); await N.medios(x); const p = await x.newPage(); p.on('pageerror', (e) => err.push(e.message.slice(0, 160))); return p; };
  return { err, ok, foto, pagina };
}
/* El alta por la pantalla real; deja abierta «PUBLICADA» y devuelve el id. */
async function alta(p, tel, cat, sub, nombre, precio) {
  await hastaD1(p, B, tel, cat, [sub], nombre);
  if (precio) { const i = p.locator(`${D1} [role=checkbox][aria-checked=true]`).first().locator('xpath=..').locator('input'); if (await i.count()) await i.first().fill(String(precio)); }
  await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click();
  await p.locator(E1).first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
  const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill('412 N Wyoming St'); await p.waitForTimeout(400);
  await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
  await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
  await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(800);
  await p.locator('text=/^Publicar · /').last().click(); await p.locator('[data-sigue-auto]').first().waitFor({ timeout: 20000 });
  return sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`);
}
/* Cobros abre (no «Tu plan»), se conecta la cuenta por el simulador de Stripe y queda activa. */
async function conectar(C, p, id) {
  await p.goto(`${B}/panel/${id}/cobros`); await p.getByText('Cobra con tarjeta en la app').first().waitFor({ timeout: 15000 });
  C.ok(/\/cobros$/.test(new URL(p.url()).pathname), 'Cobros abre para conectar la cuenta, no «Tu plan»'); await C.foto(p, '4-cobros-sin-cuenta');
  await clic(p.getByRole('button', { name: 'Conectar con Stripe' })); await p.getByText('Tu cuenta de cobros', { exact: true }).first().waitFor({ timeout: 20000 });
  C.ok(sql(`select count(*) from stripe_accounts where business_id = '${id}' and charges_enabled`) === '1', 'la cuenta quedó activa'); await C.foto(p, '5-cobros-lista');
  C.ok(!(await texto(p)).includes('Encender la tarjeta en Pedidos'), 'Cobros no le habla de Pedidos a quien no vende pedidos');
}
/* El cliente, sin tarjeta guardada, pone la 4242 del simulador en la hoja. */
async function tarjeta(p, sitio) {
  await clic(p.locator(`[data-screen-label="${sitio}"]`)); const h = p.getByRole('dialog').filter({ hasText: 'Agregar tarjeta' });
  for (const [k, v] of [['Número de la tarjeta', '4242424242424242'], ['Vence', '1230'], ['CVC', '123'], ['Código postal', '18201'], ['Nombre en la tarjeta', 'Marisol Prueba']]) await h.getByLabel(k).fill(v);
  await h.getByText('Usar esta tarjeta', { exact: true }).click(); await h.waitFor({ state: 'detached', timeout: 15000 });
}
/* El pago quedó a nombre de su negocio, con destino a su cuenta y su comisión; y el panel lo enseña con su nombre. */
async function enElLibro(C, due, id, num, monto, comision, nombre) {
  const r = () => sql(`select p.business_id || '|' || p.amount_cents || '|' || p.fee_cents || '|' || p.status from payments p join operations o on o.id = p.operation_id where o.number = '${num}'`);
  C.ok(r() === `${id}|${monto}|${comision}|held`, `${num}: $${monto / 100} retenidos para su negocio, comisión $${comision / 100}`);
  await due.goto(`${B}/panel/${id}/hoy?det=${num[0] === 'I' ? 'insc' : 'cita'}:${num}`); await clic(detalleOPagina(due).getByRole('button', { name: /^(Confirmar|Aceptar)/ }));
  await pasa(() => /\|captured$/.test(r()), `${num} no se cobró al confirmar · ${r()}`); C.ok(true, 'al confirmar, se cobra');
  await due.goto(`${B}/panel/${id}/cobros`); await due.getByText('ÚLTIMOS COBROS CON TARJETA').first().waitFor(); const t = await texto(due);
  C.ok(t.includes(`${nombre} ${num}`) && !/Pedido #/.test(t), `Cobros lo llama «${nombre} ${num}», no «Pedido»`); await C.foto(due, '8-cobros-con-el-pago');
  await clic(due.getByText(`${nombre} ${num}`, { exact: false })); await due.waitForURL(new RegExp(`det=[a-z]+(:|%3A)${num}`)); C.ok(true, 'y abre su detalle');
}

const CASOS = {
  async barberia(br) {
    const C = caso('barberia'), p = await C.pagina(br, TEL), tel = N.telLibre(), id = await alta(p, tel, 'Belleza y Salud', 'Barbería', `Barbería Cobros ${tel.slice(-4)}`, 25);
    C.ok((await texto(p)).includes('Conecta tu cuenta de cobro'), 'al publicar, «Lo que sigue» pide conectar la cuenta'); await C.foto(p, '1-publicada');
    await p.goto(`${B}/panel/${id}/hoy`); await p.getByText('Conecta tu cuenta de cobro').first().waitFor(); C.ok(true, 'Hoy lo tiene en «Lo que falta»'); await C.foto(p, '2-hoy');
    await p.goto(`${B}/panel/${id}/vendes/citas`); await p.getByText('DEPÓSITO AL PEDIR LA CITA').first().waitFor(); await clic(p.getByText('$10', { exact: true }));
    await p.getByText(/Esperando tu cuenta de cobro/).first().waitFor(); await C.foto(p, '3-deposito-en-espera');
    await p.getByRole('button', { name: 'Guardar' }).last().click(); await pasa(() => sql(`select deposit_cents from booking_policies where business_id = '${id}'`) === '1000', 'el depósito no se guardó');
    C.ok(true, 'el depósito de $10 se guarda y dice que espera la cuenta');
    C.ok(sql(`select 'deposit' = any(filter_values) from businesses where id = '${id}'`) === 'f', 'el filtro «pide depósito» no lo saca');
    const cli = await C.pagina(br, TEL), tc = N.telLibre(); await N.entrarComo(cli, tc, { nombre: 'Marisol' });
    await cli.goto(`${B}/n/${id}`); await cli.waitForTimeout(800); C.ok(!/dep[oó]sito de \$10|\$10 de dep/i.test(await texto(cli)), 'su página no dice el depósito');
    const item = sql(`select id from items where business_id = '${id}' and module = 'svc' and sell order by id limit 1`);
    const horas = async () => { await cli.goto(`${B}/n/${id}/cita?s=${item}`); const b = cli.locator('[data-screen-label="APP-NEG-BOOKING · móvil"]'); await b.getByText('DÍA', { exact: true }).waitFor({ timeout: 15000 });
      await b.getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM) /, disabled: false }).nth(1).click(); await cli.waitForTimeout(700); await clic(b.getByRole('radio', { name: /^\d{1,2}:\d{2} (AM|PM)$/, disabled: false }));
      const c = () => cli.locator('[data-screen-label="Booking · barra"]').getByRole('button', { name: 'Continuar' }).click(); await c(); await b.getByText('¿PARA QUIÉN ES?').waitFor(); await c(); await b.getByText('ANTES DE ENVIAR').waitFor(); return b; };
    let b = await horas(); C.ok(!(await vis(cli.getByText('HOY SE RETIENE'))) && !(await cli.locator('[data-screen-label="Booking · método de pago"]').count()), 'sin cuenta, la cita no pide tarjeta');
    // La cuenta se activa con esa pantalla abierta: no se cobra a escondidas, se le dice y aparece dónde poner la tarjeta.
    await conectar(C, p, id); const antes = sql(`select count(*) from operations where business_id = '${id}'`);
    await cli.locator('[data-screen-label="Booking · barra"]').getByRole('button', { name: /Enviar solicitud|Confirmar/ }).click();
    await cli.getByText(/Algo cambió mientras reservabas: el depósito ahora es \$10\. No se reservó ni se cobró nada/).first().waitFor({ timeout: 15000 }); await cli.locator('[data-screen-label="Booking · método de pago"]').first().waitFor({ timeout: 15000 });
    C.ok(sql(`select count(*) from operations where business_id = '${id}'`) === antes, 'activada a mitad de la reserva: lo dice, pide la tarjeta y no crea nada'); await C.foto(cli, '6-ahora-pide');
    C.ok(sql(`select 'deposit' = any(filter_values) from businesses where id = '${id}'`) === 't', 'el filtro «pide depósito» ya lo saca, solo');
    // Otra escritura del dueño, ya con la cuenta: el filtro se queda (lo recalcula la base con la sesión de la app, que no lee cuentas ajenas).
    await p.goto(`${B}/panel/${id}/vendes/citas`); await p.getByText('DEPÓSITO AL PEDIR LA CITA').first().waitFor(); C.ok(!(await texto(p)).includes('Esperando tu cuenta de cobro'), 'el panel ya no dice que espera');
    await clic(p.getByText('$20', { exact: true })); await p.getByRole('button', { name: 'Guardar' }).last().click(); await pasa(() => sql(`select deposit_cents from booking_policies where business_id = '${id}'`) === '2000', 'no guardó $20');
    C.ok(sql(`select 'deposit' = any(filter_values) from businesses where id = '${id}'`) === 't', 'al cambiarlo a $20 sigue saliendo en «pide depósito»');
    b = await horas(); C.ok(!!(await vis(cli.getByText('HOY SE RETIENE'))), 'con la cuenta, el depósito rige solo'); await tarjeta(cli, 'Booking · método de pago'); await C.foto(cli, '7-reserva');
    await cli.locator('[data-screen-label="Booking · barra"]').getByRole('button', { name: 'Enviar solicitud' }).click(); await cli.waitForURL(/\/cita\/C-\d+/, { timeout: 15000 });
    await enElLibro(C, p, id, cli.url().match(/C-\d+/)[0], 2000, 160, 'Cita');
    const pc = await C.pagina(br, PC); await N.entrarComo(pc, tel); await pc.goto(`${B}/panel/${id}/cobros`); await pc.getByText('Tu cuenta de cobros', { exact: true }).first().waitFor(); await C.foto(pc, '9-cobros-computadora');
    C.ok(!C.err.length, 'sin errores en la pantalla' + (C.err.length ? ': ' + C.err[0] : ''));
  },
  async guarderia(br) {
    const C = caso('guarderia'), p = await C.pagina(br, TEL), tel = N.telLibre(), id = await alta(p, tel, 'Niños', 'Guardería', `Guardería Cobros ${tel.slice(-4)}`, 180);
    C.ok((await texto(p)).includes('Conecta tu cuenta de cobro'), 'al publicar, «Lo que sigue» pide conectar la cuenta'); await C.foto(p, '1-publicada');
    await p.goto(`${B}/panel/${id}/vendes/servicios?det=svc:new`); await p.getByLabel('NOMBRE', { exact: true }).first().fill('Campamento de verano'); await clic(p.getByText('Temporada o sesión', { exact: true }));
    await p.getByLabel(/^PRECIO/).first().fill('200'); await p.getByLabel(/INSCRIPCIÓN · APARTA EL CUPO/).fill('50'); await p.getByText(/Esperando tu cuenta de cobro/).first().waitFor(); await C.foto(p, '3-inscripcion-en-espera');
    await p.getByRole('button', { name: /^(Agregar|Guardar)$/ }).last().click(); await pasa(() => sql(`select deposit_cents from items where business_id = '${id}' and svc_kind = 'curso' and removed_at is null`) === '5000', 'el servicio no se guardó');
    const item = sql(`select id from items where business_id = '${id}' and svc_kind = 'curso' and removed_at is null`); C.ok(true, 'la inscripción de $50 se guarda y dice que espera la cuenta');
    await p.goto(`${B}/panel/${id}/vendes/herramienta`); await clic(p.getByRole('button', { name: 'Abrir un grupo' })); await clic(p.getByRole('button', { name: 'Abrir el grupo' })); await pasa(() => sql(`select count(*) from class_groups where item_id = ${item}`) === '1', 'el grupo no se abrió');
    const cli = await C.pagina(br, TEL); await N.entrarComo(cli, N.telLibre(), { nombre: 'Marisol' });
    await cli.goto(`${B}/n/${id}/inscribirme?svc=${item}`); await cli.waitForURL(/tab=svc/, { timeout: 15000 }); C.ok(true, 'con la licencia por verificar no se inscribe por la app: lo manda a su página');
    // El equipo verifica su licencia (sin eso nadie se inscribe: lo prueba alta-respuestas).
    sql(`update licenses set status = 'valid', checked_at = now(), number = coalesce(number, 'PRUEBA-1'), expires_on = current_date + 300 where business_id = '${id}' and kind = 'pa_dhs_childcare'`);
    const llenar = async () => { await cli.goto(`${B}/n/${id}/inscribirme?svc=${item}`); await cli.getByText('TU NIÑO O NIÑA').first().waitFor({ timeout: 15000 }); await (await vis(cli.getByLabel('Nombre de pila'))).fill('Leo'); await (await vis(cli.getByLabel('Edad'))).selectOption('2');
      await clic(cli.getByRole('checkbox', { name: /Soy su mamá/ })); const t0 = await texto(cli); await clic(cli.getByRole('button', { name: 'Continuar' }));
      if (!(await vis(cli.locator('button[role="radio"][aria-checked="true"]')))) { const r = await vis(cli.locator('button[role="radio"]:not([disabled])')); if (r) await r.click(); }
      await clic(cli.getByRole('button', { name: 'Continuar' })); await cli.getByText('BUENO SABER').first().waitFor(); return t0 + ' ' + await texto(cli); };
    const t = await llenar(); C.ok(!/\$50\b/.test(t) && !(await cli.locator('[data-screen-label="Inscripción · método de pago"]').count()), 'sin cuenta, inscribirse no enseña los $50 ni pide tarjeta'); await C.foto(cli, '4-sin-cuenta');
    await conectar(C, p, id);
    const t2 = await llenar(); C.ok(/\$50\b/.test(t2), 'con la cuenta, la inscripción de $50 rige sola'); await tarjeta(cli, 'Inscripción · método de pago'); await C.foto(cli, '7-inscripcion');
    await clic(cli.getByRole('button', { name: 'Enviar solicitud' })); await cli.waitForURL(/\/insc\/I-\d+/, { timeout: 15000 }).catch(async (e) => { throw new Error('no se envió; la página dice: ' + (await cli.locator('body').innerText()).slice(-900)); });
    await enElLibro(C, p, id, cli.url().match(/I-\d+/)[0], 5000, 400, 'Inscripción');
    C.ok(!C.err.length, 'sin errores en la pantalla' + (C.err.length ? ': ' + C.err[0] : ''));
  },
  /* Una tienda recién publicada enciende la tarjeta en Cobros: su interruptor solo existía en Pedidos, que es de Comida. */
  async tienda(br) {
    const C = caso('tienda'), p = await C.pagina(br, TEL), tel = N.telLibre(), id = await alta(p, tel, 'Tiendas', 'Ropa de mujer', `Tienda Cobros ${tel.slice(-4)}`, 40);
    await conectar(C, p, id); const on = () => sql(`select coalesce((select pay_card from delivery_settings where business_id = '${id}'), false)`);
    C.ok(on() === 'f', 'conectar no enciende la tarjeta sola'); await p.goto(`${B}/panel/${id}/hoy`); await p.getByText('Enciende la tarjeta').first().waitFor(); C.ok(true, 'Hoy le dice que falta encenderla');
    await p.goto(`${B}/panel/${id}/cobros`); await clic(p.getByRole('switch', { name: 'Tarjeta en la app' })); await pasa(() => on() === 't', 'la tarjeta no se encendió'); C.ok(true, 'la enciende en Cobros'); await C.foto(p, '6-tarjeta');
    C.ok(sql(`select after->>'tarjeta' from audit_entries where action = 'cobros.tarjeta' and target_id = '${id}' order by id desc limit 1`) === 'Sí', 'y queda en la auditoría');
    C.ok(!C.err.length, 'sin errores en la pantalla' + (C.err.length ? ': ' + C.err[0] : ''));
  },
  async semilla() {
    const C = caso('semilla');
    const conDep = { 'NEG-BELL': 'fade-factory', 'NEG-AUTO': 'ramon-mecanico-a-domicilio', 'NEG-HOGAR': 'santana-calentadores', 'NEG-FIESTA': 'sonido-perez', 'NEG-NOCHE': 'club-caliente', 'NEG-EDU': 'codigo-latino', 'NEG-NINOS': 'natacion-delfines',
      'NEG-DEPORTE': 'softbol-dominicano', 'NEG-TRANS': 'taxi-latino-hzl', 'NEG-TIENDA': 'joyeria-oro-fino', 'NEG-MERC': 'frutas-el-conuco' }, sinDep = ['NEG-TRANS', 'NEG-TIENDA', 'NEG-MERC']; // cobran el total, no un depósito
    for (const [cat, id] of Object.entries(conDep)) {
      const r = sql(`select b.category_id || '|' || b.status || '|' || (select count(*) from stripe_accounts s where s.business_id = b.id) || '|' || greatest(coalesce((select deposit_cents from booking_policies p where p.business_id = b.id), 0),
        coalesce((select deposit_cents from fiesta_settings f where f.business_id = b.id), 0), coalesce((select max(deposit_cents) from items i where i.business_id = b.id and i.removed_at is null), 0)) from businesses b where b.id = '${id}'`).split('|');
      C.ok(r[0] === cat && r[1] === 'active' && r[2] === '0' && (sinDep.includes(cat) || Number(r[3]) > 0), `${id} (${cat}): sin cuenta${sinDep.includes(cat) ? '' : ` y con su depósito de $${r[3] / 100} en espera`}`);
    }
  },
};
(async () => {
  const L = (process.argv[2] || Object.keys(CASOS).join(',')).split(',').filter((k) => CASOS[k]), br = await chromium.launch(); let bien = 0;
  await Promise.all(L.map(async (k) => { try { await CASOS[k](br); bien++; } catch (e) { console.log(`  ✗ [${k}] ${String(e.message).split('\nCall log')[0]}`); const c = br.contexts(); for (const [i, x] of c.entries()) for (const p of x.pages()) await p.screenshot({ path: path.join(CAP || ENT.SALIDA || '/tmp', `cobros-${k}-roto-${i}.png`) }).catch(() => {}); } }));
  await br.close(); console.log(`cobros-para-todos: ${bien}/${L.length}`); process.exit(bien === L.length && L.length ? 0 : 1);
})();
