// Prueba al revés del guardián razonesDeCita (Seguridad · S-87, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'razonesDeCita', L = 'apps/web/lib/', RZ = L + 'cita-razones.ts', S = L + 'citas-salidas.ts', F = L + 'citas-flujo.ts', N = L + 'citas-negocio.ts', NA = L + 'citas-no-atendida.ts', P = L + 'planes.ts', A = L + 'ayuda-cita.ts';
let bien = 0, total = 0;
const casos = [
  [RZ, 'tarde:       { vuelve: "si_no_perdio"', 'tarde:       { vuelve: true', 'devuelve lo que se perdió'],
  [RZ, "('no_llego', 'negocio', 'lic_vencida', 'nadie_vino', 'silencio')", "('no_llego', 'negocio')", 'REPONEN_SQL no dice lo mismo'],
  [RZ, "('no_atendio', 'lic_vencida', 'nadie_vino', 'silencio')", "('no_atendio')", 'SIN_AYUDA_SQL no dice lo mismo'],
  [NA, "cancel_reason = 'no_atendio', details", "cancel_reason = 'otra_cosa', details", 'no está en cita-razones'],
  [F, '      await deberDevolucion(c, { opId: o.id, razon, perdio: pierde });', '', 'que cancela el cliente'],
  [N, '    await deberDevolucion(c, { opId: o.id, razon: "negocio" });', '', 'que cancela el negocio'],
  [NA, '.deberDevolucion(c, { opId, razon: "no_atendio" })', '.cerrarDebidas(opId)', 'por «No me atendieron»'],
  [S, '  if (!seDebe(x.razon, x.perdio === true)) return;\n', '', 'nunca lo que se perdió'],
  [S, 'on conflict (operation_id) do nothing`, [x.opId', '`, [x.opId', 'una por cita'],
  [RZ, '=== "si_no_perdio" && !perdio);', '=== "si_no_perdio");', 'solo si no se perdió'],
  [S, "where d.done_at is null and d.created_at < now() - interval '5 minutes'", "where d.done_at is null and o.scheduled_at > now() - interval '10 days'", 'sin límite de días'],
  [S, "  await cerrarDebidas(numero ?", "  if (0) await cerrarTodas(numero ?", 'cierra lo que ya no se debe'],
  [S, "(r.status = 'done' or r.manual_at is not null) or p.status", "r.status <> 'failed' or p.status", 'lo que pasó de verdad'],
  [S, '  if (otra) return otra;\n', '', 'se dice «en camino»'],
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
