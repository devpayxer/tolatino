// Prueba al revés del guardián salidaTiendaDevuelve (S-82, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'salidaTiendaDevuelve', L = 'apps/web/lib/', A = L + 'apartados.ts', LA = L + 'layaway.ts', E = L + 'encargos.ts', C = L + 'encargos-ciclo.ts', AE = L + 'apartados-encargo.ts', NE = L + 'encargo-no-entregado.ts', S = L + 'salida-tienda.ts';
let bien = 0, total = 0;
const casos = [
  [A, '    if (!(await voyADecirlo(idem))) return;', '', 'barrerApartados'],
  [C, '  if (!(await voyADecirlo(`ccx-${opId}`))) return;', '', 'avisarEncargoVencido'],
  [A, 'await deber(c, { opId: x.op, idem, motivo: { es: "Canceló', 'void ({ opId: x.op, idem, motivo: { es: "Canceló', 'apartadoCliente'],
  [A, 'await deber(c, { opId: x.op, idem, motivo: { es: "No lo tiene', 'void ({ opId: x.op, idem, motivo: { es: "No lo tiene', 'apartadoNegocio'],
  [A, 'await deber(c, { opId: x.op, idem, motivo: { es: "El apartado venció', 'void ({ opId: x.op, idem, motivo: { es: "El apartado venció', 'barrerApartados'],
  [A, '    await deberCaja(c, op, u.num);\n', '', 'pasarACaja'],
  [A, 'if (hecho && enCaja) {', 'if (false) {', 'cobrarApartado'],
  [A, 'const ago = await estaAgotado(c, l.item), hay', 'const ago = false, hay', 'apartadoCliente'],
  [A, '      if (ago) return no(', '      if (false) return no(', 'apartadoNegocio'],
  [LA, '  await soltarCuotas(x.op);\n  // Lo que', '  // Lo que', 'cancelarPlan'],
  [LA, " and lp.status = 'cancelled' order by p.id`, [opId, yaMismo]", ' order by p.id`, [opId, yaMismo]', 'soltarCuotas'],
  [LA, 'if (x.kind === "balance" && x.lst === "cancelled") await soltarCuotas(x.op);', 'if (false) void 0;', 'repararPlanes'],
  [LA, 'await deberPlan(c, x, v.siCancela.cargo,', 'await deberPlan(c, x, 0,', 'cancelarPlan'],
  [LA, 'if (vivo !== "active" && vivo !== "late") return no(', 'if (false) return no(', 'pagarCuota'],
  [LA, 'if (l.cancelado) return { ...(l.ok ? no(', 'if (false) return { ...(l.ok ? no(', 'pagarCuota'],
  [LA, 'if (!p.vivo) {', 'if (false) {', 'liquidarCuota'],
  [LA, 'else if (["cancelled", "declined", "expired"].includes(x.ost)', 'else if (x.ost !== "pending"', 'repararPlanes'],
  [LA, 'Math.round((pagado * p.cargo) / 100) : 0,', 'Math.round((pagado * 20) / 100) : 0,', 'el cargo del acuerdo aceptado'],
  [LA, 'sum(cobro_queda(p.id))', 'sum(amount_cents - refunded_cents)', 'por su cuenta'],
  [C, '      await tomarCobros(c, opId);\n', '', 'cobrarEncargo'],
  [AE, 'if (a.que === "no") await deber(c, {', 'if (a.que === "no") void ({', 'encargoNegocio'],
  [NE, 'if (sola) await deber(c, {', 'if (sola) void ({', 'noEntregado'],
  [NE, '  await dicho(llave);\n', '', 'avisarNormal'],
  [S, 'order by p.id for update`', 'for update`', 'por id'],
  [S, '  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "cobros" });\n', '', 'cero cobros'],
  [S, 'if (dicha) await c.query(', 'await c.query(', 'sigue viva'],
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
