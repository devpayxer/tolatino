// Prueba al revés de catalogoPorSubcategoria (18 dic, 0484, decisión CR): se inyecta el defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const M = 'packages/db/migrations/0484_catalogo_por_subcategoria.sql', AS = 'apps/web/app/admin/acciones-catalogo-sub.ts', AO = 'apps/web/app/panel/acciones-oficios.ts', L = 'apps/web/lib/catalogo-sub.ts', J = 'packages/db/catalogo/auto.json';
const DA = 'apps/web/lib/attrs-plantilla.ts', GEN = 'scripts/catalogo/generar.mjs';
const LC = 'apps/web/lib/catalogo-sub-comun.ts', LK = 'apps/web/lib/catalogo-kinds.ts'; // CA-2b
const G = 'catalogoPorSubcategoria', T = 'tipoCambiaConPermiso', AT = 'apps/web/app/admin/acciones-catalogo.ts', TC = 'apps/web/lib/tipo-cambio.ts';
const casos = [
  [G, M, "  coordina       boolean not null default false,", "  coordina       boolean not null default false,\n  price_cents    integer,"], // un sugerido con precio
  [G, M, "  status         text not null default 'on' check (status in ('on', 'off')),", "  status         text not null default 'on',"], // sin apagado cerrado
  [G, AS, '  if (!s || !s.puede("cat", "editar")) return no(', '  if (!s) return no('], // sin el permiso del Catálogo
  [G, AS, '    const v = validarPerfil(x.reglas, datos ?? {});', '    const v = { ok: true, v: datos };'], // el perfil sin validar
  [G, AS, '    const v = validarPlantilla({ kinds: p.kinds, modulos: k.modulos }, { ...datos, key });', '    const v = { ok: true, v: { ...datos, key } };'], // la plantilla sin validar
  [G, AS, '    await c.query(`update service_templates set status = $2, updated_at = now(), updated_by = $3 where id = $1`, [id, encender ? "on" : "off", s.id]);', '    await c.query(`delete from service_templates where id = $1`, [id]);'], // borra en vez de apagar
  [G, AS, '    await auditar(c, { actor: s.id, action: encender ? "catalogo.sub.plantilla_encender" : "catalogo.sub.plantilla_apagar",', '    void ({ actor: s.id, action: encender ? "catalogo.sub.plantilla_encender" : "catalogo.sub.plantilla_apagar",'], // sin auditoría
  [G, AO, 'from businesses where id = $1 and subcategory_ids @> array[$2]', 'from businesses where id = $1'], // la subcategoría de otro negocio
  [G, AO, '      if (perfil && !perfil.kinds.includes(v.v.k)) return no(', '      if (false && perfil && !perfil.kinds.includes(v.v.k)) return no('], // cualquier forma de cobrar
  [G, AO, "      if (!t || !t.on || (p?.subcategory_id != null && t.sub !== sub && !t.fusionada)) return no(", "      if (!t) return no("], // una plantilla apagada o ajena
  [G, AO, '!(v.v.cents > 0)) return no("Ponle tu precio.", "Set your price.");', '!(v.v.cents > 0)) void 0;'], // un sugerido sin precio
  [G, AO, 'from subcategorias_vivas where id = $1 for share', 'from subcategorias_vivas where id = $1'], // una especialidad que se apaga mientras se guarda
  [G, AS, '    if (!x.on) return sinExperiencia(E2);', ''], // un perfil en una categoría con la experiencia apagada
  // CA-2b · el catálogo abierto a toda categoría con catalog_on
  [G, AS, 'from categories where id = $1 for share', 'from categories where id = $1'], // catalog_on leído sin bloquear: la apagan mientras se guarda
  [G, AS, 'order by sort, key for share', 'order by sort, key'], // la familia elegida se apaga mientras se guarda
  [G, AS, "  const de = (await c.query<{ cat: string }>(`select category_id as cat from subcategories where id = $1`, [sub])).rows[0];\n  if (!de) return null;\n  const k =", "  await verK(c, sub);\n  const de = (await c.query<{ cat: string }>(`select category_id as cat from subcategories where id = $1`, [sub])).rows[0];\n  if (!de) return null;\n  const k ="], // la subcategoría antes que la categoría: fuera del orden de bloqueos
  [G, AS, 'reglas: { ...reglasDe(x.cat), familias }', 'reglas: { kinds: [], kindsMin: 0, ask: [], biz: [], familias }'], // reglas inventadas, no las de catalogo-kinds.ts
  [G, AS, '    if (!k.on) return sinExperiencia(E2);', ''], // una plantilla nueva con la experiencia apagada
  [G, AS, '    if (!ab.on) return sinExperiencia(E2);', ''], // editar una plantilla con la experiencia apagada
  [G, AS, '    if (!x.on) return sinExperiencia(E2);', '    if (!x.on && x.cat !== "NEG-AUTO") return sinExperiencia(E2);'], // una categoría con nombre propio en el motor
  [G, L, '  if (!r.familias.includes(familia)) return', '  if (!familia) return'], // una familia de otra categoría o apagada
  [G, L, '!r.biz.includes(x))) return', 'false)) return'], // datos de taller en cualquier categoría
  [G, L, '    if (r.ask.includes(k)) continue;', '    continue;'], // vehículo o VIN fuera de Auto
  [G, L, '  if (!r.modulos.includes(mod)) return', '  if (false) return'], // un plato donde el menú no es lo principal
  [G, L, 'export const CTAS = ', 'export const FAMILIAS = ["taller"] as const;\nexport const CTAS = '], // otra vez la lista fija de familias de Auto
  [G, LC, 'export const KIND_ETIQ', 'export const CATEGORIAS_CON_EXPERIENCIA: readonly string[] = ["NEG-AUTO"];\nexport const KIND_ETIQ'], // vuelve la lista cerrada a Auto
  [G, LK, 'import "server-only";', ''], // lo que acepta cada categoría en el navegador
  [G, LK, 'KINDS_CAT[cat] ?? []', 'KINDS_CAT[cat] ?? KINDS_FE'], // una categoría sin formas acepta las de otra (contrato de formas de cobro)
  [G, L, 'import "server-only";', ''], // el catálogo en el navegador
  [G, J, '"key": "cambio_de_aceite_convencional"', '"key": "cambio_de_aceite_normal"'], // el JSON ya no es la migración
  // CA-7a, P-0 (0535) · una sola lista de datos de una plantilla: tipo, Super Admin, generador y base
  [G, DA, '"sal", "to", "team", "mes"]', '"sal", "to", "team", "mes", "tables"]'], // el código admite un dato que la base rechaza
  [G, 'packages/db/migrations/0535_plantilla_lleva_lo_que_pide_su_motor.sql', "'pax', 'sal', 'to', 'team', 'mes'];", "'pax', 'sal', 'to', 'mes'];"], // la base deja de admitir uno
  [G, DA, ' extends never ? true : never = true;', ' extends never ? true : boolean = true;'], // una clave del tipo fuera de la lista vuelve a compilar
  [G, L, '  const mA = malAttrs(k, s);', '  const mA = null as { clave: string; que: string | null } | null;'], // el Super Admin guarda cualquier dato
  [G, GEN, '    if (mA) mal(q, ', '    if (false) mal(q, '], // el generador carga cualquier dato
  [G, GEN, '    if (faltan.length) mal(q, ', '    if (false) mal(q, '], // el generador carga una plantilla que su motor rechaza
  // 22 dic · CA-7a, porción C (0571): nada de una lista se pierde en silencio y el control de una subcategoría entera llega a la base
  [G, GEN, 'for (const [donde, k] of clavesDesconocidas(LISTA_CLAVES, d)) mal(', 'for (const [donde, k] of []) mal('], // el generador deja de mirar las claves
  [G, 'scripts/catalogo/claves.mjs', 'return n === undefined ? [[donde || "la lista", k]] : ', 'return n === undefined ? [] : '], // una clave nueva pasa callada
  [G, 'scripts/catalogo/claves.mjs', 'const INTERNO = "nota interna para el equipo"', 'const INTERNO = ""'], // se ignora sin motivo
  [G, GEN, 'new Set(["NEG-BELL"]), EN_EL_PERFIL', 'new Set(["NEG-BELL", "NEG-MERC"]), EN_EL_PERFIL'], // el control de una lista nueva se salta
  [G, 'packages/db/catalogo/mercados.json', '"clase_impuesto": "comida_casa"', '"clase_impuesto": "comida"'], // una lista por cargar con una clase que no existe
  // 22 dic · C y D: el tipo de negocios publicados solo cambia con cat:encender y sus derivados se rehacen
  [T, AT, 'if (x.cambian && !s.puede("cat", "encender")) throw new SinEncender(', 'if (false) throw new SinEncender('], // con solo cat:editar cambia el flujo de negocios publicados
  [T, AT, '    if (e instanceof SinEncender) return no(e.message);\n', ''], // el «no» sale como un error suelto
  [T, AT, 'await conTipo(c, s, E2, id, "negocios", () => c.query(`update subcategories set status', 'await (async (f: () => Promise<unknown>) => ({ r: await f(), cambian: 0 }))(() => c.query(`update subcategories set status'], // quitar una subcategoría, sin mirar
  [T, AT, 'await conTipo(c, s, E2, id, "negocios", () => c.query(`update subcategories set category_id', 'await (async (f: () => Promise<unknown>) => ({ r: await f(), cambian: 0 }))(() => c.query(`update subcategories set category_id'], // mover, sin mirar
  [T, AT, 'conTipo(c, s, E2, id, "fusion", ', 'conTipo(c, s, E2, id, "negocios", '], // separar mira los negocios equivocados
  [T, TC, "update noche_settings s set derived_night = null from x", "update noche_settings s set updated_at = now() from x"], // nadie rehace los filtros de Noche
  [T, TC, ' and (${FORZADO_OV_SQL}) is null', ''], // cuenta los que tienen el tipo forzado (pediría permiso de más)
  [T, 'apps/web/lib/barrido.ts', '["fe", () => fe.barrerFe()],', ''], // la cola que nadie recoge
  [T, 'packages/db/migrations/0524_precio_sin_mirar_encendido.sql', "    new.business_type_prev := old.business_type_prev || ", "    new.business_type_prev := '{}'::jsonb; perform old.business_type_prev || "], // ir y volver pierde el tipo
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
