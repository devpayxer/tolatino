// Prueba al revés del encargo cobrarahora (9 dic; decisión BJ): «Cobrar ahora» del repartidor independiente NUNCA da pérdida a To'Latino. El guardián
// cobrarAhoraSinPerdida: el piso de la base (cobrar_ahora_piso) con el costo del pago al momento de Costos › Connect (cargo por pago + % con mínimo de
// 50 ¢), el trigger delivery_rates_sin_perdida que lo exige al guardar una tarifa (y va después de subir las viejas), los valores de fábrica sin pérdida,
// Costos › Connect con el mínimo por pago y nuevaTarifa que lo pregunta a la base antes de insertar y lo dice en español e inglés. Solo textos (sin base): cada caso siembra el defecto y el guardián lo caza ([guardián] en la salida); los
// controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa en la base, de punta a punta en pruebas/e2e/din9wcobro.cjs.
// Uso: node pruebas/alreves/alrevesCobrarAhoraSinPerdida.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const G = 'cobrarAhoraSinPerdida', L = 'apps/web/lib/reparto-tarifas.ts';
const PI = archivoUltimaFn('cobrar_ahora_piso_con'), PV = archivoUltimaFn('cobrar_ahora_tarifas_vivas'), PC = archivoUltimaFn('platform_config_cobrar_ahora'), TR = archivoUltimaFn('delivery_rates_sin_perdida'), MS = archivoUltimaFn('connect_instant_min_cents'), CM = archivoUltimaFn('connect_costo_mes');
const TRG = 'create trigger delivery_rates_sin_perdida before insert on delivery_rates for each row execute function delivery_rates_sin_perdida();';
const PISO_TS = "const piso = (await c.query<{ fijo_min: number; bp_min: number }>(`select fijo_min, bp_min from cobrar_ahora_piso($1::integer, $2::integer)`, [v.cashout_threshold_cents, v.cashout_min_cents])).rows[0]!;\n";
const COSTO_MES = "coalesce(sum(greatest(connect_instant_min_cents(), ceil(p.amount_cents * coalesce(cfg_int('connect_instant_bp'), 150) / 10000.0)::bigint)) filter (where p.kind = 'instant'), 0)";
const casos = [
  // [qué se siembra, archivo, texto a cambiar, por qué, debe caer, (segundo texto, su cambio)]
  // (1) y (2) El piso de la base.
  ['el mínimo de Stripe en 0 ¢', MS, '$$ select 50 $$', '$$ select 0 $$', true],
  ['el % de Stripe fijo en 1.5 % (no lee lo que le pasan)', PI, 'costo_bp integer := coalesce(p_costo_bp, 150);', 'costo_bp integer := 150;', true],
  ['sin el cargo por pago: en $50 el fijo de $0.99 perdería 1 ¢', PI, 'costo_pago integer := coalesce(p_costo_pago, 25);', 'costo_pago integer := 0;', true],
  ['el piso de hoy sin el cargo por pago de Configuración', PI, "cfg_int('connect_pago_cents')) x", '0) x', true],
  ['el fijo sin el cargo por pago', PI, 'fijo_min := costo_pago + greatest(', 'fijo_min := greatest(', true],
  ['el fijo cubre el costo en el mínimo para cobrar, no en el umbral', PI, 'ceil(greatest(p_umbral, 0)::numeric * costo_bp / 10000)', 'ceil(greatest(p_min, 0)::numeric * costo_bp / 10000)', true],
  ['el % de encima sin el cargo por pago', PI, 'bp_min := greatest(costo_bp + ceil(costo_pago::numeric * 10000 / m0)::integer, ', 'bp_min := greatest(costo_bp, ', true],
  ['el % de encima sin el mínimo en el primer monto', PI, ', ((costo_pago + minimo_stripe - 1)::bigint * 10000 / m0)::integer + 1);', ', 0);', true],
  // (3) El trigger y la migración que no cae.
  ['sin el trigger al guardar una tarifa', TR, TRG + '\n', '', true],
  ['una migración nueva quita el trigger', TR, '\ncommit;', '\ndrop trigger if exists delivery_rates_sin_perdida on delivery_rates;\ncommit;', true],
  ['una migración nueva desactiva el trigger', TR, '\ncommit;', '\nalter table delivery_rates disable trigger delivery_rates_sin_perdida;\ncommit;', true],
  ['el trigger no mira el % de encima', TR, '  if new.cashout_bp < p.bp_min then\n', '  if false and new.cashout_bp < p.bp_min then\n', true],
  ['el trigger no mira el fijo', TR, '  if new.cashout_fixed_cents < p.fijo_min then\n', '  if new.cashout_fixed_cents < 0 then\n', true],
  ['el trigger deja pasar sin piso a quien cobra hasta 2 veces al día', TR, '  if new.cashout_per_day = 0 then return new; end if;', '  if new.cashout_per_day <= 2 then return new; end if;', true],
  ['una función nueva del trigger que deja pasar todo', TR, '\ncommit;', '\ncreate or replace function delivery_rates_sin_perdida() returns trigger language plpgsql as $$ begin return new; end $$;\ncommit;', true],
  ['el trigger se pone ANTES de subir las tarifas viejas (la migración cae en el despliegue)', TR, TRG + '\n', '', true, '\ndo $$\ndeclare v record;', '\n' + TRG + '\ndo $$\ndeclare v record;'],
  ['la migración sube las tarifas a números fijos (no al piso de la base)', TR, 'fijo := greatest(v.cashout_fixed_cents, p.fijo_min); bp := greatest(v.cashout_bp, p.bp_min);', 'fijo := 100; bp := 200;', true],
  ['la migración copia una tarifa cuyo piso no cabe sin apagar «Cobrar ahora»', TR, 'veces := 0;', 'veces := v.cashout_per_day;', true],
  // (7) Las tarifas vivas (revisión 2).
  ['una programada «tapada» por otra que empieza DESPUÉS (la primera manda entre las dos fechas y no se sube)', PV, 'y.effective_from = r.effective_from', 'y.effective_from >= r.effective_from', true],
  ['la migración recorre todas las tarifas y no las vivas', TR, 'select r.* from cobrar_ahora_tarifas_vivas() r\n     where r.cashout_per_day > 0\n', 'select r.* from delivery_rates r\n     where r.cashout_per_day > 0\n', true],
  // (8) Los costos de Configuración (revisión 2).
  ['sin el trigger de los costos en Configuración', PC, 'create trigger platform_config_cobrar_ahora before insert or update or delete on platform_config for each row execute function platform_config_cobrar_ahora();\n', '', true],
  ['el trigger de los costos no mira el cargo por pago', PC, "g := case when k = 'connect_pago_cents' then v else cfg_int('connect_pago_cents') end;", "g := cfg_int('connect_pago_cents');", true],
  ['borrar la fila del costo (vuelve al de fábrica) no se mira', PC, "if tg_op = 'DELETE' then v := c.def;", "if tg_op = 'DELETE' then return old;", true],
  ['el trigger de los costos sin el candado compartido', PC, "  perform pg_advisory_xact_lock(hashtext('cobrar_ahora_piso'));   -- el mismo candado que delivery_rates_sin_perdida\n", '', true],
  ['el «no» de los costos solo en español', PC, " / with that cost, «Cash out now» in % would lose money: raise its rate first (flat fee at least % cents, past the threshold at least % basis points)',\n      x.nombre, x.fijo_min, x.bp_min, x.nombre, x.fijo_min, x.bp_min", "',\n      x.nombre, x.fijo_min, x.bp_min", true],
  ['el «no» de la tarifa solo en español', TR, " / «Cash out now» would lose money: the flat fee (% cents) does not cover what the instant payout costs up to the threshold; at least % cents', new.cashout_fixed_cents, p.fijo_min, new.cashout_fixed_cents, p.fijo_min", "', new.cashout_fixed_cents, p.fijo_min", true],
  ['cambiarConfig no pregunta antes de guardar un costo', 'apps/web/lib/config.ts', 'if (k === "connect_instant_bp" || k === "connect_pago_cents") {', 'if (false) {', true],
  ['Configuración enseña el «no» de los costos solo en español', 'apps/web/app/admin/acciones-config.ts', 'mensaje: r.en ? E2(r.msg, r.en) : r.msg', 'mensaje: r.msg', true],
  // (4) Los valores de fábrica.
  ['el fijo de fábrica en $0.99 (en $49.34 a $50.00 pierde 1 ¢ contra 25 ¢ + 75 ¢)', TR, 'alter column cashout_fixed_cents set default 100;', 'alter column cashout_fixed_cents set default 99;', true],
  ['el % de fábrica en 1.99 % (en $50.01 no cubre 25 ¢ + 1.5 %)', TR, 'alter column cashout_bp set default 200;', 'alter column cashout_bp set default 199;', true],
  ['el umbral de fábrica sube a $100 (el fijo de $1.00 no cubre $1.75)', TR, 'alter column cashout_threshold_cents set default 5000;', 'alter column cashout_threshold_cents set default 10000;', true],
  // (5) Costos › Connect.
  ['Costos › Connect vuelve al % de la suma (sin el mínimo por pago)', CM, COSTO_MES, "ceil(coalesce(sum(p.amount_cents) filter (where p.kind = 'instant'), 0) * coalesce(cfg_int('connect_instant_bp'), 150) / 10000.0)", true],
  // (6) La pantalla.
  ['nuevaTarifa no pregunta el piso (solo la base lo dice, sin palabras)', L, PISO_TS, 'const piso = { fijo_min: 0, bp_min: 0 };\n', true],
  ['nuevaTarifa calcula el costo en TypeScript', L, PISO_TS, 'const piso = { fijo_min: 25 + Math.max(50, Math.ceil(v.cashout_threshold_cents * 150 / 10000)), bp_min: 200 };\n', true],
  ['el mensaje solo en español', L, "`With these amounts, “Cash out now” would cost To'Latino more than it charges", "`Con esos montos, «Cobrar ahora» le costaría a To'Latino más de lo que cobra", true],
  ['nuevaTarifa deja pasar el % de encima', L, 'if (v.cashout_per_day > 0 && (v.cashout_fixed_cents < piso.fijo_min || v.cashout_bp < piso.bp_min)) {', 'if (v.cashout_per_day > 0 && (v.cashout_fixed_cents < piso.fijo_min)) {', true],
  ['nuevaTarifa deja pasar sin piso a quien cobra hasta 2 veces al día', L, 'if (v.cashout_per_day > 0 && (', 'if (v.cashout_per_day > 2 && (', true],
  // Controles: no deben caer.
  ['control: un cargo fijo de fábrica más alto ($1.25)', TR, 'alter column cashout_fixed_cents set default 100;', 'alter column cashout_fixed_cents set default 125;', false],
  ['control: un mínimo de Stripe más alto (60 ¢)', MS, '$$ select 50 $$', '$$ select 60 $$', false],
  ['control: otras palabras al final del «no» de los costos', 'apps/web/lib/config.ts', 'y vuelve a cambiar el costo.`', 'y luego cambia el costo.`', false],
  ['control: otras palabras en el mensaje', L, 'Con este umbral, el cargo fijo tiene que ser al menos', 'Con ese umbral, el cargo fijo debe ser al menos', false],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nEl guardián caza cada defecto');
  for (const [forma, f, a, b, debeCaer, a2, b2] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a) || (a2 && !orig.includes(a2))) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${(orig.includes(a) ? a2 : a).slice(0, 70)}`); continue; }
    const sembrado = orig.replace(a, () => b);
    fs.writeFileSync(ruta, a2 ? sembrado.replace(a2, () => b2) : sembrado);
    let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
