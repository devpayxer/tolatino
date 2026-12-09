// Prueba al revés del encargo cobrarahora (9 dic; decisión BJ): «Cobrar ahora» del repartidor independiente NUNCA da pérdida a To'Latino. El guardián
// cobrarAhoraSinPerdida: el piso de la base (cobrar_ahora_piso) con el costo de Stripe de la configuración y su mínimo de 50 ¢, el trigger
// delivery_rates_sin_perdida que lo exige al guardar una tarifa, los valores de fábrica sin pérdida y nuevaTarifa que lo pregunta a la base antes de
// insertar y lo dice en español e inglés. Solo textos (sin base): cada caso siembra el defecto y el guardián lo caza ([guardián] en la salida); los
// controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa en la base, de punta a punta en pruebas/e2e/din9wcobro.cjs.
// Uso: node pruebas/alreves/alrevesCobrarAhoraSinPerdida.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const G = 'cobrarAhoraSinPerdida', L = 'apps/web/lib/reparto-tarifas.ts';
const PI = archivoUltimaFn('cobrar_ahora_piso'), TR = archivoUltimaFn('delivery_rates_sin_perdida');
const TRG = 'create trigger delivery_rates_sin_perdida before insert on delivery_rates for each row execute function delivery_rates_sin_perdida();';
const PISO_TS = "const piso = (await c.query<{ fijo_min: number; bp_min: number }>(`select fijo_min, bp_min from cobrar_ahora_piso($1::integer, $2::integer)`, [v.cashout_threshold_cents, v.cashout_min_cents])).rows[0]!;\n";
const casos = [
  // [qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) El piso de la base.
  ['el costo de Stripe fijo en 1.5 % (no lee Configuración › Dinero)', PI, "costo_bp integer := coalesce(cfg_int('connect_instant_bp'), 150);", 'costo_bp integer := 150;', true],
  ['sin el mínimo de 50 ¢ de Stripe', PI, 'minimo_stripe constant integer := 50;', 'minimo_stripe constant integer := 0;', true],
  ['el fijo solo mira el porcentaje (en $10 cobra menos que el mínimo de Stripe)', PI, 'fijo_min := greatest(minimo_stripe, ceil(greatest(p_umbral, 0)::numeric * costo_bp / 10000)::integer);', 'fijo_min := ceil(greatest(p_umbral, 0)::numeric * costo_bp / 10000)::integer;', true],
  ['el fijo cubre el costo en el mínimo para cobrar, no en el umbral', PI, 'fijo_min := greatest(minimo_stripe, ceil(greatest(p_umbral, 0)::numeric * costo_bp / 10000)::integer);', 'fijo_min := greatest(minimo_stripe, ceil(greatest(p_min, 0)::numeric * costo_bp / 10000)::integer);', true],
  ['el % de encima no tiene que cubrir el costo de Stripe', PI, 'bp_min := greatest(costo_bp, ((minimo_stripe - 1)::bigint * 10000 / m0)::integer + 1);', 'bp_min := greatest(0, ((minimo_stripe - 1)::bigint * 10000 / m0)::integer + 1);', true],
  // (2) El trigger.
  ['sin el trigger al guardar una tarifa', TR, TRG + '\n', '', true],
  ['una migración nueva quita el trigger', TR, '\ncommit;', '\ndrop trigger if exists delivery_rates_sin_perdida on delivery_rates;\ncommit;', true],
  ['una migración nueva desactiva el trigger', TR, '\ncommit;', '\nalter table delivery_rates disable trigger delivery_rates_sin_perdida;\ncommit;', true],
  ['el trigger no mira el % de encima', TR, "  if new.cashout_bp < p.bp_min then\n", "  if false and new.cashout_bp < p.bp_min then\n", true],
  ['el trigger no mira el fijo', TR, "  if new.cashout_fixed_cents < p.fijo_min then\n", "  if new.cashout_fixed_cents < 0 then\n", true],
  ['una función nueva del trigger que deja pasar todo', TR, '\ncommit;', '\ncreate or replace function delivery_rates_sin_perdida() returns trigger language plpgsql as $$ begin return new; end $$;\ncommit;', true],
  // (3) Los valores de fábrica.
  ['el cargo fijo de fábrica vuelve a 50 ¢ ($50 → 50 ¢ contra 75 ¢ de Stripe)', TR, 'alter column cashout_fixed_cents set default 99;', 'alter column cashout_fixed_cents set default 50;', true],
  ['el % de fábrica vuelve a 1 % ($100 → $1.00 contra $1.50)', TR, 'alter column cashout_bp set default 200;', 'alter column cashout_bp set default 100;', true],
  ['el umbral de fábrica sube a $100 (el fijo de $0.99 no cubre $1.50)', TR, 'alter column cashout_threshold_cents set default 5000;', 'alter column cashout_threshold_cents set default 10000;', true],
  // (4) La pantalla.
  ['nuevaTarifa no pregunta el piso (solo la base lo dice, sin palabras)', L, PISO_TS, 'const piso = { fijo_min: 0, bp_min: 0 };\n', true],
  ['nuevaTarifa calcula el costo en TypeScript', L, PISO_TS, 'const piso = { fijo_min: Math.max(50, Math.ceil(v.cashout_threshold_cents * 150 / 10000)), bp_min: 150 };\n', true],
  ['el mensaje solo en español', L, "`With these amounts, “Cash out now” would cost To'Latino more than it charges", "`Con esos montos, «Cobrar ahora» le costaría a To'Latino más de lo que cobra", true],
  ['nuevaTarifa deja pasar el % de encima', L, 'if (v.cashout_fixed_cents < piso.fijo_min || v.cashout_bp < piso.bp_min) {', 'if (v.cashout_fixed_cents < piso.fijo_min) {', true],
  // Controles: no deben caer.
  ['control: un cargo fijo de fábrica más alto ($1.20)', TR, 'alter column cashout_fixed_cents set default 99;', 'alter column cashout_fixed_cents set default 120;', false],
  ['control: un mínimo de Stripe más alto (60 ¢)', PI, 'minimo_stripe constant integer := 50;', 'minimo_stripe constant integer := 60;', false],
  ['control: otras palabras en el mensaje', L, 'Con este umbral, el cargo fijo tiene que ser al menos', 'Con ese umbral, el cargo fijo debe ser al menos', false],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nEl guardián caza cada defecto');
  for (const [forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
