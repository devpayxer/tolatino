// Prueba al revés del guardián codigoUnaSolaVez (Seguridad · S-94, 24 dic): los códigos que salen a un teléfono se emiten y se gastan por una sola función.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([codigoUnaSolaVez]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'codigoUnaSolaVez', L = 'apps/web/lib/codigos.ts', C = 'apps/web/lib/cuenta.ts';
const casos = [
  [G, L, "    await anularCodigos(c, x.tel, x.fin);\n", ""],
  [G, L, "    await candado(c, x.tel, x.fin);\n", ""],
  [G, L, "    if (tope) return tope;\n", ""],
  [G, L, "where phone = $1 and purpose = $2 and used_at is null`, [tel, fin]", "where phone = $1 and purpose = $2 and used_at is null and id = 0`, [tel, fin]"],
  [G, L, "  await candado(c, tel, fin);\n", ""],
  [G, L, "purpose = $2 and used_at is null and expires_at", "($2 = $2) and used_at is null and expires_at"],
  [G, L, " limit 1 for update`", " limit 1`"],
  [G, L, "f.attempts >= MAX_INTENTOS_CODIGO || ", ""],
  [G, L, " || n >= MAX_INTENTOS_TELEFONO_HORA", ""],
  [G, L, "set attempts = attempts + 1", "set attempts = attempts"],
  [G, L, "  await anularCodigos(c, tel, fin); // el usado", "  // el usado"],
  [G, L, "MAX_INTENTOS_CODIGO = 5", "MAX_INTENTOS_CODIGO = 500"],
  [G, L, "MAX_INTENTOS_TELEFONO_HORA = 15", "MAX_INTENTOS_TELEFONO_HORA = 9999"],
  [G, L, ' and ${GRUPO("purpose")} = ${GRUPO("$2::text")}', ""],
  [G, L, "then ${x} else 'sesion' end)", "then 'sesion' else 'sesion' end)"],
  [G, L, "normal: { tel: 5,", "normal: { tel: 500,"],
  [G, L, "REENVIO_SEG = 30", "REENVIO_SEG = 1"],
  [G, 'apps/web/lib/banco-cobro.ts', 'export async function gastarCodigoBanco(', 'export const otraForma = async (t: string) => (await import("./codigos")).huellaCodigo(t, "1");\nexport async function gastarCodigoBanco('],
  [G, C, '  return consumirCodigo(c, tel, "claim_call", codigo);', '  await c.query("update otp_codes set used_at = now() where phone = $1", [tel]);\n  return "ok";'],
  [G, 'apps/web/lib/perfil.ts', '    const v = await consumirCodigo(c, tel, "phone_change", String(codigo ?? ""));\n    if (v !== "ok") return v;', '    const v = await consumirCodigo(c, tel, "phone_change", String(codigo ?? ""));\n    if (v !== "ok") throw new Error(v);'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
