// 9dd-10 (13 dic; LAUNCH «Cargo de servicio (SF, 11 dic)»; decisión BO) · NUNCA SE COBRA UN MONTO QUE LA PERSONA NO VIO, de punta a punta, contra el
// simulador de pagos del sandbox, con la app servida (teléfono 390 y escritorio 1280) y con los archivos REALES (pedir, mercado, cobros, pasarela,
// comision-aviso) transpilados por pruebas/lib/ts-servidor.cjs:
//   1. El precio visto: el pedido de comida compara el envío, la propina y el total que mostró la pantalla con los que calcula el servidor. Sin precio
//      visto, con otro tipo o con otro monto → «El precio cambió: ahora son $X» (ES/EN, cargos y el precio nuevo), sin pedido y sin retener nada; con el
//      exacto, sale. En la app: el precio de un plato cambia con la pantalla abierta → «El precio cambió», la pantalla trae el total nuevo y el segundo
//      toque envía ESE total.
//   2. La clave con su monto (3-D Secure, la tarjeta ·· 3184): el banco confirma una retención y, antes de enviar, el precio cambia. La pantalla manda OTRA
//      clave con la anterior y la verificación vieja se suelta (payment_actions 'soltada', la intención del simulador cancelada) antes de retener la nueva;
//      el pedido sale con la retención nueva y UN solo monto retenido. Una pantalla vieja que manda la MISMA clave con otro monto: la verificación vieja
//      tampoco se reusa (se suelta y la pasarela hace un intento nuevo).
//   3. El precio del pedido, congelado (0434): subtotal, impuesto, envío, propina, descuento y total de un pedido de comida o del mercado no cambian con un
//      UPDATE (pista pedido_total); otra columna sí; otra clase de operación no lo hereda.
//   5. El aviso del cambio de comisión (Comisiones y Márgenes): a cada negocio al que le toca, una vez por cambio (otra pasada no repite), ninguno a un
//      negocio sin tarjeta o cerrado, ni por un cambio anulado. En una transacción que se deshace (fee_rules y margin_rules son solo inserción).
//   M. El mercado (retenerMas): el peso real pasa lo retenido, el cliente da el OK y lo de más se retiene con la comisión de la regla que el pedido congeló.
// Comparado con DoorDash (precio cambiado → el carrito se refresca y la persona confirma otra vez; un PaymentIntent por intento) y Uber Eats (aviso de precio
// cambiado; el reintento de 3-D Secure reusa la intención solo con el mismo monto).
// Precondiciones propias (corre dos veces seguidas): su cliente con sus tarjetas, sus platos copiados en Sabor Dominicano (precio propio; se quitan al
// terminar), su mercado y sus negocios; Sabor Dominicano con su cuenta de cobro simulada, tarjeta encendida y abierto (se deja como estaba). Guardianes:
// precioVistoEnElPedido, claveNuevaConOtroMonto, pedidoTotalesFijos, avisoCambioComision (al revés: pruebas/alreves/alrevesPrecioVisto.cjs).
const ENT = require('../lib/entorno.cjs');
const path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const { cargar } = require('../lib/ts-servidor.cjs');
const { entrarComo, telLibre, abiertoTodoElDia, tarjeta, sql } = require('../lib/negocio-nuevo.cjs');
const RAIZ = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

