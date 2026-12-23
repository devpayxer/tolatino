// Prueba al revés del encargo 9w-12o1 (6 dic; dos líneas de LAUNCH «→ 9w-12»): la llamada que entra sin número verificado se puentea solo con el PIN
// del servidor (llamadaPinSinVerificar) y la ida programada que esperó la verificación de su vuelta sale con su ventana corrida y avisada
// (idaCorridaSeAvisa).
//   A. La base dice «no» (una transacción que se deshace): la ventana no se corre sin la marca del despacho, sin espera anotada ni hacia atrás; la espera
//      no se escribe a mano ni se borra; el PIN (sal y huella) no cambia, sus intentos no suben fuera de «pin» y un PIN a medias no entra; con el PIN
//      bien, una llamada que no espera el PIN no se puentea.
//   B. Cada guardián caza su defecto ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// De punta a punta: pruebas/e2e/lla9w12o1.cjs.
// Uso: node pruebas/alreves/alreves9w12o1.cjs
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
    const { L, CIF, suelta, v1, falla, atrasar, mandaoAceptado, telDe, uIndep } = X;
    const m = await mandaoAceptado();
    const marca = (k, v) => suelta(`select set_config($1, $2, true)`, [k, v]);
    const correr = (min) => `update shipments s set window_start = s.window_start + interval '${min} minutes', window_end = s.window_end + interval '${min} minutes' from operations o where o.id = s.operation_id and o.number = '${m.numero}'`;
    // La ventana (la de un pedido programado: dentro de una hora).
    await atrasar(`update shipments s set when_mode = 'later', window_start = now() + interval '1 hour', window_end = now() + interval '2 hours' from operations o where o.id = s.operation_id and o.number = $1`, [m.numero]);
    let f = await falla(correr(10));
    ok(/la ventana la escoge la otra persona/.test(f ?? ''), `sin la marca del despacho no se corre (${(f ?? 'pasó').slice(0, 70)})`);
    await marca('tl.ventana_corrida', '1');
    f = await falla(correr(10));
    ok(/solo se corre la ventana de la ida que esperó/.test(f ?? ''), `con la marca pero sin espera anotada, tampoco (${(f ?? 'pasó').slice(0, 70)})`);
    f = await falla(correr(-10));
    ok(/solo se corre hacia adelante/.test(f ?? ''), `hacia atrás, no (${(f ?? 'pasó').slice(0, 70)})`);
    f = await falla(`update shipments s set window_end = s.window_end + interval '20 minutes', window_start = s.window_start + interval '10 minutes' from operations o where o.id = s.operation_id and o.number = $1`, [m.numero]);
    ok(/entera/.test(f ?? ''), `alargándola, no (${(f ?? 'pasó').slice(0, 70)})`);
    await marca('tl.ventana_corrida', '0');
    // La espera.
    f = await falla(`insert into delivery_leg_waits (leg_id, operation_id, city_id) values ($1::bigint, $2::bigint, 'hzl')`, [m.leg, m.op]);
    ok(/la escribe el despacho/.test(f ?? ''), `la espera no se anota a mano (${(f ?? 'pasó').slice(0, 70)})`);
    await marca('tl.despacho_espera', '1');
    await suelta(`insert into delivery_leg_waits (leg_id, operation_id, city_id) values ($1::bigint, $2::bigint, 'hzl')`, [m.leg, m.op]);
    f = await falla(`update delivery_leg_waits set held_at = held_at - interval '1 hour' where leg_id = $1::bigint`, [m.leg]);
    ok(/no cambian/.test(f ?? ''), `ni desde cuándo espera, ni con la marca (${(f ?? 'pasó').slice(0, 70)})`);
    f = await falla(`delete from delivery_leg_waits where leg_id = $1::bigint`, [m.leg]);
    ok(/nada se borra/.test(f ?? ''), `ni se borra (${(f ?? 'pasó').slice(0, 70)})`);
    await marca('tl.despacho_espera', '0');
    // El PIN.
    const i = await L.pedirLlamada({ userId: uIndep }, m.leg, 'counterpart');
    const k = await v1(`select id::text, pin_salt as sal from masked_calls k where k.leg_id = $1::bigint order by k.id desc limit 1`, [m.leg]);
    await marca('tl.llamada', '1');
    f = await falla(`update masked_calls set pin_hash = $2 where id = $1::bigint`, [k.id, CIF.huella('llamada-pin:otra:00')]);
    ok(/el PIN no cambian/.test(f ?? ''), `su huella no se cambia (${(f ?? 'pasó').slice(0, 70)})`);
    f = await falla(`update masked_calls set pin_tries = pin_tries + 1 where id = $1::bigint`, [k.id]);
    ok(/solo esperando el PIN/.test(f ?? ''), `sus intentos no suben fuera de «pin» (${(f ?? 'pasó').slice(0, 70)})`);
    await marca('tl.llamada', '0');
    const r = await v1(`select r from llamada_pin($1::bigint, 'v3:sim-alreves-9w12o1', $2)`, [k.id, CIF.huella(`llamada-pin:${k.sal}:${i.pin}`)]);
    const k2 = await v1(`select status from masked_calls where id = $1::bigint`, [k.id]);
    ok(r.r === 'ignorado' && k2.status === 'intent', `con el PIN bien, una llamada que no espera el PIN no se puentea (${r.r}, ${k2.status})`);
    // Revisión de Sonnet · La llamada_tomar de la app anterior (o SQL directo) no toma un intento con PIN.
    const hInes = CIF.huella(await telDe(uIndep));
    const tv = await suelta(`select id from llamada_tomar($1, 'v3:sim-alreves-9w12o1-vieja', 'simulador')`, [hInes]);
    const k3 = await v1(`select status from masked_calls where id = $1::bigint`, [k.id]);
    ok(tv.rows.length === 0 && k3.status === 'intent', `llamada_tomar (la vieja) no toma un intento con PIN (${tv.rows.length} filas, ${k3.status})`);
    // Los intentos del PIN nunca bajan (esperando el PIN, con 1 mal).
    await atrasar(`update masked_calls set status = 'pin', call_ref = 'v3:sim-alreves-9w12o1-baja', pin_tries = 1, claimed_at = now() where id = $1::bigint`, [k.id]);
    await marca('tl.llamada', '1');
    f = await falla(`update masked_calls set pin_tries = 0 where id = $1::bigint`, [k.id]);
    ok(/de uno en uno/.test(f ?? ''), `esperando el PIN, sus intentos no bajan (${(f ?? 'pasó').slice(0, 70)})`);
    await marca('tl.llamada', '0');
    f = await falla(`select llamada_intentar_pin($1::bigint, 'driver', 'counterpart', $2::uuid, $3, 'simulador', $4, null)`, [m.leg, uIndep, CIF.huella(await telDe(uIndep)), 'a'.repeat(32)]);
    ok(/el PIN no es válido/.test(f ?? ''), `un intento con sal y sin huella no entra (${(f ?? 'pasó').slice(0, 70)})`);
  } catch (e) {
    ok(false, `se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
}

const MIG = 'packages/db/migrations/0304_llamada_pin_y_ida_corrida.sql', MIG6 = 'packages/db/migrations/0306_llamar_en_pedidos_de_comida_y_mercado.sql', L = 'apps/web/lib/llamada.ts', V = 'apps/web/lib/voz-proveedor.ts';
const CP = 'apps/web/lib/compa/canales-proveedor.ts', MD = 'apps/web/app/(app)/mandao/Mandao.tsx', M = 'apps/web/lib/mandao-cliente.ts', O = 'apps/web/lib/repartidor-ofertas.ts';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // La llamada sin verificar.
  ['llamadaPinSinVerificar', 'sin verificar se puentea igual', MIG6, 'if p_verificado is not true then', 'if false then', true],
  ['llamadaPinSinVerificar', 'el intento sin PIN (app anterior) se puentea sin verificar', MIG6, "if motivo is null and p_verificado is not true and k.pin_hash is null then motivo := 'sin_pin'; end if;", '', true],
  ['llamadaPinSinVerificar', 'el PIN mal, sin tope', MIG6, "coalesce(cfg_int('llamada_pin_intentos'), 3)", '999', true],
  ['llamadaPinSinVerificar', 'el PIN vale para cualquier llamada (no solo la que lo espera)', MIG6, "if k.id is null or k.status <> 'pin' or k.call_ref is distinct from p_ref then r := 'ignorado'", "if k.id is null then r := 'ignorado'", true],
  ['llamadaPinSinVerificar', 'el PIN en claro en la base', MIG, "pin_hash text check (pin_hash ~ '^[a-f0-9]{64}$')", 'pin_hash text', true],
  ['llamadaPinSinVerificar', 'el PIN con Math.random', L, 'String(randomInt(0, 100))', 'String(Math.floor(Math.random() * 100))', true],
  ['llamadaPinSinVerificar', 'la llamada que entra se da por verificada', L, '[e.deHuella, e.llamada, prov, e.verificado]', '[e.deHuella, e.llamada, prov, true]', true],
  ['llamadaPinSinVerificar', 'lo marcado va al registro del servidor', L, 'const hp = sal && e.digitos && ', 'console.log(e.digitos); const hp = sal && e.digitos && ', true],
  ['llamadaPinSinVerificar', 'verificado con cualquier atestación', V, 'p.shaken_stir_attestation === "A" && ', '', true],
  ['llamadaPinSinVerificar', 'Telnyx cuenta los intentos (no el servidor)', CP, 'maximum_tries: 1,', 'maximum_tries: 3,', true],
  ['llamadaPinSinVerificar', 'la pantalla no enseña el PIN', MD, 'setPinLl({ tramo: s.tramoId!, pin: r.pin })', 'setPinLl(null)', true],
  // Revisión de Sonnet: la base entera, no solo lib/llamada.ts.
  ['llamadaPinSinVerificar', 'la llamada_tomar vieja toma intentos con PIN', MIG, 'and m.provider = p_provider and m.pin_hash is null order by', 'and m.provider = p_provider order by', true],
  ['llamadaPinSinVerificar', 'otra función de la base puentea sin el PIN', MIG, "with u as (update masked_calls set status = 'blocked', end_reason = 'colgo_pin' where", "with u as (update masked_calls set status = 'bridging', end_reason = 'colgo_pin' where", true],
  ['llamadaPinSinVerificar', 'los intentos del PIN pueden bajar', 'packages/db/migrations/0565_llamada_que_sono.sql', 'new.pin_tries <> old.pin_tries + 1', 'new.pin_tries > old.pin_tries + 1', true],
  ['llamadaPinSinVerificar', 'control: otro comentario en la migración', MIG, 'Con «A» validado sigue como hoy.', 'Con «A» validado, como hoy.', false],
  // La ida corrida.
  ['idaCorridaSeAvisa', 'la espera no queda anotada', MIG, 'on conflict on constraint delivery_leg_waits_pkey do nothing;', 'on conflict do nothing;', true],
  ['idaCorridaSeAvisa', 'sin tope de Configuración', MIG, "make_interval(mins => coalesce(cfg_int('despacho_espera_corre_max_min'), 30))", "interval '1 day'", true],
  ['idaCorridaSeAvisa', 'el despacho corre la ventana sin su marca', MIG, "perform set_config('tl.ventana_corrida', '1', true);", '', true],
  ['idaCorridaSeAvisa', 'la ventana se deja correr hacia atrás', MIG, 'new.window_start <= old.window_start', "new.window_start < old.window_start - interval '1 hour'", true],
  ['idaCorridaSeAvisa', 'el aviso sin «una vez»', M, 'unaVez: `mdo-ida-corrida:${x.tramo}`', 'unaVez: undefined', true],
  ['idaCorridaSeAvisa', 'el barrido no avisa', O, '  await B.uno("idasCorridas", async () => (await import("./mandao-cliente")).avisarIdasCorridas());\n', '', true],
  ['idaCorridaSeAvisa', 'control: otro comentario en la migración', MIG, 'Decisión 9w-12o1 (la más segura y reversible', 'Decisión 9w-12o1 (la más segura y la más reversible', false],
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
