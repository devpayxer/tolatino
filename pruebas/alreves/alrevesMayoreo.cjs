// Prueba al revés del guardián mayoreoPrecioDeLaBase (22 dic, Productos P-3: el pedido al por mayor) y de las dos políticas nuevas de rlsTablasDelicadas.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'mayoreoPrecioDeLaBase', RL = 'rlsTablasDelicadas';
const L = 'apps/web/lib/', M = L + 'mayoreo.ts', K = L + 'mayoreo-comun.ts', E = L + 'encargos.ts', CI = L + 'encargos-ciclo.ts', S = 'packages/db/migrations/0557_mayoreo.sql', AP = 'apps/web/app/panel/acciones-mayoreo.ts', PL = 'apps/web/app/admin/acciones-planes.ts';
const casos = [
  [G, M, 'unit = pr.cents + E.extra;', 'unit = l.visto;'],
  [G, M, 'if (l.visto !== unit) cambio.push(', 'if (false) cambio.push('],
  [G, M, 'if (p.total !== est) alto(', 'if (false) alto('],
  [G, M, '(cajas.get(it.id) ?? 0) + q', 'q'],
  [G, M, 'if (falta) alto(', 'if (falta && modo === "delivery") alto('],
  [G, M, 'if (conTarjeta && est > r.tope) alto(', 'if (conTarjeta && sub > r.tope) alto('],
  [G, M, 'if (r.soloNegocios && !comp?.giro) alto(', 'if (false) alto('],
  [G, M, ', bp: r.bp }, c)', ' }, c)'],
  [G, K, 'e.c < cents) {', 'true) {'],
  [G, K, 'oferta != null && oferta < cents', 'oferta != null'],
  [G, M, "await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'full' order by payments.id for update`, [id]);\n", ''],
  [G, M, 'if (visto !== t.total) return', 'if (false) return'],
  [G, M, 'if (l.falta) return', 'if (false) return'],
  [G, M, 'const llave = `mfal-${lineaId}`;', 'const llave = `mfal-${lineaId}-${Date.now()}`;'],
  [G, E, 'coalesce(m.q_propuesta, m.q_pedida) - m.q_falta', 'm.q_pedida'],
  [G, CI, '      await cajasVuelven(c, opId);\n', ''],
  [G, L + 'reparto-comun.ts', ' and not ${a}.mayoreo', ''],
  [G, L + 'mercado.ts', "and kind = 'market_order' and not mayoreo and", "and kind = 'market_order' and"],
  [G, L + 'cobros.ts', 'const com = x.bp != null ?', 'const com = false ?'],
  [G, S, 'z.c0 <= z.c', 'false'],
  [G, S, 'or new.qty > old.qty', ''],
  [G, S, 'not mayoreo_puede_salir(new.id)', 'false'],
  [G, S, 'before insert on drive_deliveries for each row execute function mayoreo_sin_reparto()', 'before insert on drive_deliveries for each row when (false) execute function mayoreo_sin_reparto()'],
  [G, M, 'where operation_id = $1::bigint and not $2::boolean', 'where operation_id = $1::bigint and $2::boolean is not null'],
  [G, AP, 'if (!conDinero(a)) return SIN_DINERO;', ''],
  // Mayorista confirmado.
  [G, S, 'mayoreo_comision_bp(new.business_id) then raise', 'new.mayoreo_bp then raise'],
  [G, S, 'then least(d.mayor, d.merc) else', 'then d.mayor else'],
  [G, S, "coalesce(mayorista_estado(p_negocio) = 'confirmado', false)", 'true'],
  [G, S, "f.kind = 'merc' and f.effective_from <= now() order by f.effective_from desc, f.id desc limit 1)) as merc", "f.kind = 'mayor' and f.effective_from <= now() order by f.effective_from desc, f.id desc limit 1)) as merc"],
  [G, S, 'coalesce((select m.comision_bp from margen_vigente(b.city_id) m),', 'coalesce((select null::int),'],
  [G, S, "check (kind not in ('merc', 'mayor') or fixed_cents = 0)", 'check (fixed_cents >= 0)'],
  [G, S, 'es_su_negocio(new.staff_id, array[new.business_id]) or ', ''],
  [G, S, 'before update or delete on mayorista_confirmaciones', 'before delete on mayorista_confirmaciones'],
  [G, S, 'after update of category_id, subcategory_ids on businesses', 'after update of name on businesses'],
  [G, M, 'mayoreo_comision_bp(b.id) as bp', '500 as bp'],
  [G, PL, 'if (!s || !s.puede("plan", "aprobar")) return { ok: false, mensaje: E2("Tu rol no confirma', 'if (!s) return { ok: false, mensaje: E2("Tu rol no confirma'],
  [G, PL, "    await c.query(`select pg_advisory_xact_lock(hashtext('pedido:' || $1))`, [id]);\n", ''],
  [RL, S, "create policy acceso on compradores to tolatino_app\n  using (coalesce((select acceso_texto()) like 'sistema:%', false)", 'create policy acceso on compradores to tolatino_app\n  using ((select acceso_ve_todo())'],
  [RL, S, 'alter table operation_comprador force row level security;\n', ''],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
for (const [g, f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r[0] ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)})${r[1] ? ' → ' + r[1].trim().slice(0, 170) : ''}`);
  if (r[0]) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
