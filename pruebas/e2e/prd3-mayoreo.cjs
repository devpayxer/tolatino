// P-3, pieza 1 (plan docs/diseno/plan/productos-p3.md) · Mayoreo contra la base de pruebas, con los archivos REALES (mayoreo, mayoreo-comun, encargos, encargos-ciclo, cobros, mercado,
// pedir…) y una pasarela de mentira, sin servidor. Cada bloque es una fila de la tabla de comprobaciones: 1-2 precio y escalón, 3 la base rechaza escalones malos, 4 cantidades, 5 mínimo,
// 6 «Tengo menos», 7 y 11 carreras, 8 tope y plazo de la retención, 9 pagar en el local, 10 comisión congelada y mayorista confirmado (quién, a quién, y qué paga cada pedido), 12 lo que faltó, 16 los datos del comprador, 17 «Solo negocios», 18 nunca con
// repartidor ni DoorDash y otro estado = recoger, 27 alcohol y tabaco, 28 lo de antes sigue valiendo.
// Datos propios (corre dos veces seguidas; no toca la semilla). Uso: node pruebas/e2e/prd3-mayoreo.cjs
const ENT = require('../lib/entorno.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { declarar } = require('../lib/acceso-firmado.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` → ${JSON.stringify(d).slice(0, 600)}`}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `prd3-${RUN}`, OTRO = `prd3-otro-${RUN}`, TIENDA = `prd3-no-${RUN}`;
const D = cargar('apps/web/lib/db.ts'), db = D.db();
const q = (s, v = []) => db.query(s, v), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const avisados = [], avisos = { avisar: async (u, t, v) => { avisados.push([t, v]); return true; }, avisarMuchos: async () => undefined, avisarNegocio: async (b, t, v) => { avisados.push([t, v]); return true; } };
const ultimo = (t, num) => avisados.filter(([k, v]) => k === t && v.num === num).at(-1)?.[1];
let nPi = 0;
const P = completarPasarela({
  modo: () => 'simulador', retenidas: [], cobros: [], devueltas: [], liberadas: [], noCobra: new Set(), sinRespuesta: new Set(), alCobrar: null,
  cliente: async () => null,
  async retener(x) { const pi = `pi_prd3_${RUN}_${++nPi}`; this.retenidas.push({ pi, ...x }); return { ok: true, pi, estado: 'retenido', marca: 'visa', ultimos4: '4242', huella: null }; },
  async cobrar(pi, n, fee) { if (this.alCobrar) await this.alCobrar(pi); if (this.noCobra.has(pi)) return { ok: false, codigo: 'card_declined' }; if (this.sinRespuesta.has(pi)) return { ok: false, codigo: 'red' }; if (this.liberadas.includes(pi)) return { ok: false, codigo: 'payment_intent_unexpected_state' }; this.cobros.push({ pi, n, fee }); return { ok: true, cobrado: n }; },
  async liberar(pi) { const c = this.cobros.find((x) => x.pi === pi); if (c) return { ok: false, codigo: 'ya_cobrado', cobrado: c.n }; this.liberadas.push(pi); return { ok: true }; },
  async devolver(pi, n, llave) { if (!this.devueltas.some((x) => x.llave === llave)) this.devueltas.push({ pi, n, llave }); return { ok: true, id: `re_prd3_${llave}` }; },
}, D);
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': { pasarela: P }, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false }, 'apps/web/lib/admin.ts': { auditar: async () => undefined }, 'apps/web/lib/soporte.ts': { avisarCaso: async () => undefined },
  'apps/web/lib/correo/recibos.ts': { reciboPedido: async () => undefined, reciboEncargoApartado: async () => undefined } };
// Las acciones REALES del Super Admin (confirmar y quitar), con quien firma puesto a mano.
let FIRMA = null; const auditado = [];
const ADM = { ...S, 'apps/web/lib/admin.ts': { auditar: async (c, x) => { auditado.push(x); }, staff: async () => FIRMA }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined }, 'next/server': { after: () => undefined } };
const M = cargarApp('apps/web/lib/mayoreo.ts', S), C = cargarApp('apps/web/lib/mayoreo-comun.ts', S), CI = cargarApp('apps/web/lib/encargos-ciclo.ts', S), MER = require('../lib/merc-visto.cjs')(cargarApp('apps/web/lib/mercado.ts', S));

const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Prd3') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
const PTO = 'POINT(-75.9746 40.9584)';
const item = async (es, o = {}) => (await q1(`insert into items (business_id, module, name, price_cents, shop_kind, unit, stock_mode, stock_left, sell, status, restricted) values ($1, 'shop', $2::jsonb, $3, $4, case when $4 = 'peso' then 'lb' else 'u' end, $5, $6, true, 'live', $7) returning id::text`,
  [o.negocio ?? B, JSON.stringify({ es, en: es }), o.cents ?? 1800, o.kind ?? 'unid', o.stock ?? 'qty', o.left ?? 200, o.restringido ?? null])).id;
const caja = (id, o = {}, c = db) => c.query(`insert into item_mayoreo (item_id, business_id, city_id, enabled, empaque, trae, unidad, min_cajas, escalones) values ($1::bigint, $2, 'hzl', true, 'caja', 24, '{"es":"latas","en":"cans"}', $3, $4::jsonb)`, [id, B, o.min ?? 1, JSON.stringify(o.esc ?? [])]);
const no = async (p, hint) => { try { await p; return false; } catch (e) { return hint ? e.hint === hint || e.constraint === hint : true; } };
const quedan = async (id) => (await q1(`select stock_left::int as n from items where id = $1::bigint`, [id])).n;
const op = async (num) => q1(`select o.id::text, o.status, o.stage, o.status_detail as det, o.total_cents as total, (o.details->>'est_cents')::int as est, o.mayoreo_bp as bp, o.respond_by, o.sent_at, o.scheduled_at from operations o where number = $1`, [num]);
const pago = async (id) => q1(`select status as st, amount_cents as monto, held_cents as ret, fee_cents as fee, service_cents as serv, refunded_cents as dev, stripe_payment_intent as pi from payments where operation_id = $1::bigint and kind = 'full'`, [id]);

