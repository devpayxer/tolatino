// Prueba al revés del guardián puestoAlUnirCuentas (24 dic: el puesto de mercado al unir dos cuentas). Se inyecta el defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'puestoAlUnirCuentas';
const F = 'apps/web/lib/datos/fusionar.ts', MD = 'packages/db/mapa-de-datos.json', M = 'packages/db/migrations/0713_puesto_al_unir_cuentas.sql', S = 'packages/db/migrations/0558_puestos.sql', E = 'pruebas/e2e/fusion-puestos.cjs';
const SOLO = ' and not fusion_en_curso(old.vendedor_id, new.vendedor_id)';
// [archivo, texto, reemplazo, lo que el guardián dice]
const casos = [
  [MD, '"exporta": "puestos_que_llevas", "fusion": "mover"', '"exporta": "puestos_que_llevas", "fusion": "no"', 'pasa a la que queda'],
  [F, "  const tablas: Record<string, number> = {}, quedan", "  await c.query(`update users set status = 'merged' where id = $1::uuid`, [o.desde]);\n  const tablas: Record<string, number> = {}, quedan", 'ANTES de cerrar la cuenta'],
  [F, "  const tablas: Record<string, number> = {}, quedan", "  await c.query(`update mercado_puestos set vendedor_id = $1::uuid where vendedor_id is null`, [o.hacia]);\n  const tablas: Record<string, number> = {}, quedan", 'por su cuenta'],
  [M, 'if old.vendedor_id is not null and new.vendedor_id is not null and', 'if false and', 'no cambia de una persona a otra'],
  [M, `is distinct from old.vendedor_id${SOLO} then`, 'is distinct from old.vendedor_id and coalesce(current_setting(\'tl.otra\', true), \'\') = \'\' then', 'no cambia de una persona a otra'],
  [M, `         or (new.vendedor_id is distinct from old.vendedor_id and new.vendedor_id is not null${SOLO})) then`, '         ) then', 'ni el vendedor ni el mercado'],
  [M, '(new.nombre, new.lugar, new.dias, new.status,', '(new.nombre, new.lugar, new.dias,', 'lo que el vendedor no cambia'],
  [M, '(select acceso_negocio()) is not null and ((new.status, new.hidden_reason, new.hidden_by)', '(select acceso_negocio()) is not null and ((new.hidden_reason, new.hidden_by)', 'no lo cambia el mercado'],
  [M, ' or (old.removed_at is not null and new.removed_at is null)', '', 'quitado no vuelve'],
  [S, "'banned', 'merged') and new.status is distinct", "'banned') and new.status is distinct", 'vuelve al mercado'],
  [F, 'encima: { puesto_apartados: { pasa:', 'encima: { otra_cosa: { pasa:', 'CON_LA_OTRA'],
  [E, 'si el mercado lo quita mientras se unen, gana el mercado', 'carrera', 'la prueba no comprueba'],
];
let bien = 0;
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  let l = '';
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); }
  catch (e) { l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`) && x.includes(dice)) ?? ''; }
  finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: ${dice})${l ? ' → ' + l.trim().slice(0, 170) : ''}`);
  if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
