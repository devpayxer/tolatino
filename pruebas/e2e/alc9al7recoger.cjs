// 13 dic (9al-7, decisión BQ; plan docs/diseno/plan/alcohol.md §7.1 y §4.2) · «Para recoger»: el mostrador del negocio y los casos de la cola «alc», de
// punta a punta, con la librería REAL de la revisión (apps/web/lib/alcohol-id.ts y alcohol-edad.ts, transpiladas con ts-servidor.cjs) contra la base
// (0440 y 0444). Lo que hace la app corre como su rol (tolatino_app: RLS, sin ser el dueño); lo que se prepara y se mira, como el dueño. Todo en UNA
// transacción que se deshace al final.
//   1. Un pedido con alcohol para recoger no pasa a «Lo recogió» (picked_up) sin una revisión en regla: la base lo frena con el hint «sin_revision»
//      (el que acciones-pedidos.ts › pedidoPaso traduce al texto del panel). Con la revisión «ok» del mostrador (revisarId «equipo»), sí.
//   2. Un «no» después del «ok» le quita el valor: vuelve a frenar. Un pedido a domicilio o sin alcohol no lo toca esta regla.
//   3. Los casos: un «menor» en el mostrador abre el caso de la persona con prioridad alta; un segundo hecho suma al MISMO caso; tres pedidos
//      distintos sin identificación en 90 días abren uno; declarar «ok» después de un «menor» (pasada la espera) abre «menor_reintenta» alto.
//   4. La app no abre casos a mano (alcohol_caso_abrir sin execute para la app ni para PUBLIC).
// Uso: DATABASE_URL=… node pruebas/e2e/alc9al7recoger.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { randomUUID } = require('crypto');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