const B = ENT.B, OUT = ENT.OUT, BIZ = 'sabor-dominicano', CIU = 'hzl';
const CAP = process.env.PRUEBAS_CAPTURAS || OUT;
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(3).toString('hex');
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await dormir(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 400)); };
const hay = async (p, re, veces = 60) => { for (let i = 0; i < veces; i++) { if (await vis(p.getByText(re))) return true; await dormir(250); } return false; };
const tel390 = (b) => b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const desk = (b) => b.newContext({ viewport: { width: 1280, height: 900 } });
const shot = (p, nom) => p.screenshot({ path: path.join(CAP, `din9dd10-${nom}.png`) });
// La hoja del banco (3-D Secure) que se ve: en el escritorio hay otra oculta.
const hojaBanco = async (p) => { for (let i = 0; i < 60; i++) { const x = await vis(p.locator('[data-pantalla="PAGO-3DS"]')); if (x) return x; await dormir(250); } throw new Error('no se abrió la hoja del banco · la página dice: ' + (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const money = (c) => `$${(c / 100).toFixed(2)}`;

// ── Los módulos reales, con la pasarela del simulador (como dlv9dd4) ──
const D = cargar('apps/web/lib/db.ts'); const db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows; const q1 = async (s, v = []) => (await q(s, v))[0];
const pista = async (f) => { try { await f(); return null; } catch (e) { return e.hint || e.code || String(e.message).slice(0, 80); } };
class ErrorStripe extends Error {}
const PAS = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisos = { avisar: async () => true, avisarMuchos: async () => undefined, avisarNegocio: async () => true, avisarPedido: async () => undefined, avisarEntregado: async () => undefined };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: PAS }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const VER = cargar('apps/web/lib/pagos/verificacion.ts', { '../db': D, './pasarela': { pasarela: PAS } });
function cargarPedidos() {
  const valores = async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await q1(`select cfg_int($1) as v`, [k])).v); return o; };
  const config = { valores, valor: async (k) => (await valores(k))[k], cfgSql: (k) => `cfg_int('${k}')` };
  const DE = cargar('apps/web/lib/dias-especiales.ts'), MV = cargar('apps/web/lib/menu-ventas.ts'), VP = cargar('apps/web/lib/visible-publico.ts');
  const MENU = cargar('apps/web/lib/menu.ts', { './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }), './db': D, './menu-ventas': MV });
  const MARG = cargar('apps/web/lib/margenes.ts', { './db': D, './admin': { auditar: async () => undefined }, './pagos/pasarela': { pasarela: PAS } });
  const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas, './pagos/pasarela': { pasarela: PAS }, './admin': { auditar: async () => undefined } });
  const K = cargar('apps/web/lib/drive-dinero-calculo.ts');
  const DD = { driveSePuede: async () => ({ ok: false }), soloPickupDrive: async () => null };
  const PEDIR = cargar('apps/web/lib/pedir.ts', { './tope-franja': { franjasHoy: async () => null, franjaPara: async () => null, errorFranja: () => null }, './pagos/carteras': { carteraVale: async () => ({ ok: true, cartera: null }) }, './combos': { leerCombos: async () => ({}) }, './recibe-otra': { leerRecibe: () => ({ ok: true, v: null }), errorRecibe: () => null }, './guardia-retencion': cargar('apps/web/lib/guardia-retencion.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas }), './alergia-pedido': { leerPeticion: () => ({ ok: true, peticion: null }), errorAlergia: () => null }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './encargos': { errorEncargo: () => null }, './apertura': { errorApertura: () => null }, './camion': { errorCamion: () => null }, './encargos-comun': {}, './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './punto': cargar('apps/web/lib/punto.ts'), './alcohol-venta': cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './alcohol-edad': { declararEdad: async () => ({ ok: false, error: 'sin-edad' }) } }), './dias-especiales': DE, './menu-ventas': MV, './visible-publico': VP, './platos-guardados': {}, './config': config, './db': D, './menu': MENU,
    './pedidos': { vencer: async () => undefined }, './cobros': cobros, './cupon-seguidores': cargar('apps/web/lib/cupon-seguidores.ts', { './db': D }), '@/lib/dos-idiomas': cargar('apps/web/lib/dos-idiomas.ts'), './margenes': MARG,
    './pedido-cancelar-comun': cargar('apps/web/lib/pedido-cancelar-comun.ts', { './apartado-soltar-comun': cargar('apps/web/lib/apartado-soltar-comun.ts'), './pedido-tarde-comun': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/pedido-tarde-comun.ts'), './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts') }), './drive-dinero': DR, './drive-dinero-calculo': K, './drive-despacho': DD, './pagos/verificacion': VER, './avisos': avisos });
  const MER = require('../lib/merc-visto.cjs')(cargar('apps/web/lib/mercado.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './alcohol-venta': cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './alcohol-edad': { declararEdad: async () => ({ ok: false, error: 'sin-edad' }) } }), './dias-especiales': DE, './cobros': cobros, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './db': D, './menu': MENU,
    './pagos/pasarela': { pasarela: PAS }, './pagos/verificacion': VER, './pedir': PEDIR, './avisos': avisos, './dinero-alertas': alertas, './margenes': MARG,
    './drive-dinero': DR, './drive-dinero-calculo': K, './drive-despacho': DD }));
  return { PEDIR, MER };
}
const COLS = () => sql(`select string_agg(quote_ident(column_name), ', ' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'items' and column_name not in ('id', 'business_id', 'name', 'restricted', 'age_min') and is_generated = 'NEVER' and identity_generation is null`);
// Un plato propio, copiado de uno que existe (sus columnas, su sección): su precio es de esta corrida.
const copiar = (src, es, en, precio) => {
  const id = sql(`insert into items (business_id, name, restricted, age_min, ${COLS()}) select '${BIZ}', '{"es": "${es}", "en": "${en}"}'::jsonb, null, 0, ${COLS()} from items where id = ${src} returning id`).split('\n')[0];
  sql(`update items set price_cents = ${precio}, sold_out = false, stock_mode = 'none', stock_left = greatest(stock_left, stock_par), stock_day = null, channels = '{dlv,pick}', status = 'live' where id = ${id}`);
  return id;
};
const pa = (pi) => q1(`select a.status, a.amount_cents::int as amt, (select s.status from sim_intents s where s.id = a.pi) as sim from payment_actions a where a.pi = $1`, [pi]);
const ultimaPA = (u) => q1(`select pi, status, amount_cents::int as amt, base_idem, idem from payment_actions where user_id = $1::uuid and kind = 'en_sesion' order by created_at desc, pi desc limit 1`, [u]);
const pedidosDe = async (u) => Number((await q1(`select count(*)::int as n from operations where user_id = $1::uuid`, [u])).n);

(async () => {
  // ── Precondiciones propias (y lo de antes, para dejarlo como estaba) ──
  const tarjeta0 = sql(`select coalesce((select pay_card::text || '|' || auto_accept::text from delivery_settings where business_id = '${BIZ}'), '')`);
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${BIZ}', 'acct_sim_${BIZ}', 'enabled', true, true, true)
       on conflict (business_id) do update set status = 'enabled', charges_enabled = true, payouts_enabled = true, simulated = true, payouts_paused = false`);
  sql(`update delivery_settings set pay_card = true, auto_accept = false where business_id = '${BIZ}'`);
  const volverHoras = abiertoTodoElDia(BIZ);
  sql(`update menu_settings set pause_until = null where business_id = '${BIZ}'`);
  const FLAN = sql(`select id from items where business_id = '${BIZ}' and name->>'es' = 'Flan de leche' and removed_at is null limit 1`);
  const POS = copiar(FLAN, `Postre ${RUN}`, `Dessert ${RUN}`, 450), POL = copiar(FLAN, `Dulce ${RUN}`, `Sweet ${RUN}`, 650);
  const propios = [POS, POL];
  const { PEDIR, MER } = cargarPedidos();
  const b = await chromium.launch();
  try {
    // ════════ 1 + 2 · La app servida (teléfono 390): el precio cambia con la verificación del banco ya hecha ════════
    console.log('1·2 · App (390): el banco confirma, el precio cambia → «El precio cambió», otra clave, la verificación vieja se suelta');
    const VEC = telLibre();
    const cm = await tel390(b), m = await cm.newPage();
    const err = []; m.on('pageerror', (e) => err.push(e.message));
    await entrarComo(m, VEC, { nombre: 'Vera', apellido: 'Diez' });
    const U = sql(`select id from users where phone = '+1${VEC}'`);
    tarjeta(VEC, '3184');
    const alCheckout = async (p, item) => {
      await p.goto(B + '/n/' + BIZ);
      await p.evaluate((l) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ 'sabor-dominicano': { at: Date.now(), lines: l } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ 'sabor-dominicano': 'pickup' })); }, [{ id: item, ch: {}, q: 1, nt: '', k: {} }]);
      await p.goto(B + '/n/' + BIZ + '/pagar');
      // El resumen se pinta para teléfono y para escritorio (uno oculto): se espera el que se ve.
      for (let i = 0; i < 120 && !(await vis(p.getByText(/Retenemos|Se cobran/))); i++) await dormir(250);
    };
    // «Enviar pedido · $X»: en el teléfono, en la barra de abajo; en el escritorio, junto al resumen (la barra se oculta). El que se ve.
    const enviar = async (p) => clic(p.getByRole('button', { name: /^Enviar pedido · \$/ }));
    await alCheckout(m, POS);
    const n0 = await pedidosDe(U);
    await enviar(m);
    let hoja = await hojaBanco(m);
    const PA1 = await ultimaPA(U);
    ok(PA1 && PA1.status === 'pendiente' && PA1.amt > 450, `la hoja «Tu banco pide confirmar»: la verificación queda pendiente por ${PA1 ? money(PA1.amt) : '?'}`);
    // El precio del plato cambia con la hoja abierta (el negocio lo editó): el banco confirma lo de antes.
    sql(`update items set price_cents = 575 where id = ${POS}`);
    await clic(hoja.getByRole('button', { name: 'Confirmar con mi banco' }));
    ok(await hay(m, /El precio cambió: ahora son \$/), '«El precio cambió: ahora son $X. Revisa el total antes de enviar.» (no se envía el total de antes)');
    ok(await pedidosDe(U) === n0, 'sin pedido: nada se guarda con el monto que la persona ya no ve');
    const v1 = await pa(PA1.pi);
    ok(v1.status === 'verificada' && v1.sim === 'requires_capture', `la verificación del monto viejo quedó hecha y retenida (${v1.status}, ${v1.sim}): todavía no se usa`);
    ok(await hay(m, new RegExp(money(575).replace('$', '\\$'))), 'la pantalla trae el precio nuevo del plato ($5.75)');
    await shot(m, 'precio-cambio-390');
    await enviar(m);
    hoja = await hojaBanco(m);
    const PA2 = await ultimaPA(U);
    const v1b = await pa(PA1.pi);
    ok(PA2.pi !== PA1.pi && PA2.amt === PA1.amt + 125 + (PA2.amt - PA1.amt - 125) && PA2.amt > PA1.amt, `el segundo toque es OTRO intento (otra clave) por el monto nuevo (${money(PA1.amt)} → ${money(PA2.amt)})`);
    ok(PA1.idem && PA2.idem && PA2.idem !== PA1.idem, 'con otra clave en el banco (la de la pantalla puede ser la misma: la da el servidor, S-65)');
    ok(v1b.status === 'soltada' && v1b.sim === 'canceled', `la verificación del intento anterior se soltó ANTES de retener la nueva (${v1b.status}, intención ${v1b.sim})`);
    await clic(hoja.getByRole('button', { name: 'Confirmar con mi banco' }));
    await m.waitForURL(/\/pedido\/\d+$/, { timeout: 20000 });
    const N1 = m.url().split('/').pop();
    const o1 = await q1(`select o.id::text, o.total_cents::int as total, p.stripe_payment_intent as pi, p.status, p.held_cents::int as held from operations o join payments p on p.operation_id = o.id and p.kind = 'full' where o.number = $1`, [N1]);
    ok(o1 && o1.pi === PA2.pi && o1.status === 'held' && o1.total === PA2.amt && o1.held === PA2.amt, `pedido #${N1}: el total que vio (${o1 ? money(o1.total) : '?'}) con la retención verificada nueva, y nada más`);
    const vivas = await q1(`select count(*)::int as n from payment_actions a join sim_intents s on s.id = a.pi where a.user_id = $1::uuid and s.status = 'requires_capture'`, [U]);
    ok(vivas.n === 1, 'en la tarjeta queda UNA retención (la del pedido), no dos');
    await shot(m, 'pedido-390');
    ok(!err.length, 'sin errores en la página (390)' + (err.length ? ': ' + err.join(' | ').slice(0, 200) : ''));

    // ── Escritorio 1280: el precio cambia antes del primer toque (sin hoja de por medio) ──
    console.log('1 · App (1280): el precio cambia antes de tocar «Enviar» → «El precio cambió» y el segundo toque envía el total nuevo');
    const cd = await desk(b), d = await cd.newPage();
    const errD = []; d.on('pageerror', (e) => errD.push(e.message));
    await entrarComo(d, VEC);
    await alCheckout(d, POL);
    const n1 = await pedidosDe(U), pa0 = (await ultimaPA(U)).pi;
    sql(`update items set price_cents = 690 where id = ${POL}`);
    await enviar(d);
    ok(await hay(d, /El precio cambió: ahora son \$/), 'escritorio: «El precio cambió» sin pasar por el banco');
    ok(await pedidosDe(U) === n1 && (await ultimaPA(U)).pi === pa0, 'escritorio: sin pedido y sin retención (se compara ANTES de retener)');
    await shot(d, 'precio-cambio-1280');
    await enviar(d);
    const hd = await hojaBanco(d);
    await clic(hd.getByRole('button', { name: 'Confirmar con mi banco' }));
    await d.waitForURL(/\/pedido\/\d+$/, { timeout: 20000 });
    const N2 = d.url().split('/').pop();
    const o2 = await q1(`select o.subtotal_cents::int as sub from operations o where o.number = $1`, [N2]);
    ok(o2 && o2.sub === 690, `escritorio: pedido #${N2} con el precio nuevo ($6.90)`);
    ok(!errD.length, 'sin errores en la página (1280)' + (errD.length ? ': ' + errD.join(' | ').slice(0, 200) : ''));
    await cd.close(); await cm.close();

    // ════════ 1 · crearPedido real: el precio visto ════════
    console.log('1 · crearPedido (real): sin precio visto, de otro tipo o con otro monto, no sale; con el exacto, sí');
    const K = cargar('apps/web/lib/margenes-calculo.ts');
    const C0 = { envio: 300, propina: 250, total: 4000 };
    ok(!K.precioVistoVale(undefined, C0) && !K.precioVistoVale(null, C0) && !K.precioVistoVale({ envio: 300, propina: 250 }, C0) && !K.precioVistoVale({ envio: '300', propina: 250, total: 4000 }, C0)
      && !K.precioVistoVale({ envio: 300, propina: 249, total: 4000 }, C0) && !K.precioVistoVale({ envio: 299, propina: 250, total: 4000 }, C0) && !K.precioVistoVale({ envio: 300, propina: 250, total: 4000.5 }, C0)
      && K.precioVistoVale({ envio: 300, propina: 250, total: 4000 }, C0), 'precioVistoVale: el envío, la propina y el total, los tres, enteros y exactos (ausente, texto, otro monto o decimal = no)');
    const VEC2 = telLibre();
    await (async () => { const c2 = await tel390(b), p2 = await c2.newPage(); await entrarComo(p2, VEC2, { nombre: 'Lucas', apellido: 'Diez' }); await c2.close(); })();
    const U2 = sql(`select id from users where phone = '+1${VEC2}'`);
    const PM3 = tarjeta(VEC2, '3184');
    const regla = sql(`select coalesce(regla_id::text, '') from margen_vigente('${CIU}')`) || null;
    const base = (clave, visto, extra = {}) => ({ negocio: BIZ, lineas: [{ item: String(POL), ch: {}, q: 1 }], cuando: 'asap', clave, modo: 'pickup', pago: { tipo: 'tarjeta', pm: PM3 }, regla, visto, ...extra });
    const k1 = crypto.randomUUID();
    const sinVisto = await PEDIR.crearPedido(U2, { ...base(k1, undefined) }, 'pruebas');
    const n2 = await pedidosDe(U2), paAntes = await ultimaPA(U2);
    ok(!sinVisto.ok && sinVisto.cargos && /^El precio cambió: ahora son \$\d+\.\d\d\. Revisa el total antes de enviar\.$/.test(sinVisto.msg.es) && /^The price changed: it is now \$\d+\.\d\d\. Check the total before you place the order\.$/.test(sinVisto.msg.en)
      && sinVisto.precio && sinVisto.precio.envio === 0 && sinVisto.precio.propina === 0 && sinVisto.precio.total > 690, `sin precio visto (una pantalla vieja) → «${sinVisto.msg?.es}» (ES/EN) con el precio del servidor`);
    const P = sinVisto.precio;
    for (const [v, m2] of [[{ ...P, total: P.total - 1 }, 'un centavo menos'], [{ ...P, total: String(P.total) }, 'el total como texto'], [{ ...P, propina: 100 }, 'otra propina'], [{ envio: 0, total: P.total }, 'sin la propina']]) {
      const r = await PEDIR.crearPedido(U2, base(crypto.randomUUID(), v), 'pruebas');
      ok(!r.ok && r.cargos && r.precio?.total === P.total, `precio visto con ${m2} → «el precio cambió»`);
    }
    ok(await pedidosDe(U2) === n2 && (await ultimaPA(U2))?.pi === paAntes?.pi && Number((await q1(`select count(*)::int as n from payments where user_id = $1::uuid`, [U2])).n) === 0, 'ninguno deja pedido, verificación ni cobro');

    // ════════ 2 · La MISMA clave con otro monto (una pantalla que no cambia su clave) ════════
    console.log('2 · La misma clave con otro monto: la verificación vieja no se reusa (se suelta y hay otro intento)');
    let r = await PEDIR.crearPedido(U2, base(k1, P), 'pruebas');
    ok(!r.ok && r.verificar?.pi && r.verificar.monto === P.total, `con el precio exacto y la tarjeta ·· 3184: el banco pide confirmar ${money(P.total)}`);
    const PI1 = r.verificar?.pi;
    await PAS.simBanco(PI1, true); const cv = await VER.confirmarVerificacion(U2, PI1);
    ok(cv.ok && (await pa(PI1)).status === 'verificada', 'el banco confirma (verificada)');
    sql(`update items set price_cents = 720 where id = ${POL}`);
    r = await PEDIR.crearPedido(U2, base(k1, P), 'pruebas');
    ok(!r.ok && r.cargos && r.precio?.total > P.total, `el precio cambió con la verificación hecha → «el precio cambió» (${money(P.total)} → ${money(r.precio?.total ?? 0)})`);
    ok((await pa(PI1)).status === 'verificada', 'la verificación vieja sigue igual (no se tocó nada sin el envío nuevo)');
    const P2 = r.precio;
    r = await PEDIR.crearPedido(U2, base(k1, P2), 'pruebas');   // la MISMA clave con el monto nuevo
    const s1 = await pa(PI1);
    ok(s1.status === 'soltada' && s1.sim === 'canceled', `la verificación de ${money(P.total)} con la misma clave se SOLTÓ (${s1.status}, intención ${s1.sim}), no se reusó`);
    ok(!r.ok && r.verificar?.pi && r.verificar.pi !== PI1 && r.verificar.monto === P2.total, `y la pasarela hizo OTRO intento por ${money(P2.total)} (el banco pide confirmar otra vez)`);
    const PI2 = r.verificar?.pi;
    await PAS.simBanco(PI2, true); await VER.confirmarVerificacion(U2, PI2);
    r = await PEDIR.crearPedido(U2, base(k1, P2), 'pruebas');
    const o3 = r.ok ? await q1(`select o.id::text, o.number, o.kind, o.total_cents::int as total, p.stripe_payment_intent as pi from operations o join payments p on p.operation_id = o.id and p.kind = 'full' where o.number = $1`, [r.numero]) : null;
    ok(r.ok && o3 && o3.pi === PI2 && o3.total === P2.total, `el pedido sale con la verificación nueva por ${money(P2.total)} (${r.ok ? r.numero : r.msg?.es})`);
    // La clave anterior de OTRO intento (la pantalla cambió de clave): soltarVerificacionVieja la suelta; la de un pedido que existe, nunca.
    const k2 = crypto.randomUUID(), k3 = crypto.randomUUID();
    sql(`update items set price_cents = 650 where id = ${POL}`);
    r = await PEDIR.crearPedido(U2, base(k2, undefined), 'pruebas'); const P3 = r.precio;
    r = await PEDIR.crearPedido(U2, base(k2, P3), 'pruebas'); const PI3 = r.verificar?.pi;
    await PAS.simBanco(PI3, true); await VER.confirmarVerificacion(U2, PI3);
    r = await PEDIR.crearPedido(U2, base(k3, P3, { anterior: k1 }), 'pruebas');   // «anterior» = la clave de un pedido que YA existe
    ok((await q1(`select p.status from payments p where p.stripe_payment_intent = $1`, [PI2])).status === 'held', 'una clave anterior que ya es un pedido no suelta nada (su retención sigue)');
    const PI4 = r.verificar?.pi;
    // 23 dic · El primer envío SÍ fue un pedido y su respuesta se perdió (sin señal); la persona cambia el monto y envía con otra clave: va a ese pedido, sin otro ni otra retención.
    const cuantos = async () => (await q1(`select (select count(*) from operations where user_id = $1::uuid)::int as o, (select count(*) from payment_actions where user_id = $1::uuid)::int as a`, [U2]));
    const cu0 = await cuantos(); r = await PEDIR.crearPedido(U2, base(crypto.randomUUID(), P3, { anterior: k2, anteriores: ['no-es-clave', k1, k2] }), 'pruebas'); const cu1 = await cuantos();
    ok(r.ok && r.numero === o3.number && cu1.o === cu0.o && cu1.a === cu0.a, `comida: el envío sin respuesta ya era un pedido: se va a ese (${r.numero ?? r.msg?.es}), sin otro pedido ni otra retención`);
    r = await PEDIR.crearPedido(U2, base(k3, P3, { anterior: k2 }), 'pruebas');
    const s3 = await pa(PI3);
    ok(s3.status === 'soltada' && s3.sim === 'canceled', `la clave anterior sin pedido: su verificación (${money(P3.total)}) se suelta al enviar con la nueva (${s3.status}, ${s3.sim})`);
    if (PI4) { await PAS.simBanco(PI4, false).catch(() => undefined); await VER.confirmarVerificacion(U2, PI4).catch(() => undefined); }

    // ════════ 3 · El precio del pedido, congelado (0434) ════════
    console.log('3 · El precio de un pedido de comida o del mercado no cambia después de pedir');
    for (const col of ['total_cents', 'tip_cents', 'discount_cents', 'subtotal_cents', 'tax_cents', 'delivery_cents']) {
      ok(await pista(() => db.query(`update operations set ${col} = ${col} + 1 where id = $1::bigint`, [o3.id])) === 'pedido_total', `UPDATE ${col} de un pedido de comida → la base lo rechaza (pedido_total)`);
    }
    ok(await pista(() => db.query(`update operations set customer_note = coalesce(customer_note, '') where id = $1::bigint`, [o3.id])) === null, 'otra columna del pedido sí se actualiza');
    ok(await pista(() => db.query(`update operations set total_cents = total_cents where id = $1::bigint`, [o3.id])) === null, 'el mismo valor no es un cambio');
    const otra = await q1(`select o.id::text from operations o where o.kind not in ('order', 'market_order') and o.total_cents is not null order by o.id desc limit 1`);
    if (otra) {
      const c = await db.connect();
      try { await c.query('begin'); const h = await pista(() => c.query(`update operations set tip_cents = coalesce(tip_cents, 0) + 1 where id = $1::bigint`, [otra.id])); ok(h !== 'pedido_total', `otra clase de operación no hereda el candado del pedido (${h ?? 'se actualiza'})`); }
      finally { await c.query('rollback').catch(() => undefined); c.release(); }
    }

    // ════════ M · El mercado: lo de más con la comisión de la regla congelada (retenerMas) ════════
    console.log('M · Mercado: el peso real pasa lo retenido; con el OK, lo de más se retiene con la comisión de su regla');
    const NM = `d9dd10-${RUN}-m`;
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address) values ($1, $2, 'NEG-MERC', $3, 'active', '{pedidos}', '+15705550142', '12 N Wyoming St, Hazleton PA 18201')`, [NM, CIU, `Prueba dd10 ${RUN}`]);
    await q(`update businesses set geo = (select geo from businesses where id = $2) where id = $1`, [NM, BIZ]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [NM]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [NM, `acct_sim_dd10${RUN}`]);
    for (let dd = 0; dd < 7; dd++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]'::jsonb)`, [NM, dd]);
    await q(`insert into delivery_settings (business_id) values ($1) on conflict (business_id) do nothing`, [NM]);
    await q(`update delivery_settings set pickup = true, pay_card = true, min_order_cents = 0 where business_id = $1`, [NM]);
    const CARNE = (await q1(`insert into items (business_id, module, name, price_cents, shop_kind, unit, stock_mode, stock_left, sell, status) values ($1, 'shop', $2::jsonb, 500, 'peso', 'lb', 'none', 0, true, 'live') returning id::text`,
      [NM, JSON.stringify({ es: `Carne ${RUN}`, en: `Meat ${RUN}` })])).id;
    const PM4 = tarjeta(VEC2, '4242');
    const opM = await MER.opcionesMercado(NM, U2), horaM = opM?.dias.find((x) => x.k === 'man')?.pk?.find?.((f) => !f.lleno)?.v ?? opM?.dias.find((x) => x.k === 'man')?.dl?.find((f) => !f.lleno)?.v;
    const km = crypto.randomUUID();
    const rm = await MER.crearPedidoMercado(U2, { negocio: NM, clave: km, lineas: [{ item: CARNE, q: 2, o: null }], modo: 'pickup', sub: 'call', dia: 'man', hora: horaM, pago: { tipo: 'tarjeta', pm: PM4 }, regla }, 'pruebas');
    const om = await q1(`select id::text, number, margin_rule_id::text as regla, details from operations where user_id = $1::uuid and client_key = $2`, [U2, km]);
    ok(rm.ok && om, `el pedido del mercado: 2 lb de carne con tarjeta (${om?.number ?? rm.msg?.es})`);
    // Porción C (regla 13b) · El monto cambió con la verificación del banco pendiente: la pantalla manda otra clave y la anterior, y lo del intento viejo se suelta.
    const P8 = tarjeta(VEC2, '3184'), pideM = (clave, x) => MER.crearPedidoMercado(U2, { negocio: NM, clave, lineas: [{ item: CARNE, q: 2, o: null }], modo: 'pickup', sub: 'call', dia: 'man', hora: horaM, pago: { tipo: 'tarjeta', pm: P8 }, regla, ...x }, 'pruebas');
    const kv1 = crypto.randomUUID(), kv2 = crypto.randomUUID(), rv1 = await pideM(kv1, {}), accion = async (k) => (await q1(`select status from payment_actions where user_id = $1::uuid and left(base_idem, 41) = $2 order by created_at desc limit 1`, [U2, `ord-${k}-`]))?.status;
    ok(!rv1.ok && rv1.verificar?.pi && await accion(kv1) === 'pendiente', 'mercado con la tarjeta ·· 3184: el banco pide confirmar', rv1);
    await q(`update items set price_cents = 600 where id = $1::bigint`, [CARNE]);
    const rv2 = await pideM(kv2, { anterior: kv1 });
    ok(!rv2.ok && rv2.verificar?.pi && rv2.verificar.pi !== rv1.verificar?.pi && await accion(kv1) === 'soltada' && await accion(kv2) === 'pendiente', '…con otro monto y otra clave: la verificación vieja se suelta y el banco pide la nueva', { rv2, v: await accion(kv1) });
    if (om) { // 23 dic · lo mismo en el mercado: el envío sin respuesta (km) ya era un pedido
      const n = async () => (await q1(`select count(*)::int as n from operations where user_id = $1::uuid`, [U2])).n, a = await n(), rs = await pideM(crypto.randomUUID(), { anterior: kv2, anteriores: [km, kv2] });
      ok(rs.ok && rs.numero === om.number && (await n()) === a, `mercado: el envío sin respuesta ya era un pedido: se va a ese (${rs.numero ?? rs.msg?.es}), sin otro`);
    }
    await q(`update items set price_cents = 500 where id = $1::bigint`, [CARNE]);
    if (om) {
      const hold = Number(om.details.hold_est_cents);
      // El mercado lo pesa con el camino real (pesarLinea, con la foto de la balanza): 3 lb de las 2 pedidas; pide el OK por lo de más.
      await q(`update operations set status = 'confirmed', status_detail = 'preparando' where id = $1::bigint`, [om.id]);
      const linea = (await q1(`select id::text from operation_lines where operation_id = $1::bigint`, [om.id])).id;
      const foto = (await q1(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', $1::text, $2, $1::uuid, 'visible') returning id::text`, [U2, `/din9dd10-balanza-${RUN}.jpg`])).id;
      const rp = await MER.pesarLinea(NM, om.number, linea, 3, foto, U2);
      ok(rp.ok, `pesado: 3 lb con la foto de la balanza (${rp.ok ? 'ok' : rp.msg?.es})`);
      await q(`update operations set status_detail = 'pesado', details = details || jsonb_build_object('ok_mas', 1) where id = $1::bigint`, [om.id]);
      // Lo que retenerMas le pide a la pasarela (la comisión de la retención de lo de más); al cobrar, liquidarMercado reparte la comisión del total real.
      const pedidas = [], retener0 = PAS.retener;
      PAS.retener = async function (x) { pedidas.push(x); return retener0.call(this, x); };
      let ra; try { ra = await MER.aprobarPeso(U2, om.number); } finally { PAS.retener = retener0; }
      const ex = await q1(`select held_cents::int as held, status from payments where operation_id = $1::bigint and kind = 'extra'`, [om.id]);
      const px = pedidas.find((x) => x.meta?.kind === 'extra');
      const esperado = ex ? Math.min(await cobros.comisionDeRegla(db, 'merc', ex.held, om.regla), ex.held) : -1;
      const vieja = ex ? await cobros.comision(db, 'merc', ex.held) : -1;
      ok(ra.ok && ex && ex.held > 0 && px?.centavos === ex.held, `el peso real (3 lb) pasa lo retenido (${money(hold)}): con su OK se retienen ${ex ? money(ex.held) : '?'} más en la misma tarjeta (${ra.ok ? 'ok' : ra.msg?.es})`);
      ok(px && px.comision === esperado && new RegExp(`^merc-mas-${om.id}-1-${PM4.slice(-24)}$`).test(px.idem), `lo de más lleva la comisión de la regla que el pedido congeló (${om.regla ?? 'la de fábrica'}): ${px?.comision}¢ = comisionDeRegla ${esperado}¢ (la de fee_rules: ${vieja}¢)`);
      ok(await pista(() => db.query(`update operations set total_cents = total_cents + 1 where id = $1::bigint`, [om.id])) === 'pedido_total', 'UPDATE total_cents de un pedido del mercado → la base lo rechaza (pedido_total)');
    }

    // ════════ 5 · El aviso del cambio de comisión (en una transacción que se deshace) ════════
    console.log('5 · Cambio de comisión programado: el aviso a cada negocio al que le toca, una vez');
    const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
    try {
      await C.query('begin');
      const base5 = { db: () => ({ query: (s, v) => C.query(s, v) }) };
      const recibidos = [];
      const AV = cargar('apps/web/lib/comision-aviso.ts', { './db': base5, './avisos': { avisarNegocio: async (bz, t, v, o) => { recibidos.push({ bz, t, v, o }); return true; } } });
      const tpl = (await C.query(`select title, body from notif_templates where key = 'biz_comision_cambio'`)).rows[0];
      ok(tpl && tpl.title.es && tpl.title.en && ['{negocio}', '{tipo}', '{antes}', '{despues}', '{fecha}', '{donde}'].every((x) => tpl.body.es.includes(x) && tpl.body.en.includes(x)), 'la plantilla biz_comision_cambio, ES/EN, con sus datos');
      const X = (await C.query(`select id from cities where (margen_vigente(id)).comision_bp is null order by id limit 1`)).rows[0]?.id;
      ok(!!X, `una ciudad sin comisión propia en Márgenes (${X}) para el cambio de Comisiones`);
      const adm = (await C.query(`select id::text from users where phone = '+15705550199'`)).rows[0].id;
      const neg = async (suf, o = {}) => { const id = `d9dd10-${RUN}-${suf}`;
        await C.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, $2, 'NEG-FOOD', $3, $4, '{pedidos}')`, [id, X, `Aviso dd10 ${suf} ${RUN}`, o.status ?? 'active']);
        if (o.tarjeta !== false) await C.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, `acct_sim_dd10${RUN}${suf}`]);
        return id; };
      const NA = await neg('a'), NB = await neg('b', { tarjeta: false }), NC = await neg('c', { status: 'suspended' });
      const hoy = (await C.query(`select rate_bp from fee_rules where kind = 'ped' and effective_from <= now() order by effective_from desc, id desc limit 1`)).rows[0].rate_bp;
      const F = (await C.query(`insert into fee_rules (kind, rate_bp, effective_from, created_by, reason) values ('ped', $1, now() + interval '30 days', $2::uuid, 'din9dd10: aviso') returning id::text`, [hoy + 150, adm])).rows[0].id;
      const todos = (x) => AV.avisarCambiosDeComision(x);   // todas las tandas en una pasada (los negocios de la base de pruebas pueden ser más de 200)
      await todos({ fuente: 'fee', id: F });
      const a1 = recibidos.filter((x) => x.bz === NA);
      const pc = (bp) => `${(bp / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} %`;
      ok(a1.length === 1 && a1[0].t === 'biz_comision_cambio' && a1[0].o.unaVez === `comision:fee:${F}:${NA}` && a1[0].o.href === `/panel/${NA}/cobros`, `Comisiones: el negocio con tarjeta recibe UN aviso (biz_comision_cambio, una vez por cambio, a Cobros)`);
      ok(a1[0] && a1[0].v.antes === pc(hoy) && a1[0].v.despues === pc(hoy + 150) && /^\d\d\/\d\d\/\d{4}$/.test(a1[0].v.fecha.es) && a1[0].v.tipo.es === 'pedidos de comida' && a1[0].v.donde === '',
        `los datos del aviso: de ${a1[0]?.v.antes} a ${a1[0]?.v.despues}, desde el ${a1[0]?.v.fecha?.es} (${a1[0]?.v.tipo?.es})`);
      ok(!recibidos.some((x) => x.bz === NB || x.bz === NC), 'ninguno al negocio sin tarjeta ni al suspendido');
      ok((await C.query(`select 1 from notif_once where key = $1`, [`comision:fee:${F}:${NA}`])).rowCount === 1, 'queda la marca del negocio (notif_once)');
      const antes = recibidos.length;
      await todos({ fuente: 'fee', id: F }); await todos();
      ok(!recibidos.slice(antes).some((x) => x.bz === NA && x.o.ref?.[1] === `fee:${F}`), 'otra pasada (el acto y el barrido) no lo repite');
      // Márgenes: un cambio anulado no avisa; uno vigente avisa a los negocios de esa ciudad.
      const mv = (await C.query(`select * from margen_vigente($1)`, [X])).rows[0], com = (await C.query(`select margen_comision_hoy($1) as c`, [X])).rows[0].c;
      const regla5 = async () => (await C.query(`insert into margin_rules (city_id, commission_bp, service_bp, service_min_cents, service_max_cents, small_under_cents, small_fee_cents, effective_from, created_by, reason)
        values ($1, $2, $3, $4, $5, $6, $7, now() + interval '30 days', $8::uuid, 'din9dd10: aviso') returning id::text`, [X, com + 100, mv.servicio_bp, mv.servicio_min, mv.servicio_max, mv.pequeno_bajo, mv.pequeno_cargo, adm])).rows[0].id;
      const M1 = await regla5();
      await C.query(`insert into margin_rule_voids (rule_id, city_id, created_by, reason) values ($1::bigint, $2, $3::uuid, 'din9dd10: anulado')`, [M1, X, adm]);
      const antes2 = recibidos.length;
      await todos({ fuente: 'margen', id: M1 });
      ok(recibidos.length === antes2, 'Márgenes: un cambio anulado no avisa a nadie');
      const M2 = await regla5();
      await todos({ fuente: 'margen', id: M2 });
      const a2 = recibidos.slice(antes2).filter((x) => x.bz === NA);
      ok(a2.length === 1 && a2[0].o.unaVez === `comision:margen:${M2}:${NA}` && a2[0].v.donde?.es === ' en tu ciudad', 'Márgenes: el cambio de la comisión de la ciudad avisa UNA vez a su negocio («en tu ciudad»)');
      ok(!recibidos.slice(antes2).some((x) => x.bz === NB || x.bz === NC), 'Márgenes: tampoco al negocio sin tarjeta ni al suspendido');
    } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
  } catch (e) {
    fallas++; console.log('  ✗ ' + (e.stack || e.message).split('\n').slice(0, 4).join(' · '));
  } finally {
    await b.close().catch(() => undefined);
    for (const it of propios) sql(`update items set removed_at = now(), status = 'hidden' where id = ${it}`);
    const [pc, aa] = tarjeta0.split('|');
    if (pc) sql(`update delivery_settings set pay_card = ${pc}, auto_accept = ${aa} where business_id = '${BIZ}'`);
    volverHoras();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${fallas ? 'FALLA' : 'OK'}`);
  process.exit(fallas ? 1 : 0);
})();
