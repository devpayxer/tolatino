// Prueba al revés del guardián precioSegunModelo (24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'precioSegunModelo', M = 'apps/web/lib/modelo-precios.ts', C = 'apps/web/lib/citas.ts', N = 'apps/web/lib/citas-negocio.ts', S = 'apps/web/lib/servicios.ts', A = 'apps/web/app/panel/acciones-servicios.ts';
let bien = 0, total = 0;
const casos = [
  [M, '(cadaSilla(m) ? silla ?? negocio : negocio)', '(silla ?? negocio)', 'solo manda con sillas rentadas'],
  [C, '.map((h) => ({ ...h, cents: cadaSilla(x.model) ? h.cents : null })), precio', ', precio', 'sin mirar cómo trabaja'],
  [N, 'not ($3::boolean and (i.sub', 'not ((i.sub', 'sin mirar cómo trabaja'],
  [S, 'cents: cadaSilla(x.model) ? h.cents : null', 'cents: h.cents', 'sin mirar cómo trabaja'],
  [A, 'if (cambian.length && firmaCambios(cambian) !== String(visto ?? "")) return no(', 'if (false) return no(', 'sin que el dueño los haya visto'],
  [A, 'else staff_services.price_cents end', 'else null end', 'pisa el precio de cada silla'],
  [A, ' and not (member_id = any($2::uuid[]))`', '`', 'borra el precio guardado'],
  [A, 'p.model !== modelo) return no(', 'p.model !== modelo) void no(', 'un editor abierto'],
  [C, 'export async function citasPublica(', 'const otra = `select z.price_cents from staff_services z`;\nexport async function citasPublica(', 'en 2 consultas'],
  [N, '=== "silla") return nadie(', '=== "otra") return nadie(', 'cuyo depósito quedó en la cuenta de una silla'],
  [A, 'if (rubroDe(a.negocio.category_id) && model !== "emp") return OTRAS_REGLAS;', '', 'modeloGuardar guarda reglas de Belleza'],
  [A, '    if (rubroDe(a.negocio.category_id)) return OTRAS_REGLAS;\n    const resp = [15, 30, 60, 180].includes(Number(p?.resp)) ? Number(p.resp) : 30, cxh', '    const resp = [15, 30, 60, 180].includes(Number(p?.resp)) ? Number(p.resp) : 30, cxh', 'citasGuardar guarda reglas de Belleza'],
  [A, '    if (rubroDe(a.negocio.category_id)) return OTRAS_REGLAS;\n    if (!UUID.test(String(miembro))) return no("Esa silla no existe."', '    if (!UUID.test(String(miembro))) return no("Esa silla no existe."', 'sillaGuardar guarda reglas de Belleza'],
  ['apps/web/app/panel/Panel.tsx', '(c.ruta.sub === "sillas" && c.ofi)', 'false', 'no abre sus propias Citas'],
  ['apps/web/lib/oficios.ts', 'export ', 'const otra = `select s.price_cents from staff_services s`;\nexport ', 'entra en la lista'],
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
