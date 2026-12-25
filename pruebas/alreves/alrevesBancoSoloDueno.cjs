// Prueba al revés del guardián bancoSoloDueno (1147, 24 dic): el banco de la cuenta de cobro lo cambia solo el dueño, con código y aviso.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([bancoSoloDueno]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'bancoSoloDueno', A = 'apps/web/app/panel/acciones-cobros.ts', L = 'apps/web/lib/banco-cobro.ts', P = 'apps/web/app/panel/[id]/[[...r]]/page.tsx', C = 'apps/web/app/panel/Cobros.tsx';
const casos = [
  [G, A, "  if (!(await esElDueno(a))) return { ok: false, mensaje: SOLO_DUENO };\n  if (!(await cuentaProtegida", "  if (!(await cuentaProtegida"],
  [G, A, "  if (!(await esElDueno(a))) return { ok: false, mensaje: SOLO_DUENO };\n  if (!acct)", "  if (!acct)"],
  [G, A, "pedirCodigoBanco(a.yo.phone)", "pedirCodigoBanco(String(id))"],
  [G, A, "  if (mal) return { ok: false, mensaje: mal };\n", ""],
  [G, A, "  await avisarBancoAbierto(a);\n", ""],
  [G, A, "    await actualizarCuenta(a.negocio.id);\n    if (await", "    if (await"],
  [G, A, "    if (!(await cuentaSigueSinBanco(a.negocio.id, acct))) return SIN_ACCESO;\n", ""],
  [G, A, " and (owner_user_id is null or cuenta_que_queda(owner_user_id) = cuenta_que_queda($2::uuid))", ""],
  [G, A, "return (await c.query<{ a: string }>(`select stripe_account_id as a from stripe_accounts where business_id = $1 and (owner_user_id is null or cuenta_que_queda(owner_user_id) = cuenta_que_queda($2::uuid))", "return (await c.query<{ a: string }>(`select stripe_account_id as a from stripe_accounts where business_id = $1"],
  [G, A, "charges_enabled as on from stripe_accounts where business_id = $1 and (owner_user_id is null or cuenta_que_queda(owner_user_id) = cuenta_que_queda($2::uuid))", "charges_enabled as on from stripe_accounts where business_id = $1"],
  [G, C, "(protegida ? pedirCodigo : conectar)()", "pedirCodigo()"],
  [G, C, "onClick: protegida ? pedirCodigo : conectar", "onClick: conectar"],
  [G, A, "if (await cuentaProtegida(a.negocio.id)) return no(", "if (false) return no("],
  [G, L, "  if (a.soloVer) return false;\n", ""],
  [G, L, "else cuenta_que_queda(b.owner_user_id) = cuenta_que_queda($2::uuid) end as si", "else true end as si"],
  [G, L, "m.kind = 'owner' and m.status = 'active'", "m.status = 'active'"],
  [G, L, " or bank_last4 is not null as si", " as si"],
  [G, L, 'consumirCodigo(c, a.yo.phone, "bank_change", codigo)', 'consumirCodigo(c, a.yo.phone, "data_export", codigo)'],
  [G, L, 'if (v !== "ok") return', 'if (v === "demasiados") return'],
  [G, L, "'cobros.cambiar_banco'", "'cobros.abrir'"],
  [G, L, 'avisar(a.yo.id, "biz_banco_abierto"', 'avisar(a.yo.id, "biz_stripe_on"'],
  [G, L, " and email_verified", ""],
  [G, P, 'dueno: await (await import("@/lib/banco-cobro")).esElDueno(acc)', "dueno: true"],
  [G, C, "off: c.pending || !dueno", "off: c.pending"],
  [G, "packages/db/migrations/1147_cambiar_banco_con_codigo.sql", "('biz_banco_abierto', 'crit', null,", "('biz_banco_abierto', 'crit', 'cobros',"],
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
