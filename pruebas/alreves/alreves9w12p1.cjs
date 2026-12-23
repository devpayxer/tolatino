// Prueba al revés del encargo 9w-12p1 (7 dic; LAUNCH «Llamar en los pedidos de comida y del mercado (9w-6)»): la llamada con número oculto del pedido de comida o del
// mercado vale solo con las MISMAS reglas que la de un tramo, y los guardianes lo vigilan (llamadaPinSinVerificar, ahora también con los pedidos).
//   A. La base dice «no» (una transacción que se deshace): quien no es parte, la entrega que ya terminó o que cambió de repartidor, un intento sin PIN o con el PIN
//      a medias, la misma llamada de un tramo y de un pedido a la vez, y la llamada_tomar vieja con un intento de un pedido.
//   B. Cada guardián caza su defecto ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// De punta a punta: pruebas/e2e/lla9w12p1.cjs.
// Uso: node pruebas/alreves/alreves9w12p1.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

async function base() {
  console.log('\nA. La base dice «no»');
  let X = null;
  try {
    X = await require('../lib/llamada-prueba.cjs').preparar();
    const { L, CIF, suelta, v1, falla, telDe, pide, otroUsuario, uFijo, uIndep, fijo, indep, NEG } = X;
    const pedido = async (driver, status = 'confirmed') => (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, confirmed_at, client_key, is_test, details, driver_id)
      values (nextval('operations_order_seq')::text, 'order', 'hzl', $1, $2::uuid, $3, 'accepted', 'delivery', 'app', 1000, 0, 1000, now(), now(), gen_random_uuid(), true, '{}'::jsonb, $4::bigint) returning id::text, number`, [NEG, pide, status, driver]));
    const marca = (k, v) => suelta(`select set_config($1, $2, true)`, [k, v]);
    const hFijo = CIF.huella(await telDe(uFijo)), hOtro = CIF.huella(await telDe(otroUsuario)), sal = 'a'.repeat(32), pinH = CIF.huella(`llamada-pin:${sal}:42`);
    const o = await pedido(fijo);
    const intento = (ped, de, a, user, h, ph = pinH) => falla(`select llamada_pedido_intentar_pin($1::bigint, $2, $3, $4::uuid, $5, 'simulador', $6, $7)`, [ped, de, a, user, h, ph === null ? null : sal, ph]);
    let f = await intento(o.id, 'driver', 'customer', otroUsuario, hOtro);
    ok(/no es parte de este viaje/.test(f ?? ''), `quien no es parte del pedido no llama (${(f ?? 'pasó').slice(0, 60)})`);
    f = await intento(o.id, 'driver', 'customer', uIndep, CIF.huella(await telDe(uIndep)));
    ok(/no es parte de este viaje/.test(f ?? ''), `otro repartidor no llama como el del pedido (${(f ?? 'pasó').slice(0, 60)})`);
    f = await intento(o.id, 'customer', 'customer', pide, CIF.huella(await telDe(pide)));
    ok(/no es parte de este viaje/.test(f ?? ''), `un cliente no llama a un cliente (${(f ?? 'pasó').slice(0, 60)})`);
    f = await intento(o.id, 'driver', 'customer', uFijo, hFijo, null);
    ok(/el PIN no es válido/.test(f ?? ''), `sin PIN no entra (${(f ?? 'pasó').slice(0, 60)})`);
    f = await intento(o.id, 'driver', 'requester', uFijo, hFijo);
    ok(/no es parte de este viaje/.test(f ?? ''), `con el papel de un tramo no entra (${(f ?? 'pasó').slice(0, 60)})`);
    const hecho = await pedido(fijo, 'done'), sin = await pedido(null);
    f = await intento(hecho.id, 'driver', 'customer', uFijo, hFijo);
    ok(/no está activo|no es parte/.test(f ?? ''), `un pedido entregado no (${(f ?? 'pasó').slice(0, 60)})`);
    f = await intento(sin.id, 'customer', 'driver', pide, CIF.huella(await telDe(pide)));
    ok(/no está activo|no es parte/.test(f ?? ''), `un pedido sin repartidor no (${(f ?? 'pasó').slice(0, 60)})`);
    // La forma de la fila.
    await marca('tl.llamada', '1');
    f = await falla(`insert into masked_calls (city_id, order_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at, pin_salt, pin_hash) values ('hzl', $1::bigint, 'driver', $2::uuid, 'requester', $3, 'simulador', now(), $4, $5)`, [o.id, uFijo, hFijo, sal, pinH]);
    ok(/masked_calls_pedido_papeles/.test(f ?? ''), `un pedido con el papel de un tramo no se guarda (${(f ?? 'pasó').slice(0, 70)})`);
    f = await falla(`insert into masked_calls (city_id, order_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at) values ('hzl', $1::bigint, 'driver', $2::uuid, 'customer', $3, 'simulador', now())`, [o.id, uFijo, hFijo]);
    ok(/masked_calls_pedido_pin/.test(f ?? ''), `un intento de un pedido sin PIN no se guarda (${(f ?? 'pasó').slice(0, 70)})`);
    f = await falla(`insert into masked_calls (city_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at, pin_salt, pin_hash) values ('hzl', 'driver', $1::uuid, 'requester', $2, 'simulador', now(), $3, $4)`, [uFijo, hFijo, sal, pinH]);
    ok(/masked_calls_destino/.test(f ?? ''), `ni de un tramo ni de un pedido no se guarda (${(f ?? 'pasó').slice(0, 70)})`);
    await marca('tl.llamada', '0');
    // El intento bueno, y lo que no se le puede hacer.
    const i = await L.pedirLlamadaPedido(uFijo, o.number);
    if (!i.ok) ok(false, `el intento bueno no entró: ${i.msg.es}`);
    const k = await v1(`select id::text, pin_salt as sal from masked_calls where order_id = $1::bigint order by masked_calls.id desc limit 1`, [o.id]);
    await marca('tl.llamada', '1');
    f = await falla(`update masked_calls set order_id = $2::bigint where id = $1::bigint`, [k.id, hecho.id]);
    ok(/quién, a quién, el plazo y el PIN no cambian/.test(f ?? ''), `a qué pedido pertenece no se cambia (${(f ?? 'pasó').slice(0, 70)})`);
    await marca('tl.llamada', '0');
    const r = await v1(`select r from llamada_pin($1::bigint, 'v3:sim-alreves-9w12p1', $2)`, [k.id, CIF.huella(`llamada-pin:${k.sal}:${i.pin}`)]);
    const k2 = await v1(`select status from masked_calls where id = $1::bigint`, [k.id]);
    ok(r.r === 'ignorado' && k2.status === 'intent', `con el PIN bien, una llamada que no espera el PIN no se puentea (${r.r}, ${k2.status})`);
    const tv = await suelta(`select id from llamada_tomar($1, 'v3:sim-alreves-9w12p1-vieja', 'simulador')`, [hFijo]);
    const k3 = await v1(`select status from masked_calls where id = $1::bigint`, [k.id]);
    ok(tv.rows.length === 0 && k3.status === 'intent', `llamada_tomar (la vieja) no toma el intento de un pedido (${tv.rows.length} filas, ${k3.status})`);
    // Con el PIN bien (esperando el PIN) pero el pedido ya cambió de repartidor: no se puentea.
    await X.atrasar(`update masked_calls set status = 'pin', call_ref = 'v3:sim-alreves-9w12p1-pin', claimed_at = now() where id = $1::bigint`, [k.id]);
    await X.atrasar(`update operations set driver_id = $2::bigint where id = $1::bigint`, [o.id, indep]);
    const r2 = await v1(`select r from llamada_pin($1::bigint, 'v3:sim-alreves-9w12p1-pin', $2)`, [k.id, CIF.huella(`llamada-pin:${k.sal}:${i.pin}`)]);
    const k4 = await v1(`select status, end_reason as m from masked_calls where id = $1::bigint`, [k.id]);
    ok(r2.r === 'fin' && k4.status === 'blocked' && k4.m === 'sin_parte', `PIN bien, pero el pedido ya es de otro repartidor: bloqueada (${r2.r}, ${k4.status}, ${k4.m})`);
    const destino = await suelta(`select tel from llamada_destino($1::bigint)`, [k.id]);
    ok(destino.rows.length === 0, 'y de una llamada que no está puenteada, la base no da a quién');
  } catch (e) {
    ok(false, `se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
}

const MIG = 'packages/db/migrations/0306_llamar_en_pedidos_de_comida_y_mercado.sql', L = 'apps/web/lib/llamada.ts', RT = 'apps/web/app/api/llamada/route.ts';
const LR = 'apps/web/app/_llamada/LlamarRepartidor.tsx', RP = 'apps/web/app/repartidor/Repartidor.tsx';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  ['llamadaPinSinVerificar', 'al entrar la llamada de un pedido no se vuelven a mirar las reglas', MIG, 'motivo := llamada_pedido_motivo(k.order_id, k.caller_role, k.callee_role, k.caller_user, k.caller_hash);', 'motivo := null;', true],
  ['llamadaPinSinVerificar', 'con el PIN bien, el pedido no se vuelve a mirar', MIG, 'por := llamada_pedido_motivo(k.order_id, k.caller_role, k.callee_role, k.caller_user, k.caller_hash);', 'por := null;', true],
  ['llamadaPinSinVerificar', 'el intento del pedido sin mirar si la entrega está activa', MIG, "  if not llamada_pedido_activo(p_order) then raise exception 'llamada: el viaje no está activo'; end if;\n", '', true],
  ['llamadaPinSinVerificar', 'el intento del pedido sin mirar quién llama', MIG, "  if not llamada_pedido_quien_es(p_order, p_de, p_user, p_hash) then raise exception 'llamada: no es parte de este viaje'; end if;\n", '', true],
  ['llamadaPinSinVerificar', 'el intento del pedido sin la ráfaga', MIG, "  if n >= coalesce(cfg_int('llamada_rafaga_10min'), 4) then raise exception 'llamada: espera'; end if;\n", '', true],
  ['llamadaPinSinVerificar', 'el intento del pedido sin el tope del mes', MIG, "  if not llamada_bajo_tope() then raise exception 'llamada: tope del mes'; end if;\n  perform set_config('tl.llamada', '1', true);\n  update masked_calls set status = 'expired' where caller_hash = p_hash and status = 'intent';\n  insert into masked_calls (city_id, order_id,", "  perform set_config('tl.llamada', '1', true);\n  update masked_calls set status = 'expired' where caller_hash = p_hash and status = 'intent';\n  insert into masked_calls (city_id, order_id,", true],
  ['llamadaPinSinVerificar', 'los pedidos sin el interruptor', MIG, "when not flag_en_ciudad('reparto.llamada_oculta', (select o.city_id from operations o where o.id = p_order)) then 'apagada'", '', true],
  ['llamadaPinSinVerificar', 'un intento de un pedido sin PIN', MIG, 'masked_calls_pedido_pin check (order_id is null or pin_hash is not null)', 'masked_calls_pedido_pin check (true)', true],
  ['llamadaPinSinVerificar', 'una llamada puede cambiar de pedido', 'packages/db/migrations/0565_llamada_que_sono.sql', 'new.leg_id, new.operation_id, new.order_id, new.caller_role', 'new.leg_id, new.operation_id, new.caller_role', true],
  ['llamadaPinSinVerificar', '«Llamar» en un pedido no lleva su PIN', L, '[p.id, p.de, p.a, userId, h, prov, P.sal, P.h]), numeroVoz, P.pin)', '[p.id, p.de, p.a, userId, h, prov, P.sal, P.h]), numeroVoz, "00")', true],
  ['llamadaPinSinVerificar', 'la pantalla del cliente no enseña el PIN', LR, 'setPin(r.pin);', 'setPin(null);', true],
  ['llamadaPinSinVerificar', 'la pantalla del repartidor no enseña el PIN del pedido', RP, 'setPinP({ pedido: numero, pin: r.pin });', 'setPinP(null);', true],
  ['llamadaPinSinVerificar', 'la ruta de un pedido devuelve todo', RT, 'NextResponse.json({ ok: true, numero: q.numero, vence: q.vence, pin: q.pin })', 'NextResponse.json(q)', true],
  ['migracionConTope', 'la migración 0306 sin tope de candado aunque su «references operations» bloquea esa tabla', MIG, "set local lock_timeout = '5s';\nset local statement_timeout = '1min';\n", '', true],
  ['llamadaPinSinVerificar', 'quien llama como repartidor no es el que lleva el pedido', MIG, "d.status = 'active' and d.user_id is not distinct from p_user", "d.status = 'active'", true],
  ['llamadaPinSinVerificar', 'el cliente puede ser cualquiera', MIG, "when 'customer' then p_user is not null and o.user_id is not distinct from p_user", "when 'customer' then p_user is not null", true],
  ['llamadaPinSinVerificar', 'un pedido sin confirmar (o ya entregado) cuenta como activo', MIG, "and o.status = 'confirmed' and d.status = 'active')", "and d.status = 'active')", true],
  ['llamadaPinSinVerificar', 'un repartidor que ya no está activo cuenta como activo', MIG, "and o.status = 'confirmed' and d.status = 'active')", "and o.status = 'confirmed')", true],
  ['llamadaPinSinVerificar', 'la base da el teléfono de un cliente sin verificar', MIG, "when 'customer' then (select u.phone from operations o join users u on u.id = o.user_id where o.id = m.order_id and u.phone_verified_at is not null)", "when 'customer' then (select u.phone from operations o join users u on u.id = o.user_id where o.id = m.order_id)", true],
  ['llamadaPinSinVerificar', 'la base da el teléfono de un repartidor sin verificar', MIG, "where o.id = m.order_id and u.phone_verified_at is not null)\n                              when 'customer'", "where o.id = m.order_id)\n                              when 'customer'", true],
  ['llamadaPinSinVerificar', 'control: otro comentario en la migración', MIG, 'la llamada con número oculto se extiende a repartidor ↔ cliente', 'la llamada con número oculto se extiende al repartidor ↔ cliente', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nB. Cada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    const n = orig.split(a).length - 1;
    if (n !== 1) { total++; console.log(`  ✗ ${forma}: el texto a cambiar está ${n} veces en ${f} (tiene que estar una): ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}

(async () => {
  await base();
  guardianes();
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  if (bien !== total || !limpio) process.exit(1);
})();
