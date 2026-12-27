// Prueba al revés del guardián cuentasDelCarro (24 dic, Va-1: placas y título, garantía, tasa, «desde» y «gratis» de un carro los dice el dealer, nunca la app).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([cuentasDelCarro]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cuentasDelCarro', A = 'apps/web/lib/autos.ts', C = 'apps/web/lib/autos-comun.ts', P = 'apps/web/lib/autos-publico.ts', U = 'apps/web/app/panel/Autos.tsx', D = 'apps/web/app/(app)/n/[id]/Dealer.tsx';
const M = 'packages/db/migrations/1049_placas_y_titulo_por_carro.sql';
const M2 = 'packages/db/migrations/1050_plan_de_pago_por_carro.sql';
const casos = [
  [A, 'itinDown: b.idown,', 'itinDown: b.idown ?? 150000,'],
  [A, 'bhphWeek: b.bw,', 'bhphWeek: b.bw ?? 9500,'],
  [A, '= planDe(h, p.otd, x.plan, x.year);', '= planDe(h, p.otd, null, x.year), otro = pagoEjemplo(p.otd, h.itinDown, h.aprBp, h.termM);'],
  [A, 'if (plan === undefined) return err(PLAN_MAL.es, PLAN_MAL.en);', ''],
  [A, 'n > 0 && V.every((x) => x.bhph)', 'n > 0'],
  [M2, 'alter column bhph_week_cents drop default, ', ''],
  [M2, '(plan_apr_bp is null) <> (plan_week_cents is null)', 'true'],
  [A, 'tags: b.tags,', 'tags: b.tags ?? 15000,'],
  [A, 'placasDe(x.tagsOwn, s.tags, x.body, x.street)', 's.tags'],
  [A, 'Promise<number> {\n  await candadoCuentas(c, negocio);', 'Promise<number> {'],
  [A, 'v.tags_cents as "tagsC"', 'coalesce(v.tags_cents, 15000) as "tagsC"'],
  ['apps/web/app/panel/Visitas.tsx', 'puertaK(cp.puerta, es)', '"EN LA PUERTA"'],
  [A, 'propias ?? (', 'propias || ('],
  [A, '(tags ?? 0)', '(tags ?? 15000)'],
  [C, 'BODY[b].calle && b !== "trailer"', 'BODY[b].calle || b !== "trailer"'],
  [C, 'if (d.tags == null) return es ?', 'if (d.tags === undefined) return es ?'],
  [C, '"EN LA PUERTA, SIN PLACAS"', '"EN LA PUERTA"'],
  [D, 'p.tags == null ? bi(PLACAS_APARTE, es) : ', ''],
  [M, 'alter table dealer_settings alter column tags_cents drop default, ', 'alter table dealer_settings '],
  [M, 'coalesce(tags_cents, 0) + doc_fee_cents) not valid', 'coalesce(tags_cents, 15000) + doc_fee_cents) not valid'],
  [A, 'await set(`warranty_default = $2`, [g]);', 'await set(`warranty_default = $2`, [g]); await c.query(`update vehicle_listings set warranty = $2 where business_id = $1`, [negocio, "dealer"]);'],
  [A, 'if (gar !== "ninguna") F.add("garantia");', 'if (h.garantia > 0) F.add("garantia");'],
  [P, 'garantia: garantiaLote(carros),', 'garantia: "todas",'],
  [U, 'aprBp: h.aprBp, meses: n', 'aprBp: h.aprBp ?? 1490, meses: n'],
  [U, 'inspeccion: false, warranty', 'inspeccion: true, warranty'],
  [A, 'p.inspeccion === true && title !== "salvage"', 'p.inspeccion === true'],
  [D, 'Math.min(...ap.carros.map((x) => x.puerta.otd))', 'Math.min(...ap.carros.map((x) => x.puerta.price))'],
  [A, 'const n = V.length, uno', 'const lot_total = 38, n = Math.max(lot_total, V.length), uno'],
  [D, 's.gratis ? E2("Gratis", "Free") : E2("Pregunta el precio", "Ask for the price"));', 'E2("Gratis", "Free"));'],
  [U, 'const CIERRA = (s: string) => s === "sold" || s === "hidden";', 'const CIERRA = (s: string) => s === "hidden";'],
  [A, 'for (const x of L) await rehacerUno(x.id);', 'for (const x of L) await recalcularTotales(db(), x.id);'],
  [A, 'if (pago < 100) return null;', ''],
  ['apps/web/app/admin/acciones-negocios.ts', 'await A.recalcularTotales(c, b.id); await A.recalcularFiltrosAutos(c, b.id); }', 'await A.recalcularFiltrosAutos(c, b.id); }'],
  ['apps/web/lib/onb/datos.ts', 'max: 475, step: 25, def: null }', 'max: 1000, step: 25, def: 399 }'],
];
let bien = 0, total = 0;
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)})${l ? ' → ' + l.trim().slice(0, 170) : ''}`); if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
