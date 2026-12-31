// Prueba al revés del guardián razonesDeCita (Seguridad · S-87, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'razonesDeCita', L = 'apps/web/lib/', RZ = L + 'cita-razones.ts', S = L + 'citas-salidas.ts', F = L + 'citas-flujo.ts', N = L + 'citas-negocio.ts', NA = L + 'citas-no-atendida.ts', P = L + 'planes.ts', A = L + 'ayuda-cita.ts', U = L + 'urgencia-otra.ts';
let bien = 0, total = 0;
const casos = [
  [RZ, 'tarde:       { vuelve: "si_no_perdio"', 'tarde:       { vuelve: true', 'devuelve lo que se perdió'],
  [RZ, "('no_llego', 'negocio', 'nadie_vino', 'silencio', 'lic_vencida')", "('no_llego', 'negocio')", 'REPONEN_SQL no dice lo mismo'],
  [RZ, "('no_atendio', 'nadie_vino', 'silencio', 'lic_vencida')", "('no_atendio')", 'SIN_AYUDA_SQL no dice lo mismo'],
  [NA, "then 'nadie_vino' else 'no_atendio' end, details", "then 'nadie_vino' else 'otra_cosa' end, details", '«otra_cosa» no está en cita-razones'],
  [NA, "then 'nadie_vino' else 'no_atendio' end, details", "then 'otra_mas' else 'no_atendio' end, details", '«otra_mas» no está en cita-razones'],
  [NA, "    `update operations o set status = 'cancelled'", "    `update operations o set cancel_reason = 'otra_cosa', updated_at = now()`; `update operations o set status = 'cancelled'", '«otra_cosa» no está en cita-razones'],
  [RZ, 'nadie_vino:  { vuelve: true, llave: "cx-"', 'nadie_vino:  { vuelve: true, llave: "ayr-"', 'la lista de razones no se lee'],
  [F, 'const deuda = await deberDevolucion(c, { opId: o.id, razon, perdio: pierde, actorId: userId });', 'const deuda = null as string | null;', 'que cancela el cliente'],
  [N, 'deuda = await deberDevolucion(c, { opId: o.id, razon: "negocio", actorId });', '', 'que cancela el negocio'],
  [NA, '.deberDevolucion(c, { opId, razon, actorId: q.actorId })', '.anotar(opId)', 'por «No me atendieron»'],
  [U, 'deuda = await deberDevolucion(c, { opId: o.id, razon, perdio: false, actorId: userId });', '', 'de una urgencia que se cancela'],
  [U, '  if (deuda && D.length)', '  await devolverPago({} as never);\n  if (deuda && D.length)', 'segundo camino'],
  [S, '  if (!vuelveTodo(x.razon, x.perdio === true)) return null;\n', '', 'nunca lo que se perdió'],
  [S, 'idem = llaveCita(x.razon, o.num, o.hid);', 'idem = `x-${o.num}`;', 'con la llave de su razón'],
  [RZ, '=== "si_no_perdio" && !perdio);', '=== "si_no_perdio");', 'solo si no se perdió'],
  [N, '  const o = cita!, D = await saldar(deuda!)', '  await devolverPago({} as never);\n  const o = cita!, D = await saldar(deuda!)', 'segundo camino'],
  [L + 'planes.ts', 'export ', 'const OTRA = `insert into refund_dues (operation_id) values (1)`;\nexport ', 'se escribe solo por'],
  ['packages/db/migrations/0735_la_llegada.sql', 'alter table help_requests add', 'create table if not exists refund_dues (x int);\nalter table help_requests add', 'una sola migración'],
  [F, 'if (deuda) await avisarSuDinero(deuda, L);', '', 'dice lo que pasó con el dinero'],
  [N, '  await dicho(deuda!);\n', '', 'después se marca dicho'],
  [NA, '  await dicho(deuda);\n', '', 'después se marca dicho'],
  [P, 'v.cancel_reason in ${REPONEN_SQL}', "v.cancel_reason in ('no_llego')", 'sale de cita-razones'],
  [A, 'not in ${SIN_AYUDA_SQL}', "<> 'no_atendio'", 'no se amplía en la Ayuda'],
  ['packages/db/migrations/0735_la_llegada.sql', "'nadie_vino', 'silencio')))))", "'silencio')))))", 'no conoce «nadie_vino»'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${Z.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