(async () => {
  const t0 = Date.now();
  const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  let sp = 0, cola = Promise.resolve();
  const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`).catch(() => {}); throw e; } };
  const comoApp = async (f) => { await C.query('set session authorization tolatino_app'); try { return await f(); } finally { await C.query('reset session authorization').catch(() => {}); } };
  const B = { db: () => ({ query: (...a) => enFila(() => conSp(() => comoApp(() => C.query(...a)))) }), tx: (f) => enFila(() => conSp(() => comoApp(() => f(C)))) };
  const q = (t, v = []) => enFila(() => conSp(() => C.query(t, v)));
  const v1 = async (t, v = []) => (await q(t, v)).rows[0];
  // Una escritura como la app con la marca de quien pide: el error entero (mensaje y hint), o null si entró.
  const comoAppErr = async (acc, t, v = []) => { try { await enFila(() => conSp(() => comoApp(async () => { await C.query(`select set_config('tolatino.acceso', $1, true)`, [acc]); return C.query(t, v); }))); return null; } catch (e) { return e; } };
  const atrasar = (t, v = []) => enFila(() => conSp(async () => { await C.query('set local session_replication_role = replica'); const r = await C.query(t, v); await C.query('set local session_replication_role = origin'); return r; }));

  try {
    const AC = cargar('apps/web/lib/acceso-db.ts', { './db': B });
    const ED = cargar('apps/web/lib/alcohol-edad.ts', { './acceso-db': AC });
    const ID = cargar('apps/web/lib/alcohol-id.ts', { './acceso-db': AC, './alcohol-edad': ED });

    const usuario = async (n) => (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text`,
      [await tel.telNuevo((t, v) => v1(t, v)), n])).id;
    const [ana, bea, cora, fede] = [await usuario('Ana'), await usuario('Bea'), await usuario('Cora'), await usuario('Fede')];
    const NEG = 'sabor-dominicano';
    await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2::uuid, 'staff', 'Fede Prueba', 'active')`, [NEG, fede]);
    let nOp = 0;
    const pedido = async ({ cliente = ana, modo = 'pickup', etapa = 'ready', alcohol = true } = {}) => (await v1(
      `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, client_key, alcohol)
       values ($1, 'order', 'hzl', $2, $3::uuid, 'confirmed', $4, $5, 'app', $6::uuid, $7) returning id::text`,
      [`T9AL7-${Date.now().toString(36)}-${++nOp}`, NEG, cliente, etapa, modo, randomUUID(), alcohol])).id;
    const hoy = (await v1(`select hoy_en_ciudad('hzl')::text as h`)).h, [hy, hm, hd] = hoy.split('-').map(Number);
    const hace = (anios, dias = 0) => { const d = new Date(Date.UTC(hy - anios, hm - 1, hd - dias)); return d.toISOString().slice(0, 10); };
    const vista = (o = {}) => ({ vista: true, tipo: 'licencia', estado: 'PA', nacimiento: hace(34), vence: `${hy + 4}-06-30`, fotoCoincide: true, nombreCoincide: true, sobrio: true, ...o });
    // «Lo recogió» como lo escribe cambiarPaso (lib/pedidos.ts › entregado, pickup), como la app y con la marca del negocio.
    const recogio = (op) => comoAppErr(`negocio:${NEG}`, `update operations set status = 'done', stage = 'picked_up', done_at = now() where id = $1::bigint`, [op]);

    console.log('\n1. Para recoger: sin revisión no se entrega');
    const op1 = await pedido();
    const e1 = await recogio(op1);
    ok(e1 && e1.hint === 'sin_revision' && /no tiene una revisión de identificación en regla/.test(e1.message), `sin revisión, la base frena «Lo recogió» con el hint sin_revision (${e1 ? e1.hint : 'entró'})`);
    ok((await v1(`select stage from operations where id = $1::bigint`, [op1])).stage === 'ready', 'el pedido sigue «listo»');
    const r1 = await ID.revisarId(fede, 'equipo', op1, vista());
    ok(r1.ok && r1.resultado === 'ok' && r1.entregar, `el mostrador revisa (revisarId «equipo»): «ok» y puede entregar (${r1.ok ? r1.resultado : r1.msg.es})`);
    ok((await recogio(op1)) === null && (await v1(`select stage from operations where id = $1::bigint`, [op1])).stage === 'picked_up', 'con la revisión en regla, «Lo recogió» entra');

    console.log('\n2. Un «no» después del «ok»; domicilio y sin alcohol');
    const op2 = await pedido();
    const a = await ID.revisarId(fede, 'equipo', op2, vista()), b = await ID.revisarId(fede, 'equipo', op2, { vista: false, motivo: 'se_nego' });
    ok(a.ok && b.ok && b.resultado === 'se_nego' && !b.entregar, 'el «no» después del «ok» se registra');
    const e2 = await recogio(op2);
    ok(e2 && e2.hint === 'sin_revision', 'y vuelve a frenar «Lo recogió» (el «ok» anterior ya no vale)');
    const op3 = await pedido({ alcohol: false });
    ok((await recogio(op3)) === null, 'un pedido para recoger SIN alcohol se entrega como siempre');
    const op4 = await pedido({ modo: 'delivery', etapa: 'on_the_way' });
    const e4 = await comoAppErr(`negocio:${NEG}`, `update operations set stage = 'delivered' where id = $1::bigint`, [op4]);
    ok(!e4 || e4.hint !== 'sin_revision', `un pedido a domicilio no lo frena el mostrador (la puerta la revisa el repartidor)${e4 ? ` · otro motivo: ${String(e4.message).slice(0, 60)}` : ''}`);
    const e5 = await comoAppErr(`negocio:${NEG}`, `update operations set details = details where id = $1::bigint`, [op2]);
    ok(e5 === null, 'el disparador solo mira el cambio de etapa (otra columna no lo despierta)');

    console.log('\n3. La cola «alc»');
    const caso = (u) => v1(`select q.id::text, q.priority, q.status, (select count(*)::int from alcohol_casos c where c.queue_item_id = q.id) as n,
                                   (select array_agg(c.kind order by c.id) from alcohol_casos c where c.queue_item_id = q.id) as kinds
                              from queue_items q where q.queue = 'alc' and q.subject_kind = 'user' and q.subject_id = $1 and q.status = 'open'`, [u]);
    const opM = await pedido({ cliente: bea });
    const rm = await ID.revisarId(fede, 'equipo', opM, vista({ nacimiento: hace(19) }));
    const cM = await caso(bea);
    ok(rm.ok && rm.resultado === 'menor' && cM && cM.priority === 'alta' && cM.n === 1 && cM.kinds[0] === 'id_menor', `un «menor» en el mostrador abre el caso de la persona, prioridad alta (${cM ? `${cM.priority} · ${cM.kinds}` : 'sin caso'})`);
    const cf = await v1(`select c.business_id, c.operation_id::text as op, c.city_id, c.detail->>'donde' as donde from alcohol_casos c where c.queue_item_id = $1::bigint`, [cM.id]);
    ok(cf.business_id === NEG && cf.op === opM && cf.city_id === 'hzl' && cf.donde === 'mostrador', 'el caso guarda el negocio, el pedido, la ciudad y dónde (sin la fecha tecleada)');
    const opM2 = await pedido({ cliente: bea });
    await ID.revisarId(fede, 'equipo', opM2, vista({ sobrio: false }));
    const cM2 = await caso(bea);
    ok(cM2 && cM2.id === cM.id && cM2.n === 2 && cM2.kinds[1] === 'id_tomado', 'otro hecho de la misma persona suma al MISMO caso abierto (no abre otro)');
    let cR = null;
    for (let i = 0; i < 3; i++) { await ID.revisarId(fede, 'equipo', await pedido({ cliente: cora }), { vista: false, motivo: 'no_esta' }); if (i === 1) cR = await caso(cora); }
    ok(cR === undefined || cR === null, 'dos pedidos sin identificación todavía no abren caso');
    const c3 = await caso(cora);
    ok(c3 && c3.kinds.includes('id_repetido') && c3.priority === 'normal', `al tercer pedido distinto en 90 días, sí (prioridad normal) (${c3 ? c3.kinds : 'sin caso'})`);
    const dani = await usuario('Dani');
    const dm = await ED.declararEdad(dani, hace(19), 'checkout');
    ok(dm.ok && dm.resultado === 'menor' && !(await caso(dani)), 'declarar «menor» la primera vez no abre caso (es la regla de 9al-2)');
    await atrasar(`update age_attestations set declared_at = declared_at - interval '25 hours' where user_id = $1::uuid`, [dani]);
    const dk = await ED.declararEdad(dani, hace(30), 'checkout');
    const cD = await caso(dani);
    ok(dk.ok && dk.despuesDeMenor === true && cD && cD.priority === 'alta' && cD.kinds[0] === 'menor_reintenta', `«ok» después de un «menor» (pasada la espera): caso menor_reintenta, alto (${cD ? cD.kinds : 'sin caso'})`);

    console.log('\n4. La app no abre casos a mano');
    const e6 = await comoAppErr(`equipo:${fede}`, `select alcohol_caso_abrir($1::uuid, 'hzl', 'id_menor', null, null, '{}'::jsonb, true)`, [ana]);
    ok(e6 && /permission denied|permiso/i.test(e6.message), 'alcohol_caso_abrir: la app no la ejecuta');
    const pub = await v1(`select has_function_privilege('public', 'alcohol_caso_abrir(uuid, text, text, text, bigint, jsonb, boolean)', 'execute') as p,
                                 (select prosecdef from pg_proc where proname = 'alcohol_caso_abrir') as def`);
    ok(pub.p === false && pub.def === false, 'ni PUBLIC; y corre con los permisos de quien la llama (solo la llaman los disparadores)');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cayó: ${String(e?.stack ?? e).slice(0, 600)}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} FALLAS` : ''} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
