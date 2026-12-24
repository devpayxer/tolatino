// Prueba al revés del guardián escritoAMano (1146, 24 dic): lo que un negocio escribe a mano se compara con el catálogo aprobado.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([escritoAMano]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'escritoAMano', M = 'packages/db/migrations/1146_escrito_a_mano.sql', L = 'apps/web/lib/escrito-a-mano.ts', P = 'apps/web/app/panel/';
const casos = [
  [G, P + "acciones-servicios.ts", "await revisarEscritos(c, a.negocio.id,", "await ((..._: unknown[]) => ({ aviso: undefined }))(c, a.negocio.id,"],
  [G, P + "acciones-oficios.ts", "await revisarEscritos(c, a.negocio.id,", "await ((..._: unknown[]) => ({ aviso: undefined }))(c, a.negocio.id,"],
  [G, P + "acciones-menu.ts", "await revisarEscritos(c, b, [id])", "{ aviso: undefined }"],
  [G, P + "acciones-menu.ts", "await revisarEscritos(c, a.negocio.id, [r.id])", "{ aviso: undefined }"],
  [G, P + "acciones-rentas.ts", "aviso = (await revisarEscritos(c, a.negocio.id, [itemId])).aviso;", ""],
  [G, "apps/web/app/(app)/publica/acciones.ts", "(await revisarEscritos(c, slug,", "(await otraCosa(c, slug,"],
  [G, L, " order by id for update`", " order by id`"],
  [G, L, "if (f.status === \"hidden\" && !suyo) continue;", ""],
  [G, L, "f.grado && f.antes === \"ok\" ? null : ", ""],
  [G, L, "f.grado && f.antes === \"no\" ? \"claro\" : ", ""],
  [G, L, " and (n.en = '' or exists (select 1 from catalogo_frases f where f.template_id = i.template_id and f.frase = n.en))", ""],
  [G, L, "         on not (exists", "         on i.restricted is null and not (exists"],
  [G, L, "(o.estado = 'ok' and o.frase = n.frase)", "o.estado = 'ok'"],
  [G, "apps/web/lib/alcohol-licencia.ts", ".revisarAbiertos(c, l.negocio)", ""],
  [G, "apps/web/app/admin/acciones-colas.ts", "from items where id = (select q.subject_id::bigint", "from items where id = (select q.id"],
  [G, M, "espera := k = 'licencia' and control_camino(p_business, x.id) = 'nada'", "espera := false"],
  [G, M, " and k.key not in ('irs_501c3', 'pa_hic')\n", " and k.key <> 'irs_501c3'\n"],
  [G, M, " and k.key not like 'seguro%' and k.key not in ('irs_501c3', 'pa_hic')\n", "\n"],
  [G, L, "o.business_id = i.business_id and o.template_id", "o.template_id"],
  [G, L, "if (grado === \"claro\") {", "if (grado) {"],
  [G, L, "if (x.ok && suyo && !aviso) await", "if (x.ok) await"],
  [G, L, "f.template_id = i.template_id and f.frase = n.es", "f.template_id = i.template_id"],
  [G, M, "permiso_vigente(p_business, t.license_need)", "true"],
  [G, M, "l.status = 'valid' and l.member_id is null and not k.alcohol", "l.status <> 'withdrawn'"],
  [G, M, "if x.suya_ok or (x.cat_ok and (x.cat_ok_nom or not x.cat_ret_nom)) then return; end if;", ""],
  [G, M, "case when x.suya_claro and not x.suya_ok and not espera then 'claro' else 'duda' end", "'claro'"],
  [G, M, "if x.otra_ret and not x.hay_ok then return query select 'duda'", "if x.otra_ret then return query select 'claro'"],
  [G, M, "select 'duda'::text, z.id, z.c from", "select 'claro'::text, z.id, z.c from"],
  [G, "apps/web/app/admin/acciones-colas.ts", ".revisarAbiertos(c, q.business_id)", ""],
  [G, "apps/web/app/admin/acciones-negocios.ts", ".revisarAbiertos(c, b.id)", ""],
  [G, P + "Oficios.tsx", "if (mano) out.push(", "if (false) out.push("],
  [G, P + "RentaArticulo.tsx", "notaMano(", "String("],
  [G, P + "Panel.tsx", "(r) => (r?.aviso ?", "(r) => (false ?"],
  [G, "apps/web/lib/onb/alta-sigue.ts", "...(await sigueRevision(negocio)), ", ""],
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
