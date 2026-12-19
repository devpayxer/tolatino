// Prueba al revés de catalogoPorSubcategoria (18 dic, 0484, decisión CR): se inyecta el defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const M = 'packages/db/migrations/0484_catalogo_por_subcategoria.sql', AS = 'apps/web/app/admin/acciones-catalogo-sub.ts', AO = 'apps/web/app/panel/acciones-oficios.ts', L = 'apps/web/lib/catalogo-sub.ts', J = 'packages/db/catalogo/auto.json';
const G = 'catalogoPorSubcategoria';
const casos = [
  [G, M, "  coordina       boolean not null default false,", "  coordina       boolean not null default false,\n  price_cents    integer,"], // un sugerido con precio
  [G, M, "  status         text not null default 'on' check (status in ('on', 'off')),", "  status         text not null default 'on',"], // sin apagado cerrado
  [G, AS, '  if (!s || !s.puede("cat", "editar")) return no(', '  if (!s) return no('], // sin el permiso del Catálogo
  [G, AS, '    const v = validarPerfil(KINDS[rubro], datos ?? {});', '    const v = { ok: true, v: datos };'], // el perfil sin validar
  [G, AS, '    const v = validarPlantilla(p.kinds, { ...datos, key });', '    const v = { ok: true, v: { ...datos, key } };'], // la plantilla sin validar
  [G, AS, '    await c.query(`update service_templates set status = $2, updated_at = now(), updated_by = $3 where id = $1`, [id, encender ? "on" : "off", s.id]);', '    await c.query(`delete from service_templates where id = $1`, [id]);'], // borra en vez de apagar
  [G, AS, '    await auditar(c, { actor: s.id, action: encender ? "catalogo.sub.plantilla_encender" : "catalogo.sub.plantilla_apagar",', '    void ({ actor: s.id, action: encender ? "catalogo.sub.plantilla_encender" : "catalogo.sub.plantilla_apagar",'], // sin auditoría
  [G, AO, 'from businesses where id = $1 and subcategory_ids @> array[$2]', 'from businesses where id = $1'], // la subcategoría de otro negocio
  [G, AO, '      if (perfil && !perfil.kinds.includes(v.v.k)) return no(', '      if (false && perfil && !perfil.kinds.includes(v.v.k)) return no('], // cualquier forma de cobrar
  [G, AO, "      if (!t || !t.on || (p?.subcategory_id != null && t.sub !== sub && !t.fusionada)) return no(", "      if (!t) return no("], // una plantilla apagada o ajena
  [G, AO, '!(v.v.cents > 0)) return no("Ponle tu precio.", "Set your price.");', '!(v.v.cents > 0)) void 0;'], // un sugerido sin precio
  [G, AO, 'from subcategorias_vivas where id = $1 for share', 'from subcategorias_vivas where id = $1'], // una especialidad que se apaga mientras se guarda
  [G, AS, '    if (!CATEGORIAS_CON_EXPERIENCIA.includes(x.cat)) return sinExperiencia(E2);', ''], // experiencia de Auto en otra categoría
  [G, L, 'import "server-only";', ''], // el catálogo en el navegador
  [G, J, '"key": "cambio_de_aceite_convencional"', '"key": "cambio_de_aceite_normal"'], // el JSON ya no es la migración
];
let bien = 0;
for (const [g, f, a, b] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (falla) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