(async () => {
  let bpAntes = null;
  try {
    for (const [b, sub] of [[B, 'NEG-MERC-17'], [OTRO, 'NEG-MERC-17'], [TIENDA, 'NEG-MERC-01']]) {
      await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, modules_on, geo, geo_publico, address) values ($1, 'hzl', 'NEG-MERC', array[$2], $3, 'active', '{pedidos}', st_geogfromtext($4), st_geogfromtext($4), '1 W Broad St, Hazleton, PA 18201')`, [b, sub, `Mayorista ${RUN}`, PTO]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [b, `acct_sim_${b}`]);
      await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, zone_mi, fee_cents, min_order_cents) values ($1, true, true, true, 10, 1500, 12000)`, [b]);
      await q(`insert into retail_settings (business_id, slot_cap) values ($1, 6) on conflict (business_id) do update set slot_cap = 6`, [b]);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]'::jsonb)`, [b, d]);
    }
    const U = await persona('Compra'), U2 = await persona('Otra'), DUENA = await persona('Dueña');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, DUENA]);
    const casa = async (u, estado) => (await q1(`insert into user_addresses (user_id, label, street, zip, city_id, state, is_default, geo, geo_quality) values ($1::uuid, 'casa', '22 N Church St', '18201', 'hzl', $2, false, st_geogfromtext($3), 'numero') returning id::text`, [u, estado, PTO])).id;
    const PA = await casa(U, 'PA'), NJ = await casa(U, 'NJ');
    const COLA = await item('Cola prd3'), ARROZ = await item('Arroz prd3', { cents: 3200 }), SUELTO = await item('Pan suelto prd3', { cents: 500 }), POCAS = await item('Aceite prd3', { cents: 10000, left: 3 });
    await caja(COLA, { esc: [{ n: 5, c: 1700 }, { n: 10, c: 1600 }] }); await caja(ARROZ, { min: 2 }); await caja(POCAS);
    await q(`insert into mayoreo_settings (business_id, city_id, enabled, min_cents, local_tarjeta) values ($1, 'hzl', true, 9000, true)`, [B]);
    const cat = await M.catalogoMayoreo(B, U), DIA = cat.dias.at(-1).fecha, HORAS = cat.dias.at(-1).recoger.filter((h) => h >= '08:00' && h <= '20:00');
    let nH = 0; // cada pedido en su franja: el cupo por franja es del mercado
    const cuenta = (ls, o = {}) => { const s = C.sumar(ls.map((l) => ({ q: l.q, unit: l.visto, tax: cat.productos.find((p) => p.id === l.item)?.tax ?? 0 }))), k = cat.cargos, tarj = !o.local; const serv = tarj ? Math.min(k.max, Math.max(k.min, Math.floor((s.sub * k.bp + 5000) / 10000))) : 0;
      return { ...s, serv, peq: tarj && s.sub < k.bajo ? k.pequeno : 0, total: s.sub + s.tax + serv + (tarj && s.sub < k.bajo ? k.pequeno : 0) + (o.envio ?? 0) }; };
    // MER-0b · Su tope por persona ya cuenta también aquí: lo terminado se manda a ayer (lo que espera respuesta sí cuenta).
    const ayerDe = (u) => q(`update operations set sent_at = sent_at - interval '25 hours' where user_id = $1 and status <> 'pending' and sent_at > now() - interval '24 hours'`, [u]);
    let otroDia = false; // el tope de solicitudes por persona (8 al día al mismo negocio, tope_persona): lo que sigue a «DF» son más; se corre un día hacia atrás lo ya enviado, que es lo que mira el tope
    const pedir = async (ls, o = {}) => { if (!o.sinAyer) await ayerDe(o.u ?? U); return pedirYa(ls, o); };
    const pedirYa = async (ls, o = {}) => { if (otroDia) await q(`update operations set sent_at = sent_at - interval '1 day' where kind = 'market_order' and user_id = $1::uuid and sent_at > now() - interval '1 day'`, [o.u ?? U]); return M.crearPedidoMayoreo(o.u ?? U, { negocio: o.b ?? B, clave: o.clave ?? crypto.randomUUID(), lineas: ls, modo: o.modo ?? 'pickup', fecha: o.fecha ?? DIA, hora: o.hora ?? HORAS[nH++ % HORAS.length], pago: o.local ? { tipo: 'local', forma: o.local } : { tipo: 'tarjeta', pm: 'pm_prd3_visa' },
      direccion: o.dir ?? null, regla: 'regla' in o ? o.regla : cat.cargos.regla, total: o.total ?? cuenta(ls, o).total, ordenCompra: o.oc, nota: o.nota }, 'pruebas'); };
    const cola = (n, visto) => ({ item: COLA, q: n, visto: visto ?? (n >= 10 ? 1600 : n >= 5 ? 1700 : 1800) });
    // Los topes por persona (0720) son los de todas las categorías y los prueba tope-persona: aquí se contesta lo que quede esperando y, al empezar cada sección, lo ya enviado pasa a ser de ayer.
    const ayer = () => q(`update operations set sent_at = sent_at - interval '25 hours' where business_id = $1 and sent_at > now() - interval '24 hours'`, [B]);
    const cerrar = async (num) => { await M.pasoMayoreo(B, num, 'rechazar', DUENA); };

    console.log('1 y 2 · Precio, escalón y total salen de la base');
    ok(cat.productos.length === 3 && !cat.productos.some((p) => p.id === SUELTO) && cat.productos.find((p) => p.id === COLA).porUnidad === 75, 'el catálogo trae solo lo que va por caja, con el precio de cada unidad ($18.00 entre 24 = $0.75)');
    const pc = (n, of) => C.precioCaja(1800, [{ n: 5, c: 1700 }, { n: 10, c: 1600 }], n, of);
    ok(pc(4).cents === 1800 && pc(5).cents === 1700 && pc(9).cents === 1700 && pc(10).cents === 1600 && pc(12, 1650).cents === 1600 && pc(6, 1650).cents === 1650 && pc(6, 1650).oferta, 'justo en el límite, una menos, y con oferta el menor de los dos');
    ok(C.proximoEscalon(1800, [{ n: 5, c: 1700 }], 3).faltan === 2 && C.proximoEscalon(1800, [{ n: 5, c: 1700 }], 3, 1600) === null, 'cuántas faltan para el próximo escalón (y ninguno si la oferta ya es menor)');
    let r = await pedir([cola(6, 1600)]);
    ok(!r.ok && r.precio?.[0]?.cents === 1700 && r.msg.es.includes('precio'), 'con 6 cajas y el precio de 10 no se pide: contesta el de verdad ($17.00)');
    r = await pedir([cola(6)], { total: 1 });
    ok(!r.ok && r.total === cuenta([cola(6)]).total, 'un total que no es el de la base no se pide');
    r = await pedir([cola(6)], { regla: '999999' });
    ok(!r.ok && r.cargos === true && P.retenidas.length === 0, 'la regla de cargos que vio tiene que ser la que rige; hasta aquí no se retuvo nada');
    const antes = await quedan(COLA), clave = crypto.randomUUID();
    r = await pedir([{ ...cola(4, 1600), nota: 'La marca de siempre' }, cola(6, 1600)], { clave, oc: 'PO-118' });
    const A1 = r.numero, a1 = await op(A1), pa1 = await pago(a1.id), k1 = cuenta([cola(4, 1600), cola(6, 1600)]);
    ok(r.ok && a1.total === k1.total && pa1.st === 'held' && pa1.ret === k1.total, `dos líneas de 4 y 6 suman 10: cada caja a $16.00, y se retiene lo que vio (${(k1.total / 100).toFixed(2)})`);
    ok((await quedan(COLA)) === antes - 10 && (await pedir([cola(10)], { clave })).numero === A1 && P.retenidas.length === 1, 'el inventario baja una vez; la misma clave es el mismo pedido');

    console.log('10 · La comisión es la de mayoreo y queda congelada');
    const cob = async (b = B) => (await q1(`select mayoreo_comision_bp($1) as bp`, [b])).bp, estado = async (b = B) => (await q1(`select mayorista_estado($1) as e`, [b])).e;
    const rige = async (k) => (await q1(`select rate_bp as n from fee_rules where kind = $1 and effective_from <= now() order by effective_from desc, id desc limit 1`, [k])).n;
    const deMerc = (await q1(`select comision_bp as n from margen_vigente('hzl')`)).n ?? await rige('merc'), deMayor = await rige('mayor'), bp = await cob();
    ok(bp === deMerc && (await estado()) === 'pendiente' && a1.bp === bp && pa1.fee === C.comisionMayor(k1.sub, bp) + k1.serv + k1.peq && pa1.serv === k1.serv + k1.peq, `sin confirmar paga la de Mercados (${bp / 100} %), y la retención lleva esa comisión más el cargo de servicio`);
    ok((await q1(`select rate_bp as n from fee_rules where kind = 'mayor' order by effective_from, id limit 1`)).n === 500 && (await no(q(`insert into fee_rules (kind, rate_bp, fixed_cents, effective_from, reason) values ('mayor', 500, 50, now() + interval '40 days', 'prueba prd3')`), 'fee_rules_mayoreo_sin_fijo')), 'la clase «mayor» nace en 5 %, y ni ella ni la de Mercados llevan un monto fijo que el pedido no congela');
    ok(await no(q(`insert into operations (number, kind, mayoreo, mayoreo_bp, city_id, business_id, user_id, status, mode, pay_mode, respond_by, total_cents) values ($1, 'market_order', true, $4, 'hzl', $2, $3::uuid, 'pending', 'pickup', 'local', now() + interval '1 hour', 100)`, [`M-X${RUN}`, B, U, deMayor]), 'mayoreo_comision'), 'la base no toma un pedido con la comisión de confirmado si el negocio no lo está');
    const JEFA = await persona('Jefa'), MIA = await persona('Mia'), CON = cargarApp('apps/web/app/admin/acciones-planes.ts', ADM).mayoristaConfirmar;
    await q(`insert into staff_members (user_id, role, status) values ($1::uuid, 'admin', 'active'), ($2::uuid, 'admin', 'active')`, [JEFA, MIA]);
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Mia')`, [OTRO, MIA]);
    const de = (id, puede = true, cities = []) => ({ id, cities, ciudadesRol: cities, puede: (sec, ac) => puede && sec === 'plan' && ac === 'aprobar' });
    const nadie = async (quien, b = B, mot = 'Vimos su licencia') => { FIRMA = quien; const x = await CON(b, true, mot); return !x.ok && x.mensaje; };
    const noes = [await nadie(null), await nadie(de(JEFA, false)), await nadie(de(JEFA), B, ' '), await nadie(de(JEFA, true, ['abe'])), await nadie(de(MIA), OTRO), await nadie(de(JEFA), TIENDA)];
    ok(noes.every(Boolean) && /motivo/.test(noes[2]) && /tuyo/.test(noes[4]) && /categoría Mayorista/.test(noes[5]) && (await q1(`select count(*)::int as n from mayorista_confirmaciones where business_id = any($1)`, [[B, OTRO, TIENDA]])).n === 0 && !auditado.length, 'no confirma: sin sesión, sin el permiso de las comisiones, sin motivo, otra ciudad, su propio negocio o uno que no es mayorista');
    const fila = (b, si, quien) => q(`insert into mayorista_confirmaciones (business_id, city_id, confirmado, staff_id, motivo) values ($1, 'hzl', $2, $3::uuid, 'prueba prd3')`, [b, si, quien]);
    ok((await no(fila(OTRO, true, MIA), 'mayorista_quien')) && (await no(fila(B, true, DUENA), 'mayorista_quien')) && (await no(fila(B, true, null), 'mayorista_confirmaciones_quien')) && (await no(fila(TIENDA, true, JEFA), 'mayoreo_negocio')) && (await no(fila(B, false, JEFA), 'mayorista_igual')), 'y la base tampoco lo acepta: el propio, quien no es del equipo, sin nombre, uno que no es mayorista, o quitar lo que no hay');
    FIRMA = de(JEFA); r = await Promise.all([CON(B, true, 'Vimos su licencia'), CON(B, true, 'Vimos su licencia')]);
    ok(r.filter((x) => x.ok).length === 1 && (await estado()) === 'confirmado' && (await cob()) === deMayor && auditado.length === 1 && auditado[0].action === 'negocio.mayorista.confirmar' && auditado[0].reason === 'Vimos su licencia' && avisados.filter(([t, v]) => t === 'biz_may_conf' && v.comision === `${deMayor / 100} %`).length === 1, `dos toques a la vez: se confirma una vez, con su auditoría y su aviso, y la comisión pasa a ${deMayor / 100} %`);
    ok((await no(q(`update mayorista_confirmaciones set motivo = 'otro' where business_id = $1`, [B]))) && (await no(q(`delete from mayorista_confirmaciones where business_id = $1`, [B]))), 'la historia no se edita ni se borra');
    ok((await op(A1)).bp === bp && (await pago(a1.id)).fee === pa1.fee, 'el pedido que ya estaba hecho sigue con la suya');
    // El aviso de un cambio programado dice lo que ESTE mayorista va a pagar (la menor de las dos), no la tasa a secas.
    const AVC = cargarApp('apps/web/lib/comision-aviso.ts', S), prog = async (bp2) => { const id = (await q1(`insert into fee_rules (kind, rate_bp, fixed_cents, effective_from, reason) values ('mayor', $1, 0, now() + interval '30 days', 'prueba prd3') returning id::text`, [bp2])).id; const n0 = avisados.length;
      try { await AVC.avisarCambiosDeComision({ fuente: 'fee', id }); return avisados.slice(n0).filter(([t, v]) => t === 'biz_comision_cambio' && v.negocio === `Mayorista ${RUN}`).map(([, v]) => v); } finally { await q(`delete from fee_rules where id = $1::bigint`, [id]); } };
    const av1 = await prog(2500);
    ok(deMayor < deMerc ? av1.length === 1 && av1[0].antes === `${deMayor / 100} %` && av1[0].despues === `${deMerc / 100} %` : av1.length === 0, `al programar 25 %, el aviso dice lo que de verdad pagará (${deMerc / 100} %)`);
    r = await pedir([cola(10)]); const C1 = r.numero, c1 = await op(C1), fee1 = (await pago(c1.id)).fee, kc = cuenta([cola(10)]);
    ok(c1.bp === deMayor && fee1 === C.comisionMayor(kc.sub, deMayor) + kc.serv + kc.peq && fee1 < C.comisionMayor(kc.sub, deMerc) + kc.serv + kc.peq, `confirmado, el pedido nuevo paga ${deMayor / 100} % (${(C.comisionMayor(kc.sub, deMayor) / 100).toFixed(2)} de ${(kc.sub / 100).toFixed(2)})`);
    bpAntes = (await q1(`insert into fee_rules (kind, rate_bp, fixed_cents, effective_from, reason) values ('mayor', 2500, 0, now(), 'prueba prd3') returning id::text`)).id;
    ok((await cob()) === deMerc && (await op(C1)).bp === deMayor && (await no(q(`update operations set mayoreo_bp = 2500 where id = $1::bigint`, [c1.id]), 'mayoreo_fijo')) && (await no(q(`update operations set mayoreo = false, mayoreo_bp = null where id = $1::bigint`, [c1.id]), 'mayoreo_fijo')), 'con la tarifa al por mayor más alta que la de Mercados, el confirmado paga la menor; cambiarla no toca lo ya pedido, y ni la marca ni la comisión se editan');
    // Con la tarifa cambiada y la confirmación quitada, el pedido vivo termina con la suya: «Tengo menos», cobrar, lo que faltó y devolver todo.
    r = await CON(B, false, 'Vende sobre todo al detalle');
    ok(r.ok && (await estado()) === 'quitada' && (await cob()) === deMerc && avisados.some(([t, v]) => t === 'biz_may_desconf' && v.motivo === 'Vende sobre todo al detalle' && v.comision === `${deMerc / 100} %`), 'quitarla pide motivo, avisa y vuelve a la de Mercados');
    await q(`delete from fee_rules where id = $1::bigint`, [bpAntes]); bpAntes = null;
    const lc = (await M.vistaMayoreo(C1, { negocio: B })).lineas[0].id; r = await M.proponerMenos(B, C1, [{ linea: lc, q: 5 }], DUENA); const rc = await M.decidirMenos(U, C1, true, r.total), pc1 = await pago(c1.id), sub5 = 5 * 1600;
    ok(rc.cobro === 'cobrado' && pc1.monto === r.total && pc1.fee === C.comisionMayor(sub5, deMayor) + kc.serv + kc.peq && P.cobros.at(-1).fee === pc1.fee, `con menos cajas cobra con su ${deMayor / 100} % sobre lo que quedó`);
    const dc = C.devolucionDeFalta({ q: 5, unit: 1600, tax: cat.productos.find((p) => p.id === COLA).tax }, 1);
    ok((await M.faltoMayoreo(B, C1, lc, 1, DUENA)).ok && (await pago(c1.id)).dev === dc && (await pago(c1.id)).fee === pc1.fee && (await op(C1)).bp === deMayor && (await M.cancelarMayoreoNegocio(B, C1, 'otro', DUENA)).ok && (await pago(c1.id)).dev === pc1.monto, 'lo que faltó y la cancelación devuelven lo cobrado, una vez, con la misma comisión del pedido');
    r = await pedir([cola(10)]); ok((await op(r.numero)).bp === deMerc, 'y el siguiente pedido, sin confirmación, paga la de Mercados'); await cerrar(r.numero);
    // Dejar la subcategoría: la confirmación deja de valer y no vuelve sola.
    FIRMA = de(JEFA); await CON(OTRO, true, 'Vimos su licencia'); const con0 = await cob(OTRO);
    const sub = (x) => q(`update businesses set subcategory_ids = array[$2] where id = $1`, [OTRO, x]);
    await sub('NEG-MERC-01'); const fuera = await estado(OTRO), fb = await cob(OTRO); await sub('NEG-MERC-17');
    ok(con0 === deMayor && fuera === null && fb === deMerc && (await estado(OTRO)) === 'pendiente' && (await cob(OTRO)) === deMerc && (await q1(`select staff_id from mayorista_confirmaciones where business_id = $1 order by id desc limit 1`, [OTRO])).staff_id === null, 'si deja la categoría Mayorista, la confirmación ya no vale, y al volver hay que confirmarlo otra vez');
    const ADMI = cargarApp('apps/web/lib/mayoristas-admin.ts', S);
    await q(`insert into mayoreo_settings (business_id, city_id, enabled) values ($1, 'hzl', true)`, [OTRO]);
    const lista = async (cities = []) => { const t = []; let d = null; do { const x = await ADMI.mayoristasPorConfirmar({ cities }, d); t.push(...x.filas); d = x.mas; } while (d); return t.map((x) => x.negocio); }, L0 = await lista();
    ok(L0.includes(OTRO) && !L0.includes(B) && !L0.includes(TIENDA) && new Set(L0).size === L0.length && L0.length === (await ADMI.cuantosPorConfirmar({ cities: [] })) && !(await lista(['abe'])).includes(OTRO), 'la lista de los que esperan: los que venden por caja sin decisión, de sus ciudades');
    const M3 = await ADMI.mayoristaDe(B); ok(M3.estado === 'quitada' && M3.historia.length === 2 && M3.historia[0].quien === 'Jefa Prd3' && M3.bpSin === deMerc && M3.bpConfirmado === deMayor && (await ADMI.mayoristaDe(TIENDA)) === null, 'el 360° dice quién, cuándo y por qué, y las dos comisiones');
    await q(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [[JEFA, MIA]]);
    await q(`update items set stock_left = $2 where id = $1::bigint`, [COLA, antes - 10]); // como estaba antes de este bloque

    console.log('3 · La base cierra los escalones');
    const X = await item('Escalones prd3'), mal = async (esc, h) => no(caja(X, { esc }), h);
    ok((await mal([{ n: 5, c: 1700 }, { n: 5, c: 1600 }], 'item_mayoreo_escalones')) && (await mal([{ n: 10, c: 1600 }, { n: 5, c: 1500 }], 'item_mayoreo_escalones')) && (await mal([{ n: 5, c: 1600 }, { n: 10, c: 1700 }], 'item_mayoreo_escalones')), 'repetidos, desordenados o que suben: no');
    ok((await mal([2, 3, 4, 5, 6].map((n) => ({ n, c: 1700 - n })), 'item_mayoreo_escalones')) && (await mal([{ n: 5, c: 1800 }], 'mayoreo_escalon')) && (await mal([{ n: 'x', c: 1 }], 'item_mayoreo_escalones')) && !C.leerEscalones(1800, 1, [{ n: 5, c: 1700 }, { n: 8, c: 1750 }]).ok, 'más de 4, igual que la caja o mal escritos: tampoco');

    console.log('4 y 5 · Cantidades y mínimo');
    for (const n of [0, -1, 2.5, 100, '3']) { r = await pedir([{ item: COLA, q: n, visto: 1600 }], { total: 1 }); if (r.ok || r.linea !== 0) break; }
    ok(!r.ok && r.linea === 0, 'cero, negativos, medias cajas, 100 o un texto: no');
    r = await pedir([{ item: ARROZ, q: 1, visto: 3200 }, cola(5)]);
    ok(!r.ok && r.msg.es.includes('desde 2 cajas'), 'por debajo del mínimo de cajas del producto: no');
    r = await pedir([cola(3)]);
    ok(!r.ok && r.msg.es.includes('$90') && r.msg.es.includes('$36'), `el mínimo rige también al recoger: ${r.msg?.es}`);
    r = await pedir([cola(6)], { modo: 'delivery', dir: PA, envio: 1500 });
    ok(!r.ok && r.msg.es.includes('$120'), 'con entrega manda el mayor de los dos mínimos');
    r = await pedir([{ item: POCAS, q: 4, visto: 10000 }]);
    ok(!r.ok && r.msg.es.includes('solo quedan 3'), 'más de lo que queda: no');

    console.log('8 · Tope con tarjeta y plazo de la retención');
    r = await pedir([{ item: ARROZ, q: 99, visto: 3200 }, { item: COLA, q: 99, visto: 1600 }, { item: POCAS, q: 3, visto: 10000 }]);
    ok(!r.ok && r.tarjeta && r.msg.es.includes('$5,000') && r.msg.es.includes('paga al recoger'), 'pasa de $5,000 con lo que se retiene: no, y dice qué hacer');
    const plazo = await q1(`select abs(extract(epoch from o.respond_by - z.vence)) < 2 as es, z.abiertos_min as min, extract(epoch from o.respond_by - o.sent_at) / 86400 as dias from operations o cross join lateral plazo_negocio(o.business_id, o.sent_at, 240, least(o.scheduled_at - interval '2 hours', cita_tope_envio(o.sent_at)), null, true) z where o.id = $1::bigint`, [a1.id]);
    const hastaElDia = (a1.scheduled_at - a1.sent_at) / 86400000;
    ok(plazo.es && plazo.dias <= 6 && hastaElDia <= 6, `contesta en 4 horas con el local abierto y el pedido es para ${hastaElDia.toFixed(1)} días: la retención no pasa de 6`);
    ok((await pedir([cola(6)], { fecha: '2099-01-01' })).fecha === true && (await pedir([cola(6)], { hora: '10:07' })).fecha === true, 'otro día u otra hora que no se ofrecen: no');

    console.log('6 · «Tengo menos»');
    const v1 = await M.vistaMayoreo(A1, { negocio: B }), [l1, l2] = v1.lineas;
    ok(!(await M.proponerMenos(B, A1, [{ linea: l1.id, q: 9 }], DUENA)).ok && !(await M.proponerMenos(B, A1, [{ linea: l1.id, q: 0 }, { linea: l2.id, q: 0 }], DUENA)).ok && !(await M.proponerMenos(OTRO, A1, [{ linea: l1.id, q: 1 }], DUENA)).ok, 'más de lo pedido, nada de nada u otro negocio: no');
    r = await M.proponerMenos(B, A1, [{ linea: l1.id, q: 0 }, { linea: l2.id, q: 4 }], DUENA);
    const k2 = cuenta([cola(4, 1600)]), nuevo = k2.sub + k2.tax + Math.min(k1.serv, k2.serv) + Math.min(k1.peq, k2.peq); // DF · nunca más de lo que vio
    ok(r.ok && r.total === nuevo && (await op(A1)).status === 'pending' && ultimo('may_menos', A1)?.monto === `$${(nuevo / 100).toFixed(2)}`, `quedan 4 cajas de 10 y conservan los $16.00 que vio: ${(nuevo / 100).toFixed(2)}`);
    ok(!(await M.pasoMayoreo(B, A1, 'aceptar', DUENA)).ok && !(await M.proponerMenos(B, A1, [{ linea: l2.id, q: 3 }], DUENA)).ok, 'mientras el cliente decide, ni acepta ni cambia otra vez');
    ok(!(await M.decidirMenos(U, A1, true, nuevo - 1)).ok && !(await M.decidirMenos(U2, A1, true, nuevo)).ok, 'solo quien lo pidió, y con el total que vio');
    r = await M.decidirMenos(U, A1, true, nuevo);
    const o1 = await op(A1), p1 = await pago(a1.id);
    ok(r.ok && r.cobro === 'cobrado' && p1.monto === nuevo && p1.ret === k1.total && o1.status === 'confirmed' && o1.est === nuevo && o1.total === k1.total, 'dice que sí: se cobra solo el nuevo total, de lo que ya estaba retenido');
    ok(p1.fee === C.comisionMayor(k2.sub, bp) + p1.serv && p1.serv === Math.min(k1.serv, k2.serv) + Math.min(k1.peq, k2.peq) && P.cobros.at(-1).fee === p1.fee, 'y la comisión baja con él');
    ok((await quedan(COLA)) === antes - 10, 'las cajas que no hay no vuelven al inventario');
    ok((await no(q(`update operation_lines set qty = 9, line_total_cents = 14400 where id = $1::bigint`, [l2.id]))) && (await no(q(`update operations set details = details || '{"est_cents": 99999}' where id = $1::bigint`, [a1.id]), 'mayoreo_sube')), 'la base no deja subir la cantidad ni el total');
    r = await pedir([cola(8)]); const A2 = r.numero;
    const q0 = await quedan(COLA), l = (await M.vistaMayoreo(A2, { userId: U })).lineas[0];
    await M.proponerMenos(B, A2, [{ linea: l.id, q: 5 }], DUENA);
    r = await M.decidirMenos(U, A2, false, 0);
    ok(r.ok && r.devolucion.e === 'liberada' && (await op(A2)).status === 'cancelled' && (await quedan(COLA)) === q0 + 5, 'dice que no: se suelta y vuelven las 5 que sí había');
    r = await pedir([cola(8)]); const A3 = r.numero, a3 = await op(A3), q3 = await quedan(COLA);
    await M.proponerMenos(B, A3, [{ linea: (await M.vistaMayoreo(A3, { userId: U })).lineas[0].id, q: 6 }], DUENA);
    await q(`update operations set respond_by = now() - interval '1 minute' where id = $1::bigint`, [a3.id]);
    ok(!(await M.decidirMenos(U, A3, true, 1)).ok && (await op(A3)).status === 'expired' && (await pago(a3.id)).st === 'released' && (await quedan(COLA)) === q3 + 6 && !!ultimo('enc_exp', A3) === false && !!ultimo('may_exp', A3)?.dia, 'sin su «sí» vence, se suelta, y el aviso dice el día');

    console.log('12 · Lo que faltó después de aceptar');
    const linA1 = l2.id, dev = C.devolucionDeFalta({ q: 4, unit: 1600, tax: cat.productos.find((p) => p.id === COLA).tax }, 1);
    ok(!(await M.faltoMayoreo(B, A1, linA1, 4, DUENA)).ok && !(await M.faltoMayoreo(B, A1, linA1, 1.5, DUENA)).ok && !(await M.faltoMayoreo(OTRO, A1, linA1, 1, DUENA)).ok, 'si falta todo se cancela; medias cajas u otro negocio: no');
    const dos = await Promise.all([M.faltoMayoreo(B, A1, linA1, 1, DUENA), M.faltoMayoreo(B, A1, linA1, 1, DUENA)]);
    ok(dos.filter((x) => x.ok).length === 1 && (await pago(a1.id)).dev === dev && P.devueltas.filter((x) => x.llave.startsWith(`mfal-${linA1}`)).length === 1, `dos toques a la vez: vuelve una sola vez la caja y su impuesto (${(dev / 100).toFixed(2)})`);
    const f1 = await M.facturaMayoreo(A1, { userId: U });
    ok(f1.pedido < f1.fecha && f1.pago.devuelto === dev && f1.total === nuevo - dev && f1.lineas.length === 1 && f1.lineas[0].cajas === 3 && f1.lineas[0].faltaron === 1 && f1.lineas[0].unidades === 72 && f1.pagoTexto.es.includes('devuelto'), 'la factura dice 3 cajas (72 latas), 1 que faltó y lo devuelto');
    const debe = async (n) => (await q1(`select mayoreo_debe(id) as n from operations where number = $1`, [n])).n, MC = cargarApp('apps/web/lib/mi-cuenta.ts', S);
    const enLista = async (n, eq = false) => (await M.mayoreoPanel(B, eq)).find((x) => x.numero === n), enMios = async (n) => (await MC.misPedidos(U, 'todo', null, 'es')).filas.find((x) => x.num === n);
    ok((await debe(A1)) === nuevo - dev && (await enLista(A1)).total === nuevo - dev && (await enMios(A1)).total === nuevo - dev, 'el panel, Mis pedidos y el detalle dicen lo mismo: lo que se debe ahora');
    const qa = await quedan(COLA); r = await M.cancelarMayoreoNegocio(B, A1, 'sin_existencias', DUENA);
    ok(r.ok && (await pago(a1.id)).dev === nuevo && P.devueltas.filter((x) => x.llave.startsWith(`ccx-${a1.id}`)).length === 1 && (await quedan(COLA)) === qa + 3, 'si después cancela, vuelve el resto del dinero una vez y al inventario solo las 3 que había');
    ok((await M.cancelarMayoreoNegocio(B, A1, 'otro', DUENA)).ok && (await pago(a1.id)).dev === nuevo, 'un segundo toque no devuelve otra vez');

    otroDia = true;
    console.log('DF · El cargo de servicio baja con las cajas, y nunca sube');
    await ayer();
    const PANC = await item('Pan en caja prd3', { cents: 500 }); await caja(PANC); cat.productos.push((await M.catalogoMayoreo(B, U)).productos.find((p) => p.id === PANC));
    const TXA = cargarApp('apps/web/lib/admin-tx.ts', S), enTx = async (n) => (await TXA.listaTx({ id: DUENA, cities: [], ciudadesRol: [], puede: () => true }, { tab: 'may', st: [], q: n, pag: 1 })).filas[0];
    // Pide n1 colas y n2 panes; hay h1 y h2. El cargo es el menor entre el que vio y el de lo que queda; todo cuadra.
    for (const [que, n1, n2, h1, h2, serv, local] of [['baja en proporción', 6, 0, 2, 0, 272], ['falta un producto entero', 5, 1, 0, 1, 99], ['cae en el mínimo y no aparece el pedido pequeño', 0, 20, 0, 2, 99], ['sigue en el tope', 9, 0, 8, 0, 499], ['en el local no hay cargo', 6, 0, 2, 0, 0, 'efectivo']]) {
      const ls = [...(n1 ? [cola(n1)] : []), ...(n2 ? [{ item: PANC, q: n2, visto: 500 }] : [])], ks = cuenta(ls, { local }), pp = await pedir(ls, { local }); if (!pp.ok) throw new Error(`${que}: ${JSON.stringify(pp)}`); const id = (await op(pp.numero)).id, v0 = await M.vistaMayoreo(pp.numero, { userId: U });
      const hay = v0.lineas.map((z) => ({ linea: z.id, q: z.precio === 500 ? h2 : h1 })), rm = await M.proponerMenos(B, pp.numero, hay, DUENA), vm = await M.vistaMayoreo(pp.numero, { userId: U }), tx0 = await enTx(pp.numero);
      const queda = h1 * (n1 ? cola(n1).visto : 0) + h2 * 500, tax = v0.lineas.reduce((a, z) => a + C.impuestoSeguro(hay.find((h) => h.linea === z.id).q * z.precio, z.tax), 0), total = queda + tax + serv;
      const rd = await M.decidirMenos(U, pp.numero, true, total), v2 = await M.vistaMayoreo(pp.numero, { negocio: B }), f2 = await M.facturaMayoreo(pp.numero, { userId: U }), g = await pago(id), tx2 = await enTx(pp.numero), bpo = (await op(pp.numero)).bp, cob = P.cobros.at(-1);
      ok(rm.ok && rm.total === total && vm.totalMenos === total && vm.servicio === ks.serv && tx0.servicio === ks.serv && rd.ok && v2.servicio === serv && v2.pequeno === 0 && v2.total === total && f2.cargos === serv && f2.total === total && tx2.servicio === serv && (await q1(`select mayoreo_debe($1::bigint) as n`, [id])).n === total && (await op(pp.numero)).est === total
        && (local ? !g : g.monto === total && g.serv === serv && g.fee === C.comisionMayor(queda, bpo) + serv && cob.n === total && cob.fee === g.fee && g.monto - g.fee === queda + tax - C.comisionMayor(queda, bpo)), `${que}: vio ${(ks.serv / 100).toFixed(2)}, quedan ${(queda / 100).toFixed(2)} en cajas y el cargo es ${(serv / 100).toFixed(2)} (cobro, panel, factura y Transacciones)`);
      if (que.startsWith('baja')) { // Lo que falta después de cobrar no mueve el cargo.
        const lf = v2.lineas.find((z) => z.cajas > 0); await M.faltoMayoreo(B, pp.numero, lf.id, 1, DUENA); const v3 = await M.vistaMayoreo(pp.numero, { userId: U }), g3 = await pago(id);
        ok(v3.servicio === serv && v3.total === total - C.devolucionDeFalta({ q: 2, unit: lf.precio, tax: lf.tax }, 1) && g3.serv === serv && g3.fee === g.fee, 'faltó una caja después de cobrar: vuelve la caja con su impuesto y el cargo queda como se cobró');
      }
      await M.cancelarMayoreoNegocio(B, pp.numero, 'otro', DUENA);
    }
    await q(`update item_mayoreo set enabled = false where item_id = $1::bigint`, [PANC]);

    console.log('M3 · Cancelar lo aceptado');
    await ayer();
    r = await pedir([cola(10)]); const A4 = r.numero, a4 = await op(A4);
    ok((await M.pasoMayoreo(B, A4, 'aceptar', DUENA)).cobro === 'cobrado' && (await pago(a4.id)).st === 'captured' && ultimo('may_ok', A4)?.dia?.es, 'aceptar cobra todo y avisa con el día');
    const q4 = await quedan(COLA); r = await M.cancelarMayoreo(U, A4);
    ok(r.ok && r.devolucion.e === 'hecha' && (await pago(a4.id)).dev === a4.total && (await quedan(COLA)) === q4 + 10, 'con más de 24 horas el cliente cancela gratis: todo vuelve');
    r = await pedir([cola(10)]); const A5 = r.numero;
    await M.pasoMayoreo(B, A5, 'aceptar', DUENA); await M.pasoMayoreo(B, A5, 'armar', DUENA);
    ok(!(await M.cancelarMayoreo(U, A5)).ok && (await op(A5)).status === 'confirmed', 'ya lo están armando: el cliente no lo cancela solo');
    ok((await M.cancelarMayoreoNegocio(B, A5, 'cerrado', DUENA)).ok && ultimo('may_cx_neg', A5)?.motivo?.es === 'el negocio no abre ese día', 'el negocio, siempre, con su motivo');
    r = await pedir([cola(10)]); const A6 = r.numero, a6 = await op(A6), q6 = await quedan(COLA); P.noCobra.add((await pago(a6.id)).pi);
    r = await M.pasoMayoreo(B, A6, 'aceptar', DUENA);
    ok(r.cobro === 'rechazada' && (await op(A6)).status === 'cancelled' && (await pago(a6.id)).st === 'released' && (await quedan(COLA)) === q6 + 10 && !!ultimo('may_tarjeta', A6) && !!ultimo('biz_may_tarjeta', A6), 'la tarjeta dice que no: no queda en pie, se suelta, vuelve el inventario y los dos lo saben');
    r = await pedir([cola(10)]); const A7 = r.numero, a7 = await op(A7), pi7 = (await pago(a7.id)).pi; P.sinRespuesta.add(pi7);
    ok((await M.pasoMayoreo(B, A7, 'aceptar', DUENA)).cobro === 'pendiente' && (await no(q(`update operations set status = 'done' where id = $1::bigint`, [a7.id]), 'mayoreo_cobro')), 'sin respuesta del banco queda pendiente, y la base no lo deja entregar');
    ok(!(await M.faltoMayoreo(B, A7, (await M.vistaMayoreo(A7, { negocio: B })).lineas[0].id, 1, DUENA)).ok, 'ni devolver algo que no se ha cobrado');
    P.sinRespuesta.delete(pi7); await q(`update operations set confirmed_at = now() - interval '5 minutes' where id = $1::bigint`, [a7.id]); await CI.barrerEncargos();
    ok((await pago(a7.id)).st === 'captured', 'el barrido de los encargos lo cobra después');

    console.log('9 · Pagar en el local');
    await ayer();
    r = await pedir([cola(10)], { local: 'efectivo' }); const L1 = r.numero, lo = await op(L1);
    ok(r.ok && !(await pago(lo.id)) && lo.total === cuenta([cola(10)], { local: true }).total && lo.est === lo.total, 'sin retención, sin cargo de servicio y sin comisión');
    await M.pasoMayoreo(B, L1, 'aceptar', DUENA); await M.pasoMayoreo(B, L1, 'listo', DUENA); r = await M.pasoMayoreo(B, L1, 'entregado', DUENA);
    const fl = await M.facturaMayoreo(L1, { negocio: B });
    ok(r.ok && fl.pago.estado === 'en_local' && fl.pago.cobrado === 0 && !/cobrad/i.test(fl.pagoTexto.es) && !/To.Latino/.test(fl.pagoTexto.es) && /efectivo en el local/.test(fl.pagoTexto.es), `la factura dice «${fl.pagoTexto.es}», nunca cobrado por To'Latino`);
    ok(!(await pedir([cola(10)], { local: 'efectivo', modo: 'delivery', dir: PA })).ok, 'con entrega, solo tarjeta');
    await q(`update mayoreo_settings set local_tarjeta = false where business_id = $1`, [B]);
    ok(!(await pedir([cola(10)], { local: 'tarjeta' })).ok, 'una forma que el mayorista no recibe: no');

    console.log('18 y M6 · La entrega la hace el mayorista');
    await ayer();
    r = await pedir([cola(10)], { modo: 'delivery', dir: NJ, envio: 1500 });
    ok(!r.ok && r.msg.es.includes('otro estado'), 'una dirección en otro estado: solo recoger');
    r = await pedir([cola(10)], { modo: 'delivery', dir: PA, envio: 1500 }); const E1 = r.numero, e1 = await op(E1);
    ok(r.ok && e1.total === cuenta([cola(10)], { envio: 1500 }).total, 'en el mismo estado y en la zona: se pide');
    await M.pasoMayoreo(B, E1, 'aceptar', DUENA); await M.pasoMayoreo(B, E1, 'listo', DUENA);
    const RC = cargarApp('apps/web/lib/reparto-comun.ts', S);
    const oferta = no(q(`insert into delivery_offers (operation_id, business_id, city_id, expires_at) values ($1::bigint, $2, 'hzl', now() + interval '5 minutes')`, [e1.id, B]), 'mayoreo_reparto');
    const drv = (await q1(`insert into delivery_drivers (business_id, display_name, status) values ($1, 'Repartidor prd3', 'active') returning id::text`, [B])).id;
    ok((await oferta) && (await no(q(`update operations set driver_id = $2::bigint where id = $1::bigint`, [e1.id, drv]), 'mayoreo_reparto')) && !(await q1(`select 1 from operations o where o.id = $1::bigint and ${RC.repartoSql('o')}`, [e1.id])), 'nunca sale en ofertas ni se asigna, tampoco a un repartidor de su equipo');
    ok((await q1(`select count(*)::int as n from pg_trigger where tgname in ('drive_deliveries_sin_mayoreo', 'operation_drive_splits_sin_mayoreo', 'delivery_offers_sin_mayoreo') and tgenabled = 'O'`)).n === 3 && (await MER.pasoMercado(B, E1, 'listo', DUENA)).ok === false, 'ni DoorDash, y los pasos del mercado de siempre no lo tocan');
    ok(!(await M.pasoMayoreo(B, E1, 'entregado', DUENA)).ok && (await M.pasoMayoreo(B, E1, 'salio', DUENA)).msg?.es.includes('otro día'), 'antes de su día no sale, y sin salir no se entrega');
    const c0 = await db.connect(); // Llega su día (la fecha de un encargo no se edita: se mueve sin los disparadores, solo aquí).
    try { await c0.query('begin'); await c0.query(`set local session_replication_role = replica`); await c0.query(`update operation_encargos set fecha = fecha - 6 where operation_id = $1::bigint`, [e1.id]); await c0.query('commit'); } finally { c0.release(); }
    ok((await M.pasoMayoreo(B, E1, 'salio', DUENA)).ok && (await M.pasoMayoreo(B, E1, 'entregado', DUENA)).ok && (await op(E1)).stage === 'delivered' && !!ultimo('may_camino', E1), '«Salió» y «Entregado» a mano');
    // El equipo mirando el panel: ni nombre ni dirección salen del servidor.
    const vD = await M.vistaMayoreo(E1, { negocio: B }), vE = await M.vistaMayoreo(E1, { negocio: B, equipo: true });
    ok(vD.dir.street && vD.cliente && vE.dir === null && vE.cliente === null && !JSON.stringify(vE).includes(vD.dir.street) && (await M.mayoreoPanel(B, true)).every((x) => x.quien === '') && (await enLista(E1)).quien !== '', 'el equipo ve el pedido sin el nombre ni la dirección, tampoco en la lista');
    let fijas = 0; for (const col of ['delivery_cents', 'service_fee_cents', 'small_order_fee_cents', 'subtotal_cents', 'tax_cents', 'total_cents']) if (await no(q(`update operations set ${col} = coalesce(${col}, 0) + 1 where id = $1::bigint`, [e1.id]), /^(service|small)/.test(col) ? 'cargo_servicio' : 'mayoreo_fijo')) fijas++;
    ok(fijas === 6, 'la base no deja cambiar el envío, los cargos, el subtotal, el impuesto ni el total que vio al pedir');
    // Entregado y no llegó nada: vuelve todo lo cobrado, una vez.
    const lE = vD.lineas[0].id, todo = await Promise.all([M.faltoMayoreo(B, E1, lE, 10, DUENA), M.faltoMayoreo(B, E1, lE, 10, DUENA)]), pE = await pago(e1.id), vT = await M.vistaMayoreo(E1, { userId: U });
    ok(todo.filter((x) => x.ok).length === 1 && pE.dev === pE.monto && P.devueltas.filter((x) => x.llave.startsWith(`mfal-${lE}`)).length === 1 && vT.total === 0 && vT.envio === 0 && (await debe(E1)) === 0 && (await enLista(E1)).total === 0 && (await M.facturaMayoreo(E1, { userId: U })).total === 0, `entregado y faltó todo: vuelve lo cobrado una sola vez, con el envío y los cargos (${(pE.dev / 100).toFixed(2)}), y no debe nada`);

    console.log('16 y 17 · Los datos de quien compra');
    await ayer();
    await q(`update mayoreo_settings set solo_negocios = true where business_id = $1`, [B]);
    ok((await pedir([cola(10)])).comprador === true, '«Solo negocios»: sin los datos del suyo, el servidor no lo toma');
    const datos = { nombre: 'Bodega La Esquina', giro: 'bodega', telefono: '(570) 555-0142', calle: '10 Alter St', ciudad: 'Hazleton', estado: 'pa', zip: '18201' };
    ok((await M.guardarComprador(U, { ...datos, zip: '18' })).campo === 'zip' && (await M.guardarComprador(U, datos)).ok && (await M.compradorDe(U)).estado === 'PA' && (await M.compradorDe(U2)) === null, 'se guardan revisados y son solo suyos');
    r = await pedir([cola(10)], { oc: 'PO-200' }); const N1 = r.numero, n1 = await op(N1);
    ok(r.ok && (await M.vistaMayoreo(N1, { negocio: B })).comprador.nombre === 'Bodega La Esquina' && (await M.vistaMayoreo(N1, { negocio: B, equipo: true })).comprador === null && (await M.vistaMayoreo(N1, { negocio: OTRO })) === null && (await M.vistaMayoreo(N1, { userId: U2 })) === null, 'los ven él y ese mayorista; el equipo no, otro negocio u otra persona ni el pedido');
    const c = await db.connect();
    try {
      const ve = async (tabla, donde, v, quien) => { await c.query('begin'); try { await c.query('set local role tolatino_app'); if (quien) await declarar(c, quien); return (await c.query(`select count(*)::int as n from ${tabla} where ${donde}`, [v])).rows[0].n; } finally { await c.query('rollback'); } };
      const co = (w) => ve('operation_comprador', 'operation_id = $1::bigint', n1.id, w), pe = (w) => ve('compradores', 'user_id = $1::uuid', U, w), sis = 'sistema:prueba';
      ok((await co(`usuario:${U}`)) === 1 && (await co(`negocio:${B}`)) === 1 && (await co(sis)) === 1 && (await co(`negocio:${OTRO}`)) === 0 && (await co(`usuario:${U2}`)) === 0 && (await co(`equipo:${DUENA}`)) === 0 && (await co(null)) === 0, 'en la base: la copia del pedido, igual (como el rol de la app)');
      ok((await pe(`usuario:${U}`)) === 1 && (await pe(`negocio:${B}`)) === 0 && (await pe(`usuario:${U2}`)) === 0 && (await pe(`equipo:${DUENA}`)) === 0 && (await pe(null)) === 0, 'y el perfil, solo su dueña');
      const vaciar = `update operation_comprador set nombre = null, giro = null, telefono = null, calle = null, ciudad = null, estado = null, zip = null, orden_compra = null where operation_id = $1::bigint`;
      const purga = async () => { await c.query('begin'); await c.query(`select set_config('tl.purga', 'si', true)`); const n = (await c.query(vaciar, [n1.id])).rowCount; await c.query('commit'); return n; };
      const viva = await purga(); await cerrar(N1); const fin = await purga();
      ok(viva === 0 && fin === 1 && (await M.vistaMayoreo(N1, { negocio: B })).comprador.nombre === null && (await no(q(`update operation_comprador set nombre = 'Otra' where operation_id = $1::bigint`, [n1.id]))), 'con la cuenta borrada, la copia espera a que el pedido termine y se vacía; nadie la edita');
      const mapa = (await q(`select columna, accion from data_map where tabla in ('compradores', 'operation_comprador') order by tabla`)).rows;
      ok(mapa.length === 2 && mapa[0].accion === 'borrar' && mapa[1].accion === 'vaciar', 'el mapa de datos borra el perfil y vacía la copia');
    } finally { c.release(); }
    await q(`update mayoreo_settings set solo_negocios = false where business_id = $1`, [B]);

    console.log('27 y M5 · Lo que no va al por mayor');
    await ayer();
    const RON = await item('Ron prd3', { restringido: 'alcohol' }), TAB = await item('Tabaco prd3', { restringido: 'tabaco' }), PESO = await item('Carne prd3', { kind: 'peso' }), DEL_DIA = await item('Pan del día prd3', { stock: 'day' }), AJENO = await item('Ajeno prd3', { negocio: TIENDA });
    ok((await no(caja(RON), 'mayoreo_restringido')) && (await no(caja(TAB), 'mayoreo_restringido')) && (await no(caja(PESO), 'mayoreo_peso')) && (await no(caja(DEL_DIA), 'mayoreo_dia')) && (await no(caja(AJENO), 'mayoreo_negocio')), 'alcohol, tabaco, por peso, «cantidad por día» o un negocio que no es mayorista: la base no deja');
    const T = await item('Se vuelve tabaco prd3'); await caja(T); await q(`update items set restricted = 'tabaco' where id = $1::bigint`, [T]);
    r = await pedir([{ item: T, q: 6, visto: 1800 }]);
    ok(!r.ok && r.linea === 0, 'si después lo marcan restringido, ya no se pide');
    r = await pedir([cola(10)]); const Z = r.numero, z = await op(Z);
    const linea = (o, i) => q(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, $2::bigint, '{"es":"x","en":"x"}', 1, 100, 100)`, [o, i]);
    ok((await no(linea(z.id, SUELTO), 'mayoreo_no_es_caja')) && (await no(linea(z.id, T), 'mayoreo_restringido')) && (await no(q(`update operations set alcohol = true where id = $1::bigint`, [z.id]))), 'la base: en un pedido de mayoreo solo entran cajas, nunca algo restringido');
    await cerrar(Z);

    console.log('Cada clase con su tope, sus palabras y la purga');
    await ayer();
    const U3 = await persona('Tope'), tres = []; for (let i = 0; i < 3; i++) tres.push((await pedir([cola(10)], { u: U3 })).numero);
    const normal = await MER.crearPedidoMercado(U3, { negocio: B, clave: crypto.randomUUID(), lineas: [{ item: SUELTO, q: 2 }], modo: 'pickup', sub: 'call', dia: 'man', hora: '10:00', pago: { tipo: 'local' }, regla: null }, 'pruebas');
    const quinto = await pedir([cola(10)], { u: U3 });
    ok(tres.every(Boolean) && normal.ok && !quinto.ok && quinto.msg.es.includes('4 pedidos esperando respuesta'), 'tres al por mayor y uno normal en espera entran; el quinto no (el tope por persona es uno solo)', [normal, quinto]);
    await MER.cancelarMercado(U3, normal.numero); for (const n of tres) await cerrar(n);
    // MER-0b · El tope del mes de un Gratis es el mismo para el normal y el mayoreo: cuentan los aceptados.
    const cap = (await q1(`select cfg_int('free_ops_cap') as n`)).n, U5 = await persona('Gratis'), mes = (acep) => q(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, scheduled_at, subtotal_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, free_quota_month)
      select 'M-5' || lpad((floor(random() * 1e8)::bigint * 100 + g)::text, 11, '0'), 'market_order', b.city_id, $1, $2, $4, 'pickup', now() - interval '2 days', 100, 100, 'local', gen_random_uuid(), true, case when $4 = 'done' then now() end, to_char(now() at time zone c.timezone, 'YYYY-MM') from generate_series(1, $3::int) g, businesses b join cities c on c.id = b.city_id where b.id = $1`, [B, DUENA, cap, acep]);
    const uno = () => MER.crearPedidoMercado(U5, { negocio: B, clave: crypto.randomUUID(), lineas: [{ item: SUELTO, q: 2 }], modo: 'pickup', sub: 'call', dia: 'man', hora: '10:00', pago: { tipo: 'local' }, regla: null }, 'pruebas');
    await q(`update business_stats_cache set plan = 'free' where business_id = $1`, [B]);
    try {
      await mes('expired'); const s1 = await uno(), s2 = await pedir([cola(10)], { u: U5 }); ok(s1.ok && s2.ok, 'los vencidos no gastan el mes: ni el normal ni el mayoreo', [s1, s2]);
      await mes('done'); const l1 = await uno(), l2 = await pedir([cola(10)], { u: U5 }); ok(!l1.ok && !l2.ok && /este mes/.test(l1.msg.es) && /este mes/.test(l2.msg.es), 'lleno: los dos dicen que no', [l1, l2]);
      const ac = await M.pasoMayoreo(B, s2.numero, 'aceptar', DUENA); ok(ac.ok, 'y el que ya estaba enviado se puede aceptar', ac); await MER.cancelarMercado(U5, s1.numero);
      await q(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'business' where number = $1 and status = 'confirmed'`, [s2.numero]).catch(() => undefined);
    } finally { await q(`update business_stats_cache set plan = 'pro' where business_id = $1`, [B]); await q(`delete from operations where business_id = $1 and user_id = $2 and number like 'M-5%' and status in ('expired', 'done')`, [B, DUENA]); }
    const hints = [...new Set([...require('fs').readFileSync(require('path').join(ENT.RAIZ, 'packages/db/migrations/0557_mayoreo.sql'), 'utf8').matchAll(/hint = '((?:mayoreo|encargo)_[a-z_]+)'/g)].map((x) => x[1]))], sin = hints.filter((h) => { const t = M.errorMayoreo({ hint: h }); return !t?.es || !t?.en; });
    ok(hints.length > 15 && !sin.length && M.errorMayoreo({ hint: 'mayoreo_otro' }).en.includes('Check it') && M.errorMayoreo({ hint: 'otra_cosa' }) === null && M.errorMayoreo(new Error('x')) === null, `los ${hints.length} rechazos de la base tienen su texto en los dos idiomas; un error de verdad sigue siendo un error ${sin.join(', ')}`);
    ok((await q1(`select convalidated as c from pg_constraint where conname = 'fee_rules_mayoreo_sin_fijo'`)).c === false && (await no(q(`insert into fee_rules (kind, rate_bp, fixed_cents, effective_from, reason) values ('merc', 1000, 50, now() + interval '40 days', 'prueba prd3')`), 'fee_rules_mayoreo_sin_fijo')), 'el monto fijo no entra, y una fila de antes no detendría la migración');
    ok(C.cambioDeHora('America/New_York', new Date('2027-03-13T20:00:00Z'), '2027-03-14') === 60 && C.cambioDeHora('America/New_York', new Date('2027-03-13T20:00:00Z'), '2027-03-13') === 0 && C.cambioDeHora('America/New_York', new Date('2026-10-31T20:00:00Z'), '2026-11-01') === 0, 'la noche en que se adelanta el reloj, el adelanto se cuenta en horas de verdad');
    const PU = cargarApp('apps/web/lib/datos/purgar.ts', { ...S, 'apps/web/lib/medios.ts': { mediosListos: () => true, borrarObjeto: async () => undefined, leerObjeto: async () => null, existeObjeto: async () => false } }), U4 = await persona('Se va');
    await M.guardarComprador(U4, datos); const V4 = (await pedir([cola(10)], { u: U4 })).numero; await q(`update users set delete_at = now() - interval '1 day' where id = $1::uuid`, [U4]);
    const p41 = await PU.purgarCuenta(U4), n41 = (await M.vistaMayoreo(V4, { negocio: B })).comprador?.nombre; await cerrar(V4); const p42 = await PU.purgarCuenta(U4), n42 = (await M.vistaMayoreo(V4, { negocio: B })).comprador?.nombre;
    ok(p41.pendientes > 0 && n41 === datos.nombre && p42.ok && p42.pendientes === 0 && !n42, `con un pedido vivo la purga queda pendiente (${p41.pendientes}) y, al terminarlo, vacía la copia del comprador`);

    console.log('28 · Lo de antes sigue igual');
    await ayer();
    const mk = (lineas) => MER.crearPedidoMercado(U, { negocio: B, clave: crypto.randomUUID(), lineas, modo: 'pickup', sub: 'call', dia: 'man', hora: '10:00', pago: { tipo: 'local' }, regla: null }, 'pruebas');
    r = await mk([{ item: SUELTO, q: 2 }]);
    ok(r.ok && !(await q1(`select mayoreo from operations where number = $1`, [r.numero])).mayoreo && (await MER.mercadoHoy(B)).some((x) => x.numero === r.numero) && !(await MER.mercadoHoy(B)).some((x) => x.numero === A7), 'el pedido del mercado de siempre se hace igual, y su lista no mezcla los de mayoreo');
    ok((await MER.cancelarMercado(U, r.numero)).ok && !(await mk([{ item: COLA, q: 2 }])).ok, 'se cancela como siempre; una caja no se vende como artículo suelto');
    ok((await M.mayoreoPanel(B)).some((x) => x.numero === A7 && x.estado !== 'espera') && (await M.catalogoMayoreo(TIENDA, U)) === null, 'el panel del mayorista los tiene aparte; un negocio que no es mayorista no vende por caja');

    console.log('7 y 11 · Dos a la vez');
    await ayer();
    await q(`update items set stock_left = 3 where id = $1::bigint`, [POCAS]);
    const ac = (u) => pedir([{ item: POCAS, q: 2, visto: 10000 }], { u });
    let par = await Promise.all([ac(U), ac(U2)]);
    ok(par.filter((x) => x.ok).length === 1 && (await quedan(POCAS)) === 1, 'dos por las últimas 3 cajas, de a 2: entra uno');
    await cerrar(par.find((x) => x.ok).numero);
    ok((await quedan(POCAS)) === 3, 'al rechazarlo vuelven');
    console.log('Porción C · El impuesto de cada caja es el de su clase, y sin tasa no se vende');
    await ayer();
    const GENERAL = await item('Servilletas prd3', { cents: 1099 }), COMIDA = await item('Harina prd3', { cents: 1099 }), DUDA = await item('Dudoso prd3', { cents: 9000 });
    for (const z of [GENERAL, COMIDA, DUDA]) await caja(z);
    const CLS = (await q1(`select (select tax_class from tax_class_rules where state = 'PA' and rate_pct = 6 order by tax_class limit 1) as seis, (select tax_class from tax_class_rules where state = 'PA' and rate_pct = 0 order by tax_class limit 1) as cero`));
    await q(`update items set tax_pct = 3, tax_class = case when id = $1::bigint then $3 else $4 end where id in ($1::bigint, $2::bigint)`, [GENERAL, COMIDA, CLS.seis, CLS.cero]);
    const plantilla = (await q1(`insert into service_templates (subcategory_id, key, name, module, unit, shop_kind, status) values ('NEG-MERC-17', $1, '{"es":"Dudoso","en":"Unsure"}', 'shop', 'u', 'unid', 'off') returning id`, [`prd3_${RUN}`])).id;
    await q(`update items set template_id = $2, tax_class = null where id = $1::bigint`, [DUDA, plantilla]);
    const CC = await M.catalogoMayoreo(B, U), prodC = (id) => CC.productos.find((p) => p.id === id);
    ok(prodC(GENERAL).tax === 6 && prodC(COMIDA).tax === 0 && prodC(GENERAL).puede && prodC(DUDA).tax === null && !prodC(DUDA).puede, 'la pantalla trae la tasa de su clase (6 % y 0 %), y lo que no tiene tasa no se puede pedir');
    cat.productos.push(prodC(GENERAL), prodC(COMIDA));
    const nR = P.retenidas.length, rD = await pedir([{ item: DUDA, q: 2, visto: 9000 }], { total: 18499 }); // sin tasa
    ok(!rD.ok && /Dudoso/.test(rD.msg.es) && rD.linea === 0 && P.retenidas.length === nR, `sin tasa no se pide ni se retiene: «${rD.msg?.es}»`, rD);
    const lsC = [{ item: GENERAL, q: 5, visto: 1099 }, { item: COMIDA, q: 5, visto: 1099 }], rC = await pedir(lsC), oC = rC.ok ? await op(rC.numero) : null;
    const lC = oC ? (await q(`select tax_pct::float8 as dos, tax_pct_exact::float8 as tres from operation_lines where operation_id = $1::bigint order by id`, [oC.id])).rows : [];
    ok(rC.ok && JSON.stringify(lC) === '[{"dos":6,"tres":6},{"dos":0,"tres":0}]' && oC.total === cuenta(lsC).total && cuenta(lsC).tax === 330, 'cada línea guarda la suya, y el impuesto es solo el de lo que lleva (6 % de $54.95 = $3.30)');
    ok(await no(q(`update operation_lines set tax_pct_exact = 1 where operation_id = $1::bigint`, [oC.id]), 'mayoreo_sube'), 'la tasa exacta tampoco cambia después de pedir');
    const cR = await db.connect(); try { await cR.query('begin'); await cR.query('set local session_replication_role = replica'); await cR.query(`update operation_lines set tax_pct_exact = 8.875, tax_pct = 8.88 where operation_id = $1::bigint`, [oC.id]); await cR.query('commit'); } finally { cR.release(); }
    const vC = await M.vistaMayoreo(rC.numero, { userId: U }), bC = await q1(`select tax from mayoreo_cuenta($1::bigint)`, [oC.id]);
    ok(vC.impuesto === 976 && bC.tax === 976, `con una tasa de tres decimales (8.875 %), la pantalla y la base dan lo mismo (${vC.impuesto} y ${bC.tax})`);
    await cerrar(rC.numero);
    let bien = 0; const VUELTAS = 6;
    for (let i = 0; i < VUELTAS; i++) {
      const n = (await pedir([cola(10)])).numero, o = await op(n), q9 = await quedan(COLA), vence = i % 3 === 2;
      if (vence) await q(`update operations set respond_by = clock_timestamp() + interval '25 milliseconds' where id = $1::bigint`, [o.id]);
      if (i % 3 === 1) P.alCobrar = () => new Promise((s) => setTimeout(s, 40)); // el «sí» del banco tarda: cancela en medio del cobro
      const otro = async () => { if (vence) { await new Promise((s) => setTimeout(s, 30)); return M.vencerMayoreo({ numero: n }); } if (i % 3 === 1) await new Promise((s) => setTimeout(s, 25)); return M.cancelarMayoreo(U, n); };
      await Promise.all([M.pasoMayoreo(B, n, 'aceptar', DUENA), otro()]); P.alCobrar = null;
      await q(`update operations set updated_at = now() - interval '5 minutes' where id = $1::bigint`, [o.id]);
      const E = cargarApp('apps/web/lib/encargos.ts', S); await E.barrerEncargosSinDevolver();
      const f = await op(n), p = await pago(o.id), vuelto = (await quedan(COLA)) - q9, vivo = f.status === 'confirmed';
      if (vivo ? p.st === 'captured' && p.dev === 0 && vuelto === 0 : ['cancelled', 'expired'].includes(f.status) && (p.st === 'released' || p.dev === p.monto) && vuelto === 10) bien++;
      else console.log('    ', i, f.status, f.stage, p, vuelto);
      if (vivo) await M.cancelarMayoreoNegocio(B, n, 'otro', DUENA);
    }
    ok(bien === VUELTAS, `aceptar contra cancelar y contra vencer, ${VUELTAS} veces: un solo final, y el dinero y el inventario cuadran (${bien}/${VUELTAS})`);
    const pedirDe = pedir;
    { // con una persona nueva, sin pedidos en espera
    const U = await persona('Nueva'), PA = await casa(U, 'PA'), pedir = (l, o = {}) => pedirDe(l, { u: U, ...o });
    console.log('29 · Lo retenido de un pedido que ya no va se suelta solo');
    await ayer();
    const EN = cargarApp('apps/web/lib/encargos.ts', S), sueltaBien = P.liberar, viejo = async (id) => { await q(`update operations set updated_at = now() - interval '5 minutes' where id = $1::bigint`, [id]); await q(`update refund_dues set next_at = now() where operation_id = $1::bigint`, [id]); }; // S-82: lo que no se soltó se reintenta a la hora
    const barre = async () => EN.barrerMayoreoSinSoltar?.();
    const q29 = await quedan(COLA), a29 = (await pedir([cola(10)])).numero, b29 = (await pedir([cola(6)])).numero, c29 = (await pedir([cola(6)])).numero, [oa, ob, oc] = [await op(a29), await op(b29), await op(c29)];
    P.liberar = async () => ({ ok: false, codigo: 'red' });
    const ra = await M.cancelarMayoreo(U, a29), pidA = (await q1(`select id::text from payments where operation_id = $1::bigint and kind = 'full'`, [oa.id])).id;
    const alerta = async () => q1(`select a.detail->>'es' as t, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as fin from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = $1`, [`liberar:${pidA}`]);
    ok(ra.ok && ra.devolucion.e === 'retenida' && (await pago(oa.id)).st === 'held' && /sigue soltando/.test((await alerta())?.t ?? ''), 'la pasarela no la soltó: sigue retenida y el equipo lo sabe', await alerta());
    await viejo(oa.id); await barre().catch(() => 0); ok((await pago(oa.id)).st === 'held', 'mientras no contesta, sigue retenida');
    P.liberar = sueltaBien;
    await q(`update operations set status = 'declined' where id = $1::bigint`, [ob.id]); await viejo(ob.id); await viejo(oa.id); // cerrado y sin llegar a soltar
    await barre(); await barre();
    ok((await pago(oa.id)).st === 'released' && (await pago(ob.id)).st === 'released' && (await pago(oc.id)).st === 'held', 'el barrido suelta la cancelada y la rechazada; la que espera respuesta no se toca', [(await pago(oa.id)).st, (await pago(ob.id)).st, (await pago(oc.id)).st]);
    await cargarApp('apps/web/lib/dinero-alertas.ts', S).cerrarAlertasResueltas(); ok((await alerta())?.fin === 'resuelta_sola', 'y la alerta se cierra sola', await alerta());
    await cerrar(c29); await q(`update items set stock_left = $2 where id = $1::bigint`, [COLA, q29]);

    console.log('30 · El equipo cancela uno aceptado');
    await ayer();
    const CX = cargarApp('apps/web/lib/pedido-cancelar.ts', ADM), EQ = await persona('Equipo'), quien = (o = {}) => ({ id: EQ, role: 'admin', cities: [], ciudadesRol: o.ciudades ?? [], puede: () => o.puede !== false });
    const cancela = (n, m = 'negocio_no_puede', s = quien()) => CX.cancelarAceptadoEquipo(s, { numero: n, motivo: m });
    const q30 = await quedan(COLA), a30 = (await pedir([cola(10)])).numero, oa30 = await op(a30);
    ok(!(await cancela(a30)).ok, 'uno que espera respuesta, no');
    await M.pasoMayoreo(B, a30, 'aceptar', DUENA);
    ok(!(await cancela(a30, 'negocio_no_puede', quien({ puede: false }))).ok && !(await cancela(a30, 'negocio_no_puede', quien({ ciudades: ['rdg'] }))).ok && !(await cancela(a30, 'negocio_no_puede', { ...quien(), id: U })).ok && !(await cancela(a30, 'negocio_no_puede', { ...quien(), id: DUENA })).ok && !(await cancela(a30, 'cualquiera')).ok && (await op(a30)).status === 'confirmed',
      'sin el permiso, de otra ciudad, lo suyo, lo de su negocio o sin motivo, no');
    await q(`update businesses set status = 'suspended' where id = $1`, [B]);
    const nA = auditado.length, nAv = avisados.length, rs = await Promise.all([cancela(a30), cancela(a30)]), pa30 = await pago(oa30.id), refs30 = (await q(`select r.idem_key as k, r.amount_cents as n, r.status from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint`, [oa30.id])).rows;
    await q(`update businesses set status = 'active' where id = $1`, [B]);
    const det30 = await q1(`select status, cancelled_by as por, cancel_reason as motivo, details->'cxEq'->>'m' as m from operations where id = $1::bigint`, [oa30.id]);
    ok(rs.every((x) => x.ok) && det30.status === 'cancelled' && det30.por === 'admin' && det30.motivo === 'negocio_no_puede' && det30.m === 'negocio_no_puede', 'con el mayorista suspendido: cancelado por el equipo, con su motivo (dos toques a la vez)', { rs, det30 });
    ok(pa30.dev === pa30.monto && refs30.length === 1 && refs30[0].k.startsWith(`ccx-${oa30.id}-p`) && (await quedan(COLA)) === q30, 'vuelve todo, una vez, con la llave del motor, y vuelven las cajas', { pa30, refs30 });
    ok(auditado.length === nA + 1 && auditado.at(-1).action === 'pedido.cancelar_equipo' && ['cx_equipo', 'biz_cx_equipo'].every((t) => avisados.slice(nAv).some(([k, v]) => k === t && v.num === a30)), 'queda en la auditoría una vez, y lo saben el cliente y el negocio');
    const b30 = await pedir([cola(10)], { modo: 'delivery', dir: PA, envio: 1500 }), ob30 = b30.ok ? await op(b30.numero) : null;
    if (b30.ok) { for (const p of ['aceptar', 'armar', 'listo']) await M.pasoMayoreo(B, b30.numero, p, DUENA);
      const c0 = await db.connect(); try { await c0.query('begin'); await c0.query(`set local session_replication_role = replica`); await c0.query(`update operation_encargos set fecha = (now() at time zone 'America/New_York')::date where operation_id = $1::bigint`, [ob30.id]); await c0.query('commit'); } finally { c0.release(); } // llega su día
      await M.pasoMayoreo(B, b30.numero, 'salio', DUENA); }
    const st30 = b30.ok ? await op(b30.numero) : null, rb30 = b30.ok ? await cancela(b30.numero, 'sin_reparto') : b30, pb30 = b30.ok ? await pago(ob30.id) : null;
    ok(st30?.stage === 'on_the_way' && rb30.ok && pb30.dev === pb30.monto && (await quedan(COLA)) === q30, 'una entrega que salió y no se pudo hacer: igual, vuelve todo', { b30, st30, rb30, pb30 });
    const c30 = (await pedir([cola(6)], { local: 'efectivo' })).numero; await M.pasoMayoreo(B, c30, 'aceptar', DUENA); const rc30 = await cancela(c30, 'cliente_pidio');
    ok(rc30.ok && (await op(c30)).status === 'cancelled' && (await quedan(COLA)) === q30, 'pagando en el local: nada que devolver, y vuelven las cajas', rc30);
    const TXQ = require('fs').readFileSync(require('path').join(ENT.RAIZ, 'apps/web/lib/admin-tx.ts'), 'utf8').split('\n').find((l) => l.includes('o.mayoreo and o.status = \'confirmed\' or coalesce(')); ok(!!TXQ, 'Transacciones ofrece «Cancelar pedido» en uno al por mayor aceptado');

    console.log('31 · Lo que faltó y lo que ya se devolvió aparte');
    await ayer();
    const CO31 = cargarApp('apps/web/lib/cobros.ts', S), a31 = (await pedir([cola(10)])).numero, oa31 = await op(a31); await M.pasoMayoreo(B, a31, 'aceptar', DUENA);
    const l31 = (await q1(`select id::text from operation_lines where operation_id = $1::bigint`, [oa31.id])).id, p31 = await q1(`select id::text, amount_cents as n from payments where operation_id = $1::bigint and kind = 'full'`, [oa31.id]);
    const dev31 = await CO31.devolverPago({ paymentId: p31.id, centavos: p31.n - 100, por: 'admin', actorId: EQ, motivo: 'Ayuda', idem: `prueba-${RUN}-31` });
    const f1 = await M.faltoMayoreo(B, a31, l31, 2, DUENA), f2 = await M.faltoMayoreo(B, a31, l31, 2, DUENA, undefined, p31.n - 100), pf = await pago(oa31.id);
    ok(dev31.ok && !f1.ok && /aparte/.test(f1.msg.es) && (await M.vistaMayoreo(a31, { negocio: B })).pago.aparte === p31.n - 100, 'a quien lo marca se le dice que ya se devolvió dinero, y no se mueve nada', { dev31, f1 });
    ok(f2.ok && f2.monto === 100 && pf.dev === pf.monto, 'si aun así lo marca, vuelve solo lo que queda cobrado', { f2, pf });

    console.log('32 · «Sí» y «no» a la vez en «Tengo menos»');
    await ayer();
    let uno = 0;
    for (let i = 0; i < 4; i++) {
      const n = (await pedir([cola(10)])).numero, o = await op(n), l = (await q1(`select id::text from operation_lines where operation_id = $1::bigint`, [o.id])).id, t = await M.proponerMenos(B, n, [{ linea: l, q: 6 }], DUENA);
      const k = await db.connect(); await k.query('begin'); await k.query(`select 1 from payments where operation_id = $1::bigint for update`, [o.id]); // las dos respuestas, en fila
      const pausa = (ms) => new Promise((s) => setTimeout(s, ms)), orden = i % 2 ? [false, true] : [true, false], X = [];
      for (const si of orden) { X.push(M.decidirMenos(U, n, si, t.total)); await pausa(60); }
      await k.query('commit'); k.release();
      const [r1, r2] = await Promise.all(X), f = await op(n), p = await pago(o.id);
      if (r1.ok && !r2.ok && (orden[0] ? f.status === 'confirmed' && p.dev === 0 : f.status === 'cancelled' && p.st === 'released')) uno++; else console.log('    ', i, f.status, p, r1, r2);
      if (f.status === 'confirmed') await M.cancelarMayoreoNegocio(B, n, 'otro', DUENA);
    }
    ok(uno === 4, `vale la primera, y la otra oye que ya cambió (${uno}/4)`);

    console.log('33 · El teléfono de quien compra, y sus datos');
    await ayer();
    await M.guardarComprador(U, datos);
    const a33 = (await pedir([cola(6)], { oc: 'PO-33' })).numero, oa33 = await op(a33), ve33 = async () => (await M.vistaMayoreo(a33, { negocio: B })).comprador, e33 = await ve33();
    await M.pasoMayoreo(B, a33, 'aceptar', DUENA); const v33 = await ve33(), f33 = await M.facturaMayoreo(a33, { negocio: B });
    const hace = async (h) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`update operations set status = 'done', stage = 'picked_up', done_at = now() - make_interval(hours => $2::int) where id = $1::bigint`, [oa33.id, h]); await c.query('commit'); } finally { c.release(); } return ve33(); };
    const d1 = await hace(20), d2 = await hace(25);
    ok(e33.telefono === null && e33.calle === null && !!v33.telefono && !!v33.calle && !!d1.telefono && d2.telefono === null && !!d2.calle, 'el mayorista ve el teléfono con el pedido aceptado y hasta 24 horas después; la calle se queda', { e33, v33, d1, d2 });
    ok(!('telefono' in f33.comprador) && !JSON.stringify(f33.comprador).includes(String(v33.telefono)) && /PO-33/.test(f33.comprador.ordenCompra) && !!f33.comprador.dir && !!(await M.vistaMayoreo(a33, { userId: U })).comprador.telefono, 'la factura lleva nombre, dirección y número de orden, sin teléfono', f33.comprador);
    const XP = cargarApp('apps/web/lib/datos/exportar.ts', { ...S, 'apps/web/lib/medios.ts': { mediosListos: () => true } }), cons = (await XP.datosDeCuenta(U)).find((x) => x.nombre === 'datos_de_tu_negocio_en_tus_pedidos'), filas = cons ? (await q(cons.sql, cons.args)).rows : [], dos = (await XP.datosDeCuenta(U2)).find((x) => x.nombre === 'datos_de_tu_negocio_en_tus_pedidos');
    ok(filas.some((x) => x.pedido === a33 && x.telefono && x.orden_compra === 'PO-33') && !(await q(dos.sql, dos.args)).rows.some((x) => x.pedido === a33), '«Descargar mis datos» trae los de cada pedido, solo los suyos', filas.slice(0, 1));
    ok((await M.quitarComprador(U)).ok && (await M.compradorDe(U)) === null && (await ve33()).nombre === 'Bodega La Esquina', '«Quitar mis datos» borra lo guardado; el pedido hecho conserva los suyos');

    }
    await q(`update mayoreo_settings set enabled = false where business_id = $1`, [B]);
    ok((await M.catalogoMayoreo(B, U)) === null && !(await pedir([cola(10)])).ok && (await M.vistaMayoreo(A7, { userId: U })) !== null, 'apagado, no se ofrece ni se pide, y los pedidos vivos siguen');
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    if (bpAntes) await q(`delete from fee_rules where id = $1::bigint`, [bpAntes]).catch(() => undefined);
    // 27 dic · Su sugerido se borra: suelto, plantilla-producto cuenta uno de más.
    try { const T = `(select id from service_templates where key = $1)`, K = [`prd3_${RUN}`]; await q(`update items set template_id = null where template_id in ${T}`, K); for (const t of ['item_text_reviews', 'catalogo_frases']) await q(`delete from ${t} where template_id in ${T}`, K); await q(`delete from service_templates where key = $1`, K); }
    catch (e) { fallas++; console.log('  ✗ su sugerido no se quitó:', String(e.message).slice(0, 200)); }
    await q(`update businesses set status = 'suspended' where id = any($1)`, [[B, OTRO, TIENDA]]).catch(() => undefined); await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} prd3-mayoreo: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
