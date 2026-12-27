// BO (11 dic) · Cargo de servicio, pedido pequeño y Márgenes por ciudad (encargo «sf»; docs/diseno/plan/doordash-drive.md §4.11), contra el simulador:
//   A) La librería real contra la base, en una transacción que se deshace (la base de pruebas no se ensucia): LA cuenta de la app (margenes-calculo) es
//      la de la base (margen_cargos) en un barrido de montos; $21.19 → $1.70, $5 → $0.99 + $2, $80 → $4.99, efectivo → $0; la lectura estricta («-5» no
//      es 5 %); nuevoMargen/anularMargen: permiso de dinero, ciudad del rol, motivo, límites duros, «no cambia nada», no pisa a otro, la comisión a 30
//      días, uno programado a la vez y anular; la base comprueba cada pedido (efectivo con cargo, regla que no rige, cargos que no cuadran) y los congela.
//   B) La app servida (teléfono 390 y escritorio 1280): el resumen antes de pagar enseña el cargo y su explicación; pedidos con tarjeta de $21.19, $5 y $80
//      y uno en el local, congelados como dice la regla y dentro del application_fee; el Super Admin cambia el cargo en Planes › Márgenes (ejemplo del
//      servidor, «-5» rechazado, motivo, auditoría, historia): aplica solo a los pedidos NUEVOS (el de antes conserva lo suyo, y una pantalla abierta con
//      el monto viejo no envía); la comisión se programa a 30 días y se anula; Comisiones e Impuestos rechazan «-5»; una devolución total devuelve también
//      el cargo de servicio. Al terminar, la ciudad vuelve a los valores de fábrica (una regla nueva: nada se borra).
// Precondiciones propias: una cuenta nueva con su tarjeta, Sabor Dominicano con su cuenta de cobro simulada, tarjeta y pago en el local (se deja como
// estaba), «Flan de leche» con el precio de cada caso (se deja como estaba). Nada depende de otra prueba. Guardián cargoServicioDelServidor.
const ENT = require('../lib/entorno.cjs');
require('../lib/negocio-nuevo.cjs').sinTopeDePedidos('5705550122'); // lo que Marisol pidió en otras pruebas no cuenta en su tope de hoy (24 dic)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const { cargar } = require('../lib/ts-servidor.cjs');
const { entrarComo, telLibre, abiertoTodoElDia, tarjeta, sql } = require('../lib/negocio-nuevo.cjs');
const RAIZ = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
const B = ENT.B, OUT = ENT.OUT, BIZ = 'sabor-dominicano', ADM = '5705550199', DUENO = '5705550133', CIU = 'hzl';
const CAP = process.env.SF_CAPTURAS || OUT;
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 400)); };
const espera = async (f, v, veces = 60) => { for (let i = 0; i < veces; i++) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
// El resumen se pinta dos veces (teléfono y escritorio, uno oculto): se mira el que se ve.
const uno = async (p, sel) => { for (let i = 0; i < 60; i++) { const x = await vis(p.locator(sel)); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + sel); };
const hay = async (p, sel) => !!(await vis(p.locator(sel)));
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const tel390 = (b) => b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const desk = (b) => b.newContext({ viewport: { width: 1280, height: 900 } });
const shot = (p, nom, full = true) => p.screenshot({ path: path.join(CAP, `din9sf-${nom}.png`), fullPage: full });
const FABRICA = { bp: 800, min: 99, max: 499, bajo: 1200, peq: 200 };

async function parteA() {
  console.log('A · La librería real contra la base (una transacción que se deshace)');
  const K = cargar('apps/web/lib/margenes-calculo.ts');
  // (1) LA cuenta: los casos de BO y la misma que la base en un barrido.
  const F = { bp: FABRICA.bp, min: FABRICA.min, max: FABRICA.max, bajo: FABRICA.bajo, pequeno: FABRICA.peq };
  const ve = (base, t) => { const r = K.cargosDe(F, base, t); return `${r.servicio}|${r.pequeno}`; };
  ok(ve(2119, true) === '170|0', '$21.19 con tarjeta → cargo de servicio $1.70, sin pedido pequeño');
  ok(ve(500, true) === '99|200', '$5 con tarjeta → $0.99 (el mínimo) + $2 de pedido pequeño');
  ok(ve(8000, true) === '499|0', '$80 con tarjeta → $4.99 (el máximo)');
  ok(ve(2119, false) === '0|0' && ve(500, false) === '0|0', 'en efectivo o en el local → $0 y $0');
  ok(ve(1199, true) === '99|200' && ve(1200, true) === '99|0' && ve(1237, true) === '99|0' && ve(1238, true) === '99|0' && ve(6238, true) === '499|0', 'los bordes: el pequeño bajo $12 (no en $12), el mínimo y el máximo');
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  try {
    const montos = [0, 1, 6, 7, 99, 100, 1199, 1200, 1236, 1237, 1238, 1243, 6237, 6238, 6250, 9999, 20000, 123456];
    for (let i = 0; i < 120; i++) montos.push(Math.floor(Math.random() * 15000));
    const S = (await C.query(`select b, (margen_cargos(800, 99, 499, 1200, 200, b, true)).servicio as s, (margen_cargos(800, 99, 499, 1200, 200, b, true)).pequeno as p,
                                        (margen_cargos(800, 99, 499, 1200, 200, b, false)).servicio as e from unnest($1::int[]) b`, [montos])).rows;
    ok(S.every((r) => `${r.s}|${r.p}` === ve(r.b, true) && r.e === 0), `la cuenta de la app es la de la base en ${S.length} montos (con tarjeta y en efectivo)`);
    const L = cargar('apps/web/lib/margenes-calculo.ts');
    const no = ['-5', '5.001', '1e3', '5 %', '', ' ', '+5', '5,555', '0x10', '.5', '5.', 'NaN', '$-1'];
    ok(no.every((t) => L.centesimasDeTexto(t) === null) && L.centesimasDeTexto('$-1', { dinero: true }) === null, 'lectura estricta: «-5», «5.001», «1e3», «5 %», vacío… no son un porcentaje');
    ok(L.centesimasDeTexto('8') === 800 && L.centesimasDeTexto('8.5') === 850 && L.centesimasDeTexto('8,5') === 850 && L.centesimasDeTexto('0') === 0 && L.centesimasDeTexto(' 10 ') === 1000 && L.centesimasDeTexto('$4.99', { dinero: true }) === 499 && L.centesimasDeTexto('$4.99') === null,
      'lectura estricta: «8» → 800, «8.5» → 850, «0» → 0, «$4.99» → 499 solo en dinero');

    // (2) Márgenes con la librería real, en una transacción que se deshace.
    await C.query('begin');
    let sp = 0;
    const suelta = async (...a) => { const s = `q${++sp}`; await C.query(`savepoint ${s}`); try { const r = await C.query(...a); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
    const base = { db: () => ({ query: suelta }), tx: async (f) => { const s = `s${++sp}`; await C.query(`savepoint ${s}`); try { const r = await f(C); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } } };
    class ErrorStripe extends Error {}
    const PS = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': base, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
      '../tiendas/revision': { pagoBloqueado: async () => null } });
    const auditados = [];
    const M = cargar('apps/web/lib/margenes.ts', { './db': base, './admin': { auditar: async (_c, a) => { auditados.push(a); } }, './pagos/pasarela': PS });
    const adm = (await C.query(`select id from users where phone = '+1${ADM}'`)).rows[0].id;
    const S1 = { id: adm, puede: () => true, cities: [], ciudadesRol: [] };
    // La ciudad, de fábrica dentro de la transacción (la base de pruebas pudo quedar con otra regla).
    const com = (await C.query(`select margen_comision_hoy($1) as c`, [CIU])).rows[0].c;
    await C.query(`insert into margin_rule_voids (rule_id, city_id, created_by, reason) select r.id, r.city_id, $2::uuid, 'din9sf: limpia lo programado' from margin_rules r
                    where r.city_id = $1 and r.effective_from > now() and not exists (select 1 from margin_rule_voids v where v.rule_id = r.id)`, [CIU, adm]);
    await C.query(`insert into margin_rules (city_id, commission_bp, service_bp, service_min_cents, service_max_cents, small_under_cents, small_fee_cents, created_by, reason)
                    values ($1, $2, 800, 99, 499, 1200, 200, $3::uuid, 'din9sf: de fábrica')`, [CIU, com, adm]);
    const V0 = await M.margenesParaEditar(S1, CIU);
    ok(V0 && V0.vigente.servicioBp === 800 && V0.vigente.comisionBp === com, `la vista: lo que rige (cargo 8 %, comisión ${com / 100} %)`);
    const E = V0.ejemplo;
    ok(E.subtotal === 2119 && E.servicio === 170 && E.pequeno === 0 && E.total === 2289 && E.comision === Math.floor((2119 * com + 5000) / 10000) && E.stripe === Math.round(2289 * 0.029) + 30 && E.queda === E.comision + E.servicio - E.stripe,
      `el ejemplo del servidor: $21.19 → comisión ${E.comision}¢ + cargo 170¢ − Stripe ${E.stripe}¢ = ${E.queda}¢`);
    const v = { ...V0.vigente }, R0 = V0.vigente.id;
    const conS = (x) => ({ comisionBp: x.comisionBp, servicioBp: x.servicioBp, servicioMin: x.servicioMin, servicioMax: x.servicioMax, pequenoBajo: x.pequenoBajo, pequenoCargo: x.pequenoCargo });
    const nuevo = (o, motivo = 'Cambio de prueba', s = S1, vista = R0) => M.nuevoMargen(s, CIU, { ...conS(v), ...o }, motivo, vista);
    let r = await nuevo({ servicioBp: 1000 }, 'Cambio', { ...S1, puede: (a) => a === 'plan' });
    ok(!r.ok && /permiso de dinero/.test(r.msg.es) && /money permission/.test(r.msg.en), 'sin el permiso de dinero (Transacciones › aprobar) no se cambia (ES/EN)');
    r = await nuevo({ servicioBp: 1000 }, 'Cambio', { ...S1, ciudadesRol: ['rdg'] });
    ok(!r.ok && /no es de tu rol/.test(r.msg.es), 'una ciudad que no es del rol no se cambia');
    r = await nuevo({ servicioBp: 1000 }, '  ​ ');
    ok(!r.ok && /por qué/.test(r.msg.es), 'sin motivo (o con solo espacios e invisibles) no se guarda');
    for (const [o, m] of [[{ servicioBp: 1501 }, 'cargo de más de 15 %'], [{ comisionBp: 3001 }, 'comisión de más de 30 %'], [{ servicioMin: 600 }, 'mínimo mayor que el máximo'], [{ servicioBp: 8.5 }, 'más de dos decimales'], [{ pequenoCargo: -1 }, 'un monto negativo']]) {
      r = await nuevo(o);
      ok(!r.ok, `límite duro: ${m} → no se guarda`);
    }
    let dura = 0; try { await C.query('savepoint d'); await C.query(`insert into margin_rules (city_id, commission_bp, service_bp, service_min_cents, service_max_cents, small_under_cents, small_fee_cents, created_by, reason) values ($1, $2, 1600, 99, 499, 1200, 200, $3::uuid, 'directo')`, [CIU, com, adm]); } catch { dura++; } await C.query('rollback to savepoint d');
    try { await C.query('savepoint d'); await C.query(`insert into margin_rules (city_id, commission_bp, service_bp, service_min_cents, service_max_cents, small_under_cents, small_fee_cents, created_by, reason) values ($1, $2, 800, 600, 499, 1200, 200, $3::uuid, 'directo')`, [CIU, com, adm]); } catch { dura++; } await C.query('rollback to savepoint d');
    ok(dura === 2, 'la base también los rechaza (cargo de 16 %, mínimo mayor que el máximo)');
    r = await nuevo({});
    ok(!r.ok && /no cambia nada/.test(r.msg.es), '«Eso es lo que ya vale: no cambia nada»');
    // Un pedido con la regla de hoy, antes del cambio.
    const uid = (await C.query(`select id from users where phone = '+15705550122'`)).rows[0].id;
    const pedido = async (svc, peq, regla, pay = 'app', kind = 'order', sub = 2119, total = sub + (svc ?? 0) + (peq ?? 0)) => (await suelta(
      `insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, subtotal_cents, service_fee_cents, small_order_fee_cents, margin_rule_id, total_cents)
       values ('SF' || floor(random() * 1e9)::text, $1, $2, $3, $4::uuid, $5, gen_random_uuid(), $6, $7, $8, $9::bigint, $10) returning id::text`, [kind, CIU, BIZ, uid, pay, sub, svc, peq, regla, total])).rows[0].id;
    const cae = async (f) => { try { await f(); return ''; } catch (e) { return e.hint || e.message; } };
    const P1 = await pedido(170, 0, R0);
    ok(!!P1, 'la base acepta un pedido con tarjeta con la regla de hoy y su cuenta ($1.70)');
    ok(/cargo_servicio/.test(await cae(() => pedido(170, 0, R0, 'local'))), 'la base rechaza un cargo de servicio en un pedido en el local');
    ok(/cargo_servicio/.test(await cae(() => pedido(169, 0, R0))) && /cargo_servicio/.test(await cae(() => pedido(170, 200, R0))), 'la base rechaza cargos que no cuadran con la regla');
    ok(/cargo_servicio/.test(await cae(() => pedido(0, 0, R0, 'app', 'appointment'))), 'la base rechaza una regla de cargos en una cita');
    // B1 · El código que cobra NOMBRA los cargos: con tarjeta van siempre la regla vigente y sus montos exactos, y el total los lleva.
    ok(/cargo_servicio_regla/.test(await cae(() => pedido(0, 0, null))), 'B1 · la base rechaza un pedido con tarjeta «sin regla y sin cargos» cuando la regla de la ciudad los cobra');
    ok(/cargo_servicio/.test(await cae(() => pedido(0, 0, R0))), 'B1 · y con la regla pero sin sus montos');
    ok(/cargo_servicio/.test(await cae(() => pedido(170, 0, R0, 'app', 'order', 2119, 2119))), 'B1 · y un total que no lleva los cargos congelados');
    ok(/cargo_servicio/.test(await cae(() => pedido(0, 0, R0, 'local'))), 'B1 · en el local, ni cargos ni regla');
    ok(/cargo_servicio/.test(await cae(() => pedido(null, 0, R0))), 'B1 · los dos montos o ninguno');
    const viejo = (await suelta(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, subtotal_cents, total_cents)
       values ('SF' || floor(random() * 1e9)::text, 'order', $1, $2, $3::uuid, 'app', gen_random_uuid(), 2119, 2119) returning service_fee_cents || '|' || small_order_fee_cents || '|' || coalesce(margin_rule_id::text, '-') as x`, [CIU, BIZ, uid])).rows[0].x;
    ok(viejo === '0|0|-', 'B1 · un INSERT que no nombra los cargos (código que no cobra: la app anterior, la semilla) queda en $0, $0 y sin regla');
    ok(!K.reglaVistaVale(undefined, null) && !K.reglaVistaVale(undefined, R0) && !K.reglaVistaVale(Number(R0), R0) && !K.reglaVistaVale(R0, null) && !K.reglaVistaVale(null, R0)
      && K.reglaVistaVale(null, null) && K.reglaVistaVale(R0, R0), 'B1 · la regla vista: ausente, de otro tipo o distinta no vale; solo la exacta (o null = la de fábrica si es la que rige)');
    // El cambio del cargo: rige ya, para los pedidos NUEVOS.
    r = await nuevo({ servicioBp: 1000 }, 'Ajuste por costos de Stripe.');
    ok(r.ok && !r.programada, 'cambiar el cargo de servicio a 10 % rige desde ahora');
    const R1 = r.id;
    // 9dd-10 (regla 8) · El tope de DoorDash no es de Márgenes: lo que mande la pantalla se ignora y la regla nueva copia la columna sin uso de la anterior.
    ok((await C.query(`select (select drive_cap_cents from margin_rules where id = $1) = (select drive_cap_cents from margin_rules where id = $2) as c`, [R1, R0])).rows[0].c, 'la regla nueva copia drive_cap_cents de la anterior (sin uso: el tope de DoorDash es de Repartidores › DoorDash)');
    ok(auditados.some((a) => a.action === 'margen.nuevo' && a.reason === 'Ajuste por costos de Stripe.' && a.city === CIU && a.actor === adm && a.after.servicioBp === 1000 && a.before.servicioBp === 800), 'auditado: quién, la ciudad, antes, después y el motivo');
    const RC = await M.reglaCargos(C, CIU);
    ok(RC.regla === R1 && RC.bp === 1000 && K.cargosDe(RC, 2119, true).servicio === 212, 'la regla que se congela en los pedidos nuevos: 10 % ($21.19 → $2.12)');
    ok(/cargo_servicio_regla/.test(await cae(() => pedido(170, 0, R0))), 'un pedido nuevo con la regla de antes ya no entra (la base exige la que rige)');
    ok(!!(await pedido(212, 0, R1)), 'el pedido nuevo entra con la regla nueva ($2.12)');
    ok((await C.query(`select service_fee_cents || '|' || margin_rule_id from operations where id = $1`, [P1])).rows[0]['?column?'] === `170|${R0}`, 'el pedido de antes conserva su cargo y su regla');
    ok(/cargo_servicio/.test(await cae(() => suelta(`update operations set service_fee_cents = 212 where id = $1`, [P1]))), 'y no se le puede cambiar (congelado)');
    r = await nuevo({ servicioBp: 900 }, 'Otro cambio', S1, R0);
    ok(!r.ok && /mientras los editabas/.test(r.msg.es), 'con la pantalla vieja (otra regla a la vista) no se pisa el cambio de otro');
    // La comisión: a 30 días; uno programado a la vez; se anula.
    v.servicioBp = 1000;
    r = await nuevo({ comisionBp: com + 200 }, 'Lo decidió el fundador.', S1, R1);
    const prog = r.ok ? (await C.query(`select effective_from > now() + interval '29 days' as a from margin_rules where id = $1`, [r.id])).rows[0].a : false;
    ok(r.ok && r.programada && prog, 'un cambio de la comisión se programa a 30 días');
    const R2 = r.id;
    ok((await M.reglaCargos(C, CIU)).regla === R1, 'mientras tanto, rige lo de antes');
    r = await nuevo({ servicioBp: 900 }, 'Otro', S1, R1);
    ok(!r.ok && /cambio programado/.test(r.msg.es), 'con un cambio programado no entra otro');
    let a = await M.anularMargen(S1, CIU, R1, 'No va');
    ok(!a.ok && /ya rige/.test(a.msg.es), 'lo que ya rige no se anula');
    a = await M.anularMargen({ ...S1, puede: (x) => x === 'plan' }, CIU, R2, 'No va');
    ok(!a.ok, 'anular también pide el permiso de dinero');
    a = await M.anularMargen(S1, CIU, R2, 'Se programó por error.');
    ok(a.ok && auditados.some((x) => x.action === 'margen.anular' && x.reason === 'Se programó por error.'), 'anular el programado, con motivo y auditado');
    a = await M.anularMargen(S1, CIU, R2, 'Otra vez');
    ok(!a.ok && /ya estaba anulado/.test(a.msg.es), 'anular dos veces no escribe nada');
    const V2 = await M.margenesParaEditar(S1, CIU);
    ok(V2.programada === null && V2.historial.some((h) => h.id === R2 && h.anulada) && V2.historial.some((h) => h.id === R1 && h.rige), 'la historia: el vigente RIGE y el programado ANULADO');
    let edit = ''; try { await C.query('savepoint e'); await C.query(`update margin_rules set service_bp = 1 where id = $1`, [R1]); } catch (e) { edit = e.message; } await C.query('rollback to savepoint e');
    ok(!!edit, 'las reglas no se editan (solo inserción)');
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end();
  }
}

(async () => {
  await parteA();
  console.log('\nB · La app servida');
  fs.mkdirSync(CAP, { recursive: true });
  // ── Precondiciones propias ──
  sql(`insert into platform_config (key, value, note, updated_by) values ('entorno', '"pruebas"'::jsonb, 'Sandbox (din9sf)', 'semilla') on conflict (key) do update set value = excluded.value`);
  const antesDs = sql(`select pickup || '|' || pay_card || '|' || pay_cash_pickup || '|' || auto_accept from delivery_settings where business_id = '${BIZ}'`).split('|');
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${BIZ}', 'acct_sim_${BIZ}', 'enabled', true, true, true)
       on conflict (business_id) do update set status = 'enabled', charges_enabled = true, payouts_enabled = true, simulated = true, payouts_paused = false`);
  sql(`update delivery_settings set pickup = true, pay_card = true, pay_cash_pickup = true, auto_accept = false where business_id = '${BIZ}'`);
  const volverHoras = abiertoTodoElDia(BIZ);
  sql(`update menu_settings set pause_until = null where business_id = '${BIZ}'`);
  const ITEM = sql(`select id from items where business_id = '${BIZ}' and name->>'es' = 'Flan de leche' and removed_at is null limit 1`);
  const antesItem = sql(`select price_cents || '|' || tax_pct from items where id = ${ITEM}`).split('|');
  sql(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null, tax_pct = 6 where id = ${ITEM}`);
  const precio = (c) => sql(`update items set price_cents = ${c} where id = ${ITEM}`);
  const adm = sql(`select id from users where phone = '+1${ADM}'`);
  // La ciudad, de fábrica (la base de pruebas pudo quedar con otra regla): lo programado se anula y, si hace falta, una regla nueva con lo de fábrica.
  const deFabrica = (motivo) => {
    sql(`insert into margin_rule_voids (rule_id, city_id, created_by, reason) select r.id, r.city_id, '${adm}', '${motivo}' from margin_rules r
          where r.city_id = '${CIU}' and r.effective_from > now() and not exists (select 1 from margin_rule_voids v where v.rule_id = r.id)`);
    const v = sql(`select coalesce(servicio_bp || '|' || servicio_min || '|' || servicio_max || '|' || pequeno_bajo || '|' || pequeno_cargo, '') from margen_vigente('${CIU}')`);
    if (v !== '800|99|499|1200|200') sql(`insert into margin_rules (city_id, commission_bp, service_bp, service_min_cents, service_max_cents, small_under_cents, small_fee_cents, created_by, reason)
          values ('${CIU}', margen_comision_hoy('${CIU}'), 800, 99, 499, 1200, 200, '${adm}', '${motivo}')`);
  };
  deFabrica('din9sf: empieza de fábrica');
  const COM = Number(sql(`select margen_comision_hoy('${CIU}')`));
  const VEC = telLibre();
  const b = await chromium.launch();
  const err = [];
  const mirar = (p, tag) => p.on('pageerror', (e) => err.push(`${tag} ${e.message}`));
  const op = (num) => sql(`select o.service_fee_cents || '|' || o.small_order_fee_cents || '|' || coalesce(o.margin_rule_id::text, '-') || '|' || o.total_cents || '|' || o.pay_mode from operations o where o.number = '${num}'`);
  const cobro = (num) => sql(`select coalesce((select p.status || '|' || p.amount_cents || '|' || p.fee_cents || '|' || p.service_cents || '|' || p.refunded_cents from payments p join operations o on o.id = p.operation_id where o.number = '${num}' order by p.id limit 1), '-')`);
  const regla = () => sql(`select coalesce(regla_id::text, '-') from margen_vigente('${CIU}')`);
  try {
    const cm = await tel390(b), m = await cm.newPage(); mirar(m, 'vecino');
    await entrarComo(m, VEC, { nombre: 'Sara', apellido: 'Efe' });
    tarjeta(VEC);
    const alCheckout = async (p, c, pagar = 'card') => {
      precio(c);
      await p.goto(B + '/n/' + BIZ);
      await p.evaluate((it) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ 'sabor-dominicano': { at: Date.now(), lines: [{ id: it, ch: {}, q: 1, nt: '', k: {} }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ 'sabor-dominicano': 'pickup' })); }, ITEM);
      await p.goto(B + '/n/' + BIZ + '/pagar'); await p.getByText(/Retenemos|Se cobran|Pagas en el local/).first().waitFor();
      await clic(p.getByRole('tab', { name: pagar === 'card' ? 'Tarjeta' : 'Pagas en el local' }));
    };
    const enviar = async (p) => { const x = p.locator('[data-screen-label="Checkout · barra"]').getByText(/Enviar pedido/); if (await x.count()) { await x.waitFor({ timeout: 15000 }); await x.click(); } else await clic(p.getByText(/Enviar pedido/)); };
    const enviado = async (p) => { try { await p.waitForURL(/\/pedido\/\d+$/, { timeout: 20000 }); } catch { throw new Error('no se envió · la página dice: ' + (await texto(p)).slice(0, 600)); } return p.url().split('/').pop(); };
    const tax = (c) => Math.round(c * 0.06);

    // ── 1 · $21.19 con tarjeta (teléfono 390) ──
    console.log('1 · El resumen antes de pagar: $21.19 con tarjeta');
    await alCheckout(m, 2119);
    const fila = await uno(m, '[data-cargo-servicio]');
    ok(/Cargo de servicio/.test(await fila.innerText()) && /\$1\.70/.test(await fila.innerText()), 'el resumen enseña «Cargo de servicio $1.70»');
    ok(!(await hay(m, '[data-pedido-pequeno]')), 'sin pedido pequeño ($21.19 pasa de $12)');
    const T1 = 2119 + tax(2119) + 170;
    ok((await texto(m)).includes(`$${(T1 / 100).toFixed(2)}`), `el total incluye el cargo ($${(T1 / 100).toFixed(2)})`);
    await clic(fila.getByRole('button'));
    const info = await uno(m, '[data-cargos-info]');
    ok(/de To.Latino \(no del negocio\)/.test(await info.innerText()) && /8 %/.test(await info.innerText()) && /\$0\.99/.test(await info.innerText()) && /\$4\.99/.test(await info.innerText()), 'la explicación: de To\'Latino, 8 %, entre $0.99 y $4.99, solo con tarjeta');
    await shot(m, 'checkout-390');
    const cd = await desk(b), md = await cd.newPage(); mirar(md, 'vecino-escritorio');
    await entrarComo(md, VEC);
    await alCheckout(md, 2119);
    await (await uno(md, '[data-cargo-servicio]')).getByRole('button').click();
    await uno(md, '[data-cargos-info]');
    await shot(md, 'checkout-1280');
    await cd.close();
    // B1 · Una pantalla vieja (el JS de antes en caché) no manda qué regla vio: el servidor no lo envía, no retiene nada y la pantalla se pone al día.
    const mios = () => sql(`select count(*) from operations where user_id = (select id from users where phone = '+1${VEC}')`);
    const intentos = () => sql(`select count(*) from sim_intents`);
    const sinRegla = async (p) => { let n = 0; await p.route('**/*', async (rt, rq) => {
      if (rq.method() === 'POST' && rq.headers()['next-action'] && /"regla"/.test(rq.postData() || '')) {
        const j = JSON.parse(rq.postData()); for (const x of Array.isArray(j) ? j : [j]) if (x && typeof x === 'object') delete x.regla; n++; return rt.continue({ postData: JSON.stringify(j) }); }
      return rt.continue(); }); return () => n; };
    const quito = await sinRegla(m), o0 = mios(), i0 = intentos();
    await enviar(m);
    await m.getByText(/El cargo de servicio cambió/).first().waitFor({ timeout: 20000 });
    ok(quito() >= 1 && mios() === o0 && intentos() === i0, 'B1 · pedido de comida sin la regla vista (pantalla vieja): «El cargo de servicio cambió», ni pedido ni retención');
    await m.unroute('**/*');
    await (await uno(m, '[data-cargo-servicio]')).waitFor();
    await enviar(m);
    const N1 = await enviado(m);
    const R0 = regla();
    ok(op(N1) === `170|0|${R0}|${T1}|app`, `pedido #${N1}: el cargo de $1.70 congelado con la regla que rige`);
    ok(cobro(N1) === `held|${T1}|${Math.floor((2119 * COM + 5000) / 10000) + 170}|170|0`, 'el cobro: retiene el total; el application_fee = comisión + cargo; la parte del cliente para To\'Latino, aparte');
    await m.getByText(/Cargo de servicio/).first().waitFor();
    ok(/Cargo de servicio \$1\.70/.test(await texto(m)), 'Tu pedido enseña la línea del cargo');
    await shot(m, 'pedido-390');

    // ── 2 · $5 y $80 con tarjeta; $21.19 en el local ──
    console.log('2 · $5 (mínimo + pedido pequeño), $80 (máximo) y en el local ($0)');
    await alCheckout(m, 500);
    const peq = await uno(m, '[data-pedido-pequeno]');
    ok(/\$0\.99/.test(await (await uno(m, '[data-cargo-servicio]')).innerText()) && /Pedido pequeño/.test(await peq.innerText()) && /\$2/.test(await peq.innerText()), '$5: cargo $0.99 y pedido pequeño $2');
    await shot(m, 'checkout-pequeno-390', false);
    await enviar(m);
    const N2 = await enviado(m);
    ok(op(N2) === `99|200|${R0}|${500 + tax(500) + 299}|app` && cobro(N2).split('|')[3] === '299', `pedido #${N2}: $0.99 + $2 congelados y en el application_fee`);
    await alCheckout(m, 8000);
    ok(/\$4\.99/.test(await (await uno(m, '[data-cargo-servicio]')).innerText()), '$80: cargo $4.99 (el máximo)');
    await enviar(m);
    const N3 = await enviado(m);
    ok(op(N3) === `499|0|${R0}|${8000 + tax(8000) + 499}|app`, `pedido #${N3}: $4.99 congelado`);
    // Tope de 3 pedidos esperando respuesta: estos dos ya se miraron; vencen (lo retenido se suelta solo).
    sql(`update operations set respond_by = now() - interval '1 minute' where number in ('${N2}', '${N3}')`);
    await alCheckout(m, 2119, 'local');
    const sinCargo = `$${((2119 + tax(2119)) / 100).toFixed(2)}`;
    for (let i = 0; i < 40 && !(await texto(m)).includes(`Enviar pedido · ${sinCargo}`); i++) await m.waitForTimeout(250);
    ok((await texto(m)).includes(`Enviar pedido · ${sinCargo}`), `en el local el total es sin cargos (${sinCargo})`);
    ok(!(await hay(m, '[data-cargo-servicio]')) && !(await hay(m, '[data-pedido-pequeno]')), 'pagando en el local no hay cargo de servicio ni pedido pequeño');
    await enviar(m);
    const N4 = await enviado(m);
    ok(op(N4) === `0|0|-|${2119 + tax(2119)}|local` && cobro(N4) === '-', `pedido #${N4} en el local: $0 de cargos y ningún cobro con tarjeta`);

    // ── 2b · Mercado (B1): sin la regla vista no se envía ni se retiene; con ella, los cargos congelados ──
    console.log('2b · Mercado: pantalla vieja sin la regla → no se cobra');
    const MK = 'supermercado-la-cosecha', volverMk = abiertoTodoElDia(MK);
    try {
      sql(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where business_id = '${MK}'`);
      const arroz = sql(`select id from items where business_id = '${MK}' and name->>'es' = 'Arroz 10 lb' and removed_at is null limit 1`);
      const alMercado = async () => {
        await m.goto(B + `/n/${MK}`); await m.evaluate(([bz, l]) => localStorage.setItem('tl-mercado', JSON.stringify({ biz: bz, lines: l })), [MK, [{ item: arroz, q: 1, o: null }]]);
        await m.goto(B + `/n/${MK}/mercado`); await m.getByText('1 · Tu pedido').first().waitFor();
        if (!(await m.locator('[role="radiogroup"][aria-label="Hora"] [role="radio"]:not([disabled])').count())) await clic(m.getByRole('button', { name: 'Mañana', exact: true }));
        await clic(m.locator('[role="radiogroup"][aria-label="Hora"] [role="radio"]:not([disabled])').first());
      };
      await alMercado();
      await uno(m, '[data-cargos-info]'); ok(/Cargo de servicio/.test(await texto(m)), 'el mercado enseña el cargo de servicio y su explicación antes de enviar');
      const q2 = await sinRegla(m), o1 = mios(), i1 = intentos();
      await clic(m.getByRole('button', { name: 'Enviar pedido' }));
      await m.getByText(/El cargo de servicio cambió/).first().waitFor({ timeout: 20000 });
      ok(q2() >= 1 && mios() === o1 && intentos() === i1, 'B1 · pedido del mercado sin la regla vista: «El cargo de servicio cambió», ni pedido ni retención');
      await m.unroute('**/*');
      await alMercado();
      await clic(m.getByRole('button', { name: 'Enviar pedido' })); await m.waitForURL(/\/mercado\/M-\d+/, { timeout: 20000 });
      const NM = m.url().match(/M-\d+/)[0], sm = Number(sql(`select subtotal_cents from operations where number = '${NM}'`));
      const km = { s: Math.min(499, Math.max(99, Math.floor((sm * 800 + 5000) / 10000))), p: sm < 1200 ? 200 : 0 };
      ok(op(NM).startsWith(`${km.s}|${km.p}|${R0}|`) && cobro(NM).split('|')[3] === String(km.s + km.p), `con la regla vista entra: ${NM} congela $${(km.s / 100).toFixed(2)}${km.p ? ' + $2' : ''} y va en el application_fee`);
      sql(`update operations set respond_by = now() - interval '1 minute' where number = '${NM}'`);
    } finally { volverMk(); }

    // ── 3 · Super Admin › Planes › Márgenes ──
    console.log('3 · Márgenes: el ejemplo del servidor, «-5», guardar con motivo y solo para los pedidos nuevos');
    const cm2 = await tel390(b), m2 = await cm2.newPage(); mirar(m2, 'vecino-2');
    await entrarComo(m2, VEC);
    await alCheckout(m2, 2119);
    ok(/\$1\.70/.test(await (await uno(m2, '[data-cargo-servicio]')).innerText()), 'otra pantalla abierta con el cargo de antes ($1.70)');
    const ca = await desk(b), a = await ca.newPage(); mirar(a, 'admin');
    await entrarComo(a, ADM);
    await a.goto(B + `/admin/planes?tab=mar&ciudad=${CIU}`);
    await a.locator(`[data-margenes="${CIU}"]`).waitFor();
    let t = await texto(a);
    ok(/LO QUE RIGE AHORA/.test(t) && /8 % · \$0\.99–\$4\.99/.test(t) && /\$2 bajo \$12/.test(t) && /EJEMPLO · PEDIDO DE \$21\.19 CON TARJETA/.test(t), 'lo que rige (8 % · $0.99–$4.99, $2 bajo $12) y el ejemplo de $21.19');
    ok(/HISTORIA/.test(t), 'la historia de la ciudad');
    await shot(a, 'margenes-1280');
    const campo = (k) => a.getByLabel(k, { exact: true });
    await campo('COMISIÓN AL NEGOCIO (0 A 30)').fill('-5');
    await clic(a.getByText('Calcular el ejemplo', { exact: true }));
    await a.getByText(/Revisa la comisión/).first().waitFor();
    ok(true, '«-5» en la comisión: «Revisa la comisión…» (no se lee como 5 %)');
    await campo('COMISIÓN AL NEGOCIO (0 A 30)').fill(String(COM / 100));
    await campo('CARGO DE SERVICIO (0 A 15)').fill('10');
    await clic(a.getByText('Calcular el ejemplo', { exact: true }));
    for (let i = 0; i < 40 && !/CARGO DE SERVICIO \$2\.12/.test(await texto(a)); i++) await a.waitForTimeout(250);
    ok(/CARGO DE SERVICIO \$2\.12/.test(await texto(a)), 'el ejemplo lo recalcula el servidor con 10 %: cargo $2.12');
    await clic(a.getByText('Guardar…', { exact: true }));
    await a.getByPlaceholder('Queda en la auditoría con tu nombre.').fill('Ajuste por costos de Stripe (din9sf).');
    await clic(a.getByRole('button', { name: 'Guardar', exact: true }));
    await a.getByText(/Guardado: rige desde/).first().waitFor();
    const R1 = regla();
    ok(R1 !== R0 && sql(`select service_bp || '|' || reason from margin_rules where id = ${R1}`) === '1000|Ajuste por costos de Stripe (din9sf).', 'guardado: una regla nueva con 10 % y su motivo; rige ya');
    ok(sql(`select count(*) from audit_entries where action = 'margen.nuevo' and target_id = '${R1}' and reason = 'Ajuste por costos de Stripe (din9sf).'`) === '1', 'auditado con el motivo');
    await a.getByText('RIGE', { exact: true }).first().waitFor();
    ok(/10 % · \$0\.99–\$4\.99/.test(await texto(a)), 'lo que rige ahora: 10 %');
    // La pantalla abierta con el monto viejo no envía; la nueva sí, con el cargo nuevo. El pedido de antes conserva el suyo.
    const antes2 = sql(`select count(*) from operations where user_id = (select id from users where phone = '+1${VEC}')`);
    await enviar(m2);
    await m2.getByText(/El cargo de servicio cambió/).first().waitFor({ timeout: 15000 });
    ok(sql(`select count(*) from operations where user_id = (select id from users where phone = '+1${VEC}')`) === antes2, 'la pantalla con el cargo de antes no envía: «El cargo de servicio cambió. Revisa el total»');
    for (let i = 0; i < 40 && !/\$2\.12/.test(await (await vis(m2.locator('[data-cargo-servicio]')))?.innerText().catch(() => '') ?? ''); i++) await m2.waitForTimeout(250);
    ok(/\$2\.12/.test(await (await uno(m2, '[data-cargo-servicio]')).innerText()), 'y se pone al día sola: ahora enseña $2.12');
    await enviar(m2);
    const N5 = await enviado(m2);
    ok(op(N5) === `212|0|${R1}|${2119 + tax(2119) + 212}|app`, `el pedido nuevo #${N5}: $2.12 con la regla nueva`);
    ok(op(N1) === `170|0|${R0}|${T1}|app`, `el pedido de antes #${N1} conserva su $1.70`);
    await cm2.close();
    // En el teléfono también (Márgenes a 390).
    const ca3 = await tel390(b), a3 = await ca3.newPage(); mirar(a3, 'admin-390');
    await entrarComo(a3, ADM);
    await a3.goto(B + `/admin/planes?tab=mar&ciudad=${CIU}`);
    await a3.locator(`[data-margenes="${CIU}"]`).waitFor();
    await shot(a3, 'margenes-390');
    await ca3.close();
    // La comisión: a 30 días, y se anula.
    await campo('COMISIÓN AL NEGOCIO (0 A 30)').fill(String((COM + 200) / 100));
    await clic(a.getByText('Guardar…', { exact: true }));
    await a.getByPlaceholder('Queda en la auditoría con tu nombre.').fill('Lo decidió el fundador (din9sf).');
    await clic(a.getByRole('button', { name: 'Guardar', exact: true }));
    await a.getByText(/Programado: rige desde/).first().waitFor();
    const R2 = sql(`select id from margin_rules where city_id = '${CIU}' and effective_from > now() + interval '29 days' order by id desc limit 1`);
    ok(!!R2 && regla() === R1, 'la comisión se programa a 30 días; mientras, rige lo de antes');
    await a.getByText('CAMBIO PROGRAMADO').first().waitFor();
    await shot(a, 'margenes-programado-1280');
    await clic(a.getByText('Anular', { exact: true }));
    await a.getByPlaceholder('Queda en la auditoría con tu nombre.').fill('Se programó por error (din9sf).');
    await clic(a.getByRole('button', { name: 'Anular', exact: true }));
    await a.getByText(/Cambio programado anulado/).first().waitFor();
    ok(sql(`select count(*) from margin_rule_voids where rule_id = ${R2}`) === '1' && sql(`select count(*) from audit_entries where action = 'margen.anular' and target_id = '${R2}'`) === '1', 'anulado, con motivo y auditado');
    await a.getByText('ANULADO', { exact: true }).first().waitFor();
    ok(true, 'la historia lo enseña ANULADO');

    // ── 4 · Comisiones e Impuestos: «-5» ya no es 5 % ──
    console.log('4 · Planes › Comisiones e Impuestos rechazan «-5»');
    const fees0 = sql(`select count(*) from fee_rules`), tax0 = sql(`select count(*) from tax_rules`);
    await a.goto(B + '/admin/planes?tab=fees');
    await clic(a.getByText('Programar cambio', { exact: true }));
    await a.getByLabel('PORCENTAJE (0 A 30)', { exact: true }).fill('-5');
    await a.getByPlaceholder('Queda en la auditoría con tu nombre.').fill('Prueba de «-5» (din9sf).');
    await clic(a.getByRole('button', { name: 'Programar', exact: true }));
    await a.getByText(/La comisión va de 0 a 30 %, con dos decimales/).first().waitFor();
    ok(sql(`select count(*) from fee_rules`) === fees0, 'Comisiones: «-5» → «La comisión va de 0 a 30 %…» y no se programa nada');
    await a.goto(B + '/admin/planes?tab=tax');
    await clic(a.getByText('Programar cambio', { exact: true }));
    await clic(a.getByText(/· desde ahora$/).first());
    await a.getByLabel('PORCENTAJE (0 A 20)', { exact: true }).fill('-5');
    await a.getByPlaceholder('Queda en la auditoría con tu nombre.').fill('Prueba de «-5» (din9sf).');
    await clic(a.getByRole('button', { name: 'Programar', exact: true }));
    await a.getByText(/El impuesto va de 0 a 20 %, con dos decimales/).first().waitFor();
    ok(sql(`select count(*) from tax_rules`) === tax0, 'Impuestos: «-5» → «El impuesto va de 0 a 20 %…» y no se programa nada');

    // ── 5 · Devolución total: vuelve también el cargo de servicio ──
    console.log('5 · El negocio acepta, el Super Admin devuelve todo: vuelve también el cargo');
    const cn = await desk(b), d = await cn.newPage(); mirar(d, 'panel');
    await entrarComo(d, DUENO);
    await d.goto(B + `/panel/${BIZ}/hoy?det=ped:${N1}`); await d.getByText(/Pagó con tarjeta/).first().waitFor();
    ok(/cargo de servicio del cliente \$1\.70 \(de To.Latino, no es tuyo\)/.test(await texto(d)), 'el panel enseña el total del cliente y que el cargo no es del negocio');
    await shot(d, 'panel-pedido-1280', false);
    await clic(d.locator('aside[data-screen-label="Panel v2 · detalle"]').getByText('Aceptar', { exact: true }));
    ok(await espera(() => cobro(N1).split('|')[0], 'captured') === 'captured', 'aceptado → cobrado');
    await a.goto(B + '/admin/transacciones?q=' + N1); await a.getByText(/COBRADO/).first().waitFor();
    ok(/cargo de servicio \$1\.70/.test(await texto(a)), 'Transacciones enseña el cargo de servicio cobrado');
    await shot(a, 'transacciones-1280', false);
    await clic(a.getByText('Devolver', { exact: true })); await clic(a.getByText('Cobro duplicado.', { exact: true })); await clic(a.getByText('Devolver', { exact: true }).last());
    ok(await espera(() => cobro(N1).split('|')[0], 'refunded') === 'refunded', 'devuelto todo');
    const pi = sql(`select p.stripe_payment_intent from payments p join operations o on o.id = p.operation_id where o.number = '${N1}'`);
    ok(cobro(N1).split('|')[4] === String(T1) && sql(`select coalesce(sum(amount_cents), 0) from sim_refunds where payment_intent = '${pi}'`) === String(T1), `la devolución total es el total cobrado ($${(T1 / 100).toFixed(2)}), con el cargo de servicio`);
    ok(sql(`select (service_cents::bigint * (amount_cents - refunded_cents) / amount_cents) from payments where stripe_payment_intent = '${pi}'`) === '0', 'y del cargo de servicio no le queda nada a To\'Latino');
    await cn.close(); await ca.close(); await cm.close();
    ok(!err.length, 'sin errores de página' + (err.length ? ': ' + err.join(' · ') : ''));
  } finally {
    await b.close();
    try { deFabrica('din9sf: vuelve a lo de fábrica'); } catch (e) { console.log('  (no pude volver a lo de fábrica: ' + e.message + ')'); }
    sql(`update items set price_cents = ${antesItem[0]}, tax_pct = ${antesItem[1]} where id = ${ITEM}`);
    sql(`update delivery_settings set pickup = ${antesDs[0]}, pay_card = ${antesDs[1]}, pay_cash_pickup = ${antesDs[2]}, auto_accept = ${antesDs[3]} where business_id = '${BIZ}'`);
    volverHoras();
    sql(`update operations set respond_by = now() - interval '1 minute' where user_id = (select id from users where phone = '+1${VEC}') and status = 'pending'`);
  }
  console.log(`\n${n} comprobaciones ✓`);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
